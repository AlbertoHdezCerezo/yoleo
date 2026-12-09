import { html } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../../.storybook/showcase.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { LinkMarkComponent } from './link_mark_component.js'
import { WidgetCardComponent } from './widget_card_component.js'

export default { title: 'NewDownload/WidgetCard', parameters: { layout: 'fullscreen' } }

const HEADER = { label: 'YoLeo', title: 'Send to reMarkable', menuLabel: 'More', closeLabel: 'Close' }
const MENU = {
  slots: {
    groups: [
      { slots: { items: [{ slots: { default: 'Hide marks on this site' } }, { slots: { default: 'Hide marks everywhere' } }] } },
      { slots: { items: [{ slots: { default: 'Open YoLeo' } }] } }
    ]
  }
}

const TITLE = 'Attention Is All You Need'
const SITE = 'arxiv.org'
const LONG_TITLE = 'Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks: A Comprehensive Survey of ' +
  'Dense Retrievers, Sequence-to-Sequence Generators and Their Joint Fine-Tuning'
const LONG_SITE = 'proceedings.neurips.cc.example-mirror.org'
const NOT_CONNECTED = 'Not connected to the reMarkable cloud: YoLeo sends it when it’s back.'
const KEEP_READING = 'You can keep reading: YoLeo carries on and tells you when it’s on your reMarkable.'

/** @returns {PickerFolder[]} My files › Books, Papers, YoLeo › Papers, all listed, so nothing waits for a view */
const folders = () => [new PickerFolder({
  id: 'root',
  name: 'My files',
  path: '/',
  children: [
    new PickerFolder({ id: 'books', name: 'Books', path: '/Books', children: [] }),
    new PickerFolder({ id: 'papers', name: 'Papers', path: '/Papers', children: [] }),
    new PickerFolder({
      id: 'yoleo',
      name: 'YoLeo',
      path: '/YoLeo',
      children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
    })
  ]
})]

const preview = ({ title = TITLE, site = SITE } = {}) => ({
  values: { title, facts: ['PDF', '2.2 MB', '15 pages'], site, readingLabel: 'Reading the document…' }
})

/** The Name row: the name editable in place, with the message the view passes while it is empty (Wx09). */
const nameField = (name = TITLE) => ({
  layout: 'horizontal',
  labelWidth: 'narrow',
  invalid: name === '',
  values: name === '' ? { touched: true } : {},
  slots: {
    label: 'Name',
    textInput: { variant: 'inPlace', values: { value: name } },
    validation: name === '' ? { variant: 'danger', slots: { default: 'Give the document a name.' } } : null
  }
})

/** The Folder row: the folder picker's button, /YoLeo or another folder. */
const folderField = ({ id = 'yoleo', path = '/YoLeo' } = {}) => ({
  layout: 'horizontal',
  labelWidth: 'narrow',
  slots: {
    label: 'Folder',
    folderPicker: {
      values: { path, selectedId: id, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: folders() },
      slots: { hint: 'Only folders are listed, never your documents.' }
    }
  }
})

/** The two folder flags (Wx08), the first one checked. */
const flags = (site = SITE) => ({
  slots: {
    checkboxes: [
      { values: { checked: true }, slots: { default: `Always use this folder for ${site}` } },
      { slots: { default: 'Make it the default folder' } }
    ]
  }
})

