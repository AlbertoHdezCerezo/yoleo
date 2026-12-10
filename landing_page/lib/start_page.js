import { Application } from '@hotwired/stimulus'
import { nothing, render } from 'lit-html'
import * as Layout from '../../src/app/components/layout/index.js'
import * as NewDownload from '../../src/app/components/new_download/index.js'
import * as Ui from '../../src/lib/ui_framework/components/index.js'
import { register } from '../../src/lib/ui_framework/registry.js'
import * as Webpage from '../components/index.js'

/**
 * Starts a page of the site: registers the Ui components, the extension's
 * Layout and NewDownload ones (the hero's and the features' demos draw
 * the link widget's card and the popup) and the site's own (`Webpage`)
 * with Stimulus, and renders a `Webpage.Page` with the page's content into
 * the body. The content is a function, called
 * once the components are registered, since rendering one needs its
 * identifier. Nothing is stored in the browser and nothing is loaded from
 * another host (see docs/design/landing_page.md).
 *
 * @example
 * // landing_page/landing.js
 * startPage(() => Webpage.Hero.render({ id: 'hero' }))
 *
 * @param {() => unknown} [content] renders what the page shows in its main landmark; nothing by default
 */
export const startPage = (content = () => nothing) => {
  register(Application.start(), { Ui, Layout, NewDownload, Webpage })
  render(Webpage.Page.render({ slots: { default: content() } }), document.body)
}
