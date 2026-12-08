const encoder = new TextEncoder()

const LOCAL_HEADER_SIZE = 30
const ENTRY_SIZE = 46
const END_RECORD_SIZE = 22

/** No compression: the entry's bytes are its content. */
export const STORED = 0

/**
 * A ZIP of the given entries, their content written as it is, held in memory
 * as a download is: for the specs that need an archive no fixture is, such
 * as one with a given entry or a large one. The CRCs are left at 0, which
 * ZipArchive does not read.
 *
 * @param {Array<[string, string | Uint8Array, number?]>} entries each entry's name, content and
 *   compression method (STORED unless given; the content is written as it is whatever the method), in order
 * @returns {Blob}
 *
 * @example
 * storedZipOf([['mimetype', 'application/epub+zip'], ['META-INF/rights.xml', '<rights/>']])
 */
export function storedZipOf (entries) {
  let offset = 0
  const records = entries.map(([name, content, method = STORED]) => {
    const nameBytes = encoder.encode(name)
    const data = typeof content === 'string' ? encoder.encode(content) : content
    const record = { nameBytes, data, method, offset }
    offset += LOCAL_HEADER_SIZE + nameBytes.length + data.length
    return record
  })

  const localParts = records.flatMap(({ nameBytes, data, method }) => [
    header(LOCAL_HEADER_SIZE, (view) => {
      view.setUint32(0, 0x04034b50, true)
      view.setUint16(4, 10, true)
      view.setUint16(8, method, true)
      view.setUint32(18, data.length, true)
      view.setUint32(22, data.length, true)
      view.setUint16(26, nameBytes.length, true)
    }),
    nameBytes,
    data
  ])
  const directoryParts = records.flatMap(({ nameBytes, data, method, offset }) => [
    header(ENTRY_SIZE, (view) => {
      view.setUint32(0, 0x02014b50, true)
      view.setUint16(4, 10, true)
      view.setUint16(6, 10, true)
      view.setUint16(10, method, true)
      view.setUint32(20, data.length, true)
      view.setUint32(24, data.length, true)
      view.setUint16(28, nameBytes.length, true)
      view.setUint32(42, offset, true)
    }),
    nameBytes
  ])
  const directorySize = directoryParts.reduce((size, part) => size + part.length, 0)
  const end = header(END_RECORD_SIZE, (view) => {
    view.setUint32(0, 0x06054b50, true)
    view.setUint16(8, records.length, true)
    view.setUint16(10, records.length, true)
    view.setUint32(12, directorySize, true)
    view.setUint32(16, offset, true)
  })

  return new Blob([...localParts, ...directoryParts, end])
}

/**
 * The bytes of a ZIP with the last end-of-central-directory record's fields
 * rewritten, to make an archive this reader refuses.
 *
 * @param {Uint8Array} zip a ZIP with no comment, so its end record is its last 22 bytes
 * @param {(view: DataView) => void} rewrite changes the end record, through a view of it
 * @returns {Blob}
 */
export function withEndRecord (zip, rewrite) {
  const bytes = Uint8Array.from(zip)
  rewrite(new DataView(bytes.buffer, bytes.length - END_RECORD_SIZE, END_RECORD_SIZE))
  return new Blob([bytes])
}

const header = (size, write) => {
  const bytes = new Uint8Array(size)
  write(new DataView(bytes.buffer))
  return bytes
}
