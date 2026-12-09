/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { CheckboxGroupComponent } from '../../../../src/lib/ui_framework/components/checkbox_group_component.js'
import * as Ui from '../../../../src/lib/ui_framework/components/index.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const box = (value, label, values = {}) => ({ values: { value, ...values }, slots: { default: label } })
const FORMATS = [box('pdf', 'PDF', { checked: true }), box('epub', 'EPUB')]
const GROUP = { slots: { label: 'Formats', checkboxes: FORMATS } }
const ROW = 'tw:[[data-direction=horizontal]>&]:flex-row'

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const labelsOf = element => [...element.querySelectorAll('label')]
const inputsOf = element => [...element.querySelectorAll('input')]
const describedBy = element => element.getAttribute('aria-describedby').split(' ').map(id => element.querySelector(`#${id}`))

// A view that owns the formats of a site, as the Configurations will: it records what its change method sees.
const changed = []
class SiteFormats extends BaseComponent {
  static {
    this.identifier = 'yo-test--site-formats'
  }

  static template () {
    return CheckboxGroupComponent.render({ ...GROUP, actions: { change: this.boundMethodToChildComponent('formatsChanged') } })
  }

  formatsChanged ({ target }) {
    changed.push([target.value, target.checked])
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountSiteFormats = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(SiteFormats.identifier, SiteFormats)
  render(SiteFormats.render(), container)
  await application.start()
  return container.querySelector('fieldset')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  changed.length = 0
})

describe('CheckboxGroup', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a fieldset with the legend and a checkbox per box, in a column', async () => {
      const { element } = await mount(CheckboxGroupComponent, GROUP)

      expect(element.localName).toBe('fieldset')
      expect(element.firstElementChild.localName).toBe('legend')
      expect(element.firstElementChild.textContent).toBe('Formats')
      expect(element.dataset).toMatchObject({ direction: 'vertical', inactive: 'false' })
      expect(labelsOf(element).map(label => label.textContent.trim())).toEqual(['PDF', 'EPUB'])
      expect(inputsOf(element).map(input => input.checked)).toEqual([true, false])
      expect(element.hasAttribute('aria-describedby')).toBe(false)
    })

    test('named by aria-labelledby, it needs no legend', async () => {
      const { element } = await mount(CheckboxGroupComponent, { aria: { labelledby: 'site-formats-label' }, slots: { checkboxes: FORMATS } })

      expect(element.getAttribute('aria-labelledby')).toBe('site-formats-label')
      expect(element.querySelector('legend')).toBeNull()
    })

    test('without a label or aria-labelledby, it is refused', () => {
      const error = errorFrom(() => CheckboxGroupComponent.render({ slots: { checkboxes: FORMATS } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--checkbox-group')
    })

    test('without checkboxes, it is refused', () => {
      const error = errorFrom(() => CheckboxGroupComponent.render({ slots: { label: 'Formats' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--checkbox-group')
    })

    test('the caption and the validation message sit under the boxes and describe the fieldset', async () => {
      const { element } = await mount(CheckboxGroupComponent, {
        slots: {
          ...GROUP.slots,
          caption: 'The formats YoLeo looks for on this site.',
          validation: { variant: 'danger', slots: { default: 'Choose at least one format.' } }
        }
      })
      const [caption, validation] = describedBy(element)

      expect(caption.textContent).toBe('The formats YoLeo looks for on this site.')
      expect(validation.textContent.trim()).toBe('Choose at least one format.')
      expect(validation.dataset.variant).toBe('danger')
      expect([...element.children].slice(-2)).toEqual([caption, validation])
    })

    test('horizontal, writes data-direction, which puts the boxes in a row', async () => {
      const { element } = await mount(CheckboxGroupComponent, { ...GROUP, direction: 'horizontal' })

      expect(element.dataset.direction).toBe('horizontal')
      expect(labelsOf(element)[0].parentElement.classList).toContain(ROW)
    })

    test('inactive, makes every box inactive', async () => {
      const { element } = await mount(CheckboxGroupComponent, { ...GROUP, inactive: true })

      expect(element.dataset.inactive).toBe('true')
      expect(labelsOf(element).map(label => label.dataset.inactive)).toEqual(['true', 'true'])
      expect(inputsOf(element).map(input => input.getAttribute('aria-disabled'))).toEqual(['true', 'true'])
    })

    test('active, leaves each box as the caller set it', async () => {
      const { element } = await mount(CheckboxGroupComponent, {
        slots: { label: 'Formats', checkboxes: [box('pdf', 'PDF'), { ...box('epub', 'EPUB'), inactive: true }] }
      })

      expect(labelsOf(element).map(label => label.dataset.inactive)).toEqual(['false', 'true'])
    })

    test('is exported by the Ui index', () => {
      expect(Ui.CheckboxGroup).toBe(CheckboxGroupComponent)
    })
  })

  describe('#change', () => {
    test('a box\'s change reaches the caller\'s method, with the box as its target', async () => {
      const element = await mountSiteFormats()

      inputsOf(element)[1].click()
      await nextTick()

      expect(changed).toEqual([['epub', true]])
    })

    test('a box the user checked stays checked when the caller renders the group again', async () => {
      const { element } = await mount(CheckboxGroupComponent, GROUP)

      inputsOf(element)[1].click()
      await nextTick()
      render(CheckboxGroupComponent.render(GROUP), element.parentElement)
      await nextTick()

      expect(inputsOf(element).map(input => input.checked)).toEqual([true, true])
    })
  })
})
