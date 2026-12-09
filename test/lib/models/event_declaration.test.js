import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseEvent } from '../../../src/lib/events/index.js'
import { EventDeclaration } from '../../../src/lib/models/event_declaration.js'
import { BaseModel } from '../../../src/lib/models/index.js'

class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { default: 'queued' })
  }
}

class Note extends BaseModel {
  static {
    this.attribute('text', String)
  }
}

// What BaseModel.usePublisher takes: it keeps what it is given to publish.
class RecordingPublisher {
  sender = 'background'
  published = []

  publish (event) {
    this.published.push(event)
  }
}

const fieldNames = Event => Event.definition.fieldDeclarations.map(({ name }) => name)
const validate = (declaration, Model = Download) => () => declaration.validateDeclaration(Model.definition)

describe('EventDeclaration', () => {
  describe('#name', () => {
    test('is the event class\'s name', () => {
      expect(new EventDeclaration('DownloadUpdated', { after: 'update' }).name).toBe('DownloadUpdated')
    })
  })

  describe('#moment', () => {
    test.each([
      ['create', 'afterCreate'],
      ['update', 'afterUpdate'],
      ['destroy', 'afterDestroy']
    ])('is the after-callback moment of %s', (after, moment) => {
      expect(new EventDeclaration('DownloadChanged', { after }).moment).toBe(moment)
    })
  })

  describe('#buildEvent', () => {
    test('builds an event named after the store and the past tense, with the declared class name', () => {
      const Event = new EventDeclaration('DownloadDestroyed', { after: 'destroy' }).buildEvent(Download.definition)

      expect(Event.prototype).toBeInstanceOf(BaseEvent)
      expect(Event.name).toBe('DownloadDestroyed')
      expect(Event.definition.name).toBe('downloads.destroyed')
    })

    test('carries every attribute when no fields are listed', () => {
      const Event = new EventDeclaration('DownloadCreated', { after: 'create' }).buildEvent(Download.definition)

      expect(fieldNames(Event)).toEqual(['id', 'name', 'status'])
    })

    test('carries the id and the listed fields only, when fields are listed', () => {
      const Event = new EventDeclaration('DownloadUpdated', { after: 'update', fields: ['status'] }).buildEvent(Download.definition)

      expect(fieldNames(Event)).toEqual(['id', 'status'])
    })

    test('reads the model as the subject of its name, stored, with the values it carries', () => {
      const Event = new EventDeclaration('DownloadUpdated', { after: 'update', fields: ['status'] }).buildEvent(Download.definition)

      const { download } = new Event({ id: 'd1', status: 'running' }, { sender: 'background' })

      expect(download).toBeInstanceOf(Download)
      expect(download.draft).toBe(false)
      expect(download.toObject()).toEqual({ id: 'd1', name: null, status: 'running' })
    })
  })

  describe('#runOn', () => {
    test('publishes the event through the publisher, from its sender, with the model\'s values', async () => {
      class Account extends BaseModel {
        static {
          this.storedIn('accounts')
          this.attribute('name', String)
          this.attribute('email', String)
          this.publishes('AccountUpdated', { after: 'update', fields: ['name'] })
        }
      }
      const publisher = new RecordingPublisher()
      const account = Account.fromRecord({ id: 'a1', name: 'Ada', email: 'ada@example.com' })

      await Account.definition.eventDeclarations[0].runOn(account, publisher)

      const [event] = publisher.published
      expect(event).toBeInstanceOf(Account.Events.AccountUpdated)
      expect(event.sender).toBe('background')
      expect(event.payload).toEqual({ id: 'a1', name: 'Ada' })
    })
  })

  describe('#validateDeclaration', () => {
    test('accepts a declaration that follows every rule', () => {
      expect(validate(new EventDeclaration('DownloadUpdated', { after: 'update', fields: ['id', 'status'] }))).not.toThrow()
    })

    test.each([
      ['after is not create, update or destroy', new EventDeclaration('DownloadSaved', { after: 'save' })],
      ['its name does not end in the past tense of after', new EventDeclaration('DownloadChanged', { after: 'update' })],
      ['its name is only the past tense', new EventDeclaration('Updated', { after: 'update' })],
      ['a listed field is not an attribute', new EventDeclaration('DownloadUpdated', { after: 'update', fields: ['state'] })],
      ['its subject is also an attribute', new EventDeclaration('StatusUpdated', { after: 'update' })]
    ])('raises a DeclarationError when %s', (_, declaration) => {
      expect(validate(declaration)).toThrow(DeclarationError)
    })

    test('raises a DeclarationError when the model is not stored', () => {
      expect(validate(new EventDeclaration('NoteCreated', { after: 'create' }), Note)).toThrow(DeclarationError)
    })
  })
})
