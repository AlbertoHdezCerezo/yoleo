// Global styles for every story: the same bundled fonts and stylesheet
// entry the extension pages use (Vite runs the stylesheet through
// postcss.config.js).
import { withThemeByDataAttribute } from '@storybook/addon-themes'
import '../src/styles/fonts.js'
import '../src/styles/yoleo.css'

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
  decorators: [
    // Toolbar "Appearance" switch. "browser" matches no rule in the
    // stylesheet, so it follows the computer's setting (LF-2).
    withThemeByDataAttribute({
      themes: { Browser: 'browser', Light: 'light', Dark: 'dark' },
      defaultTheme: 'Browser',
      attributeName: 'data-appearance'
    })
  ]
}
