/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { ReleaseSummaryComponent } from '../../../landing_page/components/release_summary_component.js'

const release = {
  version: '1.0.0',
  id: 'release-1.0.0',
  title: 'First public version',
  date: '2026-12-08',
  highlights: ['Downloads from any page', 'A folder per website'],
  html: '<p>Thanks to the beta testers.</p>'
}

beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (values) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(ReleaseSummaryComponent.render({ id: release.id, values }), container)
  return container.querySelector('article')
}

describe('ReleaseSummary', () => {
  describe('.render', () => {
    test('has the release\'s id, for the links that lead to it', () => {
      expect(draw({ release }).id).toBe('release-1.0.0')
    })

    test('titles it with its version, and says when it came out and what it is', () => {
      const article = draw({ release, level: 2 })

      expect(article.querySelector('h2').textContent.trim()).toBe('YoLeo 1.0.0')
      expect(article.textContent).toContain('8 December 2026 · First public version')
    })

    test('lists its highlights, and leaves its notes out', () => {
      const article = draw({ release })

      expect([...article.querySelectorAll('li')].map((item) => item.textContent.trim())).toEqual(release.highlights)
      expect(article.textContent).not.toContain('Thanks to the beta testers.')
    })

    test('where it shows its notes, follows the highlights with them', () => {
      expect(draw({ release, showsNotes: true }).textContent).toContain('Thanks to the beta testers.')
    })
  })
})
