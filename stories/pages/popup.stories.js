// The popup as the extension ships it: its own markup, read from
// src/app/initializers/popup.html rather than copied, so the
// story and the popup cannot drift apart. Only its <main> is rendered,
// on the same fonts and stylesheet the popup loads (.storybook/preview.js).
import popupHtml from '../../src/app/initializers/popup.html?raw'

const popup = () => new window.DOMParser().parseFromString(popupHtml, 'text/html').querySelector('main')

export default {
  title: 'Pages/Popup',
  parameters: { layout: 'centered' }
}

export const Default = {
  render: popup
}
