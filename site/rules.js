// The rules of chess, and nothing else. A plain script, so the pages open straight from the disk.
// Squares are 0x88: rank * 16 + file. White pieces are 1 to 6 (P N B R Q K), black ones are negative.
(function (root) {
  'use strict'
  const LETTER = ' PNBRQK'
  const KNIGHT = [33, 31, 18, 14, -33, -31, -18, -14]
  const DIAGONAL = [17, 15, -17, -15]
  const STRAIGHT = [16, 1, -16, -1]
  const ALL = DIAGONAL.concat(STRAIGHT)
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

  const name = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1)
  const square = n => (n.charCodeAt(1) - 49) * 16 + n.charCodeAt(0) - 97
  // A move is one number. Sorting by it gives the order the translator counts in, so it must never change.
  const small = s => (s >> 4) * 8 + (s & 7)
  const big = s => (s >> 3) * 16 + (s & 7)
  const pack = (from, to, promo) => (small(from) << 9) | (small(to) << 3) | promo
  const from = m => big(m >> 9)
  const to = m => big((m >> 3) & 63)
  const promo = m => m & 7

  class Position {
    constructor(fen = START) {
      const [rows, turn, castle, ep, half] = fen.split(' ')
      this.board = new Int8Array(128)
      this.kings = { 1: -1, [-1]: -1 }
      rows.split('/').forEach((row, i) => {
        let file = 0
        for (const c of row) {
          if (c >= '1' && c <= '8') { file += +c; continue }
          const kind = LETTER.indexOf(c.toUpperCase())
          const side = c === c.toUpperCase() ? 1 : -1
          const s = (7 - i) * 16 + file++
          this.board[s] = kind * side
          if (kind === 6) this.kings[side] = s
        }
      })
      this.turn = turn === 'w' ? 1 : -1
      this.castle = 'KQkq'.split('').reduce((bits, c, i) => bits | (castle.includes(c) ? 1 << i : 0), 0)
      this.ep = ep === '-' ? -1 : square(ep)
      this.half = +half || 0
    }

    attacked(s, by) {
      const b = this.board
      for (const d of [15, 17]) { const f = s - d * by; if (!(f & 0x88) && b[f] === by) return true }
      for (const d of KNIGHT) if (!((s + d) & 0x88) && b[s + d] === 2 * by) return true
      for (let i = 0; i < 8; i++) {
        const d = ALL[i], slider = i < 4 ? 3 : 4
        let f = s + d, step = 1
        while (!(f & 0x88)) {
          const p = b[f] * by
          if (b[f]) { if (p === slider || p === 5 || (p === 6 && step === 1)) return true; break }
          f += d; step++
        }
      }
      return false
    }

    inCheck() { return this.attacked(this.kings[this.turn], -this.turn) }

    play(m) {
      const b = this.board, f = from(m), t = to(m), p = b[f], kind = Math.abs(p), side = this.turn
      const undo = { m, p, taken: b[t], castle: this.castle, ep: this.ep, half: this.half }
      this.half = kind === 1 || b[t] ? 0 : this.half + 1
      b[f] = 0
      b[t] = promo(m) ? promo(m) * side : p
      if (kind === 1 && t === this.ep) b[t - 16 * side] = 0
      this.ep = kind === 1 && Math.abs(t - f) === 32 ? (f + t) / 2 : -1
      if (kind === 6) {
        this.kings[side] = t
        if (t - f === 2) { b[t - 1] = b[t + 1]; b[t + 1] = 0 }
        if (f - t === 2) { b[t + 1] = b[t - 2]; b[t - 2] = 0 }
      }
      for (const s of [f, t]) {
        if (s === 4) this.castle &= ~3
        else if (s === 7) this.castle &= ~1
        else if (s === 0) this.castle &= ~2
        else if (s === 116) this.castle &= ~12
        else if (s === 119) this.castle &= ~4
        else if (s === 112) this.castle &= ~8
      }
      this.turn = -side
      return undo
    }

    undo(u) {
      const b = this.board, f = from(u.m), t = to(u.m), side = -this.turn, kind = Math.abs(u.p)
      this.turn = side
      b[f] = u.p
      b[t] = u.taken
      if (kind === 1 && t === u.ep) b[t - 16 * side] = -side
      if (kind === 6) {
        this.kings[side] = f
        if (t - f === 2) { b[t + 1] = b[t - 1]; b[t - 1] = 0 }
        if (f - t === 2) { b[t - 2] = b[t + 1]; b[t + 1] = 0 }
      }
      this.castle = u.castle; this.ep = u.ep; this.half = u.half
    }

    // Every legal move, always in the same order.
    moves() {
      const b = this.board, side = this.turn, out = []
      const add = (f, t) => {
        if (Math.abs(b[f]) === 1 && (t >> 4 === 0 || t >> 4 === 7)) for (let q = 2; q <= 5; q++) out.push(pack(f, t, q))
        else out.push(pack(f, t, 0))
      }
      for (let f = 0; f < 120; f++) {
        if (f & 0x88) { f += 7; continue }
        const p = b[f] * side
        if (p <= 0) continue
        if (p === 1) {
          const one = f + 16 * side
          if (!b[one]) {
            add(f, one)
            const two = one + 16 * side
            if (f >> 4 === (side > 0 ? 1 : 6) && !b[two]) add(f, two)
          }
          for (const t of [one - 1, one + 1]) if (!(t & 0x88) && (b[t] * side < 0 || t === this.ep)) add(f, t)
        } else if (p === 2 || p === 6) {
          for (const d of p === 2 ? KNIGHT : ALL) if (!((f + d) & 0x88) && b[f + d] * side <= 0) add(f, f + d)
          if (p === 6) {
            const rights = side > 0 ? this.castle : this.castle >> 2
            const safe = s => !this.attacked(s, -side)
            if (rights & 1 && !b[f + 1] && !b[f + 2] && safe(f) && safe(f + 1)) add(f, f + 2)
            if (rights & 2 && !b[f - 1] && !b[f - 2] && !b[f - 3] && safe(f) && safe(f - 1)) add(f, f - 2)
          }
        } else {
          for (const d of p === 3 ? DIAGONAL : p === 4 ? STRAIGHT : ALL) {
            for (let t = f + d; !(t & 0x88); t += d) {
              if (b[t] * side <= 0) add(f, t)
              if (b[t]) break
            }
          }
        }
      }
      // A move can only be illegal when the king is in check or moves, on en passant, or when the piece leaves a line
      // that goes to the king. All others needn't be tried out, which is most of the work.
      const king = this.kings[side], check = this.attacked(king, -side)
      return out.filter(m => {
        const f = from(m), d = Math.abs(f - king), straight = f >> 4 === king >> 4 || !(d & 15)
        if (!check && f !== king && to(m) !== this.ep && !straight && d % 15 && d % 17) return true
        const u = this.play(m)
        const ok = !this.attacked(this.kings[side], -side)
        this.undo(u)
        return ok
      }).sort((x, y) => x - y)
    }

    // Two positions are the same when the same moves can be played, so en passant only counts if it's possible.
    key(moves) {
      const ep = this.ep >= 0 && moves.some(m => to(m) === this.ep && Math.abs(this.board[from(m)]) === 1)
      return String.fromCharCode.apply(null, this.board) + this.turn + this.castle + (ep ? this.ep : '')
    }

    // Nobody can ever give mate: bare kings, one knight or bishop, or bishops that all stand on one color.
    dead() {
      let minors = 0, knights = 0
      const colors = new Set()
      for (let s = 0; s < 120; s++) {
        if (s & 0x88) continue
        const kind = Math.abs(this.board[s])
        if (kind === 1 || kind === 4 || kind === 5) return false
        if (kind === 2) { knights++; minors++ }
        if (kind === 3) { minors++; colors.add(((s >> 4) + s) & 1) }
      }
      return minors <= 1 || (!knights && colors.size === 1)
    }

    // The move as people write it, without the + or #.
    san(m, moves) {
      const f = from(m), t = to(m), kind = Math.abs(this.board[f])
      if (kind === 6 && Math.abs(t - f) === 2) return t > f ? 'O-O' : 'O-O-O'
      const takes = this.board[t] || (kind === 1 && t === this.ep) ? 'x' : ''
      if (kind === 1) return (takes ? name(f)[0] + 'x' : '') + name(t) + (promo(m) ? '=' + LETTER[promo(m)] : '')
      const twins = moves.filter(o => o !== m && to(o) === t && this.board[from(o)] === this.board[f]).map(from)
      let which = ''
      if (twins.length) {
        if (!twins.some(o => (o & 7) === (f & 7))) which = name(f)[0]
        else if (!twins.some(o => o >> 4 === f >> 4)) which = name(f)[1]
        else which = name(f)
      }
      return LETTER[kind] + which + takes + name(t)
    }
  }

  // One game, played move by move. It knows when it's over and why. The players agree to a draw after
  // 100 moves, or long texts end in hundreds of moves with three pieces left. Like the order of the moves,
  // when a game ends must never change, or old games can't be read anymore.
  class Game {
    constructor() {
      this.position = new Position()
      this.seen = new Map()
      this.sans = []
      this.played = []
      this.coming = 0
      this.look()
      this.coming = 1
    }
    look() {
      const p = this.position
      this.legal = p.moves()
      const key = p.key(this.legal), times = (this.seen.get(key) || 0) + 1
      this.seen.set(key, times)
      this.why = !this.legal.length ? (p.inCheck() ? 'checkmate' : 'stalemate')
        : p.dead() ? 'not enough pieces' : times >= 3 ? 'same position three times' : p.half >= 100 ? '50 quiet moves'
        : this.sans.length + this.coming >= 200 ? 'a draw after 100 moves' : ''
      this.over = !!this.why
      this.result = !this.over ? '*' : this.why !== 'checkmate' ? '1/2-1/2' : p.turn > 0 ? '0-1' : '1-0'
    }
    play(m) {
      const san = this.position.san(m, this.legal)
      this.position.play(m)
      this.look()
      this.sans.push(san + (this.why === 'checkmate' ? '#' : this.position.inCheck() ? '+' : ''))
      this.played.push(m)
    }
    // Finds the legal move someone wrote down. Extra or missing + and x are forgiven, a move that isn't there isn't.
    find(text) {
      const t = text.replace(/[+#!?]+$/, '').replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O').replace(/e\.p\.$/, '')
      if (t === 'O-O' || t === 'O-O-O') return this.legal.find(m => this.position.san(m, this.legal) === t)
      const uci = /^([a-h][1-8])([a-h][1-8])([nbrq]?)$/.exec(t)
      if (uci) return this.legal.find(m => from(m) === square(uci[1]) && to(m) === square(uci[2]) && (' NBRQ'.indexOf(uci[3].toUpperCase() || ' ') + (uci[3] ? 1 : 0)) === promo(m))
      const p = /^([NBRQK]?)([a-h]?)([1-8]?)[x-]?([a-h][1-8])=?([NBRQ]?)$/.exec(t)
      if (!p) return undefined
      const fits = this.legal.filter(m => {
        const f = from(m), n = name(f)
        return Math.abs(this.position.board[f]) === (p[1] ? LETTER.indexOf(p[1]) : 1) && to(m) === square(p[4]) &&
          (!p[2] || n[0] === p[2]) && (!p[3] || n[1] === p[3]) && promo(m) === (p[5] ? LETTER.indexOf(p[5]) : 0)
      })
      return fits.length === 1 ? fits[0] : undefined
    }
  }

  root.Chess = { Position, Game, from, to, promo, name, square }
})(globalThis)
