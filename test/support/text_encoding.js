import { TextDecoder, TextEncoder } from 'node:util'

// jsdom has no TextEncoder or TextDecoder, which the browser and Node have: the file kinds create them when they
// load, and the website's components import them through the hero's demo (Downloads.Preview).
if (globalThis.TextEncoder === undefined) Object.assign(globalThis, { TextEncoder, TextDecoder })
