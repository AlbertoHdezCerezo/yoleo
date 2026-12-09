import { ClearHistory } from '../../../../src/app/events/downloads/clear_history.js'

describe('ClearHistory', () => {
  describe('constructor', () => {
    test('is valid with no fields: it asks for every finished download', () => {
      expect(new ClearHistory({}, { sender: 'popup' }).validate()).toBe(true)
    })
  })
})
