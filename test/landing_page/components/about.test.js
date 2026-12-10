/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { AboutComponent } from '../../../landing_page/components/about_component.js'

const words = (element) => element.textContent.replace(/\s+/g, ' ').trim()

const renderAbout = () => {
  const container = document.createElement('div')
  document.body.append(container)
  render(AboutComponent.render({ id: 'about' }), container)
  return container.firstElementChild
}

const questionsOf = (about) => [...about.querySelectorAll('h3 button')]
const answerOf = (about, question) => about.querySelector(`#${question.getAttribute('aria-controls')}`)

// the components' identifiers, which rendering them needs
beforeAll(() => register(new Application(), { Ui, Webpage }))
afterEach(() => document.body.replaceChildren())

describe('About', () => {
  describe('.render', () => {
    test('is a section with the id it is given, named by its eyebrow', () => {
      const about = renderAbout()

      expect(about.localName).toBe('section')
      expect(about.id).toBe('about')
      expect(words(document.getElementById(about.getAttribute('aria-labelledby')))).toBe('About the project')
    })

    test('asks the five questions, in order, with the first one open', () => {
      const about = renderAbout()

      expect(questionsOf(about).map(words)).toEqual([
        'What is YoLeo?', 'Is it made by reMarkable?', 'Where does my data go?', 'Is it free?', 'Who makes it?'
      ])
      expect(questionsOf(about).map(question => question.getAttribute('aria-expanded'))).toEqual(['true', 'false', 'false', 'false', 'false'])
    })

    test('says reMarkable does not make YoLeo (CP-3)', () => {
      const about = renderAbout()

      expect(words(answerOf(about, questionsOf(about)[1]))).toContain('not made by, endorsed by or affiliated with reMarkable AS')
    })

    test('says YoLeo keeps no data about you on any server', () => {
      const about = renderAbout()

      expect(words(answerOf(about, questionsOf(about)[2]))).toContain('YoLeo keeps no data about you on any server, so there is nothing to retrieve')
    })

    test('links the story post in the Bitácora and the source code, which opens in a new tab', () => {
      const about = renderAbout()
      const story = [...about.querySelectorAll('a')].find(link => words(link) === 'Read the story')
      const source = [...about.querySelectorAll('a')].find(link => words(link).startsWith('Source code on GitHub'))

      expect(story.getAttribute('href')).toMatch(/^\/bitacora\/.+/)
      expect(source.getAttribute('href')).toBe('https://github.com/AlbertoHdezCerezo/yoleo')
      expect(source.getAttribute('target')).toBe('_blank')
    })
  })
})
