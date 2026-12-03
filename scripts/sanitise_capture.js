#!/usr/bin/env node
// Turns a HAR file captured with mitmproxy into a recording the tests can
// replay, with every secret replaced and every exchange about an item the
// capture did not create dropped (SE-5, SH-6). No dependencies.
//
//   node scripts/sanitise_capture.js <capture.har> <recording.json> \
//     --scenario upload-pdf --keep-ids <id>,<id> \
//     [--from 2026-12-03T11:25:00Z --to 2026-12-03T11:25:30Z] \
//     [--events <events.log>]
//
// It finishes by searching its own output for every secret it replaced and
// fails (exit code 1, nothing written) if any is still there.
// See src/lib/remarkable_cloud/PROTOCOL.md, "Observing the cloud".

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g
const JWT = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const EVENTS_ID = /\/doc\/v2\/events\/([0-9a-f]{64})/g

export const FAKE = {
  email: 'test@example.com',
  accountId: 'auth0|000000000000000000000000',
  deviceId: '00000000-0000-4000-8000-0000000000d1',
  userName: 'Test User'
}

const KEPT_HOST = /(^|\.)remarkable\.(com|engineering)$/
const DROPPED_HOST = /(store-services-prod|ecom\.store)\.remarkable\.com$/
const DROPPED_PATH = /\.(js|css|png|svg|ico|woff2?|webmanifest|map)$|\/assets\/|\/_vercel\/|\/_next\/|\/api\/files\/image\//
const KEPT_REQUEST_HEADERS = ['authorization', 'content-type', 'cookie', 'origin', 'rm-filename', 'rm-meta', 'rm-source', 'x-goog-hash']
const KEPT_RESPONSE_HEADERS = ['access-control-allow-credentials', 'access-control-allow-origin', 'content-type', 'location', 'rm-token-ttl-hint', 'set-cookie', 'x-goog-hash', 'x-ratelimit-limit']
const SECRET_KEY = /token|secret|password|signature|credential|^code$|^state$/i
const PERSONAL_USER_FIELDS = ['name', 'givenName', 'familyName', 'organization', 'organizationDisplayName']
const TEXT_TYPE = /json|text|xml|javascript|x-www-form-urlencoded|event-stream/

// Secrets found while sanitising: original value -> placeholder.
class Secrets {
  constructor () { this.map = new Map() }

  add (original, placeholder) {
    if (typeof original !== 'string' || original.length < 6 || original === placeholder) return placeholder
    if (!this.map.has(original)) this.map.set(original, placeholder)
    return this.map.get(original)
  }

  replaceIn (text) {
    let out = text
    for (const [original, placeholder] of [...this.map].sort((a, b) => b[0].length - a[0].length)) {
      out = out.split(original).join(placeholder)
    }
    return out
  }
}

function decodeJwt (token) {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(Buffer.from(payload, 'base64').toString('utf8'))
  } catch {
    return null
  }
}

function jwtPlaceholder (claims) {
  if (!claims) return 'TOKEN'
  if (claims.exp && claims['device-id']) return 'SESSION-TOKEN'
  if (claims['device-id']) return 'DEVICE-TOKEN'
  return 'USER-TOKEN'
}

function collectIdentity (value, secrets) {
  if (!value || typeof value !== 'object') return
  for (const [key, inner] of Object.entries(value)) {
    if (typeof inner === 'string') {
      if (/^(sub|auth0-userid|user_id|userId)$/.test(key)) secrets.add(inner, FAKE.accountId)
      else if (/^device-id$/.test(key)) secrets.add(inner, FAKE.deviceId)
      else if (/email/i.test(key)) secrets.add(inner, FAKE.email)
      else if (/^(name|nickname|given_name|family_name)$/.test(key)) secrets.add(inner, FAKE.userName)
    } else {
      collectIdentity(inner, secrets)
    }
  }
}

function collectJwts (text, secrets) {
  for (const token of text.match(JWT) || []) {
    const claims = decodeJwt(token)
    secrets.add(token, jwtPlaceholder(claims))
    collectIdentity(claims, secrets)
  }
}

