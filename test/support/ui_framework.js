import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'

/**
 * Renders a template into a container, as a parent's template does; called
 * again on the same container, it re-renders it, as a parent's re-render does.
 *
 * @returns {Element} the last element rendered at the top of the container
 */
export const renderInto = (template, container = document.createElement('div')) => {
  render(template, container)
  return container.lastElementChild
}

/** Stimulus connects controllers, and reports value changes, from MutationObserver callbacks. */
export const nextTick = () => new Promise(resolve => setTimeout(resolve, 0))

/**
 * Starts Stimulus on a container in the document for the tests of a describe
 * block, with the given components registered.
 *
 * - `mount(template)` renders a component's template into the container and
 *   returns its element and its controller, once connected;
 * - `rerender(template)` renders the container again, as the parent does;
 * - `controllerOf(element)` is the component connected to an element.
 */
export const useStimulus = (...components) => {
  const stimulus = {}

  beforeEach(() => {
    stimulus.container = document.createElement('div')
    document.body.append(stimulus.container)
    stimulus.application = Application.start(stimulus.container)
    components.forEach(component => stimulus.application.register(component.identifier, component))
  })

  afterEach(() => {
    stimulus.application.stop()
    stimulus.container.remove()
  })

  stimulus.controllerOf = element =>
    stimulus.application.getControllerForElementAndIdentifier(element, element.dataset.controller)

  stimulus.mount = async (template) => {
    const element = renderInto(template, stimulus.container)
    await nextTick()
    return { element, controller: stimulus.controllerOf(element) }
  }

  stimulus.rerender = async (template) => {
    renderInto(template, stimulus.container)
    await nextTick()
  }

  return stimulus
}
