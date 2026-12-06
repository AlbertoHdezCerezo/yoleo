import { IDBFactory } from 'fake-indexeddb'

import { Account } from '../../../src/app/models/account.js'
import { AccountAlreadyConnectedError, AccountStateError, DomainError, NoAccountError } from '../../../src/app/models/errors.js'
import { BaseModel } from '../../../src/lib/model/index.js'
import { Database } from '../../../src/lib/storage/index.js'

const EMAIL = 'reader@example.com'
const OTHER_EMAIL = 'other.reader@example.com'
const CLOUD_ACCOUNT_ID = 'auth0|reader-fixture'
const OTHER_CLOUD_ACCOUNT_ID = 'auth0|other-reader-fixture'

const at = iso => () => new Date(iso)
const brokenRules = model => model.errors.map(({ field, rule }) => ({ field, rule }))
const validValues = {
  cloudAccountId: CLOUD_ACCOUNT_ID,
  email: EMAIL,
  connectedAt: '2026-12-05T10:00:00.000Z'
}

/** @returns {Promise<unknown>} what the promise rejected with */
async function rejectionOf (promise) {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('expected the promise to reject')
}

describe('Account', () => {
  beforeEach(async () => {
    const database = await Database.open({ version: 1, stores: ['accounts'], indexedDB: new IDBFactory() })
    BaseModel.useDatabase(database)
  })

  const connect = (overrides = {}) => Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID, email: EMAIL, ...overrides })

  async function accountWithStatus (status) {
    const account = await connect()
    if (status === 'accessLost') await account.loseAccess('signed-out')
    if (status === 'disconnected') await account.disconnect()
    return account
  }

  describe('constructor', () => {
    test('starts connected', () => {
      expect(new Account(validValues).status).toBe('connected')
    })

    test('accepts valid values', async () => {
      const account = new Account({ ...validValues, status: 'accessLost', accessLostAt: '2026-12-05T11:00:00.000Z', accessLostReason: 'another-account' })

      expect(await account.validate()).toBe(true)
    })

    test('requires the cloud account id, the e-mail address and when it connected', async () => {
      const account = new Account()

      expect(await account.validate()).toBe(false)
      expect(brokenRules(account)).toEqual([
        { field: 'cloudAccountId', rule: 'required' },
        { field: 'email', rule: 'required' },
        { field: 'connectedAt', rule: 'required' }
      ])
    })

    test('refuses a status or an access-lost reason outside the allowed ones', async () => {
      const account = new Account({ ...validValues, status: 'paired', accessLostReason: 'expired' })

      expect(await account.validate()).toBe(false)
      expect(brokenRules(account)).toEqual([
        { field: 'status', rule: 'in' },
        { field: 'accessLostReason', rule: 'in' }
      ])
    })

    test('never puts the e-mail address in a validation error', async () => {
      const account = new Account({ ...validValues, cloudAccountId: '', status: 'paired', accessLostReason: 'expired' })
      await account.validate()

      expect(account.errors).toHaveLength(3)
      account.errors.forEach(error => expect(error.message).not.toContain(EMAIL))
    })
  })

  describe('.connect', () => {
    test('creates a new account, connected since now', async () => {
      const account = await connect({ now: at('2026-12-05T10:00:00.000Z') })

      expect(account.draft).toBe(false)
      expect(account.status).toBe('connected')
      expect(account.connectedAt).toBe('2026-12-05T10:00:00.000Z')
      expect(await Account.find(account.id)).toMatchObject({ cloudAccountId: CLOUD_ACCOUNT_ID, email: EMAIL, status: 'connected' })
    })

    test('connects the same record again after a disconnection, with the e-mail address refreshed', async () => {
      const first = await connect({ now: at('2026-12-05T10:00:00.000Z') })
      await first.disconnect()

      const again = await connect({ email: OTHER_EMAIL, now: at('2026-12-06T10:00:00.000Z') })

      expect(again.id).toBe(first.id)
      expect(await Account.search()).toHaveLength(1)
      expect(await Account.find(first.id)).toMatchObject({
        email: OTHER_EMAIL,
        status: 'connected',
        connectedAt: '2026-12-06T10:00:00.000Z'
      })
    })

    test('connects the same record again after its access was lost and cleared, forgetting the loss', async () => {
      const first = await connect()
      await first.loseAccess('signed-out')
      await first.clear()

      const again = await connect()

      expect(again.id).toBe(first.id)
      expect(await Account.find(first.id)).toMatchObject({ status: 'connected', accessLostAt: null, accessLostReason: null })
    })

    test('creates another record for another account once the first is disconnected', async () => {
      const first = await connect()
      await first.disconnect()

      const other = await connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID, email: OTHER_EMAIL })

      expect(other.id).not.toBe(first.id)
      expect(await Account.search()).toHaveLength(2)
    })

    test.each(['connected', 'accessLost'])('refuses another account while one is %s', async status => {
      await accountWithStatus(status)

      const error = await rejectionOf(connect({ cloudAccountId: OTHER_CLOUD_ACCOUNT_ID, email: OTHER_EMAIL }))

      expect(error).toBeInstanceOf(AccountAlreadyConnectedError)
      expect(error).toBeInstanceOf(DomainError)
      expect(error.message).not.toContain(EMAIL)
      expect(await Account.search()).toHaveLength(1)
    })

    test('refuses the same account while its access is lost, until it is cleared', async () => {
      await accountWithStatus('accessLost')

      expect(await rejectionOf(connect())).toBeInstanceOf(AccountAlreadyConnectedError)
    })

    test('writes nothing when the values are not valid, and says why', async () => {
      const account = await connect({ email: '' })

      expect(account.draft).toBe(true)
      expect(brokenRules(account)).toEqual([{ field: 'email', rule: 'required' }])
      expect(await Account.search()).toEqual([])
    })
  })

  describe('.current', () => {
    test('is null with no account', async () => {
      expect(await Account.current()).toBeNull()
    })

    test.each(['connected', 'accessLost'])('is the account when it is %s', async status => {
      const account = await accountWithStatus(status)

      expect((await Account.current()).id).toBe(account.id)
    })

    test('is null when the account is disconnected', async () => {
      await accountWithStatus('disconnected')

      expect(await Account.current()).toBeNull()
    })
  })

  describe('.connected', () => {
    test('is the connected account', async () => {
      const account = await accountWithStatus('connected')

      expect((await Account.connected()).id).toBe(account.id)
    })

    test('refuses when there is no account', async () => {
      expect(await rejectionOf(Account.connected())).toBeInstanceOf(NoAccountError)
    })

    test.each(['accessLost', 'disconnected'])('refuses when the account is %s', async status => {
      await accountWithStatus(status)

      const error = await rejectionOf(Account.connected())

      expect(error).toBeInstanceOf(NoAccountError)
      expect(error.message).not.toContain(EMAIL)
    })
  })

  describe('#loseAccess', () => {
    test('records that the access was lost, when and why', async () => {
      const account = await accountWithStatus('connected')

      expect(await account.loseAccess('another-account', { now: at('2026-12-05T12:00:00.000Z') })).toBe(true)
      expect(await Account.find(account.id)).toMatchObject({
        status: 'accessLost',
        accessLostAt: '2026-12-05T12:00:00.000Z',
        accessLostReason: 'another-account'
      })
    })

    test('writes nothing for a reason outside the allowed ones', async () => {
      const account = await accountWithStatus('connected')

      expect(await account.loseAccess('expired')).toBe(false)
      expect((await Account.find(account.id)).status).toBe('connected')
    })

    test.each(['accessLost', 'disconnected'])('refuses an account that is %s', async status => {
      const account = await accountWithStatus(status)

      const error = await rejectionOf(account.loseAccess('signed-out'))

      expect(error).toBeInstanceOf(AccountStateError)
      expect(error.message).not.toContain(EMAIL)
      expect((await Account.find(account.id)).status).toBe(status)
    })
  })

  describe('#clear', () => {
    test('disconnects an account whose access was lost, keeping when and why', async () => {
      const account = await accountWithStatus('connected')
      await account.loseAccess('signed-out', { now: at('2026-12-05T12:00:00.000Z') })

      expect(await account.clear()).toBe(true)
      expect(await Account.find(account.id)).toMatchObject({
        status: 'disconnected',
        accessLostAt: '2026-12-05T12:00:00.000Z',
        accessLostReason: 'signed-out'
      })
    })

    test.each(['connected', 'disconnected'])('refuses an account that is %s', async status => {
      const account = await accountWithStatus(status)

      const error = await rejectionOf(account.clear())

      expect(error).toBeInstanceOf(AccountStateError)
      expect(error.message).not.toContain(EMAIL)
      expect((await Account.find(account.id)).status).toBe(status)
    })
  })

  describe('#disconnect', () => {
    test('disconnects a connected account and keeps its record', async () => {
      const account = await accountWithStatus('connected')

      expect(await account.disconnect()).toBe(true)
      expect(await Account.find(account.id)).toMatchObject({ status: 'disconnected', email: EMAIL })
    })

    test.each(['accessLost', 'disconnected'])('refuses an account that is %s', async status => {
      const account = await accountWithStatus(status)

      const error = await rejectionOf(account.disconnect())

      expect(error).toBeInstanceOf(AccountStateError)
      expect(error.message).not.toContain(EMAIL)
      expect((await Account.find(account.id)).status).toBe(status)
    })
  })
})
