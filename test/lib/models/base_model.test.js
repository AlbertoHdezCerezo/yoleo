import { jest } from '@jest/globals'
import { DeclarationError, ValidationError } from '../../../src/lib/declarations/index.js'
import { ArgumentError, BaseModel } from '../../../src/lib/models/index.js'

class Download extends BaseModel {
  static {
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
    this.attribute('attempts', Array)
    this.attribute('settings', Object)
    this.attribute('size', Number)
    this.attribute('createdAt', String, { default: () => new Date().toISOString() })
    this.validates('nameHasNoSlash', 'succeededHasAttempts')
  }

  nameHasNoSlash (errors) { if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash') }
  succeededHasAttempts (errors) { if (this.status === 'succeeded' && this.attempts.length === 0) errors.add(null, 'succeededHasAttempts') }
}

const values = { link: 'https://example.com/a.pdf', name: 'a.pdf' }
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))

describe('BaseModel', () => {
  describe('constructor', () => {
    test('starts an attribute from its default value', () => {
      expect(new Download(values).status).toBe('queued')
    })

    test('calls a default function for each instance', () => {
      jest.useFakeTimers({ now: new Date('2026-12-05T10:00:00Z') })
      const first = new Download(values)
      jest.setSystemTime(new Date('2026-12-05T11:00:00Z'))
      const second = new Download(values)
      jest.useRealTimers()

      expect(first.createdAt).toBe('2026-12-05T10:00:00.000Z')
      expect(second.createdAt).toBe('2026-12-05T11:00:00.000Z')
    })

    test('does not call a default function when the value is given', () => {
      const createdAt = jest.fn(() => '2026-12-05T10:00:00.000Z')
      class Note extends BaseModel {
        static {
          this.attribute('createdAt', String, { default: createdAt })
        }
      }

      expect(new Note({ createdAt: '2026-01-01T00:00:00.000Z' }).createdAt).toBe('2026-01-01T00:00:00.000Z')
      expect(createdAt).not.toHaveBeenCalled()
    })

    test('normalises an attribute that declares a normaliser, when built and when assigned', () => {
      class Bookmark extends BaseModel {
        static {
          this.attribute('site', String, { normalize: site => site.toLowerCase() })
        }
      }

      const bookmark = new Bookmark({ site: 'ArXiv.org' })
      expect(bookmark.site).toBe('arxiv.org')

      bookmark.site = 'Example.ORG'
      expect(bookmark.site).toBe('example.org')

      bookmark.site = null
      expect(bookmark.site).toBeNull()
    })

    test('starts an attribute without a default as null', () => {
      expect(new Download(values).size).toBeNull()
    })

    test('starts Array and Object attributes empty, fresh per instance', () => {
      const first = new Download(values)
      const second = new Download(values)

      expect(first.attempts).toEqual([])
      expect(first.settings).toEqual({})
      expect(first.attempts).not.toBe(second.attempts)
      expect(first.settings).not.toBe(second.settings)
    })

    test('sets the given values', () => {
      const download = new Download({ ...values, status: 'running', size: 12 })

      expect(download.link).toBe('https://example.com/a.pdf')
      expect(download.status).toBe('running')
      expect(download.size).toBe(12)
    })

    test('refuses a key the model does not declare', () => {
      expect(() => new Download({ ...values, lnik: 'https://example.com/b.pdf' })).toThrow(ArgumentError)
    })

    test('refuses a model whose definition is wrong', () => {
      class Broken extends BaseModel {
        static {
          this.validates('nameIsShort')
        }
      }

      expect(() => new Broken()).toThrow(DeclarationError)
    })

    test('a subclass inherits its parent\'s declarations and adds to them, leaving the parent unchanged', () => {
      class Book extends Download {
        static {
          this.attribute('pages', Number, { default: 1 })
        }
      }

      expect(new Book(values).status).toBe('queued')
      expect(new Book(values).pages).toBe(1)
      expect(() => new Download({ ...values, pages: 1 })).toThrow(ArgumentError)
    })
  })

  describe('accessors', () => {
    test('get and set each attribute', () => {
      const download = new Download(values)
      download.status = 'running'

      expect(download.status).toBe('running')
    })

    test('setting does not validate', () => {
      const download = new Download(values)

      expect(() => { download.status = 'paused' }).not.toThrow()
      expect(download.status).toBe('paused')
      expect(download.errors).toEqual([])
    })
  })

  describe('#validate', () => {
    test('returns true for a valid model, with no errors', async () => {
      const download = new Download(values)

      expect(await download.validate()).toBe(true)
      expect(download.errors).toEqual([])
    })

    test('returns false and fills errors with a ValidationError per rule broken', async () => {
      const download = new Download({ ...values, status: 'paused' })

      expect(await download.validate()).toBe(false)
      expect(download.errors).toHaveLength(1)
      expect(download.errors[0]).toBeInstanceOf(ValidationError)
      expect(download.errors[0].field).toBe('status')
      expect(download.errors[0].rule).toBe('in')
    })

    test('never puts the value in an error', async () => {
      const download = new Download({ ...values, name: 'secret-report/2026', size: 'secret-size' })
      await download.validate()

      expect(download.errors).not.toHaveLength(0)
      download.errors.forEach(error => {
        expect(JSON.stringify(error.toObject())).not.toContain('secret')
      })
    })

    test.each([null, undefined, ''])('breaks required with %p', async link => {
      const download = new Download({ ...values, link })
      await download.validate()

      expect(brokenRules(download)).toEqual([{ field: 'link', rule: 'required' }])
    })

    test.each([
      ['link', 'https://example.com/a.pdf', 1],
      ['size', 12, '12'],
      ['attempts', ['first'], 'first'],
      ['settings', { theme: 'dark' }, ['dark']]
    ])('checks the type of %p', async (attribute, right, wrong) => {
      const valid = new Download({ ...values, [attribute]: right })
      const invalid = new Download({ ...values, [attribute]: wrong })
      await valid.validate()
      await invalid.validate()

      expect(brokenRules(valid)).toEqual([])
      expect(brokenRules(invalid)).toContainEqual({ field: attribute, rule: 'type' })
    })

    test('checks the type of a Boolean', async () => {
      class Account extends BaseModel {
        static {
          this.attribute('paired', Boolean)
        }
      }
      const valid = new Account({ paired: true })
      const invalid = new Account({ paired: 'yes' })

      expect(await valid.validate()).toBe(true)
      expect(await invalid.validate()).toBe(false)
      expect(brokenRules(invalid)).toEqual([{ field: 'paired', rule: 'type' }])
    })

    test('breaks in with a value outside the allowed ones', async () => {
      const download = new Download({ ...values, status: 'paused' })
      await download.validate()

      expect(brokenRules(download)).toEqual([{ field: 'status', rule: 'in' }])
    })

    test('runs a rule of the model\'s own pointing at an attribute', async () => {
      const download = new Download({ ...values, name: 'a/b' })
      await download.validate()

      expect(brokenRules(download)).toEqual([{ field: 'name', rule: 'nameHasNoSlash' }])
    })

    test('runs a rule of the model\'s own about the whole model', async () => {
      const download = new Download({ ...values, status: 'succeeded' })
      await download.validate()

      expect(brokenRules(download)).toEqual([{ field: null, rule: 'succeededHasAttempts' }])
    })

    test('lists the errors by attribute in declared order, then the model\'s own rules in declared order', async () => {
      const download = new Download({ link: '', name: 'a/b', status: 'succeeded', size: 'big' })
      await download.validate()

      expect(brokenRules(download)).toEqual([
        { field: 'link', rule: 'required' },
        { field: 'size', rule: 'type' },
        { field: 'name', rule: 'nameHasNoSlash' },
        { field: null, rule: 'succeededHasAttempts' }
      ])
    })

    test('skips the other rules of an attribute that broke required', async () => {
      const download = new Download({ ...values, name: null })
      await download.validate()

      expect(brokenRules(download)).toEqual([{ field: 'name', rule: 'required' }])
    })

    test('awaits a rule of the model\'s own that is async', async () => {
      class Bookmark extends BaseModel {
        static {
          this.attribute('name', String)
          this.validates('nameIsFree')
        }

        async nameIsFree (errors) { if (await Promise.resolve(this.name === 'taken.pdf')) errors.add('name', 'nameIsFree') }
      }

      const taken = new Bookmark({ name: 'taken.pdf' })

      expect(await taken.validate()).toBe(false)
      expect(brokenRules(taken)).toEqual([{ field: 'name', rule: 'nameIsFree' }])
      expect(await new Bookmark({ name: 'a.pdf' }).validate()).toBe(true)
    })

    test('resets errors on each call', async () => {
      const download = new Download({ ...values, status: 'paused' })
      await download.validate()
      download.status = 'running'

      expect(await download.validate()).toBe(true)
      expect(download.errors).toEqual([])
    })
  })

  describe('#toObject', () => {
    test('is a plain object with every attribute', () => {
      const download = new Download({ ...values, createdAt: '2026-12-05T10:00:00.000Z' })
      const object = download.toObject()

      expect(Object.getPrototypeOf(object)).toBe(Object.prototype)
      expect(object).toEqual({
        link: 'https://example.com/a.pdf',
        name: 'a.pdf',
        status: 'queued',
        attempts: [],
        settings: {},
        size: null,
        createdAt: '2026-12-05T10:00:00.000Z'
      })
    })
  })

  describe('.fromObject', () => {
    test('builds back the model toObject returned', () => {
      const download = new Download({ ...values, status: 'running', attempts: ['first'] })
      const copy = Download.fromObject(download.toObject())

      expect(copy).toBeInstanceOf(Download)
      expect(copy.toObject()).toEqual(download.toObject())
    })

    test('leaves out the keys the model does not declare', () => {
      const copy = Download.fromObject({ ...new Download(values).toObject(), priority: 'high' })

      expect(copy.toObject()).not.toHaveProperty('priority')
    })
  })
})
