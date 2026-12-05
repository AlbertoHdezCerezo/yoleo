/**
 * jsdom has no ResizeObserver (and no layout): a stand-in that records what
 * each observer watches, so a test can say an element's size changed.
 *
 * @example
 * beforeAll(() => { window.ResizeObserver = FakeResizeObserver })
 * FakeResizeObserver.resize(label)   // runs the callbacks of the observers watching it
 */
export class FakeResizeObserver {
  /** @type {Set<FakeResizeObserver>} the observers not disconnected yet */
  static observers = new Set()

  /** @type {ResizeObserverCallback} */
  #callback
  /** @type {Set<Element>} */
  #observed = new Set()

  /** @param {ResizeObserverCallback} callback */
  constructor (callback) {
    this.#callback = callback
    FakeResizeObserver.observers.add(this)
  }

  /** @param {Element} element */
  observe (element) {
    this.#observed.add(element)
  }

  /** @param {Element} element */
  unobserve (element) {
    this.#observed.delete(element)
  }

  disconnect () {
    this.#observed.clear()
    FakeResizeObserver.observers.delete(this)
  }

  /**
   * Runs the callback of every observer watching the element, as a browser does when its size changes.
   *
   * @param {Element} element
   */
  static resize (element) {
    [...this.observers].filter(observer => observer.#observed.has(element))
      .forEach(observer => observer.#callback([{ target: element }], observer))
  }
}
