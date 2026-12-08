import { ParseStage } from '../../../../src/app/downloads/stages/parse_stage.js'
import { ParsedFile } from '../../../../src/lib/files/index.js'
import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { Pipeline, StageFailure } from '../../../../src/lib/pipeline/index.js'
import { HeldFile, TransferError } from '../../../../src/lib/transfer/index.js'
import { FakeTransferHost } from '../../../support/transfer/fake_transfer_host.js'

const PDF = new ParsedFile({ format: 'pdf', supported: true })
const EPUB = new ParsedFile({ format: 'epub', supported: true })
const COPY_PROTECTED_EPUB = new ParsedFile({ format: 'epub', supported: true, copyProtected: true })
const unsupported = (format) => new ParsedFile({ format, supported: false })

const file = new HeldFile({ jobId: 'job-1', size: 16, type: 'application/pdf' })

// Runs a ParseStage on the job `job-1`'s file, which the host parses as `parsed`.
function runStage ({ parsed = PDF, transfers = new FakeTransferHost({ parsed }), acceptedFormats = null, type = file.type } = {}) {
  const stage = new ParseStage({ transfers })
  const input = { file: new HeldFile({ jobId: 'job-1', size: 16, type }), acceptedFormats }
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
      ['COPY_PROTECTED', false],
      ['FORMAT_NOT_ACCEPTED', true]
    ])('fails for %s, retryable: %s, not transient', (reason, retryable) => {
      expect(definition.retryable(reason)).toBe(retryable)
      expect(definition.transient(reason)).toBe(false)
    })
  })

  describe('.using', () => {
    const job = { id: 'job-1', input: { file, acceptedFormats: null } }
    const run = (Stage) => new Pipeline({ stages: [Stage], wait: async () => {} })
      .run(job, { logger: new Logger({ store: new MemoryLogStore() }), onChange: () => {} })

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
        ['NOT_A_DOCUMENT', 'a web page', unsupported('html'), 'text/html', null],
        ['NOT_A_DOCUMENT', 'an empty file', unsupported('empty'), 'application/pdf', null],
        ['UNSUPPORTED_FORMAT', 'a ZIP archive', unsupported('zip'), 'application/zip', null],
        ['UNSUPPORTED_FORMAT', 'an image', unsupported('png'), 'image/png', null],
        ['UNSUPPORTED_FORMAT', 'a file of no known format', unsupported('unknown'), '', null],
        ['COPY_PROTECTED', 'a copy-protected EPUB', COPY_PROTECTED_EPUB, 'application/epub+zip', null],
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
        const failure = await failureFor(unsupported('html'), { acceptedFormats: ['pdf'] })

        expect(failure).toMatchObject({ reason: 'NOT_A_DOCUMENT' })
      })

      test('fails for UNSUPPORTED_FORMAT on a format the reMarkable cannot open, whatever the configuration accepts', async () => {
        const failure = await failureFor(unsupported('mobi'), { acceptedFormats: ['pdf'] })

        expect(failure).toMatchObject({ reason: 'UNSUPPORTED_FORMAT' })
      })

      test('fails for COPY_PROTECTED on a copy-protected EPUB even when the configuration does not accept EPUB', async () => {
        const failure = await failureFor(COPY_PROTECTED_EPUB, { acceptedFormats: ['pdf'] })

        expect(failure).toMatchObject({ reason: 'COPY_PROTECTED' })
      })

      test('rethrows any other error unchanged', async () => {
        const error = new TransferError('job job-1 holds no file')

        await expect(runStage({ transfers: new FakeTransferHost({ parseError: error }) })).rejects.toBe(error)
      })
    })
  })
})
