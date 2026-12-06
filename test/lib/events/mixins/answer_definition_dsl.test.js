import { BaseAnswer } from '../../../../src/lib/events/index.js'

class StartDownloadAnswer extends BaseAnswer {
  static {
    this.named('dsl.downloads.start.answer')
    this.outcome('started', { download: [Object, { required: true }] })
    this.outcome('noAccount')
  }
}

const names = fields => fields.map(({ name }) => name)

describe('AnswerDefinitionDsl', () => {
  describe('.outcome', () => {
    test('declares the outcome and the fields it carries', () => {
      expect(names(StartDownloadAnswer.definition.fieldsFor({ outcome: 'started' }))).toEqual(['outcome', 'download'])
      expect(names(StartDownloadAnswer.definition.fieldsFor({ outcome: 'noAccount' }))).toEqual(['outcome'])
    })

    test('adds to the outcomes every answer has, without changing BaseAnswer', () => {
      expect(names(StartDownloadAnswer.definition.fieldsFor({ outcome: 'invalid' }))).toEqual(['outcome', 'validationErrors'])
      expect(names(BaseAnswer.definition.fieldsFor({ outcome: 'started' }))).toEqual(['outcome'])
    })
  })
})
