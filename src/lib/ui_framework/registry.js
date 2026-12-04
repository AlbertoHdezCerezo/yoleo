/**
 * Names every component from its file path and registers it with Stimulus.
 * Each toolchain finds the files its own way (Rspack in the extension, Vite
 * in Storybook, node:fs in Jest) and hands the result here, so all three
 * name and validate components the same way. See docs/design/components.md.
 */

import { IDENTIFIER_PREFIX } from './component/definition.js'

/**
 * @typedef {object} ComponentEntry
 * @property {string} path the controller's path, relative to `src/components/` or through it
 *   (`./common/button_controller.js`, `../src/components/common/button_controller.js`)
 * @property {{ default: typeof import('./component/base_component.js').BaseComponent }} module the controller's module
 */

/**
 * The Stimulus identifier of the component at a path: `yo-<namespace>--<name>`,
 * with `_` written as `-`.
 *
 * @example
 * identifierForPath('./common/button_controller.js')                     // 'yo-common--button'
 * identifierForPath('../src/components/downloads/new_download_controller.js') // 'yo-downloads--new-download'
 *
 * @param {string} path
 * @returns {string}
 */
export const identifierForPath = (path) => IDENTIFIER_PREFIX + path
  .replace(/^(.*\/)?components\//, '')
  .replace(/^\.\//, '')
  .replace(/_controller\.js$/, '')
  .replace(/_/g, '-')
  .replace(/\//g, '--')

/**
 * Gives each component its identifier from its path, validates its
 * definition and registers it with the Stimulus application.
 *
 * @param {{ register: (identifier: string, controller: Function) => void }} application a Stimulus Application
 * @param {ComponentEntry[]} entries
 * @throws {import('./errors.js').DeclarationError} when a component's definition is wrong
 */
export const register = (application, entries) => {
  entries.forEach(({ path, module }) => {
    const Component = module.default
    Component.identifier = identifierForPath(path)
    Component.definition.validate()
    application.register(Component.identifier, Component)
  })
}
