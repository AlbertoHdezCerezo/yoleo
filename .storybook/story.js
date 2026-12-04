import { render } from 'lit-html'

/**
 * A story's content: the component rendered with `render()`, as a parent's
 * template places it, inside a container. Stimulus is already started for
 * every component (see preview.js), so the component connects as soon as
 * Storybook shows the container.
 *
 * @example
 * export const Primary = { render: () => story(Button, { variant: 'primary', slots: { default: 'Download' } }) }
 *
 * @param {typeof import('../src/lib/ui_framework/component/base_component.js').BaseComponent} Component
 * @param {import('../src/lib/ui_framework/component/render_arguments.js').PassedRenderArguments} [args] the component's render() arguments
 * @returns {HTMLDivElement}
 */
export const story = (Component, args = {}) => {
  const container = document.createElement('div')
  render(Component.render(args), container)
  return container
}
