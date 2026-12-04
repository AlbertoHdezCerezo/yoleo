/** @type {import('@storybook/html-vite').StorybookConfig} */
export default {
  framework: '@storybook/html-vite',
  stories: [
    '../stories/**/*.stories.js',
    '../src/components/**/*.stories.js'
  ],
  addons: [
    '@storybook/addon-a11y',
    '@storybook/addon-vitest'
  ]
}
