import { SCENARIOS } from '../../test/support/remarkable_cloud/scenarios/index.js'
import { RecordingSession } from './recording_session.js'

// The recorder extension's page has no interface: record.js drives it with
// Playwright and calls what is below, inside the browser, where the web
// login and the extension's host permissions are. Nothing it returns holds
// the cookie, the account's id or anything the sanitiser takes out.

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
