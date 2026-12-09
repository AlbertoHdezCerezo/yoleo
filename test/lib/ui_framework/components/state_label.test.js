/**
 * @jest-environment jsdom
 */
import { icons } from '../../../../src/lib/ui_framework/components/icons.js'
import { LabelComponent } from '../../../../src/lib/ui_framework/components/label_component.js'
import { ListItemDescriptionComponent } from '../../../../src/lib/ui_framework/components/list_item_description_component.js'
import StateLabel from '../../../../src/lib/ui_framework/components/state_label.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.querySelector('svg')
const shapesOf = icon => [...icon.children].map(child => child.outerHTML).join('')
const textOf = element => element.querySelector(':scope > [data-controller="yo-ui--text"]')
const stateOf = element => textOf(element).querySelector('[data-controller="yo-ui--text"]')

describe('StateLabel', () => {
  describe('.forDownload', () => {
    test.each([
      ['reading', 'ink', 'download-tray'],
      ['sending', 'ink', 'upload'],
      ['queued', 'muted', 'clock'],
      ['paused', 'muted', 'pause'],
      ['cancelled', 'muted', 'square'],
      ['interrupted', 'attention', 'pulse'],
      ['failed', 'danger', 'no-access'],
      ['onYourRemarkable', 'success', 'check']
    ])('draws %s in the %s tone with the %s icon', (state, tone, iconName) => {
      const label = StateLabel.forDownload(state)

      expect(label.tone).toBe(tone)
      expect(label.iconName).toBe(iconName)
    })

    // waitingForTheCloud was dropped (decision 2); gone is a document's state
    test.each(['waitingForTheCloud', 'gone', 'toString'])('raises an ArgumentError for %s', state => {
      const error = errorFrom(() => StateLabel.forDownload(state))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.domain).toBe('download')
      expect(error.state).toBe(state)
    })
  })

  describe('.downloadStates', () => {
    test('lists every state forDownload knows', () => {
      expect(StateLabel.downloadStates).toEqual(['reading', 'sending', 'queued', 'paused', 'cancelled', 'interrupted', 'failed', 'onYourRemarkable'])
      StateLabel.downloadStates.forEach(state => expect(StateLabel.forDownload(state)).toBeInstanceOf(StateLabel))
    })
  })

  describe('.forDocument', () => {
    test.each([
      ['onYourRemarkable', 'success', 'check'],
      ['nearing50Days', 'attention', 'alert'],
      ['gone', 'danger', 'no-access'],
      ['untraceable', 'muted', 'question']
    ])('draws %s in the %s tone with the %s icon', (state, tone, iconName) => {
      const label = StateLabel.forDocument(state)

      expect(label.tone).toBe(tone)
      expect(label.iconName).toBe(iconName)
    })

    // inTheTrash was dropped (decision 2); failed is a download's state
    test.each(['inTheTrash', 'failed'])('raises an ArgumentError for %s', state => {
      const error = errorFrom(() => StateLabel.forDocument(state))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.domain).toBe('document')
      expect(error.state).toBe(state)
    })
  })

  describe('.documentStates', () => {
    test('lists every state forDocument knows', () => {
      expect(StateLabel.documentStates).toEqual(['onYourRemarkable', 'nearing50Days', 'gone', 'untraceable'])
      StateLabel.documentStates.forEach(state => expect(StateLabel.forDocument(state)).toBeInstanceOf(StateLabel))
    })
  })

  describe('.forNotice', () => {
    test.each([
      ['onYourRemarkable', 'success', 'check'],
      ['failed', 'danger', 'no-access'],
      ['downloadsWaiting', 'attention', 'pulse'],
      ['connection', 'attention', 'cloud-off'],
      ['nearing50Days', 'attention', 'alert'],
      ['accessWithdrawn', 'danger', 'no-access']
    ])('draws %s in the %s tone with the %s icon', (kind, tone, iconName) => {
      const label = StateLabel.forNotice(kind)

      expect(label.tone).toBe(tone)
      expect(label.iconName).toBe(iconName)
    })

    // the boards' "Failure" is called failed; markAsUnread was dropped (decision 2)
    test.each(['failure', 'markAsUnread'])('raises an ArgumentError for %s', kind => {
      const error = errorFrom(() => StateLabel.forNotice(kind))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.domain).toBe('notice')
      expect(error.state).toBe(kind)
    })
  })

  describe('.noticeKinds', () => {
    test('lists the six kinds a notice can be of, each with its label', () => {
      expect(StateLabel.noticeKinds).toEqual(['onYourRemarkable', 'failed', 'downloadsWaiting', 'connection', 'nearing50Days', 'accessWithdrawn'])
      StateLabel.noticeKinds.forEach(kind => expect(StateLabel.forNotice(kind)).toBeInstanceOf(StateLabel))
    })
  })

  describe('.forStep', () => {
    test.each([
      ['done', 'success', 'check'],
      ['running', 'ink', 'pulse'],
      ['paused', 'muted', 'pause'],
      ['interrupted', 'attention', 'alert'],
      ['cancelled', 'muted', 'square'],
      ['failed', 'danger', 'no-access']
    ])('draws %s in the %s tone with the %s icon', (state, tone, iconName) => {
      const label = StateLabel.forStep(state)

      expect(label.tone).toBe(tone)
      expect(label.iconName).toBe(iconName)
    })

    test('raises an ArgumentError for a state a step does not have', () => {
      const error = errorFrom(() => StateLabel.forStep('queued'))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.domain).toBe('step')
      expect(error.state).toBe('queued')
    })
  })

  describe('.forOutcome', () => {
    test.each([
      ['succeeded', 'success', 'check'],
      ['failed', 'danger', 'no-access']
    ])('draws %s in the %s tone with the %s icon', (outcome, tone, iconName) => {
      const label = StateLabel.forOutcome(outcome)

      expect(label.tone).toBe(tone)
      expect(label.iconName).toBe(iconName)
    })

    test('raises an ArgumentError for an outcome a batch does not have', () => {
      const error = errorFrom(() => StateLabel.forOutcome('queued'))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.domain).toBe('outcome')
      expect(error.state).toBe('queued')
    })
  })

  describe('#descriptionWith', () => {
    test('gives the options of a line that starts with the state\'s icon and word, in its tone', async () => {
      const options = StateLabel.forDownload('failed').descriptionWith({ word: 'Failed', facts: 'PDF · 4.8 MB · /YoLeo' })

      const { element } = await mount(ListItemDescriptionComponent, options)

      expect(element.dataset.tone).toBe('danger')
      expect(shapesOf(iconOf(element))).toBe(icons['no-access'])
      expect(stateOf(element).dataset.tone).toBe('danger')
      expect(stateOf(element).textContent).toBe('Failed')
      expect(textOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Failed · PDF · 4.8 MB · /YoLeo')
    })

    test('without facts, gives a line with the word alone', async () => {
      const options = StateLabel.forDocument('gone').descriptionWith({ word: 'Gone from your reMarkable' })

      const { element } = await mount(ListItemDescriptionComponent, options)

      expect(element.dataset.tone).toBe('danger')
      expect(textOf(element).textContent.trim()).toBe('Gone from your reMarkable')
    })

    test('adds nothing else, so a caller can add other options on top', async () => {
      const options = StateLabel.forDocument('onYourRemarkable').descriptionWith({ word: 'On your reMarkable', facts: 'PDF · 12 pages · 2 h ago' })

      const { element } = await mount(ListItemDescriptionComponent, { ...options, wrap: true })

      expect(Object.keys(options)).toEqual(['tone', 'slots'])
      expect(Object.keys(options.slots)).toEqual(['icon', 'state', 'default'])
      expect(element.dataset.tone).toBe('success')
      expect(element.dataset.wrap).toBe('true')
    })
  })

  describe('#labelWith', () => {
    test.each([
      ['sending', 'emphasis', 'false', 'upload'],
      ['paused', 'default', 'false', 'pause'],
      ['interrupted', 'attention', 'false', 'pulse'],
      ['failed', 'danger', 'true', 'no-access'],
      ['onYourRemarkable', 'success', 'true', 'check']
    ])('gives a %s download a %s LabelComponent, solid %s, led by the %s icon', async (state, variant, solid, icon) => {
      const { element } = await mount(LabelComponent, StateLabel.forDownload(state).labelWith({ word: 'Word' }))

      expect(element.dataset.variant).toBe(variant)
      expect(element.dataset.solid).toBe(solid)
      expect(shapesOf(iconOf(element))).toBe(icons[icon])
      expect(element.textContent.trim()).toBe('Word')
    })
  })
})
