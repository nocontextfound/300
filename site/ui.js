// The pixel pieces, drawing a board, saving, copying.
(function (root) {
  'use strict'
  const { from, to, name, Game } = root.Chess
  const ART = {
    1: '................|................|................|......####......|.....######.....|.....######.....|.....######.....|......####......|.....######.....|......####......|......####......|.....######.....|....########....|...##########...|...##########...|................',
    2: '................|.....#..#.......|.....#####......|....########....|...###.######...|..############..|.#############..|.####.########..|..##..########..|.....########...|....########....|....########....|...##########...|..############..|..############..|................',
    3: '................|.......##.......|.......##.......|......####......|.....####.#.....|....####.###....|....###.####....|....########....|.....######.....|......####......|.....######.....|......####......|.....######.....|...##########...|...##########...|................',
    4: '................|................|...###.##.###...|...###.##.###...|...##########...|....########....|.....######.....|.....######.....|.....######.....|.....######.....|.....######.....|....########....|...##########...|..############..|..############..|................',
    5: '................|..#....##....#..|..#....##....#..|..##..####..##..|..##..####..##..|..###.####.###..|..############..|...##########...|...##########...|....########....|.....######.....|....########....|...##########...|..############..|..############..|................',
    6: '.......##.......|.....######.....|.......##.......|..####.##.####..|.##############.|.##############.|.##############.|..############..|...##########...|....########....|....########....|.....######.....|...##########...|..############..|..############..|................'
  }
  for (const k in ART) ART[k] = ART[k].split('|')
  const solid = (art, x, y) => (art[y] || '')[x] === '#'

  function piece(c, p, x, y, look) {
    const art = ART[Math.abs(p)]
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) {
      if (!solid(art, i, j)) continue
      const edge = !solid(art, i - 1, j) || !solid(art, i + 1, j) || !solid(art, i, j - 1) || !solid(art, i, j + 1)
      c.fillStyle = p < 0 || edge ? look.ink : look.bone
      c.fillRect(x + i, y + j, 1, 1)
    }
  }

  // Draws at one pixel per dot. CSS makes it big, with image-rendering: pixelated.
  // look: { light, dark, ink, bone, mark }. mark colors `last`, the move just played or about to be.
  // choices get dots, or corners where a piece could be taken.
  function board(canvas, position, look, { last, choices = [], label, slide } = {}) {
    canvas.width = canvas.height = 128
    const c = canvas.getContext('2d')
    const dotted = new Set(choices.map(to))
    for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
      const s = r * 16 + f, x = f * 16, y = (7 - r) * 16
      c.fillStyle = (r + f) % 2 ? look.light : look.dark
      c.fillRect(x, y, 16, 16)
      if (last !== undefined && (s === from(last) || s === to(last))) {
        c.fillStyle = look.mark
        if (s === to(last)) c.fillRect(x, y, 16, 16)
        else { c.fillRect(x, y, 16, 2); c.fillRect(x, y + 14, 16, 2); c.fillRect(x, y, 2, 16); c.fillRect(x + 14, y, 2, 16) }
      }
      const p = position.board[s]
      if (p && !(slide && s === from(last))) {
        piece(c, p, x, y, look)
      }
      if (dotted.has(s) && p) {
        c.fillStyle = look.dot
        for (const [i, j, w, h] of [[0, 0, 4, 2], [0, 0, 2, 4], [12, 0, 4, 2], [14, 0, 2, 4], [0, 14, 4, 2], [0, 12, 2, 4], [12, 14, 4, 2], [14, 12, 2, 4]]) c.fillRect(x + i, y + j, w, h)
      } else if (dotted.has(s)) { c.fillStyle = look.dot; c.fillRect(x + 6, y + 6, 4, 4) }
    }
    // The piece that's on its way from one square to the other. slide goes from 0 to 1.
    if (slide) {
      const a = from(last), b = to(last), go = (p, q) => Math.round(p + (q - p) * slide)
      piece(c, position.board[a], go((a & 7) * 16, (b & 7) * 16), go((7 - (a >> 4)) * 16, (7 - (b >> 4)) * 16), look)
    }
    canvas.setAttribute('role', 'img')
    if (label) canvas.setAttribute('aria-label', label)
  }

  // The game as it stood after n moves.
  function at(game, n) { const g = new Game(); for (const m of game.played.slice(0, n)) g.play(m); return g }

  const many = (n, one, more = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : more}`
  const moves = games => games.reduce((n, g) => n + Math.ceil(g.sans.length / 2), 0)
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
  const look = () => ({ light: css('--sq-light'), dark: css('--sq-dark'), ink: css('--sq-ink'), bone: css('--sq-bone'), mark: css('--mark'), dot: css('--dot') })

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true } catch {}
    const t = document.createElement('textarea'), was = document.activeElement
    t.value = text; t.style.cssText = 'position:fixed;opacity:0'
    document.body.append(t); t.select()
    const ok = document.execCommand('copy')
    t.remove(); was?.focus()
    return ok
  }
  function save(text, file) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/x-chess-pgn' }))
    a.download = file
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  // A button says what happened for a moment, then goes back.
  function say(button, words) {
    button.dataset.words ||= button.textContent
    button.textContent = words
    clearTimeout(button.timer)
    button.timer = setTimeout(() => { button.textContent = button.dataset.words }, 1600)
  }

  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => dispatchEvent(new Event('look')))

  root.UI = { board, at, many, moves, look, copy, save, say }
})(globalThis)
