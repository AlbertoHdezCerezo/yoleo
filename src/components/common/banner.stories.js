import { html, nothing, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { BannerController } from './banner_controller.js'
import { ButtonController } from './button_controller.js'
import { HeadingController } from './heading_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/Banner', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for the views a banner sits in: their headers and rows come with the views' own tickets.

// One example per variant. A banner is a landmark named by its heading, and axe wants every landmark's name to be
// unique on the page, so where light and dark sit side by side the dark panel shows a second set.
const EXAMPLES = {
  // the sheet's four (Notifications: Banner)
  sheet: {
    default: {
      heading: '3 downloads are waiting',
      description: 'They were interrupted when the browser closed and will start over now.',
      dismissible: true
    },
    success: {
      heading: 'Paired with Alberto’s reMarkable',
      description: 'YoLeo can now send documents to the folder /YoLeo.'
    },
    attention: {
      heading: '4 documents are nearing 50 days',
      description: 'Review them before they reach 50 days.',
      action: { slots: { default: 'Review documents' } },
      dismissible: true
    },
    danger: {
      heading: 'Access to your reMarkable was withdrawn',
      description: 'The device was removed from your account. Remove it here, then pair YoLeo again.',
      action: { variant: 'primary', slots: { default: 'Remove and pair again' } }
    }
  },
  // made-up words in the screens' style
  screens: {
    default: {
      heading: 'Downloads go to /YoLeo',
      description: 'Change the folder in Options whenever you like.',
      dismissible: true
    },
    success: {
      heading: 'Connected to the reMarkable cloud again',
      description: 'The 2 waiting downloads have started.'
    },
    attention: {
      heading: '12 documents were sent before',
      description: 'Sending them again puts a second copy on the tablet.',
      action: { slots: { default: 'Show them' } },
      dismissible: true
    },
    danger: {
      heading: 'Your reMarkable pairing expired',
      description: 'YoLeo can’t send documents until you pair it again with a new code.',
      action: { variant: 'primary', slots: { default: 'Pair again' } }
    }
  }
}
const COULD_NOT_REACH = {
  heading: 'Couldn’t reach reMarkable',
  description: 'Check your internet connection, then select Connect to try again. Your code is kept.'
}

// The width of the content a banner sits in, never wider than a narrow canvas, nor than a panel of appearances(),
// which sit side by side from md up. An example's width can't follow its parent's: examples shrink to their content.
const WIDTH = 'tw:w-[560px] tw:max-w-[calc(100vw-6rem)]'
const PANEL_WIDTH = `${WIDTH} tw:md:max-w-[calc(50vw-5rem)]`
const NARROW = 'tw:w-80 tw:max-w-[calc(100vw-6rem)]'

/**
 * @param {unknown} content
 * @param {string} [width]
 * @returns {import('lit-html').TemplateResult}
 */
const box = (content, width = WIDTH) => html`<div class=${width}>${content}</div>`

const button = (label, options = {}) => ({ ...options, slots: { default: label, ...options.slots } })

/**
 * A variant's example, with its action and dismiss button.
 *
 * @param {'default' | 'success' | 'attention' | 'danger'} variant
 * @param {object} options
 * @param {string} options.headingTag
 * @param {'sheet' | 'screens'} [options.set]
 * @returns {import('lit-html').TemplateResult}
 */
const variantBanner = (variant, { headingTag, set = 'sheet' }) => {
  const { heading, description, action, dismissible } = EXAMPLES[set][variant]
  return BannerController.render({
    variant,
    values: { headingTag, dismissLabel: dismissible ? 'Dismiss' : '' },
    slots: { heading, description, primaryAction: action }
  })
}

const variants = ({ width, ...options }) => column(
  example('Default · info, with dismiss', box(variantBanner('default', options), width)),
  example('Success · check', box(variantBanner('success', options), width)),
  example('Attention · alert, with an action and dismiss', box(variantBanner('attention', options), width)),
  example('Danger · no-access, with the action that fixes it', box(variantBanner('danger', options), width)))

// The sets of examples for the light and the dark panel of appearances().
const SETS = { light: 'sheet', dark: 'screens' }

/**
 * A view's header with a banner as the strip under it, and a row of the view's content.
 *
 * @param {object} options
 * @param {string} options.title the view's heading
 * @param {string} options.headingTag the view heading's tag; the banner's is one level below
 * @param {unknown} options.banner what Banner.render() returns
 * @param {string} [options.row] a line of the view's content under the banner
 * @param {string} [options.width]
 * @returns {import('lit-html').TemplateResult}
 */
const view = ({ title, headingTag, banner, row = 'Annual report 2025.pdf', width = WIDTH }) => html`
  <div class="${width} tw:border tw:border-line tw:bg-page">
    <div class="tw:border-b tw:border-line tw:bg-surface tw:px-8 tw:py-5">
      ${HeadingController.render({ tag: headingTag, size: 'small', slots: { default: title } })}
    </div>
    ${banner}
    <div class="tw:px-8 tw:py-4">${TextController.render({ tag: 'p', size: 'small', slots: { default: row } })}</div>
  </div>`

const below = headingTag => `h${Number(headingTag.slice(1)) + 1}`

// Dp16: an attention strip with its own icon and one action.
const interrupted = (headingTag, width) => view({
  title: 'Downloads',
  headingTag,
  width,
  banner: BannerController.render({
    variant: 'attention',
    flush: true,
    values: { headingTag: below(headingTag) },
    slots: {
      heading: '2 downloads were interrupted when the browser closed',
      leadingVisual: { values: { name: 'pulse' } },
      primaryAction: button('Restart both', { slots: { leadingVisual: { values: { name: 'retry' } } } })
    }
  })
})

// Dp17: there when the view opens, so not announced.
const notConnected = (headingTag, width) => view({
  title: 'Downloads',
  headingTag,
  width,
  banner: BannerController.render({
    variant: 'attention',
    flush: true,
    values: { headingTag: below(headingTag) },
    slots: {
      heading: 'Not connected to the reMarkable cloud',
      description: 'Downloads wait here and start once YoLeo can reach it again.',
      leadingVisual: { values: { name: 'cloud-off' } }
    }
  })
})

// Op22: danger, with the primary button as the only way out.
const noAccess = (headingTag, width) => view({
  title: 'Options',
  headingTag,
  width,
  row: 'Folder · /YoLeo',
  banner: BannerController.render({
    variant: 'danger',
    flush: true,
    values: { headingTag: below(headingTag) },
    slots: {
      heading: 'No access to your reMarkable',
      description: 'The device was removed from your account, so YoLeo can’t send documents to it.',
      primaryAction: button('Pair again', { variant: 'primary' })
    }
  })
})

const flush = (headingTag) => column(
  example('Attention · interrupted downloads, with an action (Dp16)', interrupted(headingTag)),
  example('Attention · not connected (Dp17)', notConnected(headingTag)),
  example('Danger · no access, with Pair again (Op22)', noAccess(headingTag)))

const withAnAction = (headingTag) => column(
  example('Attention · a default button', box(variantBanner('attention', { headingTag }))),
  example('Danger · a primary button, the only way out', box(variantBanner('danger', { headingTag }))),
  example('Default · with a leading icon in the button', box(BannerController.render({
    values: { headingTag },
    slots: {
      heading: '3 downloads are waiting',
      primaryAction: button('Start now', { slots: { leadingVisual: { values: { name: 'play' } } } })
    }
  }))))

const customIcons = (headingTag) => column(
  example('Attention · pulse, for interrupted downloads', box(BannerController.render({
    variant: 'attention',
    values: { headingTag },
    slots: { heading: '2 downloads were interrupted when the browser closed', leadingVisual: { values: { name: 'pulse' } } }
  }))),
  example('Attention · cloud-off, for not connected', box(BannerController.render({
    variant: 'attention',
    values: { headingTag },
    slots: { heading: 'Not connected to the reMarkable cloud', leadingVisual: { values: { name: 'cloud-off' } } }
  }))))

const longText = (headingTag) => column(
  example('English · heading and description wrap beside the icon', html`<div class=${NARROW}>${BannerController.render({
    variant: 'danger',
    values: { headingTag },
    slots: COULD_NOT_REACH
  })}</div>`),
  example('German · longer words', html`<div class=${NARROW}>${BannerController.render({
    variant: 'attention',
    attributes: { lang: 'de' },
    values: { headingTag, dismissLabel: 'Ausblenden' },
    slots: {
      heading: 'Nicht mit der reMarkable-Cloud verbunden',
      description: 'Downloads warten hier und starten, sobald YoLeo die Cloud wieder erreicht. Deine Einstellungen bleiben erhalten.'
    }
  })}</div>`))

/**
 * The Documents view with a dismissible banner. Dismissing stops drawing the banner and, when the
 * dismiss button had focus, moves focus to the view's heading; the listener stands in for the view.
 *
 * @param {string} id
 * @returns {HTMLDivElement}
 */
const documents = (id) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = (shown) => render(html`
    <div class="${WIDTH} tw:border tw:border-line tw:bg-page"
      @yo-common--banner:dismiss=${({ detail }) => {
        draw(false)
        if (detail.hadFocus) document.getElementById(`${id}-title`).focus()
      }}>
      <div class="tw:border-b tw:border-line tw:bg-surface tw:px-8 tw:py-5">
        ${HeadingController.render({ id: `${id}-title`, tag: 'h3', size: 'small', attributes: { tabindex: '-1' }, slots: { default: 'Documents' } })}
      </div>
      ${shown
        ? BannerController.render({
          variant: 'attention',
          flush: true,
          values: { headingTag: 'h4', dismissLabel: 'Dismiss' },
          slots: { heading: EXAMPLES.sheet.attention.heading, description: EXAMPLES.sheet.attention.description }
        })
        : nothing}
      <div class="tw:px-8 tw:py-4">${TextController.render({ tag: 'p', size: 'small', slots: { default: 'Annual report 2025.pdf' } })}</div>
    </div>`, container)
  draw(true)
  return container
}

