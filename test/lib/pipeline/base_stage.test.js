import { BaseStage, DeclarationError, StageFailure } from '../../../src/lib/pipeline/index.js'

class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.label('Checking the document')
    this.fails('UNSUPPORTED_FORMAT', { retryable: false })
    this.fails('TOO_LARGE', { retryable: true })
  }
}

class StrictCheckStage extends CheckStage {
  static {
    this.named('strict-check')
    this.fails('TOO_LARGE', { retryable: false })
    this.fails('ENCRYPTED', { retryable: false })
  }
}

describe('BaseStage', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(CheckStage.definition).toBe(CheckStage.definition)
      expect(StrictCheckStage.definition).not.toBe(CheckStage.definition)
    })

    test("starts a subclass's from its parent's", () => {
      class LabelledCheckStage extends CheckStage {}

      expect(LabelledCheckStage.definition.name).toBe('check')
      expect(LabelledCheckStage.definition.label).toBe('Checking the document')
      expect(LabelledCheckStage.definition.retryable('TOO_LARGE')).toBe(true)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      expect(StrictCheckStage.definition.name).toBe('strict-check')
      expect(StrictCheckStage.definition.retryable('TOO_LARGE')).toBe(false)
      expect(StrictCheckStage.definition.retryable('ENCRYPTED')).toBe(false)

      expect(CheckStage.definition.name).toBe('check')
      expect(CheckStage.definition.retryable('TOO_LARGE')).toBe(true)
      expect(() => CheckStage.definition.retryable('ENCRYPTED')).toThrow(DeclarationError)
    })
  })

  describe('.named', () => {
    test('declares the name', () => {
      expect(CheckStage.definition.name).toBe('check')
    })
  })

  describe('.label', () => {
    test('declares the label', () => {
      expect(CheckStage.definition.label).toBe('Checking the document')
    })

    test('leaves a stage without one hidden', () => {
      class SaveStage extends BaseStage {
        static { this.named('save') }
      }

      expect(SaveStage.definition.label).toBeNull()
    })
  })

  describe('.fails', () => {
    test('declares each failure reason and whether a retry may help', () => {
      expect(CheckStage.definition.retryable('UNSUPPORTED_FORMAT')).toBe(false)
      expect(CheckStage.definition.retryable('TOO_LARGE')).toBe(true)
    })
  })

  describe('.pausable', () => {
    test('lets a job be paused while the stage runs, and its subclasses', () => {
      class DownloadStage extends BaseStage {
        static {
          this.named('download')
          this.pausable()
        }
      }
      class SlowDownloadStage extends DownloadStage {}

      expect(DownloadStage.definition.pausable).toBe(true)
      expect(SlowDownloadStage.definition.pausable).toBe(true)
      expect(CheckStage.definition.pausable).toBe(false)
    })
  })

  describe('.cancellable', () => {
    test('lets a job be cancelled while the stage runs, and its subclasses', () => {
      class DownloadStage extends BaseStage {
        static {
          this.named('download')
          this.cancellable()
        }
      }
      class SlowDownloadStage extends DownloadStage {}

      expect(DownloadStage.definition.cancellable).toBe(true)
      expect(SlowDownloadStage.definition.cancellable).toBe(true)
      expect(CheckStage.definition.cancellable).toBe(false)
    })
  })

  describe('#failure', () => {
    test('builds a StageFailure for a declared reason, with its details', () => {
      const failure = new CheckStage().failure('TOO_LARGE', { size: 12582912, limit: 10485760 })

      expect(failure).toBeInstanceOf(StageFailure)
      expect(failure).toMatchObject({
        stage: 'check',
        reason: 'TOO_LARGE',
        retryable: true,
        details: { size: 12582912, limit: 10485760 }
      })
    })

    test('gives no details when none are passed', () => {
      expect(new CheckStage().failure('UNSUPPORTED_FORMAT').details).toEqual({})
    })

    test("uses the subclass's declarations", () => {
      expect(new StrictCheckStage().failure('TOO_LARGE')).toMatchObject({ stage: 'strict-check', retryable: false })
    })

    test('refuses a reason the stage did not declare', () => {
      expect(() => new CheckStage().failure('SITE_UNREACHABLE')).toThrow(DeclarationError)
    })
  })

  describe('#run', () => {
    test('rejects until the stage implements it', async () => {
      await expect(new CheckStage().run({}, { onProgress: () => {} })).rejects.toThrow(DeclarationError)
    })
  })
})
