import { Application } from '@hotwired/stimulus'
import { nothing, render } from 'lit-html'
import * as Ui from '../../src/lib/ui_framework/components/index.js'
import { register } from '../../src/lib/ui_framework/registry.js'
import * as Webpage from '../components/index.js'

/**
 * Starts a page of the site: registers the Ui components and the site's own
 * (`Webpage`) with Stimulus, and renders a `Webpage.Page` with the page's
 * content into the body. The content is a function, called once the
 * components are registered: a component renders only once it has its
 * identifier. Nothing is stored in the browser and nothing is
 * loaded from another host (see docs/design/landing_page.md).
 *
 * @example
 * // landing_page/landing.js
 * startPage(() => Webpage.About.render({ id: 'about' }))
 *
 * @param {() => unknown} [content] what the page shows in its main landmark; empty by default
 */
export const startPage = (content = () => nothing) => {
  register(Application.start(), { Ui, Webpage })
  render(Webpage.Page.render({ slots: { default: content() } }), document.body)
}
