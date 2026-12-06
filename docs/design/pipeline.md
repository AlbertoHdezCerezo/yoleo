# The pipeline engine

`src/lib/pipeline/` runs a job through a list of stages, one after the other. Each stage is a class that declares its name, its visible label and the reasons it can fail for; the engine gives the job one status at a time, reports every change, logs it, and ends the job as succeeded or failed with a reason. It knows nothing about downloads, nor about other jobs: the download stages are written on top of it, and the [background worker](workers.md) decides which jobs run and how many at once.

It is built in-house, not with XState, to keep dependencies few ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine", "More answers", "Level 4 · pipeline decisions"). It covers [UC8](../requirements/use-cases.md#uc8), [DA-2](../requirements/functional-requirements.md#da-2) (every step recorded), [SH-1](../requirements/functional-requirements.md#sh-1) and [SH-2](../requirements/functional-requirements.md#sh-2) (every failure has a reason and says whether a retry may help). Ticket: [#123](https://github.com/AlbertoHdezCerezo/yoleo/issues/123).

```
src/lib/pipeline/
  index.js          re-exports Pipeline, BaseStage and the errors
  pipeline.js       Pipeline: the list of stages, its statuses, run(job, …)
  base_stage.js     BaseStage: failure(reason, details), run
  mixins/stage_definition_dsl.js
                    StageDefinitionDsl: the declarations (named, label, fails), which BaseStage extends itself with
  definition.js     StageDefinition: the declared name, label and failure reasons, copied for subclasses
  errors.js         PipelineError, StageFailure
  status_change.js  StatusChange: what onChange receives
  job_progress.js   JobProgress: what onProgress receives
  job_failure.js    JobFailure: why a job failed
  outcome.js        Outcome: how a job ended
```

What the engine hands back (a status change, progress, a failure, the outcome) is always an instance of one of these small classes, never an ad-hoc object. Each is plain data, frozen once created, so the caller can store it as is.

## Declaring a stage

A stage is a class extending `BaseStage`, with its own `StageDefinition`, declared in its `static {}` block like components:

```js
class CheckStage extends BaseStage {
  static {
    this.named('check')
    this.label('Checking the document')
    this.fails('UNSUPPORTED_FORMAT', { retryable: false })
    this.fails('TOO_LARGE', { retryable: true })
  }

  async run ({ bytes, sizeLimit }, { onProgress }) {
    if (bytes.size > sizeLimit) throw this.failure('TOO_LARGE', { size: bytes.size, limit: sizeLimit })
    return { format: 'pdf' }               // merged into what the next stage receives
  }
}
```

| Declaration | What it does |
|---|---|
| `this.named(name)` | Its name, used in statuses and logs (`'fetch'`). Required, and unique within a pipeline. |
| `this.label(text)` | Optional. What the UI shows while the job is in this stage. A stage without a label is hidden: the UI keeps showing the last visible label. Plain, non-technical words; never "upload". |
| `this.fails(reason, { retryable })` | A reason this stage can fail for, in capitals (`'SITE_UNREACHABLE'`), and whether a retry may help. Try again is only offered for retryable reasons. `INTERNAL` is reserved (see Failures). |

A subclass starts from a copy of its parent's definition and adds to it without changing the parent; declaring a reason again replaces it.

The definition is validated once, the first time a pipeline is built with the stage: a stage without a name, a reason not in capitals or the reserved `INTERNAL` raise a `DeclarationError`. Every new pipeline also checks that no two of its stages share a name. The DSL, the definition's base class and `DeclarationError` (whose `owner` names the stage class) come from the declarations library (`docs/design/declarations.md`).

The labels are plain English for now; they become translation keys when the internationalisation library arrives. The UI only ever shows them, never the reason codes.

### `run(context, { onProgress })`

Does the work. Every stage implements it.

- `context` is the job's input merged with what the earlier stages returned.
- It returns an object that is merged into the context for the next stage, or nothing.
- `onProgress({ fraction, done, total })` reports progress within the stage: `fraction` from 0 to 1; `done` and `total` when the stage counts something (bytes, pages).
- To fail, it throws `this.failure(reason, details)`: a `StageFailure` carrying a declared reason and technical details for the log (codes, sizes, never a token, a link or a name, SE-5). A reason the stage did not declare raises a `DeclarationError`.

