import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseStage, StageFailure } from '../../../src/lib/pipeline/index.js'

class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.label('Checking the document')
    this.fails('UNSUPPORTED_FORMAT', { retryable: false })
    this.fails('TOO_LARGE', { retryable: true })
    this.fails('STORAGE_BUSY', { retryable: true, transient: true })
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
  describe('#failure', () => {
    test('builds a StageFailure for a declared reason, with its details', () => {
      const failure = new CheckStage().failure('TOO_LARGE', { size: 12582912, limit: 10485760 })

      expect(failure).toBeInstanceOf(StageFailure)
      expect(failure).toMatchObject({
        stage: 'check',
        reason: 'TOO_LARGE',
        retryable: true,
        transient: false,
        details: { size: 12582912, limit: 10485760 }
      })
    })

    test('says whether the reason is transient, as declared', () => {
      expect(new CheckStage().failure('STORAGE_BUSY')).toMatchObject({ reason: 'STORAGE_BUSY', retryable: true, transient: true })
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

    test('names the stage in the error', async () => {
      await expect(new CheckStage().run({}, { onProgress: () => {} })).rejects.toMatchObject({ owner: 'CheckStage' })
    })
  })
})
