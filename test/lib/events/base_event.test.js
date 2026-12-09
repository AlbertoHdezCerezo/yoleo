import { jest } from '@jest/globals'
import { DeclarationError, ValidationError } from '../../../src/lib/declarations/index.js'
import { ArgumentError, BaseEvent } from '../../../src/lib/events/index.js'

class DownloadChanged extends BaseEvent {
  static {
    this.named('download.changed')
    this.field('id', String, { required: true })
    this.field('status', String, { required: true, in: ['queued', 'running:fetch', 'succeeded'] })
    this.field('percent', Number)
    this.field('progress', Object)
    this.validates('percentOnlyWhileRunning', 'succeededIsComplete')
  }

  percentOnlyWhileRunning (errors) {
    if (this.percent !== null && !this.status?.startsWith('running:')) errors.add('percent', 'percentOnlyWhileRunning')
  }

  succeededIsComplete (errors) {
    if (this.status === 'succeeded' && this.progress.done !== this.progress.total) errors.add(null, 'succeededIsComplete')
  }
}

class DownloadRemoved extends BaseEvent {
  static {
    this.named('download.removed')
    this.field('id', String, { required: true })
  }
}

const fields = { id: 'd1', status: 'running:fetch', percent: 50, progress: { done: 5, total: 10 } }
const context = { eventId: 'e1', replyTo: 'e0', sender: 'background', sentAt: '2026-12-05T10:00:00.000Z' }
const brokenRules = event => event.errors.map(({ field, rule }) => ({ field, rule }))

