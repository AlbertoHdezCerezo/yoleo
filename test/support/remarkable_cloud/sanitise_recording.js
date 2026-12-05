// Takes every secret and every personal value out of a recording of the
// reMarkable cloud before it is saved (SE-5, SH-6), and checks that none is
// left. The recorder (tools/recorder/) runs it in the browser, before a
// recording is offered for download; promises.test.js runs its check over
// every committed recording. It shares its rules with
// scripts/sanitise_capture.js, which turns a mitmproxy capture into a
// recording. No Node API: it runs in the browser too.

export const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
export const JWT = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g
export const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
export const EVENTS_ID = /\/doc\/v2\/events\/([0-9a-f]{64})/g

/** The fakes every recording holds instead of the real account. */
export const FAKE = {
  email: 'test@example.com',
  accountId: 'auth0|000000000000000000000000',
  deviceId: '00000000-0000-4000-8000-0000000000d1',
  userName: 'Test User'
}

export const KEPT_REQUEST_HEADERS = ['authorization', 'content-type', 'cookie', 'origin', 'rm-filename', 'rm-meta', 'rm-source', 'x-goog-hash']
export const KEPT_RESPONSE_HEADERS = ['access-control-allow-credentials', 'access-control-allow-origin', 'content-type', 'location', 'rm-token-ttl-hint', 'set-cookie', 'x-goog-hash', 'x-ratelimit-limit']
export const SECRET_KEY = /token|secret|password|signature|credential|^code$|^state$/i
export const PERSONAL_USER_FIELDS = ['name', 'givenName', 'familyName', 'organization', 'organizationDisplayName']

/** The headers a recording keeps: the capture's allowlist, never a cookie. */
const RECORDED_HEADERS = {
  request: KEPT_REQUEST_HEADERS.filter((name) => name !== 'cookie'),
  response: KEPT_RESPONSE_HEADERS.filter((name) => name !== 'set-cookie')
}

/** Where signed addresses point: every value of their query is a secret. */
const STORAGE_HOST = 'storage.googleapis.com'

const REDACTED = 'REDACTED'
const EVENTS_PLACEHOLDER = 'EVENTS-ID'
const TOKEN_PLACEHOLDER = 'TOKEN'
/** A placeholder, as a secret key's value is replaced with (`UPLOAD-TOKEN`). */
const PLACEHOLDER = /^[A-Z][A-Z-]*$/
const HEX_64 = /[0-9a-f]{64}/i
const FAKE_ID = /^00000000-0000-4000-8000-\d{12}$/
const FAKE_NAME = /^(Folder|Document|Item) \d+$/

/** Where the fake folders that stand in for a listing page trimmed empty are numbered from. */
const PLACEHOLDER_BASE = 900_000_000_000
const TRASH_ID = 'trash'

/** The `n`-th fake id, standing for an id of an item the run did not create. */
const fakeId = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

/**
 * @typedef {object} RecordedRequest one request as the library sent it
 * @property {string} method
 * @property {string} url
 * @property {Record<string, string>} headers
 * @property {unknown} [json] the body, when it is JSON
 * @property {string} [text] the body, when it is other text; the sanitiser drops it
 * @property {{ bytes: number }} [binary] the body's size, when it is a file
 */

/**
 * @typedef {object} RecordedChunk a piece of an event stream, as it arrived
 * @property {number} afterMs the time since the piece before, or since the answer for the first
 * @property {string} text
 */

/**
 * @typedef {object} RecordedResponse what the cloud answered
 * @property {number} status
 * @property {string} url where the request ended, after the redirects
 * @property {Record<string, string>} headers
 * @property {unknown} [json] the body, when it is JSON
 * @property {string} [text] the body, when it is other text; the sanitiser drops it
 * @property {{ chunks: RecordedChunk[], end: 'open' | 'ended' | 'broken' }} [stream]
 *   an event stream: its pieces, and how it finished (`open`: the library closed it)
 */

/** @typedef {{ request: RecordedRequest, response: RecordedResponse }} RecordedExchange */

/**
 * @typedef {object} Recording one scenario, as recorded
 * @property {string} scenario its name (`'upload-pdf'`)
 * @property {string} recordedAt the day it was recorded (`'2026-12-05'`)
 * @property {string} workspaceId the folder the recorder created for the run inside `/YoLeo-test`
 * @property {RecordedExchange[]} exchanges every request the library sent, and its answer, in order
 */

/**
 * Secrets found while sanitising: each original value and the placeholder
 * that replaces it, the same one wherever it appears, so a replayed answer
 * still leads to the request that uses it.
 */
export class Secrets {
  /** @type {Map<string, string>} original value → placeholder */
  map = new Map()

