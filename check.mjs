// Clicks through the site: node check.mjs, or node check.mjs https://300.heyalex.dev for what's online.
// Everything runs in empty profiles of a Chrome nobody sees. Pictures go to shots/.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { chrome, serve } from './tools/browser.mjs'
await import('./site/rules.js'); await import('./site/translate.js')
mkdirSync('shots', { recursive: true })
const online = process.argv[2], local = online ? null : await serve(), address = online || local.address
const b = await chrome(), errors = [], outside = [], wait = ms => new Promise(r => setTimeout(r, ms))
const msg = 'Hide the cake, she is home early 🎂', game = Translate.pgn(await Translate.write(msg))

const other = Translate.pgn(await Translate.write('Second note')), address1 = Translate.link(await Translate.write(msg))

async function open(width, height, scheme = 'light', at = '') {
  const context = await b.createBrowserContext(), p = await context.newPage()
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text()) })
  p.on('request', q => { if (!q.url().startsWith(address) && !/^(blob|data):/.test(q.url())) outside.push(q.url()) })
  await p.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t } } }))
  await p.setViewport({ width, height, deviceScaleFactor: 1.5 })
  await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: scheme }])
  const ready = () => p.waitForSelector('html[data-ready]')
  await p.goto(address + '/' + at); await ready()
  return {
    p, text: s => p.$eval(s, e => e.textContent), value: s => p.$eval(s, e => e.value),
    cards: async () => (await p.$$('#wall button:not(.new)')).length, off: s => p.$eval(s, e => e.disabled || e.hidden),
    type: async (s, v) => { await p.$eval(s, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })) }, v); await wait(v.length > 1500 ? 900 : 150) },
    paste: async v => { await p.$eval('#text', (e, v) => { const d = new DataTransfer(); d.setData('text/plain', v); e.focus(); if (e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }))) document.execCommand('insertText', false, v) }, v); await wait(250) },
    click: async s => { await p.click(s); await wait(120) }, copied: () => p.evaluate(() => window.copied), reload: async () => { await p.reload(); await ready() },
    shot: (n, fullPage) => p.screenshot({ path: `shots/${n}.png`, fullPage: !!fullPage }),
    fits: async () => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'scrolls sideways')
  }
}

