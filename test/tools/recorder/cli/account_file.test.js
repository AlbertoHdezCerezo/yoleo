import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { AccountFile } from '../../../../tools/recorder/cli/account_file.js'

describe('AccountFile', () => {
  let folder
  beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'account-file-')) })
  afterEach(() => rmSync(folder, { recursive: true }))

  const anAccountFile = () => new AccountFile(pathToFileURL(join(folder, 'account.local.json')))

  describe('#fingerprint', () => {
    test('is undefined before the first run', () => {
      expect(anAccountFile().fingerprint()).toBeUndefined()
    })
  })

  describe('#save', () => {
    test('keeps the fingerprint for the next runs', () => {
      anAccountFile().save('fingerprint-fixture')

      expect(anAccountFile().fingerprint()).toBe('fingerprint-fixture')
    })
  })
})
