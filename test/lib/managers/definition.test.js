import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseEvent, EventFailed, EventRejected } from '../../../src/lib/events/index.js'
import { ManagerDefinition } from '../../../src/lib/managers/definition.js'

class StartDownload extends BaseEvent {
  static {
    this.named('test.definition.startDownload')
    this.field('link', String, { required: true })
  }
}

class DownloadStarted extends BaseEvent {
  static {
    this.named('test.definition.downloadStarted')
  }
}

class NoAccount extends BaseEvent {
  static {
    this.named('test.definition.noAccount')
  }
}

class NamelessEvent extends BaseEvent {}

class NoAccountError extends Error {}
class AccountRemovedError extends NoAccountError {}

class StartManager {}
class StartAgainManager {}

// Asserts the kind of the error and the class it names.
function expectDeclarationErrorOf (owner, validate) {
  expect(validate).toThrow(DeclarationError)
  expect(validate).toThrow(expect.objectContaining({ owner }))
}

function startDefinition () {
  const definition = new ManagerDefinition(StartManager)
  definition.declareTrigger(StartDownload)
  definition.declareReplies([DownloadStarted])
  return definition
}

describe('ManagerDefinition', () => {
  describe('constructor', () => {
    test('starts with no trigger, no replies and no rescues', () => {
      const definition = new ManagerDefinition(StartManager)

      expect(definition.trigger).toBeNull()
      expect(definition.replies).toEqual([])
      expect(definition.rescueFor(new NoAccountError())).toBeUndefined()
    })
  })

  describe('#copy', () => {
    test('copies the trigger, the replies and the rescues', () => {
      const definition = startDefinition()
      definition.declareReplies([NoAccount])
      definition.declareRescue(NoAccountError, NoAccount)

      const copy = definition.copy(StartAgainManager)

      expect(copy.owner).toBe(StartAgainManager)
      expect(copy.trigger).toBe(StartDownload)
      expect(copy.replies).toEqual([DownloadStarted, NoAccount])
      expect(copy.rescueFor(new NoAccountError()).Event).toBe(NoAccount)
    })

    test('leaves the original unchanged when the copy is added to', () => {
      const definition = startDefinition()
      const copy = definition.copy(StartAgainManager)

      copy.declareReplies([NoAccount])
      copy.declareRescue(NoAccountError, NoAccount)

      expect(definition.replies).toEqual([DownloadStarted])
      expect(definition.rescueFor(new NoAccountError())).toBeUndefined()
    })
  })

  describe('#declareTrigger', () => {
    test('replaces the trigger declared before', () => {
      const definition = startDefinition()

      definition.declareTrigger(DownloadStarted)

      expect(definition.trigger).toBe(DownloadStarted)
    })
  })

  describe('#declareReplies', () => {
    test('adds to the replies declared before, in order', () => {
      const definition = startDefinition()

      definition.declareReplies([NoAccount])

      expect(definition.replies).toEqual([DownloadStarted, NoAccount])
    })
  })

  describe('#mayReplyWith', () => {
    test.each([
      ['a declared reply', DownloadStarted, true],
      ['EventRejected', EventRejected, true],
      ['EventFailed', EventFailed, true],
      ['an event it does not declare', NoAccount, false]
    ])('is %s → %s', (_, Event, expected) => {
      expect(startDefinition().mayReplyWith(Event)).toBe(expected)
    })
  })

  describe('#rescueFor', () => {
    test('finds the rescue of an exception of its class, or of a subclass', () => {
      const definition = startDefinition()
      definition.declareRescue(NoAccountError, NoAccount)

      expect(definition.rescueFor(new NoAccountError()).Event).toBe(NoAccount)
      expect(definition.rescueFor(new AccountRemovedError()).Event).toBe(NoAccount)
      expect(definition.rescueFor(new Error('another failure'))).toBeUndefined()
    })

    test('finds the first matching rescue, in declared order', () => {
      const definition = startDefinition()
      definition.declareRescue(NoAccountError, NoAccount)
      definition.declareRescue(AccountRemovedError, DownloadStarted)

      expect(definition.rescueFor(new AccountRemovedError()).Event).toBe(NoAccount)
    })

    test('builds the reply fields from the exception, and none without a builder', () => {
      const definition = startDefinition()
      definition.declareRescue(AccountRemovedError, DownloadStarted, error => ({ code: error.code }))
      definition.declareRescue(NoAccountError, NoAccount)
      const removed = Object.assign(new AccountRemovedError(), { code: 'GONE' })

      expect(definition.rescueFor(removed).fieldsFor(removed)).toEqual({ code: 'GONE' })
      expect(definition.rescueFor(new NoAccountError()).fieldsFor(new NoAccountError())).toEqual({})
    })
  })

  describe('#validate', () => {
    test('passes a manager with a trigger, its replies and rescues to them', () => {
      const definition = startDefinition()
      definition.declareRescue(NoAccountError, EventFailed, () => ({ reason: 'INTERNAL' }))

      expect(() => definition.validate()).not.toThrow()
    })

    test('raises a DeclarationError naming the manager when it has no trigger', () => {
      const definition = new ManagerDefinition(StartManager)

      expectDeclarationErrorOf('StartManager', () => definition.validate())
    })

    test.each([
      ['its trigger', definition => definition.declareTrigger(NoAccountError)],
      ['one of its replies', definition => definition.declareReplies([DownloadStarted, 'download.started'])],
      ['a rescue\'s reply', definition => definition.declareRescue(NoAccountError, null)]
    ])('raises a DeclarationError naming the manager when %s is not an event', (_, declare) => {
      const definition = startDefinition()
      declare(definition)

      expectDeclarationErrorOf('StartManager', () => definition.validate())
    })

    test('raises a DeclarationError naming the manager when a rescue replies with an event it does not declare', () => {
      const definition = startDefinition()
      definition.declareRescue(NoAccountError, NoAccount)

      expectDeclarationErrorOf('StartManager', () => definition.validate())
    })

    test('raises the DeclarationError of an event it names whose own declarations are wrong', () => {
      const definition = startDefinition()
      definition.declareReplies([NamelessEvent])

      expectDeclarationErrorOf('NamelessEvent', () => definition.validate())
    })
  })
})
