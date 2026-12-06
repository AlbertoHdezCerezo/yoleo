import { ValidationError } from '../../../src/lib/declarations/index.js'
import { EventRejected } from '../../../src/lib/events/index.js'

const context = { eventId: 'e2', replyTo: 'e1', sender: 'manager' }
const broken = new ValidationError({ owner: 'StartDownload', field: 'link', rule: 'required' })
const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('EventRejected', () => {
  describe('constructor', () => {
    test('reads validationErrors given as ValidationErrors', () => {
      const rejected = new EventRejected({ validationErrors: [broken] }, context)

      expect(rejected.validationErrors).toHaveLength(1)
      expect(rejected.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(rejected.validationErrors[0].toObject()).toEqual(broken.toObject())
    })

    test('reads validationErrors given as plain data as ValidationErrors', () => {
      const rejected = new EventRejected({ validationErrors: [broken.toObject()] }, context)

      expect(rejected.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(rejected.validationErrors[0].toObject()).toEqual(broken.toObject())
    })
  })

  describe('#validate', () => {
    test('is true for the rules an event broke, in reply to it', () => {
      expect(new EventRejected({ validationErrors: [broken] }, context).validate()).toBe(true)
    })

    test('keeps its own errors apart from validationErrors', () => {
      const rejected = new EventRejected({ validationErrors: [broken] }, context)
      rejected.validate()

      expect(rejected.errors).toEqual([])
    })

    test('breaks required when validationErrors is null', () => {
      const rejected = new EventRejected({ validationErrors: null }, context)

      expect(rejected.validate()).toBe(false)
      expect(brokenRules(rejected)).toEqual([{ field: 'validationErrors', rule: 'required' }])
    })

    test('breaks listsBrokenRules without validationErrors, or with none', () => {
      const missing = new EventRejected({}, context)
      const empty = new EventRejected({ validationErrors: [] }, context)

      expect(missing.validate()).toBe(false)
      expect(brokenRules(missing)).toEqual([{ field: 'validationErrors', rule: 'listsBrokenRules' }])
      expect(empty.validate()).toBe(false)
      expect(brokenRules(empty)).toEqual([{ field: 'validationErrors', rule: 'listsBrokenRules' }])
    })

    test('breaks the type when validationErrors is not a list', () => {
      const rejected = new EventRejected({ validationErrors: 'link' }, context)

      expect(rejected.validate()).toBe(false)
      expect(brokenRules(rejected)).toEqual([{ field: 'validationErrors', rule: 'type' }])
    })

    test('breaks repliesToAnEvent when it replies to no event', () => {
      const rejected = new EventRejected({ validationErrors: [broken] }, { ...context, replyTo: null })

      expect(rejected.validate()).toBe(false)
      expect(brokenRules(rejected)).toEqual([{ field: null, rule: 'repliesToAnEvent' }])
    })
  })

  describe('#payload', () => {
    test('holds validationErrors as plain data', () => {
      const rejected = new EventRejected({ validationErrors: [broken] }, context)

      expect(rejected.payload).toEqual({ validationErrors: [broken.toObject()] })
      expect(Object.getPrototypeOf(rejected.payload.validationErrors[0])).toBe(Object.prototype)
    })
  })

  describe('#toMessage', () => {
    test('carries validationErrors as plain data', () => {
      const message = new EventRejected({ validationErrors: [broken] }, context).toMessage()

      expect(message.payload.validationErrors).toEqual([broken.toObject()])
    })
  })

  describe('.fromMessage', () => {
    test('builds validationErrors back as ValidationErrors, keeping the event it replies to', () => {
      const message = structuredClone(new EventRejected({ validationErrors: [broken] }, context).toMessage())
      const rejected = EventRejected.fromMessage(message, 'background')

      expect(rejected.replyTo).toBe('e1')
      expect(rejected.validationErrors[0]).toBeInstanceOf(ValidationError)
      expect(rejected.validationErrors[0].toObject()).toEqual(broken.toObject())
      expect(rejected.errors).toEqual([])
    })
  })
})
