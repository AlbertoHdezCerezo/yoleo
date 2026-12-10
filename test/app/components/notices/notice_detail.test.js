/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { NoticeDetailComponent } from '../../../../src/app/components/notices/notice_detail_component.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const icon = name => ({ values: { name } })

const LINKED_DOWNLOAD = {
  values: { state: 'failed', format: '' },
  slots: { title: 'Quarterly letter, Q3', link: 'letters.example.org/2026/q3/quarterly-letter.pdf', state: 'Failed', stateFacts: '2 attempts' }
}

const detail = ({ surface, values = {}, slots = {} } = {}) => ({
  ...(surface && { surface }),
  values: { kind: 'failed', linkedDownloadLabel: 'The download', ...values },
  slots: {
    title: 'Couldn’t send “Quarterly letter, Q3”',
    kind: 'Failed',
    time: 'Today, 10:48',
    message: 'The website refused access (403).',
    buttons: [
      { variant: 'primary', slots: { default: 'Open the download', leadingVisual: icon('list') } },
      { slots: { default: 'Try again', leadingVisual: icon('retry') } },
      { variant: 'invisible', slots: { default: 'Remove', leadingVisual: icon('trash') } }
    ],
    linkedDownload: LINKED_DOWNLOAD,
    ...slots
  }
})

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const kindLineOf = element => element.querySelector('h2').nextElementSibling
const messageOf = element => element.querySelector('p')
const buttonsOf = element => [...element.querySelectorAll('[data-component="ui--button"]')]
const cardOf = element => element.querySelector('[data-controller="yo-notices--linked-download-card"]')
const wordsOf = node => node.textContent.replace(/\s+/g, ' ').trim()

// The Notices section with a notice open, as its ticket will have it: it hears Remove.
const heard = []
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
  }

  static template () {
    return NoticeDetailComponent.render(detail({
      slots: { buttons: [{ slots: { default: 'Remove', leadingVisual: icon('trash') }, actions: { press: this.boundMethodToChildComponent('remove') } }] }
    }))
  }

  remove () {
    heard.push('remove')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountNotices = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notices.identifier, Notices)
  render(Notices.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-notices--notice-detail"]')
}

afterEach(() => {
  heard.length = 0
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})

