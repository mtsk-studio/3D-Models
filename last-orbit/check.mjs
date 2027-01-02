import { chromium } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
const server = await preview({ preview: { host: '127.0.0.1', port: 4417, open: false } })
let browser
try {
  browser = await chromium.launch({
    args: process.env.ORBIT_GPU
      ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  })
  const page = await browser.newPage({ viewport: { width: 1060, height: 720 } })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 500))
  })
  page.on('pageerror', (e) => console.error(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(180000)
  await page.goto(server.resolvedUrls.local[0])
  await page.locator('a[href="#/last-orbit"]').click()
  await page.waitForSelector('dialog.immersive')
  const frame = page.frameLocator('iframe.immersive-view')
  const nav = frame.locator('nav')
  await nav.waitFor()
  const f = page.frames().find((x) => x.url().startsWith('blob:'))
  async function settle(n = 13) {
    await f.evaluate(async (n) => {
      for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
    }, n)
  }
  const capture = async (id) => {
    await page.screenshot({ path: '../' + id + '.png' })
    console.log('Captured', id)
  }
  for (const [key, label] of [
    [2, 'Awakened'],
    [3, 'Eclipse'],
    [4, 'Supernova'],
    [1, 'Dormant'],
  ]) {
    if (key !== 2) await page.keyboard.press(String(key))
    if (key === 2) await frame.locator('#audio').click()
    await page.waitForTimeout(key === 4 ? 2250 : 970)
    await settle(key === 4 ? 22 : 11)
    assert.equal(await nav.locator('[aria-pressed=true]').innerText(), label)
    await capture(label)
  }
  await nav.getByText('Awakened').click()
  await settle(8)
  await page.keyboard.press('Space')
  assert.equal(await frame.locator('#pause').getAttribute('aria-label'), 'Resume')
  await page.mouse.move(538, 378)
  await page.mouse.down()
  await page.mouse.move(889, 354, { steps: 5 })
  await page.mouse.up()
  await settle(10)
  await capture('reverse')
  await frame.locator('#home').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await settle(3)
  await capture('mobile')
  await frame.locator('#focusCore').click()
  await settle(2)
  await capture('detail')
  await frame.locator('#exit').click()
  await page.waitForSelector('iframe.immersive-view', { state: 'detached' })
  assert.deepEqual(errors, [])
  console.log('Gallery route, state selection, pause, orbit, portrait, close passed.')
} finally {
  await browser?.close()
  await server.close()
}
