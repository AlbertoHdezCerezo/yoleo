/** @type {Set<HTMLElement>} the popovers shown now */
const shown = new Set()

const toggle = (popover, newState) => {
  if (newState === 'open') shown.add(popover)
  else shown.delete(popover)
  setTimeout(() => popover.dispatchEvent(Object.assign(new window.Event('toggle'), { newState })))
}

const invoke = (event) => {
  const invoker = event.target.closest('[popovertarget]')
  if (event.defaultPrevented || !invoker) return
  const popover = document.getElementById(invoker.getAttribute('popovertarget'))
  toggle(popover, shown.has(popover) ? 'closed' : 'open')
}

/**
 * jsdom has no popover API: stand-ins for the browser's part. showPopover()
 * and hidePopover() show and hide a popover, and a click on a
 * `[popovertarget]` that nothing cancelled toggles its popover. As in the
 * browser, the popover fires `toggle`, with its `newState`, in a task of its
 * own.
 *
 * @example
 * beforeEach(stubPopoverMethods)
 * afterEach(restorePopoverMethods)
 * isPopoverOpen(bubble)
 */
export const stubPopoverMethods = () => {
  window.HTMLElement.prototype.showPopover = function () { if (!shown.has(this)) toggle(this, 'open') }
  window.HTMLElement.prototype.hidePopover = function () { if (shown.has(this)) toggle(this, 'closed') }
  document.addEventListener('click', invoke)
}

/** Takes the stand-ins away again and forgets every popover shown. */
export const restorePopoverMethods = () => {
  delete window.HTMLElement.prototype.showPopover
  delete window.HTMLElement.prototype.hidePopover
  document.removeEventListener('click', invoke)
  shown.clear()
}

/**
 * @param {HTMLElement} popover
 * @returns {boolean} whether the popover is shown
 */
export const isPopoverOpen = popover => shown.has(popover)

/** @returns {HTMLElement[]} the popovers shown, in the order they opened */
export const openPopovers = () => [...shown]
