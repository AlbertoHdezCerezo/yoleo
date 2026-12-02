import { element, page, section, showComputedValues, tidy } from './tokens.js'

export default {
  title: 'Foundations/Borders, shadows and motion',
  parameters: { layout: 'fullscreen' }
}

// Class names are written out in full so Tailwind's content scanner
// generates each of them.
const SHADOWS = [
  ['hard', 'tw:shadow-hard', 'cards, raised buttons'],
  ['hard-sm', 'tw:shadow-hard-sm', 'small controls'],
  ['hard-press', 'tw:shadow-hard-press', 'a pressed button'],
  ['hard-press-sm', 'tw:shadow-hard-press-sm', 'a pressed small control']
]

const sample = (name, note, probe, property) => `
  <div data-sample class="tw:flex tw:flex-col tw:gap-3">
    ${probe}
    <code class="tw:text-sm">${name}</code>
    <span class="tw:text-sm tw:text-ink-muted">${note}</span>
    <code class="tw:text-xs tw:text-hint" data-value="${property}"></code>
  </div>
`

const box = (classes) => `<div data-probe class="tw:h-20 tw:bg-surface ${classes}"></div>`

const borders = () => `
  <div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] tw:gap-8">
    ${sample('edge', '1 px ink outline: controls, focus of attention', box('tw:border tw:border-edge'), 'border-top-color')}
    ${sample('line', '1 px quiet line: containers and dividers', box('tw:border tw:border-line'), 'border-top-color')}
    ${sample('focus', 'the focus ring, a token of its own', box('tw:border tw:border-line tw:outline-2 tw:outline-offset-2 tw:outline-focus'), 'outline-color')}
    ${sample('radius', 'no rounded corners, anywhere', box('tw:border tw:border-edge'), 'border-top-left-radius')}
  </div>
`

const shadows = () => `
  <div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] tw:gap-8">
    ${SHADOWS.map(([name, utility, note]) => sample(name, note, box(`tw:border tw:border-edge ${utility}`), 'box-shadow')).join('')}
  </div>
`

const motion = () => `
  <div class="tw:grid tw:grid-cols-[repeat(auto-fill,minmax(240px,1fr))] tw:gap-8">
    ${sample(
      'yo-indeterminate',
      'progress whose end is unknown',
      '<div class="tw:h-1 tw:overflow-hidden tw:bg-track"><div data-probe class="tw:h-full tw:w-2/5 tw:bg-ink tw:animate-yo-indeterminate"></div></div>',
      'animation'
    )}
    ${sample(
      'yo-blink',
      'something is waiting: a queued download',
      '<div data-probe class="tw:size-3 tw:bg-attention tw:animate-yo-blink"></div>',
      'animation'
    )}
  </div>
`

export const BordersShadowsAndMotion = {
  name: 'Borders, shadows and motion',
  render: () => showComputedValues(element(page(
    'Borders, shadows and motion',
    'Square corners, solid 1 px lines and hard offset shadows with no blur. Pressed controls step down to the smaller shadow.',
    [
      section('Borders', borders()),
      section('Shadows', shadows()),
      section('Motion', motion())
    ].join('')
  )), tidy)
}
