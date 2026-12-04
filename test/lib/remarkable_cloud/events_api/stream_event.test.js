import { ProtocolError } from '../../../../src/lib/remarkable_cloud/events_api/errors.js'
import { LibraryChange } from '../../../../src/lib/remarkable_cloud/events_api/library_change.js'
import { StreamEvent } from '../../../../src/lib/remarkable_cloud/events_api/stream_event.js'

const CHANGE_DATA = '{"latestGeneration":1796297747801378,"entriesChanged":["3de9691b-d1cf-429e-9aa2-7b0d7108c84f"]}'

describe('StreamEvent', () => {
  describe('constructor', () => {
    test('keeps the type and the data', () => {
      const event = new StreamEvent({ type: 'libUpdate', data: '1796296310992930' })

      expect(event.type).toBe('libUpdate')
      expect(event.data).toBe('1796296310992930')
    })

    test.each([
      ['no type', undefined],
      ['an empty type', '']
    ])('names an event with %s "message", as the standard does', (_, type) => {
      expect(new StreamEvent({ type, data: '1' }).type).toBe('message')
    })

    test('cannot be changed', () => {
      const event = new StreamEvent({ type: 'libUpdate', data: '1' })

      expect(Object.isFrozen(event)).toBe(true)
    })
  })

  describe('#isLibraryUpdate', () => {
    test.each([
      ['libUpdateV2', true],
      ['libUpdate', false],
      ['timeout', false],
      ['message', false]
    ])('a %s event gives %s', (type, expected) => {
      expect(new StreamEvent({ type, data: '' }).isLibraryUpdate).toBe(expected)
    })
  })

  describe('#isIgnored', () => {
    test.each([
      ['libUpdate', true],
      ['timeout', true],
      ['libUpdateV2', false],
      ['message', false]
    ])('a %s event gives %s', (type, expected) => {
      expect(new StreamEvent({ type, data: '' }).isIgnored).toBe(expected)
    })
  })

  describe('#toLibraryChange', () => {
    test('reads the change the event announces', () => {
      const change = new StreamEvent({ type: 'libUpdateV2', data: CHANGE_DATA }).toLibraryChange()

      expect(change).toBeInstanceOf(LibraryChange)
      expect(change.generation).toBe(1796297747801378)
      expect(change.changedIds).toEqual(['3de9691b-d1cf-429e-9aa2-7b0d7108c84f'])
    })

    test('throws a ProtocolError when the data is not a change', () => {
      const event = new StreamEvent({ type: 'libUpdateV2', data: 'not json' })

      expect(() => event.toLibraryChange()).toThrow(ProtocolError)
    })
  })
})
