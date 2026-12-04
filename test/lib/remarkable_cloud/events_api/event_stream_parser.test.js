import { EventStreamParser } from '../../../../src/lib/remarkable_cloud/events_api/event_stream_parser.js'
import { StreamEvent } from '../../../../src/lib/remarkable_cloud/events_api/stream_event.js'
import { RECORDED_EVENTS } from '../../../support/remarkable_cloud/web_cloud_stub.js'

const LIB_UPDATE = new StreamEvent({ type: 'libUpdate', data: '1796296310992930' })

// The events of `chunks`, pushed one after the other into one stream.
const eventsOf = (...chunks) => {
  const parser = new EventStreamParser()
  return chunks.flatMap((chunk) => parser.appendStreamText(chunk))
}

describe('EventStreamParser', () => {
  describe('#appendStreamText', () => {
    test('reads the recorded stream: a keep-alive, then a libUpdate and a libUpdateV2 per change', () => {
      const events = eventsOf(RECORDED_EVENTS)

      expect(events.map(({ type }) => type)).toStrictEqual([
        'timeout',
        'libUpdate', 'libUpdateV2',
        'libUpdate', 'libUpdateV2',
        'libUpdate', 'libUpdateV2',
        'libUpdate', 'libUpdateV2'
      ])
      expect(events[0]).toStrictEqual(new StreamEvent({ type: 'timeout', data: '' }))
      expect(JSON.parse(events[2].data).latestGeneration).toBe(1796296310992930)
    })

    test('reads several events in one chunk', () => {
      expect(eventsOf('event: libUpdate\ndata: 1\n\nevent: libUpdate\ndata: 2\n\n')).toStrictEqual([
        new StreamEvent({ type: 'libUpdate', data: '1' }),
        new StreamEvent({ type: 'libUpdate', data: '2' })
      ])
    })

    test('reads an event split across chunks, anywhere', () => {
      const text = 'event: libUpdate\ndata: 1796296310992930\n\n'
      const chunks = [...text]

      expect(eventsOf(...chunks)).toStrictEqual([LIB_UPDATE])
    })

    test('returns nothing until the empty line that ends an event', () => {
      const parser = new EventStreamParser()

      expect(parser.appendStreamText('event: libUpdate\ndata: 1796296310992930\n')).toStrictEqual([])
      expect(parser.appendStreamText('\n')).toStrictEqual([LIB_UPDATE])
    })

    test.each([
      ['\\r\\n', '\r\n'],
      ['\\r', '\r']
    ])('takes %s as a line break', (_, lineBreak) => {
      // The next chunk is what shows a final \r is not the first half of a \r\n.
      expect(eventsOf(['event: libUpdate', 'data: 1796296310992930', '', ''].join(lineBreak), 'event: next')).toStrictEqual([LIB_UPDATE])
    })

    test('reads a \\r\\n split between two chunks as one line break', () => {
      expect(eventsOf('event: libUpdate\r', '\ndata: 1796296310992930\r', '\n\r', '\n')).toStrictEqual([LIB_UPDATE])
    })

    test('joins the data lines of an event with line breaks', () => {
      expect(eventsOf('event: note\ndata: first\ndata: second\n\n')).toStrictEqual([new StreamEvent({ type: 'note', data: 'first\nsecond' })])
    })

    test('names an event without a type "message", as the standard does', () => {
      expect(eventsOf('data: 1\n\n')).toStrictEqual([new StreamEvent({ type: 'message', data: '1' })])
    })

    test('leaves out comments, other fields, and events with no data', () => {
      expect(eventsOf(': keep-alive\n\nid: 7\nretry: 1000\nevent: libUpdate\ndata: 1\n\nevent: empty\n\n')).toStrictEqual([
        new StreamEvent({ type: 'libUpdate', data: '1' })
      ])
    })
  })
})
