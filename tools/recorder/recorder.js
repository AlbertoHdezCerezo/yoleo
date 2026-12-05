import { SCENARIOS } from '../../test/support/remarkable_cloud/scenarios/index.js'
import { RecordingSession } from './recording_session.js'

// The recorder's script: record.js loads it, bundled, into a tab of the web
// app's host (app.remarkable.com) in Chrome, and calls what is below. Its
// requests carry the web login as the web app's own do. Nothing it returns
// holds the cookie, the account's id or anything the sanitiser takes out.

const session = new RecordingSession({ fetch: globalThis.fetch })

/** @param {string} name */
const scenarioNamed = (name) => SCENARIOS.find((scenario) => scenario.name === name)

globalThis.yoleoRecorder = {
  isSignedIn: () => session.isSignedIn(),
  accountFingerprint: () => session.accountFingerprint(),
  /**
   * The scenario's recording, sanitised, or why it failed: an error's kind
   * and message cross into Node as text.
   *
   * @param {string} name
   * @param {string} accountFingerprint
   */
  record: (name, accountFingerprint) => session.record(scenarioNamed(name), { accountFingerprint })
    .then((text) => ({ text }), (error) => ({ error: `${error.name}: ${error.message}` }))
}
