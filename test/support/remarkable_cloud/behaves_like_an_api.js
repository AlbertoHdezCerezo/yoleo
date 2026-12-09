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

/** The members BaseApi implements itself, on top of the abstract ones: no API has to. */
const IMPLEMENTED_BY_BASE_API = ['FileSystem#folderTree', 'FileSystem#findFolderByPath']

// The abstract members a BaseApi class declares, which every API implements.
const membersOf = (className) => Object.getOwnPropertyNames(BaseApi[className].prototype)
  .filter((member) => member !== 'constructor' && !IMPLEMENTED_BY_BASE_API.includes(`${className}#${member}`))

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
 *   `<Namespace>.<Class>`, overriding every abstract member the BaseApi class
 *   declares (a member BaseApi implements itself, such as
 *   `FileSystem#findFolderByPath`, is left out);
 * - a member listed as `pending` (`'FileSystem#listFolders'`) is not
 *   implemented yet: it must still be BaseApi's, so a member implemented but
 *   left in the list fails, and so does an entry naming no member at all;
 * - every error kind but CloudError, ArgumentError and NotImplementedError has the
 *   namespace's own subclass, named `<Namespace>.<Kind>`, as retryable as
 *   the kind.
 *
 * @param {typeof BaseApi} namespace an API namespace extending BaseApi
 * @param {{ pending?: string[] }} [options] `pending`: the members, as
 *   `'<Class>#<member>'`, the namespace does not implement yet
 * @returns {Array<[string, () => void]>}
 */
export function apiContract (namespace, { pending = [] } = {}) {
  const prefix = namespace.name
  const declared = CLASSES.flatMap((className) => membersOf(className).map((member) => `${className}#${member}`))

  const classChecks = CLASSES.flatMap((className) => {
    const Base = BaseApi[className]

    return [
      [`defines ${prefix}.${className}, extending BaseApi.${className}`, () => {
        expect(namespace[className].prototype).toBeInstanceOf(Base)
        expect(namespace[className].name).toBe(`${prefix}.${className}`)
      }],
      ...membersOf(className).map((member) => {
        const kind = kindOf(Base, member)
        const implementationIn = (Class) => implementationOf(Class.prototype, member, kind)

        if (pending.includes(`${className}#${member}`)) {
          return [`${prefix}.${className} does not implement ${member} yet (pending)`, () => {
            expect(implementationIn(namespace[className])).toBe(implementationIn(Base))
          }]
        }

        return [`${prefix}.${className} implements ${member}`, () => {
          expect(implementationIn(namespace[className])).toBeInstanceOf(Function)
          expect(implementationIn(namespace[className])).not.toBe(implementationIn(Base))
        }]
      })
    ]
  })

  const pendingChecks = pending.map((entry) => [`pending ${entry} is a member BaseApi declares`, () => {
    expect(declared).toContain(entry)
  }])

  const errorChecks = ERROR_KINDS.map((kind) => [`defines ${prefix}.${kind}, extending BaseApi.${kind}`, () => {
    expect(namespace[kind].prototype).toBeInstanceOf(BaseApi[kind])
    expect(new namespace[kind]('went wrong').name).toBe(`${prefix}.${kind}`)
    expect(new namespace[kind]('went wrong').retryable).toBe(new BaseApi[kind]('went wrong').retryable)
  }])

  return [...classChecks, ...pendingChecks, ...errorChecks]
}

/**
 * The contract suite: proves an API namespace implements BaseApi. Each API's
 * tests call it, so every API is held to exactly the same interface.
 *
 * While an API is being built, `pending` lists the members it does not
 * implement yet, so the suite passes and still checks everything else. Each
 * ticket removes the members it implements; an API is complete when the list
 * is empty.
 *
 * @example
 * // test/lib/remarkable_cloud/web_api/web_api.test.js
 * behavesLikeAnApi(WebApi, { pending: ['FileSystem#listFolders', 'Folder#upload'] })
 *
 * @param {typeof BaseApi} namespace an API namespace extending BaseApi
 * @param {{ pending?: string[] }} [options] `pending`: the members, as
 *   `'<Class>#<member>'`, the namespace does not implement yet
 * @returns {void}
 */
export function behavesLikeAnApi (namespace, { pending } = {}) {
  describe(`${namespace.name} behaves like an API`, () => {
    test.each(apiContract(namespace, { pending }))('%s', (_, check) => check())
  })
}
