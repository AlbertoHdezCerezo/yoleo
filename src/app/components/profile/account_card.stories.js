import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { MockFixtures } from '../../context/mock/mock_fixtures.js'
import { AccountCardComponent } from './account_card_component.js'

export default { title: 'Profile/AccountCard', parameters: { layout: 'fullscreen' } }

// The sample accounts the stories' vault is seeded with: no e-mail address, and a made-up cloud id (SE-5).
const ACCOUNTS = {
  connected: { account: MockFixtures.connectedAccount() },
  accessLost: { account: MockFixtures.accessLostAccount() }
}

// Several cards on one canvas repeat what is once per page: the card's region and its name.
const SEVERAL_CARDS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(section({
    title: 'AccountCard',
    description: 'The reMarkable account as the profile shows it: since when it is connected, its status in words, ' +
      'the link to manage it at my.remarkable.com, and the button that unpairs it. An account whose access was lost ' +
      'says so in an attention banner, and its button removes the connection.'
  }, appearances(() => column(
    example('Connected', AccountCardComponent.render({ props: ACCOUNTS.connected })),
    example('Access lost', AccountCardComponent.render({ props: ACCOUNTS.accessLost }))
  ))))
}

export const Playground = playground(AccountCardComponent, {
  args: { props: 'connected' },
  argTypes: { props: { name: 'account', control: 'inline-radio', options: Object.keys(ACCOUNTS), mapping: ACCOUNTS } }
})

export const States = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(
    section({
      title: 'Loading',
      description: 'While the account is read, Skeleton lines stand where its details go, and the card is busy, so ' +
        'the loaded account is read once.'
    }, example('Loading', AccountCardComponent.render({ loading: true }))),
    section({
      title: 'Unpairing',
      description: 'Once the user confirms, the button shows it is working until the account is unpaired.'
    }, column(
      example('Disconnecting', AccountCardComponent.render({ unpairing: true, props: ACCOUNTS.connected })),
      example('Removing the connection', AccountCardComponent.render({ unpairing: true, props: ACCOUNTS.accessLost }))
    ))
  )
}
