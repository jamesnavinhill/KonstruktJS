import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const source = fileURLToPath(new URL('../', import.meta.url))
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8', '.glb': 'model/gltf-binary', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg',
  '.gif': 'image/gif', '.bin': 'application/octet-stream', '.woff2': 'font/woff2',
}

export async function serve(port = 0, built = false, mount = '/') {
  const root = built ? resolve(source,'dist') : source
  const server = createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://localhost')
      if (pathname === '/favicon.ico') return res.writeHead(204).end()
      if (!pathname.startsWith(mount)) throw new Error('Unsupported path')
      const key = pathname === mount ? 'index.html' : decodeURIComponent(pathname.slice(mount.length))
      const path = resolve(root, key)
      const type = mime[extname(path)]
      if (!['GET', 'HEAD'].includes(req.method) || !path.startsWith(resolve(root) + sep) ||
        !/^(?:index\.html$|example\.html$|courtyard\.html$|garden\.html$|gorge\.html$|demo\/|docs\/media\/|src\/|assets\/|node_modules\/three\/(?:build|examples\/jsm)\/)/.test(key) ||
        !type || key.includes('..') || /[\\:]/.test(key)) throw new Error('Unsupported request')
      const body = await readFile(path)
      res.writeHead(200, {
        'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
        'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp',
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch {
      res.writeHead(404).end('Not found')
    }
  })
  await new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok))
  const url = 'http://127.0.0.1:' + server.address().port + mount
  return { url, close: () => { server.closeAllConnections(); server.close() } }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args=process.argv.slice(2)
  const port=args.find(arg=>arg!=='--dist')
  const built=args.includes('--dist')
  try {
    console.log((await serve(Number(port??4878),built)).url)
  } catch(error) {
    if(port!==undefined || error.code!=='EADDRINUSE')throw error
    const {url}=await serve(0,built)
    console.log('Port 4878 is in use. Open this local preview instead.')
    console.log(url)
  }
}

