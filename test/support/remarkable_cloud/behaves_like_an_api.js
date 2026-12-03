import { BaseApi } from '../../../src/lib/remarkable_cloud/base_api/base_api.js'

const isErrorKind = (value) => value.prototype instanceof Error

/** The abstract classes BaseApi declares. */
const CLASSES = ['Account', 'FileSystem', 'Folder', 'Document']

// CloudError is only every kind's parent, and ArgumentError and
// NotImplementedError are bugs thrown by BaseApi itself: no API has its own.
const SHARED_ERRORS = ['CloudError', 'ArgumentError', 'NotImplementedError']

/** The error kinds each API has its own subclass of. */
const ERROR_KINDS = Object.keys(BaseApi)
  .filter((key) => isErrorKind(BaseApi[key]) && !SHARED_ERRORS.includes(key))

const membersOf = (Class) => Object.getOwnPropertyNames(Class.prototype)
  .filter((member) => member !== 'constructor')

// The function behind a member (a method or a getter), from the nearest
// prototype that defines it, without calling a getter. A getter is looked up
// as a getter, so a setter alone does not count as implementing it.
const implementationOf = (prototype, member, kind) => {
  if (prototype === null) return undefined

  const descriptor = Object.getOwnPropertyDescriptor(prototype, member)
  if (descriptor) return descriptor[kind]
  return implementationOf(Object.getPrototypeOf(prototype), member, kind)
}

const kindOf = (Base, member) => Object.getOwnPropertyDescriptor(Base.prototype, member).get ? 'get' : 'value'

/**
 * The checks every API namespace passes, as `[title, check]` pairs; a check
 * throws when the namespace breaks it:
 * - every class BaseApi declares has the namespace's own subclass, named
 *   `<Namespace>.<Class>`, overriding every member the BaseApi class declares
 *   (all abstract for now; a member BaseApi later implements itself is
 *   left out of this check by the ticket that moves it there);
 * - every error kind but CloudError, ArgumentError and NotImplementedError has the
 *   namespace's own subclass, named `<Namespace>.<Kind>`, as retryable as
 *   the kind.
 *
 * @param {typeof BaseApi} namespace an API namespace extending BaseApi
 * @returns {Array<[string, () => void]>}
 */
export function apiContract (namespace) {
  const prefix = namespace.name

  const classChecks = CLASSES.flatMap((className) => {
    const Base = BaseApi[className]

    return [
      [`defines ${prefix}.${className}, extending BaseApi.${className}`, () => {
        expect(namespace[className].prototype).toBeInstanceOf(Base)
        expect(namespace[className].name).toBe(`${prefix}.${className}`)
      }],
      ...membersOf(Base).map((member) => [`${prefix}.${className} implements ${member}`, () => {
        const kind = kindOf(Base, member)
        const implementation = implementationOf(namespace[className].prototype, member, kind)

        expect(implementation).toBeInstanceOf(Function)
        expect(implementation).not.toBe(implementationOf(Base.prototype, member, kind))
      }])
    ]
  })

  const errorChecks = ERROR_KINDS.map((kind) => [`defines ${prefix}.${kind}, extending BaseApi.${kind}`, () => {
    expect(namespace[kind].prototype).toBeInstanceOf(BaseApi[kind])
    expect(new namespace[kind]('went wrong').name).toBe(`${prefix}.${kind}`)
    expect(new namespace[kind]('went wrong').retryable).toBe(new BaseApi[kind]('went wrong').retryable)
  }])

  return [...classChecks, ...errorChecks]
}

/**
 * The contract suite: proves an API namespace implements BaseApi. Each API's
 * tests call it, so every API is held to exactly the same interface.
 *
 * @example
 * // test/lib/remarkable_cloud/web_api/web_api.test.js
 * behavesLikeAnApi(WebApi)
 *
 * @param {typeof BaseApi} namespace an API namespace extending BaseApi
 * @returns {void}
 */
export function behavesLikeAnApi (namespace) {
  describe(`${namespace.name} behaves like an API`, () => {
    test.each(apiContract(namespace))('%s', (_, check) => check())
  })
}
