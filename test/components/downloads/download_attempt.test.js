/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { Attempt } from '../../../src/app/models/attempt.js'
import DownloadAttempt from '../../../src/components/downloads/download_attempt_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'

const step = (title, extra) => ({
  slots: {
    default: title,
    leadingVisual: { values: { name: 'globe' } },
    descriptions: [{ tone: 'success', slots: { state: 'Done', default: '11:02:07 · 2 s' } }],
    extra: html`<p class="extra">${extra}</p>`
  }
})

const STEPS = [step('Read the page', 'read log'), step('Download the file', 'download log')]
const NOT_REACHED = { slots: { default: 'Check the document, send it', descriptions: [{ slots: { default: '2 steps not reached yet' } }] } }

const attempt = ({ values = {}, slots = {} } = {}) => ({
  id: 'attempt-1',
  values: { state: 'reading', open: true, showLabel: 'Show steps', hideLabel: 'Hide steps', ...values },
  slots: {
    heading: 'Attempt 1',
    state: 'Downloading',
    time: 'Today, 11:41 · 9 s so far',
    summary: '1 done, on step 2 of 4',
    steps: STEPS,
    ...slots
  }
})

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const labelOf = element => element.querySelector('[data-component="common--label"]')
const foldRowOf = element => element.querySelector('header + button')
const stepsOf = element => element.querySelector('ul')
const rowsOf = element => [...(stepsOf(element)?.children ?? [])]
const stepButtonOf = row => row.querySelector('button[aria-expanded]')
const expandedOf = element => rowsOf(element).map(row => stepButtonOf(row)?.getAttribute('aria-expanded') ?? null)
const extrasOf = element => rowsOf(element).map(row => row.querySelector('.extra')?.textContent ?? null)
// the card's own, not the fold row Button's
const liveRegionOf = element => element.querySelector(':scope > [aria-live="polite"]')

/** What the parent renders next: the same container, with new arguments. */
const rerender = async (element, args) => {
  render(DownloadAttempt.render(args), element.parentElement)
  await nextTick()
}

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})

