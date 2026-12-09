import { readFile } from 'node:fs/promises'
import postcss from 'postcss'
import tailwindcss from '@tailwindcss/postcss'

// Compiles YoLeo's real stylesheet entry the way a release build does
// (Lightning CSS optimisation on, minification off for readability).
const compile = async () => {
  const from = 'src/app/styles/yoleo.css'
  const css = await readFile(from, 'utf8')
  const result = await postcss([tailwindcss({ optimize: { minify: false } })]).process(css, { from })
  return result.css
}

// The declarations of every rule whose selector is exactly `selector`, joined: the release build splits a
// rule around a declaration it adds a fallback for (color-mix() goes in an @supports block of its own).
const block = (css, selector) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return [...css.matchAll(new RegExp(`(?:^|[{}])\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g'))].map(match => match[1]).join('')
}

let css

beforeAll(async () => {
  css = await compile()
})

describe('setup', () => {
  describe('Graphite Galley theme', () => {
    const theme = () => block(css, ':root, [data-theme="graphite-galley"]')

    test('is the default theme and can be picked by attribute on any element', () => {
      expect(theme()).toContain('--yo-gray-50: #faf9f7')
    })

    test('defines each semantic token once, for light and dark, with light-dark()', () => {
      expect(theme()).toMatch(/--yo-page: light-dark\(var\(--yo-gray-50\), var\(--yo-gray-900\)\)/)
      expect(theme()).toMatch(/--yo-ink: light-dark\(var\(--yo-gray-900\), var\(--yo-gray-50\)\)/)
      expect(theme()).toMatch(/--yo-danger: light-dark\(var\(--yo-red-700\), var\(--yo-red-300\)\)/)
      expect(theme()).toMatch(/--yo-focus: light-dark\(var\(--yo-gray-900\), var\(--yo-gray-50\)\)/)
    })

    test('defines the backdrop behind a modal: the same veil of gray 950 in light and dark', () => {
      expect(theme()).toMatch(/--yo-backdrop: color-mix\(in srgb, var\(--yo-gray-950\) 55%, transparent\)/)
      expect(css).toMatch(/::backdrop\s*\{\s*background-color: var\(--yo-backdrop\)/)
    })

    test('keeps light-dark() through the release build instead of polyfilling it', () => {
      // A polyfill would resolve the token once, where it is declared,
      // and a nested [data-appearance] could no longer flip it.
      expect(css).not.toContain('--lightningcss-light')
    })

    test('uses Literata for content and Instrument Sans for the interface', () => {
      expect(theme()).toContain('"Literata Variable"')
      expect(theme()).toContain('"Instrument Sans Variable"')
    })
  })

  describe('appearance', () => {
    test('follows the browser unless data-appearance says otherwise', () => {
      expect(block(css, ':root')).toContain('color-scheme: light dark')
      expect(css).toMatch(/\[data-appearance="light"\]\s*\{\s*color-scheme: light/)
      expect(css).toMatch(/\[data-appearance="dark"\]\s*\{\s*color-scheme: dark/)
    })

    test('swaps the checkbox images, which light-dark() cannot pick, in dark', () => {
      expect(css).toMatch(/\[data-appearance="dark"\]\s*\{[^}]*--yo-check-image/)
      expect(css).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\[data-appearance="light"\]\)\s*\{[^}]*--yo-check-image/)
    })

    test('leaves the checkbox images out of the theme rule, so a themed element keeps the appearance around it', () => {
      expect(block(css, ':root, [data-theme="graphite-galley"]')).not.toContain('--yo-check-image')
      expect(block(css, ':root, [data-theme="graphite-galley"]')).not.toContain('--yo-dash-image')
    })

    test('sets the light checkbox images back on a light element inside a dark one', () => {
      // Light marks are drawn in gray-50 (%23FAF9F7), dark ones in gray-900.
      const light = css.match(/\[data-appearance="light"\]\s*\{([^}]*--yo-check-image[^}]*)\}/)?.[1] ?? ''
      expect(light).toMatch(/--yo-check-image: url\("[^"]*%23FAF9F7/i)
      expect(light).toMatch(/--yo-dash-image: url\("[^"]*%23FAF9F7/i)
    })

    test('has no dark: variant: dark is only another value of the same tokens', async () => {
      const source = await readFile('src/app/styles/theme.css', 'utf8')
      expect(source).not.toContain('@custom-variant')
    })
  })
})
