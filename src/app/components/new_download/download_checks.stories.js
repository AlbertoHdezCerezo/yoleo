import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { FormControlComponent } from '../../../lib/ui_framework/components/form_control_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { DownloadCheckComponent } from './download_check_component.js'
import { DownloadChecksComponent } from './download_checks_component.js'

export default { title: 'NewDownload/DownloadChecks', parameters: { layout: 'fullscreen' } }

const LABEL = 'Things to check'

// Each kind of check, with the words of its board. The sentences with a link are getters, so each box renders a
// Link of its own.
const CHECKS = {
  webPage: {
    slots: {
      title: 'This link opens a web page, not a document',
      default: 'YoLeo sends PDF and EPUB files. Open the page and look for a link to the document itself.'
    }
  },
  format: {
    slots: {
      title: 'YoLeo can’t send this format yet',
      get default () {
        return html`It sends PDF and EPUB; this is a Word document (DOCX). ${LinkComponent.render({ attributes: { href: '#support' }, slots: { default: 'Ask for this format' } })}`
      }
    }
  },
  couldNotRead: {
    tone: 'danger',
    slots: { title: 'Couldn’t read the document', default: 'The website answered “not found” (404). Check the link, or try again later.' }
  },
  offline: {
    tone: 'danger',
    slots: { title: 'No internet connection', default: 'YoLeo couldn’t reach arxiv.org. Check your connection, then try again.' }
  },
  sentBefore: {
    slots: { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' }
  },
  tooLarge: {
    tone: 'danger',
    slots: {
      title: 'Larger than your limit for arxiv.org',
      get default () {
        return html`48 MB; the limit is 20 MB. ${LinkComponent.render({ attributes: { href: '#configurations' }, slots: { default: 'Change it in Configurations' } })}`
      }
    }
  }
}

const LONG_WORDS = {
  tone: 'danger',
  slots: {
    title: 'Larger than your limit for proceedings.internationalconferenceonmachinelearning.org',
    default: 'On 12 November 2026, to /YoLeo/AttentionIsAllYouNeedVaswaniEtAl2017Transformers.'
  }
}

// The form's content column on each surface (the boards' pane minus the rail and the form's padding), capped by the
// viewport: an example's figure is as wide as its content, so a percentage can't shrink it.
const WIDTHS = {
  popup: 'tw:w-[min(344px,calc(100vw-7rem))]',
  sidePanel: 'tw:w-[min(264px,calc(100vw-7rem))]',
  manager: 'tw:w-[min(440px,calc(100vw-7rem))]',
  widget: 'tw:w-[min(360px,calc(100vw-7rem))]'
}

/**
 * @param {string} width one of WIDTHS
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class=${width}>${content}</div>`

/**
 * @param {...object} checks DownloadCheck options, in the order the view gives
 * @returns {import('lit-html').TemplateResult}
 */
const checks = (...items) => DownloadChecksComponent.render({ values: { label: LABEL }, slots: { checks: items } })

const overview = () => html`
  ${group('One check', examples(example('Fn15 · sent before', box(WIDTHS.popup, checks(CHECKS.sentBefore)))))}
  ${group('Several', examples(example('Fn17 · the blocking one first', box(WIDTHS.popup, checks(CHECKS.tooLarge, CHECKS.sentBefore)))))}
  ${group('A blocking one', examples(example('Fn13 · couldn’t read the document', box(WIDTHS.popup, checks(CHECKS.couldNotRead)))))}`

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadChecks',
    description: 'What YoLeo found after reading the link, one line per check: an icon in its tone, a short title and one ' +
      'sentence. Attention is something to know before sending; danger blocks it. Screen readers announce the box when it appears.'
  }, appearances(overview)))
}

export const Playground = playground(DownloadChecksComponent, {
  args: { label: LABEL, slots: { checks: [CHECKS.couldNotRead, CHECKS.sentBefore] } },
  frame: component => box(WIDTHS.manager, component)
})

export const CheckPlayground = playground(DownloadCheckComponent, {
  args: { slots: CHECKS.sentBefore.slots },
  // A check is a list item: it sits in the box's list.
  frame: component => box(WIDTHS.manager, html`<ul class="tw:m-0 tw:list-none tw:border tw:border-line tw:bg-surface tw:p-0">${component}</ul>`)
})

