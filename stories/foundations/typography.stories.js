import { element, fontTokens, page, section, showComputedValues } from './tokens.js'

export default {
  title: 'Foundations/Typography',
  parameters: { layout: 'fullscreen' }
}

const ROLES = {
  '--yo-font-content': 'Content: titles, document names, metadata values',
  '--yo-font-ui': 'Interface: buttons, labels, inputs, menus'
}

// Class names are written out in full so Tailwind's content scanner
// generates every step of the scale.
const TEXT_SCALE = [
  ['xs', 'tw:text-xs'],
  ['sm', 'tw:text-sm'],
  ['base', 'tw:text-base'],
  ['lg', 'tw:text-lg'],
  ['xl', 'tw:text-xl'],
  ['2xl', 'tw:text-2xl'],
  ['3xl', 'tw:text-3xl'],
  ['4xl', 'tw:text-4xl'],
  ['5xl', 'tw:text-5xl'],
  ['display', 'tw:text-display']
]

const WEIGHTS = [
  ['400', 'tw:font-normal'],
  ['500', 'tw:font-medium'],
  ['600', 'tw:font-semibold']
]

const family = (token) => `
  <div data-sample class="tw:flex tw:flex-col tw:gap-3 tw:p-6 tw:bg-surface tw:border tw:border-line">
    <div class="tw:flex tw:flex-wrap tw:items-baseline tw:justify-between tw:gap-2">
      <code class="tw:text-sm">${token.replace('--yo-', '')}</code>
      <span class="tw:text-sm tw:text-ink-muted">${ROLES[token] ?? ''}</span>
    </div>
    <p data-probe class="tw:text-3xl" style="font-family: var(${token})">Attention Is All You Need</p>
    ${WEIGHTS.map(([weight, utility]) => `
      <p class="tw:text-lg ${utility}" style="font-family: var(${token})">${weight} · Send to reMarkable, 2.2 MB, /YoLeo/Papers</p>
    `).join('')}
    <code class="tw:text-xs tw:text-hint" data-value="font-family"></code>
  </div>
`

// On a narrow screen the name and size share a line and the specimen
// takes the next one, full width; from sm up all three share a row.
// The specimen wraps rather than being cut off.
const step = ([name, utility]) => `
  <div data-sample class="tw:grid tw:grid-cols-[64px_minmax(0,1fr)] tw:sm:grid-cols-[64px_120px_minmax(0,1fr)] tw:items-baseline tw:gap-x-4 tw:gap-y-1 tw:py-2 tw:border-b tw:border-line">
    <code class="tw:text-sm">${name}</code>
    <code class="tw:text-xs tw:text-hint"><span data-value="font-size"></span> / <span data-value="line-height"></span></code>
    <p data-probe class="${utility} tw:col-span-2 tw:sm:col-span-1">The quick brown fox</p>
  </div>
`

export const Families = {
  render: () => showComputedValues(element(page(
    'Typography',
    'Two families, each with one job. Both are variable fonts bundled with the extension.',
    section('Families', `<div class="tw:grid tw:grid-cols-1 tw:md:grid-cols-2 tw:gap-4">${fontTokens().map(family).join('')}</div>`)
  )))
}

export const TextScale = {
  render: () => showComputedValues(element(page(
    'Text scale',
    'Ten sizes from 12 to 52 px, each with its own line height; display is the website’s landing headline. The same for every theme.',
    section('Scale', `<div class="tw:font-content">${TEXT_SCALE.map(step).join('')}</div>`)
  )))
}
