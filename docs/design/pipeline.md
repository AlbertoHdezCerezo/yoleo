# The pipeline engine

`src/lib/pipeline/` runs a job through a list of stages, one after the other. Each stage is a class that declares its name, its visible label and the reasons it can fail for; the engine gives the job one status at a time, reports every change, logs it, and ends the job as succeeded or failed with a reason. It knows nothing about downloads, nor about other jobs: the download stages are written on top of it, and the [background worker](workers.md) decides which jobs run and how many at once.

It is built in-house, not with XState, to keep dependencies few ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine", "More answers", "Level 4 · pipeline decisions"). It covers [UC8](../requirements/use-cases.md#uc8), [DA-2](../requirements/functional-requirements.md#da-2) (every step recorded), [SH-1](../requirements/functional-requirements.md#sh-1) and [SH-2](../requirements/functional-requirements.md#sh-2) (every failure has a reason and says whether a retry may help), and [PE-6](../requirements/non-functional-requirements.md#pe-6) (transient failures retried on their own). Tickets: [#123](https://github.com/AlbertoHdezCerezo/yoleo/issues/123), [#147](https://github.com/AlbertoHdezCerezo/yoleo/issues/147) (retries).

```
src/lib/pipeline/
  index.js          re-exports Pipeline, BaseStage and the errors
  pipeline.js       Pipeline: the list of stages, its statuses, run(job, …)
  base_stage.js     BaseStage: failure(reason, details), run
  mixins/stage_definition_dsl.js
                    StageDefinitionDsl: the declarations (named, label, fails, pausable, cancellable), which BaseStage extends itself with
  definition.js     StageDefinition: the declared name, label, failure reasons and interruptions, copied for subclasses
  retries.js        RETRY_DELAYS_MS, the delays before each automatic retry, and the default wait
  errors.js         PipelineError, StageFailure, InterruptionRefusedError
  interruption.js   Pause and Cancel: what a run's signal aborts with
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
    this.fails('STORAGE_BUSY', { retryable: true, transient: true })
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
| `this.fails(reason, { retryable, transient })` | A reason this stage can fail for, in capitals (`'SITE_UNREACHABLE'`), and whether a retry may help. Try again is only offered for retryable reasons. `transient: true` (false by default) says the failure may pass within seconds, so the pipeline retries the stage on its own first (see Retries). `INTERNAL` is reserved (see Failures). |
| `this.pausable()` | A job may be paused while this stage runs (see Pause, resume and cancel). |
| `this.cancellable()` | A job may be cancelled while this stage runs. |

A subclass starts from a copy of its parent's definition and adds to it without changing the parent; declaring a reason again replaces it.

The definition is validated once, the first time a pipeline is built with the stage: a stage without a name, a reason not in capitals, the reserved `INTERNAL` or a transient reason that is not retryable raise a `DeclarationError`. Every new pipeline also checks that no two of its stages share a name. The DSL, the definition's base class and `DeclarationError` (whose `owner` names the stage class) come from the declarations library (`docs/design/declarations.md`).

The labels are plain English for now; they become translation keys when the internationalisation library arrives. The UI only ever shows them, never the reason codes.

### `run(context, { jobId, onProgress, signal, resuming })`

Does the work. Every stage implements it.

- `context` is the job's input merged with what the earlier stages returned.
- `jobId` is the id of the job it runs for, the same in every stage and every run of the job: what the transfer host keeps a job's file under ([transfer.md](transfer.md#the-transfer-host)).
- It returns an object that is merged into the context for the next stage, or nothing.
- `onProgress({ fraction, done, total })` reports progress within the stage: `fraction` from 0 to 1; `done` and `total` when the stage counts something (bytes, pages).
- To fail, it throws `this.failure(reason, details)`: a `StageFailure` carrying a declared reason and technical details for the log (codes, sizes, never a token, a link or a name, SE-5). A reason the stage did not declare raises a `DeclarationError`.
- `signal` aborts with a `Pause` or a `Cancel`. A stage that declared it allows one stops promptly and rejects with `signal.reason`; any other can ignore it.
- `resuming` is true when the stage was paused in the middle and runs again to continue.

## Statuses

A job has one status at a time, a string that holds both where it is and how it ended (the design's "single enum"):

```
running:fetch → running:check → running:send → succeeded
      ↘ paused, cancelled          ⇅          ↘ failed
                             retrying:send
