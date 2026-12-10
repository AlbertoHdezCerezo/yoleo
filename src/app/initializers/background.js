import { extensionApi } from '../../lib/browser/index.js'
import { startBackground } from './start_background.js'

// The background's entry point (manifest.json › background). See docs/design/background.md.
startBackground({ browser: extensionApi() })