async function notes() {
  const t = await open(1280, 800), { p } = t
  await t.shot('first', true); assert.equal(await t.cards(), 5); assert.match(await t.text('#title'), /Made-up/); assert.ok(await t.off('#copy')); assert.ok(await t.off('#remove'))
  // Real keys: the note saves itself while you write
  await p.keyboard.type(msg); await wait(200); await t.shot('written')
  assert.equal(await t.cards(), 1); assert.equal(await t.text('#title'), '1 note'); assert.match(await t.text('#say'), /34 characters in 33 moves\. Saved/)
  await t.click('#copy'); assert.equal(await t.copied(), game); await t.click('#link'); assert.equal(await t.copied(), `${address}/#${address1}`)
  await t.reload(); assert.equal(await t.cards(), 1); assert.equal(await t.value('#text'), '')
  const kept = await p.evaluate(() => localStorage.getItem('300-games')); assert.ok(!kept.includes('cake'))
  // Paste a game: it's read. Paste the same: it's found. Paste something broken or ordinary: it's text.
  await t.paste(other); assert.equal(await t.value('#text'), 'Second note'); assert.equal(await t.cards(), 2)
  await t.click('.new'); await t.paste(game); assert.equal(await t.value('#text'), msg); assert.match(await t.text('#notice'), /already/); assert.equal(await t.cards(), 2)
  await t.click('.new'); await t.paste('https://300.heyalex.dev/#' + Translate.link(await Translate.write('By link'))); assert.equal(await t.value('#text'), 'By link'); assert.equal(await t.cards(), 3)
  await t.click('.new'); await t.paste('1. e4 e5 2. Ke3'); assert.equal(await t.value('#text'), '1. e4 e5 2. Ke3'); assert.match(await t.text('#notice'), /plain text/); assert.equal(await t.cards(), 4)
  await t.click('.new'); await t.paste('1. Buy milk\n2. Call Ida'); assert.equal(await t.cards(), 5)
  // Emptying a note takes it off the wall, and writing brings it back to its place
  await t.type('#text', ''); assert.equal(await t.cards(), 4); await t.type('#text', 'Milk'); assert.equal(await t.cards(), 5)
  // Remove, undo, restart
  await t.click('#remove'); assert.equal(await t.cards(), 4); assert.equal(await t.value('#text'), ''); await t.click('#notice button'); assert.equal(await t.cards(), 5); assert.equal(await t.value('#text'), 'Milk')
  // Leaving a long note at once still saves it
  const long = Array.from({ length: 700 }, (_, i) => 'word' + (i * 7919 % 997)).join(' ')
  await t.click('.new'); await p.$eval('#text', (e, v) => { e.value = v; e.dispatchEvent(new Event('input')) }, long); await p.click('#wall button:nth-child(3)'); await wait(1000)
  assert.equal(await t.cards(), 6); assert.notEqual(await t.value('#text'), long)
  await t.reload(); assert.equal(await t.cards(), 6); await t.click('#wall button:nth-child(2)'); assert.equal(await t.value('#text'), long); assert.ok(await t.off('#link')); await t.shot('long')
  await t.type('#at', '200'); assert.match(await t.text('#why'), /^Game 2, move 1\. White/); assert.equal(await t.text('#moves .on'), (await t.text('#why')).split(': ')[1])
  await t.type('#text', 'x'.repeat(50001)); assert.match(await t.text('#say'), /50,000 is the most.*isn’t saved/); await t.type('#text', long)
  // Search
  await t.type('#search', 'CAKE'); assert.equal(await t.cards(), 1); await t.type('#search', 'zzz'); assert.match(await t.text('#empty'), /zzz/); await t.type('#search', '')
  // A stored game that can't be read is never thrown away, and another tab is noticed
  await p.evaluate(() => localStorage.setItem('300-games', localStorage.getItem('300-games') + '\n[Event "?"]\n[Round "1"]\n\n1. e4 e5 *\n')); await t.reload()
  const two = await p.browserContext().newPage(); await two.goto(address); await two.waitForSelector('html[data-ready]')
  await two.click('#wall button:nth-child(2)'); await wait(80); await two.click('#remove'); await wait(400); await two.close()
  assert.equal(await t.cards(), 5, 'the other tab'); assert.match(await p.evaluate(() => localStorage.getItem('300-games')), /1\. e4 e5 \*/)
  for (let i = 0; i < 5; i++) { await t.click('#wall button:nth-child(2)'); await t.click('#remove') }
  assert.match(await t.text('#title'), /Made-up/); await t.reload(); assert.equal(await t.cards(), 5)
}
async function play() {
  const t = await open(1440, 900), { p } = t
  await t.click('#wall button:nth-child(4)'); assert.equal(await t.value('#text'), 'Do not trust the third step.'); assert.match(await t.text('#title'), /Made-up/)
  assert.equal(await t.value('#at'), await p.$eval('#at', e => e.max), 'a note opens at its end'); await t.shot('end')
  await t.click('#play'); await wait(1500); await t.click('#play'); const at = await p.$eval('#at', e => +e.value); assert.ok(at >= 1 && at < 6, 'play'); await wait(700); assert.equal(await p.$eval('#at', e => +e.value), at, 'pause')
  await t.click('#moves li:nth-child(9) button:nth-of-type(2)'); assert.match(await t.text('#why'), /^Move 9\. Black has \d+ possible moves?\. The text picks number \d+: \S+/); await t.shot('move')
  assert.equal(await t.p.evaluate(() => localStorage.getItem('300-games')), null, 'looking saved something')
  await p.focus('#text'); await p.keyboard.type('!'); await wait(250); assert.equal(await t.cards(), 1); assert.match(await t.text('#title'), /1 note/)
}
async function links() {
  const t = await open(1280, 800, 'dark', '#' + address1), { p } = t
  assert.equal(await t.value('#text'), msg); assert.match(await t.text('#say'), /isn’t saved until/); assert.equal(await p.evaluate(() => localStorage.length), 0); await t.shot('dark-link')
  await t.click('#keep'); assert.equal(await t.cards(), 1); assert.equal(await p.evaluate(() => location.hash), ''); await t.reload(); assert.equal(await t.cards(), 1)
  const bad = await open(1280, 800, 'light', '#e4.e4'); assert.match(await bad.text('#say'), /damaged/)
  const how = await open(1280, 800, 'light', '#how'); assert.equal(await how.cards(), 5)
}
async function sizes() {
  for (const [w, h, n] of [[390, 844, 'phone'], [768, 1024, 'tablet'], [960, 600, 'small'], [1600, 1000, 'large']]) {
    const t = await open(w, h); await t.fits(); await t.click('#wall button:nth-child(3)'); await wait(500); await t.fits(); await t.shot(n, n === 'phone')
  }
}
async function files() {
  const t = await open(1200, 820)
  await (await t.p.$('#file')).uploadFile('shots/file.pgn'); await wait(600); assert.equal(await t.cards(), 2); assert.match(await t.text('#notice'), /2 notes read and saved. 1 game had no note in it/)
  const session = await t.p.createCDPSession(); let saved
  await session.send('Browser.setDownloadBehavior', { behavior: 'deny', eventsEnabled: true, browserContextId: t.p.browserContext().id })
  session.on('Browser.downloadWillBegin', e => { saved = e.suggestedFilename })
  await t.click('#saveAll'); await wait(400); assert.equal(saved, '300-notes.pgn')
  await t.p.goto(address + '/api'); assert.equal(await t.text('h1'), 'The API'); await t.fits(); await t.shot('api', true); await t.p.setViewport({ width: 390, height: 844 }); await t.fits()
  const r = await t.p.goto(address + '/nope'); assert.equal(r.status(), 404); assert.match(await t.text('h1'), /legal move/); await t.shot('404')
}
writeFileSync('shots/file.pgn', game + '\n' + other + '\n[Event "?"]\n[Round "1"]\n\n1. e4 e5 2. Nf3 *\n')
try {
  await Promise.all([notes(), play(), links(), sizes(), files()])
  assert.deepEqual(errors, []); assert.deepEqual(outside, [], 'asked another site for something')
  console.log(address, 'works')
} finally { await b.close(); local?.server.close() }
