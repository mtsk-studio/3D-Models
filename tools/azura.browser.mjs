// Optional real WebGL check. Run `node tools/azura.browser.mjs` with
// CHROME_PATH set if Chromium is not installed in the Playwright cache.
// Set AZURA_URL to the deployed gallery link to exercise its embedded builder.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { validateBytes } from 'gltf-validator'

const link = process.env.AZURA_URL
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 780 }, acceptDownloads: true })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const ui = link ? page.frameLocator('iframe.immersive-view') : page
  const el = (id) => ui.locator('#' + id)
  const tab = (id) => ui.locator('[data-tab=' + id + ']').click()
  const wait = async () => {
    await ui.locator('body[data-ready=yes]').waitFor()
    await el('busy').waitFor({ state: 'hidden' })
  }
  const state = async (mode) =>
    ui.locator('#oceanState[data-state=' + mode + ']').waitFor({ timeout: 20000 })
  await page.goto(link || pathToFileURL(resolve('public/interactive/port-azura.html')).href)
  await wait()
  await tab('lots')
  await el('building').selectOption('0')
  await el('levels').selectOption('1')
  await el('locate').click()
  await tab('lots')
  assert.equal(await el('levels').inputValue(), '1')
  await el('quickApply').click()
  await wait()
  await page.reload()
  await wait()
  await tab('lots')
  assert.equal(await el('levels').inputValue(), '1')
  assert.equal(await el('editState').getAttribute('data-pending'), 'false')
  await el('save').click()
  await el('scope').selectOption('house')
  const [download] = await Promise.all([page.waitForEvent('download'), el('download').click()])
  const bytes = await readFile(await download.path())
  const report = await validateBytes(new Uint8Array(bytes), { maxIssues: 10000 })
  assert.equal(report.issues.numErrors + report.issues.numWarnings, 0)
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const homes = json.nodes.filter((n) => n.extras?.role === 'Building')
  assert.equal(homes.length, 1)
  assert.equal(homes[0].extras.floors, 1)
  assert.ok(json.nodes.some((n) => n.name === 'Roof'))
  assert.ok(!json.nodes.some((n) => n.name === 'Upper floor'))
  await el('close').click()
  await tab('light')
  assert.equal(await el('glide').inputValue(), '0')
  const previous = await el('quality').inputValue()
  // Hold only the GPU completion signal in this isolated page. The renderer
  // and other controls remain active during the timeout test.
  await el('ocean').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2')
    gl.clientWaitSync = () => gl.TIMEOUT_EXPIRED
  })
  await el('quality').selectOption('high')
  await state('loading')
  await el('evening').click()
  assert.equal(await el('hour').inputValue(), '19.1')
  await state('fallback')
  assert.equal(await el('quality').inputValue(), previous)
  await el('ocean').evaluate((canvas) => {
    delete canvas.getContext('webgl2').clientWaitSync
  })
  await el('quality').selectOption('high')
  await state('active')
  await el('noon').click()
  assert.equal(await el('hour').inputValue(), '14.8')
  await el('quality').selectOption(previous)
  assert.deepEqual(errors, [])
  console.log(
    'Port Azura passed frame, rebuild, reload, single-house GLB validation, Full ocean timeout and retry.',
  )
} finally {
  await browser.close()
}
