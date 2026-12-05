#!/usr/bin/env node
// npm run record:cloud [-- options]: records YoLeo's scenarios against the
// reMarkable cloud, into test/fixtures/remarkable_cloud/recordings/, then
// replays them. `--help` for the options. See docs/design/remarkable-cloud.md,
// "Recorded scenarios".

import { spawnSync } from 'node:child_process'
import { AccountFile } from './cli/account_file.js'
import { RecorderBrowser } from './cli/recorder_browser.js'
import { RecorderCli } from './cli/recorder_cli.js'
import { RecordingsFolder } from './cli/recordings_folder.js'

const cli = new RecorderCli({
  launchBrowser: (options) => RecorderBrowser.launch(options),
  signInByHand: (options) => RecorderBrowser.signInByHand({ ...options, input: process.stdin }),
  accountFile: new AccountFile(new URL('./account.local.json', import.meta.url)),
  recordingsFolder: new RecordingsFolder(new URL('../../test/fixtures/remarkable_cloud/recordings/', import.meta.url)),
  replay: () => spawnSync('npm', ['run', 'test:integration'], { stdio: 'inherit' }).status,
  print: (line) => console.log(line)
})

process.exitCode = await cli.run(process.argv.slice(2))
