import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Webpage from '../../landing_page/components/index.js'
import * as Layout from '../../src/app/components/layout/index.js'
import * as NewDownload from '../../src/app/components/new_download/index.js'
import * as Ui from '../../src/lib/ui_framework/components/index.js'
import { register } from '../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from './resize_observer.js'

/** @type {Application[]} what each mountOnPage() started, stopped after each test */
const applications = []

/**
 * Renders a site component as startPage() does, with the Ui, Layout, NewDownload and
 * Webpage components registered, and waits until it has connected: the
 * mount in test/support/components.js registers the extension's components,
 * not the site's. Stopped and removed after each test.
 *
 * @param {typeof import('../../src/lib/ui_framework/component/base_component.js').BaseComponent} Component
 * @param {import('../../src/lib/ui_framework/component/render_arguments.js').PassedRenderArguments} [args]
 * @returns {Promise<{ element: Element, component: import('../../src/lib/ui_framework/component/base_component.js').BaseComponent }>}
 */
export const mountOnPage = async (Component, args = {}) => {
  // jsdom has none, and the Features demos' folder trees watch their rows' labels
  window.ResizeObserver = FakeResizeObserver
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  applications.push(application)
  register(application, { Ui, Layout, NewDownload, Webpage })
  render(Component.render(args), container)
  await application.start()
  const element = container.firstElementChild
  return { element, component: application.getControllerForElementAndIdentifier(element, Component.identifier) }
}

afterEach(() => {
  applications.splice(0).forEach((application) => application.stop())
  document.body.replaceChildren()
})

/**
 * Makes the browser say whether the user asks for reduced motion; jsdom has
 * no matchMedia of its own.
 *
 * @param {boolean} reduced
 */
export const prefersReducedMotion = (reduced) => {
  window.matchMedia = query => ({ matches: reduced && query === '(prefers-reduced-motion: reduce)' })
}
