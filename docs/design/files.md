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
  parsed_file.js            ParsedFile                 what was learnt: format, supported
  parsers/
    pdf_parser.js           PdfParser
    epub_parser.js          EpubParser
  signatures.js             the formats YoLeo only names (html, zip, png, …)
  bytes.js                  comparing bytes
```

## The bytes decide

A file's name, its extension and the `Content-Type` the site sent are claims; the bytes are what the reMarkable will open. A link to `report.pdf` can answer with a sign-in page, and a book can be served as `application/octet-stream` with no name at all. So the format is read from the file's first bytes, its signature, and nothing else.

## How a file is parsed

```js
const parsed = await new FileParser().parse(blob)
parsed.format      // 'pdf' | 'epub' | 'html' | 'zip' | … | 'empty' | 'unknown'
parsed.supported   // true when a format parser handled it
parsed.toObject()  // { format, supported }: plain data, to cross from the transfer host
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

  // async parse (blob)               // inherited: a supported ParsedFile in its format
}
```

For now a format parser extracts the format only, which `BaseFormatParser#parse` does for every format parser.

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
