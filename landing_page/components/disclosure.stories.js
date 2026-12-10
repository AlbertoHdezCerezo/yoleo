import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../.storybook/showcase.js'
import { html } from '../../src/lib/ui_framework/index.js'
import { LinkComponent } from '../../src/lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { DisclosureComponent } from './disclosure_component.js'
import { DisclosureGroupComponent } from './disclosure_group_component.js'

export default { title: 'Webpage/Disclosure', parameters: { layout: 'fullscreen' } }

const answer = words => TextComponent.render({ tag: 'p', size: 'large', tone: 'muted', classes: 'tw:max-w-160', slots: { default: words } })

const QUESTIONS = [
  ['What is YoLeo?', 'A browser extension that sends the document you are reading to your reMarkable, in one or two clicks.'],
  ['Is it made by reMarkable?', 'No. YoLeo is an independent project; reMarkable neither makes nor endorses it.'],
  ['Where does my data go?', 'From your browser to your reMarkable account, and nowhere else.']
]

const SECTIONS = [['#two-clicks', 'Two clicks, where you found it'], ['#nothing-stored', 'Nothing stored on a server'], ['#next', 'What comes next']]

const sectionLinks = html`
  <div class="tw:flex tw:flex-col tw:gap-2">
    ${SECTIONS.map(([href, words]) => LinkComponent.render({ variant: 'muted', attributes: { href }, slots: { default: words } }))}
  </div>`

// A disclosure fills its container; an example's frame fits its content, so each gets a column's width, within its panel.
const wide = content => html`<div class="tw:w-140 tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-6rem)]">${content}</div>`

const question = (id, [summary, words], open = false) =>
  wide(DisclosureComponent.render({ id, values: { open }, slots: { summary, default: answer(words) } }))

const menu = (id, open = false) => wide(DisclosureComponent.render({
  id, size: 'medium', values: { level: 2, icon: 'text', open }, slots: { summary: 'On this page', default: sectionLinks }
}))

const questions = (suffix, opened = 0) => wide(DisclosureGroupComponent.render({
  id: `questions-${suffix}`,
  values: { opened },
  slots: { items: QUESTIONS.map(([summary, words]) => ({ slots: { summary, default: answer(words) } })) }
}))

const PRESS_ME = 'Press a summary, or Tab to it and press Enter or Space, to open or close it.'

export const Overview = {
  render: () => showcase(section({
    title: 'Disclosure',
    description: 'A summary that opens and closes its content: a heading holding a button with aria-expanded, which ' +
      `points at the content with aria-controls. A group keeps one open at a time. ${PRESS_ME}`
  }, appearances(scheme => html`
    ${group('Large · a question and its answer', column(
      example('Closed', question(`overview-closed-${scheme}`, QUESTIONS[0])),
      example('Open · the arrow turns down', question(`overview-open-${scheme}`, QUESTIONS[0], true))))}
    ${group('Medium · the phones\' "On this page" menu', column(
      example('Closed', menu(`overview-menu-closed-${scheme}`)),
      example('Open · its own icon stays still', menu(`overview-menu-open-${scheme}`, true))))}
    ${group('Group · one open at a time', questions(`overview-${scheme}`))}`)))
}

export const Playground = playground(DisclosureComponent, {
  args: { id: 'playground', slots: { summary: QUESTIONS[0][0], default: answer(QUESTIONS[0][1]) } },
  argTypes: { icon: { control: 'select', options: ['', 'text', 'plus', 'chevron-down'] } },
  frame: wide
})

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Large draws the summary as a heading in the content font, for questions in a page. Medium draws it ' +
      `in the interface font on a 48px row, for a menu. ${PRESS_ME}`
  }, appearances(scheme => column(
    example('Large · h3, the turning arrow', question(`sizes-large-${scheme}`, QUESTIONS[1])),
    example('Medium · h2, the text icon', menu(`sizes-medium-${scheme}`))))))
}

export const Group = {
  render: () => showcase(section({
    title: 'Group',
    description: 'About\'s "Questions people ask": opening one closes the one that was open, and closing the open one ' +
      'leaves them all closed. An edge rule above the first, a line under each.'
  }, appearances(scheme => column(
    example('The first open', questions(`group-first-${scheme}`)),
    example('None open', questions(`group-none-${scheme}`, -1))))))
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Tab moves from one summary to the next, skipping closed content; Enter or Space opens or closes the ' +
      'focused one, and the focus stays on it. Screen readers say "What is YoLeo?, button, collapsed, heading level 3".'
  }, column(example('Tab, then Enter or Space', questions('keyboard', -1))))),
  play: async ({ canvasElement }) => {
    const [first, second] = canvasElement.querySelectorAll('button')

    await userEvent.tab()
    await expect(first).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(first).toHaveAttribute('aria-expanded', 'true'))

    // the open answer holds no control, so Tab goes on to the next summary
    await userEvent.tab()
    await expect(second).toHaveFocus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(second).toHaveAttribute('aria-expanded', 'true'))
    await expect(first).toHaveAttribute('aria-expanded', 'false')

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(second).toHaveAttribute('aria-expanded', 'false'))
    await expect(second).toHaveFocus()
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every example on a dark page. Colours are theme tokens, so the disclosure follows the appearance.'
  }, group('Large', question('dark-large', QUESTIONS[0], true)), group('Medium', menu('dark-medium', true)),
  group('Group', questions('dark'))))
}
