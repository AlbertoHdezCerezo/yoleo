import { DownloadProgress, STAGES, stateFor } from '../../../../src/app/context/mock/download_progress.js'
import { MockFixtures } from '../../../../src/app/context/mock/mock_fixtures.js'
import { DownloadChanged } from '../../../../src/app/events/downloads/download_changed.js'

const NOW = new Date('2026-12-01T12:00:00.000Z')

// The sample's reading download: fetching, at 40 %.
const reading = () => {
  const { download, attempts } = MockFixtures.sample().downloads[0]
  return { download: download.toObject(), attempt: attempts.at(-1).toObject() }
}

describe('DownloadProgress', () => {
  describe('#script', () => {
    test('a DownloadChanged every everyMs, its download in step with its newest attempt', () => {
      const { steps } = new DownloadProgress({ ...reading(), everyMs: 500, now: () => NOW }).script

      expect(steps.every(step => step.afterMs === 500)).toBe(true)
      expect(steps.every(({ event }) => event instanceof DownloadChanged && event.validate())).toBe(true)
      expect(steps.every(({ event }) => event.download.state === event.attempt.state)).toBe(true)
    })

    test('the attempt goes on from where it is: the stage it is in, then the others, each to 100 %', () => {
      const { steps } = new DownloadProgress({ ...reading(), now: () => NOW }).script
      const open = steps.slice(0, -1).map(({ event }) => event.attempt.steps.at(-1)).map(({ stage, percent }) => `${stage} ${percent}`)

      expect(open).toEqual([
        'fetch 60', 'fetch 80', 'fetch 100',
        'parse 20', 'parse 40', 'parse 60', 'parse 80', 'parse 100',
        'send 20', 'send 40', 'send 60', 'send 80', 'send 100'
      ])
      expect(steps.slice(0, -1).map(({ event }) => event.attempt.state)).toEqual([...Array(8).fill('reading'), ...Array(5).fill('sending')])
    })

    test('ends on the reMarkable, every step closed, finished, with a document', () => {
      const { steps } = new DownloadProgress({ ...reading(), everyMs: 500, now: () => NOW }).script
      const { attempt, download } = steps.at(-1).event

      expect(attempt.state).toBe('onYourRemarkable')
      expect(download.state).toBe('onYourRemarkable')
      expect(attempt.steps.map(({ stage, endedAt }) => [stage, endedAt !== null])).toEqual([['fetch', true], ['parse', true], ['send', true]])
      expect(attempt.finishedAt).toBe(new Date(NOW.getTime() + steps.length * 500).toISOString())
      expect(attempt.documentId).toEqual(expect.any(String))
    })

    test('follows the progress in bytes, from the attempt\'s total', () => {
      const { steps } = new DownloadProgress({ ...reading(), now: () => NOW }).script

      expect(steps[0].event.attempt.progress).toEqual({ done: 2_880_000, total: 4_800_000 })
    })
  })
})

describe('stateFor', () => {
  test('sending in the send stage, reading in the others', () => {
    expect(STAGES.map(stateFor)).toEqual(['reading', 'reading', 'sending'])
  })
})
