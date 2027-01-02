import { packModel } from './package.mjs'
import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { inspect, digest } from '../tools/catalog.mjs'
const html = 'public/interactive/last-orbit.html'
async function bundle(input) {
  let result = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'error',
    build: {
      write: false,
      rolldownOptions: { input: 'last-orbit/' + input + '.js', output: { format: 'iife' } },
    },
  })
  return result.output.find((x) => x.isEntry).code.replaceAll('</script', '<\\/script')
}
let code = await bundle('viewer')
for (const key of ['Awakened', 'Eclipse', 'Supernova', 'Lightning']) {
  const raw = await readFile('last-orbit/' + key + '.mp3')
  code = code.replace('__' + key.toUpperCase() + '__', raw.toString('base64'))
}
await writeFile(
  html,
  (await readFile('last-orbit/template.html', 'utf8')).replace('/*bundle*/', () => code) +
    '\n<!--\n' +
    (await readFile('node_modules/three/LICENSE', 'utf8')) +
    '\n-->\n',
)
if (process.argv.includes('--bundle-only')) process.exit(0)
const browser = await chromium.launch({
  args: process.env.ORBIT_GPU
    ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1536, height: 1024 } })
  page.on('console', (m) => console.log(m.text().slice(0, 2000)))
  page.on('pageerror', (e) => console.error(e.stack))
  await page.goto(pathToFileURL(resolve(html)).href)
  await page.waitForSelector('canvas', { timeout: 6000 })
  await page.keyboard.press('h')
  await page.waitForTimeout(520)
  await page.screenshot({ path: '../hero.png' })
  await page.setViewportSize({ width: 1000, height: 720 })
  const preview = await page.evaluate(async () => {
    const can = document.createElement('canvas')
    can.width = 1000
    can.height = 720
    const ctx = can.getContext('2d')
    await new Promise(requestAnimationFrame)
    const src = document.querySelector('canvas')
    ctx.drawImage(src, 0, 0, 1000, 720)
    return can.toDataURL('image/webp', 0.96).split(',')[1]
  })
  await writeFile('public/previews/last-orbit.webp', Buffer.from(preview, 'base64'))
  await page.setViewportSize({ width: 1536, height: 1024 })
  await page.keyboard.press('g')
  await page.waitForTimeout(320)
  await page.screenshot({ path: '../guard.png' })
  if (process.argv.includes('--export')) {
    await page.goto('about:blank')
    await page.addScriptTag({ content: await bundle('export') })
    let data = await page.evaluate(() => window.file)
    const bytes = await packModel(Buffer.from(data, 'base64'), html)
    const { warnings, json } = await inspect(bytes)
    console.log(
      bytes.length,
      warnings,
      json.animations?.map((x) => x.name),
      digest(bytes),
    )
    await writeFile(resolve(process.env.MODEL_ROOT || '../gallery', 'public/glb/last-orbit.glb'), bytes)
    let path = 'tools/featured.json',
      src = await readFile(path, 'utf8')
    await writeFile(
      path,
      src.replace(/("id": "last-orbit"[\s\S]*?"hash": ")[^"]+/, (_, a) => a + digest(bytes)),
    )
  }
} finally {
  await browser.close()
}
