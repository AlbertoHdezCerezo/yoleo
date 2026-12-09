import { DocumentError } from '../errors.js'

// The records of a ZIP read here, by their signatures; every number in them is little-endian.
const END_OF_CENTRAL_DIRECTORY = 0x06054b50
const ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR = 0x07064b50
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50
const LOCAL_FILE_HEADER = 0x04034b50

// The end-of-central-directory record: 22 bytes, then a comment of up to 65535.
const END_RECORD_SIZE = 22
const MAX_COMMENT_SIZE = 0xffff
const END_DISK_NUMBER_OFFSET = 4
const END_DIRECTORY_DISK_OFFSET = 6
const END_ENTRIES_ON_DISK_OFFSET = 8
const END_ENTRY_COUNT_OFFSET = 10
const END_DIRECTORY_SIZE_OFFSET = 12
const END_DIRECTORY_OFFSET_OFFSET = 16
const END_COMMENT_SIZE_OFFSET = 20

// The ZIP64 locator, when there is one, ends right where the end record starts.
const ZIP64_LOCATOR_SIZE = 20

// A central directory entry: 46 bytes, then its name, extra field and comment.
const ENTRY_SIZE = 46
const ENTRY_METHOD_OFFSET = 10
const ENTRY_COMPRESSED_SIZE_OFFSET = 20
const ENTRY_UNCOMPRESSED_SIZE_OFFSET = 24
const ENTRY_NAME_SIZE_OFFSET = 28
const ENTRY_EXTRA_SIZE_OFFSET = 30
const ENTRY_COMMENT_SIZE_OFFSET = 32
const ENTRY_LOCAL_HEADER_OFFSET = 42

// A local file header: 30 bytes, then its name and extra field, then the entry's bytes.
const LOCAL_HEADER_SIZE = 30
const LOCAL_NAME_SIZE_OFFSET = 26
const LOCAL_EXTRA_SIZE_OFFSET = 28

// A field holding its largest value means the real one is in a ZIP64 record.
const ZIP64_COUNT = 0xffff
const ZIP64_SIZE = 0xffffffff

const STORED = 0
const DEFLATED = 8

/** How the bytes of an entry are turned back into what was stored, by compression method. */
const INFLATERS = {
  [STORED]: (data) => data.stream(),
  [DEFLATED]: (data) => data.stream().pipeThrough(new DecompressionStream('deflate-raw'))
}

const decoder = new TextDecoder()

/**
 * Passes bytes on until more than `size` have gone through, then fails, so a
 * crafted entry that inflates far past what its directory entry declares
 * cannot fill the memory.
 *
 * @param {number} size the most bytes to pass
 * @returns {TransformStream<Uint8Array, Uint8Array>}
 */
const limitedTo = (size) => {
  let passed = 0
  return new TransformStream({
    transform (chunk, controller) {
      passed += chunk.length
      if (passed > size) throw new DocumentError(`ZIP: the entry inflates past the ${size} bytes it declares`)

      controller.enqueue(chunk)
    }
  })
}

/**
 * The bytes of `blob` from `start` to `end`, to read numbers from.
 *
 * @param {Blob} blob
 * @param {number} start
 * @param {number} end
 * @returns {Promise<DataView>}
 */
const viewOf = async (blob, start, end) => new DataView(await blob.slice(start, end).arrayBuffer())

/** One file in a ZIP, as its central directory entry describes it. */
class ZipEntry {
  /**
   * @param {object} entry
   * @param {string} entry.name its path in the archive (`'META-INF/container.xml'`)
   * @param {number} entry.method how it is compressed: STORED or DEFLATED
   * @param {number} entry.compressedSize how many bytes it takes in the archive
   * @param {number} entry.uncompressedSize how many bytes it holds once inflated
   * @param {number} entry.localHeaderOffset where its local file header starts
   * @param {number} entry.end where the next central directory entry starts
   */
  constructor ({ name, method, compressedSize, uncompressedSize, localHeaderOffset, end }) {
    this.name = name
    this.method = method
    this.compressedSize = compressedSize
    this.uncompressedSize = uncompressedSize
    this.localHeaderOffset = localHeaderOffset
    this.end = end
  }

