import { BaseEvent } from '../../../../src/lib/events/index.js'
import { MockScript, MockStep } from '../../../../src/app/context/mock/mock_script.js'

class Tick extends BaseEvent {
  static {
    this.named('test.script.tick')
  }
}

const aStep = (afterMs) => new MockStep({ afterMs, event: new Tick({}, { sender: 'background' }) })

describe('MockStep', () => {
  describe('#afterMs', () => {
    test('is how long after the step before it the event is published', () => {
      expect(aStep(300).afterMs).toBe(300)
    })
  })

  describe('#event', () => {
    test('is the event it publishes', () => {
      const event = new Tick({}, { sender: 'background' })

      expect(new MockStep({ afterMs: 0, event }).event).toBe(event)
    })
  })
})

describe('MockScript', () => {
  describe('#steps', () => {
    test('are the steps, in the order given', () => {
      const steps = [aStep(100), aStep(200)]

      expect(new MockScript(steps).steps).toEqual(steps)
    })

    test('stay as they were when the list given changes', () => {
      const steps = [aStep(100)]
      const script = new MockScript(steps)

      steps.push(aStep(200))

      expect(script.steps).toHaveLength(1)
    })
  })
})
