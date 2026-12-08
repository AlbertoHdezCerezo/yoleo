import { jest } from '@jest/globals'
import { BaseEvent, EventFailed, EventRejected, INTERNAL_REASON } from '../../../../src/lib/events/index.js'
import { BaseManager } from '../../../../src/lib/managers/index.js'
import { MessagingError } from '../../../../src/lib/messaging/index.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { MockScript, MockStep } from '../../../../src/app/context/mock/mock_script.js'

class Ping extends BaseEvent {
  static {
    this.named('test.context.ping')
    this.field('word', String, { required: true })
  }
}

class Pong extends BaseEvent {
  static {
    this.named('test.context.pong')
    this.field('words', Array, { required: true })
  }
}

class Other extends BaseEvent {
  static {
    this.named('test.context.other')
  }
}

class Tick extends BaseEvent {
  static {
    this.named('test.context.tick')
    this.field('count', Number, { required: true })
  }
}

// A background manager the mock answers for, as a view triggers it.
class PingManager extends BaseManager {
  static {
    this.triggeredBy(Ping)
    this.repliesWith(Pong)
  }
}

const aContext = (options = {}) => new MockApplicationContext({ sender: 'popup', replyDelayMs: 0, ...options })
const aPing = (word = 'hello') => new Ping({ word }, { sender: 'popup' })
const aTick = (count) => new Tick({ count }, { sender: 'background' })

// A context whose Ping answer replies a Pong carrying the word, kept in a list the spec can look at.
function aPongingContext (options) {
  const context = aContext(options)
  const words = ['first']
  context.answer(Ping, event => context.replyTo(event, Pong, { words: [...words, event.word] }))
  return { context, words }
}

