// Run after building the library. GALLERY_URL targets a deployed copy.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { join } from 'node:path'

const url = process.env.GALLERY_URL
const server = url
  ? null
  : await preview({
      build: { outDir: process.env.K_DIST || 'dist' },
      preview: { host: '127.0.0.1', port: 0 },
    })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
  args: ['--enable-gpu', '--use-angle=d3d11'],
})
const mobile = Boolean(process.env.MOBILE_TEST)
const page = await browser.newPage(
  mobile
    ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
    : { viewport: { width: 1360, height: 810 } },
)
page.setDefaultTimeout(135000)
const requests = [],
  errors = []
page.on('request', (r) => {
  if (r.url().includes('kestrel')) requests.push(r.url().slice(0, 150))
})
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message.slice(0, 200))
})
page.on('console', (m) => {
  if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 200))
})
const shot = async (id) => {
  if (process.env.K_OUT)
    await page.screenshot({
      path: join(
        process.env.K_OUT,
        (url ? 'live-' : 'local-') + (mobile ? 'mobile-' : '') + 'gallery-' + id + '.jpg',
      ),
      quality: 93,
    })
}
const showModel = async () => {
  await page.locator('.k-switch:not(:disabled)').filter({ hasText: 'Enter flight' }).waitFor()
  const state = await page.evaluate(() => {
    const frame = document.querySelector('.k-stage iframe')
    const f = frame.contentWindow
    return [
      !!f.inspection,
      !f.flight,
      frame.contentDocument.body.classList.contains('clean'),
      frame.contentDocument.querySelectorAll('canvas').length,
    ]
  })
  assert.deepEqual(state, [true, true, true, 1])
}
try {
  await page.goto(url || server.resolvedUrls.local[0], { timeout: 125000 })
  const card = page.locator('a.card[href="#/kestrel"]')
  await card.waitFor({ timeout: 25000 })
  assert.equal(await card.count(), 1)
  await page.evaluate(() => document.querySelector('a[href="#/kestrel"] img').decode())
  await shot('catalog')
  assert(!requests.some((u) => u.includes('/interactive/') || u.includes('.glb')))
  await card.click()
  await showModel()
  await shot('aircraft')
  console.log('Model opened', requests)
  assert.equal(requests.filter((u) => u.includes('interactive/kestrel.html')).length, 1)
  assert(!requests.some((u) => u.includes('kestrel-flight') || u.includes('.glb')))
  const win = () => page.frameLocator('.k-stage iframe')
  await page.locator('.k-rig').click()
  await win().locator('#gear').waitFor()
  await shot('rig')
  await page.locator('.k-rig').click()
  await page.locator('.k-files summary').click()
  const downloads = await page.locator('.k-menu a').evaluateAll((links) => links.map((a) => a.href))
  assert.match(downloads[0], /Kestrel-Studio-Kit.zip$/)
  assert.match(downloads[1], /glb\/kestrel\.glb\?v=/)
  assert.match(downloads[2], /Kestrel-Model-Only.glb$/)
  console.log('Downloads', downloads)
  await shot('download')
  await page.locator('.k-files summary').click()
  if (!mobile) {
    await page.locator('.k-switch').click()
    await page.getByRole('button', { name: 'Back to model' }).waitFor()
    await page.locator('.k-loading').waitFor({ state: 'hidden' })
    await win().locator('#world').waitFor()
    assert.equal(requests.filter((u) => u.includes('interactive/kestrel-flight.html')).length, 1)
    assert.equal(await page.locator('iframe').count(), 1)
    await shot('flight')
    await win().locator('#start').selectOption('air')
    await page.mouse.move(380, 380)
    await page.mouse.down()
    await page.mouse.move(512, 380)
    await page.waitForFunction(
      () => document.querySelector('.k-stage iframe').contentWindow.flight?.s.roll > 0.78,
      null,
      { timeout: 15000 },
    )
    await shot('turn')
    await page.mouse.up()
    await page.waitForFunction(
      () => Math.abs(document.querySelector('.k-stage iframe').contentWindow.flight.s.roll) < 0.02,
      null,
      { timeout: 10000 },
    )
    console.log('Turn and roll-out passed')
    await page.locator('.k-switch').click()
    await showModel()
    assert.equal(requests.filter((u) => u.includes('interactive/kestrel.html')).length, 1)
    assert.equal(await page.locator('iframe').count(), 1)
    await shot('returned')
  }
  await page.locator('.k-exit').click()
  await page.locator('#model').waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.kestrel,iframe').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS model first, controls, downloads, exit', mobile ? 'mobile' : 'desktop')
} catch (e) {
  console.log(page.url(), requests)
  await shot('error').catch(() => {})
  throw e
} finally {
  await browser.close()
  await server?.close()
}
