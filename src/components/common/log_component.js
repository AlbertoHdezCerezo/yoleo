import { BaseComponent, html } from '../../lib/ui_framework/index.js'
import { LogLineComponent } from './log_line_component.js'

/**
 * A download attempt's timed log: an `<ol>` of LogLines, oldest first, in a
 * sunk box, 12px in the interface font. Screen readers say how many lines
 * there are and read each one with its time.
 *
 * It is a record the user opens and reads, not a live region: no `role="log"`
 * or `aria-live`, so a live line that changes several times a second never
 * interrupts a screen reader. What the user must hear without looking (an
 * attempt failed, or was sent) is announced once by the component that shows
 * the attempt's state.
 *
 * @example
 * // a step's log, in an expandable ListItem's extra slot
 * Log.render({
 *   slots: {
 *     lines: step.lines.map(line => ({
 *       tone: line.tone,
 *       values: { datetime: line.at.toISOString() },
 *       slots: { time: formatTime(line.at), default: line.message }
 *     }))
 *   }
 * })
 */
export class LogComponent extends BaseComponent {
  static {
    this.defaultTag('ol', { allowed: ['ol'] })
    this.classes('tw:m-0 tw:px-3 tw:py-2.5 tw:list-none tw:flex tw:flex-col tw:gap-1.5 tw:bg-sunk ' +
      'tw:font-ui tw:text-xs tw:leading-4.5')
    this.rendersMany('lines', { component: LogLineComponent, required: true })
  }

  // Placed by position, not keyed: a log only grows at its end, so each line keeps its element.
  static template () {
    return html`${this.slots.lines.map(slot => slot.render())}`
  }
}
