// The API: POST /api/write turns text into a game, POST /api/read turns it back. Everything else on the site is plain files.
// It uses the same two files as the page, so both always agree. It keeps and logs nothing.
import '../site/rules.js'
import '../site/translate.js'
const { write, read, pgn, link, unlink, Unreadable } = globalThis.Translate

// Translating is work, and a free Worker gets little time for it. The page has no such limit, and neither has your own copy.
export const BYTES = 1000, INPUT = 20000

const open = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
class Problem extends Error { constructor(status, message, headers) { super(message); this.status = status; this.headers = headers } }

// Stops reading at the limit, so nobody can send a gigabyte.
async function body(request) {
  const parts = []
  let size = 0
  for await (const part of request.body || []) {
    size += part.length
    if (size > INPUT) throw new Problem(413, `That's too much. ${INPUT.toLocaleString('en')} bytes is the most.`)
    parts.push(part)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const p of parts) { all.set(p, at); at += p.length }
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(all) } catch { throw new Problem(400, 'This is not UTF-8 text.') }
}

const jobs = {
  '/api/write': {
    field: 'text',
    async run(text, origin) {
      const size = new TextEncoder().encode(text).length
      if (size > BYTES) throw new Problem(413, `This text is ${size.toLocaleString('en')} bytes, and ${BYTES.toLocaleString('en')} is the most here. The page at ${origin} takes 50,000 characters.`)
      const games = await write(text)
      const moves = games.reduce((n, g) => n + Math.ceil(g.sans.length / 2), 0)
      return { plain: pgn(games), full: { pgn: pgn(games), link: `${origin}/#${link(games)}`, games: games.length, moves } }
    }
  },
  '/api/read': {
    field: 'game',
    async run(game) {
      const moves = /^\s*(?:https?:\/\/\S+)?#(\S+)\s*$/.exec(game)
      const { text } = await read(moves ? unlink(moves[1]) || '' : game)
      return { plain: text, full: { text } }
    }
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), job = jobs[url.pathname.replace(/\/$/, '')]
    const json = /\bjson\b/i.test(request.headers.get('Content-Type') || '')
    const answer = (status, value, headers = {}) => json
      ? Response.json(value.full, { status, headers: { ...open, ...headers } })
      : new Response(value.plain, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', ...open, ...headers } })
    try {
      if (!job) throw new Problem(404, `There's nothing here. See ${url.origin}/api`)
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...open, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } })
      if (request.method !== 'POST') throw new Problem(405, `Use POST. See ${url.origin}/api`, { Allow: 'POST, OPTIONS' })
      const who = request.headers.get('CF-Connecting-IP') || 'nobody'
      if (env.LIMIT && !(await env.LIMIT.limit({ key: who })).success) throw new Problem(429, "That's more than 60 a minute. Wait a moment.", { 'Retry-After': '60' })
      let input = await body(request)
      if (json) {
        try { input = JSON.parse(input)?.[job.field] } catch { throw new Problem(400, 'This is not JSON.') }
        if (typeof input !== 'string') throw new Problem(400, `Send {"${job.field}": "…"}.`)
      }
      if (!input) throw new Problem(400, 'There is nothing in this.')
      return answer(200, await job.run(input, url.origin))
    } catch (e) {
      // A sentence for people goes out. A bug doesn't: it stays a 500, without details.
      const known = e instanceof Problem || e instanceof Unreadable, message = known ? e.message : 'Something broke on our side.'
      return answer(known ? e.status || 422 : 500, { plain: message + '\n', full: { error: message } }, e.headers)
    }
  }
}