// The checks, with the words of their boards. The sentence with a link is a getter, so each card renders a Link of its own.
const SENT_BEFORE = { slots: { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' } }
const TOO_LARGE = {
  tone: 'danger',
  slots: {
    title: `Larger than your limit for ${SITE}`,
    get default () {
      return html`48 MB; the limit is 20 MB. ${LinkComponent.render({ attributes: { href: '#configurations' }, slots: { default: 'Change it in Configurations' } })}`
    }
  }
}
const COULD_NOT_READ = {
  tone: 'danger',
  slots: { title: 'Couldn’t read the document', default: `${SITE} answered “not found” (404). The link on the page may be out of date.` }
}
const A_WEB_PAGE = {
  tone: 'danger',
  slots: {
    title: 'This link opens a web page, not a document',
    default: 'It looked like a PDF, but the site answers with a page. Open it and look for the document itself.'
  }
}
const checks = (...items) => ({ values: { label: 'Things to check' }, slots: { checks: items } })

const outcome = ({ title = TITLE, path = '/YoLeo' } = {}) => ({
  slots: {
    title: 'Download started',
    details: { slots: { items: [{ slots: { term: 'Name', default: title } }, { slots: { term: 'Folder', default: path } }] } },
    default: KEEP_READING,
    follow: 'Follow it in YoLeo'
  }
})

const submit = (label = 'Download to reMarkable') => ({ values: { loadingAnnouncement: 'Starting the download' }, slots: { default: label } })

/**
 * The form's options, ready, with every part the view may add passed in `slots`.
 *
 * @param {object} [options] the form's variants, and the slots that differ
 * @returns {object}
 */
const form = ({ slots = {}, ...variants } = {}) => ({
  phase: 'ready',
  ...variants,
  slots: { preview: preview(), name: nameField(), folder: folderField(), submit: submit(), outcome: outcome(), ...slots }
})

const NOT_SET_UP = {
  slots: {
    visual: { values: { name: 'download' } },
    heading: 'Set up YoLeo first',
    description: 'Connect YoLeo to your reMarkable account. It takes a minute, once.',
    primaryAction: 'Set up YoLeo'
  }
}
const NO_ACCESS = {
  slots: {
    visual: { values: { name: 'no-access' } },
    heading: 'YoLeo has no access to your reMarkable',
    description: 'The device was removed from your account. Pair YoLeo again to send documents.',
    primaryAction: 'Pair again'
  }
}

/**
 * The card's render() arguments: its header and menu, and the body passed.
 *
 * @param {object} body the card's form, checks and retry, or emptyState slot
 * @param {object} [options] its other render() arguments (an id)
 * @returns {object}
 */
const options = (body, options = {}) => ({ ...options, values: HEADER, slots: { menu: MENU, ...body } })

const card = (body, args) => WidgetCardComponent.render(options(body, args))

// The card's form is a landmark named by the document's title, and axe wants every landmark's name to be unique on the
// page. The view shows one card, so the names repeat only because these stories put several cards side by side.
const SEVERAL_CARDS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(section({
    title: 'WidgetCard',
    description: 'The card YoLeo opens under a link mark on a web page: "YoLeo · Send to reMarkable", More and Close, ' +
      'then the download flow, the checks alone, or an empty state. The view gives every word.'
  }, appearances(() => examples(
    example('Ready (Wx05)', card({ form: form() })),
    example('Started (Wx14)', card({ form: form({ phase: 'started' }) })),
    example('Not set up yet (Wx20)', card({ emptyState: NOT_SET_UP }))))))
}

export const Playground = playground(WidgetCardComponent, {
  args: { ...HEADER, slots: { menu: MENU, form: form() } },
  // the slots hold PickerFolders and getters, not data the Controls panel can edit
  argTypes: { slots: { table: { disable: true } } }
})

export const Phases = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(section({
    title: 'Phases',
    description: 'The download flow in the card, a DownloadForm in its widget surface: reading shows the preview alone; ' +
      'ready, the whole form; starting, the button loading and the fields inactive; started, the compact outcome.'
  }, examples(
    example('Reading (Wx04)', card({ form: form({ phase: 'reading' }) })),
    example('Ready (Wx05)', card({ form: form() })),
    example('Starting (Wx13)', card({ form: form({ phase: 'starting' }) })),
    example('Started (Wx14)', card({ form: form({ phase: 'started' }) })))))
}

export const Checks = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(
    section({
      title: 'In the form',
      description: 'What the view adds under the fields: the two flags when the chosen folder isn\'t the usual one, the ' +
        'name\'s message, the things to check and the "not connected" note.'
    }, examples(
      example('The folder flags (Wx08)', card({
        form: form({ slots: { folder: folderField({ id: 'yoleo-papers', path: '/YoLeo/Papers' }), flags: flags() } })
      })),
      example('Name left empty, after sending (Wx09)', card({ form: form({ slots: { name: nameField('') } }) })),
      example('Sent before · "Download again" (Wx10)', card({ form: form({ slots: { checks: checks(SENT_BEFORE), submit: submit('Download again') } }) })),
      example('Larger than the limit (Wx11)', card({ form: form({ slots: { checks: checks(TOO_LARGE) } }) })),
      example('Several at once (Wx12)', card({ form: form({ slots: { checks: checks(TOO_LARGE, SENT_BEFORE) } }) })),
      example('Not connected (Wx15)', card({ form: form({ slots: { note: { variant: 'attention', slots: { default: NOT_CONNECTED } } } }) })))),
    section({
      title: 'Alone',
      description: 'When there is nothing to fill in, the checks take the form\'s place; "Try again" reads the link again.'
    }, appearances(() => examples(
      example('Couldn’t read the document (Wx17)', card({ checks: checks(COULD_NOT_READ), retry: 'Try again' })),
      example('A web page, not a document (Wx18)', card({ checks: checks(A_WEB_PAGE) }))))))
}

export const EmptyStates = {
  name: 'Empty states',
  render: () => showcase(section({
    title: 'Empty states',
    description: 'When YoLeo can\'t send anything yet: a narrow Blankslate, centred, with the one way forward.'
  }, appearances(() => examples(
    example('Not set up yet (Wx20)', card({ emptyState: NOT_SET_UP })),
    example('No access (Wx21)', card({ emptyState: NO_ACCESS }))))))
}

