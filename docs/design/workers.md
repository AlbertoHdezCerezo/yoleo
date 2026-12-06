# The background worker

`src/app/workers/` runs the jobs YoLeo keeps in the vault through their lanes, a few at a time. The [pipeline](pipeline.md) runs one job through a list of stages and knows nothing about the others; the worker decides which jobs run, how many at once, and where each one goes next. It covers [UC8](../requirements/use-cases.md#uc8), [PE-4](../requirements/non-functional-requirements.md#pe-4) (several files fetched at once, sent one at a time), [PE-5](../requirements/non-functional-requirements.md#pe-5) (any number of downloads, queued until their turn) and [DL-11](../requirements/functional-requirements.md#dl-11) (downloads go on while the user does other things). Ticket: [#146](https://github.com/AlbertoHdezCerezo/yoleo/issues/146).

```
src/app/workers/
  wait_queue.js         WaitQueue: the pending jobs of one lane, and which goes next
  lane.js               Lane: a pipeline, how many jobs it runs at once, the lane after it
  background_worker.js  BackgroundWorker: pulls pending jobs into free slots and runs them
src/app/models/job.js   Job: one piece of background work, kept in the vault (see models.md)
```

## A job's life

A job records the lane it is in (`lane`) and how it is doing there (`status`):

```
              ┌─────── lane: fetch (3 at once) ───────┐     ┌──── lane: send (1 at once) ────┐
new Job(…) → pending → running ───────────────────────→ pending → running ──────────────→ succeeded
                          ↘ failed                                    ↘ failed
```

1. Whoever starts the work saves a `Job` pending in its first lane, then calls `worker.pull()`.
2. When the lane has a free slot and it is the job's turn, the worker saves it as `running` and runs it through the lane's pipeline. Each status the pipeline reports (`running:fetch`, then `succeeded` or `failed`) is saved as the job's `step`, before the stage runs.
3. When the lane's pipeline succeeds, the job goes on to the next lane, `pending`, with the pipeline's output as its new `input`; after the last lane it is `succeeded`. When it fails, it is `failed`, with the `JobFailure` as its `failure`.
4. The job's slot frees, and the worker pulls again.

Because every move is saved, what waits is never lost when the background stops, and the lane a job records says where to take it up again.

## Lanes

```js
const worker = new BackgroundWorker({
  logger,
  lanes: [
    new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage, CheckStage] }), concurrency: FETCH_CONCURRENCY, next: 'send' }),
    new Lane({ name: 'send', pipeline: new Pipeline({ stages: [SendStage] }), concurrency: SEND_CONCURRENCY })
  ]
})
```

A lane is one pipeline, at most `concurrency` jobs running in it at once, and the name of the lane a job goes on to (`next`, none for the last). Each lane's concurrency is one named constant, easy to change: fetch starts at 3, sending at 1, so documents are placed on the reMarkable one at a time while files are fetched in parallel ([PE-4](../requirements/non-functional-requirements.md#pe-4); [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine"). Splitting the work into lanes, rather than limiting stages inside one pipeline, keeps the pipeline unaware of the other jobs, and the statuses true: a job waiting to be sent is `pending` in the send lane, not shown as sending.

A lane counts the jobs running in it (`occupy`, `release`, `hasFreeSlot`) and asks its `WaitQueue` for the next one (`nextJob`). Other kinds of jobs get their own lanes; the worker does not change.

## Whose turn it is

`WaitQueue#next()` takes the pending jobs of its lane (`Job.findByStatus('pending')`) and returns the one whose turn it is: the highest `priority` first and, within a priority, the one queued first (`queuedAt`). Every job starts at priority 0, so jobs go first in, first out until a feature raises one. It never skips the first in line for another, so no job waits forever behind later ones of the same priority.

## Pulling

`worker.pull()` fills every lane at once: each takes its next job while it has a free slot and a job pending. It is called at start-up, when a job is added, and by the worker itself when a job leaves a lane. Pulls run one after another, so two pulls never start the same job; a pull resolves once the jobs are started, not finished.

A job's run never rejects: a failing stage is a failed job. Only the vault can fail around it (saving a step or a move); the worker then logs it at error level, the job keeps its last saved state, and the other jobs go on.

## Logging

Each job logs to the worker's logger with `{ jobId, lane }` added to the context, so the pipeline's lines (`fetch: started`, `fetch: done in 2.4 s`) say which job and lane they belong to. No line carries the job's input, which may hold a link or a document name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Later

- **Memory limit:** holding at most 400 MB of files at once, and telling the user when a download waits for room ([PE-11](../requirements/non-functional-requirements.md#pe-11)). Parked: the worker controls concurrency only for now.
- **Recovery:** at start-up, jobs left `running` by a background that stopped go back to `pending` in the lane they record.
- **Retries, pause, resume and cancel:** statuses of their own on the job, which the worker respects.
