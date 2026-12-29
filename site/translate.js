// Text to chess games, and back.
//
// In any position there are, say, 31 legal moves. Choosing one of them says a number from 0 to 30.
// So the text is turned into a big number, and each move takes the next piece of it: number mod 31, then number / 31.
// Going back, the same positions come up in the same order, so the moves give the same number.
//
// The bytes: a checksum (2), what kind of text follows (1), then the text, squeezed when that makes it shorter.
// They go in blocks of 128. A block is finished on the first move where the moves so far could say more than
// it holds, which the reader can see too, so no length has to be written down.
(function (root) {
  'use strict'
  const { Game } = root.Chess
  const BLOCK = 128
  const LIMIT = 50000             // characters in one message
  const PLAIN = 1, SQUEEZED = 2   // never reuse a number: old games must stay readable
  const FULL = Array.from({ length: BLOCK + 1 }, (_, i) => 1n << BigInt(8 * i))

  class Unreadable extends Error {}

  const crc = bytes => {
    let c = 0xffff
    for (const b of bytes) { c ^= b << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xffff : c << 1 & 0xffff }
    return c
  }

  async function pipe(bytes, stream, most = Infinity) {
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader()
    const parts = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > most) { reader.cancel().catch(() => {}); throw new Unreadable('This message is too long to open.') }
      parts.push(value)
    }
    const out = new Uint8Array(size)
    let at = 0
    for (const p of parts) { out.set(p, at); at += p.length }
    return out
  }

  async function wrap(text) {
    const plain = new TextEncoder().encode(text)
    const tight = plain.length > 40 ? await pipe(plain, new CompressionStream('deflate-raw')) : plain
    const body = tight.length < plain.length ? tight : plain
    const rest = new Uint8Array(body.length + 1)
    rest[0] = body === plain ? PLAIN : SQUEEZED
    rest.set(body, 1)
    const sum = crc(rest), out = new Uint8Array(rest.length + 2)
    // The checksum goes first: it's different for every message, so the openings are too.
    out[0] = sum & 255; out[1] = sum >> 8
    out.set(rest, 2)
    return out
  }

  const NOT_OURS = 'There is no message in this game, or a move was changed.'

  async function unwrap(bytes) {
    if (bytes.length < 3 || crc(bytes.subarray(2)) !== (bytes[0] | bytes[1] << 8)) throw new Unreadable(NOT_OURS)
    const body = bytes.subarray(3)
    if (bytes[2] === PLAIN) return new TextDecoder().decode(body)
    if (bytes[2] !== SQUEEZED) throw new Unreadable('This game was made by a newer version.')
    try { return new TextDecoder().decode(await pipe(body, new DecompressionStream('deflate-raw'), LIMIT * 4)) }
    catch (e) { throw e instanceof Unreadable ? e : new Unreadable(NOT_OURS) }
  }

  // Gives the games. Each has .sans, .played, .result and .why.
  async function write(text) {
    if (!text) return []
    // Half an emoji can't be written as text, and would silently come back as something else.
    if (text.isWellFormed && !text.isWellFormed()) throw new Unreadable('This text has a broken character in it.')
    if (text.length > LIMIT) throw new Unreadable(`That's ${text.length.toLocaleString('en')} characters. ${LIMIT.toLocaleString('en')} is the most.`)
    const bytes = await wrap(text), games = []
    let game = new Game()
    games.push(game)
    for (let at = 0; at < bytes.length; at += BLOCK) {
      const block = bytes.subarray(at, at + BLOCK)
      let number = 0n, room = 1n
      for (let i = block.length - 1; i >= 0; i--) number = number << 8n | BigInt(block[i])
      while (room < FULL[block.length]) {
        if (game.over) games.push(game = new Game())
        const choices = BigInt(game.legal.length)
        game.play(game.legal[Number(number % choices)])
        number /= choices
        room *= choices
      }
    }
    return games
  }

  // A PGN is what chess programs save games as. One file holds as many games as you like.
  function pgn(games) {
    return games.map((g, i) => {
      const tags = { Event: '?', Site: '?', Date: '????.??.??', Round: i + 1, White: '?', Black: '?', Result: g.result, Games: games.length }
      const words = g.sans.map((s, n) => (n % 2 ? '' : n / 2 + 1 + '. ') + s).concat(g.result).join(' ').split(' ')
      const lines = ['']
      for (const w of words) {
        const last = lines[lines.length - 1]
        if (last && last.length + w.length > 78) lines.push(w)
        else lines[lines.length - 1] = last ? last + ' ' + w : w
      }
      return Object.entries(tags).map(([k, v]) => `[${k} "${v}"]`).join('\n') + '\n\n' + lines.join('\n') + '\n'
    }).join('\n')
  }

  // Takes a PGN apart into games: { tags, moves }. Notes, side lines and clock times are skipped.
  function split(text) {
    const games = []
    let game = null, tagging = false
    const open = () => { games.push(game = { tags: {}, moves: [] }) }
    const clean = text.replace(/\r/g, '').replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => `\n\u0001${k}\u0002${encodeURIComponent(v.toWellFormed ? v.toWellFormed() : v)}\n`)
      .replace(/\{[^}]*\}/g, ' ').replace(/;.*$/gm, ' ')
    let depth = 0
    for (const word of clean.replace(/([()])/g, ' $1 ').split(/\s+/)) {
      if (word[0] === '\u0001') {
        if (!tagging) open()
        tagging = true
        const [k, v] = word.slice(1).split('\u0002')
        game.tags[k] = decodeURIComponent(v)
        continue
      }
      if (word === '(') { depth++; continue }
      if (word === ')') { depth = Math.max(0, depth - 1); continue }
      if (!word || depth || word[0] === '$') continue
      if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(word)) { game = null; tagging = false; continue }
      const number = /^(\d+)\.+/.exec(word)
      if (number && number[1] === '1' && !/^1\.{2,}/.test(word) && game && game.moves.length) game = null
      const move = word.replace(/^\d+\.+/, '')
      if (!game) open()
      tagging = false
      if (move && !/^\d+$/.test(move)) game.moves.push(move)
    }
    return games.filter(g => g.moves.length)
  }

  // Gives { text, games }. Throws Unreadable with a sentence for people.
  async function read(input) {
    let parts = split(input)
    if (!parts.length) throw new Unreadable('There are no chess moves in this.')
    const rounds = parts.map(p => +p.tags.Round), total = +parts[0].tags.Games
    if (rounds.every(r => Number.isInteger(r) && r > 0) && new Set(rounds).size === rounds.length) {
      parts = parts.map((p, i) => [rounds[i], p]).sort((a, b) => a[0] - b[0]).map(x => x[1])
      if (total > 1 && total <= LIMIT) for (let i = 1; i <= total; i++) if (!rounds.includes(i)) throw new Unreadable(`Game ${i} of ${total} is missing.`)
    }
    const games = [], bytes = []
    let number = 0n, room = 1n
    for (const [i, part] of parts.entries()) {
      const label = parts.length > 1 ? ` in game ${i + 1}` : ''
      if (part.tags.FEN) throw new Unreadable(`The pieces don't start in their usual places${label}.`)
      const game = new Game()
      for (const [n, word] of part.moves.entries()) {
        const m = game.over ? undefined : game.find(word)
        if (m === undefined && !/^([NBRQK]?[a-h]?[1-8]?[x-]?[a-h][1-8]|[O0]-[O0])/.test(word)) throw new Unreadable(`“${word.slice(0, 20)}” isn't a chess move.`)
        if (m === undefined) throw new Unreadable(`Move ${(n >> 1) + 1}${n % 2 ? ' for Black' : ' for White'}${label}, “${word.slice(0, 12)}”, can't be played there.`)
        const choices = BigInt(game.legal.length)
        number += room * BigInt(game.legal.indexOf(m))
        room *= choices
        game.play(m)
        if (room >= FULL[BLOCK]) { flush(BLOCK); number = 0n; room = 1n }
      }
      if (i < parts.length - 1 && !game.over) throw new Unreadable(`Game ${i + 1} stops too early. Some of its moves are missing.`)
      games.push(game)
    }
    let size = 0
    while (size < BLOCK && room >= FULL[size + 1]) size++
    flush(size)
    return { text: await unwrap(Uint8Array.from(bytes)), games }

    function flush(size) {
      if (number >= FULL[size]) throw new Unreadable(NOT_OURS)
      for (let i = 0; i < size; i++) { bytes.push(Number(number & 255n)); number >>= 8n }
    }
  }

  // One file can hold many messages. Each starts again at Round 1. Gives the PGN of each.
  function messages(text) {
    const out = []
    for (const part of text.replace(/\r/g, '').split(/^(?=\[Event )/m)) {
      if (!part.trim()) continue
      const round = /^\[Round "(\d+)"\]/m.exec(part)
      if (!out.length || !round || round[1] === '1') out.push(part)
      else out[out.length - 1] += part
    }
    return out.map(p => p.trim() + '\n')
  }

  // A link carries the moves themselves: #a4.d6.Nh3. The games follow each other, because everyone can see when one is over.
  const link = games => games.flatMap(g => g.sans).map(s => s.replace(/[+#]/g, '')).join('.')
  // Gives the PGN, or null when it isn't a game at all, like #how.
  function unlink(text) {
    const words = text.split('.')
    if (!/^([a-h][34]|N[acfh]3)$/.test(words[0])) return null
    let game = new Game()
    const games = [game]
    for (const w of words) {
      if (game.over) games.push(game = new Game())
      const m = game.find(w)
      if (m === undefined) throw new Unreadable('This link is damaged. Ask for it again, or for the game.')
      game.play(m)
    }
    return pgn(games)
  }

  root.Translate = { write, read, pgn, split, messages, link, unlink, Unreadable, LIMIT }
})(globalThis)
