// Global styles for every story: the same bundled fonts and stylesheet
// entry the extension pages use (Vite runs the stylesheet through
// postcss.config.js).
import '../src/app/styles/fonts.js'
import '../src/app/styles/yoleo.css'
import { Application } from '@hotwired/stimulus'
import { register } from '../src/lib/ui_framework/registry.js'
import * as Components from '../src/app/components/index.js'
import * as Webpage from '../landing_page/components/index.js'
import { applicationContext, cleanUpApplicationContext, loadApplicationContext } from './application_context.js'

// Every component, the landing page's too, registered with one Stimulus application for all stories.
register(Application.start(), { ...Components, Webpage })

/** @type {import('@storybook/html-vite').Preview} */
export default {
  parameters: {
    // Any axe violation fails the story's test in `npm run
    // test:accessibility`. A story may switch a rule off only with a
    // comment saying why.
    a11y: { test: 'error' },
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i
      }
    }
  },
  // Toolbar "Appearance" switch. "Theme" is kept for a later switch
  // between themes, so the global is `appearance`, not `theme`.
  globalTypes: {
    appearance: {
      description: 'Appearance',
      toolbar: {
        title: 'Appearance',
        icon: 'mirror',
        items: [
          { value: 'browser', title: 'Browser' },
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' }
        ],
        dynamicTitle: true
      }
    }
  },
  initialGlobals: { appearance: 'browser' },
  // Every story gets its own vault and mock application context (application_context.js).
  loaders: [loadApplicationContext],
  beforeEach: cleanUpApplicationContext,
  decorators: [
    // Set on <html>, where the Foundations pages watch for it.
    // "browser" matches no rule in the stylesheet, so it follows the
    // computer's setting (LF-2).
    (story, { globals }) => {
      document.documentElement.dataset.appearance = globals.appearance ?? 'browser'
      return story()
    },
    applicationContext
  ]
}