  /**
   * The entry that starts at `offset` in the central directory.
   *
   * @param {DataView} directory the central directory's bytes
   * @param {number} offset
   * @returns {ZipEntry}
   * @throws {DocumentError} when no entry starts there, or it needs ZIP64
   */
  static read (directory, offset) {
    if (offset + ENTRY_SIZE > directory.byteLength || directory.getUint32(offset, true) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new DocumentError(`ZIP: no central directory entry at offset ${offset}`)
    }

    const nameSize = directory.getUint16(offset + ENTRY_NAME_SIZE_OFFSET, true)
    const end = offset + ENTRY_SIZE + nameSize +
      directory.getUint16(offset + ENTRY_EXTRA_SIZE_OFFSET, true) +
      directory.getUint16(offset + ENTRY_COMMENT_SIZE_OFFSET, true)
    if (end > directory.byteLength) throw new DocumentError(`ZIP: the central directory entry at offset ${offset} runs past the directory`)

    const entry = new ZipEntry({
      name: decoder.decode(new Uint8Array(directory.buffer, directory.byteOffset + offset + ENTRY_SIZE, nameSize)),
      method: directory.getUint16(offset + ENTRY_METHOD_OFFSET, true),
      compressedSize: directory.getUint32(offset + ENTRY_COMPRESSED_SIZE_OFFSET, true),
      uncompressedSize: directory.getUint32(offset + ENTRY_UNCOMPRESSED_SIZE_OFFSET, true),
      localHeaderOffset: directory.getUint32(offset + ENTRY_LOCAL_HEADER_OFFSET, true),
      end
    })
    const sizes = [entry.compressedSize, entry.uncompressedSize, entry.localHeaderOffset]
    if (sizes.includes(ZIP64_SIZE)) throw new DocumentError(`ZIP: the central directory entry at offset ${offset} needs ZIP64`)

    return entry
  }
}

/**
 * The end-of-central-directory record: where the central directory is, and
 * how many entries it holds.
 */
class EndOfCentralDirectory {
  /**
   * @param {object} record
   * @param {number} record.offset where it starts, from the start of the file
   * @param {number} record.entryCount
   * @param {number} record.directorySize
   * @param {number} record.directoryOffset where the central directory starts, from the start of the file
   * @param {number} record.disk the number of the file it is in, when the archive is split
   * @param {number} record.directoryDisk the number of the file the central directory starts in
   * @param {number} record.entriesOnDisk how many entries are in this file
   * @param {boolean} record.zip64 whether a ZIP64 locator comes right before it
   */
  constructor ({ offset, entryCount, directorySize, directoryOffset, disk, directoryDisk, entriesOnDisk, zip64 }) {
    this.offset = offset
    this.entryCount = entryCount
    this.directorySize = directorySize
    this.directoryOffset = directoryOffset
    this.disk = disk
    this.directoryDisk = directoryDisk
    this.entriesOnDisk = entriesOnDisk
    this.zip64 = zip64
  }

  /**
   * The record in the last bytes of a file: the last end-of-central-directory
   * signature whose comment ends exactly where the file does, so a comment
   * holding the signature is not mistaken for it.
   *
   * @param {DataView} tail the file's last bytes
   * @param {number} tailStart where they start, from the start of the file
   * @returns {EndOfCentralDirectory}
   * @throws {DocumentError} when there is none, or the archive is ZIP64 or split over several files
   */
  static find (tail, tailStart) {
    const lastStart = tail.byteLength - END_RECORD_SIZE
    const start = Array.from({ length: lastStart + 1 }, (_, index) => lastStart - index).find((offset) => (
      tail.getUint32(offset, true) === END_OF_CENTRAL_DIRECTORY &&
      offset + END_RECORD_SIZE + tail.getUint16(offset + END_COMMENT_SIZE_OFFSET, true) === tail.byteLength
    ))
    if (start === undefined) throw new DocumentError('ZIP: no end of central directory record')

    const locatorStart = start - ZIP64_LOCATOR_SIZE
    const record = new EndOfCentralDirectory({
      offset: tailStart + start,
      entryCount: tail.getUint16(start + END_ENTRY_COUNT_OFFSET, true),
      directorySize: tail.getUint32(start + END_DIRECTORY_SIZE_OFFSET, true),
      directoryOffset: tail.getUint32(start + END_DIRECTORY_OFFSET_OFFSET, true),
      disk: tail.getUint16(start + END_DISK_NUMBER_OFFSET, true),
      directoryDisk: tail.getUint16(start + END_DIRECTORY_DISK_OFFSET, true),
      entriesOnDisk: tail.getUint16(start + END_ENTRIES_ON_DISK_OFFSET, true),
      zip64: locatorStart >= 0 && tail.getUint32(locatorStart, true) === ZIP64_END_OF_CENTRAL_DIRECTORY_LOCATOR
    })
    record.#validateIsNotZip64()
    record.#validateIsOneFile()
    record.#validateDirectoryIsBeforeIt()
    return record
  }

  // ZIP64 keeps the real counts and offsets elsewhere: reading these would misread the archive.
  #validateIsNotZip64 () {
    if (!this.zip64 && this.entryCount !== ZIP64_COUNT && ![this.directorySize, this.directoryOffset].includes(ZIP64_SIZE)) return

    throw new DocumentError('ZIP: ZIP64 archives are not read')
  }

  #validateIsOneFile () {
    if (this.disk === 0 && this.directoryDisk === 0 && this.entriesOnDisk === this.entryCount) return

    throw new DocumentError(`ZIP: split over several files (disk ${this.disk}, directory on disk ${this.directoryDisk})`)
  }

  #validateDirectoryIsBeforeIt () {
    if (this.directoryOffset + this.directorySize <= this.offset) return

    throw new DocumentError(`ZIP: the central directory (${this.directorySize} bytes at offset ${this.directoryOffset}) ` +
      `runs past the end record at offset ${this.offset}`)
  }
}

