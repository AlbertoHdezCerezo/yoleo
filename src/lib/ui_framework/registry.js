/**
 * Names every component and registers it with Stimulus. The components come
 * from `src/components/index.js`, which scripts/registries.js writes from
 * the files: one namespace per folder (`Common`), one component per
 * `<name>_controller.js` in it (`Common.ProgressBar`). The popup, Storybook
 * and Jest all import it, so all three name and validate components the
 * same way. See docs/design/components.md.
 */

import { IDENTIFIER_PREFIX } from './component/definition.js'

/**
 * @typedef {typeof import('./component/base_component.js').BaseComponent} Component
 * @typedef {Record<string, Record<string, Component>>} ComponentNamespaces every component, by namespace
 *   and name: `import * as Components from 'src/components/index.js'`
 */

// ProgressBar → progress-bar: the folder and file names the generated names come from, with _ written as -.
const kebabCase = (pascalCase) => pascalCase.replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase()

/**
 * Gives each component its identifier, `yo-<namespace>--<name>`
 * (`Common.ProgressBar` is `yo-common--progress-bar`), validates its
 * definition and registers it with the Stimulus application.
 *
 * @example
 * import * as Components from '../components/index.js'
 * register(Application.start(), Components)
 *
 * @param {{ register: (identifier: string, controller: Function) => void }} application a Stimulus Application
 * @param {ComponentNamespaces} namespaces
 * @throws {import('../declarations/index.js').DeclarationError} when a component's definition is wrong
 */
export const register = (application, namespaces) => {
  Object.entries(namespaces).forEach(([namespace, components]) => Object.entries(components).forEach(([name, Component]) => {
    Component.identifier = `${IDENTIFIER_PREFIX}${kebabCase(namespace)}--${kebabCase(name)}`
    Component.definition.validate()
    application.register(Component.identifier, Component)
  }))
}
