import { BaseComponent, html, nothing, StimulusValueTypes } from '../index.js'
import { IconComponent } from './icon_component.js'
import { IconButtonComponent } from './icon_button_component.js'
import { MenuComponent } from './menu_component.js'
import { TextComponent } from './text_component.js'

/**
 * Above an interactive entry's stretched title button: the trailing buttons and the extra stay clickable on their
 * own.
 */
const ABOVE_THE_ENTRY = 'tw:relative tw:z-10'

/**
 * The square on the rail, 20px, holding the kind's icon. Its colour is the tone's; read, it is outlined on the
 * tone's tint (the surface for neutral), and unread it is filled with the tone, the icon in the surface's colour.
 * Every class sits behind the entry's data attributes, so no two for one property apply together.
 */
const NODE_CLASSES = 'tw:relative tw:col-start-1 tw:row-start-2 tw:size-5 tw:box-border tw:flex tw:items-center tw:justify-center ' +
  'tw:border tw:border-current ' +
  'tw:group-data-[tone=neutral]/entry:text-ink-muted tw:group-data-[tone=success]/entry:text-success ' +
  'tw:group-data-[tone=attention]/entry:text-attention tw:group-data-[tone=danger]/entry:text-danger ' +
  'tw:group-data-[unread=true]/entry:bg-current ' +
  'tw:group-data-[unread=false]/entry:group-data-[tone=neutral]/entry:bg-surface ' +
  'tw:group-data-[unread=false]/entry:group-data-[tone=success]/entry:bg-success-tint ' +
  'tw:group-data-[unread=false]/entry:group-data-[tone=attention]/entry:bg-attention-tint ' +
  'tw:group-data-[unread=false]/entry:group-data-[tone=danger]/entry:bg-danger-tint'

/**
 * Mark as read and More show while the pointer is over the entry, the focus is in it or it is the open one, and
 * always where there is no hover (a touch screen).
 */
const TRAILING_CLASSES = `${ABOVE_THE_ENTRY} tw:shrink-0 tw:flex tw:items-center tw:gap-1 tw:-mr-2 tw:-mt-1.5 ` +
  'tw:opacity-0 tw:group-hover/entry:opacity-100 tw:group-focus-within/entry:opacity-100 ' +
  'tw:group-data-[current=true]/entry:opacity-100 tw:[@media(hover:none)]:opacity-100'

/**
 * One entry of a Timeline: something that happened, at a time. The time
 * sits on a line of its own, 11px and muted, above the title; the title
 * lines up with the square on the rail, which holds the kind's icon in its
 * tone. Under the title, the description wraps, and under it there is room
 * for one action (`extra`). Small icon buttons and the ⋯ menu sit on the
 * title's line, shown on hover, on focus and on the open entry.
 *
 * States: `unread` (the square filled, the title semibold in ink, and a
 * word for screen readers), read (the square outlined on the tone's tint,
 * the title medium and muted), and `current` (the open entry: sunk fill).
 * An `interactive` entry opens something as a whole: its title is a button
 * stretched over the entry, under the trailing buttons and `extra`.
 *
 * Only ever used through TimelineGroup's `items`. Every word comes from the
 * caller, translated.
 *
 * @example
 * // in a TimelineGroup's items
 * {
 *   id: `notice-${notice.id}`,
 *   tone: 'danger',
 *   unread: !notice.read,
 *   values: { datetime: notice.at, unreadLabel: 'Unread', interactive: true },
 *   slots: {
 *     time: '09:32',
 *     icon: { values: { name: 'x' } },
 *     default: notice.title,
 *     description: notice.message,
 *     extra: followUpButton,
 *     trailingActions: [{ values: { label: 'Mark as read' }, slots: { icon: { values: { name: 'check' } } }, actions: { press: markAsRead } }],
 *     trailingMenu: more
 *   },
 *   actions: { open: this.boundMethodToChildComponent('showDetails') }
 * }
 */
export class TimelineItemComponent extends BaseComponent {
  static {
    this.defaultTag('li', { allowed: ['li'] })
    this.classes('tw:group/entry tw:relative tw:grid tw:grid-cols-[20px_minmax(0,1fr)] tw:gap-x-2.5 tw:px-4 tw:pt-2 tw:pb-2.5 ' +
      'tw:text-ink tw:before:absolute tw:before:inset-y-0 tw:before:left-[25.5px] tw:before:w-px tw:before:bg-line')
    // the square's colour; the words say what it means, so the tone never rests on colour alone
    this.variants('tone', { neutral: '', success: '', attention: '', danger: '' }, { default: 'neutral' })
    this.variants('unread', { false: '', true: '' }, { default: false })
    this.variants('current', { false: '', true: 'tw:data-[current=true]:bg-sunk' }, { default: false })

    this.value('datetime', StimulusValueTypes.String, { default: '' })
    this.value('unreadLabel', StimulusValueTypes.String, { default: '' })
    this.value('interactive', StimulusValueTypes.Boolean, { default: false })

    this.aria({ current: ({ current }) => current || null })

    this.rendersOne('time', { required: true })
    this.rendersOne('icon', { component: IconComponent, required: true })
    this.rendersOne('default', { required: true })
    this.rendersOne('description')
    this.rendersOne('extra')
    this.rendersMany('trailingActions', { component: IconButtonComponent })
    this.rendersOne('trailingMenu', { component: MenuComponent })

    this.actions({ open: 'yo-ui--timeline-item:open' })

    this.validates('entryMustHaveADatetime', 'unreadNeedsAnUnreadLabel')
  }

