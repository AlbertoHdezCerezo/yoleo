import { BaseComponent, html } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { pathTo } from '../lib/paths.js'
import { DisclosureGroupComponent } from './disclosure_group_component.js'

/** YoLeo's source code. */
const SOURCE_CODE_URL = 'https://github.com/AlbertoHdezCerezo/yoleo'

/** The story's post in the Bitácora: a placeholder until the Bitácora's posts exist (#395). */
const STORY_PATH = 'bitacora/why-yoleo/'

const NEW_TAB = '(opens in a new tab)'

/** A block: its heading on the left half, its content on the right, one above the other on phones. */
const BLOCK = `${CONTAINER} tw:grid tw:grid-cols-1 tw:md:grid-cols-2 tw:gap-x-16 tw:gap-y-8`

const sourceCodeLink = (words) => LinkComponent.render({
  attributes: { href: SOURCE_CODE_URL },
  values: { external: true, externalHint: NEW_TAB },
  slots: { default: words }
})

const answer = (words) => TextComponent.render({ tag: 'p', size: 'large', tone: 'muted', classes: 'tw:max-w-160', slots: { default: words } })

/**
 * The questions a visitor has before installing, in the order they are asked. Each answer is a function: its links
 * are components, which render only once registered and get a new id each time.
 */
const QUESTIONS = [
  {
    summary: 'What is YoLeo?',
    answer: () => 'A browser extension for Chrome, Firefox and Edge that sends documents you find on the web to your reMarkable in two clicks.'
  },
  {
    summary: 'Is it made by reMarkable?',
    answer: () => 'No. YoLeo is an independent project, not made by, endorsed by or affiliated with reMarkable AS. ' +
      'It works with your reMarkable account the way reMarkable’s own web app does.'
  },
  {
    summary: 'Where does my data go?',
    answer: () => 'Nowhere but your reMarkable. YoLeo has no server and no account; its settings and your pairing stay in your browser. ' +
      'YoLeo keeps no data about you on any server, so there is nothing to retrieve: removing the extension removes it all.'
  },
  {
    summary: 'Is it free?',
    answer: () => html`Yes, under the PolyForm Noncommercial licence. The code is ${sourceCodeLink('on GitHub')}.`
  },
  {
    summary: 'Who makes it?',
    answer: () => html`One developer who reads a lot on paper. Notes on how it is made are in the ${LinkComponent.render({
      attributes: { href: pathTo('bitacora/') },
      slots: { default: 'Bitácora' }
    })}.`
  }
]

/** The story, a paragraph each. */
const STORY = [
  'Most of what we read on a reMarkable starts on the web: a paper linked from a reading list, a report on a company page, ' +
    'a chapter a friend sent. Getting it there used to mean downloading the file, finding it again, opening the reMarkable ' +
    'app and dragging it in. YoLeo turns that into two clicks, made where you found the document.',
  'It is a personal project, built in the open by one developer who reads a lot on paper. It is free to use under the ' +
    'PolyForm Noncommercial licence, and the code is on GitHub.',
  'YoLeo talks to the reMarkable cloud the way reMarkable’s own web app does. Your pairing stays in your browser; documents ' +
    'go from the website to your reMarkable and nowhere else. There is no YoLeo account and no YoLeo server.'
]

/** An eyebrow in muted ink: the hint colour falls short of 4.5:1 on the sunk background. */
const eyebrow = (args) => EyebrowComponent.render({ tag: 'p', classes: { 'tw:text-hint': false, 'tw:text-ink-muted': true }, ...args })

/** The section's headings: 36px, 30px on phones. */
const heading = (words) => HeadingComponent.render({
  size: 'display',
  classes: { 'tw:text-4xl': false, 'tw:max-md:text-3xl tw:md:text-4xl': true },
  slots: { default: words }
})

/**
 * The landing page's About: the questions a visitor has before installing
 * (what YoLeo is, that reMarkable doesn't make it (CP-3), where their data
 * goes, that it is free (CP-1), who makes it), one open at a time, and then
 * the story of why it exists, with links to its post in the Bitácora and to
 * the source code. Each block puts its heading on the left half and its
 * content on the right, and stacks them on phones. The page gives it the id
 * the header's About link leads to.
 *
 * @example
 * Webpage.About.render({ id: 'about' })
 */
export class AboutComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes('tw:bg-sunk tw:border-y tw:border-line')
    // The eyebrow's id is built from the element's id: the caller's or the generated one.
    this.aria({ labelledby: ({ id }) => `${id}-eyebrow` })
  }

  static template () {
    return html`
      <div class="${BLOCK} tw:pt-20 tw:pb-16 tw:border-b tw:border-line">
        <div class="tw:flex tw:flex-col tw:gap-2">
          ${eyebrow({ id: `${this.id}-eyebrow`, slots: { default: 'About the project' } })}
          ${heading('Questions people ask.')}
          ${TextComponent.render({ tag: 'p', font: 'ui', size: 'large', tone: 'muted', classes: { 'tw:mt-2': true }, slots: { default: 'Short answers first; the story follows below.' } })}
        </div>
        ${DisclosureGroupComponent.render({
          values: { opened: 0 },
          slots: { items: QUESTIONS.map((question) => ({ slots: { summary: question.summary, default: answer(question.answer()) } })) }
        })}
      </div>
      <div class="${BLOCK} tw:pt-16 tw:pb-20">
        <div class="tw:flex tw:flex-col tw:gap-2">
          ${eyebrow({ slots: { default: 'The story' } })}
          ${heading('Why a small extension for a paper tablet.')}
        </div>
        <div class="tw:flex tw:flex-col tw:gap-5">
          ${STORY.map((words) => TextComponent.render({ tag: 'p', size: 'large', slots: { default: words } }))}
          ${TextComponent.render({
            tag: 'p',
            font: 'ui',
            tone: 'muted',
            slots: { default: 'YoLeo is not an official reMarkable product and is not affiliated with reMarkable AS.' }
          })}
          <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-5 tw:gap-y-3">
            ${ButtonComponent.render({ tag: 'a', attributes: { href: pathTo(STORY_PATH) }, slots: { default: 'Read the story' } })}
            ${LinkComponent.render({
              variant: 'action',
              classes: { 'tw:font-semibold': false, 'tw:text-sm': true },
              attributes: { href: SOURCE_CODE_URL },
              values: { external: true, externalHint: NEW_TAB },
              slots: { default: 'Source code on GitHub', trailingVisual: { values: { name: 'external' } } }
            })}
          </div>
        </div>
      </div>`
  }
}