describe('BaseEvent', () => {
  describe('constructor', () => {
    test('sets the declared fields', () => {
      const event = new DownloadChanged(fields, context)

      expect(event.id).toBe('d1')
      expect(event.status).toBe('running:fetch')
      expect(event.percent).toBe(50)
      expect(event.progress).toEqual({ done: 5, total: 10 })
    })

    test('starts a field that is not given from its default', () => {
      const event = new DownloadChanged({ id: 'd1', status: 'queued' }, context)

      expect(event.percent).toBeNull()
      expect(event.progress).toEqual({})
    })

    test('normalises a field that declares a normaliser', () => {
      class SiteVisited extends BaseEvent {
        static {
          this.named('site.visited')
          this.field('site', String, { normalize: site => site.toLowerCase() })
        }
      }

      expect(new SiteVisited({ site: 'ArXiv.org' }, context).site).toBe('arxiv.org')
    })

    test('sets the context', () => {
      const event = new DownloadChanged(fields, context)

      expect(event.eventId).toBe('e1')
      expect(event.replyTo).toBe('e0')
      expect(event.sender).toBe('background')
      expect(event.sentAt).toBe('2026-12-05T10:00:00.000Z')
    })

    test('starts with an id of its own, replying to no event, and sent now', () => {
      jest.useFakeTimers({ now: new Date('2026-12-05T11:00:00Z') })
      const event = new DownloadChanged(fields, { sender: 'popup' })
      jest.useRealTimers()

      expect(event.eventId).toEqual(expect.any(String))
      expect(event.replyTo).toBeNull()
      expect(event.sentAt).toBe('2026-12-05T11:00:00.000Z')
    })

    test('gives each event an id of its own', () => {
      const first = new DownloadChanged(fields, { sender: 'popup' })
      const second = new DownloadChanged(fields, { sender: 'popup' })

      expect(first.eventId).not.toBe(second.eventId)
    })

    test('raises an ArgumentError for a field the event does not declare', () => {
      expect(() => new DownloadChanged({ ...fields, stauts: 'queued' }, context)).toThrow(ArgumentError)
    })

    test('reads each field through a getter with no setter', () => {
      const event = new DownloadChanged(fields, context)

      expect(() => { event.status = 'succeeded' }).toThrow(TypeError)
      expect(event.status).toBe('running:fetch')
    })

    test('freezes the event', () => {
      const event = new DownloadChanged(fields, context)

      expect(Object.isFrozen(event)).toBe(true)
      expect(() => { event.extra = true }).toThrow(TypeError)
    })

    test('raises a DeclarationError when the event\'s definition is wrong', () => {
      class Unnamed extends BaseEvent {}

      expect(() => new Unnamed({}, context)).toThrow(DeclarationError)
    })
  })

  describe('#validate', () => {
    test('is true when no rule is broken, with no errors', () => {
      const event = new DownloadChanged(fields, context)

      expect(event.validate()).toBe(true)
      expect(event.errors).toEqual([])
    })

    test('breaks required', () => {
      const event = new DownloadChanged({ ...fields, id: '' }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'id', rule: 'required' }])
    })

    test('breaks the type', () => {
      const event = new DownloadChanged({ ...fields, percent: '50' }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'percent', rule: 'type' }])
    })

    test('breaks in', () => {
      const event = new DownloadChanged({ ...fields, status: 'paused' }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([
        { field: 'status', rule: 'in' },
        { field: 'percent', rule: 'percentOnlyWhileRunning' }
      ])
    })

    test('breaks a rule of its own pointing at a field', () => {
      const event = new DownloadChanged({ ...fields, status: 'queued' }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'percent', rule: 'percentOnlyWhileRunning' }])
    })

    test('breaks a rule of its own about the whole event', () => {
      const event = new DownloadChanged({ ...fields, status: 'succeeded', percent: null }, context)

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: null, rule: 'succeededIsComplete' }])
    })

    test('keeps each error as a ValidationError', () => {
      const event = new DownloadChanged({ ...fields, id: null }, context)
      event.validate()

      event.errors.forEach(error => expect(error).toBeInstanceOf(ValidationError))
    })
  })

  describe('#errors', () => {
    test('is empty before the first validate()', () => {
      expect(new DownloadChanged({}, context).errors).toEqual([])
    })
  })

  describe('#payload', () => {
    test('is the declared fields as a plain object', () => {
      expect(new DownloadChanged(fields, context).payload).toEqual(fields)
    })
  })

  describe('#toMessage', () => {
    test('is the name, the context and the payload, as plain data', () => {
      const message = new DownloadChanged(fields, context).toMessage()

      expect(message).toEqual({ kind: 'event', name: 'download.changed', ...context, payload: fields })
      expect(structuredClone(message)).toEqual(message)
    })
  })

  describe('.fromMessage', () => {
    test('builds the event back, validated, keeping its ids', () => {
      const message = structuredClone(new DownloadChanged(fields, context).toMessage())
      const event = DownloadChanged.fromMessage(message, 'background')

      expect(event).toBeInstanceOf(DownloadChanged)
      expect(event.payload).toEqual(fields)
      expect(event.eventId).toBe('e1')
      expect(event.replyTo).toBe('e0')
      expect(event.sentAt).toBe('2026-12-05T10:00:00.000Z')
      expect(event.errors).toEqual([])
    })

    test('takes the sender from its argument, not from the message', () => {
      const message = { ...new DownloadChanged(fields, context).toMessage(), sender: 'manager' }

      expect(DownloadChanged.fromMessage(message, 'popup').sender).toBe('popup')
    })

    test('builds an invalid message into an event that is not valid', () => {
      const message = new DownloadChanged({ ...fields, status: 'paused', percent: null }, context).toMessage()
      const event = DownloadChanged.fromMessage(message, 'background')

      expect(event.validate()).toBe(false)
      expect(brokenRules(event)).toEqual([{ field: 'status', rule: 'in' }])
    })

    test('raises an ArgumentError for a message of another event', () => {
      const message = new DownloadRemoved({ id: 'd1' }, context).toMessage()

      expect(() => DownloadChanged.fromMessage(message, 'background')).toThrow(ArgumentError)
    })
  })

  describe('.subscribe', () => {
    test("subscribes the handler to the class through the context, and returns the context's unsubscribe", () => {
      const unsubscribe = () => {}
      const context = { subscribe: jest.fn(() => unsubscribe) }
      const handler = () => {}

      expect(DownloadChanged.subscribe(context, handler)).toBe(unsubscribe)
      expect(context.subscribe).toHaveBeenCalledWith(DownloadChanged, handler)
    })
  })

  describe('#toString', () => {
    test('carries no payload value', () => {
      const text = new DownloadChanged({ ...fields, id: 'download-id-fixture' }, context).toString()

      expect(text).not.toContain('download-id-fixture')
      expect(text).not.toContain('running:fetch')
    })
  })
})