  /**
   * Remembers a secret; a value shorter than 6 characters is too common to be one.
   *
   * @param {unknown} original
   * @param {string} placeholder
   * @returns {string} the placeholder that replaces it: the first one it was given
   */
  add (original, placeholder) {
    if (typeof original !== 'string' || original.length < 6 || original === placeholder) return placeholder
    if (!this.map.has(original)) this.map.set(original, placeholder)
    return this.map.get(original)
  }

  /**
   * @param {string} text
   * @returns {string} the text with every secret replaced, the longest first
   */
  replaceIn (text) {
    return [...this.map]
      .sort(([a], [b]) => b.length - a.length)
      .reduce((out, [original, placeholder]) => out.split(original).join(placeholder), text)
  }
}

/**
 * The ids of the items the run created: the workspace, and every folder
 * (`CreateFolder`) and document (`CompleteUpload`) the recording answers as
 * new. The only ids a recording keeps as they are.
 *
 * @param {Recording} recording
 * @returns {Set<string>}
 */
export function idsCreatedIn ({ workspaceId, exchanges }) {
  const created = exchanges
    .flatMap(({ response }) => [response.json].flat())
    .flatMap((answer) => {
      const data = answer?.data ?? {}
      return [data.createFolder?.id, data.completeUpload]
    })
    .filter((id) => typeof id === 'string')
  return new Set([workspaceId, ...created])
}

/**
 * Takes every secret and every personal value out of a recording, then
 * checks that none is left:
 * - the account's e-mail address, id and name become `FAKE`'s;
 * - tokens, the values of secret keys (`uploadToken` → `UPLOAD-TOKEN`), the
 *   query of a signed storage address and the events address's id become
 *   placeholders;
 * - the id of every item the run did not create becomes a fake id, and its
 *   name a fake name ("Folder 3");
 * - every listing of folders (`folders`) keeps only `/YoLeo-test` (the
 *   workspace's parent) and what is inside it, so nothing of the rest of the
 *   library, not even its shape, is kept; a page left empty keeps one fake
 *   folder in the trash, so a replay pages as the run did;
 * - headers not on the allowlist, cookies included, are dropped, and so is
 *   any body that is neither JSON, a file's size nor an event stream.
 *
 * Each value is replaced the same way everywhere it appears. The values
 * replaced never leave this function: the leaks it reports name what kind of
 * value is left, never the value.
 *
 * @param {Recording} untrimmed the recording as the recorder wrote it down
 * @returns {{ recording: Recording, leaks: string[] }} the recording, and
 *   what is still in it; it is safe to save only when `leaks` is empty
 */
export function sanitiseRecording (untrimmed) {
  const kept = idsCreatedIn(untrimmed)
  const raw = trimFolderListings(untrimmed, kept)
  const secrets = new Secrets()
  const hiddenNames = new Set()
  const fakeNames = new Map()

  const hideItem = (node) => {
    hiddenNames.add(node.name)
    if (!fakeNames.has(node.id)) fakeNames.set(node.id, `${node.__typename ?? 'Item'} ${fakeNames.size + 1}`)
    return { ...node, name: fakeNames.get(node.id) }
  }

  const sanitiseNode = (node, key) => {
    if (key === 'user' || node.__typename === 'User') return fakeUser(node, secrets)
    if (typeof node.id === 'string' && typeof node.name === 'string' && !kept.has(node.id)) return hideItem(node)
    return Object.fromEntries(Object.entries(node).map(([name, value]) => (
      [name, typeof value === 'string' && SECRET_KEY.test(name) ? secrets.add(value, placeholderFor(name)) : value]
    )))
  }

  const structured = {
    ...raw,
    exchanges: raw.exchanges.map((exchange) => ({
      request: sanitiseMessage(exchange.request, RECORDED_HEADERS.request, sanitiseNode),
      response: sanitiseMessage(exchange.response, RECORDED_HEADERS.response, sanitiseNode)
    }))
  }
  const withAddresses = mapStrings(structured, (text) => redactAddress(text, secrets))

  collectTextSecrets(withAddresses, kept, secrets)
  const recording = JSON.parse(secrets.replaceIn(JSON.stringify(withAddresses)))

  return { recording, leaks: [...leaksIn(recording), ...replacedValuesIn(recording, secrets, hiddenNames)] }
}

/**
 * The sanitiser's own check: what in a recording looks like a secret or a
 * personal value, by its shape alone, so it also runs on recordings already
 * saved. Every id must be one the run created or a fake one, every name of
 * another item a fake one, every e-mail address and user field the fake one,
 * every signed address's query and secret key a placeholder; no token, no
 * 64-hex events id, no header off the allowlist, no body but JSON, a file's
 * size or an event stream.
 *
 * @param {Recording} recording
 * @returns {string[]} one line per leak, naming the exchange and the kind of
 *   value, never the value; empty when the recording is safe to commit
 */