describe('DownloadAttempt', () => {
  describe('.render', () => {
    test('renders an article named by its heading, with its state, time and summary', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      const heading = element.querySelector('h3')

      expect(element.localName).toBe('article')
      expect(element.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(heading.textContent.trim()).toBe('Attempt 1')
      expect(labelOf(element).textContent.trim()).toBe('Downloading')
      expect(element.querySelector('header').textContent).toContain('Today, 11:41 · 9 s so far')
      expect(foldRowOf(element).textContent).toContain('1 done, on step 2 of 4')
    })

    test.each([
      ['reading', 'emphasis', 'false', 'download-tray'],
      ['sending', 'emphasis', 'false', 'upload'],
      ['paused', 'default', 'false', 'pause'],
      ['interrupted', 'attention', 'false', 'pulse'],
      ['cancelled', 'default', 'false', 'square'],
      ['failed', 'danger', 'true', 'no-access'],
      ['onYourRemarkable', 'success', 'true', 'check']
    ])('a %s attempt has a %s Label, solid %s, led by the %s icon, as StateLabel says', async (state, variant, solid, icon) => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state } }))
      const label = labelOf(element)

      expect(label.dataset.variant).toBe(variant)
      expect(label.dataset.solid).toBe(solid)
      expect(label.querySelector('svg').getAttribute('data-yo-common--icon-name-value')).toBe(icon)
    })

    test('renders the heading at the level given', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { headingTag: 'h4' } }))

      expect(element.querySelector('h4').textContent.trim()).toBe('Attempt 1')
    })

    test('renders the details as a small DescriptionList in the header', async () => {
      const details = { slots: { items: [{ slots: { term: 'Folder', default: '/YoLeo' } }] } }
      const { element } = await mount(DownloadAttempt, attempt({ slots: { details } }))
      const list = element.querySelector('header dl')

      expect(list.dataset.size).toBe('small')
      expect(list.querySelector('dt').textContent).toBe('Folder')
    })

    test('renders the progress with its words beside it, which the bar also says', async () => {
      const progress = { values: { value: 38, label: 'Attempt 1' } }
      const { element } = await mount(DownloadAttempt, attempt({ values: { progressText: '38% · step 2 of 4' }, slots: { progress } }))
      const bar = element.querySelector('header [role="progressbar"]')

      expect(bar.getAttribute('aria-valuenow')).toBe('38')
      expect(bar.getAttribute('aria-valuetext')).toBe('38% · step 2 of 4')
      expect(bar.dataset.paused).toBe('false')
      expect(bar.nextElementSibling.textContent).toBe('38% · step 2 of 4')
      expect(bar.nextElementSibling.getAttribute('aria-hidden')).toBe('true')
    })

    test('draws a paused attempt\'s bar paused', async () => {
      const progress = { values: { value: 45, label: 'Attempt 1' } }
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'paused', progressText: '45%' }, slots: { progress } }))

      expect(element.querySelector('[role="progressbar"]').dataset.paused).toBe('true')
    })

    test('when open, the fold row hides the steps it controls', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      const button = foldRowOf(element)

      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(button.getAttribute('aria-controls')).toBe(stepsOf(element).id)
      expect(button.textContent).toContain('Hide steps')
    })

    test('when folded, the fold row shows the steps, and there are none', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { open: false } }))
      const button = foldRowOf(element)

      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-controls')).toBeNull()
      expect(button.textContent).toContain('Show steps')
      expect(stepsOf(element)).toBeNull()
    })

    test('the last step reached starts expanded with its extra, the others folded without it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      expect(expandedOf(element)).toEqual(['false', 'true'])
      expect(extrasOf(element)).toEqual([null, 'download log'])
    })

    test('the not-reached row comes last, and does not open', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ slots: { notReached: NOT_REACHED } }))
      const rows = rowsOf(element)

      expect(rows).toHaveLength(3)
      expect(rows[2].textContent).toContain('2 steps not reached yet')
      expect(stepButtonOf(rows[2])).toBeNull()
    })

    test('is silent when it appears in a state other than reading or sending', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'failed' }, slots: { state: 'Failed' } }))

      expect(liveRegionOf(element).textContent.trim()).toBe('')
    })

    test.each([
      ['the fold row\'s words are empty', { values: { showLabel: '' } }],
      ['progress is given to a finished attempt', { values: { state: 'failed', progressText: '50%' }, slots: { progress: { values: { value: 50, label: 'Attempt 1' } } } }],
      ['progress comes without its words', { slots: { progress: { values: { value: 50, label: 'Attempt 1' } } } }],
      ['there are neither steps nor stages not reached', { slots: { steps: [] } }],
      ['the state is not one of an attempt\'s', { values: { state: 'queued' } }]
    ])('is refused when %s', (_, changes) => {
      const args = attempt()
      const error = errorFrom(() => DownloadAttempt.render({
        ...args,
        values: { ...args.values, ...changes.values },
        slots: { ...args.slots, ...changes.slots }
      }))

      expect(error).toBeInstanceOf(ArgumentError)
    })

    test('takes no steps when it shows the stages not reached', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ slots: { steps: [], notReached: NOT_REACHED } }))

      expect(rowsOf(element)).toHaveLength(1)
    })

    test.each(['heading', 'state', 'time', 'summary'])('is refused without its %s', (name) => {
      const args = attempt()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => DownloadAttempt.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.optionsFor', () => {
    /** Words that name what they were given, so a spec can see the facts each slot got. */
    const WORDS = {
      heading: number => `Attempt ${number}`,
      states: { reading: 'Downloading', sending: 'Sending', paused: 'Paused', cancelled: 'Cancelled', interrupted: 'Interrupted', failed: 'Failed', onYourRemarkable: 'On your reMarkable' },
      showSteps: 'Show steps',
      hideSteps: 'Hide steps',
      time: ({ state, startedAt, endedAt }) => `${state} from ${startedAt} to ${endedAt}`,
      progress: ({ percent, step, steps }) => `${percent}% at ${step}/${steps}`,
      summary: ({ state, done, step, steps }) => `${state}: ${done} done, at ${step}/${steps}`,
      stages: { fetch: 'Get', parse: 'Check', send: 'Send' },
      stepStates: { done: 'Done', paused: 'Paused', interrupted: 'Interrupted', cancelled: 'Cancelled', failed: 'Failed' },
      stepFacts: ({ step: { stage, percent }, state }) => `facts of ${stage} at ${percent}, ${state}`,
      notReachedTitle: stages => `left: ${stages.join(', ')}`,
      notReachedFacts: ({ count, going }) => `${count} left${going ? ' yet' : ''}`,
      lineTime: at => `at ${at}`,
      details: {
        configuration: { term: 'Configuration', value: ({ kind }) => `configuration ${kind}` },
        folder: { term: 'Folder' },
        stop: { paused: 'Paused at', cancelled: 'Cancelled at', stopped: 'Stopped at', value: ({ stage, reason, progress }) => `${stage} ${reason} ${progress === null ? null : progress.done}` },
        savedAs: { term: 'Saved as', value: ({ folderPath, documentName, format, sizeBytes }) => `${folderPath}/${documentName} ${format} ${sizeBytes}` }
      }
    }

    const step = (stage, state, startedAt, endedAt = null, { detail = null, percent = null } = {}) => ({ stage, state, startedAt, endedAt, detail, percent })
    const line = (at, level, stage, message) => ({ at, level, stage, message })

    const model = (values = {}) => new Attempt({
      id: 'attempt-fixture',
      downloadId: 'download-fixture',
      number: 2,
      state: 'reading',
      folderPath: '/YoLeo',
      documentName: 'Quarterly letter',
      configuration: { kind: 'default', folderPath: '/YoLeo', sizeLimit: null, acceptedFormats: null },
      startedAt: 't1',
      steps: [step('fetch', 'reading', 't1', null, { percent: 40 })],
      ...values
    })

    const optionsOf = (values) => DownloadAttempt.optionsFor(model(values), { words: WORDS })
    const mountOf = async (values) => {
      const options = optionsOf(values)
      return mount(DownloadAttempt, { ...options, values: { ...options.values, open: true } })
    }
    const detailsOf = element => [...element.querySelectorAll('header dl > div')].map(item => [item.querySelector('dt').textContent.trim(), item.querySelector('dd').textContent.trim()])
    const stepTitlesOf = element => rowsOf(element).map(row => row.querySelector('[data-component="common--list-item-title"]').textContent.trim())
    const linesOf = row => [...row.querySelectorAll('ol > li')]

    test('heads the card with its number, its state and its times', async () => {
      const { element } = await mountOf({ state: 'cancelled', finishedAt: 't9', steps: [step('fetch', 'cancelled', 't1', 't9')] })

      expect(element.querySelector('h3').textContent.trim()).toBe('Attempt 2')
      expect(labelOf(element).textContent.trim()).toBe('Cancelled')
      expect(labelOf(element).dataset.variant).toBe('default')
      expect(element.querySelector('header').textContent).toContain('cancelled from t1 to t9')
      expect(foldRowOf(element).textContent).toContain('Hide steps')
    })

    test('a paused attempt ended, for now, when its last step closed', () => {
      const options = optionsOf({ state: 'paused', steps: [step('fetch', 'paused', 't1', 't5')] })

      expect(options.slots.time).toBe('paused from t1 to t5')
    })

    test('a running attempt with progress has a bar, worded with the stage it reached', async () => {
      const { element } = await mountOf({ progress: { done: 5, total: 20 } })
      const bar = element.querySelector('header [role="progressbar"]')

      expect(bar.getAttribute('aria-valuenow')).toBe('25')
      expect(bar.getAttribute('aria-valuetext')).toBe('25% at 1/3')
    })

    test.each([
      ['a running attempt before its first progress', { progress: null }],
      ['a finished attempt', { state: 'failed', progress: { done: 5, total: 20 }, failure: { stage: 'fetch', reason: 'SITE_UNREACHABLE', retryable: true }, steps: [step('fetch', 'failed', 't1', 't2')] }]
    ])('%s has no bar', async (_, values) => {
      const { element } = await mountOf(values)

      expect(element.querySelector('header [role="progressbar"]')).toBeNull()
    })

    test('has one row per step, named and drawn by its stage, then one for the stages not reached', async () => {
      const { element } = await mountOf({ state: 'sending', steps: [step('fetch', 'reading', 't1', 't2'), step('parse', 'reading', 't2', 't3'), step('send', 'sending', 't3')] })
      const icons = rowsOf(element).map(row => row.querySelector('svg').getAttribute('data-yo-common--icon-name-value'))

      expect(stepTitlesOf(element)).toEqual(['Get', 'Check', 'Send'])
      expect(icons).toEqual(['download', 'file', 'tablet'])
    })

    test.each([
      ['done once it closed going on', 'paused', [step('fetch', 'reading', 't1', 't2'), step('parse', 'paused', 't2', 't3')], 'Done', 'success'],
      ['under way while the attempt is in it, in the attempt\'s word', 'sending', [step('send', 'sending', 't1')], 'Sending', 'ink'],
      ['in the state it stopped in', 'paused', [step('fetch', 'paused', 't1', 't2')], 'Paused', 'muted'],
      ['failed where the attempt failed', 'failed', [step('fetch', 'failed', 't1', 't2', { detail: 'SITE_UNREACHABLE' })], 'Failed', 'danger'],
      ['interrupted when the background stopped in it', 'interrupted', [step('fetch', 'reading', 't1')], 'Interrupted', 'attention']
    ])('a step reads %s', (_, state, steps, word, tone) => {
      const failure = state === 'failed' ? { stage: 'fetch', reason: 'SITE_UNREACHABLE', retryable: true } : null
      const [description] = optionsOf({ state, steps, failure }).slots.steps[0].slots.descriptions

      expect(description.slots.state).toBe(word)
      expect(description.tone).toBe(tone)
    })

    test('an interrupted step\'s facts are worded knowing it is interrupted, not under way', () => {
      const [description] = optionsOf({ state: 'interrupted', steps: [step('fetch', 'reading', 't1', null, { percent: 40 })] }).slots.steps[0].slots.descriptions

      expect(description.slots.default).toBe('facts of fetch at 40, interrupted')
    })

    test('a step\'s facts are worded from the step', () => {
      const [description] = optionsOf().slots.steps[0].slots.descriptions

      expect(description.slots.default).toBe('facts of fetch at 40, running')
    })

    test('a step\'s state line wraps, so a narrow pane never cuts its reason off', () => {
      const [description] = optionsOf().slots.steps[0].slots.descriptions

      expect(description.wrap).toBe(true)
    })

    test('a step under way shows its bar, which a step done has not', async () => {
      const { element } = await mountOf({ steps: [step('fetch', 'reading', 't1', 't2', { percent: 100 }), step('parse', 'reading', 't2', null, { percent: 30 })] })
      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      const [fetch, parse] = rowsOf(element)

      expect(fetch.querySelector('[role="progressbar"]')).toBeNull()
      expect(parse.querySelector('[role="progressbar"]').getAttribute('aria-valuenow')).toBe('30')
    })

    test('each step\'s log holds the lines written in it, toned by their level', async () => {
      const { element } = await mountOf({
        state: 'reading',
        steps: [step('fetch', 'paused', 't1', 't3'), step('fetch', 'reading', 't5')],
        lines: [
          line('t1', 'info', 'fetch', 'started'),
          line('t2', 'debug', 'fetch', 'progress'),
          line('t3', 'info', 'fetch', 'paused'),
          line('t5', 'warn', 'fetch', 'retrying'),
          line('t6', 'error', null, 'stopped')
        ]
      })
      // the last step starts expanded; the first is expanded to read its log
      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      const [first, second] = rowsOf(element).map(row => linesOf(row).map(item => [item.dataset.tone, item.textContent.replace(/\s+/g, ' ').trim()]))

      expect(first).toEqual([['plain', 'at t1 started'], ['muted', 'at t2 progress'], ['plain', 'at t3 paused']])
      expect(second).toEqual([['attention', 'at t5 retrying'], ['danger', 'at t6 stopped']])
    })

    test('a log line stacks its time above its message in a narrow step, inside a container that measures it', async () => {
      const { element } = await mountOf({ lines: [line('t1', 'info', 'fetch', 'started')] })
      const [item] = linesOf(rowsOf(element)[0])

      expect(item.classList).toContain('tw:@max-[240px]:grid-cols-1')
      expect(item.closest('ol').parentElement.classList).toContain('tw:@container')
    })

    test('a line of a stage with no step yet goes to the step it was written in', async () => {
      const { element } = await mountOf({
        state: 'paused',
        steps: [step('fetch', 'reading', 't1', 't2'), step('parse', 'paused', 't2', 't3')],
        lines: [line('t0', 'info', null, 'queued'), line('t4', 'info', 'send', 'send: paused before it started')]
      })
      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      const [fetch, parse] = rowsOf(element).map(row => linesOf(row).map(item => item.textContent.replace(/\s+/g, ' ').trim()))

      expect(fetch).toEqual(['at t0 queued'])
      expect(parse).toEqual(['at t4 send: paused before it started'])
    })

    test.each([
      ['still going', 'reading', [step('fetch', 'reading', 't1')], 'left: parse, send', '2 left yet', 'file'],
      ['ended', 'cancelled', [step('fetch', 'reading', 't1', 't2'), step('parse', 'cancelled', 't2', 't3')], 'left: send', '1 left', 'tablet'],
      ['interrupted, as it goes on as a new attempt', 'interrupted', [step('fetch', 'reading', 't1')], 'left: parse, send', '2 left', 'file']
    ])('the stages after the last one reached share one row, %s', (_, state, steps, title, facts, icon) => {
      const { notReached } = optionsOf({ state, steps }).slots

      expect(notReached.slots.default).toBe(title)
      expect(notReached.slots.descriptions[0].slots.default).toBe(facts)
      expect(notReached.slots.leadingVisual.values.name).toBe(icon)
    })

    test('an attempt that reached every stage has no row for the stages not reached', () => {
      const steps = [step('fetch', 'reading', 't1', 't2'), step('parse', 'reading', 't2', 't3'), step('send', 'sending', 't3', 't4')]

      expect(optionsOf({ state: 'onYourRemarkable', steps }).slots.notReached).toBeNull()
    })

    test('an attempt that failed before its first stage shows only the stages not reached', async () => {
      const { element } = await mountOf({ state: 'failed', finishedAt: 't1', failure: { stage: 'send', reason: 'NO_ACCOUNT', retryable: true }, steps: [] })

      expect(stepTitlesOf(element)).toEqual(['left: fetch, parse, send'])
    })

    test('the summary counts the stages done and the one reached last', () => {
      const steps = [step('fetch', 'reading', 't1', 't2'), step('parse', 'paused', 't2', 't3'), step('parse', 'reading', 't4', 't5'), step('send', 'sending', 't5')]

      expect(optionsOf({ state: 'sending', steps }).slots.summary).toBe('sending: 2 done, at 3/3')
    })

    test('a running attempt\'s details are its configuration and its folder', async () => {
      const { element } = await mountOf()

      expect(detailsOf(element)).toEqual([['Configuration', 'configuration default'], ['Folder', '/YoLeo']])
    })

    test.each([
      ['paused', 'Paused at', undefined],
      ['cancelled', 'Cancelled at', undefined],
      ['interrupted', 'Stopped at', 'attention'],
      ['failed', 'Stopped at', 'danger']
    ])('a %s attempt\'s details say where it stopped', async (state, term, tone) => {
      const failure = state === 'failed' ? { stage: 'fetch', reason: 'SITE_UNREACHABLE', retryable: true } : null
      const stepState = ['paused', 'cancelled', 'failed'].includes(state) ? state : 'reading'
      const { element } = await mountOf({ state, failure, progress: { done: 5, total: 20 }, steps: [step('fetch', stepState, 't1', 't2')] })
      const value = element.querySelector('header dl > div:last-child dd')

      expect(detailsOf(element).at(-1)).toEqual([term, `fetch ${failure?.reason ?? null} 5`])
      expect(value.querySelector('[data-component="common--text"]')?.dataset.tone).toBe(tone)
    })

    test('an attempt cancelled before its first stage says so with nothing to point at', () => {
      const { items } = optionsOf({ state: 'cancelled', finishedAt: 't1', steps: [] }).slots.details.slots

      expect(items.at(-1).slots).toEqual({ term: 'Cancelled at', default: 'null null null' })
    })

    test('a sent attempt\'s details say where it was saved', async () => {
      const steps = [step('fetch', 'reading', 't1', 't2'), step('parse', 'reading', 't2', 't3'), step('send', 'sending', 't3', 't4')]
      const { element } = await mountOf({ state: 'onYourRemarkable', format: 'pdf', sizeBytes: 1024, steps })

      expect(detailsOf(element).at(-1)).toEqual(['Saved as', '/YoLeo/Quarterly letter pdf 1024'])
    })
  })

  describe('#toggle', () => {
    test('pressing the fold row folds the steps, and pressing it again shows them', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      foldRowOf(element).click()
      await nextTick()
      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('false')
      expect(stepsOf(element)).toBeNull()

      foldRowOf(element).click()
      await nextTick()
      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('true')
      expect(stepsOf(element)).not.toBeNull()
    })

    test('the parent rendering again keeps the user\'s choice', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      foldRowOf(element).click()
      await nextTick()
      await rerender(element, attempt({ slots: { time: 'Today, 11:41 · 10 s so far' } }))

      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe('#toggleStep', () => {
    test('pressing a step expands it, and pressing it again folds it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      expect(expandedOf(element)).toEqual(['true', 'true'])
      expect(extrasOf(element)).toEqual(['read log', 'download log'])

      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      expect(expandedOf(element)).toEqual(['false', 'true'])
    })

    test('pressing the last step reached folds it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[1]).click()
      await nextTick()

      expect(expandedOf(element)).toEqual(['false', 'false'])
      expect(extrasOf(element)).toEqual([null, null])
    })

    test('folding and showing the steps again starts them over', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[0]).click()
      stepButtonOf(rowsOf(element)[1]).click()
      await nextTick()
      foldRowOf(element).click()
      await nextTick()
      foldRowOf(element).click()
      await nextTick()

      expect(expandedOf(element)).toEqual(['false', 'true'])
    })
  })

  describe('#connect', () => {
    test('an attempt that appears reading announces that it started', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      await nextTick()

      expect(liveRegionOf(element).textContent.trim()).toBe('Attempt 1: Downloading')
    })
  })

  describe('#stateValueChanged', () => {
    test.each([
      ['paused', 'Paused'],
      ['failed', 'Failed'],
      ['sending', 'Sending'],
      ['onYourRemarkable', 'On your reMarkable']
    ])('announces once the attempt is %s', async (state, words) => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'interrupted' }, slots: { state: 'Interrupted' } }))

      await rerender(element, attempt({ values: { state }, slots: { state: words } }))

      expect(liveRegionOf(element).textContent.trim()).toBe(`Attempt 1: ${words}`)
    })

    test('announces a paused attempt that starts reading again', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'paused' }, slots: { state: 'Paused' } }))

      await rerender(element, attempt())
      await nextTick()

      expect(liveRegionOf(element).textContent.trim()).toBe('Attempt 1: Downloading')
    })

    test.each([
      ['interrupted', 'Interrupted'],
      ['cancelled', 'Cancelled']
    ])('says nothing once the attempt is %s', async (state, words) => {
      const { element } = await mount(DownloadAttempt, attempt())

      await rerender(element, attempt({ values: { state }, slots: { state: words } }))

      expect(liveRegionOf(element).textContent.trim()).toBe('')
    })
  })
})