```

`pipeline.statuses` lists them in order (`running:<stage>` and `retrying:<stage>` for each stage in order, then `succeeded`, `failed`, `paused` and `cancelled`), so a model can declare its status attribute with `in: pipeline.statuses`.

## Running a job

```js
const pipeline = new Pipeline({ stages: [FetchStage, CheckStage, SendStage] })
const outcome = await pipeline.run(
  { id: 'attempt-1', input: { link: 'https://example.com/a.pdf' } },
  { logger, onChange: async (change) => save(change), onProgress: (progress) => publish(progress) }
)
outcome          // an Outcome
outcome.status   // 'succeeded' | 'failed' | 'paused' | 'cancelled'
outcome.failure  // JobFailure { stage: 'check', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: { size, limit } }, or null
outcome.output   // the final context when succeeded, or null
```

1. For each stage in order, the status becomes `running:<stage>`. `onChange` is called and **awaited** before the stage runs, so the caller has stored the new status first: the background may stop at any moment.
2. The stage runs. Its progress goes to `onProgress`, as a `JobProgress` `{ jobId, stage, fraction, done, total }`, which is not awaited and not stored on every call: the caller decides how often to store it. An `onProgress` that throws or rejects is logged as a warning and does not fail the job.
3. When every stage has returned, the status becomes `succeeded`, with the final context as the outcome's `output`.
4. When a stage fails for a transient reason, it is retried on its own (see Retries). When it fails otherwise, or has no retry left, the status becomes `failed` and no later stage runs (see Failures).
5. `run` resolves with an `Outcome` `{ status, failure, output, resumeFrom, resumeMidStage }`. It never rejects for a stage's failure. It only rejects when `onChange` itself fails, with `onChange`'s error, because then the stored state can't be trusted.

Each change passed to `onChange` is a `StatusChange` `{ jobId, status, label, at, retry, failure }`: `label` is the last visible label (null until a stage with a label runs), `at` an ISO time from the pipeline's clock (`new Pipeline({ stages, now })`, the system clock by default), `retry` which automatic retry of the stage the job waits for or runs (from 1; 0 otherwise), and `failure` null until the job fails.

Every run builds new instances of the stages, so a stage may keep state for the run it is in.

## Failures

A failed job's `failure` is a `JobFailure` `{ stage, reason, retryable, transient, retries, details }`, built by `JobFailure.fromError(stage, error, retries)` from what the stage threw and how many times the pipeline had retried it:

- A stage that throws `this.failure(reason, details)` fails with that reason, whether a retry may help and whether it is transient as it declared, and the details.
- Anything else a stage throws (a bug, an unexpected exception) fails with the reason `'INTERNAL'`, neither retryable nor transient, and `details: { error: <the error's name> }` (null when what was thrown is not an `Error`). It is YoLeo's own error, so the UI will offer support (SH-3). Only the error's name is kept: its message may hold a link or a name (SE-5).

## Retries

[PE-6](../requirements/non-functional-requirements.md#pe-6) and [SH-1](../requirements/functional-requirements.md#sh-1); ticket [#147](https://github.com/AlbertoHdezCerezo/yoleo/issues/147). A connection that drops for a few seconds should cost the user nothing, so a stage that fails for a **transient** reason is retried on its own before the job fails.

- **Transient vs retryable.** `retryable` says whether trying again may help, so the UI offers Try again ([SH-2](../requirements/functional-requirements.md#sh-2)). `transient` says the failure may pass within seconds (the connection dropped, the site or the cloud did not answer), so the pipeline retries it without asking. A transient reason is always retryable; `transient` without `retryable: true` is a `DeclarationError`. Others, such as access lost or a file too large, need the user. `INTERNAL` is never transient.
- **The delays.** 2 s, then 5 s, then 10 s: `RETRY_DELAYS_MS` in `retries.js`, one delay per retry, so a stage is retried three times. The longest stays well under the 30 s after which Chrome may stop an idle background. The pipeline waits with `new Pipeline({ stages, wait })`: `wait(ms, signal)`, a `setTimeout` promise by default that ends at once, rejected with `signal.reason`, when the signal aborts. Tests replace it so they do not wait for real.
- **What happens.** After a transient failure the status becomes `retrying:<stage>`, with the retry's number in the change's `retry` (`onChange` is awaited, as every change; the [background worker](workers.md) saves it as the job's `step`, and the UI can say "Trying again in a moment"). The job keeps its lane's slot while it waits. After the delay, the status is `running:<stage>` again, with the same `retry`, and the stage runs again from its start (`resuming: false`) with the same context: the job keeps what earlier stages returned, so a send that failed does not fetch the file again.
- **How it ends.** A stage that returns goes on as usual. A failure that is not transient ends the job at once, as before. When the third retry fails too, the job fails with that last failure, its `retries` saying how many retries were made (3).
- **Per stage, within an attempt.** Each stage gets its own three retries: a fetch that needed two does not use up the send's. Retries happen inside one run of the pipeline; Try again is a new attempt, outside this library.
- **Pause and cancel.** A job waiting to retry a stage is treated as running it: `validateInterruption` accepts a pause or a cancel only when the stage allows it, so a send that started still finishes, retries included ([DL-16](../requirements/functional-requirements.md#dl-16), [DL-17](../requirements/functional-requirements.md#dl-17)). The wait gets a signal that aborts only with an interruption the stage allows, so that one ends the wait at once ([#247](https://github.com/AlbertoHdezCerezo/yoleo/issues/247)): the job is `paused`, to resume at the start of the stage (`resumeMidStage: false`), or `cancelled`, with no further retry. A resumed stage starts with three fresh retries, whether it was paused while waiting to retry or while running: a pause can last hours, and the retries are for failures that pass within seconds. An interruption the stage does not allow lets the wait run to its end; the stage runs again, and the job stops before the next one.

```
warn   send: failed, NO_CONNECTION (transient); retry 1 of 3 in 2 s {"status":503}
info   send: started (retry 1 of 3)
info   send: done in 3.1 s
```

## Pause, resume and cancel

[DL-16](../requirements/functional-requirements.md#dl-16) and [DL-17](../requirements/functional-requirements.md#dl-17); ticket [#159](https://github.com/AlbertoHdezCerezo/yoleo/issues/159). Whoever runs the job stops it through an `AbortController`, aborting with a `Pause` or a `Cancel` (both `Interruption`s, in `interruption.js`):

```js
const controller = new AbortController()
const running = pipeline.run(job, { logger, onChange, signal: controller.signal })
controller.abort(new Pause())
const outcome = await running
outcome.status          // 'paused'
outcome.resumeFrom      // 'fetch': the stage to resume in
outcome.resumeMidStage  // true: it stopped in the middle of it
outcome.output          // the context from the stages before it

await pipeline.run({ id, input: outcome.output }, { logger, onChange, from: outcome.resumeFrom, resuming: outcome.resumeMidStage })
```

- A stage that declared it allows the interruption stops, and rejects with `signal.reason`. The run ends `paused`, to resume in that stage, in the middle of it; or `cancelled`, with no output.
- A stage that does not allow it finishes. The pipeline looks at the signal before every stage, so the job stops before the next one, to resume at its start. After the last stage, the job has already succeeded.
- `from` starts the run at that stage; `resuming` tells it that it had started, so it continues (`resuming: true`). A job paused again before that stage starts keeps `resumeMidStage: true`.
- `pipeline.validateInterruption(interruption, status)` throws `InterruptionRefusedError`, naming the stage, when the status is running, or waiting to retry, a stage that does not allow the interruption; any other status is accepted. The [background worker](workers.md#pausing-resuming-and-cancelling) asks it before it aborts, so the user is told straight away that sending cannot be stopped.
- Each interruption logs at info level: `fetch: paused`, or `check: paused before it started`.

A pause or a cancel while the job waits to retry a stage that allows it ends the wait at once (see Retries).

## Logging

`run` takes a `Logger` from the [logging library](../../src/lib/logging/), which the caller gives each job (the download keeps one per attempt). Logs are raw text, as verbose as possible to start with, each with its level and the stage in its context (`{ stage }`; plus `{ retry }` on a retry's run; `{ reason, retry }` on a retried failure; `{ reason, retries }` on the final failure):

```
info   fetch: started
debug  fetch: progress 0.5 (5242880 of 10485760)
info   fetch: done in 2.4 s
info   check: started
error  check: failed, TOO_LARGE (retryable) after 0 retries {"size":12582912,"limit":10485760}
```

Every failure that is retried is a warning naming the reason, the retry and its delay; each run of a retry says which one it is (see Retries).

A success ends with `info succeeded in <seconds> s`. Progress is logged at debug level at most every 10% of a stage, not on every call. An `onChange` that fails is logged at error level, with the error's name, before `run` rejects; an `onProgress` that fails, at warning level. No line carries the job's input or context values, nor an unexpected error's message.

**Where logs are kept.** Each log is a `Log`, a model of the logging library ([models.md › Loggable](models.md#loggable)), and the logger's store decides where it goes:

- a `MemoryLogStore` keeps them in memory, up to its limit, until the context that holds them stops; pages and specs log there, with no database;
- a `DatabaseStore` saves each one in the vault, for the model it belongs to (`new DatabaseStore({ loggable: attempt })`, or none). It does not wait for the save, so a logger never waits nor fails its caller: a save that fails is reported with `console.error`, by the error's name only. It keeps every log, as the history has no limit ([HI-1](../requirements/functional-requirements.md#hi-1)). `list()` reads the vault, so it returns a promise. A model that holds logs gets a logger on one from `logger()`.

Which store a job logs to is the worker's choice: today each job's logger keeps them in memory; a download job logging to its attempt is the follow-up that wires the pipeline to `attempt.logger()`.

## Later

Each later ticket replaces its line with its own section.

- **Memory budget:** a job waits while the files in memory would go over the budget ([PE-11](../requirements/non-functional-requirements.md#pe-11)); parked, see [workers.md](workers.md#later).
- **Recovery:** restoring a job after the background stopped.