describe('MockApplicationContext', () => {
  afterEach(() => jest.useRealTimers())

  describe('#sender', () => {
    test('is the page it was built for', () => {
      expect(aContext({ sender: 'sidePanel' }).sender).toBe('sidePanel')
    })
  })

  describe('#send', () => {
    test('waits for an async answer, one that reads the vault', async () => {
      const context = aContext()
      context.answer(Ping, async event => context.replyTo(event, Pong, { words: [await Promise.resolve(event.word)] }))

      const reply = await context.send(aPing('read'), [Pong])

      expect(reply).toBeInstanceOf(Pong)
      expect(reply.words).toEqual(['read'])
    })

    test('answers a background manager a view triggers, from the page', async () => {
      const context = aContext({ sender: 'sidePanel' })
      let trigger
      context.answer(Ping, event => {
        trigger = event
        return context.replyTo(event, Pong, { words: [] })
      })

      const reply = await PingManager.trigger(context, { word: 'hello' })

      expect(reply).toBeInstanceOf(Pong)
      expect(trigger.sender).toBe('sidePanel')
    })

    test("replies with an instance of the reply's class, to the event, from the background", async () => {
      const { context } = aPongingContext()
      const ping = aPing()

      const reply = await context.send(ping, [Pong])

      expect(reply).toBeInstanceOf(Pong)
      expect(reply.words).toEqual(['first', 'hello'])
      expect(reply.replyTo).toBe(ping.eventId)
      expect(reply.sender).toBe('background')
    })

    test('replies after replyDelayMs', async () => {
      jest.useFakeTimers()
      const { context } = aPongingContext({ replyDelayMs: 250 })
      const replied = jest.fn()

      context.send(aPing(), [Pong]).then(replied)
      await jest.advanceTimersByTimeAsync(249)
      expect(replied).not.toHaveBeenCalled()

      await jest.advanceTimersByTimeAsync(1)
      expect(replied).toHaveBeenCalledWith(expect.any(Pong))
    })

    test('rejects an event that does not validate at once, with its errors, and runs no answer', async () => {
      jest.useFakeTimers()
      const context = aContext({ replyDelayMs: 250 })
      const answer = jest.fn()
      context.answer(Ping, answer)
      const ping = new Ping({}, { sender: 'popup' })

      const reply = await context.send(ping, [Pong])

      expect(reply).toBeInstanceOf(EventRejected)
      expect(reply.replyTo).toBe(ping.eventId)
      expect(reply.validationErrors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'word', rule: 'required' }])
      expect(answer).not.toHaveBeenCalled()
    })

    test.each([
      ['it has no answer for the event', (context) => {}],
      ['the answer throws', (context) => context.answer(Ping, () => { throw new Error('answer-failure-fixture') })],
      ['the answer rejects', (context) => context.answer(Ping, async () => { throw new Error('answer-failure-fixture') })],
      ['the reply is not one it may be', (context) => context.answer(Ping, event => context.replyTo(event, Other))],
      ['the reply replies to another event', (context) => context.answer(Ping, () => context.replyTo(aPing(), Pong, { words: [] }))],
      ['the reply does not validate', (context) => context.answer(Ping, event => context.replyTo(event, Pong, { words: 'not-a-list' }))],
      ['the reply cannot cross as a message', (context) => context.answer(Ping, event => context.replyTo(event, Pong, { words: [() => {}] }))]
    ])('replies with an INTERNAL EventFailed when %s', async (_, setUp) => {
      const context = aContext()
      setUp(context)
      const ping = aPing()

      const reply = await context.send(ping, [Pong])

      expect(reply).toBeInstanceOf(EventFailed)
      expect(reply.reason).toBe(INTERNAL_REASON)
      expect(reply.replyTo).toBe(ping.eventId)
    })

    test('replies with a copy: changing it leaves what the answer built alone', async () => {
      const context = aContext()
      const words = ['first']
      context.answer(Ping, event => context.replyTo(event, Pong, { words }))

      const reply = await context.send(aPing(), [Pong])
      reply.words.push('changed')

      expect(words).toEqual(['first'])
    })
  })

  describe('#subscribe', () => {
    test('calls the handler with each event of its class the context publishes, as a copy from the background', () => {
      const context = aContext()
      const handler = jest.fn()
      context.subscribe(Tick, handler)
      const tick = aTick(1)

      context.publish(tick)

      expect(handler).toHaveBeenCalledTimes(1)
      const [received] = handler.mock.calls[0]
      expect(received).toBeInstanceOf(Tick)
      expect(received).not.toBe(tick)
      expect(received.count).toBe(1)
      expect(received.sender).toBe('background')
    })

    test('leaves out the subscribers of other classes', () => {
      const context = aContext()
      const handler = jest.fn()
      context.subscribe(Other, handler)

      context.publish(aTick(1))

      expect(handler).not.toHaveBeenCalled()
    })

    test('stops calling the handler once unsubscribed', () => {
      const context = aContext()
      const handler = jest.fn()
      const unsubscribe = context.subscribe(Tick, handler)

      unsubscribe()
      context.publish(aTick(1))

      expect(handler).not.toHaveBeenCalled()
    })
  })

  describe('#publish', () => {
    test('raises a MessagingError for an event that does not validate', () => {
      expect(() => aContext().publish(new Tick({}, { sender: 'background' }))).toThrow(MessagingError)
    })

    test('raises a MessagingError for a reply', () => {
      const context = aContext()

      expect(() => context.publish(context.replyTo(aPing(), Tick, { count: 1 }))).toThrow(MessagingError)
    })
  })

  describe('#answer', () => {
    test('replaces the answer to the trigger', async () => {
      const { context } = aPongingContext()
      context.answer(Ping, event => context.replyTo(event, Pong, { words: ['replaced'] }))

      const reply = await context.send(aPing(), [Pong])

      expect(reply.words).toEqual(['replaced'])
    })
  })

  describe('#replyTo', () => {
    test('builds the reply to the event, from the background', () => {
      const ping = aPing()

      const reply = aContext().replyTo(ping, Pong, { words: ['a'] })

      expect(reply).toBeInstanceOf(Pong)
      expect(reply.replyTo).toBe(ping.eventId)
      expect(reply.sender).toBe('background')
      expect(reply.words).toEqual(['a'])
    })
  })

  describe('#play', () => {
    test('publishes the steps in order, each at its time after the one before', async () => {
      jest.useFakeTimers()
      const context = aContext()
      const counts = []
      context.subscribe(Tick, ({ count }) => counts.push(count))

      context.play(new MockScript([
        new MockStep({ afterMs: 100, event: aTick(1) }),
        new MockStep({ afterMs: 300, event: aTick(2) })
      ]))

      await jest.advanceTimersByTimeAsync(99)
      expect(counts).toEqual([])
      await jest.advanceTimersByTimeAsync(1)
      expect(counts).toEqual([1])
      await jest.advanceTimersByTimeAsync(299)
      expect(counts).toEqual([1])
      await jest.advanceTimersByTimeAsync(1)
      expect(counts).toEqual([1, 2])
    })

    test('starts a script an answer plays once its reply has been delivered', async () => {
      jest.useFakeTimers()
      const context = aContext()
      const seen = []
      context.subscribe(Tick, () => seen.push('tick'))
      context.answer(Ping, event => {
        context.play(new MockScript([new MockStep({ afterMs: 0, event: aTick(1) })]))
        return context.replyTo(event, Pong, { words: [] })
      })

      const sent = context.send(aPing(), [Pong]).then(() => seen.push('reply'))
      await jest.advanceTimersByTimeAsync(0)
      await sent

      expect(seen).toEqual(['reply', 'tick'])
    })

    test('still publishes the steps after one whose subscriber throws, a bug in a view', async () => {
      jest.useFakeTimers()
      const context = aContext()
      const counts = []
      context.subscribe(Tick, ({ count }) => {
        counts.push(count)
        if (count === 1) throw new Error('view-failure-fixture')
      })
      context.play(new MockScript([
        new MockStep({ afterMs: 100, event: aTick(1) }),
        new MockStep({ afterMs: 100, event: aTick(2) })
      ]))

      await jest.advanceTimersByTimeAsync(100).catch(() => {})
      await jest.advanceTimersByTimeAsync(100)

      expect(counts).toEqual([1, 2])
    })
  })

  describe('#stop', () => {
    test('cancels every step still to come', async () => {
      jest.useFakeTimers()
      const context = aContext()
      const counts = []
      context.subscribe(Tick, ({ count }) => counts.push(count))
      context.play(new MockScript([
        new MockStep({ afterMs: 100, event: aTick(1) }),
        new MockStep({ afterMs: 100, event: aTick(2) })
      ]))

      await jest.advanceTimersByTimeAsync(100)
      context.stop()
      await jest.advanceTimersByTimeAsync(1000)

      expect(counts).toEqual([1])
    })
  })
})
