import { writeRegistries } from '../scripts/registries.js'

// Every registry's index.js (scripts/registries.js), before the stories are bundled.
writeRegistries()

/** @type {import('@storybook/html-vite').StorybookConfig} */
export default {
  framework: '@storybook/html-vite',
  stories: [
    '../stories/**/*.stories.js',
    '../src/lib/ui_framework/components/**/*.stories.js',
    '../src/app/components/**/*.stories.js',
    '../landing_page/components/**/*.stories.js',
    '../landing_page/bitacora/**/*.stories.js'
  ],
  addons: [
    '@storybook/addon-a11y',
    '@storybook/addon-vitest'
  ]
}
