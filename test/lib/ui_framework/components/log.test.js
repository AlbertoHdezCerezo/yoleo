/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { LogComponent } from '../../../../src/lib/ui_framework/components/log_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const line = (time, message, options = {}) => ({ ...options, values: { datetime: `2026-12-06T${time}` }, slots: { time, default: message } })

const LINES = [
  line('10:48:30', 'Looked inside the file: a PDF, 48 pages.'),
  line('10:48:31', 'Compared its size, 62.4 MB, with Default’s limit, 50 MB.'),
  line('10:48:31', 'Too large for this configuration.', { tone: 'danger' })
]

const BOX = ['tw:list-none', 'tw:px-3', 'tw:py-2.5', 'tw:gap-1.5', 'tw:bg-sunk', 'tw:font-ui', 'tw:text-xs', 'tw:leading-4.5']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

/** @returns {{ time: string, message: string }[]} each line's shown time and message, in order */
const linesOf = (element) => [...element.children].map(item => ({
  time: item.querySelector('time').textContent,
  message: item.querySelector('time + span').textContent
}))

describe('Log', () => {
  describe('.render', () => {
    test('renders an ol in a sunk box with one LogLine per line, in order', async () => {
      const { element } = await mount(LogComponent, { slots: { lines: LINES } })

      expect(element.localName).toBe('ol')
      expect([...element.classList]).toEqual(expect.arrayContaining(BOX))
      expect([...element.children].map(item => item.dataset.controller)).toEqual(Array(3).fill('yo-ui--log-line'))
      expect(linesOf(element)).toEqual([
        { time: '10:48:30', message: 'Looked inside the file: a PDF, 48 pages.' },
        { time: '10:48:31', message: 'Compared its size, 62.4 MB, with Default’s limit, 50 MB.' },
        { time: '10:48:31', message: 'Too large for this configuration.' }
      ])
    })

    test('is not a live region, so new lines are not announced', async () => {
      const { element } = await mount(LogComponent, { slots: { lines: LINES } })

      expect(element.getAttribute('role')).toBeNull()
      expect(element.getAttribute('aria-live')).toBeNull()
    })

    test.each([
      ['missing', {}],
      ['empty', { lines: [] }]
    ])('%s lines are refused', (_, slots) => {
      const error = errorFrom(() => LogComponent.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--log')
    })

    test('renders only as an ol', () => {
      expect(() => LogComponent.render({ tag: 'ul', slots: { lines: LINES } })).toThrow(ArgumentError)
    })

    test('a new line renders the lines again, appended', async () => {
      const { element } = await mount(LogComponent, { slots: { lines: LINES.slice(0, 2) } })

      render(LogComponent.render({ slots: { lines: LINES } }), element.parentElement)

      expect(linesOf(element).map(({ time }) => time)).toEqual(['10:48:30', '10:48:31', '10:48:31'])
    })
  })
})
