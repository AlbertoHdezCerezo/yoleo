import { DeclarationError, DeclarationsError } from '../../../src/lib/declarations/index.js'

describe('DeclarationsError', () => {
  describe('#name', () => {
    test('is DeclarationsError', () => {
      expect(new DeclarationsError('went wrong').name).toBe('DeclarationsError')
    })
  })
})

describe('DeclarationError', () => {
  describe('constructor', () => {
    test('builds a DeclarationsError', () => {
      expect(new DeclarationError({ message: 'x', owner: 'CheckStage' })).toBeInstanceOf(DeclarationsError)
    })

    test('keeps the owner', () => {
      expect(new DeclarationError({ message: 'x', owner: 'CheckStage' }).owner).toBe('CheckStage')
    })

    test('keeps the cause', () => {
      const cause = new Error('bad name')

      expect(new DeclarationError({ message: 'x', owner: 'Button', cause }).cause).toBe(cause)
    })
  })

  describe('#name', () => {
    test('is DeclarationError', () => {
      expect(new DeclarationError({ message: 'x', owner: 'CheckStage' }).name).toBe('DeclarationError')
    })
  })
})
