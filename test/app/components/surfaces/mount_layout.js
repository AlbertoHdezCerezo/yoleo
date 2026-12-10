import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { deserialize, serialize } from 'node:v8'
import { provideContext } from '../../../../src/app/context/provided_context.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { SectionComponent } from '../../../../src/app/components/layout/section_component.js'
import * as Components from '../../../../src/app/components/index.js'
import { Translations } from '../../../../src/lib/i18n/index.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'

// jsdom has no structuredClone, which the mock context copies a broadcast with
globalThis.structuredClone ??= value => deserialize(serialize(value))

export const VERSION = '1.0.0'

/**
 * A section as a surface's layout lists them: it draws a Section, titled in
 * English or German, keeps what the layout gave it, and may switch sections.
 */
export class SampleSection extends BaseComponent {
  static {
    this.identifier = 'yo-test--sample-section'
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected' })
    this.value('item', StimulusValueTypes.String, { default: '' })
    this.actions({ switchSection: 'yo-test--sample-section:switch-section' })
    this.translations(new Translations({ en: { title: 'Sample' }, de: { title: 'Beispiel' } }))
  }

  static template () {
    return SectionComponent.render({ slots: { header: { slots: { title: this.t('title') } }, default: html`<p>Sample content</p>` } })
  }

  /**
   * @param {{ section: string, item?: string }} detail
   */
  switchTo (detail) {
    this.dispatch('switch-section', { detail })
  }
}

/** Lets Stimulus report value changes, and the managers resolve. */
export const settle = () => new Promise(resolve => setTimeout(resolve, 0))

/** @type {{ application: Application, container: HTMLElement }[]} */
const mounted = []

/**
 * A surface's layout, its sections drawn by `SampleSection` where given.
 *
 * @param {typeof BaseComponent} Layout the surface's layout
 * @param {object} [options]
 * @param {string} [options.section]
 * @param {string} [options.item]
 * @param {string[]} [options.sampleSections] the sections SampleSection draws
 * @returns {Promise<object>} the layout's element, controller, context, the errors handed to Stimulus, and the sample section's controller
 */
export const mountLayout = async (Layout, { section, item, sampleSections = [] } = {}) => {
  class TestLayout extends Layout {
    static {
      this.identifier = `yo-test--${Layout.surface.toLowerCase()}-layout`
    }

    static get sectionComponents () {
      return Object.fromEntries(sampleSections.map(name => [name, SampleSection]))
    }
  }

  const context = new MockApplicationContext({ sender: Layout.surface, replyDelayMs: 0 })
  const container = document.createElement('div')
  document.body.append(container)
  provideContext(container, context)
  const application = new Application(container)
  // what the layout hands to Stimulus's error handler, kept rather than logged
  const errors = []
  application.handleError = (error) => errors.push(error)
  mounted.push({ application, container })
  register(application, Components)
  application.register(TestLayout.identifier, TestLayout)
  application.register(SampleSection.identifier, SampleSection)
  render(TestLayout.render({ values: { section, item, version: VERSION } }), container)
  await application.start()
  await settle()
  const element = container.firstElementChild
  return {
    element,
    context,
    errors,
    layout: application.getControllerForElementAndIdentifier(element, TestLayout.identifier),
    section: () => application.getControllerForElementAndIdentifier(element.querySelector(`[data-controller="${SampleSection.identifier}"]`), SampleSection.identifier)
  }
}

/** Stops and removes every layout mounted. */
export const unmountLayouts = () => {
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
}

export const indicatorOf = element => element.querySelector('[data-controller="yo-layout--cloud-status-indicator"]')
export const stateOf = element => indicatorOf(element).getAttribute('data-yo-layout--cloud-status-indicator-state-value')
export const titleOf = element => element.querySelector('main h1').textContent.trim()
