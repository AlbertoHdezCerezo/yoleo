import { Markdown } from '../../../../landing_page/bitacora/build/markdown.js'

describe('Markdown', () => {
  describe('#html', () => {
    test('gives every heading the id its words make', () => {
      expect(new Markdown('## Qué *es* YoLeo?\n\n### The `card`\n\nText.').html)
        .toBe('<h2 id="que-es-yoleo">Qué <em>es</em> YoLeo?</h2>\n<h3 id="the-card">The <code>card</code></h3>\n<p>Text.</p>\n')
    })
  })

  describe('#sections', () => {
    test('is its ## headings, in order, without the Markdown in them', () => {
      const sections = new Markdown('Intro.\n\n## Two *clicks*\n\n### Not this one\n\n## Nothing stored\n').sections

      expect(sections).toEqual([
        expect.objectContaining({ id: 'two-clicks', title: 'Two clicks' }),
        expect.objectContaining({ id: 'nothing-stored', title: 'Nothing stored' })
      ])
    })

    test('is empty for a text without them', () => {
      expect(new Markdown('Just a paragraph.').sections).toEqual([])
    })
  })

  describe('#readingMinutes', () => {
    test('is its words at 200 a minute, rounded up', () => {
      expect(new Markdown(Array(201).fill('word').join(' ')).readingMinutes).toBe(2)
    })

    test('is at least one', () => {
      expect(new Markdown('').readingMinutes).toBe(1)
    })
  })
})
