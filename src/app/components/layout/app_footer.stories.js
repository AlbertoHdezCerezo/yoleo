import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { AppFooterComponent } from './app_footer_component.js'

export default { title: 'Layout/AppFooter', parameters: { layout: 'fullscreen' } }

const VERSION = '0.1.0'
const DISCLAIMER = 'Not an official reMarkable product'

// Each surface at its real width, narrower only when the pane is: the page's padding, and in the
// light and dark panels, half the page.
const FITS_THE_PAGE = 'tw:max-w-[calc(100vw-6rem)]'
const FITS_A_PANEL = `${FITS_THE_PAGE} tw:md:max-w-[calc(50vw-5rem)]`

const SURFACES = [
  { surface: 'popup', label: 'Popup · 480px · 12px sides', width: 'tw:w-120' },
  { surface: 'sidePanel', label: 'Side panel · 400px · 12px sides', width: 'tw:w-100' },
  { surface: 'manager', label: 'Manager · 1280px · 16px sides', width: 'tw:w-320' }
]

const footer = (surface) => AppFooterComponent.render({ surface, values: { version: VERSION }, slots: { default: DISCLAIMER } })

const atWidth = (width, fits, content) => html`<div class="${width} ${fits}">${content}</div>`

const surfaces = (fits) => column(...SURFACES.map(({ surface, label, width }) => example(label, atWidth(width, fits, footer(surface)))))

export const Overview = {
  render: () => showcase(
    section({
      title: 'AppFooter',
      description: 'The ink strip at the bottom of the popup, the side panel and the Manager: the wordmark, the version and the disclaimer. Only the side padding changes between surfaces.'
    }, appearances(() => surfaces(FITS_A_PANEL))))
}

export const Playground = playground(AppFooterComponent, {
  args: { version: VERSION, slots: { default: DISCLAIMER } },
  frame: (appFooter) => atWidth('tw:w-120', FITS_THE_PAGE, appFooter)
})

export const Surfaces = {
  render: () => showcase(
    section({
      title: 'Surfaces',
      description: 'Each surface at its real width: 12px of side padding in the popup and the side panel, 16px in the Manager.'
    }, surfaces(FITS_THE_PAGE)))
}
