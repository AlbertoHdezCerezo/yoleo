import { jest } from '@jest/globals'
import { RecorderCli } from '../../../../tools/recorder/cli/recorder_cli.js'
import { SafeguardError } from '../../../../tools/recorder/safeguards.js'
import { SCENARIOS } from '../../../support/remarkable_cloud/scenarios/index.js'

const SCENARIO_COUNT = SCENARIOS.length

// A stand-in for the RecorderBrowser: signed in or not, recording or failing by scenario.
function aBrowser ({ signedIn = true, failing = [] } = {}) {
  return {
    isSignedIn: jest.fn(async () => signedIn),
    accountFingerprint: jest.fn(async () => 'fingerprint-of-the-signed-in-account'),
    record: jest.fn(async (name) => (failing.includes(name) ? { error: 'SafeguardError: refused' } : { text: `{"scenario":"${name}"}\n` })),
    close: jest.fn(async () => undefined)
  }
}

// A CLI with every dependency stood in for, and what it did.
function aCli ({ browsers = [aBrowser()], fingerprint = 'fingerprint-fixture', replay = jest.fn(() => 0), leaking = [], signInByHand = jest.fn(async () => undefined) } = {}) {
  const launched = []
  const saved = []
  const printed = []
  const cleared = []
  let accountFingerprint = fingerprint
  const cli = new RecorderCli({
    launchBrowser: jest.fn(async (options) => {
      launched.push(options)
      if (launched.length > browsers.length) throw new Error('the browser could not be launched')
      return browsers[launched.length - 1]
    }),
    signInByHand,
    accountFile: { fingerprint: () => accountFingerprint, save: (value) => { accountFingerprint = value } },
    recordingsFolder: {
      clear: () => {
        cleared.push(saved.length)
        return 0
      },
      save: (name) => {
        if (leaking.includes(name)) throw new SafeguardError('leaks')
        saved.push(name)
      }
    },
    replay,
    print: (line) => printed.push(line)
  })
  return { cli, launched, saved, printed, cleared, accountFingerprint: () => accountFingerprint }
}

