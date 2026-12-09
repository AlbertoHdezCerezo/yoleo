import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconController } from './icon_controller.js'

/** Splits a word into letters as the user sees them, so accents and combined letters stay whole. */
const GRAPHEMES = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

/** Initials come from this many words of the name. */
const INITIALS_WORDS = 2

/**
 * The square, framed in ink, that stands for the user's profile: the picture
 * the user chose, otherwise the initials of the profile name, otherwise a
 * plain figure. With a name it is one image named after the person, whatever
 * it shows; without one it says nothing, so screen readers skip it. Every
 * word in it is the user's own.
 *
 * @example
 * Avatar.render({ values: { name: profile.displayName } })   // "Alberto Hernandez" → AH
 * Avatar.render({ size: 'large', values: { name: profile.displayName }, props: { src: profile.pictureUrl } })
 * Avatar.render()                                            // the plain figure, hidden from screen readers
 */
export class AvatarController extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:relative tw:inline-flex tw:items-center tw:justify-center tw:shrink-0 tw:overflow-hidden ' +
      'tw:select-none tw:border tw:border-edge tw:tracking-[0.02em]')
    // the interface font in capitals, except xlarge, which uses Literata: each size says its own font
    this.variants('size', {
      small: 'tw:size-6 tw:text-[10px] tw:font-ui tw:font-semibold tw:uppercase',
      medium: 'tw:size-8 tw:text-xs tw:font-ui tw:font-semibold tw:uppercase',
      // the navigation's profile button, in NavRail and TopBar
      mediumLarge: 'tw:size-9 tw:text-[11px] tw:font-ui tw:font-semibold tw:uppercase',
      large: 'tw:size-14 tw:text-lg tw:font-ui tw:font-semibold tw:uppercase',
      xlarge: 'tw:size-24 tw:text-3xl tw:font-content tw:font-medium tw:normal-case'
    }, { default: 'medium' })
    this.variants('variant', {
      default: 'tw:bg-sunk tw:text-ink',
      ink: 'tw:bg-ink tw:text-on-ink'
    }, { default: 'default' })
    this.value('name', StimulusValueTypes.String, { default: '' })
    // set by pictureBroke() only: the picture failed to load, so the initials show instead
    this.value('pictureFailed', StimulusValueTypes.Boolean)
    // a prop, so a large picture never ends up in a data- attribute
    this.prop('src')
    // a name of only spaces is no name: it would make an image that says nothing
    this.attribute({ role: ({ name }) => (name.trim() ? 'img' : null) })
    this.aria({
      label: ({ name }) => name.trim() || null,
      hidden: ({ name }) => (name.trim() ? null : true)
    })
  }

  /**
   * The picture, else the initials, else the figure. The avatar's own name
   * is what screen readers hear, so none of them is read on its own.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    if (this.src && !this.pictureFailed) {
      return this.htmlTag('img', {
        attributes: { src: this.src, alt: '' },
        classes: 'tw:size-full tw:object-cover tw:block',
        stimulus: [this.stimulus.action('error', 'pictureBroke')]
      }).render()
    }
    // the id lets a button around the avatar name itself with the letters it shows (WCAG 2.5.3)
    if (this.name.trim()) return html`<span id="${this.id}-initials" aria-hidden="true">${AvatarController.initials(this.name)}</span>`
    // half the square; muted, or paper on ink, each colour behind the avatar's data-variant so they exclude each other
    return IconController.render({
      values: { name: 'person' },
      classes: {
        'tw:size-4': false,
        'tw:size-1/2': true,
        'tw:[[data-variant=default]>&]:text-ink-muted': true,
        'tw:[[data-variant=ink]>&]:text-on-ink': true
      }
    })
  }

  /**
   * The first letter of the first two words of a name, in capitals of the
   * user's language. A letter is what the user sees as one (a grapheme), so
   * an accented or combined letter, or the first of a name written without
   * spaces, is never cut in half.
   *
   * @example
   * Avatar.initials('Alberto Hernandez Cerezo') // 'AH'
   * Avatar.initials('alberto')                  // 'A'
   *
   * @param {string} name
   * @returns {string}
   */
  static initials (name) {
    return name.split(/\s+/)
      .filter(word => word)
      .slice(0, INITIALS_WORDS)
      .map(word => GRAPHEMES.segment(word).containing(0).segment)
      .join('')
      .toLocaleUpperCase()
  }

  /** The picture failed to load: the avatar shows the initials instead. */
  pictureBroke () {
    this.pictureFailedValue = true
  }

  /**
   * A new picture from the parent gets its own chance to load.
   *
   * @param {Record<string, unknown>} props
   * @param {Record<string, unknown>} previousProps
   */
  propsChanged (props, previousProps) {
    if (props.src !== previousProps.src) this.pictureFailedValue = false
  }
}
