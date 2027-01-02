import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const b = await chromium.launch({
  args: process.env.ORBIT_GPU
    ? ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist']
    : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await b.newPage({ viewport: { width: 800, height: 540 } })
  await page.addInitScript(() => {
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        window.testAudio = this
        this.probe = this.createAnalyser()
        this.probe.fftSize = 8192
        this.voices = []
      }
      createGain() {
        const gain = super.createGain()
        gain.connect(this.probe)
        this.voices.push(gain)
        return gain
      }
    }
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.text().includes('Sound unavailable')) errors.push(m.text())
  })
  await page.goto(pathToFileURL(resolve('public/interactive/last-orbit.html')).href)
  async function level(name, expected) {
    await page.waitForTimeout(600)
    const snapshot = await page.evaluate(() => {
      const ctx = window.testAudio
      const values = new Float32Array(ctx.probe.fftSize)
      ctx.probe.getFloatTimeDomainData(values)
      const rms = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0) / values.length)
      return { state: ctx.state, rms, levels: ctx.voices.map((g) => g.gain.value.toFixed(2)) }
    })
    console.log(name, snapshot)
    assert.equal(snapshot.rms > 0.001, expected)
    return snapshot
  }
  await page.locator('#audio').click()
  await page.waitForFunction(() => window.testAudio?.voices.length >= 2)
  await level('Awakened', true)
  await page.keyboard.press('3')
  await level('Eclipse', true)
  await page.keyboard.press('4')
  assert.deepEqual((await level('Supernova', true)).levels, ['0.43', '0.17', '0.56', '0.76'])
  await page.keyboard.press('4')
  assert.equal((await level('Replay', true)).levels.length, 6)
  await page.keyboard.press('1')
  await level('Dormant', false)
  await page.keyboard.press('2')
  await page.keyboard.press('m')
  await level('Muted', false)
  await page.keyboard.press('m')
  await level('Restored', true)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => window.testAudio.state === 'suspended')
  await page.keyboard.press('Space')
  await level('Resumed', true)
  assert.deepEqual(errors, [])
} finally {
  await b.close()
}
