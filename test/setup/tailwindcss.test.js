import { readFile } from 'node:fs/promises'
import postcss from 'postcss'
import tailwindcss from '@tailwindcss/postcss'

// Runs the same PostCSS + Tailwind pipeline the bundlers run, against
// YoLeo's real stylesheet entry and source tree, with the production
// optimisation (Lightning CSS) on, as in a release build.
const compile = async () => {
  const from = 'src/app/styles/yoleo.css'
  const css = await readFile(from, 'utf8')
  const result = await postcss([tailwindcss({ optimize: { minify: false } })]).process(css, { from })
  return result.css
}

// Class names in this file are assembled at runtime: a literal would be
// picked up by Tailwind's content scanner (it scans this file too) and
// the utility would then be emitted, defeating the assertion.
const utility = (...parts) => new RegExp(`\\.tw\\\\:${parts.join('-')}(?![\\w-])`)

let css

beforeAll(async () => {
  css = await compile()
})

describe('setup', () => {
  describe('TailwindCSS', () => {
    test('emits the Tailwind v4 layered stylesheet with tw-prefixed utilities', () => {
      expect(css).toContain('@layer')
      expect(css).toMatch(utility('flex'))
    })

    test('generates utilities for the semantic tokens', () => {
      expect(css).toMatch(utility('bg', 'page'))
      expect(css).toMatch(utility('text', 'ink'))
      expect(css).toMatch(utility('font', 'ui'))
      expect(css).toMatch(utility('font', 'content'))
    })

    test('generates no utilities for Tailwind\'s default palette, radii or blurred shadows', async () => {
      const probe = ['bg-blue-500', 'text-gray-900', 'rounded-lg', 'shadow-md']
        .map((name) => `tw:${name}`).join(' ')
      const { css: probed } = await postcss([tailwindcss()]).process(
        `@import "tailwindcss" prefix(tw) source(none); @import "./theme.css"; @source inline("${probe}");`,
        { from: 'src/app/styles/probe.css' }
      )

      expect(probed).not.toMatch(utility('bg', 'blue', '500'))
      expect(probed).not.toMatch(utility('text', 'gray', '900'))
      expect(probed).not.toMatch(utility('rounded', 'lg'))
      expect(probed).not.toMatch(utility('shadow', 'md'))
    })

    test('does not emit utilities that no source file uses', () => {
      expect(css).not.toMatch(utility('min', 'w', '48'))
    })
  })
})
