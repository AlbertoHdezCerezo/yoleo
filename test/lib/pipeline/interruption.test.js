import { StageDefinition } from '../../../src/lib/pipeline/definition.js'
import { Cancel, Interruption, Pause } from '../../../src/lib/pipeline/index.js'
import { Outcome } from '../../../src/lib/pipeline/outcome.js'

function definition ({ pausable = false, cancellable = false } = {}) {
  const declared = new StageDefinition(class DownloadStage {})
  declared.declareName('download')
  if (pausable) declared.declarePausable()
  if (cancellable) declared.declareCancellable()
  return declared
}

describe('Pause', () => {
  test('is an Interruption', () => {
    expect(new Pause()).toBeInstanceOf(Interruption)
  })

  describe('#status', () => {
    test('is paused', () => {
      expect(new Pause().status).toBe('paused')
    })
  })

  describe('#allowedIn', () => {
    test('is whether the stage is pausable', () => {
      expect(new Pause().allowedIn(definition({ pausable: true }))).toBe(true)
      expect(new Pause().allowedIn(definition({ cancellable: true }))).toBe(false)
    })
  })

  describe('#outcome', () => {
    test('is paused, with where to resume and the context so far', () => {
      const outcome = new Pause().outcome({ stage: 'download', midStage: true, context: { bytes: 10 } })

      expect(outcome).toBeInstanceOf(Outcome)
      expect(outcome).toEqual({ status: 'paused', failure: null, output: { bytes: 10 }, resumeFrom: 'download', resumeMidStage: true })
    })
  })
})

describe('Cancel', () => {
  test('is an Interruption', () => {
    expect(new Cancel()).toBeInstanceOf(Interruption)
  })

  describe('#status', () => {
    test('is cancelled', () => {
      expect(new Cancel().status).toBe('cancelled')
    })
  })

  describe('#allowedIn', () => {
    test('is whether the stage is cancellable', () => {
      expect(new Cancel().allowedIn(definition({ cancellable: true }))).toBe(true)
      expect(new Cancel().allowedIn(definition({ pausable: true }))).toBe(false)
    })
  })

  describe('#outcome', () => {
    test('is cancelled, with nothing to resume', () => {
      expect(new Cancel().outcome()).toEqual({ status: 'cancelled', failure: null, output: null, resumeFrom: null, resumeMidStage: false })
    })
  })
})
