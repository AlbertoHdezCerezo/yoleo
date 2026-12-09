// Files: what a file held in memory is, from its bytes. See docs/design/files.md.
// The kinds come first: they and BaseFile import each other, and loading kinds/index.js first
// lets base_file.js finish before any kind extends BaseFile. Import the library from here.
export * from './kinds/index.js'
export { BaseFile } from './base_file.js'
export { FileHead } from './file_head.js'