## Statuses

A job has one status at a time, a string that holds both where it is and how it ended (the design's "single enum"):

```
running:fetch → running:check → running:send → succeeded
                                             ↘ failed
```

`pipeline.statuses` lists them in order (the running statuses in stage order, then `succeeded` and `failed`), so a model can declare its status attribute with `in: pipeline.statuses`.

## Running a job

```js
const pipeline = new Pipeline({ stages: [FetchStage, CheckStage, SendStage] })
const outcome = await pipeline.run(
  { id: 'attempt-1', input: { link: 'https://example.com/a.pdf' } },
  { logger, onChange: async (change) => save(change), onProgress: (progress) => publish(progress) }
)
outcome          // an Outcome
outcome.status   // 'succeeded' | 'failed'
outcome.failure  // JobFailure { stage: 'check', reason: 'TOO_LARGE', retryable: true, details: { size, limit } }, or null
outcome.output   // the final context when succeeded, or null
```

1. For each stage in order, the status becomes `running:<stage>`. `onChange` is called and **awaited** before the stage runs, so the caller has stored the new status first: the background may stop at any moment.
2. The stage runs. Its progress goes to `onProgress`, as a `JobProgress` `{ jobId, stage, fraction, done, total }`, which is not awaited and not stored on every call: the caller decides how often to store it. An `onProgress` that throws or rejects is logged as a warning and does not fail the job.
3. When every stage has returned, the status becomes `succeeded`, with the final context as the outcome's `output`.
4. When a stage fails, the status becomes `failed` and no later stage runs (see Failures).
5. `run` resolves with an `Outcome` `{ status, failure, output }`. It never rejects for a stage's failure. It only rejects when `onChange` itself fails, with `onChange`'s error, because then the stored state can't be trusted.

Each change passed to `onChange` is a `StatusChange` `{ jobId, status, label, at, failure }`: `label` is the last visible label (null until a stage with a label runs), `at` an ISO time from the pipeline's clock (`new Pipeline({ stages, now })`, the system clock by default), and `failure` null until the job fails.

Every run builds new instances of the stages, so a stage may keep state for the run it is in.

## Failures

A failed job's `failure` is a `JobFailure` `{ stage, reason, retryable, details }`, built by `JobFailure.fromError(stage, error)` from what the stage threw:

- A stage that throws `this.failure(reason, details)` fails with that reason, whether a retry may help as it declared, and the details.
- Anything else a stage throws (a bug, an unexpected exception) fails with the reason `'INTERNAL'`, not retryable, and `details: { error: <the error's name> }` (null when what was thrown is not an `Error`). It is YoLeo's own error, so the UI will offer support (SH-3). Only the error's name is kept: its message may hold a link or a name (SE-5).

## Logging

`run` takes a `Logger` from the [logging library](../../src/lib/logging/), which the caller gives each job (the download keeps one per attempt). Logs are raw text, as verbose as possible to start with, each with its level and the stage in its context (`{ stage }`, plus `{ reason }` on a failure):

```
info   fetch: started
debug  fetch: progress 0.5 (5242880 of 10485760)
info   fetch: done in 2.4 s
info   check: started
error  check: failed, TOO_LARGE (retryable) {"size":12582912,"limit":10485760}
```

A success ends with `info succeeded in <seconds> s`. Progress is logged at debug level at most every 10% of a stage, not on every call. An `onChange` that fails is logged at error level, with the error's name, before `run` rejects; an `onProgress` that fails, at warning level. No line carries the job's input or context values, nor an unexpected error's message.

## Later

Each later ticket replaces its line with its own section.

- **Memory budget:** a job waits while the files in memory would go over the budget ([PE-11](../requirements/non-functional-requirements.md#pe-11)); parked, see [workers.md](workers.md#later).
- **Retries:** automatic retries of retryable failures.
- **Pause, resume and cancel:** the `paused` and `cancelled` statuses, and stages that can be paused or cancelled.
- **Recovery:** restoring a job after the background stopped.