export function leaksIn (recording) {
  const kept = idsCreatedIn(recording)

  return recording.exchanges.flatMap((exchange, index) => {
    const where = `exchange ${index}`
    const strings = stringsIn(exchange)
    const kinds = [
      ...messageLeaks(exchange.request, RECORDED_HEADERS.request, 'request'),
      ...messageLeaks(exchange.response, RECORDED_HEADERS.response, 'response'),
      ...strings.flatMap((text) => textLeaks(text, kept)),
      ...nodesIn(exchange).flatMap(({ node, key }) => nodeLeaks(node, key, kept))
    ]
    return [...new Set(kinds)].map((kind) => `${where}: ${kind}`)
  })
}

// Every `folders` listing cut down to the branch of the workspace's parent (`/YoLeo-test`) and the run's own items.
function trimFolderListings (raw, kept) {
  const listings = raw.exchanges
    .flatMap(({ response }) => [response.json].flat())
    .map((answer) => answer?.data?.folders?.nodes)
    .filter(Array.isArray)
  const parents = new Map(listings.flat().map(({ id, parentId }) => [id, parentId]))
  const roots = new Set([...kept, parents.get(raw.workspaceId)].filter(Boolean))
  const inBranch = (id, seen = new Set()) => roots.has(id) ||
    (parents.has(id) && !seen.has(id) && inBranch(parents.get(id), new Set([...seen, id])))

  let placeholders = 0
  // A page trimmed empty would end the paging early: one fake trashed folder, different on each page, keeps it going.
  const trimPage = (nodes) => {
    const branch = nodes.filter(({ id }) => inBranch(id))
    if (branch.length > 0 || nodes.length === 0) return branch
    placeholders += 1
    return [{ __typename: 'Folder', id: fakeId(PLACEHOLDER_BASE + placeholders), name: 'Folder 0', parentId: TRASH_ID }]
  }
  const trimAnswer = (answer) => {
    const folders = answer?.data?.folders
    if (!Array.isArray(folders?.nodes)) return answer
    return { ...answer, data: { ...answer.data, folders: { ...folders, nodes: trimPage(folders.nodes) } } }
  }

  return {
    ...raw,
    exchanges: raw.exchanges.map(({ request, response }) => ({
      request,
      response: response.json === undefined
        ? response
        : { ...response, json: Array.isArray(response.json) ? response.json.map(trimAnswer) : trimAnswer(response.json) }
    }))
  }
}

// One request or answer, with only the kept headers and bodies, its JSON nodes sanitised.
function sanitiseMessage (message, keptHeaders, sanitiseNode) {
  // `text` is left out: a web page or an error page may hold anything.
  const { headers = {}, json, binary, stream, text, ...rest } = message
  return {
    ...rest,
    headers: Object.fromEntries(Object.entries(headers).filter(([name]) => keptHeaders.includes(name.toLowerCase()))),
    ...(json !== undefined && { json: mapNodes(json, sanitiseNode) }),
    ...(binary !== undefined && { binary: { bytes: binary.bytes } }),
    ...(stream !== undefined && { stream })
  }
}

// The user node with the fakes in place of the account's id, address and name.
function fakeUser (node, secrets) {
  const fields = { sub: FAKE.accountId, email: FAKE.email, ...Object.fromEntries(PERSONAL_USER_FIELDS.map((field) => [field, FAKE.userName])) }
  return Object.fromEntries(Object.entries(node).map(([name, value]) => {
    if (!(name in fields) || typeof value !== 'string') return [name, value]
    secrets.add(value, fields[name])
    return [name, fields[name]]
  }))
}

// `uploadToken` → `UPLOAD-TOKEN`.
const placeholderFor = (key) => key.replace(/([a-z])([A-Z])/g, '$1-$2').toUpperCase()

// An HTTPS address with the values of its secret parameters (every one, on the storage host) redacted.
function redactAddress (text, secrets) {
  if (!text.startsWith('https://') || !URL.canParse(text)) return text

  const address = new URL(text)
  const secretNames = [...address.searchParams.keys()].filter((name) => isSecretParameter(address, name))
  if (secretNames.length === 0) return text

  secretNames.forEach((name) => {
    secrets.add(address.searchParams.get(name), REDACTED)
    address.searchParams.set(name, REDACTED)
  })
  return address.href
}

const isSecretParameter = (address, name) => address.host === STORAGE_HOST || SECRET_KEY.test(name) || /^X-Goog-/i.test(name)