function headerMap (headers) {
  const map = {}
  for (const { name, value } of headers || []) {
    const key = name.toLowerCase()
    map[key] = key in map ? `${map[key]}\n${value}` : value
  }
  return map
}

function bodyText (part) {
  if (!part) return ''
  if (part.encoding === 'base64') return Buffer.from(part.text || '', 'base64').toString('utf8')
  return part.text || ''
}

function walkJson (value, visit, key = null) {
  if (Array.isArray(value)) return value.map(item => walkJson(item, visit, key))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = walkJson(v, visit, k)
    return visit(out, key)
  }
  return visit(value, key)
}

// First pass: learn every secret in the capture, so the second pass can
// replace it wherever it appears (headers, URLs, bodies).
export function collectSecrets (entries, secrets = new Secrets()) {
  for (const entry of entries) {
    const { request, response } = entry
    const url = new URL(request.url)
    const requestHeaders = headerMap(request.headers)
    const responseHeaders = headerMap(response.headers)
    const texts = [request.url, ...Object.values(requestHeaders), ...Object.values(responseHeaders), bodyText(request.postData), bodyText(response.content)]

    for (const text of texts) collectJwts(text, secrets)
    const bearer = /^Bearer (.+)$/i.exec(requestHeaders.authorization || '')
    if (bearer) secrets.add(bearer[1], jwtPlaceholder(decodeJwt(bearer[1])))

    for (const pair of (requestHeaders.cookie || '').split(/;\s*/)) {
      const [name, ...rest] = pair.split('=')
      if (rest.length) secrets.add(rest.join('='), `${name.toUpperCase()}-COOKIE`)
    }
    for (const line of (responseHeaders['set-cookie'] || '').split('\n')) {
      const match = /^([^=]+)=([^;]*)/.exec(line)
      if (match) secrets.add(match[2], `${match[1].toUpperCase()}-COOKIE`)
    }
    for (const [name, value] of url.searchParams) {
      if (SECRET_KEY.test(name) || /^X-Goog-/.test(name) || /remarkable\.com$/.test(url.hostname) === false) secrets.add(value, 'REDACTED')
      if (/^(code|state)$/.test(name)) secrets.add(value, 'REDACTED')
    }
    for (const text of texts) {
      for (const match of text.matchAll(EVENTS_ID)) secrets.add(match[1], 'EVENTS-ID')
      for (const email of text.match(EMAIL) || []) if (!email.endsWith('@example.com')) secrets.add(email, FAKE.email)
    }
    if (request.method === 'POST' && url.pathname === '/devices/v1' && response.status === 200) {
      secrets.add(bodyText(response.content).trim(), 'PAIRING-CODE')
    }
    for (const text of [bodyText(request.postData), bodyText(response.content)]) {
      let json
      try { json = JSON.parse(text) } catch { continue }
      walkJson(json, (value, key) => {
        if (typeof value === 'string' && key && SECRET_KEY.test(key)) secrets.add(value, `${key.replace(/([a-z])([A-Z])/g, '$1-$2').toUpperCase()}`)
        if (value && typeof value === 'object' && value.__typename === 'User') {
          for (const field of PERSONAL_USER_FIELDS) if (typeof value[field] === 'string') secrets.add(value[field], FAKE.userName)
          collectIdentity({ sub: value.sub, email: value.email }, secrets)
        }
        if (typeof value === 'string' && /^https:\/\/storage\.googleapis\.com\//.test(value)) {
          for (const [, param] of new URL(value).searchParams) secrets.add(param, 'REDACTED')
        }
        return value
      })
    }
  }
  return secrets
}

// Keeps, in an index file, only the lines about kept items; recomputes the
// root index's info line (entry count and size sum) for what is left.
function filterIndex (text, keptIds) {
  const lines = text.split('\n')
  const schema4 = lines[0] === '4'
  if (!/^[34]$/.test(lines[0])) return null
  if (schema4 && (lines[1] || '').split(':').length !== 4) return null
  const entries = lines.slice(schema4 ? 2 : 1).filter(Boolean)
  if (!entries.every(line => line.split(':').length === 5)) return null
  const isRoot = /^0:\.:/.test(lines[1] || '')
  const kept = entries.filter(line => keptIds.some(id => line.split(':')[2].startsWith(id)))
  if (kept.length === entries.length) return null
  const header = schema4
    ? [isRoot ? `0:.:${kept.length}:${kept.reduce((sum, line) => sum + Number(line.split(':')[4]), 0)}` : lines[1]]
    : []
  return [lines[0], ...header, ...kept, ''].join('\n')
}

