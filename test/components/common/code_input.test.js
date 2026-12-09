/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { CodeInputController } from '../../../src/components/common/code_input_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

// Made-up codes only (SE-5).
const FAKE_CODE = 'ABCD1234'
const LABELLED = { values: { label: 'Pairing code' } }

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

/**
 * What the browser does when text is typed, pasted or deleted: edits the
 * value at the selection, then fires `input`.
 */
const edit = async (field, text, inputType, [start, end] = [field.selectionStart, field.selectionEnd]) => {
  field.setRangeText(text, start, end, 'end')
  field.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType }))
  await nextTick()
}
const type = (field, text) => edit(field, text, 'insertText')
const paste = (field, text) => edit(field, text, 'insertFromPaste')
const backspace = field => edit(field, '', 'deleteContentBackward', [field.selectionStart - 1, field.selectionStart])
const deleteForward = field => edit(field, '', 'deleteContentForward', [field.selectionStart, field.selectionStart + 1])

const press = async (field, key, options = {}) => {
  field.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options }))
  await nextTick()
}

// jsdom lays nothing out: each box is given a place, 48px apart (a 40px box and its gap).
const BOX_PITCH = 48
const layOut = boxes => boxes.forEach((box, index) => {
  box.getBoundingClientRect = () => ({ left: index * BOX_PITCH, right: index * BOX_PITCH + 40 })
})

/** A press on the field, over the box at that index; `button` 2 is a right-click. */
const pressBox = async (field, index, button = 0) => {
  const event = new window.MouseEvent('pointerdown', { clientX: index * BOX_PITCH + 20, button, bubbles: true, cancelable: true })
  field.dispatchEvent(event)
  await nextTick()
  return event
}

const parts = (element) => ({
  field: element.querySelector('input'),
  boxes: [...element.querySelectorAll('[data-active]')],
  letters: () => [...element.querySelectorAll('[data-active]')].map(box => box.textContent).join(''),
  active: () => [...element.querySelectorAll('[data-active]')].findIndex(box => box.dataset.active === 'true'),
  selected: () => [...element.querySelectorAll('[data-active]')].flatMap((box, index) => (box.dataset.selected === 'true' ? [index] : []))
})

