import { DocumentUrl } from '../../../src/lib/link_scraper/document_url.js'

describe('DocumentUrl', () => {
  describe('#fileName', () => {
    test.each([
      ['the last segment of the path, decoded', 'https://arxiv.org/papers/Attention%20paper.pdf', 'Attention paper.pdf'],
      ['the host when the path has no segment', 'https://arxiv.org/', 'arxiv.org'],
      ['the segment as written when its escape is malformed', 'https://arxiv.org/bad%E0.pdf', 'bad%E0.pdf']
    ])('gives %s', (_, url, name) => {
      expect(new DocumentUrl(url).fileName).toBe(name)
    })
  })

  describe('#documentName', () => {
    test.each([
      ['the last segment of the path, decoded, without its extension', 'https://arxiv.org/papers/Attention%20paper.pdf', 'Attention paper'],
      ['the segment as it is when it has no extension', 'https://example.com/download?id=123', 'download'],
      ['the host when the path has no segment', 'https://arxiv.org/', 'arxiv.org']
    ])('gives %s', (_, url, name) => {
      expect(new DocumentUrl(url).documentName).toBe(name)
    })
  })

  describe('#hostname', () => {
    test('gives the host without its port', () => {
      expect(new DocumentUrl('https://arxiv.org:8443/pdf/1706.03762').hostname).toBe('arxiv.org')
    })
  })
})