export const MenuOpen = {
  name: 'Menu',
  render: () => showcase(section({
    title: 'The More menu',
    description: 'Hide the marks on this site or everywhere, or open YoLeo. The list opens under More, lined up with ' +
      'its end, over the card. Escape closes the menu only, then More\'s label tooltip; the next Escape closes the card.'
  }, examples(example('More open (Wx22)', html`<div class="tw:pb-40">${card({ form: form() }, { id: 'menu-card' })}</div>`)))),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('#menu-card-menu-trigger'))
    await waitFor(() => expect(canvasElement.querySelector('#menu-card-menu-list').matches(':popover-open')).toBe(true))
  }
}

/**
 * A web page YoLeo doesn't control: italic, centred, lower-case, letter-spaced and indented text in a serif of its own,
 * a list that never wraps, and a rule that restyles its buttons. The page's rules sit in Tailwind's base layer, below
 * YoLeo's utilities. Its text styles inherit into the card, which sets its own. The button rule leaves YoLeo's
 * components out: on a real page the card sits in WidgetRoot's closed shadow root, where no page rule reaches.
 */
const PAGE_STYLES = html`<style>
  @layer base {
    .web-page { font: italic 17px/1.6 Georgia, serif; letter-spacing: 0.02em; text-align: center; text-indent: 1em;
      text-transform: lowercase; color: #222; background: #fff; }
    [data-appearance="dark"] .web-page { color: #e8e8e8; background: #1b1b1b; }
    .web-page > ul { white-space: nowrap; text-align: left; }
    .web-page a { color: #1a4fa0; }
    [data-appearance="dark"] .web-page a { color: #9cc0ff; }
    .web-page button:not([data-component], [data-component] *) {
      font: italic 700 20px/2 "Comic Sans MS", cursive; text-transform: uppercase; letter-spacing: 0.2em;
      padding: 6px 14px; margin: 4px 8px; min-width: 80px; border: 3px dashed #c00; border-radius: 12px;
      background: #fde; color: #c00; box-shadow: 0 2px 6px #0006; vertical-align: baseline;
    }
  }
</style>`

/** Under the mark, its arrow on the mark's centre: 30px from the card's start, 11px after the link's end. */
const UNDER_THE_MARK = 'tw:absolute tw:top-full tw:mt-3 tw:-start-[19px] tw:z-20'

/**
 * Wx05's mock article: three links, the first one's mark expanded and its card under it, floating over the page.
 *
 * @param {string} prefix what the article's ids start with: its appearance, or the example's name
 * @param {object} [link] the first link's title, and the card's body
 * @returns {import('lit-html').TemplateResult}
 */
const article = (prefix, { title = TITLE, body = { form: form() } } = {}) => html`
  <article class="web-page tw:relative tw:max-w-[60ch] tw:min-h-[760px] tw:p-5">
    <h3 class="tw:m-0 tw:mb-2 tw:text-xl">Reading list</h3>
    <p class="tw:m-0">This week we read three papers on language models.</p>
    <ul class="tw:m-0 tw:mt-2 tw:pl-5">
      <li><a href="#${prefix}-first">${title}</a>${LinkMarkComponent.render({
        id: `${prefix}-first-mark`,
        expanded: true,
        values: { label: 'Send to reMarkable with YoLeo' }
      })}<span class="tw:relative"><span class="${UNDER_THE_MARK}">${WidgetCardComponent.render(options(body))}</span></span> (PDF, 2.1 MB)</li>
      <li><a href="#${prefix}-bert">BERT: Pre-training of Deep Bidirectional Transformers</a> (PDF, 760 KB)</li>
      <li><a href="#${prefix}-scaling">Scaling Laws for Neural Language Models</a> (PDF, 1.4 MB)</li>
    </ul>
    <p class="tw:m-0 tw:mt-2"><button type="button">Subscribe</button> to get the next list.</p>
  </article>`

const longTexts = () => ({
  form: form({
    slots: {
      preview: preview({ title: LONG_TITLE, site: LONG_SITE }),
      name: nameField(LONG_TITLE),
      folder: folderField({ id: 'yoleo-papers', path: '/YoLeo/Papers/Retrieval and generation/Surveys and reviews' }),
      flags: flags(LONG_SITE),
      checks: checks({ slots: { title: 'You sent this before', default: `On 12 November 2026, to /YoLeo/Papers/Retrieval and generation, as “${LONG_TITLE}”.` } })
    }
  })
})

export const OnAPage = {
  name: 'On a page',
  parameters: SEVERAL_CARDS,
  render: () => showcase(PAGE_STYLES,
    section({
      title: 'On a page',
      description: 'Wx05\'s article, in the page\'s own italic, centred, lower-case serif, in a list that never wraps, ' +
        'with a rule that restyles its buttons (Subscribe): the card under the first link\'s mark keeps its look.'
    }, appearances(appearance => article(appearance))),
    section({
      title: 'Long texts',
      description: 'A long title, site and folder (Wx24): the preview clamps the title, the fields keep one line, and ' +
        'the card stays 360px wide.'
    }, column(example('Long texts (Wx24)', article('long', { title: 'Retrieval-augmented generation survey', body: longTexts() })))))
}
