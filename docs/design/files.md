# Files

`src/lib/files/` tells what a downloaded file is, from its bytes. Only PDF and EPUB open on the reMarkable, so anything else is refused before it reaches the tablet, and the user is told which format it was ([DL-3](../requirements/functional-requirements.md#dl-3)). The parse stage ([#152](https://github.com/AlbertoHdezCerezo/yoleo/issues/152)) runs it in the transfer host on each download. It is the "Document files" part of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) (C4 model, consolidated for level 4 › Level 3 · Transfer host).

It is a plain library: no browser extension API, no network, no storage.

```
src/lib/files/
  file_parser.js            FileParser                 reads the first bytes, picks the format parser
  base_format_parser.js     BaseFormatParser           the base of the format parsers
  definition.js             FormatParserDefinition     what a format parser declares: its format
  mixins/
    format_parser_definition_dsl.js
                            FormatParserDefinitionDsl  the DSL (format), which BaseFormatParser extends itself with
  parsed_file.js            ParsedFile                 what was learnt: format, supported, copyProtected
  parsers/
    pdf_parser.js           PdfParser
    epub_parser.js          EpubParser                 + whether the book is copy-protected
  zip/
    zip_archive.js          ZipArchive                 the entries of a ZIP held in a Blob, and the bytes of one
  signatures.js             the formats YoLeo only names (html, zip, png, …)
  bytes.js                  comparing bytes
  errors.js                 DocumentError              a file that cannot be read as its first bytes claim
```

## The bytes decide

A file's name, its extension and the `Content-Type` the site sent are claims; the bytes are what the reMarkable will open. A link to `report.pdf` can answer with a sign-in page, and a book can be served as `application/octet-stream` with no name at all. So the format is read from the file's first bytes, its signature, and nothing else.

## How a file is parsed

```js
const parsed = await new FileParser().parse(blob)
parsed.format      // 'pdf' | 'epub' | 'html' | 'zip' | … | 'empty' | 'unknown'
parsed.supported   // true when a format parser handled it
parsed.copyProtected // true for a book locked to a reader app (DRM); false for every PDF for now
parsed.toObject()  // { format, supported, copyProtected }: plain data, to cross from the transfer host
```

`FileParser#parse(blob)`:

1. reads the first 4 KiB of the blob once (`blob.slice`), never the whole file: every signature YoLeo knows is within them;
2. asks each format parser in order (`PdfParser`, then `EpubParser`, unless the constructor is given `parsers`) whether those bytes `match` its format. The first that does parses the blob, and the file is **supported**;
3. when none does, names the format from `signatures.js` (`'html'`, `'zip'`, `'png'`, `'jpeg'`, `'gif'`, `'mobi'`, `'doc'`, `'rtf'`), or `'empty'` for a file with no bytes, or `'unknown'`. The file is **not supported**.

| Format | Signature |
|---|---|
| `pdf` | `%PDF-` within the first 1024 bytes: PDF readers accept leading junk before the header |
| `epub` | a ZIP whose first entry is `mimetype`, stored uncompressed, holding `application/epub+zip`, as the EPUB standard requires |
| `zip` | any other ZIP (`PK\x03\x04`, or `PK\x05\x06` when empty) |
| `html` | `<!DOCTYPE html` or `<html`, in any case, after whitespace or a byte-order mark |
| `png`, `jpeg`, `gif`, `rtf` | their magic numbers |
| `mobi` | `BOOKMOBI` at byte 60 (the Palm database type) |
| `doc` | an OLE compound file, how Word wrote documents before `.docx` |

## The format parsers

Each format YoLeo can send has one format parser, which holds everything YoLeo knows about that format. A format parser extends `BaseFormatParser` and declares itself in its `static {}` block, like models, components and GraphQL operations, with the same declarations library ([declarations.md](declarations.md)): `FormatParserDefinitionDsl` is built with `definitionDsl`, and each class's `FormatParserDefinition` (`Parser.definition`) starts as a copy of its parent's. Nothing about it is checked yet, so the definition does not extend `BaseDefinition`.

```js
export class EpubParser extends BaseFormatParser {
  static {
    this.format('epub')               // the format it handles
  }

  static matches (head) {             // head: the file's first bytes, a Uint8Array
    return startsWithZipEntry(head, 'mimetype', 'application/epub+zip')
  }

  async parse (blob) {                // a supported ParsedFile in its format, and whether it is copy-protected
    const copyProtected = await isCopyProtected(await ZipArchive.open(blob))
    return new ParsedFile({ format: 'epub', supported: true, copyProtected })
  }
}
```

`BaseFormatParser#parse` gives a supported file in the parser's format, and nothing more: that is all `PdfParser` tells for now. `EpubParser` overrides it to tell whether the book is copy-protected ([below](#copy-protection)).

A format parser that cannot read a file its first bytes matched, such as an EPUB whose ZIP is damaged, throws `DocumentError`.

### Adding a field

The preview ([UC5](../requirements/use-cases.md#uc5)) will show the title, author, page count and cover. Each is added by one ticket:

1. add the field to `ParsedFile` (constructor, `toObject`, `fromObject`);
2. override `parse(blob)` in each format parser that can extract it, reading only the part of the blob it needs (the EPUB's OPF, the PDF's info dictionary).

PDF details will likely need pdf.js: a dependency, to be asked about then.

### Adding a format

1. add `parsers/<format>_parser.js`, extending `BaseFormatParser`, with its `format`, `matches` and, when it extracts more, `parse`;
2. add it to `FileParser`'s default `parsers`;
3. remove its signature from `signatures.js`, if it was there: a format moves from being named to being handled when YoLeo learns to send it.

A later stage of the download pipeline will convert CBR and CBZ into a format the reMarkable opens: those come in as format parsers this way.

## Copy protection

The reMarkable cannot open a copy-protected EPUB (Adobe ADEPT, Apple FairPlay, Readium LCP), though its first bytes are a valid EPUB. So `EpubParser#parse` looks inside the book, and `ParsedFile#copyProtected` tells; the parse stage refuses such a book with its own reason, `COPY_PROTECTED` ([downloads.md](downloads.md#parse), [DL-3](../requirements/functional-requirements.md#dl-3)). `supported` stays true: the format is EPUB; the protection is a separate fact.

An EPUB is copy-protected when any of these holds:

- it has the licence of a copy-protection scheme: `META-INF/rights.xml` (Adobe ADEPT), `META-INF/sinf.xml` (Apple FairPlay) or `META-INF/license.lcpl` (Readium LCP);
- its `META-INF/encryption.xml` encrypts an entry with anything other than font obfuscation (`http://www.idpf.org/2008/embedding`, `http://ns.adobe.com/pdf/enc#RC`). Many books that are not protected obfuscate their fonts this way, so `encryption.xml` alone is not enough.

The algorithms are read from `encryption.xml` with a regular expression over its `EncryptionMethod` elements, whatever their namespace prefix: the transfer host may run where there is no `DOMParser`.

PDFs are never copy-protected for now; password-protected PDFs come with the pdf.js ticket.

## The ZIP reader

An EPUB is a ZIP, so the EPUB parser looks inside it with `ZipArchive` (`zip/zip_archive.js`), written on the browser's own `DecompressionStream`: no dependency. The EPUB details and cover will read the OPF with it too.

```js
const archive = await ZipArchive.open(blob)   // reads the central directory at the end of the file, not the whole file
archive.has('META-INF/rights.xml')            // true
const text = await archive.text('META-INF/encryption.xml')
```

- `open` reads the end-of-central-directory record from the last 64 KiB of the blob (its 22 bytes and a comment of up to 65535), then the central directory it points to: two `blob.slice`s, never the whole file. The record is the last signature whose comment ends exactly where the file does, so a comment holding the signature is not mistaken for it.
- `has(name)` is whether the directory lists an entry at that path.
- `text(name)` reads one entry from its local file header, inflates it with `new DecompressionStream('deflate-raw')` when it is deflated (a stored entry is read as it is), and decodes it as UTF-8. It never inflates more than the size the directory declares for the entry, so a crafted book cannot fill the memory.

ZIP64 archives (a ZIP64 locator, or a count, size or offset at its largest value) and archives split over several files are not read: such a file is reported as damaged, never misread. `DocumentError` (`errors.js`) is thrown for any ZIP it cannot read: no end record, a directory that runs past it, an entry that is not where the directory says, a compression method other than stored or deflated, or data that does not inflate. Its message carries offsets and sizes, never the file's name or link ([SE-5](../requirements/non-functional-requirements.md#se-5)).