  /**
   * Every entry happened at a moment, which its `<time>` gives machine-readable.
   *
   * @param {import('../component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static entryMustHaveADatetime ({ datetime }) {
    return datetime !== ''
  }

  /**
   * The filled square only shows unread: screen readers hear the word instead.
   *
   * @param {import('../component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static unreadNeedsAnUnreadLabel ({ unread, unreadLabel }) {
    return !unread || unreadLabel !== ''
  }

  /**
   * The time on the first line, then the square beside the title's line,
   * the description and the extra.
   *
   * @this {import('../component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { time, icon, description, extra } = this.slots
    const when = TextComponent.render({ size: 'xsmall', font: 'ui', weight: 'medium', tone: 'muted', tabular: true, slots: { default: time.render() } })
    const square = this.htmlTag('span', { aria: { hidden: true }, classes: NODE_CLASSES })
    return html`
      <time datetime=${this.datetime} class="tw:col-start-2 tw:row-start-1 tw:mb-0.5">${when}</time>
      ${square.render(icon.render({ size: 'small', classes: 'tw:group-data-[unread=true]/entry:text-surface' }))}
      <div class="tw:col-start-2 tw:row-start-2 tw:min-w-0 tw:flex tw:flex-col tw:gap-0.5">
        <div class="tw:flex tw:items-start tw:gap-2 tw:min-h-5">${TimelineItemComponent.titleFor(this)}${TimelineItemComponent.trailingFor(this)}</div>
        ${description.hasContent
          ? TextComponent.render({ tag: 'p', size: 'small', tone: 'muted', classes: 'tw:wrap-break-word', slots: { default: description.render() } })
          : nothing}
        ${extra.hasContent ? html`<div class="${ABOVE_THE_ENTRY} tw:mt-1">${extra.render()}</div>` : nothing}
      </div>`
  }

  /**
   * The title in the interface's 13px: semibold in ink while unread, after
   * the unread word for screen readers; medium and muted once read. In a
   * button stretched over the entry when the entry is interactive.
   *
   * @param {import('../component/render_arguments.js').ComponentRenderArguments} item
   * @returns {import('lit-html').TemplateResult}
   */
  static titleFor (item) {
    const word = item.unread ? html`<span class="tw:sr-only">${item.unreadLabel} </span>` : nothing
    const title = TextComponent.render({
      id: `${item.id}-title`,
      size: 'mediumSmall',
      font: 'ui',
      weight: item.unread ? 'semibold' : 'medium',
      tone: item.unread ? 'default' : 'muted',
      classes: 'tw:block tw:min-w-0 tw:wrap-break-word',
      slots: { default: html`${word}${item.slots.default.render()}` }
    })
    if (!item.interactive) return html`<div class="tw:flex-1 tw:min-w-0">${title}</div>`
    const button = item.htmlTag('button', {
      attributes: { type: 'button' },
      classes: 'tw:flex-1 tw:min-w-0 tw:p-0 tw:bg-transparent tw:border-0 tw:text-left tw:cursor-pointer ' +
        'tw:after:absolute tw:after:inset-0 tw:focus-visible:outline-none ' +
        'tw:focus-visible:after:outline-2 tw:focus-visible:after:outline-edge tw:focus-visible:after:-outline-offset-2',
      stimulus: [item.stimulus.action('click', 'requestOpen')]
    })
    return button.render(title)
  }

  /**
   * The trailing actions, always invisible and small and described by the
   * title, then the ⋯ menu, as the caller made it.
   *
   * @param {import('../component/render_arguments.js').ComponentRenderArguments} item
   * @returns {unknown}
   */
  static trailingFor (item) {
    const { trailingActions, trailingMenu } = item.slots
    if (trailingActions.length === 0 && !trailingMenu.hasContent) return nothing
    const actions = trailingActions.map(action => action.render({ variant: 'invisible', size: 'small', aria: { describedby: `${item.id}-title` } }))
    return html`<div class=${TRAILING_CLASSES}>${actions}${trailingMenu.render()}</div>`
  }

  /** The open action's own method, before the caller's: nothing to add. */
  open () {}

  /** The title button was pressed: the entry reports it as `open`. */
  requestOpen () {
    this.dispatch('open')
  }
}
