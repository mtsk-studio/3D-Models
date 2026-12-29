import { chromium } from 'playwright-core'
import { build } from 'vite'

const origin = 'http://127.0.0.1'
export async function startRenderer() {
  const bundle = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    base: './',
    build: { write: false, minify: false, rolldownOptions: { input: 'tools/thumbnail.js' } },
  })
  const files = new Map()
  for (const output of bundle.output) {
    if (output.type === 'chunk')
      files.set('/' + output.fileName, { contentType: 'text/javascript', body: output.code })
    if (output.type === 'asset')
      files.set('/' + output.fileName, {
        contentType: output.fileName.endsWith('.wasm') ? 'application/wasm' : 'text/javascript',
        body: Buffer.from(output.source),
      })
    if (output.isEntry)
      files.set('/', {
        contentType: 'text/html',
        body: '<!doctype html><body><script type="module" src="/' + output.fileName + '"></script>',
      })
  }
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  return {
    async render(bytes, row) {
      const page = await browser.newPage({
        viewport: { width: 1000, height: 720 },
        deviceScaleFactor: 1,
        serviceWorkers: 'block',
      })
      try {
        // Serve a single model and the pinned local JS/WASM. No external requests.
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url())
          if (url.origin !== origin) return route.abort()
          if (url.pathname === '/model.glb')
            return route.fulfill({ body: bytes, contentType: 'model/gltf-binary' })
          if (files.has(url.pathname)) return route.fulfill(files.get(url.pathname))
          return route.abort()
        })
        await page.goto(origin + '/')
        const result = await page.evaluate(async (data) => {
          return Promise.race([
            window.capture(data),
            new Promise((_, reject) =>
              setTimeout(() => reject(Error('Model rendering timed out')), 120000),
            ),
          ])
        }, row)
        return { stats: result.stats, preview: Buffer.from(result.webp, 'base64') }
      } finally {
        await page.close()
      }
    },
    close: () => browser.close(),
  }
}
