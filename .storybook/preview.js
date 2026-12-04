// Global styles for every story: the same bundled fonts and stylesheet
// entry the extension pages use (Vite runs the stylesheet through
// postcss.config.js).
import '../src/styles/fonts.js'
import '../src/styles/yoleo.css'
import { Application } from '@hotwired/stimulus'
import { register } from '../src/lib/ui_framework/registry.js'

// Every *_controller.js under src/components/, found by Vite, registered
// with one Stimulus application for all stories.
const components = import.meta.glob('../src/components/**/*_controller.js', { eager: true })
register(Application.start(), Object.entries(components).map(([path, module]) => ({ path, module })))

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
  decorators: [
    // Set on <html>, where the Foundations pages watch for it.
    // "browser" matches no rule in the stylesheet, so it follows the
    // computer's setting (LF-2).
    (story, { globals }) => {
      document.documentElement.dataset.appearance = globals.appearance ?? 'browser'
      return story()
    }
  ]
}
