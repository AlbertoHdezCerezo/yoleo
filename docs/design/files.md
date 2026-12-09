# Files

`src/lib/files/` tells what a downloaded file is, from its bytes. Only PDF and EPUB open on the reMarkable, so anything else is refused before it reaches the tablet, and the user is told which format it was ([DL-3](../requirements/functional-requirements.md#dl-3)). The parse stage ([#152](https://github.com/AlbertoHdezCerezo/yoleo/issues/152)) runs it in the transfer host on each download, and the preview ([UC5](../requirements/use-cases.md#uc5)) reads what it found. It is the "Document files" part of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) (C4 model, consolidated for level 4 › Level 3 · Transfer host).

It is a plain library: no browser extension API, no network, no storage.

```
src/lib/files/
  index.js                  what callers import: the kinds first, then BaseFile
  base_file.js              BaseFile                   a file held in memory, as its kind; BaseFile.from(blob)
  file_head.js              FileHead                   a file's first 4 KiB, and the questions the kinds ask of them
  definition.js             FileDefinition             what a kind declares: its format, whether it is supported
  mixins/
    file_definition_dsl.js  FileDefinitionDsl          the DSL (format), which BaseFile extends itself with
  kinds/
    index.js
    pdf_file.js             PdfFile                    supported
    epub_file.js            EpubFile                   supported
    html_file.js            HtmlFile
    png_file.js             PngFile
    jpeg_file.js            JpegFile
    gif_file.js             GifFile
    mobi_file.js            MobiFile
    doc_file.js             DocFile
    rtf_file.js             RtfFile
    empty_file.js           EmptyFile                  no bytes at all
    unknown_file.js         UnknownFile                no kind matched
```

## The bytes decide

A file's name, its extension and the `Content-Type` the site sent are claims; the bytes are what the reMarkable will open. A link to `report.pdf` can answer with a sign-in page, and a book can be served as `application/octet-stream` with no name at all. So the format is read from the file's first bytes, its signature, and nothing else.

## What a file is

```js
import { BaseFile } from '../files/index.js'

const file = await BaseFile.from(blob)   // a PdfFile, an EpubFile, an HtmlFile, …, an EmptyFile or an UnknownFile
file.format      // 'pdf' | 'epub' | 'html' | 'png' | … | 'empty' | 'unknown'
file.supported   // true for PDF and EPUB
file.blob        // the blob it was told from
file.toObject()  // { format, supported }: plain data, to cross from the transfer host
```

`BaseFile.from(blob)`:

1. reads the first 4 KiB of the blob once (`FileHead.of`, with `blob.slice`), never the whole file: every signature YoLeo knows is within them;
2. answers an `EmptyFile` when there are no bytes;
3. otherwise asks each of `BaseFile.kinds`, in order, whether those bytes `match` its format, and answers the first that does, holding the blob; an `UnknownFile` when none does.

The kinds are asked in this order: `PdfFile`, `EpubFile`, `HtmlFile`, `PngFile`, `JpegFile`, `GifFile`, `MobiFile`, `DocFile`, `RtfFile`. A file is **supported** when its kind declares it so: PDF and EPUB, what the reMarkable opens.

| Kind | Format | Signature |
|---|---|---|
| `PdfFile` | `pdf` | `%PDF-` within the first 1024 bytes: PDF readers accept leading junk before the header |
| `EpubFile` | `epub` | a ZIP whose first entry is `mimetype`, stored uncompressed, holding `application/epub+zip`, as the EPUB standard requires |
| `HtmlFile` | `html` | `<!DOCTYPE html` or `<html` within the first 512 bytes, in any case, after whitespace or a byte-order mark |
| `PngFile`, `JpegFile`, `GifFile`, `RtfFile` | `png`, `jpeg`, `gif`, `rtf` | their magic numbers |
| `MobiFile` | `mobi` | `BOOKMOBI` at byte 60 (the Palm database type) |
| `DocFile` | `doc` | an OLE compound file, how Word wrote documents before `.docx` |
| `EmptyFile` | `empty` | no bytes at all |
| `UnknownFile` | `unknown` | none of the above, any ZIP that is not an EPUB among them |

A ZIP that is not an EPUB has no kind of its own, so it is `unknown`.

## The kinds

Each format YoLeo knows is one class in `kinds/`, extending `BaseFile`, which holds everything YoLeo knows about that format. A kind declares itself in its `static {}` block, like models, components and GraphQL operations, with the same declarations library ([declarations.md](declarations.md)): `FileDefinitionDsl` is built with `definitionDsl`, and each class's `FileDefinition` (`Kind.definition`) starts as a copy of its parent's. Nothing about it is checked yet, so the definition does not extend `BaseDefinition`.

```js
export class EpubFile extends BaseFile {
  static {
    this.format('epub', { supported: true })   // not supported unless declared so
  }

  static matches (head) {                       // head: the file's first bytes, a FileHead
    return startsWithZipEntry(head, 'mimetype', 'application/epub+zip')
  }
}
```

`EmptyFile` and `UnknownFile` declare only their format: `from` picks them itself, so they have no `matches` of their own (`BaseFile.matches` never matches).

### `FileHead`

What a kind's `matches` reads: the file's first 4 KiB, with only the questions the kinds ask. Text is ASCII, one byte per character.

| Member | Answers |
|---|---|
| `FileHead.of(blob)` | the blob's first 4 KiB, read once |
| `isEmpty` | whether the file has no bytes |
| `startsWith(bytesOrText, { at = 0 })` | whether the bytes are at `at`; false when the head ends before they do |
| `includes(bytesOrText, { within })` | whether the bytes are anywhere within the first `within` bytes (the whole head when not given) |
| `text({ within })` | the first `within` bytes as UTF-8, a byte-order mark dropped |
| `uint16At(offset)` | the little-endian 16-bit number there, as ZIP headers keep theirs |

### Importing

The kinds extend `BaseFile`, and `BaseFile` names the kinds (`kinds`, `from`), so the modules import each other. `index.js` loads `kinds/index.js` first, which lets `base_file.js` finish before any kind is defined: import the library from `index.js`, never `base_file.js` or a kind's file directly, or a kind is defined before `BaseFile` is.

### Adding a format

1. add `kinds/<format>_file.js`, extending `BaseFile`, with its `format` (and `{ supported: true }` when YoLeo can send it) and `static matches(head)`, its constants next to it;
2. export it from `kinds/index.js`;
3. add it to `BaseFile.kinds`, before any kind its bytes could also match.

A later ticket adds CBZ and CBR, which need more than the first bytes to tell, and their conversion into a format the reMarkable opens.

### Adding a field

The preview ([UC5](../requirements/use-cases.md#uc5)) will show the title, author, page count and cover. Each is added by one ticket, on the kinds that can extract it, reading only the part of `blob` it needs (the EPUB's OPF, the PDF's info dictionary), and to `toObject()` when it has to cross from the transfer host.

PDF details will likely need pdf.js: a dependency, to be asked about then.
