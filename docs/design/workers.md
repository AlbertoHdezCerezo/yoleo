# The background worker

`src/app/workers/` runs the jobs YoLeo keeps in the vault through their lanes, a few at a time. The [pipeline](pipeline.md) runs one job through a list of stages and knows nothing about the others; the worker decides which jobs run, how many at once, and where each one goes next. It covers [UC8](../requirements/use-cases.md#uc8), [UC9](../requirements/use-cases.md#uc9), [UC10](../requirements/use-cases.md#uc10), [UC11](../requirements/use-cases.md#uc11), [PE-4](../requirements/non-functional-requirements.md#pe-4) (several files fetched at once, sent one at a time), [PE-5](../requirements/non-functional-requirements.md#pe-5) (any number of downloads, queued until their turn) [DL-11](../requirements/functional-requirements.md#dl-11) (downloads go on while the user does other things), and [DL-16](../requirements/functional-requirements.md#dl-16) and [DL-17](../requirements/functional-requirements.md#dl-17) (pause, resume and cancel). Tickets: [#146](https://github.com/AlbertoHdezCerezo/yoleo/issues/146), [#159](https://github.com/AlbertoHdezCerezo/yoleo/issues/159), [#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205).

```
src/app/workers/
  wait_queue.js         WaitQueue: the pending jobs of one lane, and which goes next
  lane.js               Lane: a pipeline, how many jobs it runs at once, the lane after it
  running_job.js        RunningJob: a running job's abort controller and last status
  background_worker.js  BackgroundWorker: pulls pending jobs into free slots and runs them
src/app/models/job.js   Job: one piece of background work, kept in the vault (see models.md)
```

## A job's life

A job records the lane it is in (`lane`) and how it is doing there (`status`):

```
              ┌─────── lane: fetch (3 at once) ───────┐     ┌──── lane: send (1 at once) ────┐
new Job(…) → pending → running ───────────────────────→ pending → running ──────────────→ succeeded
                          ↘ failed                                    ↘ failed
           ↘ paused ⇄ pending (resume)        ↘ cancelled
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
    new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess }), ParseStage.using({ transfers })] }), concurrency: FETCH_CONCURRENCY, next: 'send' }),
    new Lane({ name: 'send', pipeline: new Pipeline({ stages: [SendStage.using({ transfers })] }), concurrency: SEND_CONCURRENCY })
  ]
})
```

A lane is one pipeline, at most `concurrency` jobs running in it at once, and the name of the lane a job goes on to (`next`, none for the last). Each lane's concurrency is one named constant, easy to change: fetch starts at 3, sending at 1, so documents are placed on the reMarkable one at a time while files are fetched in parallel ([PE-4](../requirements/non-functional-requirements.md#pe-4); [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine"). Splitting the work into lanes, rather than limiting stages inside one pipeline, keeps the pipeline unaware of the other jobs, and the statuses true: a job waiting to be sent is `pending` in the send lane, not shown as sending.

The fetch lane fetches the file and checks it (the parse stage); the send lane places it on the reMarkable. `FETCH_CONCURRENCY` and `SEND_CONCURRENCY` are declared next to their stages ([downloads.md](downloads.md)).

A lane keeps a `RunningJob` for each job running in it (`occupy`, `release`, `runningJob`, `hasFreeSlot`), and asks its `WaitQueue` for the next one (`nextJob`). A `RunningJob` holds the `AbortController` of the job's run and the last status its pipeline reported, so the worker knows the stage a job is in without reading the vault; `freed` resolves once its slot is. Other kinds of jobs get their own lanes; the worker does not change.

## Starting in the background

`startBackground` ([background.md](background.md#the-worker-and-what-it-shares)) builds the worker with the two lanes above, their stages sharing the background's transfer host, which holds a file from its fetch to its send, and a `SiteAccess` on the browser's `permissions`. Work is queued by saving a job pending in its first lane, in a page (Downloads.Start, [downloads.md](downloads.md#downloadsstart)). The worker reads its waiting jobs from the vault, not from memory, so a queued job is not lost when the background stops; but the vault tells nobody when a job is saved, so the page then publishes `JobQueued`, and the background pulls on hearing it:

```js
// the page
await new Job({ type: JobType.DOWNLOAD, lane: 'fetch', input: { attemptId, link, sizeLimit, … }, queuedAt }).save()
await context.publish(new JobQueued({}, { sender: context.sender }))

// startBackground
JobQueued.subscribe(new MessageClient({ runtime, sender: 'background', logger }), () => worker.pull())
```

Its listener is added synchronously, as the router's is, so a `JobQueued` that wakes the background is heard. Once the router listens, `startBackground` pulls once, without awaiting, so the jobs left pending start. The pull waits for the database; when it cannot open, the failure is logged by its name. Jobs left `running` by a background that stopped are not taken up yet ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)).

## Hearing about a job's changes, and logging them

```js
new BackgroundWorker({ lanes, logger, jobLogger: async job => { … }, onJobChange: async job => { … } })
```

After each change the worker saves to a job (started, a step recorded, moved to the next lane, succeeded, failed, paused, resumed or cancelled), it calls `onJobChange` with the job and awaits it, so whoever follows the job (the attempt it runs: `Attempt.followJob`, [downloads.md](downloads.md#following-a-download-in-the-background)) sees each status, lane and step in order. It is optional. What it throws is logged at error level, with the job's id and lane: the job is already saved, so it goes on. It runs within the worker's turn ([Pulling](#pulling)), holding up the next pull, pause or cancel: keep it short, and never await the worker's own methods from it, which would wait for that same turn.

`jobLogger` gives the logger a job's lines go to: the pipeline's (`fetch: started`, …) and the worker's own about it (`fetch: resumed`, a refusal to pause, a change nobody could hear). For a download, its attempt's (`attempt.logger()`), so the attempt keeps them as its logs. It is optional; when it gives `null`, or is not given, the job logs to the worker's `logger`, with its id and lane in the context; when it throws, too, after a warning there. A stage's progress is the stage's own to record: the download stages write it onto the attempt ([downloads.md](downloads.md#following-a-download-in-the-background)).

A job that gets through its last lane succeeds with that lane's output as its `output` (`job.succeed({ output })`, [models.md](models.md#job)): for a download, the sent document's `documentId`.

## Whose turn it is

`WaitQueue#next()` takes the pending jobs of its lane (`Job.findByStatus('pending')`) and returns the one whose turn it is: the highest `priority` first and, within a priority, the one queued first (`queuedAt`). Every job starts at priority 0, so jobs go first in, first out until a feature raises one. It never skips the first in line for another, so no job waits forever behind later ones of the same priority.

## Pulling

`worker.pull()` fills every lane at once: each takes its next job while it has a free slot and a job pending. It is called at start-up, when a job is added, and by the worker itself when a job leaves a lane. A pull resolves once the jobs are started, not finished.

Pulls, pauses, resumes, cancels and a job leaving its lane take turns, one after another. So two pulls never start the same job, a job is never started while it is being paused, and a pause never finds a job still in a lane it has already left.

A job's run never rejects: a failing stage is a failed job. Only the vault can fail around it (saving a step or a move); the worker then logs it at error level, the job keeps its last saved state, and the other jobs go on.

## Pausing, resuming and cancelling

```js
await worker.pause(jobId)    // paused in its lane; its slot is freed
await worker.resume(jobId)   // pending again, in its place; runs from where it paused
await worker.cancel(jobId)   // cancelled
```

| Method | When the job is… | What happens |
|---|---|---|
| `pause` | pending | `paused`: it leaves the line |
| | running a pausable stage | its run's signal aborts with a `Pause`; when the stage stops, it is saved `paused` with `resumeFrom` and `resumeMidStage`, and its slot goes to the next job |
| | running a stage that is not pausable (send) | `InterruptionRefusedError` naming the stage, straight away; nothing changes |
| | between two lanes (its lane's last stage was ending) | `paused` in the next lane, before it starts; after the last lane, it succeeds |
| | paused, or ended | nothing |
| `resume` | paused | `pending` again; its `priority` and `queuedAt` are unchanged, so it keeps its place. When its turn comes, its lane runs it `from: resumeFrom`, with `resuming: resumeMidStage` |
| | not paused | nothing |
| `cancel` | pending or paused | `cancelled` at once |
| | running a cancellable stage | its run's signal aborts with a `Cancel`; `cancelled` when the stage stops, going to no later lane |
| | running a stage that is not cancellable | `InterruptionRefusedError` naming the stage |

The worker asks the lane's pipeline (`validateInterruption`) with the `RunningJob`'s last status, so a refusal is immediate. `pause` and `cancel` resolve once the job is saved and its slot freed; `resume` once it is saved and the worker has pulled. A cancel that arrives while a pause is stopping the job applies once it is paused. An unknown job rejects with the vault's `RecordNotFoundError`.

A job waiting to retry a stage ([pipeline.md](pipeline.md#retries)) records `retrying:<stage>` as its `step` and keeps its slot. It is treated as running that stage: a pause or a cancel the stage allows ends the wait at once, and the job is saved `paused`, to resume at the start of the stage, or `cancelled`; one the stage does not allow is refused, as while it runs.

Which stages allow it is theirs to declare: fetching is pausable and cancellable, and a paused fetch continues where it stopped ([downloads.md](downloads.md#pause-and-cancel)); sending declares neither, so once it starts it finishes ([DL-16](../requirements/functional-requirements.md#dl-16), [DL-17](../requirements/functional-requirements.md#dl-17)). A paused job is kept in the vault, but after a browser restart it starts again from the beginning: restoring it is the recovery ticket's ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)).

## Logging

Each job logs to the worker's logger with `{ jobId, lane }` added to the context, so the pipeline's lines (`fetch: started`, `fetch: done in 2.4 s`, `fetch: paused`) say which job and lane they belong to. The worker adds its own at info level: `fetch: resumed`, `fetch: cancelled while pending`, `send: refused to be paused`. No line carries the job's input, which may hold a link or a document name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Later

- **Memory limit:** holding at most 400 MB of files at once, and telling the user when a download waits for room ([PE-11](../requirements/non-functional-requirements.md#pe-11)). Parked: the worker controls concurrency only for now.
- **Recovery** ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)): at start-up, jobs left `running` by a background that stopped go back to `pending` in the lane they record.