function sanitiseBody (part, headers, secrets, keptIds, notes) {
  const type = headers['content-type'] || part?.mimeType || ''
  const raw = bodyText(part)
  if (!raw) return undefined
  if (!TEXT_TYPE.test(type) && !/\.(metadata|content|pagedata|docSchema)$/.test(headers['rm-filename'] || '')) {
    return { omitted: 'binary', bytes: part.size ?? raw.length }
  }
  let text = secrets.replaceIn(raw)
  const filtered = filterIndex(text, keptIds)
  if (filtered !== null) {
    text = filtered
    notes.push('index reduced to the kept items; its hash no longer matches')
  }
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function sanitiseHeaders (headers, kept, secrets) {
  const out = {}
  for (const name of kept) {
    if (!(name in headers)) continue
    let value = secrets.replaceIn(headers[name])
    if (name === 'cookie') {
      value = value.split(/;\s*/).filter(pair => /^appSession/.test(pair)).join('; ')
      if (!value) continue
    }
    if (name === 'set-cookie') value = value.split('\n').map(line => line.replace(/;\s*expires=[^;]*/i, '; Expires=<1 hour later>')).join('\n')
    out[name] = value
  }
  return out
}

function isKeptEntry (entry, from, to) {
  const url = new URL(entry.request.url)
  const at = new Date(entry.startedDateTime)
  if (from && at < from) return false
  if (to && at > to) return false
  if (!KEPT_HOST.test(url.hostname) || DROPPED_HOST.test(url.hostname)) return false
  if (DROPPED_PATH.test(url.pathname) || entry.request.method === 'OPTIONS') return false
  const type = headerMap(entry.response.headers)['content-type'] || ''
  return !(/text\/html/.test(type) && entry.response.status < 300)
}

function foreignIds (text, allowedIds) {
  return (text.match(UUID) || []).filter(id => !allowedIds.has(id))
}

// Parses the log written by the server-sent-events addon in PROTOCOL.md.
export function parseEventsLog (text) {
  const events = []
  for (const block of text.split(/^## /m).slice(1)) {
    const [headline, ...rest] = block.split('\n')
    const at = headline.split(' ')[0]
    for (const chunk of rest.join('\n').split(/\n\n+/)) {
      const event = /^event: (.*)$/m.exec(chunk)
      const data = /^data: ?(.*)$/m.exec(chunk)
      if (event) events.push({ at, event: event[1], data: data ? data[1] : '' })
    }
  }
  return events
}

export function sanitiseHar (har, options) {
  const { scenario, keepIds = [], from = null, to = null, eventsLog = null } = options
  const all = har.log.entries
  const secrets = collectSecrets(all)
  const entries = all.filter(entry => isKeptEntry(entry, from && new Date(from), to && new Date(to)))

  // Ids allowed in the output: the kept items, plus ids that only exist
  // inside them (page ids of a kept document, upload ids).
  const allowedIds = new Set([...keepIds, FAKE.deviceId, 'root', 'trash'])
  for (const entry of entries) {
    const name = headerMap(entry.request.headers)['rm-filename'] || headerMap(entry.response.headers)['rm-filename'] || ''
    if (keepIds.some(id => name.startsWith(id)) && !name.endsWith('.docSchema')) {
      for (const id of bodyText(entry.response.content).match(UUID) || []) allowedIds.add(id)
      for (const id of bodyText(entry.request.postData).match(UUID) || []) allowedIds.add(id)
    }
    for (const match of `${entry.request.url} ${bodyText(entry.request.postData)} ${bodyText(entry.response.content)}`.matchAll(/uploads(?:\/|%2F)([0-9a-f-]{36})/g)) allowedIds.add(match[1])
  }

  const exchanges = []
  let dropped = 0
  for (const entry of entries) {
    const url = new URL(entry.request.url)
    const requestHeaders = headerMap(entry.request.headers)
    const responseHeaders = headerMap(entry.response.headers)
    const notes = []
    const path = secrets.replaceIn(url.pathname) + (url.search ? '?' + [...url.searchParams.keys()].map(k => `${k}=${secrets.replaceIn(url.searchParams.get(k))}`).join('&') : '')
    const exchange = {
      at: entry.startedDateTime,
      request: {
        method: entry.request.method,
        host: url.hostname,
        path,
        headers: sanitiseHeaders(requestHeaders, KEPT_REQUEST_HEADERS, secrets),
        body: sanitiseBody(entry.request.postData, requestHeaders, secrets, keepIds, notes)
      },
      response: {
        status: entry.response.status,
        headers: sanitiseHeaders(responseHeaders, KEPT_RESPONSE_HEADERS, secrets),
        body: sanitiseBody(entry.response.content, { ...responseHeaders, 'rm-filename': requestHeaders['rm-filename'] || responseHeaders['rm-filename'] }, secrets, keepIds, notes)
      }
    }
    if (notes.length) exchange.notes = notes
    if (foreignIds(JSON.stringify(exchange), allowedIds).length) {
      dropped++
      continue
    }
    exchanges.push(exchange)
  }

  const recording = {
    scenario,
    recordedAt: (entries[0] || all[0])?.startedDateTime.slice(0, 10) ?? null,
    droppedExchanges: dropped,
    exchanges
  }
  if (eventsLog) {
    recording.events = parseEventsLog(eventsLog)
      .filter(event => event.event !== 'timeout')
      .filter(event => (!options.fromLocal || event.at >= options.fromLocal) && (!options.toLocal || event.at <= options.toLocal))
      .filter(event => !foreignIds(event.data, allowedIds).length)
  }
  return { recording, secrets }
}

// Returns every replaced secret (and any e-mail address or token) still in
// the text. An empty list means the output is safe to commit.
export function findLeaks (text, secrets) {
  const leaks = []
  for (const original of secrets.map.keys()) if (text.includes(original)) leaks.push(`${original.slice(0, 4)}… (${secrets.map.get(original)})`)
  for (const email of text.match(EMAIL) || []) if (!email.endsWith('@example.com')) leaks.push(`an e-mail address (${email.split('@')[1]})`)
  for (const token of text.match(JWT) || []) leaks.push(`a token (${token.slice(0, 6)}…)`)
  return leaks
}

function parseArgs (argv) {
  const [input, output, ...rest] = argv
  const options = { input, output }
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i].replace(/^--/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase())
    options[key] = rest[i + 1]
  }
  options.keepIds = options.keepIds ? options.keepIds.split(',').filter(Boolean) : []
  return options
}

function main () {
  const options = parseArgs(process.argv.slice(2))
  if (!options.input || !options.output || !options.scenario) {
    console.error('usage: node scripts/sanitise_capture.js <capture.har> <recording.json> --scenario <name> [--keep-ids <id,…>] [--from <iso>] [--to <iso>] [--events <events.log> --from-local HH:MM:SS --to-local HH:MM:SS]')
    process.exit(2)
  }
  const har = JSON.parse(readFileSync(options.input, 'utf8'))
  const eventsLog = options.events ? readFileSync(options.events, 'utf8') : null
  const { recording, secrets } = sanitiseHar(har, { ...options, eventsLog })
  const text = JSON.stringify(recording, null, 2) + '\n'
  const leaks = findLeaks(text, secrets)
  if (leaks.length) {
    console.error(`Refusing to write ${options.output}: ${leaks.length} secret(s) still present:\n  ${leaks.join('\n  ')}`)
    process.exit(1)
  }
  writeFileSync(options.output, text)
  console.log(`${options.output}: ${recording.exchanges.length} exchange(s) kept, ${recording.droppedExchanges} dropped, ${secrets.map.size} secret(s) replaced`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
