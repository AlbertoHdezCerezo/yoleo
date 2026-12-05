/**
 * jsdom's <dialog> has no showModal() or close(): stand-ins that toggle
 * `open` and fire `close`, as the browsers do. Each is added only when jsdom
 * lacks it.
 *
 * @example
 * beforeAll(stubDialogMethods)
 */
export const stubDialogMethods = () => {
  if (!window.HTMLDialogElement.prototype.showModal) {
    window.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  }
  if (!window.HTMLDialogElement.prototype.close) {
    window.HTMLDialogElement.prototype.close = function () {
      if (!this.open) return
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close'))
    }
  }
}
