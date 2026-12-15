// Serves the landing page at / and the browser preview of the app at /app:
//   node landing/server.js
// Build the preview first (in app/):
//   GW_WEB=1 EXPO_NO_WEB_SETUP=1 npx expo export -p web --output-dir ../landing/app-web
const http = require('http')
const fs = require('fs')
const path = require('path')

const roots = {
  '/assets/': path.join(__dirname, '../app/public'),
  '/shots/': path.join(__dirname, 'shots'),
}
const types = { '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.ttf': 'font/ttf', '.ico': 'image/x-icon' }
const appDir = path.join(__dirname, 'app-web')
const backend = new URL(process.env.BACKEND_URL ?? 'http://127.0.0.1:8787')
// The app's screens in a glass phone frame, on the landing page's marble backdrop.
const frame = `<style>
body{background:linear-gradient(rgba(5,6,6,.62),rgba(5,6,6,.62)),#050606 url(/marble.svg) center/cover}
#root{max-width:430px;margin:0 auto;position:relative;overflow:hidden}
#root::after{content:'';position:absolute;inset:0;pointer-events:none;background:url(/marble.svg) center/cover;mix-blend-mode:screen;opacity:.16}
.rounded-3xl{backdrop-filter:blur(18px);box-shadow:inset 0 1px 0 rgba(255,255,255,.08),0 18px 44px rgba(0,0,0,.45)}
[role=tablist] *{overflow:visible!important}
*{scrollbar-width:none}
:root{color-scheme:dark}
[role=button],[role=link],[role=tab]{touch-action:manipulation;cursor:pointer}
[role=button]{transition:transform .15s,filter .15s}
[role=button]:hover{transform:translateY(-1px);filter:brightness(1.12)}
:focus-visible{outline:2px solid #D5E8E2!important;outline-offset:2px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
@media (min-width:481px){body{box-sizing:border-box;padding:18px 0}#root{border:1px solid rgba(226,240,235,.2);border-radius:34px;box-shadow:0 30px 80px rgba(0,0,0,.65)}}
</style></head>`
const port = Number(process.env.PORT ?? 3000)

http
  .createServer((req, res) => {
    const url = req.url.split('?')[0]
    if (url.startsWith('/api/')) {
      const options = { host: backend.hostname, port: backend.port, path: req.url.slice(4), method: req.method, headers: { ...req.headers, host: backend.host } }
      const upstream = http.request(options, (r) => {
        res.writeHead(r.statusCode, r.headers)
        r.pipe(res)
      })
      upstream.on('error', () => res.writeHead(502, { 'content-type': 'application/json' }).end('{"error":"Backend is not running"}'))
      return req.pipe(upstream)
    }
    if (url === '/app' || url.startsWith('/app/')) {
      const wanted = path.join(appDir, url.slice(4))
      const isFile = wanted.startsWith(appDir + path.sep) && path.extname(wanted) && fs.existsSync(wanted)
      if (isFile) return res.writeHead(200, { 'content-type': types[path.extname(wanted)] ?? 'application/octet-stream' }).end(fs.readFileSync(wanted))
      // Any other path is a screen of the app.
      return fs.readFile(path.join(appDir, 'index.html'), 'utf8', (err, html) => {
        if (err) return res.writeHead(404).end('Build the app preview first (see landing/server.js)')
        res.writeHead(200, { 'content-type': types['.html'] }).end(html.replace('</head>', frame))
      })
    }
    let file = url === '/' ? path.join(__dirname, 'index.html') : null
    if (url === '/marble.svg' || url === '/scene.js') file = path.join(__dirname, url.slice(1))
    for (const [prefix, dir] of Object.entries(roots)) {
      if (!url.startsWith(prefix)) continue
      const wanted = path.join(dir, url.slice(prefix.length))
      if (wanted.startsWith(dir + path.sep)) file = wanted
    }
    fs.readFile(file ?? '', (err, body) => {
      if (err) return res.writeHead(404).end('Not found')
      res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body)
    })
  })
  .listen(port, '127.0.0.1', () => console.log(`Landing page: http://localhost:${port}`))
