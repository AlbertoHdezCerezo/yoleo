import { jest } from '@jest/globals'
import { NoAccount } from '../../../../src/app/events/account/no_account.js'
import { DownloadStarted } from '../../../../src/app/events/downloads/download_started.js'
import { StartDownload } from '../../../../src/app/events/downloads/start_download.js'
import { MockApplicationContext } from '../../../../src/app/context/mock/mock_application_context.js'
import { StartManager } from '../../../../src/app/managers/downloads/start_manager.js'
import { EventRejected } from '../../../../src/lib/events/index.js'

const LINK = 'https://arxiv.org/pdf/1706.03762.pdf'

describe('StartManager', () => {
  describe('.trigger', () => {
    test.each([
      [DownloadStarted, { download: { id: 'download-1' }, attempt: { id: 'attempt-1' } }],
      [NoAccount, {}]
    ])('sends a StartDownload and gives the background’s %p', async (Reply, fields) => {
      const context = new MockApplicationContext({ replyDelayMs: 0 })
      const answer = jest.fn(event => context.replyTo(event, Reply, fields))
      context.answer(StartDownload, answer)

      const reply = await StartManager.trigger(context, { link: LINK, name: 'Attention', folderPath: '/Papers', folderForSite: true })

      expect(reply).toBeInstanceOf(Reply)
      expect(answer.mock.calls[0][0]).toMatchObject({ link: LINK, name: 'Attention', folderPath: '/Papers', folderForSite: true, folderAsDefault: false })
    })

    test('gives an EventRejected for a link that is not a web address, sending nothing', async () => {
      const context = new MockApplicationContext({ replyDelayMs: 0 })
      const answer = jest.fn()
      context.answer(StartDownload, answer)

      expect(await StartManager.trigger(context, { link: 'attention is all you need' })).toBeInstanceOf(EventRejected)
      expect(answer).not.toHaveBeenCalled()
    })
  })
})
