import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { WebApi } from '../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import {
  AccessLostError,
  NetworkError,
  ProtocolError,
  eventsApiErrorFrom
} from '../../../../src/lib/remarkable_cloud/events_api/errors.js'

describe('EventsApi errors', () => {
  test.each([
    ['NetworkError', NetworkError, BaseApi.NetworkError, true],
    ['AccessLostError', AccessLostError, BaseApi.AccessLostError, false],
    ['ProtocolError', ProtocolError, BaseApi.ProtocolError, false]
  ])('%s extends BaseApi\'s kind, is named after EventsApi, and is retryable as its kind', (name, Kind, BaseKind, retryable) => {
    const error = new Kind('events: failed')

    expect(error).toBeInstanceOf(BaseKind)
    expect(error.name).toBe(`EventsApi.${name}`)
    expect(error.retryable).toBe(retryable)
  })
})

describe('eventsApiErrorFrom', () => {
  test.each([
    ['a WebApi.NetworkError', new WebApi.NetworkError('GET events address: HTTP 503'), NetworkError],
    ['a WebApi.AccessLostError', new WebApi.AccessLostError('signed out', { reason: 'signed-out' }), AccessLostError],
    ['a WebApi.ProtocolError', new WebApi.ProtocolError('graphql LibraryGeneration: unexpected answer'), ProtocolError],
    ['a WebApi.CloudRejectedError', new WebApi.CloudRejectedError('graphql LibraryGeneration: rejected', { code: 'VALIDATION_ERROR' }), ProtocolError]
  ])('turns %s into the EventsApi error of its kind, with the original as its cause', (_, webApiError, Kind) => {
    const error = eventsApiErrorFrom(webApiError)

    expect(error).toBeInstanceOf(Kind)
    expect(error.cause).toBe(webApiError)
    expect(error.message).toBe(webApiError.message)
  })

  test('keeps the reason of an AccessLostError', () => {
    expect(eventsApiErrorFrom(new WebApi.AccessLostError('signed out', { reason: 'signed-out' })).reason).toBe('signed-out')
  })

  test.each([
    ['an EventsApi error', new ProtocolError('libUpdateV2: unreadable event')],
    ['an error that is not the cloud\'s', new TypeError('a bug')]
  ])('returns %s as it is', (_, error) => {
    expect(eventsApiErrorFrom(error)).toBe(error)
  })
})
