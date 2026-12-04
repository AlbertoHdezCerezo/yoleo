import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/**
 * An example component, the smallest one the framework runs: it greets a
 * reader by name. It gives the registration, the story helpers and `mount()`
 * a real component until the base components arrive (#34), which remove it.
 *
 * @example
 * Greeting.render({ values: { name: 'Ada' } })   // <p …>Hello, Ada!</p>
 */
export default class Greeting extends BaseComponent {
  static {
    this.defaultTag('p')
    this.value('name', StimulusValueTypes.String, { default: 'reader' })
    this.classes('tw:font-ui tw:text-ink')
  }

  static template () {
    return html`Hello, ${this.name}!`
  }
}
