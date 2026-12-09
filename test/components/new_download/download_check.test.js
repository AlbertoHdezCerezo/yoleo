/**
 * @jest-environment jsdom
 */
import { DownloadCheckController } from '../../../src/components/new_download/download_check_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const SENT_BEFORE = { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' }
const COULD_NOT_READ = { title: 'Couldn’t read the document', default: 'The website answered “not found” (404). Check the link, or try again later.' }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.firstElementChild
const iconNameOf = element => iconOf(element).getAttribute('data-yo-common--icon-name-value')
const titleOf = element => element.lastElementChild.firstElementChild
const sentenceOf = element => element.lastElementChild.lastElementChild

describe('DownloadCheck', () => {
  describe('.render', () => {
    test('renders a list item in the attention tone: the alert icon, the title, then the sentence', async () => {
      const { element } = await mount(DownloadCheckController, { slots: SENT_BEFORE })

      expect(element.localName).toBe('li')
      expect(element.dataset.tone).toBe('attention')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:flex', 'tw:gap-2.5', 'tw:px-3', 'tw:py-2.5']))
      expect(iconOf(element).dataset.controller).toBe('yo-common--icon')
      expect(iconNameOf(element)).toBe('alert')
      expect(titleOf(element).textContent).toBe(SENT_BEFORE.title)
      expect(sentenceOf(element).textContent).toBe(SENT_BEFORE.default)
    })

    test.each([
      ['attention', 'alert', 'tw:*:data-[component=common--icon]:text-attention', 'tw:*:data-[component=common--icon]:text-danger'],
      ['danger', 'no-access', 'tw:*:data-[component=common--icon]:text-danger', 'tw:*:data-[component=common--icon]:text-attention']
    ])('the %s tone draws the %s icon in its colour', async (tone, icon, colour, otherColour) => {
      const { element } = await mount(DownloadCheckController, { tone, slots: COULD_NOT_READ })

      expect(element.dataset.tone).toBe(tone)
      expect(iconNameOf(element)).toBe(icon)
      expect(element.classList).toContain(colour)
      expect(element.classList).not.toContain(otherColour)
    })

    test('sets the icon 2px lower, to sit on the title\'s first line', async () => {
      const { element } = await mount(DownloadCheckController, { slots: SENT_BEFORE })

      expect(iconOf(element).classList).toContain('tw:mt-0.5')
    })

    test('writes the title at 13px semibold and the sentence at 12px muted, in the interface font', async () => {
      const { element } = await mount(DownloadCheckController, { slots: SENT_BEFORE })

      expect([...titleOf(element).classList]).toEqual(expect.arrayContaining(['tw:font-ui', 'tw:text-[13px]', 'tw:font-semibold']))
      expect(titleOf(element).classList).not.toContain('tw:text-sm')
      expect([...sentenceOf(element).classList]).toEqual(expect.arrayContaining(['tw:font-ui', 'tw:text-xs', 'tw:leading-[18px]', 'tw:text-ink-muted']))
      expect(sentenceOf(element).classList).not.toContain('tw:data-[font=ui]:leading-4')
    })

    test('places a template in the sentence, such as one with a link', async () => {
      const sentence = html`48 MB; the limit is 20 MB. <a href="#configurations">Change it in Configurations</a>`
      const { element } = await mount(DownloadCheckController, { tone: 'danger', slots: { title: 'Larger than your limit for arxiv.org', default: sentence } })

      expect(sentenceOf(element).querySelector('a').textContent).toBe('Change it in Configurations')
    })

    test('refuses a tone other than attention or danger', () => {
      expect(errorFrom(() => DownloadCheckController.render({ tone: 'success', slots: SENT_BEFORE }))).toBeInstanceOf(ArgumentError)
    })

    test.each([
      ['title', { default: SENT_BEFORE.default }],
      ['sentence', { title: SENT_BEFORE.title }]
    ])('refuses a check without its %s', (_, slots) => {
      expect(errorFrom(() => DownloadCheckController.render({ slots }))).toBeInstanceOf(ArgumentError)
    })
  })
})
