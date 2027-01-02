import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  args: process.env.ORBIT_GPU
    ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: 1500, height: 940 } })
  p.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 1200))
  })
  p.on('pageerror', (e) => console.log(e.message))
  await p.goto(pathToFileURL(resolve('public/interactive/last-orbit.html')).href)
  await p.keyboard.press('h')
  for (const [key, name] of [
    ['j', 'grip'],
    ['b', 'blade'],
    ['g', 'joint'],
    ['r', 'wide'],
  ]) {
    await p.keyboard.press(key)
    await p.waitForTimeout(320)
    assert.equal(await p.locator('#error').innerText(), '')
    await p.screenshot({ path: '../' + name + '.png' })
  }
  await p.keyboard.press('4')
  await p.waitForTimeout(1560)
  await p.keyboard.press('Space')
  await p.waitForTimeout(280)
  await p.screenshot({ path: '../surge.png' })
  await p.keyboard.press('Space')
  await p.waitForTimeout(1220)
  await p.keyboard.press('Space')
  await p.waitForTimeout(200)
  await p.screenshot({ path: '../shock.png' })
  await p.keyboard.press('b')
  await p.waitForTimeout(250)
  await p.screenshot({ path: '../auric.png' })
} finally {
  await browser.close()
}
