import { BaseComponent, StimulusValueTypes, html } from '../../src/lib/ui_framework/index.js'
import { DisclosureComponent } from './disclosure_component.js'

/** The group's `opened` while every disclosure is closed. */
const NONE_OPEN = -1

/**
 * Disclosures that keep one open at a time, such as About's "Questions
 * people ask": opening one closes the one that was open, and closing the open
 * one leaves them all closed. A rule in the edge colour sits above the first
 * and one in the line colour under each.
 *
 * `opened` is the open disclosure's position, from 0, or -1 for none. Each
 * disclosure keeps its own heading and keyboard: Tab moves from one summary
 * to the next, Enter or Space opens or closes it.
 *
 * @example
 * Webpage.DisclosureGroup.render({
 *   values: { opened: 0 },
 *   slots: {
 *     items: [
 *       { values: { level: 3 }, slots: { summary: 'What is YoLeo?', default: answer } },
 *       { values: { level: 3 }, slots: { summary: 'Is it free?', default: otherAnswer } }
 *     ]
 *   }
 * })
 */
export class DisclosureGroupComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:border-t tw:border-edge tw:*:border-b tw:*:border-line')
    // the open disclosure's position, from 0, or -1 when none is
    this.value('opened', StimulusValueTypes.Number, { default: NONE_OPEN })
    this.rendersMany('items', { component: DisclosureComponent, required: true })

    this.validates('openedMustBeAnItemOrNone')
  }

  /**
   * @param {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static openedMustBeAnItemOrNone ({ opened, slots }) {
    return Number.isInteger(opened) && opened >= NONE_OPEN && opened < slots.items.length
  }

  static template () {
    // Each disclosure learns whether it is the open one and reports its toggles to choose(). Items keep no
    // state the group doesn't give them, so lit reusing them by position needs no repeat().
    return html`${this.slots.items.map((item, index) => item.render({
      values: { open: index === this.opened },
      actions: { toggle: this.boundMethodToChildComponent('choose') }
    }))}`
  }

  /**
   * A disclosure's toggle: it becomes the open one, or none is when it closed.
   *
   * @param {CustomEvent<{ open: boolean }>} event
   */
  choose ({ target, detail: { open } }) {
    const index = [...this.element.children].indexOf(target)
    if (index === -1) return
    this.openedValue = open ? index : NONE_OPEN
  }
}
