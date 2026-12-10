import { ParseStage } from '../../../../src/app/downloads/stages/parse_stage.js'
import { DocFile, EmptyFile, EpubFile, HtmlFile, MobiFile, PdfFile, PngFile, UnknownFile } from '../../../../src/lib/files/index.js'
import { aFileOf } from '../../../support/files.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { Pipeline, StageFailure } from '../../../../src/lib/pipeline/index.js'
import { HeldFile, TransferError } from '../../../../src/lib/transfer/index.js'
import { savedAttempt, useVault } from '../../../support/models/attempts.js'
import { FakeTransferHost } from '../../../support/transfer/fake_transfer_host.js'
import { Attempt } from '../../../../src/app/models/attempt.js'

const PDF = aFileOf(PdfFile)
const EPUB = aFileOf(EpubFile)

const file = new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' })
const context = { attemptId: null }

// The attempt the job runs, saved afresh for each test: the stage records on it.
beforeEach(async () => {
  await useVault()
  context.attemptId = (await savedAttempt()).id
})

// Runs a ParseStage on the job `job-1`'s file, which the host parses as `parsed`.
function runStage ({ parsed = PDF, transfers = new FakeTransferHost({ parsed }), acceptedFormats = null, type = file.type } = {}) {
  const stage = new ParseStage({ transfers })
  const input = { ...context, file: new HeldFile({ jobId: 'job-1', size: 16, type }), acceptedFormats }
  return stage.run(input, { jobId: 'job-1', onProgress: () => {}, signal: new AbortController().signal, resuming: false })
}

// What the stage fails with for a file the host parses as `parsed`.
async function failureFor (parsed, options = {}) {
  const failure = await runStage({ parsed, ...options }).catch((thrown) => thrown)
  expect(failure).toBeInstanceOf(StageFailure)
  return failure
}

describe('ParseStage', () => {
  describe('.definition', () => {
    const { definition } = ParseStage

    test('is named parse, with no label: the UI keeps the fetch\'s', () => {
      expect(definition.name).toBe('parse')
      expect(definition.label).toBeNull()
    })

    test.each([
      ['NOT_A_DOCUMENT', true],
      ['UNSUPPORTED_FORMAT', false],
      ['FORMAT_NOT_ACCEPTED', true]
    ])('fails for %s, retryable: %s, not transient', (reason, retryable) => {
      expect(definition.retryable(reason)).toBe(retryable)
      expect(definition.transient(reason)).toBe(false)
    })
  })

  describe('.using', () => {
    const run = (Stage) => new Pipeline({ stages: [Stage], wait: async () => {} })
      .run({ id: 'job-1', input: { ...context, file, acceptedFormats: null } }, { logger: new Logger({ store: new MemoryLogStore() }), onChange: () => {} })

    test('builds a stage class the pipeline runs, parsing through the given host', async () => {
      const transfers = new FakeTransferHost({ parsed: EPUB })

      const outcome = await run(ParseStage.using({ transfers }))

      expect(outcome.status).toBe('succeeded')
      expect(outcome.output.format).toBe('epub')
      expect(transfers.parses).toEqual(['job-1'])
    })

    test('leaves an error that is not one of the stage\'s reasons to the pipeline, which fails the job as INTERNAL', async () => {
      const transfers = new FakeTransferHost({ parseError: new TransferError('job job-1 holds no file') })

      const outcome = await run(ParseStage.using({ transfers }))

      expect(outcome.failure).toMatchObject({ stage: 'parse', reason: 'INTERNAL', retryable: false })
    })
  })

  describe('#run', () => {
    test('has the host parse the job\'s file', async () => {
      const transfers = new FakeTransferHost()

      await runStage({ transfers })

      expect(transfers.parses).toEqual(['job-1'])
    })

    test("records the document's format and size on the attempt", async () => {
      await runStage({ parsed: EPUB })

      expect(await Attempt.find(context.attemptId)).toMatchObject({ format: 'epub', sizeBytes: 16 })
    })

    test('records nothing on the attempt when the file cannot be sent', async () => {
      await failureFor(aFileOf(PngFile))

      expect(await Attempt.find(context.attemptId)).toMatchObject({ format: null, sizeBytes: null })
    })

    test.each([
      ['a PDF', PDF, 'pdf'],
      ['an EPUB', EPUB, 'epub']
    ])('resolves with the format of %s when the configuration accepts every format', async (_, parsed, format) => {
      await expect(runStage({ parsed, acceptedFormats: null })).resolves.toEqual({ format })
    })

    test('resolves with the format when the configuration accepts it', async () => {
      await expect(runStage({ parsed: EPUB, acceptedFormats: ['pdf', 'epub'] })).resolves.toEqual({ format: 'epub' })
    })

    test('tells the format from the bytes, whatever type the site claimed', async () => {
      await expect(runStage({ parsed: PDF, type: 'text/html' })).resolves.toEqual({ format: 'pdf' })
    })

    describe('when the file cannot be sent', () => {
      test.each([
        ['NOT_A_DOCUMENT', 'a web page', aFileOf(HtmlFile), 'text/html', null],
        ['NOT_A_DOCUMENT', 'an empty file', aFileOf(EmptyFile), 'application/pdf', null],
        ['UNSUPPORTED_FORMAT', 'an old Word document', aFileOf(DocFile), 'application/msword', null],
        ['UNSUPPORTED_FORMAT', 'an image', aFileOf(PngFile), 'image/png', null],
        ['UNSUPPORTED_FORMAT', 'a file of no known format', aFileOf(UnknownFile), '', null],
        ['FORMAT_NOT_ACCEPTED', 'an EPUB the configuration does not accept', EPUB, 'application/epub+zip', ['pdf']],
        ['FORMAT_NOT_ACCEPTED', 'a PDF the configuration does not accept', PDF, 'application/pdf', ['epub']]
      ])('fails for %s on %s, with the format and the site\'s type', async (reason, _, parsed, type, acceptedFormats) => {
        const failure = await failureFor(parsed, { type, acceptedFormats })

        expect(failure).toMatchObject({
          stage: 'parse',
          reason,
          retryable: ParseStage.definition.retryable(reason),
          transient: false,
          details: { format: parsed.format, type }
        })
      })

      test('fails for NOT_A_DOCUMENT on a web page even when the configuration accepts only PDF', async () => {
        const failure = await failureFor(aFileOf(HtmlFile), { acceptedFormats: ['pdf'] })

        expect(failure).toMatchObject({ reason: 'NOT_A_DOCUMENT' })
      })

      test('fails for UNSUPPORTED_FORMAT on a format the reMarkable cannot open, whatever the configuration accepts', async () => {
        const failure = await failureFor(aFileOf(MobiFile), { acceptedFormats: ['pdf'] })

        expect(failure).toMatchObject({ reason: 'UNSUPPORTED_FORMAT' })
      })

      test('rethrows any other error unchanged', async () => {
        const error = new TransferError('job job-1 holds no file')

        await expect(runStage({ transfers: new FakeTransferHost({ parseError: error }) })).rejects.toBe(error)
      })
    })
  })
})
