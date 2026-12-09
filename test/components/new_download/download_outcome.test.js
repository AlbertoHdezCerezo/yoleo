/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { DownloadOutcomeController } from '../../../src/components/new_download/download_outcome_controller.js'
import { BaseComponent, html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const TITLE = 'Download started'
const SENTENCE = 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.'
const DETAILS = {
  slots: {
    items: [
      { slots: { term: 'Name', default: 'Attention Is All You Need' } },
      { slots: { term: 'Folder', default: '/YoLeo' } }
    ]
  }
}
const SLOTS = { title: TITLE, details: DETAILS, default: SENTENCE, follow: 'Follow it in YoLeo' }
const TERM_COLUMN = 'tw:data-[layout=columns]:grid-cols-[4rem_minmax(0,1fr)]'
const GAPS = { roomy: 'tw:gap-7', compact: 'tw:gap-4' }

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const componentOf = (element, name) => element.querySelector(`[data-component="common--${name}"]`)
const childrenOf = element => [...element.children]

// The view that shows the outcome once the download has started, as New download will.
const followed = []
class NewDownloadView extends BaseComponent {
  static {
    this.identifier = 'yo-test--new-download-view'
  }

  static template () {
    return html`${DownloadOutcomeController.render({
      slots: {
        ...SLOTS,
        follow: { slots: { default: 'Follow it in YoLeo' }, actions: { press: this.boundMethodToChildComponent('followDownload') } }
      }
    })}`
  }

  followDownload () {
    followed.push('followDownload')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountView = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(NewDownloadView.identifier, NewDownloadView)
  render(NewDownloadView.render(), container)
  await application.start()
  return container
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  followed.length = 0
})

describe('DownloadOutcome', () => {
  describe('.render', () => {
    test('renders a status region with the badge row, the details, the sentence and the follow button, in that order', async () => {
      const { element } = await mount(DownloadOutcomeController, { slots: SLOTS })
      const [badgeRow, details, sentence, follow] = childrenOf(element)

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('status')
      expect(childrenOf(element)).toHaveLength(4)
      expect(badgeRow.textContent.trim()).toBe(TITLE)
      expect(details.dataset.component).toBe('common--description-list')
      expect(sentence.localName).toBe('p')
      expect(sentence.textContent).toBe(SENTENCE)
      expect(follow.dataset.component).toBe('common--button')
    })

    test('the badge is a hidden check, next to the title in success', async () => {
      const { element } = await mount(DownloadOutcomeController, { slots: SLOTS })
      const [badge, title] = childrenOf(element.firstElementChild)

      expect(badge.getAttribute('aria-hidden')).toBe('true')
      expect(badge.classList).toContain('tw:bg-success')
      expect(componentOf(badge, 'icon').getAttribute('data-yo-common--icon-name-value')).toBe('check')
      expect(title.dataset).toMatchObject({ component: 'common--text', tone: 'success', weight: 'semibold' })
      expect(title.textContent).toBe(TITLE)
    })

    test('the details are a small DescriptionList with the boards\' term column', async () => {
      const { element } = await mount(DownloadOutcomeController, { slots: SLOTS })
      const details = componentOf(element, 'description-list')

      expect(details.dataset).toMatchObject({ size: 'small', layout: 'columns' })
      expect(details.classList).toContain(TERM_COLUMN)
      expect([...details.querySelectorAll('dt')].map(term => term.textContent)).toEqual(['Name', 'Folder'])
    })

    test('the follow button is a block default Button with an arrow before its label, whatever the caller passes', async () => {
      const { element } = await mount(DownloadOutcomeController, {
        slots: { ...SLOTS, follow: { variant: 'primary', block: false, slots: { default: 'Follow it in YoLeo' } } }
      })
      const follow = componentOf(element, 'button')

      expect(follow.dataset).toMatchObject({ variant: 'default', block: 'true' })
      expect(componentOf(follow, 'icon').getAttribute('data-yo-common--icon-name-value')).toBe('arrow-right')
      expect(follow.textContent.trim()).toBe('Follow it in YoLeo')
    })

    test.each(Object.entries(GAPS))('spacing %s writes its data attribute and gap', async (spacing, gap) => {
      const { element } = await mount(DownloadOutcomeController, { spacing, slots: SLOTS })

      expect(element.dataset.spacing).toBe(spacing)
      expect(element.classList).toContain(gap)
    })

    test('is roomy by default', async () => {
      const { element } = await mount(DownloadOutcomeController, { slots: SLOTS })

      expect(element.dataset.spacing).toBe('roomy')
      expect(element.classList).toContain(GAPS.roomy)
      expect(element.classList).not.toContain(GAPS.compact)
    })

    test.each(Object.keys(SLOTS))('without the %s slot it raises an ArgumentError', (slot) => {
      const slots = Object.fromEntries(Object.entries(SLOTS).filter(([name]) => name !== slot))

      expect(errorFrom(() => DownloadOutcomeController.render({ slots }))).toBeInstanceOf(ArgumentError)
    })

    test('a press on the follow button runs the caller\'s method', async () => {
      const container = await mountView()

      componentOf(container, 'button').click()

      expect(followed).toEqual(['followDownload'])
    })
  })
})
