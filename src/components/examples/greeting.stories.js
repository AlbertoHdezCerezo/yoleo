import { story } from '../../../.storybook/story.js'
import Greeting from './greeting_controller.js'

export default { title: 'Examples/Greeting' }

export const Default = { render: () => story(Greeting) }

export const WithAName = { render: () => story(Greeting, { values: { name: 'Ada' } }) }
