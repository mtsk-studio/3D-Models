// After npm run build, run node tools/loading.browser.mjs [model-id ...].
// Set GALLERY_URL for a deployed site, MOBILE_TEST=1 for a touch viewport.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || chromium.executablePath(),
  args: ['--enable-gpu'],
})
let server
try {
  const page = await browser.newPage(
    process.env.MOBILE_TEST
      ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1360, height: 850 } },
  )
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Falling back to ')) errors.push(m.text())
  })
  const transfers = new Set()
  page.on('response', (r) => {
    const path = new URL(r.url()).pathname
    if (path.includes('/stream/') && r.ok()) transfers.add(path.split('/').at(-1))
  })
  const url = process.env.GALLERY_URL
  if (!url) server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
  await page.goto(url || server.resolvedUrls.local[0])
  await page.locator('a.card').first().waitFor()
  const catalog = await page.locator('#initial-catalog').evaluate((el) => JSON.parse(el.textContent))
  const ids = process.argv.slice(2)
  const cards = await page.locator('a.card').evaluateAll((links) => links.map((a) => a.hash.slice(2)))
  for (const id of ids.length ? ids : cards) {
    // Observe the actual visible meter, including fast cached loads that can
    // finish between two Playwright polls.
    await page.evaluate(() => {
      const panel = document.querySelector('#transfer')
      const bar = panel.querySelector('progress')
      const percent = panel.querySelector('#percent')
      window.samples = []
      window.monitor = new MutationObserver(() => {
        if (!panel.getClientRects().length || !percent.textContent) return
        window.samples.push([bar.value, percent.textContent])
      })
      window.monitor.observe(panel, { childList: true, subtree: true })
    })
    await page.locator('a.card[href="#/' + id + '"]').click()
    await page.waitForFunction(() =>
      document.querySelector('#model.immersive, #placeholder[hidden], #load-error:not([hidden])'),
    )
    const samples = await page.evaluate(() => {
      window.monitor.disconnect()
      return window.samples
    })
    assert.ok(await page.locator('#load-error').isHidden(), id + ' failed to load')
    assert.ok(
      samples.some(([value]) => value > 0 && value < 100),
      id + ' missing progress',
    )
    for (const [i, [value, label]] of samples.entries()) {
      assert.equal(label, value + '%', id + ' mismatched percentage')
      assert.ok(value > 0 && (!i || value >= samples[i - 1][0]), id + ' stalled or decreased')
    }
    assert.equal(samples.at(-1)[0], 100, id + ' did not finish')
    const meta = catalog.find((item) => item.id === id)
    for (const entry of [meta, meta?.rear]) {
      if (entry?.streamBytes) assert(transfers.has(entry.id + '.bin'), 'Missing stream for ' + entry.id)
    }
    console.log(id, new Set(samples.map(([value]) => value)).size, 'distinct percentages, reached 100%')
    await page.evaluate(() => (location.hash = ''))
    await page.waitForFunction(() => !document.querySelector('#model').open)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server?.close()
}
