import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { register } from '../../src/lib/ui_framework/registry.js'

const COMPONENTS = fileURLToPath(new URL('../../src/components/', import.meta.url))
const CONTROLLER = /_controller\.js$/

/** @type {{ application: Application, container: HTMLElement }[]} what each mount() started, stopped after each test */
const mounted = []

/**
 * Every component under src/components/, found with node:fs, as the
 * registry's entries. Jest's counterpart of Rspack's and Vite's discovery.
 *
 * @returns {Promise<import('../../src/lib/ui_framework/registry.js').ComponentEntry[]>}
 */
export const allComponents = async () => {
  const paths = (await readdir(COMPONENTS, { recursive: true })).filter(path => CONTROLLER.test(path))
  // One at a time: on Node 22, Jest's ESM loader fails with "module not been linked" when two imports
  // link the same dependency (the ui_framework) at once.
  return paths.reduce(async (entries, path) => [...await entries, { path, module: await import(join(COMPONENTS, path)) }], [])
}

/**
 * Renders a component in the document with `render()`, as a parent's
 * template places it, with Stimulus started for every component, and waits
 * until it has connected. Stopped and removed after each test.
 *
 * @example
 * const { element, component } = await mount(Button, { busy: true, slots: { default: 'Download' } })
 *
 * @param {typeof import('../../src/lib/ui_framework/component/base_component.js').BaseComponent} Component
 * @param {import('../../src/lib/ui_framework/component/render_arguments.js').PassedRenderArguments} [args] the component's render() arguments
 * @returns {Promise<{ element: Element, component: import('../../src/lib/ui_framework/component/base_component.js').BaseComponent }>}
 *   the component's element and its live component
 */
export const mount = async (Component, args = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  mounted.push({ application, container })
  register(application, await allComponents())
  render(Component.render(args), container)
  // Stimulus connects the elements already in the container when it starts.
  await application.start()
  const element = container.firstElementChild
  return { element, component: application.getControllerForElementAndIdentifier(element, Component.identifier) }
}

afterEach(() => {
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})
