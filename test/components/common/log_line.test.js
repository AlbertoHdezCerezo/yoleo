/**
 * @jest-environment jsdom
 */
import { LogLineController } from '../../../src/components/common/log_line_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const DATETIME = '2026-12-06T11:02:18'
const TIME = '11:02:18'
const MESSAGE = '40.0 of 62.4 MB sent…'

const COLOURS = ['tw:text-ink', 'tw:text-ink-muted', 'tw:text-success', 'tw:text-attention', 'tw:text-danger']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const lineWith = (options = {}) => ({ values: { datetime: DATETIME }, slots: { time: TIME, default: MESSAGE }, ...options })

const timeOf = element => element.querySelector('time')
const messageOf = element => element.lastElementChild
const iconOf = element => messageOf(element).querySelector('[data-controller="yo-common--icon"]')

describe('LogLine', () => {
  describe('.render', () => {
    test('renders an li with the time in a 60px column, then the message, plain', async () => {
      const { element } = await mount(LogLineController, lineWith())

      expect(element.localName).toBe('li')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:grid', 'tw:grid-cols-[60px_minmax(0,1fr)]', 'tw:gap-x-2.5', 'tw:text-ink']))
      expect(element.dataset.tone).toBe('plain')
      expect(element.firstElementChild).toBe(timeOf(element))
      expect(messageOf(element).textContent).toBe(MESSAGE)
      expect(iconOf(element)).toBeNull()
    })

    test('the time is a <time> with the line\'s datetime, the shown text, muted and in tabular figures', async () => {
      const { element } = await mount(LogLineController, lineWith())
      const time = timeOf(element)

      expect(time.getAttribute('datetime')).toBe(DATETIME)
      expect(time.textContent).toBe(TIME)
      expect([...time.classList]).toEqual(expect.arrayContaining(['tw:text-ink-muted', 'tw:font-normal', 'tw:tabular-nums']))
    })

    test.each([
      ['muted', 'tw:text-ink-muted'],
      ['success', 'tw:text-success']
    ])('the %s tone colours the line %s, with no icon', async (tone, colour) => {
      const { element } = await mount(LogLineController, lineWith({ tone }))

      expect(element.dataset.tone).toBe(tone)
      expect(element.classList).toContain(colour)
      COLOURS.filter(other => other !== colour).forEach(other => expect(element.classList).not.toContain(other))
      expect(iconOf(element)).toBeNull()
    })

    test.each([
      ['attention', 'tw:text-attention'],
      ['danger', 'tw:text-danger']
    ])('the %s tone colours the line %s, semibold, and leads the message with a hidden alert icon', async (tone, colour) => {
      const { element } = await mount(LogLineController, lineWith({ tone }))
      const icon = iconOf(element)

      expect(element.dataset.tone).toBe(tone)
      expect([...element.classList]).toEqual(expect.arrayContaining([colour, 'tw:font-semibold']))
      COLOURS.filter(other => other !== colour).forEach(other => expect(element.classList).not.toContain(other))
      expect(messageOf(element).firstElementChild).toBe(icon)
      expect(icon.getAttribute('data-yo-common--icon-name-value')).toBe('alert')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
    })

    test('the message can be a template', async () => {
      const { element } = await mount(LogLineController, lineWith({ slots: { time: TIME, default: html`Found <strong>/YoLeo</strong>.` } }))

      expect(messageOf(element).querySelector('strong').textContent).toBe('/YoLeo')
    })

    test('an unknown tone is refused', () => {
      expect(() => LogLineController.render(lineWith({ tone: 'info' }))).toThrow(ArgumentError)
    })

    test.each([
      ['the datetime', { slots: { time: TIME, default: MESSAGE } }],
      ['the time', { values: { datetime: DATETIME }, slots: { default: MESSAGE } }],
      ['the message', { values: { datetime: DATETIME }, slots: { time: TIME } }]
    ])('a line without %s is refused', (_, options) => {
      const error = errorFrom(() => LogLineController.render(options))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--log-line')
    })

    test('renders only as an li', () => {
      expect(() => LogLineController.render(lineWith({ tag: 'div' }))).toThrow(ArgumentError)
    })
  })
})
