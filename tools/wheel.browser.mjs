// Build first. Set GALLERY_URL to check the deployed Pages build instead.
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const external = process.env.GALLERY_URL
const server = external ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } })
const output = process.env.W_OUT
const base = external || server.resolvedUrls.local[0]
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
  args: ['--enable-gpu', '--use-angle=d3d11', '--disable-background-networking'],
})
const page = await browser.newPage({ viewport: { width: 1360, height: 808 }, acceptDownloads: true })
const errors = []
page.setDefaultTimeout(60000)
page.on('console', (m) => {
  if (m.type() === 'error' || /Cannot display/.test(m.text())) {
    errors.push(m.text())
    console.log(m.text().slice(-1000))
  }
})
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.stack)
})
const $ = (s) => page.locator(s)
async function snap(name) {
  if (output) {
    await page.waitForTimeout(420)
    await page.screenshot({ path: join(output, name + '.png'), timeout: 35000 })
  }
}
try {
  const now = Date.now()
  await page.goto(base + '?wheel-check=' + Date.now() + '#/chiron-wheel', {
    waitUntil: 'domcontentloaded',
  })
  await $('.wh-canvas canvas').waitFor({ state: 'visible', timeout: 120000 })
  console.log('Wheel ready', Date.now() - now, base)
  await snap('studio')
  assert.equal(await $('#wh-speed').innerText(), '0')
  assert(await $('.wh-stop').isDisabled())
  await $('#wh-set').press('End')
  await page.waitForFunction(() => document.querySelector('#wh-rpm')?.textContent === '3,438')
  await snap('speed')
  await $('.wh-stop').click()
  await page.waitForTimeout(850)
  const first = Number(await $('#wh-speed').innerText())
  console.log('Speed during stop', first)
  assert(first > 0 && first < 440)
  await snap('braking')
  await $('.wh-stop').click()
  const held = await $('#wh-speed').innerText()
  await page.waitForTimeout(500)
  assert.equal(await $('#wh-speed').innerText(), held)
  await $('#wh-set').fill('100')
  await $('#wh-pressure').fill('50')
  await $('.wh-stop').click()
  await page.waitForFunction(
    () => document.querySelector('.wh-status')?.textContent === 'Stopped',
    {},
    { timeout: 15500 },
  )
  console.log('Half pressure', await $('.wh-stats').innerText())
  assert.match(await $('.wh-stats').innerText(), /66\.0 m/)
  await snap('stop')
  await $('.wh-stop').click()
  await page.waitForFunction(() => document.querySelector('#wh-speed')?.textContent === '100')
  await $('.wh-reset').click()
  await $('[data-angle=Back]').click()
  await snap('back')
  await $('[data-angle=Brake]').click()
  await snap('brake')
  await $('[data-angle=Studio]').click()
  await $('[data-mode=inspect]').click()
  const list = $('.wh-list button')
  assert.equal(await list.count(), 1160)
  await snap('inspector')
  await $('.wh-select select').selectOption('section')
  await snap('section')
  await $('.wh-all').click()
  await $('.wh-search input').fill('shaft spline')
  assert.equal(await list.count(), 23)
  await list.first().click()
  await snap('single')
  await $('[data-nudge="1"]').click()
  assert.match(await $('.wh-count').innerText(), /2 \/ 23/)
  await $('.wh-all').click()
  await $('#wh-split').fill('84')
  await snap('split')
  await $('.wh-all').click()
  await $('.wh-canvas canvas').dblclick()
  await page.waitForFunction(() => !!document.querySelector('.wh-list [aria-pressed=true]'))
  await page.keyboard.press('Escape')
  await $('[data-mode=test]').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await $('#wh-set').fill('403')
  await snap('mobile')
  await $('.wh-stop').click()
  await snap('mobile-stop')
  await $('[data-mode=inspect]').click()
  await $('.wh-select select').selectOption('Cage 1')
  await snap('mobile-parts')
  assert.equal(await list.count(), 34)
  await page.setViewportSize({ width: 844, height: 390 })
  await $('[data-mode=test]').click()
  await snap('landscape')
  if (!process.env.SKIP_DOWNLOAD) {
    const [file] = await Promise.all([page.waitForEvent('download'), $('.wh-save').click()])
    const buf = await readFile(await file.path())
    assert.equal(file.suggestedFilename(), 'chiron-wheel.glb')
    assert.equal(
      createHash('sha256').update(buf).digest('hex'),
      'c31970459c165d339cf7eeae7abdf29662d747e4328dfeea67fc6309c4c6d7f7',
    )
    console.log('Download verified', buf.length)
  }
  await $('[data-action=back]').click()
  await $('.wh').waitFor({ state: 'detached' })
  await page.setViewportSize({ width: 1320, height: 800 })
  await snap('gallery')
  assert.equal(await $('a[href="#/chiron-wheel"]').count(), 1)
  assert.equal(errors.length, 0)
  console.log('Wheel checks passed')
} finally {
  await browser.close()
  if (server) await server.close()
}
