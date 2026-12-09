import { html, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { SkeletonController } from './skeleton_controller.js'
import { SpinnerController } from './spinner_controller.js'

export default { title: 'Common/Skeleton', parameters: { layout: 'fullscreen' } }

// A skeleton's width is a share of its container, so each example gets one.
const sized = (content) => html`<div class="tw:flex tw:w-64 tw:max-w-full tw:flex-col tw:gap-1.5">${content}</div>`

const title = (width = '60%') => SkeletonController.render({ variant: 'title', values: { width } })
const text = (width = '70%') => SkeletonController.render({ variant: 'text', values: { width } })
const cover = () => SkeletonController.render({ values: { width: '52px', height: '68px' } })

// Plain markup stands in for List (#56), which draws these rows itself and
// sets aria-busy while it loads. The view's status region says what is
// loading, once for the whole list.
const ROW_WIDTHS = [['60%', '70%', '45%'], ['48%', '64%', '38%'], ['66%', '58%', '42%'], ['52%', '72%', '30%']]
const loadingRows = () => html`
  <div class="tw:w-72 tw:max-w-full">
    <p role="status" class="tw:sr-only">Loading downloads</p>
    <ul aria-busy="true" aria-label="Downloads" class="tw:m-0 tw:list-none tw:border tw:border-line tw:bg-surface tw:p-0">
      ${ROW_WIDTHS.map(([titleWidth, ...lines]) => html`
        <li class="tw:flex tw:flex-col tw:gap-1.5 tw:border-b tw:border-line tw:px-3 tw:py-2.5 tw:last:border-b-0">
          ${title(titleWidth)}${lines.map(width => text(width))}
        </li>`)}
    </ul>
  </div>`

// As on Fn03: the cover, a title and two lines, with the words and a
// Spinner that say what is happening.
const documentPreview = () => html`
  <div class="tw:flex tw:w-64 tw:max-w-full tw:flex-col tw:gap-3 tw:border tw:border-line tw:bg-surface tw:p-3">
    <div class="tw:flex tw:gap-3">
      ${cover()}
      <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5 tw:pt-1">${title('80%')}${text('90%')}${text('55%')}</div>
    </div>
    <p class="tw:m-0 tw:inline-flex tw:items-center tw:gap-2 tw:text-sm">${SpinnerController.render()}<span>Reading the document…</span></p>
  </div>`

const variants = () => examples(
  example('Title · 16px high', sized(title())),
  example('Text · 12px high', sized(text())),
  example('Box · 52 × 68px, a cover', cover()))

export const Overview = {
  render: () => showcase(
    section({
      title: 'Skeleton',
      description: 'A flat block in the sunk colour that stands in for content while it loads. It blinks between two tones, like an e-ink refresh, then rests.'
    },
    appearances(() => [
      group('Variants', variants()),
      group('In use', examples(
        example('Document preview, beside a Spinner', documentPreview())))])))
}

// A height is only for a box: the control is hidden for the lines and the
// value is left out, as a caller would.
const base = playground(SkeletonController, { args: { width: '60%' }, argTypes: { height: { if: { arg: 'variant', eq: 'box' } } } })
export const Playground = {
  ...base,
  render: ({ height, ...args }) => base.render(args.variant === 'box' ? { ...args, height } : args)
}

export const Variants = {
  render: () => showcase(
    section({
      title: 'Variants',
      description: 'A line of a title or of text has its own height and takes a width; a box takes both, for a cover or any other block.'
    },
    variants()))
}

export const LoadingRows = {
  render: () => showcase(
    section({
      title: 'Loading rows',
      description: 'Four rows stand in for a list while it loads. The list is busy and one status says what is loading; each block stays silent.'
    },
    examples(example('A list of downloads, loading', loadingRows()))))
}

export const DocumentPreview = {
  render: () => showcase(
    section({
      title: 'Document preview',
      description: 'While YoLeo reads a link, the cover, the title and two lines hold their place, and the words say what is happening.'
    },
    examples(example('Reading a link', documentPreview()))))
}

/**
 * The blink only shows when a skeleton appears, so the button places new
 * ones each time it is pressed.
 */
export const StopsBlinking = {
  render: () => {
    const area = document.createElement('div')
    const start = () => {
      const blocks = document.createElement('div')
      render(column(
        example('Blinks three times (4.8 s), then rests in the full tone', sized([title(), text(), text('45%')])),
        // The look with prefers-reduced-motion: reduce, shown here by switching the blink off.
        example('With reduced motion · never blinks', sized([
          SkeletonController.render({ variant: 'title', classes: { 'tw:animate-yo-blink': false }, values: { width: '60%' } }),
          SkeletonController.render({ variant: 'text', classes: { 'tw:animate-yo-blink': false }, values: { width: '70%' } })]))), blocks)
      area.replaceChildren(blocks)
    }
    start()
    return showcase(
      section({
        title: 'Stops blinking',
        description: 'It stops within five seconds, so it needs no pause control, and stays still for anyone who asks for less motion. A longer wait is told in words. Press the button to watch it again.'
      },
      html`<button type="button" class="tw:self-start tw:border tw:border-edge tw:bg-surface tw:px-3 tw:py-1 tw:text-sm tw:text-ink"
        @click=${start}>Show new skeletons</button>`,
      area))
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(
    section({
      title: 'Dark',
      description: 'The sunk colour of the dark appearance, on the page and on a surface.'
    },
    examples(
      example('On the page', sized([title(), text(), text('45%')])),
      example('On a surface', html`<div class="tw:border tw:border-line tw:bg-surface tw:p-3">${sized([title(), text(), text('45%')])}</div>`),
      example('Document preview', documentPreview()))))
}
