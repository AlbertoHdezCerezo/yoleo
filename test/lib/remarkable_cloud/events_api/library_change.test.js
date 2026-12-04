import { EventsApi } from '../../../../src/lib/remarkable_cloud/events_api/events_api.js'
import { LibraryChange } from '../../../../src/lib/remarkable_cloud/events_api/library_change.js'

const CHANGED = '{"latestGeneration":1796297747801378,"entriesChanged":["3de9691b-d1cf-429e-9aa2-7b0d7108c84f"]}'
const DELETED = '{"latestGeneration":1796297777239149,"entriesDeleted":["a9de3c28-5701-4705-9f7c-5df2be864302","bff16977-eb6a-44a2-adc3-9593b4796421"]}'

const A_CHANGE = { generation: 1796297747801378, changedIds: ['3de9691b'], deletedIds: [], complete: true }

describe('LibraryChange', () => {
  describe('constructor', () => {
    test('holds the generation, the ids and whether it is complete, frozen', () => {
      const change = new LibraryChange(A_CHANGE)

      expect({ ...change }).toEqual(A_CHANGE)
      expect(Object.isFrozen(change)).toBe(true)
      expect(Object.isFrozen(change.changedIds)).toBe(true)
    })

    test('keeps its own copy of the ids', () => {
      const changedIds = ['3de9691b']
      const change = new LibraryChange({ ...A_CHANGE, changedIds })
      changedIds.push('another')

      expect(change.changedIds).toEqual(['3de9691b'])
    })
  })

  describe('.fromRawText', () => {
    test('reads a recorded libUpdateV2 for changed items, as a complete change', () => {
      expect(LibraryChange.fromRawText(CHANGED).toJSON()).toEqual({
        generation: 1796297747801378,
        changedIds: ['3de9691b-d1cf-429e-9aa2-7b0d7108c84f'],
        deletedIds: [],
        complete: true
      })
    })

    test('reads a recorded libUpdateV2 for deleted items', () => {
      const change = LibraryChange.fromRawText(DELETED)

      expect(change.changedIds).toEqual([])
      expect(change.deletedIds).toEqual(['a9de3c28-5701-4705-9f7c-5df2be864302', 'bff16977-eb6a-44a2-adc3-9593b4796421'])
    })

    test.each([
      ['text that is not JSON', 'not json'],
      ['JSON that is not an object', '[1796297747801378]'],
      ['null', 'null'],
      ['no generation', '{"entriesChanged":["3de9"]}'],
      ['a generation that is a string', '{"latestGeneration":"1796297747801378","entriesChanged":["3de9"]}'],
      ['a generation that is a fraction', '{"latestGeneration":1.5,"entriesChanged":["3de9"]}'],
      ['neither changed nor deleted entries', '{"latestGeneration":1796297747801378}'],
      ['changed entries that are not a list', '{"latestGeneration":1796297747801378,"entriesChanged":"3de9"}'],
      ['deleted entries with an empty id', '{"latestGeneration":1796297747801378,"entriesDeleted":[""]}'],
      ['deleted entries with an id that is not a string', '{"latestGeneration":1796297747801378,"entriesDeleted":[7]}']
    ])('fails with a ProtocolError on %s', (_, text) => {
      expect(() => LibraryChange.fromRawText(text)).toThrow(EventsApi.ProtocolError)
    })
  })

  describe('#toJSON', () => {
    test('is the change as plain data, which reads back as the same change', () => {
      const json = JSON.parse(JSON.stringify(new LibraryChange(A_CHANGE)))

      expect(json).toEqual(A_CHANGE)
      expect(new LibraryChange(json)).toEqual(new LibraryChange(A_CHANGE))
    })
  })
})
