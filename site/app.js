// Write on the left, and the board follows. Notes save themselves, but only as games: the words are read out of the moves.
(function () {
  'use strict'
  const $ = id => document.getElementById(id), { write, read, pgn, messages, link, unlink, Unreadable } = Translate
  const SPOT = '300-games', LINK = 6000
  const SAMPLE = $('text').placeholder
  const MADE_UP = ['Bakery opens at 7. Ask for the ends, they give them away.', 'The good pears are at the back of the market, by the fish.', 'name,birthday\nIda,March 3\nTomas,June 19\nWren,October 30', 'Do not trust the third step.', 'Soup: two onions, one leek, a parmesan rind, and more time than you think.']
  const HELLO = $('say').textContent

  // Each note is { pgn, text, games, card }. odd holds stored games that can't be read, so saving never throws them away.
  // now is the note on the desk. It joins the shelf with its first letter, or when someone keeps it.
  let shelf = [], odd = [], examples = [], sample = null, now = blank(), line = [], notice = 0
  function blank() { return { pgn: '', text: '', games: [] } }

  // What goes wrong with a game that isn't ours has a sentence for people. Anything else is a bug and should be seen.
  const words = e => { if (e instanceof Unreadable) return e.message; throw e }
  async function load(file) {
    const good = [], bad = []
    for (const p of messages(file)) try { good.push({ pgn: p, ...await read(p) }) } catch (e) { bad.push({ pgn: p, why: words(e) }) }
    return { good, bad }
  }
  const make = async text => { const games = await write(text); return { pgn: pgn(games), text, games } }
  const pack = () => shelf.map(x => x.pgn).filter(Boolean).concat(odd).join('\n')
  function store() {
    try { localStorage.setItem(SPOT, pack()); return true }
    catch { tell("This browser didn't save that. Press “Save all” to keep your notes as a file."); return false }
  }

  function tell(text, undo) {
    $('notice').hidden = false
    $('notice').firstElementChild.textContent = text
    const b = $('notice').lastElementChild
    b.hidden = !undo
    b.onclick = () => { $('notice').hidden = true; undo() }
    clearTimeout(notice)
    notice = setTimeout(() => { $('notice').hidden = true }, undo ? 8000 : 5000)
  }

  // The wall

  const length = x => UI.many(UI.moves(x.games), 'move') + (x.games.length > 1 ? `, ${x.games.length} games` : '')
  function card(x, again) {
    if (x.card && !again) return x.card
    if (!x.card) {
      x.card = document.createElement('button')
      x.card.append(document.createElement('canvas'), document.createElement('strong'), document.createElement('small'))
      x.card.onclick = () => { show(x); scrollTo({ top: 0 }) }
    }
    const [c, s, m] = x.card.children, g = x.games.at(-1) || new Chess.Game()
    UI.board(c, g.position, UI.look(), { last: g.played.at(-1) })
    c.setAttribute('aria-hidden', 'true')
    s.textContent = x.text.split('\n').find(l => l.trim()) || 'Blank'
    m.textContent = length(x)
    return x.card
  }
  const fresh = document.createElement('button')
  fresh.className = 'new'
  fresh.innerHTML = '<i><svg viewBox="0 0 34 34" aria-hidden="true"><path d="M17 5v24M5 17h24"/></svg></i><strong>New note</strong>'
  fresh.onclick = () => { show(blank()); scrollTo({ top: 0 }); $('text').focus({ preventScroll: true }) }

  function wall() {
    const q = $('search').value.trim().toLowerCase(), mine = shelf.length > 0
    const seen = mine ? shelf.filter(x => x.text.toLowerCase().includes(q)) : examples
    $('title').textContent = mine ? UI.many(shelf.length, 'note') : 'Made-up notes to try'
    $('wall').replaceChildren(...(mine && !q ? [fresh] : []), ...seen.map(x => card(x)))
    for (const x of [...shelf, ...examples]) if (x.card) x === now ? x.card.setAttribute('aria-current', 'true') : x.card.removeAttribute('aria-current')
    $('empty').hidden = seen.length > 0
    $('empty').textContent = `No note has “${$('search').value.trim()}” in it.`
    $('search').hidden = !mine
    $('saveAll').disabled = !mine && !odd.length
  }

  // The desk

  function show(x, say) {
    now = x
    $('text').value = x.text
    if (location.hash && !x.linked) history.replaceState(null, '', location.pathname)
    desk(say)
    wall()
  }
  function desk(say, bad) {
    const kept = shelf.includes(now), empty = !now.games.length, games = empty ? sample?.games || [] : now.games
    const address = empty ? '' : link(now.games)
    line = games.flatMap((g, i) => g.played.map((m, n) => ({ g, i, n })))
    stop()
    // The end first: a slider cuts off a value that's past it.
    $('at').max = line.length
    $('at').value = line.length
    $('at').disabled = $('play').disabled = !line.length
    $('copy').disabled = empty
    $('link').disabled = empty || address.length > LINK
    $('link').title = address.length > LINK ? 'This note is too long for a link. Copy the game instead.' : ''
    $('keep').hidden = kept || empty
    $('remove').hidden = !kept
    $('text').className = now.text.length > 260 ? 'long' : now.text.length > 90 ? 'middle' : ''
    $('say').textContent = say || (empty ? HELLO : `${UI.many([...now.text].length, 'character')} in ${length(now)}.${kept ? ' Saved in this browser.' : ''}`)
    $('say').classList.toggle('bad', !!bad)
    sheet = null
    step()
  }

  // The score sheet shows one game at a time.
  let sheet = null
  function score(i) {
    const games = [...new Set(line.map(s => s.g))], g = games[i], offset = games.slice(0, i).reduce((n, g) => n + g.sans.length, 0)
    if (sheet === g) return
    sheet = g
    const rows = []
    for (let n = 0; g && n < g.sans.length; n += 2) {
      const row = document.createElement('li'), number = document.createElement('span')
      number.textContent = n / 2 + 1
      row.append(number, ...[n, n + 1].filter(k => k < g.sans.length).map(k => {
        const b = document.createElement('button')
        b.textContent = g.sans[k]
        b.dataset.at = offset + k
        return b
      }))
      rows.push(row)
    }
    $('moves').replaceChildren(...rows)
  }
  $('moves').onclick = e => { const b = e.target.closest('button'); if (b) { stop(); $('at').value = b.dataset.at; step() } }

  function step(slide = 0) {
    const at = +$('at').value, next = line[at], done = line[at - 1], why = $('why')
    if (!line.length) return UI.board($('board'), new Chess.Position(), UI.look(), { label: 'The pieces at the start' })
    // Before a move: everything that was possible, with the picked one colored. After the last one: just the board.
    const g = next ? UI.at(next.g, next.n) : UI.at(done.g, done.n + 1), pick = next?.g.played[next.n], number = next && (next.n >> 1) + 1
    const who = next && (next.n % 2 ? 'Black' : 'White')
    UI.board($('board'), g.position, UI.look(), next
      ? { last: pick, choices: slide ? [] : g.legal, slide, label: `The board before move ${number} for ${who}` }
      : { last: g.played.at(-1), label: 'The last position' })
    if (slide) return
    if (next) {
      const b = document.createElement('b')
      b.textContent = next.g.sans[next.n]
      why.replaceChildren(`${next.g !== line.at(-1).g || next.i ? `Game ${next.i + 1}, move ` : 'Move '}${number}. ${who} has ${UI.many(g.legal.length, 'possible move')}. The text picks number ${g.legal.indexOf(pick) + 1}: `, b)
    } else why.textContent = done.g.over ? `The game ends: ${done.g.why}.` : `That’s all of the text, so the game stops here. Press play to see each move being picked.`
    score((next || done).i)
    $('moves').querySelector('.on')?.classList.remove('on')
    const on = $('moves').querySelector(`[data-at="${next ? at : at - 1}"]`)
    if (on) {
      on.classList.add('on')
      // Only the sheet scrolls, never the page.
      const box = $('moves'), a = on.getBoundingClientRect(), b = box.getBoundingClientRect()
      if (a.top < b.top + 8 || a.bottom > b.bottom - 8) box.scrollTop += a.top - b.top - b.height / 2
    }
  }

  // Playing: look at the choices for a moment, then the piece goes. Nothing runs while nothing plays.
  let playing = 0
  const calm = matchMedia('(prefers-reduced-motion: reduce)')
  function stop() {
    cancelAnimationFrame(playing)
    playing = 0
    $('icon').setAttribute('d', 'M3 1l11 7-11 7z')
    $('play').setAttribute('aria-label', 'Play the game')
  }
  $('play').onclick = () => {
    if (playing) { stop(); return step() }
    if (+$('at').value >= line.length) $('at').value = 0
    $('icon').setAttribute('d', 'M3 1h4v14H3zM9 1h4v14H9z')
    $('play').setAttribute('aria-label', 'Pause')
    step()
    let since = performance.now()
    const tick = time => {
      const t = (time - since - 380) / 170
      if (t >= 1) {
        $('at').value = +$('at').value + 1
        since = time
        if (+$('at').value >= line.length) { stop(); return step() }
        step()
      } else if (t > 0 && !calm.matches) step(t)
      playing = requestAnimationFrame(tick)
    }
    playing = requestAnimationFrame(tick)
  }
  $('at').oninput = () => { stop(); step() }

  // Writing. Every note counts its own changes, so a slow long one still gets saved after you've gone to another.

  let waiting = 0
  async function change(x, text) {
    const mine = x.turn = (x.turn || 0) + 1
    x.text = text
    waiting++
    try {
      // A long note takes a moment to translate, so wait for a pause in the typing.
      if (text.length > 1500) await new Promise(r => setTimeout(r, 250))
      if (x.turn !== mine) return
      let made, why = ''
      try { made = text.trim() ? await make(text) : { pgn: '', games: [] } } catch (e) { why = words(e) }
      if (x.turn !== mine) return
      if (why) { if (now === x) { $('say').textContent = why + ' The last change isn’t saved.'; $('say').classList.add('bad') } return }
      x.pgn = made.pgn
      x.games = made.games
      const place = shelf.indexOf(x)
      if (examples.includes(x)) { examples = await Promise.all(MADE_UP.map(make)); if (x.turn !== mine) return }
      // An emptied note leaves the wall. It comes back with the next letter, or with undo.
      if (!x.pgn) { if (place >= 0) { x.place = place; shelf.splice(place, 1) } }
      else if (place < 0) shelf.splice(x.place ?? 0, 0, x)
      x.linked = false
      if (location.hash && now === x) history.replaceState(null, '', location.pathname)
      card(x, true)
      store()
      if (now === x) desk()
      wall()
    } finally { waiting-- }
  }
  $('text').oninput = () => change(now, $('text').value)
  addEventListener('beforeunload', e => { if (waiting) e.preventDefault() })

  // Notes that arrive as games: pasted, opened, dropped or in a link
  function take(list, say) {
    const added = list.filter((x, i) => !shelf.some(y => y.text === x.text) && list.findIndex(y => y.text === x.text) === i)
    shelf.unshift(...added)
    store()
    $('search').value = ''
    show(shelf.find(x => x.text === list[0].text))
    tell(say || (added.length ? `${UI.many(added.length, 'note')} read and saved.` : 'You already have this one.'))
  }
  const LIKE_A_GAME = /^\s*(\[\w+ "|1\.\s*(?:[NBRQK]?[a-h]?x?[a-h][1-8]|O-O))/
  $('text').onpaste = async e => {
    const text = e.clipboardData.getData('text'), address = /^\s*https?:\/\/\S+#(\S+)\s*$/.exec(text)
    let game = null
    try { game = address ? unlink(address[1]) : LIKE_A_GAME.test(text) ? text : null } catch (e) { words(e) }
    if (!game) return
    // It has to be stopped now, before it's read. If it turns out not to be a note, it goes in as the text it is.
    e.preventDefault()
    const r = await load(game)
    if (r.good.length) return take(r.good)
    const t = $('text')
    t.focus()
    if (!document.execCommand('insertText', false, text)) { t.setRangeText(text, t.selectionStart, t.selectionEnd, 'end'); change(now, t.value) }
    tell(r.bad[0].why + ' It’s in your note as plain text.')
  }
  async function file(f) {
    if (!f) return
    if (f.size > 5e6) return tell('This file is too big to open here. 5 MB is the most.')
    const r = await load(await f.text())
    if (!r.good.length) return tell(r.bad[0]?.why || 'There are no games in this file.')
    take(r.good, r.bad.length ? `${UI.many(r.good.length, 'note')} read and saved. ${UI.many(r.bad.length, 'game')} had no note in ${r.bad.length === 1 ? 'it' : 'them'}.` : '')
  }
  $('open').onclick = () => $('file').click()
  $('file').onchange = async e => { await file(e.target.files[0]); e.target.value = '' }
  const holds = e => [...e.dataTransfer?.types || []].includes('Files')
  addEventListener('dragover', e => { if (holds(e)) { e.preventDefault(); document.body.classList.add('drop') } })
  addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('drop') })
  addEventListener('drop', e => { document.body.classList.remove('drop'); if (holds(e)) { e.preventDefault(); file(e.dataTransfer.files[0]) } })

  // A note in the address is shown, not saved: nothing lands on someone's wall without a click.
  async function visit() {
    const hash = location.hash.slice(1)
    if (!hash) return false
    try {
      const game = unlink(hash)
      if (!game) return false
      const x = { pgn: game, ...await read(game), linked: true }, had = shelf.find(y => y.text === x.text)
      show(had || x, had ? 'You already have this one.' : 'Someone sent you this. It isn’t saved until you keep it.')
      return true
    } catch (e) { show(blank()); desk(words(e), true); return true }
  }
  addEventListener('hashchange', visit)

  // Buttons
  const copy = async (button, text) => UI.say(button, await UI.copy(text) ? 'Copied' : "Couldn't copy")
  $('copy').onclick = e => copy(e.target, now.pgn)
  $('link').onclick = e => copy(e.target, `${location.origin}/#${link(now.games)}`)
  $('keep').onclick = () => { examples = examples.filter(x => x !== now); now.linked = false; shelf.unshift(now); store(); show(now) }
  $('remove').onclick = () => {
    const x = now, place = shelf.indexOf(x)
    shelf.splice(place, 1)
    store()
    show(blank())
    tell('Note removed.', () => { shelf.splice(place, 0, x); store(); show(x) })
  }
  $('search').oninput = wall
  $('saveAll').onclick = () => UI.save(pack(), '300-notes.pgn')

  async function fill() {
    let was = null
    try { was = localStorage.getItem(SPOT) } catch {}
    const r = await load(was || '')
    shelf = r.good
    odd = r.bad.map(b => b.pgn)
  }
  // Another tab changed the notes. Without this, the older tab would save over them.
  addEventListener('storage', async e => {
    if (e.key !== SPOT && e.key !== null) return
    await fill()
    const same = shelf.findIndex(x => x.pgn === now.pgn)
    if (same >= 0) { now.card = null; shelf[same] = now }
    else if (now.pgn) desk('This note was changed or removed in another tab. Keep it to save this one too.')
    wall()
  })
  addEventListener('look', () => { for (const x of [...shelf, ...examples]) card(x, true); step() })
  ;(async () => {
    // Work with the page's own clock: the desk is drawn first, the wall after it.
    step()
    sample = await make(SAMPLE)
    await fill()
    examples = await Promise.all(MADE_UP.map(make))
    if (!await visit()) show(now)
    if (line.length && !now.games.length) { $('at').value = 12; step() }
    if (matchMedia('(pointer: fine)').matches && !location.hash) $('text').focus({ preventScroll: true })
    document.documentElement.dataset.ready = ''
  })()
})()
