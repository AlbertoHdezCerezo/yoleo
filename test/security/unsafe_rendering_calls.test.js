import { readdirSync, readFileSync } from 'node:fs'
import { extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

// Calls that turn a string into markup or code, skipping lit-html's escaping
// and the attribute checks. Data from web pages and the reMarkable cloud
// reaches the UI, and the link widget renders inside other people's pages,
// outside the extension's Content Security Policy.
const UNSAFE_CALLS = {
  unsafeHTML: /\bunsafeHTML\b/,
  unsafeSVG: /\bunsafeSVG\b/,
  unsafeStatic: /\bunsafeStatic\b/,
  innerHTML: /\binnerHTML\b/,
  outerHTML: /\bouterHTML\b/,
  insertAdjacentHTML: /\binsertAdjacentHTML\b/,
  'document.write': /\bdocument\s*\.\s*write/,
  eval: /\beval\b/,
  'new Function': /\bnew\s+Function\b/,
  // Not in the ticket's list; newer ways to parse markup from a string.
  setHTMLUnsafe: /\bsetHTMLUnsafe\b/,
  parseHTMLUnsafe: /\bparseHTMLUnsafe\b/,
  createContextualFragment: /\bcreateContextualFragment\b/
}

// Where a call is allowed, and why. Every entry names one file and one call.
const ALLOWLIST = [
  {
    file: 'src/lib/ui_framework/html/html_tag.js',
    call: 'unsafeStatic',
    reason: 'the tag name, checked against a plain tag name pattern in the constructor'
  },
  {
    file: 'src/lib/ui_framework/components/icon_component.js',
    call: 'unsafeSVG',
    reason: "the icon's shapes, from the fixed set in icons.js; the name rule refuses any other name"
  },
  {
    file: 'src/lib/browser/tab.js',
    call: 'outerHTML',
    reason: "read, never set: the reader's page gives its markup back, which Page parses into an inert DOMParser document that nothing renders"
  }
]

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const SOURCE_EXTENSIONS = ['.js', '.mjs', '.cjs', '.html']

/**
 * @param {string} source
 * @returns {string[]} the unsafe calls the source contains
 */
const unsafeCallsIn = source => Object.keys(UNSAFE_CALLS).filter(call => UNSAFE_CALLS[call].test(source))

/** @returns {{ file: string, call: string }[]} every unsafe call in src/, by file */
const unsafeCallsInSrc = () => readdirSync(join(ROOT, 'src'), { recursive: true })
  .filter(path => SOURCE_EXTENSIONS.includes(extname(path)))
  .map(path => join(ROOT, 'src', path))
  .flatMap(path => unsafeCallsIn(readFileSync(path, 'utf8')).map(call => ({ file: relative(ROOT, path), call })))

const isAllowed = ({ file, call }) => ALLOWLIST.some(entry => entry.file === file && entry.call === call)

describe('unsafe rendering calls', () => {
  test.each([
    ['unsafeHTML', 'unsafeHTML(title)'],
    ['unsafeSVG', "import { unsafeSVG } from 'lit-html/directives/unsafe-svg.js'"],
    ['unsafeStatic', 'unsafeStatic(name)'],
    ['innerHTML', 'element.innerHTML = title'],
    ['outerHTML', 'element.outerHTML = title'],
    ['insertAdjacentHTML', "element.insertAdjacentHTML('beforeend', title)"],
    ['document.write', 'document.write(title)'],
    ['document.write', 'document.writeln(title)'],
    ['eval', 'eval(code)'],
    ['new Function', "new Function('return 1')"],
    ['setHTMLUnsafe', 'element.setHTMLUnsafe(title)'],
    ['parseHTMLUnsafe', 'Document.parseHTMLUnsafe(title)'],
    ['createContextualFragment', 'range.createContextualFragment(title)']
  ])('are detected: %s in %j', (call, source) => {
    expect(unsafeCallsIn(source)).toEqual([call])
  })

  test('are not detected in safe code', () => {
    expect(unsafeCallsIn('element.textContent = title; evaluate(1); const fn = Function.prototype; documentWriter()'))
      .toEqual([])
  })

  test('appear in src/ only where the allowlist allows them', () => {
    expect(unsafeCallsInSrc().filter(found => !isAllowed(found))).toEqual([])
  })

  test('the allowlist names only calls that are still there', () => {
    const found = unsafeCallsInSrc()

    expect(ALLOWLIST.filter(entry => !found.some(({ file, call }) => entry.file === file && entry.call === call)))
      .toEqual([])
  })
})
