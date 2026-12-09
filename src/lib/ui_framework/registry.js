/**
 * Names every component and registers it with Stimulus. The components come
 * from `src/app/components/index.js`, which scripts/registries.js writes from
 * the files: one namespace per folder, at any depth (`Surfaces.Manager.Sections`),
 * or the one a root declares (`Ui`), one component per `<name>_component.js` in
 * it (`Ui.ProgressBar`). The popup, Storybook and Jest all import it, so
 * all three name and validate components the same way. See
 * docs/design/components.md.
 */

import { IDENTIFIER_PREFIX } from './component/definition.js'

/**
 * @typedef {typeof import('./component/base_component.js').BaseComponent} Component
 * @typedef {{ [name: string]: Component | ComponentNamespaces }} ComponentNamespaces every component, by
 *   its namespaces and name: `import * as Components from 'src/app/components/index.js'`
 */

// ProgressBar → progress-bar: the folder and file names the generated names come from, with _ written as -.
const kebabCase = (pascalCase) => pascalCase.replace(/(?<!^)([A-Z])/g, '-$1').toLowerCase()

/**
 * Gives each component its identifier, `yo-` and its namespaces and name
 * joined by `--` (`Ui.ProgressBar` is `yo-ui--progress-bar`,
 * `Surfaces.Manager.Sections.DownloadsSection` is
 * `yo-surfaces--manager--sections--downloads-section`), validates its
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
export const register = (application, namespaces) => registerNamespace(application, namespaces, [])

// `path`: the namespaces `namespaces` is inside of, outermost first.
const registerNamespace = (application, namespaces, path) => {
  Object.entries(namespaces).forEach(([name, member]) => {
    // A component is a class; anything else is a namespace of more components.
    if (typeof member !== 'function') return registerNamespace(application, member, [...path, name])

    member.identifier = `${IDENTIFIER_PREFIX}${[...path, name].map(kebabCase).join('--')}`
    member.definition.validate()
    application.register(member.identifier, member)
  })
}
