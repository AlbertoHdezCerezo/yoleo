import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import Greeting from './greeting_controller.js'

export default { title: 'Examples/Greeting', parameters: { layout: 'fullscreen' } }

export const Overview = {
  render: () => showcase(
    section({ title: 'Greeting', description: 'Greets the reader by name, or as "reader" when no name is given.' },
      appearances(() => group('Names', examples(
        example('Without a name', Greeting.render()),
        example('With a name', Greeting.render({ values: { name: 'Ada' } })))))))
}

export const Playground = playground(Greeting, { args: { name: 'Ada' } })
