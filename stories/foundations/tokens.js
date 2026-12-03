// Helpers for the Foundations stories. They read what the loaded
// stylesheets really define, so the pages always show the theme as it
// is, never a copy of it.

const rulesOf = (sheet) => {
  try {
    return [...sheet.cssRules]
  } catch {
    // Cross-origin stylesheets (none of ours) refuse to be read.
    return []
  }
}

// A rule and every rule nested in it (@layer, @media, and, since CSS
// nesting, style rules too: a style rule has cssRules of its own, so it
// is kept as well as walked into).
const flatten = (rule) => [rule, ...(rule.cssRules ? [...rule.cssRules].flatMap(flatten) : [])]

// Every custom property starting with `prefix` that the loaded
// stylesheets define, once each, in the order the stylesheets declare
// them.
export const customProperties = (prefix) => [
  ...new Set(
    [...document.styleSheets]
      .flatMap(rulesOf)
      .flatMap(flatten)
      .flatMap((rule) => (rule.style ? [...rule.style] : []))
      .filter((name) => name.startsWith(prefix))
  )
]

// A raw palette step: --yo-<scale>-<step>, for example --yo-gray-50.
const SCALE_STEP = /^--yo-([a-z]+)-(\d+)$/

// The theme's raw palette, grouped by scale: [['gray', ['--yo-gray-50', …]], …].
export const paletteScales = () => {
  const scales = new Map()
  for (const name of customProperties('--yo-')) {
    const match = name.match(SCALE_STEP)
    if (!match) continue
    if (!scales.has(match[1])) scales.set(match[1], [])
    scales.get(match[1]).push(name)
  }
  return [...scales]
}

// The theme's semantic colour tokens: everything under --yo- that is
// not a palette step, a font or an image.
export const semanticColors = () =>
  customProperties('--yo-').filter(
    (name) => !SCALE_STEP.test(name) && !name.startsWith('--yo-font-') && !name.endsWith('-image')
  )

export const fontTokens = () => customProperties('--yo-font-')

// The theme's image tokens (the checkbox tick and dash): images, not
// colours, so they get a row of their own on the Colors page.
export const imageTokens = () => customProperties('--yo-').filter((name) => name.endsWith('-image'))

const hex = (channel) => Math.round(Number(channel)).toString(16).padStart(2, '0')

// rgb(250, 249, 247) → #FAF9F7; anything else (with transparency, or a
// colour space other than sRGB) is shown as the browser gives it.
export const toHex = (color) => {
  const match = color.match(/^rgb\((\d+(?:\.\d+)?),?\s*(\d+(?:\.\d+)?),?\s*(\d+(?:\.\d+)?)\)$/)
  return match ? `#${hex(match[1])}${hex(match[2])}${hex(match[3])}`.toUpperCase() : color
}

// A computed value made readable: Tailwind's empty shadow layers
// (transparent, no offset) dropped and every rgb() colour as hex.
export const tidy = (value) =>
  value
    .replace(/rgba\(0, 0, 0, 0\) 0px 0px 0px 0px,\s*/g, '')
    .replace(/rgb\([^)]*\)/g, toHex)

// Fills every [data-value="<css property>"] inside `root` with the
// computed value of that property on its [data-probe] sibling.
//
// Values depend on the appearance, which the toolbar changes without
// re-rendering the story (it sets data-appearance on <html>) and which
// "browser" takes from the computer's setting. So they are filled once
// Storybook has attached the story, and again whenever either changes,
// until the story is removed from the page.
export const showComputedValues = (root, format = (value) => value) => {
  const fill = () => {
    for (const output of root.querySelectorAll('[data-value]')) {
      const probe = output.closest('[data-sample]').querySelector('[data-probe]')
      output.textContent = format(window.getComputedStyle(probe).getPropertyValue(output.dataset.value).trim())
    }
  }

  const scheme = window.matchMedia('(prefers-color-scheme: dark)')
  const observer = new window.MutationObserver(() => refresh())
  const refresh = () => {
    if (root.isConnected) return fill()
    observer.disconnect()
    scheme.removeEventListener('change', refresh)
  }

  window.requestAnimationFrame(() => {
    fill()
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-appearance', 'data-theme'] })
    scheme.addEventListener('change', refresh)
  })
  return root
}

// Turns an HTML string into the element a story renders.
export const element = (html) => {
  const template = document.createElement('template')
  template.innerHTML = html.trim()
  return template.content.firstElementChild
}

// The page every Foundations story is drawn on: the theme's own page
// colour and ink, so the toolbar's Appearance switch restyles it.
export const page = (title, intro, body) => `
  <div class="tw:min-h-screen tw:box-border tw:p-8 tw:flex tw:flex-col tw:gap-8 tw:bg-page tw:text-ink tw:font-ui">
    <header class="tw:flex tw:flex-col tw:gap-2">
      <p class="tw:text-xs tw:uppercase tw:tracking-widest tw:text-hint">Foundations</p>
      <h1 class="tw:font-content tw:text-4xl tw:font-semibold">${title}</h1>
      <p class="tw:max-w-[720px] tw:text-base tw:text-ink-muted">${intro}</p>
    </header>
    ${body}
  </div>
`

export const section = (title, body) => `
  <section class="tw:flex tw:flex-col tw:gap-4">
    <h2 class="tw:font-content tw:text-2xl tw:font-semibold tw:border-t tw:border-edge tw:pt-3">${title}</h2>
    ${body}
  </section>
`