// Secrets found by their shape in any text: tokens, e-mail addresses, the events id, ids of other items.
function collectTextSecrets (recording, kept, secrets) {
  let fakeIds = 0
  stringsIn(recording).forEach((text) => {
    ;(text.match(JWT) ?? []).forEach((token) => secrets.add(token, TOKEN_PLACEHOLDER))
    ;(text.match(EMAIL) ?? []).filter((email) => email !== FAKE.email).forEach((email) => secrets.add(email, FAKE.email))
    ;[...text.matchAll(EVENTS_ID)].forEach(([, id]) => secrets.add(id, EVENTS_PLACEHOLDER))
    ;(text.match(UUID) ?? []).filter((id) => !kept.has(id) && !secrets.map.has(id)).forEach((id) => {
      fakeIds += 1
      secrets.add(id, fakeId(fakeIds))
    })
  })
}

// Every replaced value still in the recording, and every hidden name, as a quoted JSON string.
function replacedValuesIn (recording, secrets, hiddenNames) {
  const text = JSON.stringify(recording)
  const values = [...secrets.map]
    .filter(([original]) => text.includes(original))
    .map(([, placeholder]) => `a value replaced with ${placeholder} is still present`)
  const names = [...hiddenNames].some((name) => text.includes(JSON.stringify(name)))
    ? ['a name of an item the run did not create is still present']
    : []
  return [...new Set([...values, ...names])]
}

function messageLeaks (message, keptHeaders, side) {
  const headers = Object.keys(message.headers ?? {}).filter((name) => !keptHeaders.includes(name.toLowerCase()))
  return [
    ...(headers.length > 0 ? [`a ${side} header off the allowlist`] : []),
    ...(message.text !== undefined ? [`a ${side} body that is not JSON`] : [])
  ]
}

function textLeaks (text, kept) {
  const emails = (text.match(EMAIL) ?? []).filter((email) => email !== FAKE.email)
  const ids = (text.match(UUID) ?? []).filter((id) => !kept.has(id) && !FAKE_ID.test(id))
  return [
    ...(emails.length > 0 ? ['an e-mail address other than the fake one'] : []),
    ...((text.match(JWT) ?? []).length > 0 ? ['something shaped like a token'] : []),
    ...(HEX_64.test(text) ? ['a 64-hex id, such as the events address\'s'] : []),
    ...(ids.length > 0 ? ['an id of an item the run did not create'] : []),
    ...addressLeaks(text)
  ]
}

function addressLeaks (text) {
  if (!text.startsWith('https://') || !URL.canParse(text)) return []

  const address = new URL(text)
  const unredacted = [...address.searchParams]
    .some(([name, value]) => isSecretParameter(address, name) && value !== REDACTED)
  return unredacted ? ['a secret parameter of an address'] : []
}

function nodeLeaks (node, key, kept) {
  if (key === 'user' || node.__typename === 'User') return userLeaks(node)

  const hiddenItem = typeof node.id === 'string' && typeof node.name === 'string' && !kept.has(node.id)
  const secretValues = Object.entries(node)
    .filter(([name, value]) => typeof value === 'string' && SECRET_KEY.test(name) && !PLACEHOLDER.test(value))
  return [
    ...(hiddenItem && !FAKE_NAME.test(node.name) ? ['a name of an item the run did not create'] : []),
    ...(secretValues.length > 0 ? ['the value of a secret key'] : [])
  ]
}

function userLeaks (node) {
  const fakes = [
    node.sub === undefined || node.sub === FAKE.accountId,
    node.email === undefined || node.email === FAKE.email,
    ...PERSONAL_USER_FIELDS.map((field) => [undefined, null, FAKE.userName].includes(node[field]))
  ]
  return fakes.every(Boolean) ? [] : ['a user field other than the fake one']
}

// The value with `visit(node, key)` applied to every object in it, innermost first.
function mapNodes (value, visit, key = null) {
  if (Array.isArray(value)) return value.map((item) => mapNodes(item, visit, key))
  if (value === null || typeof value !== 'object') return value

  const inner = Object.fromEntries(Object.entries(value).map(([name, child]) => [name, mapNodes(child, visit, name)]))
  return visit(inner, key)
}

// The value with `transform` applied to every string in it.
function mapStrings (value, transform) {
  if (typeof value === 'string') return transform(value)
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, transform))
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([name, child]) => [name, mapStrings(child, transform)]))
}

// Every string in the value.
function stringsIn (value) {
  if (typeof value === 'string') return [value]
  if (value === null || typeof value !== 'object') return []
  return Object.values(value).flatMap(stringsIn)
}

// Every object in the JSON bodies of an exchange, with the key it is under.
function nodesIn ({ request, response }) {
  const nodes = []
  const visit = (node, key) => {
    nodes.push({ node, key })
    return node
  }
  mapNodes(request.json, visit)
  mapNodes(response.json, visit)
  return nodes
}
