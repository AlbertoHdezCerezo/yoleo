import { ArgumentError, BaseAnswer, ValidationError } from '../../../src/lib/events/index.js'

class StartDownloadAnswer extends BaseAnswer {
  static {
    this.named('downloads.start.answer')
    this.outcome('started', { download: [Object, { required: true }] })
    this.outcome('noAccount')
  }
}

const context = { requestId: 'r1', sender: 'manager' }
const download = { id: 'd1' }
const broken = new ValidationError({ model: 'StartDownload', attribute: 'link', rule: 'required' })
const brokenRules = answer => answer.errors.map(({ attribute, rule }) => ({ attribute, rule }))

describe('BaseAnswer', () => {
  describe('constructor', () => {
    test('sets the outcome and the fields it carries', () => {
      const answer = new StartDownloadAnswer({ outcome: 'started', download }, context)

      expect(answer.outcome).toBe('started')
      expect(answer.download).toEqual(download)
      expect(answer.validate()).toBe(true)
    })

    test('carries no field for an outcome that declares none', () => {
      const answer = new StartDownloadAnswer({ outcome: 'noAccount' }, context)

      expect(answer.payload).toEqual({ outcome: 'noAccount' })
      expect(answer.validate()).toBe(true)
    })

    test('validates the fields of its outcome as an event\'s', () => {
      const answer = new StartDownloadAnswer({ outcome: 'started', download: 'd1' }, context)

      expect(answer.validate()).toBe(false)
      expect(brokenRules(answer)).toEqual([{ attribute: 'download', rule: 'type' }])
    })

    test('requires an outcome, one of the declared ones', () => {
      const missing = new StartDownloadAnswer({}, context)
      const unknown = new StartDownloadAnswer({ outcome: 'paused' }, context)

      expect(missing.validate()).toBe(false)
      expect(brokenRules(missing)).toEqual([{ attribute: 'outcome', rule: 'required' }])
      expect(unknown.validate()).toBe(false)
      expect(brokenRules(unknown)).toEqual([{ attribute: 'outcome', rule: 'in' }])
    })

    test('has an invalid outcome on every answer, carrying the trigger\'s broken rules as ValidationErrors', () => {
      const answer = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken] }, context)

      expect(answer.validationErrors).toHaveLength(1)
      expect(answer.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(answer.validationErrors[0].toObject()).toEqual(broken.toObject())
      expect(answer.validate()).toBe(true)
    })

    test('reads validationErrors given as plain data as ValidationErrors', () => {
      const answer = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken.toObject()] }, context)

      expect(answer.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(answer.validationErrors[0].toObject()).toEqual(broken.toObject())
    })

    test('keeps errors for its own validate(), apart from validationErrors', () => {
      const answer = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken] }, context)
      answer.validate()

      expect(answer.errors).toEqual([])
    })

    test('reports validationErrors that are not a list as a broken type', () => {
      const answer = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: 'link' }, context)

      expect(answer.validate()).toBe(false)
      expect(brokenRules(answer)).toEqual([{ attribute: 'validationErrors', rule: 'type' }])
    })

    test('has a failed outcome on every answer, carrying an INTERNAL reason', () => {
      const answer = new StartDownloadAnswer({ outcome: 'failed', reason: 'INTERNAL' }, context)

      expect(answer.reason).toBe('INTERNAL')
      expect(answer.validate()).toBe(true)
      expect(new StartDownloadAnswer({ outcome: 'failed', reason: 'TIMEOUT' }, context).validate()).toBe(false)
    })

    test('raises an ArgumentError for a field of another outcome', () => {
      expect(() => new StartDownloadAnswer({ outcome: 'noAccount', download }, context)).toThrow(ArgumentError)
      expect(() => new StartDownloadAnswer({ outcome: 'started', download, reason: 'INTERNAL' }, context)).toThrow(ArgumentError)
    })
  })

  describe('#is', () => {
    test('is whether the answer has that outcome', () => {
      const answer = new StartDownloadAnswer({ outcome: 'started', download }, context)

      expect(answer.is('started')).toBe(true)
      expect(answer.is('noAccount')).toBe(false)
    })
  })

  describe('#payload', () => {
    test('holds validationErrors as plain data', () => {
      const answer = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken] }, context)

      expect(answer.payload).toEqual({ outcome: 'invalid', validationErrors: [broken.toObject()] })
      expect(Object.getPrototypeOf(answer.payload.validationErrors[0])).toBe(Object.prototype)
    })
  })

  describe('#toMessage', () => {
    test('carries validationErrors as plain data', () => {
      const message = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken] }, context).toMessage()

      expect(message.payload.validationErrors).toEqual([broken.toObject()])
    })
  })

  describe('.fromMessage', () => {
    test('builds validationErrors back as ValidationErrors', () => {
      const message = new StartDownloadAnswer({ outcome: 'invalid', validationErrors: [broken] }, context).toMessage()
      const answer = StartDownloadAnswer.fromMessage(structuredClone(message), 'background')

      expect(answer.is('invalid')).toBe(true)
      expect(answer.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(answer.validationErrors[0].toObject()).toEqual(broken.toObject())
    })

    test('builds the answer back with its outcome', () => {
      const message = new StartDownloadAnswer({ outcome: 'started', download }, context).toMessage()
      const answer = StartDownloadAnswer.fromMessage(structuredClone(message), 'background')

      expect(answer.is('started')).toBe(true)
      expect(answer.download).toEqual(download)
      expect(answer.requestId).toBe('r1')
    })
  })
})
