import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { RecordingsFolder } from '../../../../tools/recorder/cli/recordings_folder.js'
import { SafeguardError } from '../../../../tools/recorder/safeguards.js'

const WORKSPACE = '11111111-1111-4111-8111-111111111111'
const GRAPHQL_URL = 'https://app.remarkable.com/api/graphql'

// A sanitised recording, holding `note` in an answer.
const aRecording = (note) => `${JSON.stringify({
  scenario: 'made-up',
  recordedAt: '2026-12-05',
  workspaceId: WORKSPACE,
  exchanges: [{
    request: { method: 'POST', url: GRAPHQL_URL, headers: {}, json: [{ operationName: 'User', variables: {} }] },
    response: { status: 200, url: GRAPHQL_URL, headers: {}, json: [{ data: { note } }] }
  }]
})}\n`

describe('RecordingsFolder', () => {
  let folder
  beforeEach(() => { folder = join(mkdtempSync(join(tmpdir(), 'recordings-')), 'recordings') })
  afterEach(() => rmSync(join(folder, '..'), { recursive: true }))

  const aFolder = () => new RecordingsFolder(pathToFileURL(`${folder}/`))

  describe('#save', () => {
    test('writes the recording as <scenario>.json, making the folder', () => {
      const text = aRecording('nothing secret')
      aFolder().save('upload-pdf', text)

      expect(readFileSync(join(folder, 'upload-pdf.json'), 'utf8')).toBe(text)
    })

    test('writes nothing when the recording still holds something shaped like a secret', () => {
      expect(() => aFolder().save('upload-pdf', aRecording('someone@private.test'))).toThrow(SafeguardError)
      expect(existsSync(join(folder, 'upload-pdf.json'))).toBe(false)
    })
  })

  describe('#clear', () => {
    test('deletes every recording, and nothing else', () => {
      mkdirSync(folder)
      ;['connect.json', 'rename.json', 'notes.txt'].forEach((name) => writeFileSync(join(folder, name), '{}'))

      expect(aFolder().clear()).toBe(2)
      expect(readdirSync(folder)).toEqual(['notes.txt'])
    })

    test('deletes nothing when there is no folder yet', () => {
      expect(aFolder().clear()).toBe(0)
    })
  })
})
