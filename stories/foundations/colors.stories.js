import { element, imageTokens, page, paletteScales, section, semanticColors, showComputedValues, toHex } from './tokens.js'

export default {
  title: 'Foundations/Colors',
  parameters: { layout: 'fullscreen' }
}

// Semantic tokens by role, in the order the theme defines them. A token
// no role claims still shows, under "Other", so nothing the theme
// defines is hidden.
const ROLES = [
  ['Surfaces', ['page', 'surface', 'sunk', 'track', 'band']],
  ['Text', ['ink', 'ink-muted', 'hint', 'on-ink']],
  ['Borders and shadow', ['line', 'edge', 'shadow']],
  ['States', ['success', 'success-tint', 'success-on', 'attention', 'attention-tint', 'attention-on', 'danger', 'danger-tint', 'danger-on']],
  ['Focus', ['focus']]
]

const byRole = (tokens) => {
  const groups = ROLES.map(([role, names]) => [role, tokens.filter((token) => names.includes(token.replace('--yo-', '')))])
  const claimed = groups.flatMap(([, members]) => members)
  return [...groups, ['Other', tokens.filter((token) => !claimed.includes(token))]]
    .filter(([, members]) => members.length > 0)
}

const swatch = (token) => `
  <div data-sample class="tw:flex tw:items-center tw:gap-3">
    <span data-probe class="tw:block tw:size-10 tw:shrink-0 tw:border tw:border-line" style="background-color: var(${token})"></span>
    <span class="tw:flex tw:flex-col">
      <code class="tw:text-sm">${token.replace('--yo-', '')}</code>
      <code class="tw:text-xs tw:text-hint" data-value="background-color"></code>
    </span>
  </div>
`

// A mark drawn the way the checkbox draws it: the image on an ink
// square. It is an image, so there is no colour value to print.
const mark = (token) => `
  <div class="tw:flex tw:items-center tw:gap-3">
    <span class="tw:block tw:size-10 tw:shrink-0 tw:bg-ink tw:bg-center tw:bg-no-repeat tw:bg-contain" style="background-image: var(${token})"></span>
    <code class="tw:text-sm">${token.replace('--yo-', '')}</code>
  </div>
`

const scaleRow = ([scale, steps]) => `
  <div class="tw:flex tw:flex-col tw:gap-2">
    <h3 class="tw:text-sm tw:font-semibold tw:capitalize">${scale}</h3>
    <div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] tw:gap-2">
      ${steps.map((step) => `
        <div data-sample class="tw:flex tw:flex-col tw:gap-1">
          <span data-probe class="tw:block tw:h-12 tw:border tw:border-line" style="background-color: var(${step})"></span>
          <code class="tw:text-xs">${step.replace(`--yo-${scale}-`, '')}</code>
          <code class="tw:text-xs tw:text-hint" data-value="background-color"></code>
        </div>
      `).join('')}
    </div>
  </div>
`

const appearancePanel = (appearance) => `
  <div data-appearance="${appearance}" class="tw:flex tw:flex-col tw:gap-6 tw:p-6 tw:bg-page tw:text-ink">
    <h3 class="tw:font-content tw:text-xl tw:font-semibold tw:capitalize">${appearance}</h3>
    ${byRole(semanticColors()).map(([role, tokens]) => `
      <div class="tw:flex tw:flex-col tw:gap-3">
        <h4 class="tw:text-xs tw:uppercase tw:tracking-widest tw:text-hint">${role}</h4>
        ${tokens.map(swatch).join('')}
      </div>
    `).join('')}
    <div class="tw:flex tw:flex-col tw:gap-3">
      <h4 class="tw:text-xs tw:uppercase tw:tracking-widest tw:text-hint">Checkbox marks</h4>
      ${imageTokens().map(mark).join('')}
    </div>
  </div>
`

export const SemanticTokens = {
  render: () => showComputedValues(element(page(
    'Colors',
    'Components only use these semantic tokens. Each has a light and a dark value; the two panels below are pinned to one appearance each, whatever the toolbar says.',
    section('Semantic tokens', `
      <div class="tw:grid tw:grid-cols-1 tw:md:grid-cols-2 tw:border tw:border-edge">
        ${appearancePanel('light')}
        ${appearancePanel('dark')}
      </div>
    `)
  )), toHex)
}

export const Palette = {
  render: () => showComputedValues(element(page(
    'Palette',
    'The raw scales are private to the theme: they only feed the semantic tokens, and no component uses them directly.',
    section('Scales', paletteScales().map(scaleRow).join(''))
  )), toHex)
}
