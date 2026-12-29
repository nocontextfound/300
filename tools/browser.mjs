// Serves site/ the way Cloudflare does, with the headers from _headers, and opens a Chrome nobody sees.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import puppeteer from 'puppeteer-core'

const site = fileURLToPath(new URL('../site/', import.meta.url))
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', png: 'image/png' }
export async function serve() {
  const policy = /Content-Security-Policy: (.*)/.exec(await readFile(site + '_headers', 'utf8'))[1]
  const server = createServer(async (q, r) => {
    let name = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html', status = 200, body
    if (name === 'api') name = 'api.html'
    try { if (name.includes('..')) throw 0; body = await readFile(site + name) } catch { status = 404; name = '404.html'; body = await readFile(site + name) }
    r.writeHead(status, { 'Content-Type': types[name.split('.').pop()] || 'text/plain', 'Content-Security-Policy': policy }).end(body)
  })
  await new Promise(done => server.listen(0, '127.0.0.1', done))
  return { server, address: `http://127.0.0.1:${server.address().port}` }
}
export const chrome = () => puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
  args: ['--mute-audio', '--use-mock-keychain', '--password-store=basic', '--allow-file-access-from-files']
})