export const Checks = {
  render: () => showcase(section({
    title: 'Checks',
    description: 'Each kind of check, with the words of its board. The tone is the view’s choice: danger when the check ' +
      'blocks sending. The title always says what is wrong, so the colour is never the only cue.'
  }, appearances(() => column(
    example('Fn11 · a web page, not a document · attention', box(WIDTHS.manager, checks(CHECKS.webPage))),
    example('Fn12 · a format the tablet doesn’t take · attention, with a link', box(WIDTHS.manager, checks(CHECKS.format))),
    example('Fn13 · couldn’t read the document · danger', box(WIDTHS.manager, checks(CHECKS.couldNotRead))),
    example('Fn14 · no internet connection · danger', box(WIDTHS.manager, checks(CHECKS.offline))),
    example('Fn15 · sent before · attention', box(WIDTHS.manager, checks(CHECKS.sentBefore))),
    example('Fn16 · larger than the limit · danger, with a link', box(WIDTHS.manager, checks(CHECKS.tooLarge)))))),
  section({
    title: 'Long words',
    description: 'Folder paths and host names come from the caller and may have no place to break: they break inside the ' +
      'word rather than running out of the box.'
  }, examples(example('Side panel, 264px', box(WIDTHS.sidePanel, checks(LONG_WORDS, CHECKS.sentBefore))))))
}

// Plain markup stands in for the form around the box: DownloadForm, the folder picker (#207) and the widget card
// come with their own tickets. The name field and the button are the real FormControl and Button.

/**
 * The fields of New download, the box, then the form's button.
 *
 * @param {object} options
 * @param {object[]} options.items the checks
 * @param {object} options.button the Button's options
 * @returns {import('lit-html').TemplateResult}
 */
const form = ({ items, button }) => html`
  <div class="tw:flex tw:flex-col tw:gap-7">
    <div class="tw:flex tw:flex-col tw:gap-2">
      ${FormControlComponent.render({
        layout: 'horizontal',
        labelWidth: 'narrow',
        slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: 'Attention Is All You Need' } } }
      })}
      <div class="tw:flex tw:items-center tw:gap-2">
        <span class="tw:w-12 tw:shrink-0 tw:text-xs tw:font-semibold tw:text-ink-muted">Folder</span>
        <span class="tw:min-w-0 tw:flex-1 tw:truncate tw:px-2 tw:font-content tw:text-sm">/YoLeo</span>
      </div>
    </div>
    ${DownloadChecksComponent.render({ values: { label: LABEL }, slots: { checks: items } })}
    ${ButtonComponent.render({ block: true, ...button })}
  </div>`

const DOWNLOAD_AGAIN = { variant: 'primary', slots: { default: 'Download again', leadingVisual: { values: { name: 'download' } } } }
const TRY_AGAIN = { slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } } }

/**
 * The widget's card: the same box and button, without the fields.
 *
 * @param {object} options
 * @param {object[]} options.items the checks
 * @param {object} options.button the Button's options
 * @returns {import('lit-html').TemplateResult}
 */
const widgetCard = ({ items, button }) => html`
  <div class="tw:border tw:border-edge tw:bg-surface tw:shadow-hard">
    <div class="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-line tw:px-4 tw:py-2.5">
      <span class="tw:font-content tw:text-[13px] tw:font-semibold">YoLeo</span>
      <span class="tw:text-[11px] tw:text-ink-muted">Send to reMarkable</span>
    </div>
    <div class="tw:flex tw:flex-col tw:gap-4 tw:p-4">
      ${DownloadChecksComponent.render({ values: { label: LABEL }, slots: { checks: items } })}
      ${ButtonComponent.render({ block: true, ...button })}
    </div>
  </div>`

export const InTheForm = {
  name: 'In the form',
  render: () => showcase(section({
    title: 'In the form',
    description: 'Under the fields of New download, at the popup, side panel and Manager widths, and in the widget’s card. ' +
      'The button under the box is the form’s: Download again when the document was sent before, Try again when it couldn’t be read.'
  }, examples(
    example('Fn15 · popup, 344px', box(WIDTHS.popup, form({ items: [CHECKS.sentBefore], button: DOWNLOAD_AGAIN }))),
    example('Sx12 · side panel, 264px', box(WIDTHS.sidePanel, form({ items: [CHECKS.couldNotRead], button: TRY_AGAIN }))),
    example('Mx16 · Manager, 440px', box(WIDTHS.manager, form({
      items: [CHECKS.tooLarge, CHECKS.sentBefore],
      button: { ...DOWNLOAD_AGAIN, inactive: true }
    }))),
    example('Wx12 · widget, 360px', box(WIDTHS.widget, widgetCard({
      items: [{ ...CHECKS.tooLarge, slots: { ...CHECKS.tooLarge.slots, title: 'Larger than your limit for journal.example.org' } }, CHECKS.sentBefore],
      button: { ...DOWNLOAD_AGAIN, inactive: true }
    }))))))
}
