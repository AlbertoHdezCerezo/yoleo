import { RecorderOptions, RecorderOptionsError } from '../../../../tools/recorder/cli/recorder_options.js'
import { SCENARIOS } from '../../../support/remarkable_cloud/scenarios/index.js'

const ALL = SCENARIOS.map(({ name }) => name)

describe('RecorderOptions', () => {
  describe('.fromArgs', () => {
    test('records every scenario, without a window, asking for a sign-in when needed, by default', () => {
      const options = RecorderOptions.fromArgs([])

      expect(options.scenarioNames).toEqual(ALL)
      expect(options.headed).toBe(false)
      expect(options.interactive).toBe(true)
      expect(options.listing).toBe(false)
      expect(options.helping).toBe(false)
    })

    test('keeps the browser profile outside the repository by default', () => {
      expect(RecorderOptions.fromArgs([]).profile).not.toContain(process.cwd())
    })

    test('records only the scenarios given, in the order SCENARIOS lists them', () => {
      expect(RecorderOptions.fromArgs(['--only', 'move, rename']).scenarioNames).toEqual(['rename', 'move'])
    })

    test('refreshes every recording without --only, and only the ones given with it', () => {
      expect(RecorderOptions.fromArgs([]).refreshingAll).toBe(true)
      expect(RecorderOptions.fromArgs(['--only', 'rename']).refreshingAll).toBe(false)
    })

    test('reads every option', () => {
      const options = RecorderOptions.fromArgs(['--headed', '--non-interactive', '--profile', '/tmp/profile', '--list', '--help'])

      expect(options).toMatchObject({ headed: true, interactive: false, profile: '/tmp/profile', listing: true, helping: true })
    })

    test.each([
      ['a scenario that does not exist', ['--only', 'rename,nope']],
      ['an unknown option', ['--everything']]
    ])('refuses %s', (_, args) => {
      expect(() => RecorderOptions.fromArgs(args)).toThrow(RecorderOptionsError)
    })
  })
})
