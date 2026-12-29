// Draws the road sign (site/img/icon.png) and the share picture (site/img/share.png).
import { fileURLToPath } from 'node:url'
import { chrome, serve } from './browser.mjs'
const img = fileURLToPath(new URL('../site/img/', import.meta.url))
const font = `@font-face{font-family:SF;src:url(file:///System/Library/Fonts/SFNS.ttf);font-weight:100 1000;font-stretch:30% 150%}`
const sign = `<svg viewBox="0 0 256 256" width="256" height="256"><defs><linearGradient id="t" x2="0" y2="1"><stop stop-color="#2c2d32"/><stop offset="1" stop-color="#111215"/></linearGradient></defs>
<rect x="25" y="25" width="206" height="206" rx="47" fill="url(#t)"/>
<path d="M128 49L207 112V205H49V112Z" fill="#c58be0" stroke="#c58be0" stroke-width="16" stroke-linejoin="round"/>
<path d="M128 54L203 114V201H53V114Z" fill="none" stroke="#111215" stroke-width="5" stroke-linejoin="round"/>
<text x="128" y="180" text-anchor="middle" font-family="SF" font-weight="900" style="font-stretch:72%" font-size="76" fill="#111215">300</text></svg>`
const { server, address } = await serve(), b = await chrome(), p = await b.newPage()
await p.goto(new URL('.', import.meta.url).href)
await p.setViewport({ width: 256, height: 256 })
await p.setContent(`<style>${font}body{margin:0}</style>${sign}`)
await p.evaluate(() => document.fonts.ready)
await new Promise(r => setTimeout(r, 200))
await p.screenshot({ path: img + 'icon.png', omitBackground: true })

await p.goto(address)
await p.setViewport({ width: 1200, height: 630 })
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }])
await p.waitForSelector('html[data-ready]')
const board = await p.evaluate(async () => {
  const [g] = await Translate.write('Meet me by the fountain at noon.'), c = document.createElement('canvas'), n = 12
  const at = UI.at(g, n)
  UI.board(c, at.position, UI.look(), { last: g.played[n], choices: at.legal })
  return c.toDataURL()
})
await p.goto(new URL('.', import.meta.url).href)
await p.setContent(`<style>${font}body{margin:0;background:#f4f3f6;color:#1c1822;font-family:SF;width:1200px;height:630px;display:flex;align-items:center;gap:56px;padding-left:64px;box-sizing:border-box;overflow:hidden}
img{width:512px;image-rendering:pixelated;border-radius:8px}h1{font-size:68px;line-height:1.03;letter-spacing:-.025em;font-weight:760;margin:18px 0 18px}p{font-size:27px;line-height:1.35;margin:0;color:#5f586b}svg{width:104px;height:104px;margin-left:-10px}</style>
<div style="width:500px">${sign}<h1>Turn any text into a chess game</h1><p>And the game back into the text.</p></div><img src="${board}">`)
await p.evaluate(() => document.fonts.ready)
await new Promise(r => setTimeout(r, 200))
await p.screenshot({ path: img + 'share.png' })
await b.close(); server.close()
