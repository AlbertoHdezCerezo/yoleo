import { BaseEvent } from '../../../../src/lib/events/index.js'

class DownloadChanged extends BaseEvent {
  static {
    this.named('dsl.download.changed')
    this.field('status', String, { required: true })
    this.field('percent', Number)
    this.validates('percentOnlyWhileRunning')
  }

  percentOnlyWhileRunning (errors) { if (this.percent !== null && this.status !== 'running') errors.add('percent', 'percentOnlyWhileRunning') }
}

const names = fieldDeclarations => fieldDeclarations.map(({ name }) => name)

describe('EventDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(DownloadChanged.definition).toBe(DownloadChanged.definition)
      expect(DownloadChanged.definition.owner).toBe(DownloadChanged)
    })

    test("lets a subclass add to its parent's without changing it", () => {
      class DownloadFinished extends DownloadChanged {
        static {
          this.named('dsl.download.finished')
          this.field('finishedAt', String)
        }
      }

      expect(names(DownloadFinished.definition.fieldDeclarations)).toEqual(['status', 'percent', 'finishedAt'])
      expect(names(DownloadChanged.definition.fieldDeclarations)).toEqual(['status', 'percent'])
      expect(DownloadChanged.definition.name).toBe('dsl.download.changed')
    })
  })

  describe('.named', () => {
    test('declares the name', () => {
      expect(DownloadChanged.definition.name).toBe('dsl.download.changed')
    })
  })

  describe('.field', () => {
    test('declares the field', () => {
      expect(names(DownloadChanged.definition.fieldDeclarations)).toContain('status')
    })
  })

  describe('.validates', () => {
    test('declares the rules, pointing their errors at the field', () => {
      const errors = DownloadChanged.definition.errorsFor(new DownloadChanged({ status: 'queued', percent: 10 }))

      expect(errors.map(({ field, rule }) => ({ field, rule }))).toEqual([{ field: 'percent', rule: 'percentOnlyWhileRunning' }])
    })
  })
})
