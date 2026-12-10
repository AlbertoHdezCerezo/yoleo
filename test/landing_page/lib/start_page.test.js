/**
 * @jest-environment jsdom
 */
import * as Webpage from '../../../landing_page/components/index.js'
import { startPage } from '../../../landing_page/lib/start_page.js'

describe('startPage', () => {
  test('renders the page with what the content function returns, built once the components are registered', () => {
    startPage(() => Webpage.MarkdownContent.render({ slots: { default: 'A page' } }))

    expect(document.querySelector('main').textContent.trim()).toBe('A page')
    expect(document.querySelectorAll('header, main, footer')).toHaveLength(3)
  })
})
