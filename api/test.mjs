// node api/test.mjs, or with an address to ask the real one: node api/test.mjs https://300.heyalex.dev
import assert from 'node:assert/strict'
import worker, { BYTES } from './worker.js'
const online = process.argv[2], base = online || 'https://300.heyalex.dev'
const ask = (path, options, env = {}) => { const r = new Request(base + path, options); return online ? slowly(r) : worker.fetch(r, env) }
// The real one takes about 15 requests in ten seconds.
const slowly = async r => { await new Promise(done => setTimeout(done, 800)); return fetch(r) }
const post = (path, body, type) => ask(path, { method: 'POST', body, headers: type ? { 'Content-Type': type } : {} })
const json = async (path, value) => { const r = await post(path, JSON.stringify(value), 'application/json'); return [r.status, await r.json(), r] }
const curl = 'application/x-www-form-urlencoded'

const text = 'Meet me at noon. ♞ & 100% = "yes"\n'
const [s, made, r] = await json('/api/write', { text })
assert.equal(s, 200); assert.equal(made.games, 1); assert.ok(made.moves > 20); assert.equal(r.headers.get('Access-Control-Allow-Origin'), '*'); assert.equal(r.headers.get('Cache-Control'), 'no-store')
for (const game of [made.pgn, made.link, '#' + made.link.split('#')[1], made.pgn.split('\n\n')[1]]) assert.deepEqual((await json('/api/read', { game })).slice(0, 2), [200, { text }])
const plain = await post('/api/write', text, curl); assert.match(plain.headers.get('Content-Type'), /text\/plain/); const file = await plain.text(); assert.equal(file, made.pgn)
assert.equal(await (await post('/api/read', file, curl)).text(), text)
// The longest and the hardest to squeeze
const big = Array.from({ length: BYTES }, (_, i) => String.fromCharCode(33 + (i * 7919 + (i * i) % 97) % 94)).join('')
const [, much] = await json('/api/write', { text: big }); assert.equal((await json('/api/read', { game: much.pgn }))[1].text, big); assert.ok(much.pgn.length < 20000)

const bad = async (status, words, got) => { const [s, v] = await got; assert.equal(s, status); assert.match(v.error, words) }
await bad(413, /1,001 bytes/, json('/api/write', { text: big + 'x' })); await bad(413, /too much/, json('/api/read', { game: 'x'.repeat(30000) }))
await bad(400, /Send/, json('/api/write', { game: 'x' })); await bad(400, /Send/, json('/api/write', null)); await bad(400, /nothing/, json('/api/write', { text: '' }))
await bad(422, /no message/, json('/api/read', { game: '1. e4 e5' })); await bad(422, /damaged/, json('/api/read', { game: '#e4.e4' })); await bad(422, /no chess moves/, json('/api/read', { game: '#how' })); await bad(422, /broken character/, json('/api/write', { text: '\ud83d' }))
await bad(404, /\/api/, json('/api/nope', {}))
assert.equal((await post('/api/write', '{', 'application/json')).status, 400); assert.equal((await post('/api/write', new Uint8Array([255, 254]))).status, 400)
const get = await ask('/api/write'); assert.equal(get.status, 405); assert.match(get.headers.get('Allow'), /POST/)
const pre = await ask('/api/write', { method: 'OPTIONS' }); assert.equal(pre.status, 204); assert.match(pre.headers.get('Access-Control-Allow-Headers'), /Content-Type/)
if (!online) { const r = await ask('/api/write', { method: 'POST', body: 'x' }, { LIMIT: { limit: async () => ({ success: false }) } }); assert.equal(r.status, 429); assert.equal(r.headers.get('Retry-After'), '10') }
console.log('api:', online || 'here', 'works')
