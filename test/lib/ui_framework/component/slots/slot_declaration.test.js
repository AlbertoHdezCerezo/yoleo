import { ComponentSlot } from '../../../../../src/lib/ui_framework/component/slots/component_slot.js'
import { Slot } from '../../../../../src/lib/ui_framework/component/slots/slot.js'
import { SlotDeclaration } from '../../../../../src/lib/ui_framework/component/slots/slot_declaration.js'

const Icon = { render: () => 'an icon' }

describe('SlotDeclaration', () => {
  describe('constructor', () => {
    test('declares one optional part, untyped, by default', () => {
      const slotDeclaration = new SlotDeclaration('default')

      expect([slotDeclaration.name, slotDeclaration.many, slotDeclaration.required, slotDeclaration.component])
        .toEqual(['default', false, false, undefined])
    })

    test('keeps the options it is given', () => {
      const slotDeclaration = new SlotDeclaration('visuals', { many: true, required: true, component: Icon })

      expect([slotDeclaration.name, slotDeclaration.many, slotDeclaration.required, slotDeclaration.component])
        .toEqual(['visuals', true, true, Icon])
    })
  })

  describe('#instantiate', () => {
    test('gives a Slot for an untyped slot', () => {
      const slot = new SlotDeclaration('default').instantiate('Download')

      expect(slot).toBeInstanceOf(Slot)
      expect(slot).not.toBeInstanceOf(ComponentSlot)
      expect(slot.render()).toBe('Download')
    })

    test('gives a ComponentSlot for a slot typed to a component', () => {
      const slot = new SlotDeclaration('icon', { component: Icon }).instantiate({ values: { name: 'download' } })

      expect(slot).toBeInstanceOf(ComponentSlot)
      expect(slot.render()).toBe('an icon')
    })

    test('gives an empty slot when nothing was passed', () => {
      expect(new SlotDeclaration('default').instantiate(undefined).hasContent).toBe(false)
      expect(new SlotDeclaration('icon', { component: Icon }).instantiate(undefined).hasContent).toBe(false)
    })

    test('gives one slot per part for a repeated part', () => {
      const slots = new SlotDeclaration('visuals', { many: true, component: Icon }).instantiate([{}, {}])

      expect(slots).toHaveLength(2)
      expect(slots.every(slot => slot instanceof ComponentSlot)).toBe(true)
    })

    test('gives no slots for a repeated part when nothing was passed', () => {
      expect(new SlotDeclaration('items', { many: true }).instantiate(undefined)).toEqual([])
    })
  })
})
