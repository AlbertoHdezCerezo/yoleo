import { TextDecoder, TextEncoder } from 'node:util'

// jsdom has no TextEncoder or TextDecoder, which the files library builds when it loads (src/lib/files/file_head.js):
// a component spec reaches it through the app layout, which imports the page managers.
globalThis.TextEncoder ??= TextEncoder
globalThis.TextDecoder ??= TextDecoder
