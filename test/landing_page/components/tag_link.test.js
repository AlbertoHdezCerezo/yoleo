/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { TagLinkComponent } from '../../../landing_page/components/tag_link_component.js'

// Rendering needs the components' identifiers; Stimulus isn't started.
beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

const draw = (renderArguments) => {
  const container = document.createElement('div')
  document.body.append(container)
  render(TagLinkComponent.render(renderArguments), container)
  return container.querySelector('a')
}

describe('TagLink', () => {
  describe('.render', () => {
    test('is a link to the tag\'s page, named by the tag\'s name', () => {
      const link = draw({ values: { tagId: 'remarkable-cloud' } })

      expect(link.getAttribute('href')).toBe('/bitacora/tags/remarkable-cloud/')
      expect(link.textContent.trim()).toBe('reMarkable cloud')
    })

    test('with a count, follows the name with how many posts carry it, in words for screen readers', () => {
      const link = draw({ values: { tagId: 'story', count: 1 } })

      expect(link.querySelector('[aria-hidden="true"]').textContent).toBe('1')
      expect(link.querySelector('.tw\\:sr-only').textContent).toBe('1 post')
    })

    test('refuses a tag that is not in TAGS', () => {
      expect(() => draw({ values: { tagId: 'stroy' } })).toThrow()
    })
  })
})