/**
 * The pairing screen after Connect failed (PairS3): focus stays on the button, so the banner is
 * an alert, announced when it appears. Pressing Connect shows it; the click handler stands in
 * for the pairing view.
 *
 * @returns {HTMLDivElement}
 */
const pairing = () => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = (failed) => render(html`
    <div class="tw:flex ${WIDTH} tw:flex-col tw:items-start tw:gap-4">
      ${failed
        ? BannerController.render({ variant: 'danger', values: { announce: true, headingTag: 'h3' }, slots: COULD_NOT_REACH })
        : nothing}
      <div class="tw:contents" @click=${() => draw(true)}>
        ${ButtonController.render({ variant: 'primary', slots: { default: 'Connect' } })}
      </div>
    </div>`, container)
  draw(false)
  return container
}

// Headings go h2 (section) → h3 (group) → h4 (banner), as axe's heading-order asks.
export const Overview = {
  render: () => showcase(
    section({
      title: 'Banner',
      description: 'A notice across the top of a view: an icon, a heading, and optionally a description, one action and ' +
        'a dismiss button. Boxed inside content, or flush as the strip under a view’s header.'
    }, appearances(appearance => html`
      ${group('Variants', variants({ headingTag: 'h4', set: SETS[appearance], width: PANEL_WIDTH }))}
      ${group('Flush, under a view’s header', appearance === 'light'
        ? column(
          example('Attention · interrupted downloads, with an action (Dp16)', interrupted('h4', PANEL_WIDTH)),
          example('Danger · no access, with Pair again (Op22)', noAccess('h4', PANEL_WIDTH)))
        : column(example('Attention · not connected (Dp17)', notConnected('h4', PANEL_WIDTH))))}`)))
}

