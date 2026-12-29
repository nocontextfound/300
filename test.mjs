// node test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
await import('./site/rules.js'); await import('./site/translate.js')
const { Position, Game } = globalThis.Chess, { write, read, pgn, messages, link, unlink, Unreadable } = globalThis.Translate

// The published move counts (perft) for positions made to catch wrong rules.
const count = (p, d) => { const all = p.moves(); if (d === 1) return all.length; let n = 0; for (const m of all) { const u = p.play(m); n += count(p, d - 1); p.undo(u) } return n }
for (const [fen, depth, want] of [
  [undefined, 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890]
]) assert.equal(count(new Position(fen), depth), want, fen)
console.log('rules: 6 positions match the published counts')

const back = async t => (await read(pgn(await write(t)))).text
const samples = ['a', ' ', '\n', '\0', '\0\0\0\0', 'hi', 'Meet me at noon.', '日本語 ♟️ 👩‍👩‍👧 é', '1. e4 e5', '[Event "x"] {a} ; b', 'a'.repeat(5000), 'id,name\n1,Ada\n2,Bo\n']
for (let n = 120; n < 135; n++) samples.push(Array.from({ length: n }, (_, i) => String.fromCharCode(33 + (i * 7919 + n * 31) % 94)).join(''))
let seed = 7
const random = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n
for (let i = 0; i < 300; i++) samples.push(Array.from({ length: 1 + random(400) }, () => String.fromCodePoint([32 + random(95), 32 + random(95), 0xa0 + random(900), 0x1f600 + random(60)][random(4)])).join(''))
let plies = 0, games = 0, longest = 0
for (const s of samples) { const g = await write(s); games += g.length; for (const x of g) { plies += x.sans.length; longest = Math.max(longest, x.sans.length) } assert.equal((await read(pgn(g))).text, s) }
console.log(`round trip: ${samples.length} texts, ${games} games, ${plies} moves`)
assert.ok(longest <= 200)

const source = readFileSync(new URL('./site/translate.js', import.meta.url), 'utf8')
const t0 = performance.now(), many = await write(source), t1 = performance.now()
assert.ok(many.length > 1); assert.equal((await read(pgn(many))).text, source)
console.log(`long: ${source.length} characters, ${many.length} games, written in ${Math.round(t1 - t0)} ms, read in ${Math.round(performance.now() - t1)} ms`)

// Things people do to a PGN on the way.
const text = 'Bring the blue notebook on Friday, and tell nobody.', g = await write(text), file = pgn(g)
assert.equal((await read(g[0].sans.join(' '))).text, text)
assert.equal((await read(file.replace(/[+#]/g, ''))).text, text)
assert.equal((await read(file.replace(/\n/g, '\r\n'))).text, text)
assert.equal((await read(file.replace(/(\d+)\. (\S+)/g, '$1. $2 { [%clk 0:01:00] (x) } $$2 (1. a3 (1. b3) a6) $1...'))).text, text)
const parts = pgn(many).split(/\n(?=\[Event)/)
assert.equal((await read(parts.slice().reverse().join('\n'))).text, source)
const fails = (input, words) => assert.rejects(read(input), e => e instanceof Unreadable && words.test(e.message))
await fails(parts.filter((_, i) => i !== 1).join('\n'), /Game 2 of \d+ is missing/)
await fails(parts.join('\n').replace(/\[(Round|Games).*\n/g, '').replace(/\S+ (1-0|0-1|1\/2-1\/2)\n/, '$1\n'), /stops too early|no message/)
await fails('', /no chess moves/); await fails('hello there', /isn't a chess move/); await fails('1. e4 e5 2. Ke3', /Move 2 for White/)
await fails('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7', /no message/)
await fails(g[0].sans.slice(0, -1).join(' '), /no message/)
await assert.rejects(write('\ud83d'), Unreadable); await assert.rejects(write('a'.repeat(50001)), Unreadable)
assert.deepEqual(await write(''), [])

// A file with several messages in it.
const three = ['One.', source, 'Three.'], shelf = messages((await Promise.all(three.map(async t => pgn(await write(t))))).join('\n'))
assert.deepEqual(await Promise.all(shelf.map(async p => (await read(p)).text)), three)

// Links
for (const t of ['hi', text, source]) assert.equal((await read(unlink(link(await write(t))))).text, t)
assert.match(link(many), /^[\w.=-]+$/); assert.equal(unlink('how'), null); assert.throws(() => unlink('e4.e4'), Unreadable)
await assert.rejects(async () => read(unlink(link(g).split('.').slice(0, -2).join('.'))), Unreadable)

// One changed move must never give a wrong text quietly. 1 in 65,536 could slip past the checksum.
let tries = 0
for (let i = 0; i < g[0].played.length; i++) {
  const x = new Game(); for (const m of g[0].played.slice(0, i)) x.play(m)
  for (const m of x.legal) if (m !== g[0].played[i]) { const y = [...g[0].sans]; y[i] = x.position.san(m, x.legal); tries++; await assert.rejects(read(y.join(' ')), Unreadable) }
}
console.log(`damage: ${tries} single changed moves, all noticed`)

// The format is a promise: a game saved today must be readable later. If this fails, old games are broken.
const FROZEN = globalThis.process.env.PRINT ? null : readFileSync(new URL('./frozen.pgn', import.meta.url), 'utf8')
if (FROZEN) { assert.equal((await read(FROZEN)).text, 'Knights before bishops.'); assert.equal(pgn(await write('Knights before bishops.')), FROZEN) }
else console.log(pgn(await write('Knights before bishops.')))
console.log('all good')
