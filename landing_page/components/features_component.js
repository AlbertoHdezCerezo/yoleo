import { keyed } from 'lit-html/directives/keyed.js'
import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CONTAINER } from '../lib/container.js'
import { FeatureDemoComponent } from './feature_demo_component.js'
import { FeatureItemComponent } from './feature_item_component.js'

/** The features, in order, each with its demo. First drafts: Alberto refines the words. */
const FEATURES = [
  {
    demo: 'download',
    title: 'Download straight to your reMarkable',
    body: 'Send a document from any page to your reMarkable, and choose the folder it lands in.'
  },
  {
    demo: 'history',
    title: 'A history you can restore',
    body: 'YoLeo keeps every download. Deleted one on the tablet? Send it again, to the same folder, whenever you want.'
  },
  {
    demo: 'privacy',
    title: 'Your downloads stay private',
    body: 'No data goes to any cloud but your reMarkable: documents travel from the website to your tablet, and your ' +
      'history stays in your browser.'
  },
  {
    demo: 'upcoming',
    title: 'And more on the way',
    body: 'Comics in CBR and CBZ, parsers that turn web pages into documents, and many more.'
  }
]

// On phones the list and the demo are one column, and the demo comes right after the picked feature: the items take
// the even places, the demo the odd one after the picked item's. From md, two equal columns: the items on the left,
// one under the other, and the demo on the right, beside them all, the last row taking what the demo needs beyond them.
const ITEM_ORDERS = ['tw:order-0', 'tw:order-2', 'tw:order-4', 'tw:order-6']
const DEMO_ORDERS = ['tw:max-md:order-1', 'tw:max-md:order-3', 'tw:max-md:order-5', 'tw:max-md:order-7']
const GRID = 'tw:grid tw:gap-2 tw:md:grid-cols-2 tw:md:grid-rows-[repeat(4,auto)_1fr] tw:md:gap-x-10'
const DEMO = 'tw:md:col-start-2 tw:md:row-start-1 tw:md:row-span-5 tw:md:self-start tw:md:sticky tw:md:top-6'

/** The keys that move the focus between the features, as between tabs. */
const MOVES = {
  ArrowDown: (index) => index + 1,
  ArrowRight: (index) => index + 1,
  ArrowUp: (index) => index - 1,
  ArrowLeft: (index) => index - 1,
  Home: () => 0,
  End: () => FEATURES.length - 1
}

/**
 * The landing page's Features section: four features in a
 * list beside a stage, half and half. Picking one shows its sentence and
 * plays its demo (FeatureDemo) on the stage; on phones the demo opens right
 * under the picked feature. One feature is always picked, the first at the
 * start.
 *
 * Each feature is a FeatureItem, a heading with a button: Tab reaches each,
 * Enter, Space or a click picks it, and the arrow keys, Home and End move
 * between them, as between tabs.
 *
 * The page gives it the id the header's Features link leads to.
 *
 * @example
 * Webpage.Features.render({ id: 'features' })
 */
export class FeaturesComponent extends BaseComponent {
  static {
    this.defaultTag('section', { allowed: ['section'] })
    this.classes('tw:border-t tw:border-line')
    this.aria({ labelledby: ({ id }) => `${id}-heading` })
    // the picked feature's place in the list
    this.value('selected', StimulusValueTypes.Number, { default: 0, in: FEATURES.map((_, index) => index) })
  }

  /**
   * The eyebrow, the heading and its line, then the features and the demo.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const items = FEATURES.map(({ title, body }, index) => FeatureItemComponent.render({
      id: `${this.id}-feature-${index}`,
      selected: index === this.selected,
      classes: `tw:md:col-start-1 ${ITEM_ORDERS[index]}`,
      values: { number: index + 1 },
      // the item's Stimulus param for the pick action (`params.feature`): render() takes no params for a parent's action
      data: { [`${this.identifier}-feature-param`]: index },
      slots: { title, default: body },
      actions: { pick: this.boundMethodToChildComponent('select') }
    }))
    const { demo } = FEATURES[this.selected]
    return html`
      <div class="${CONTAINER} tw:py-14 tw:md:py-20">
        ${EyebrowComponent.render({ tag: 'p', classes: 'tw:mb-2', slots: { default: 'Features' } })}
        ${HeadingComponent.render({
          id: `${this.id}-heading`,
          size: 'display',
          classes: { 'tw:text-4xl': false, 'tw:text-3xl tw:md:text-4xl': true },
          slots: { default: 'Built for reading, not for filing.' }
        })}
        ${TextComponent.render({
          tag: 'p',
          font: 'ui',
          size: 'large',
          tone: 'muted',
          classes: 'tw:mt-3 tw:mb-8',
          slots: { default: 'Pick a feature to see it at work.' }
        })}
        ${this.htmlTag('div', { classes: GRID, stimulus: [this.stimulus.action('keydown', 'move')] }).render(html`
          ${items}
          ${keyed(demo, FeatureDemoComponent.render({ id: `${this.id}-demo`, demo, classes: `${DEMO} ${DEMO_ORDERS[this.selected]}` }))}`)}
      </div>`
  }

  /**
   * A feature asked to be picked: it is, and the demo changes to its own.
   *
   * @param {{ params: { feature: number } }} event the pick, with the feature's place as its param
   */
  select ({ params: { feature } }) {
    this.selectedValue = feature
  }

  /**
   * An arrow key, Home or End on a feature's button moves the focus to the
   * next, previous, first or last one, without picking it.
   *
   * @param {KeyboardEvent} event
   */
  move (event) {
    const index = FEATURES.findIndex((_, place) => event.target.id === this.#triggerId(place))
    if (index === -1 || !Object.hasOwn(MOVES, event.key)) return
    event.preventDefault()
    const next = (MOVES[event.key](index) + FEATURES.length) % FEATURES.length
    this.element.ownerDocument.getElementById(this.#triggerId(next)).focus()
  }

  /**
   * @param {number} place
   * @returns {string} the id of the button of the feature at that place
   */
  #triggerId (place) {
    return `${this.element.id}-feature-${place}-trigger`
  }
}
