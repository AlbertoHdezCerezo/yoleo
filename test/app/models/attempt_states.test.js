import { ATTEMPT_STATES, FINISHED_ATTEMPT_STATES } from '../../../src/app/models/attempt_states.js'
import StateLabel from '../../../src/lib/ui_framework/components/state_label.js'

describe('ATTEMPT_STATES', () => {
  test('are the states StateLabel draws for a download', () => {
    expect([...ATTEMPT_STATES].sort()).toEqual([...StateLabel.downloadStates].sort())
  })
})

describe('FINISHED_ATTEMPT_STATES', () => {
  test('are attempt states', () => {
    FINISHED_ATTEMPT_STATES.forEach(state => expect(ATTEMPT_STATES).toContain(state))
  })
})