/**
 * The entries of a ZIP held in a Blob, and the bytes of one. Opening it reads
 * the central directory at the end of the file, never the whole file; an
 * entry is read, and inflated with the browser's own `DecompressionStream`,
 * only when asked for. Stored and deflated entries are read; ZIP64 and
 * archives split over several files are not, and are reported as damaged
 * rather than misread.
 *
 * An EPUB is a ZIP: its parser looks inside it with this.
 *
 * @example
 * const archive = await ZipArchive.open(blob)
 * archive.has('META-INF/rights.xml')                  // true
 * await archive.text('META-INF/encryption.xml')       // '<encryption …'
 */
export class ZipArchive {
  /** @type {Blob} */
  #blob
  /** @type {Map<string, ZipEntry>} */
  #entries

  /**
   * Use `ZipArchive.open(blob)`, which reads the entries.
   *
   * @param {object} archive
   * @param {Blob} archive.blob the ZIP
   * @param {ZipEntry[]} archive.entries its entries, from its central directory
   */
  constructor ({ blob, entries }) {
    this.#blob = blob
    this.#entries = new Map(entries.map((entry) => [entry.name, entry]))
  }

  /**
   * Reads the entries of the ZIP in `blob`: its end-of-central-directory
   * record from its last bytes, then its central directory.
   *
   * @param {Blob} blob the ZIP, held in memory
   * @returns {Promise<ZipArchive>}
   * @throws {DocumentError} when the blob is not a ZIP this can read
   */
  static async open (blob) {
    const tailStart = Math.max(0, blob.size - END_RECORD_SIZE - MAX_COMMENT_SIZE)
    const end = EndOfCentralDirectory.find(await viewOf(blob, tailStart, blob.size), tailStart)
    const directory = await viewOf(blob, end.directoryOffset, end.directoryOffset + end.directorySize)

    let offset = 0
    const entries = Array.from({ length: end.entryCount }, () => {
      const entry = ZipEntry.read(directory, offset)
      offset = entry.end
      return entry
    })
    return new ZipArchive({ blob, entries })
  }

  /**
   * Whether the archive has an entry at `name`.
   *
   * @param {string} name its path in the archive (`'META-INF/rights.xml'`)
   * @returns {boolean}
   */
  has (name) {
    return this.#entries.has(name)
  }

  /**
   * The entry at `name`, decoded as UTF-8 text.
   *
   * @param {string} name its path in the archive (`'META-INF/encryption.xml'`)
   * @returns {Promise<string>}
   * @throws {DocumentError} when there is no such entry, or it cannot be read
   */
  async text (name) {
    return decoder.decode(await this.#bytesOf(this.#entryAt(name)))
  }

  #entryAt (name) {
    const entry = this.#entries.get(name)
    if (entry === undefined) throw new DocumentError(`ZIP: no entry ${name}`)

    return entry
  }

  /**
   * @param {ZipEntry} entry
   * @returns {Promise<Uint8Array>} what was stored in it, inflated, never more than the size it declares
   */
  async #bytesOf (entry) {
    const inflate = INFLATERS[entry.method]
    if (inflate === undefined) throw new DocumentError(`ZIP: compression method ${entry.method} is not read`)

    const data = await this.#dataOf(entry)
    try {
      return new Uint8Array(await new Response(inflate(data).pipeThrough(limitedTo(entry.uncompressedSize))).arrayBuffer())
    } catch (error) {
      throw new DocumentError(`ZIP: the entry at offset ${entry.localHeaderOffset} does not inflate`, { cause: error })
    }
  }

  /**
   * @param {ZipEntry} entry
   * @returns {Promise<Blob>} the entry's bytes as they are in the archive, after its local file header
   */
  async #dataOf (entry) {
    const header = await viewOf(this.#blob, entry.localHeaderOffset, entry.localHeaderOffset + LOCAL_HEADER_SIZE)
    if (header.byteLength < LOCAL_HEADER_SIZE || header.getUint32(0, true) !== LOCAL_FILE_HEADER) {
      throw new DocumentError(`ZIP: no local file header at offset ${entry.localHeaderOffset}`)
    }

    const start = entry.localHeaderOffset + LOCAL_HEADER_SIZE +
      header.getUint16(LOCAL_NAME_SIZE_OFFSET, true) + header.getUint16(LOCAL_EXTRA_SIZE_OFFSET, true)
    const data = this.#blob.slice(start, start + entry.compressedSize)
    if (data.size !== entry.compressedSize) {
      throw new DocumentError(`ZIP: the entry at offset ${entry.localHeaderOffset} runs past the end of the file`)
    }

    return data
  }
}