describe('CodeInput', () => {
  describe('.render', () => {
    test('renders one text input for a one-time code, with no maxlength', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const inputs = element.querySelectorAll('input')

      expect(inputs).toHaveLength(1)
      const [field] = inputs
      expect(field.getAttribute('type')).toBe('text')
      expect(field.getAttribute('autocomplete')).toBe('one-time-code')
      expect(field.getAttribute('autocapitalize')).toBe('characters')
      expect(field.getAttribute('autocorrect')).toBe('off')
      expect(field.getAttribute('spellcheck')).toBe('false')
      expect(field.hasAttribute('maxlength')).toBe(false)
      expect(field.hasAttribute('readonly')).toBe(false)
    })

    test('draws eight hidden boxes, with a hidden separator after the fourth', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const [, ...drawn] = element.children
      const { boxes } = parts(element)

      expect(boxes).toHaveLength(8)
      expect(drawn).toHaveLength(9)
      drawn.forEach(part => expect(part.getAttribute('aria-hidden')).toBe('true'))
      expect(drawn[4].hasAttribute('data-active')).toBe(false)
      expect(drawn.indexOf(boxes[4])).toBe(5)
    })

    test('renders a div in the group, with every state off', async () => {
      const { element } = await mount(CodeInputController, LABELLED)

      expect(element.localName).toBe('div')
      expect(element.classList).toContain('tw:group/code-input')
      expect(element.dataset).toMatchObject({ inactive: 'false', invalid: 'false', focused: 'false' })
    })

    test('every box has the same classes, and its own state in data attributes', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { boxes } = parts(element)

      boxes.forEach(box => expect(box.className).toBe(boxes[0].className))
      expect(boxes.map(box => box.dataset.active)).toEqual(['true', ...Array(7).fill('false')])
      expect(boxes.map(box => box.dataset.selected)).toEqual(Array(8).fill('false'))
    })

    test('inactive: the element says so, and the input is aria-disabled and readonly, not disabled', async () => {
      const { element } = await mount(CodeInputController, { ...LABELLED, inactive: true })
      const { field } = parts(element)

      expect(element.dataset.inactive).toBe('true')
      expect(field.getAttribute('aria-disabled')).toBe('true')
      expect(field.hasAttribute('readonly')).toBe(true)
      expect(field.hasAttribute('disabled')).toBe(false)
      field.focus()
      expect(document.activeElement).toBe(field)
    })

    test('invalid: the element says so, which turns every box red, and the input is aria-invalid', async () => {
      const { element } = await mount(CodeInputController, { ...LABELLED, invalid: true })
      const { field, boxes } = parts(element)

      expect(element.dataset.invalid).toBe('true')
      expect(field.getAttribute('aria-invalid')).toBe('true')
      boxes.forEach(box => expect(box.classList).toContain('tw:group-data-[invalid=true]/code-input:outline-danger'))
    })

    test('without inactive or invalid, the input has neither ARIA state', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field } = parts(element)

      expect(field.hasAttribute('aria-invalid')).toBe(false)
      expect(field.hasAttribute('aria-disabled')).toBe(false)
    })

    test('inputId, describedby, required and label reach the input', async () => {
      const { element } = await mount(CodeInputController, {
        values: { inputId: 'pairing-code', describedby: 'pairing-code-caption', required: true, label: 'Pairing code' }
      })
      const { field } = parts(element)

      expect(field.id).toBe('pairing-code')
      expect(field.getAttribute('aria-describedby')).toBe('pairing-code-caption')
      expect(field.getAttribute('aria-required')).toBe('true')
      expect(field.getAttribute('aria-label')).toBe('Pairing code')
    })

    test('with an inputId and no label, it is named by a label elsewhere', async () => {
      const { element } = await mount(CodeInputController, { values: { inputId: 'pairing-code' } })

      expect(parts(element).field.hasAttribute('aria-label')).toBe(false)
    })

    test('with neither a label nor an inputId, it is refused', () => {
      const error = errorFrom(() => CodeInputController.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--code-input')
    })

    test('renders only as a div', () => {
      expect(() => CodeInputController.render({ ...LABELLED, tag: 'span' })).toThrow(ArgumentError)
    })

    test('rendering again keeps the letters', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters } = parts(element)
      await type(field, 'ABCD')

      render(CodeInputController.render({ ...LABELLED, inactive: true }), element.parentElement)
      await nextTick()

      expect(element.dataset.inactive).toBe('true')
      expect(field.value).toBe('ABCD')
      expect(letters()).toBe('ABCD')
    })
  })

  describe('#input', () => {
    test('typing fills the boxes in order and moves the active box on', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters, active } = parts(element)

      await type(field, 'a')
      await type(field, 'b')
      await type(field, 'C')

      expect(letters()).toBe('abC')
      expect(active()).toBe(3)
    })

    test('drops spaces, hyphens and symbols, and keeps digits', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters, active } = parts(element)

      await type(field, 'A')
      await type(field, '-')
      await type(field, ' ')
      await type(field, '%')
      await type(field, '1')

      expect(field.value).toBe('A1')
      expect(letters()).toBe('A1')
      expect(active()).toBe(2)
    })

    test.each([
      ['abcd-1234', 'abcd1234'],
      ['ABCD 1234 X', 'ABCD1234']
    ])('pasting %p fills every box with %p, and puts the caret at the end', async (pasted, code) => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters, active } = parts(element)

      await paste(field, pasted)

      expect(field.value).toBe(code)
      expect(letters()).toBe(code)
      expect(field.selectionStart).toBe(8)
      expect(active()).toBe(7)
    })

    test('pasting over a selection replaces it', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters } = parts(element)
      await paste(field, FAKE_CODE)

      await edit(field, 'wx-yz', 'insertFromPaste', [2, 6])

      expect(letters()).toBe('ABwxyz34')
    })

    test('whoever listens after it reads the clean code', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const read = []
      element.parentElement.addEventListener('input', event => read.push(event.target.value))

      await paste(parts(element).field, 'abcd-1234')

      expect(read).toEqual(['abcd1234'])
    })

    test('Backspace empties the box before the caret, and Delete the one after', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters, active } = parts(element)
      await paste(field, FAKE_CODE)
      field.setSelectionRange(4, 4)

      await backspace(field)
      expect(letters()).toBe('ABC1234')
      expect(active()).toBe(3)

      await deleteForward(field)
      expect(letters()).toBe('ABC234')
      expect(active()).toBe(3)
    })

    test('in a full code, a letter typed inside it replaces the one after the caret', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters, active } = parts(element)
      await paste(field, FAKE_CODE)
      field.setSelectionRange(2, 2)

      await type(field, 'x')

      expect(letters()).toBe('ABxD1234')
      expect(active()).toBe(3)
    })

    test('in a full code, a letter typed at the end is dropped', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, letters } = parts(element)
      await paste(field, FAKE_CODE)

      await type(field, 'x')

      expect(letters()).toBe(FAKE_CODE)
    })

    test('the letters never reach an attribute or a value', async () => {
      const { element, component } = await mount(CodeInputController, LABELLED)
      const { field } = parts(element)
      await paste(field, FAKE_CODE)
      field.focus()
      await nextTick()

      const attributes = [element, ...element.querySelectorAll('*')].flatMap(node => [...node.attributes].map(({ value }) => value))
      attributes.forEach(value => expect(value.toUpperCase()).not.toContain('ABCD'))
      const values = ['inactive', 'invalid', 'focused', 'required', 'label', 'inputId', 'describedby', 'caret', 'selectionEnd']
        .map(name => String(component[`${name}Value`]))
      values.forEach(value => expect(value.toUpperCase()).not.toContain('ABCD'))
    })
  })

  describe('#move', () => {
    test.each([
      ['ArrowLeft', {}, 3],
      ['ArrowRight', {}, 5],
      ['Home', {}, 0],
      ['End', {}, 8],
      ['ArrowUp', {}, 0],
      ['ArrowDown', {}, 8],
      ['ArrowLeft', { altKey: true }, 0],
      ['ArrowRight', { metaKey: true }, 8]
    ])('%s %o puts the caret at %i', async (key, modifiers, caret) => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, active } = parts(element)
      await paste(field, FAKE_CODE)
      field.setSelectionRange(4, 4)

      await press(field, key, modifiers)

      expect(field.selectionStart).toBe(caret)
      expect(field.selectionEnd).toBe(caret)
      expect(active()).toBe(Math.min(caret, 7))
    })

    test('the caret never goes past the last letter', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, active } = parts(element)
      await type(field, 'AB')

      await press(field, 'ArrowRight')

      expect(field.selectionStart).toBe(2)
      expect(active()).toBe(2)
    })

    test('an arrow on a selection collapses it to that side', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field } = parts(element)
      await paste(field, FAKE_CODE)
      field.setSelectionRange(2, 5)

      await press(field, 'ArrowLeft')

      expect([field.selectionStart, field.selectionEnd]).toEqual([2, 2])
    })

    test('with Shift, the browser extends the selection', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field } = parts(element)
      const event = new window.KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true, bubbles: true, cancelable: true })

      field.dispatchEvent(event)

      expect(event.defaultPrevented).toBe(false)
    })
  })

  describe('#follow', () => {
    test('a selection gives the boxes inside it the selected state', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, selected, active } = parts(element)
      await paste(field, FAKE_CODE)

      field.setSelectionRange(2, 5)
      field.dispatchEvent(new Event('select', { bubbles: true }))
      await nextTick()

      expect(selected()).toEqual([2, 3, 4])
      expect(active()).toBe(2)
    })
  })

  describe('#pick', () => {
    test('pressing a filled box selects its letter, and focuses the input', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, boxes, selected, active } = parts(element)
      layOut(boxes)
      await paste(field, FAKE_CODE)
      field.blur()

      await pressBox(field, 2)

      expect(document.activeElement).toBe(field)
      expect([field.selectionStart, field.selectionEnd]).toEqual([2, 3])
      expect(selected()).toEqual([2])
      expect(active()).toBe(2)
    })

    test('pressing between two boxes picks the next one', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, boxes } = parts(element)
      layOut(boxes)
      await paste(field, FAKE_CODE)

      field.dispatchEvent(new window.MouseEvent('pointerdown', { clientX: 2 * BOX_PITCH + 44, button: 0, bubbles: true, cancelable: true }))
      await nextTick()

      expect([field.selectionStart, field.selectionEnd]).toEqual([3, 4])
    })

    test.each([
      ['an empty box', 6],
      ['past the last box', 9]
    ])('pressing %s puts the caret after the last letter', async (_, index) => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, boxes, selected, active } = parts(element)
      layOut(boxes)
      await type(field, 'AB')

      await pressBox(field, index)

      expect([field.selectionStart, field.selectionEnd]).toEqual([2, 2])
      expect(selected()).toEqual([])
      expect(active()).toBe(2)
    })

    test('a right-click is left to the browser, for its menu with Paste', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field, boxes } = parts(element)
      layOut(boxes)
      await paste(field, FAKE_CODE)

      const event = await pressBox(field, 2, 2)

      expect(event.defaultPrevented).toBe(false)
      expect([field.selectionStart, field.selectionEnd]).toEqual([8, 8])
    })

    test('inactive, pressing a box changes nothing', async () => {
      const { element } = await mount(CodeInputController, { ...LABELLED, inactive: true })
      const { field, boxes } = parts(element)
      layOut(boxes)

      await pressBox(field, 2)

      expect(document.activeElement).not.toBe(field)
    })
  })

  describe('#showFocus and #leave', () => {
    test('focusing the input shows the focus edge, and leaving it hides it', async () => {
      const { element } = await mount(CodeInputController, LABELLED)
      const { field } = parts(element)

      field.focus()
      await nextTick()
      expect(element.dataset.focused).toBe('true')

      field.blur()
      await nextTick()
      expect(element.dataset.focused).toBe('false')
    })
  })
})