describe('NoticeDetail', () => {
  describe('.render', () => {
    test('renders the title as h2, the kind line with the time, the message, the buttons and the download, in that order', async () => {
      const { element } = await mount(NoticeDetailComponent, detail())
      const title = element.querySelector('h2')

      expect(title.textContent.trim()).toBe('Couldn’t send “Quarterly letter, Q3”')
      expect(title.classList).toContain('tw:line-clamp-2')
      expect(wordsOf(kindLineOf(element))).toBe('Failed · Today, 10:48')
      expect(messageOf(element).textContent.trim()).toBe('The website refused access (403).')
      expect([...element.children].map(child => child.localName)).toEqual(['div', 'p', 'div', 'div'])
      expect(element.children[2].contains(buttonsOf(element)[0])).toBe(true)
      expect(element.lastElementChild.contains(cardOf(element))).toBe(true)
    })

    test.each([
      ['onYourRemarkable', 'success', 'tablet'],
      ['failed', 'danger', 'x'],
      ['downloadsWaiting', 'attention', 'pause'],
      ['connection', 'attention', 'cloud-off'],
      ['nearing50Days', 'attention', 'hourglass'],
      ['accessWithdrawn', 'danger', 'no-access']
    ])('a %s notice has a %s kind line led by the %s icon, as StateLabel says, which wraps', async (kind, tone, name) => {
      const { element } = await mount(NoticeDetailComponent, detail({ values: { kind } }))

      expect(kindLineOf(element).dataset.wrap).toBe('true')
      expect(kindLineOf(element).dataset.tone).toBe(tone)
      expect(kindLineOf(element).querySelector('svg').getAttribute('data-yo-ui--icon-name-value')).toBe(name)
    })

    test('gives the title the id <id>-title and tabindex -1, so a view can move focus to it', async () => {
      const { element } = await mount(NoticeDetailComponent, { ...detail(), id: 'notice-7-detail' })
      const title = element.querySelector('h2')

      expect(title.id).toBe('notice-7-detail-title')
      expect(title.getAttribute('tabindex')).toBe('-1')
    })

    test('renders the message as a paragraph in the interface font', async () => {
      const { element } = await mount(NoticeDetailComponent, detail())

      expect(messageOf(element).dataset.font).toBe('ui')
      expect(messageOf(element).dataset.size).toBe('medium')
    })

    test.each([
      [undefined, 'popup', 'xsmall'],
      ['sidePanel', 'sidePanel', 'xsmall'],
      ['manager', 'manager', 'small']
    ])('on the %s surface, writes data-surface="%s" and draws an %s title', async (surface, written, size) => {
      const { element } = await mount(NoticeDetailComponent, detail({ surface }))

      expect(element.dataset.surface).toBe(written)
      expect(element.querySelector('h2').dataset.size).toBe(size)
    })

    test('in the Manager, keeps the pane at most 640px wide', async () => {
      const { element } = await mount(NoticeDetailComponent, detail({ surface: 'manager' }))

      expect(element.classList).toContain('tw:max-w-160')
    })

    test('renders the buttons small, in the caller\'s order and variants', async () => {
      const { element } = await mount(NoticeDetailComponent, detail())

      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Open the download', 'Try again', 'Remove'])
      expect(buttonsOf(element).map(button => button.dataset.size)).toEqual(['small', 'small', 'small'])
      expect(buttonsOf(element).map(button => button.dataset.variant)).toEqual(['primary', 'default', 'invisible'])
    })

    test('a press runs the caller\'s method', async () => {
      const element = await mountNotices()

      buttonsOf(element)[0].click()

      expect(heard).toEqual(['remove'])
    })

    test('without buttons, draws no row for them', async () => {
      const { element } = await mount(NoticeDetailComponent, detail({ slots: { buttons: [] } }))

      expect(element.children).toHaveLength(3)
      expect(buttonsOf(element)).toHaveLength(0)
    })

    test('with a linked download, renders its label as an eyebrow in an h3, then the card', async () => {
      const { element } = await mount(NoticeDetailComponent, detail())
      const heading = element.querySelector('h3')

      expect(heading.textContent.trim()).toBe('The download')
      expect(heading.firstElementChild.dataset.component).toBe('ui--eyebrow')
      expect(heading.nextElementSibling).toBe(cardOf(element))
      expect(cardOf(element).textContent).toContain('Quarterly letter, Q3')
    })

    test('without a linked download, renders neither the label nor the card', async () => {
      const { element } = await mount(NoticeDetailComponent, detail({ values: { kind: 'connection', linkedDownloadLabel: '' }, slots: { linkedDownload: undefined } }))

      expect(element.querySelector('h3')).toBeNull()
      expect(cardOf(element)).toBeNull()
      expect(element.children).toHaveLength(3)
    })

    test('is refused when the kind is not one of a notice\'s', () => {
      expect(errorFrom(() => NoticeDetailComponent.render(detail({ values: { kind: 'failure' } })))).toBeInstanceOf(ArgumentError)
    })

    test('is refused on a surface it does not know', () => {
      expect(errorFrom(() => NoticeDetailComponent.render(detail({ surface: 'widget' })))).toBeInstanceOf(ArgumentError)
    })

    test.each(['title', 'kind', 'time', 'message'])('is refused without its %s', (name) => {
      const args = detail()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => NoticeDetailComponent.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })

    test('is refused with a linked download but no label for it', () => {
      expect(errorFrom(() => NoticeDetailComponent.render(detail({ values: { linkedDownloadLabel: '' } })))).toBeInstanceOf(ArgumentError)
    })
  })
})
