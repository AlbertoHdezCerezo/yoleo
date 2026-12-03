import { LoggingError } from '../../src/lib/logging/index.js'

/** For `toThrow`: matches a LoggingError with exactly this message. */
export const loggingError = (message) => expect.objectContaining({ name: LoggingError.name, message })