export const Playground = playground(BannerController, {
  args: { slots: { heading: EXAMPLES.sheet.attention.heading, description: EXAMPLES.sheet.attention.description } },
  frame: (banner) => box(banner)
})

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'Each variant has its fill, its border and its icon shape: default (info), success (check), attention ' +
      '(alert) and danger (no-access), for what stops the user. Colour is never alone.'
  }, appearances(appearance => variants({ headingTag: 'h3', set: SETS[appearance], width: PANEL_WIDTH }))))
}

export const Flush = {
  render: () => showcase(section({
    title: 'Flush',
    description: 'The strip under a view’s header: no top or side border, only the bottom line, and the view’s 32px ' +
      'side padding. The header and row around it stand in for the views.'
  }, flush('h3')))
}

export const WithAnAction = {
  name: 'With an action',
  render: () => showcase(section({
    title: 'With an action',
    description: 'One button that fixes it, always small, in any ButtonController variant: primary for a danger banner’s only way out.'
  }, withAnAction('h3')))
}

export const Dismissible = {
  render: () => showcase(section({
    title: 'Dismissible',
    description: 'With dismissLabel, an invisible x button named by those words. Pressing it fires dismiss; the view stops ' +
      'drawing the banner and moves focus to its own heading. A danger banner with an action can’t be dismissed.'
  }, column(example('Attention · in the Documents view', documents('dismissible-documents'))))),
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await expect(canvasElement.querySelector('[data-controller="yo-common--icon-button"]')).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(canvasElement.querySelector('[data-controller="yo-common--banner"]')).toBeNull())
    await expect(canvasElement.querySelector('#dismissible-documents-title')).toHaveFocus()
  }
}

export const CustomIcon = {
  name: 'Custom icon',
  render: () => showcase(section({
    title: 'Custom icon',
    description: 'A leading icon replaces the variant’s when a screen needs a more precise one. The variant still colours it.'
  }, customIcons('h3')))
}

export const Announced = {
  render: () => showcase(section({
    title: 'Announced',
    description: 'For a banner that appears because of what the user just did. Press Connect: focus stays on the button, ' +
      'so the danger banner is an alert, announced when it appears. The others become a status.'
  }, column(example('After Connect failed (PairS3)', pairing())))),
  play: async ({ canvasElement }) => {
    const connect = canvasElement.querySelector('button')
    await userEvent.click(connect)

    await waitFor(() => expect(canvasElement.querySelector('[role="alert"]')).toHaveTextContent(COULD_NOT_REACH.heading))
    await expect(connect).toHaveFocus()
  }
}

export const LongText = {
  name: 'Long text',
  render: () => showcase(section({
    title: 'Long text',
    description: 'The heading and the description wrap beside the icon, which stays on the first line; the action wraps under them.'
  }, longText('h3')))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant and layout on a dark page, custom icons in the flush strips. Colours are theme tokens, ' +
      'so the banner follows the appearance.'
  },
  group('Variants', variants({ headingTag: 'h4' })),
  group('Flush', flush('h4')),
  group('Long text', longText('h4'))))
}