describe('RecorderCli', () => {
  describe('#run', () => {
    test('records every scenario chosen, writes each, replays them and exits 0', async () => {
      const { cli, saved } = aCli()

      expect(await cli.run(['--only', 'connect,rename'])).toBe(0)
      expect(saved).toEqual(['connect', 'rename'])
    })

    test('without --only, empties the recordings folder before recording every scenario again', async () => {
      const { cli, saved, cleared } = aCli()

      expect(await cli.run([])).toBe(0)
      expect(cleared).toEqual([0])
      expect(saved).toHaveLength(SCENARIO_COUNT)
    })

    test('with --only, keeps the other recordings', async () => {
      const { cli, cleared } = aCli()
      await cli.run(['--only', 'connect'])

      expect(cleared).toEqual([])
    })

    test('keeps the recordings when it cannot record: no sign-in', async () => {
      const { cli, cleared } = aCli({ browsers: [aBrowser({ signedIn: false })] })
      await cli.run(['--non-interactive'])

      expect(cleared).toEqual([])
    })

    test('records with account.local.json\'s fingerprint', async () => {
      const browser = aBrowser()
      const { cli } = aCli({ browsers: [browser] })
      await cli.run(['--only', 'connect'])

      expect(browser.record).toHaveBeenCalledWith('connect', 'fingerprint-fixture')
    })

    test('on the first run, makes the signed-in account the recorded one', async () => {
      const browser = aBrowser()
      const run = aCli({ browsers: [browser], fingerprint: null })
      await run.cli.run(['--only', 'connect'])

      expect(run.accountFingerprint()).toBe('fingerprint-of-the-signed-in-account')
      expect(browser.record).toHaveBeenCalledWith('connect', 'fingerprint-of-the-signed-in-account')
    })

    test('records without a window unless asked, and asks for no sign-in while signed in', async () => {
      const signInByHand = jest.fn(async () => undefined)
      const { cli, launched } = aCli({ signInByHand })
      await cli.run(['--only', 'connect'])

      expect(launched).toEqual([expect.objectContaining({ headed: false })])
      expect(signInByHand).not.toHaveBeenCalled()
    })

    test('when the login is over, has the user sign in in a browser it does not drive, in the same profile, then records', async () => {
      const signedOut = aBrowser({ signedIn: false })
      const signInByHand = jest.fn(async () => undefined)
      const { cli, launched, saved } = aCli({ browsers: [signedOut, aBrowser()], signInByHand })

      expect(await cli.run(['--only', 'connect', '--profile', '/tmp/profile'])).toBe(0)
      expect(signedOut.close).toHaveBeenCalled()
      expect(signInByHand).toHaveBeenCalledWith({ profile: '/tmp/profile' })
      expect(launched.map(({ profile }) => profile)).toEqual(['/tmp/profile', '/tmp/profile'])
      expect(saved).toEqual(['connect'])
    })

    test('records nothing, and exits 2, when still signed out after the sign-in', async () => {
      const stillSignedOut = aBrowser({ signedIn: false })
      const { cli, saved } = aCli({ browsers: [aBrowser({ signedIn: false }), stillSignedOut] })

      expect(await cli.run(['--only', 'connect'])).toBe(2)
      expect(saved).toEqual([])
      expect(stillSignedOut.close).toHaveBeenCalled()
    })

    test('records nothing, and exits 2, when the login cannot be checked', async () => {
      const browser = { ...aBrowser(), isSignedIn: jest.fn(async () => { throw new Error('no answer') }) }
      const { cli, saved } = aCli({ browsers: [browser] })

      expect(await cli.run(['--only', 'connect'])).toBe(2)
      expect(saved).toEqual([])
      expect(browser.close).toHaveBeenCalled()
    })

    test('records nothing, and exits 2, when the browser cannot be launched', async () => {
      const { cli, saved } = aCli({ browsers: [] })

      expect(await cli.run(['--only', 'connect'])).toBe(2)
      expect(saved).toEqual([])
    })

    test('records nothing, and exits 2, when Chrome cannot be opened to sign in', async () => {
      const { cli, saved } = aCli({ browsers: [aBrowser({ signedIn: false })], signInByHand: jest.fn(async () => { throw new Error('no Chrome') }) })

      expect(await cli.run(['--only', 'connect'])).toBe(2)
      expect(saved).toEqual([])
    })

    test('never asks for a sign-in with --non-interactive: exits 2', async () => {
      const signInByHand = jest.fn(async () => undefined)
      const { cli, launched } = aCli({ browsers: [aBrowser({ signedIn: false })], signInByHand })

      expect(await cli.run(['--non-interactive'])).toBe(2)
      expect(signInByHand).not.toHaveBeenCalled()
      expect(launched).toHaveLength(1)
    })

    test('goes on after a scenario that failed, writes nothing for it, and exits 1', async () => {
      const { cli, saved } = aCli({ browsers: [aBrowser({ failing: ['connect'] })] })

      expect(await cli.run(['--only', 'connect,rename'])).toBe(1)
      expect(saved).toEqual(['rename'])
    })

    test('writes nothing for a recording that still leaks, and exits 1', async () => {
      const { cli, saved } = aCli({ leaking: ['connect'] })

      expect(await cli.run(['--only', 'connect'])).toBe(1)
      expect(saved).toEqual([])
    })

    test('exits 1 when the replays fail', async () => {
      const { cli } = aCli({ replay: jest.fn(() => 1) })

      expect(await cli.run(['--only', 'connect'])).toBe(1)
    })

    test('replays nothing when nothing was written', async () => {
      const replay = jest.fn(() => 0)
      const { cli } = aCli({ browsers: [aBrowser({ failing: ['connect'] })], replay })
      await cli.run(['--only', 'connect'])

      expect(replay).not.toHaveBeenCalled()
    })

    test('closes the browser when recording throws', async () => {
      const browser = { ...aBrowser(), accountFingerprint: jest.fn(async () => { throw new Error('the browser closed') }) }
      const { cli } = aCli({ browsers: [browser], fingerprint: null })

      await expect(cli.run(['--only', 'connect'])).rejects.toThrow()
      expect(browser.close).toHaveBeenCalled()
    })

    test('lists the scenarios without opening a browser', async () => {
      const { cli, launched, printed } = aCli()

      expect(await cli.run(['--list'])).toBe(0)
      expect(launched).toEqual([])
      expect(printed).toContain('upload-pdf')
    })

    test.each([['--help', 0], ['--only nope', 2]])('opens no browser for %s, and exits %i', async (args, code) => {
      const { cli, launched } = aCli()

      expect(await cli.run(args.split(' '))).toBe(code)
      expect(launched).toEqual([])
    })
  })
})
