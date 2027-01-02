import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { digest } from '../tools/catalog.mjs'
const live = process.env.ORBIT_SITE
const server = live ? null : await preview({ preview: { host: '127.0.0.1', port: 4494, open: false } })
const b = await chromium.launch({
  args: process.env.ORBIT_GPU
    ? ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage({ viewport: { width: 1440, height: 960 }, acceptDownloads: true })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Sound unavailable')) errors.push(m.text())
  })
  p.setDefaultTimeout(120000)
  const site = live || server.resolvedUrls.local[0]
  const hash = digest(await readFile('dist/interactive/last-orbit-offline.html'))
  await p.goto(site)
  const zip = await p.request.get(new URL('interactive/Last-Orbit.zip', site).href, { timeout: 120000 })
  assert.ok(zip.ok())
  const payload = unzipSync(await zip.body())
  assert.equal(digest(payload['Last Orbit.html']), hash)
  console.log('Verified complete ZIP', hash)
  const dl = p.waitForEvent('download')
  await p.locator('article:has(a[href="#/last-orbit"]) a.save').click()
  const download = await dl
  assert.equal(download.suggestedFilename(), 'Last Orbit.html')
  await download.saveAs('../offline-check.html')
  assert.equal(
    digest(await readFile('../offline-check.html')),
    digest(await readFile('dist/interactive/last-orbit-offline.html')),
  )
  await p.locator('a[href="#/last-orbit"]').click()
  await p.waitForSelector('dialog.immersive')
  const viewer = p.frameLocator('iframe.immersive-view')
  const saveBundle = p.waitForEvent('download')
  await viewer.locator('#saveGLB').click()
  const bundle = await saveBundle
  assert.equal(bundle.suggestedFilename(), 'Last Orbit.html')
  assert.equal(digest(await readFile(await bundle.path())), hash)
  console.log('Verified gallery card and in-view downloads')
  await p.context().setOffline(true)
  await p.addInitScript(() => {
    const Native = window.AudioContext
    window.AudioContext = class extends Native {
      constructor() {
        super()
        window.ac = this
        this.sources = []
      }
      createBufferSource() {
        let s = super.createBufferSource()
        this.sources.push(s)
        return s
      }
    }
  })
  await p.goto(pathToFileURL(resolve('../offline-check.html')).href)
  for (const label of ['Dormant', 'Awakened', 'Eclipse', 'Supernova']) {
    await p.locator('nav').getByText(label).click()
    assert.equal(await p.locator('nav [aria-pressed=true]').innerText(), label)
    if (label !== 'Supernova') await p.waitForTimeout(450)
    console.log('Offline state', label)
  }
  await p.keyboard.press('h')
  await p.waitForFunction(() => window.ac?.sources.length === 4)
  await p.waitForTimeout(1460)
  await p.keyboard.press('Space')
  await p.waitForTimeout(220)
  await p.screenshot({ path: '../strike.png' })
  const details = await p.evaluate(() =>
    ac.sources.map((s) => [s.buffer.duration, s.loop, s.loopStart, s.loopEnd]),
  )
  console.log('Offline audio buffers', details)
  assert.equal(details[3][1], true)
  assert.equal(details[3][2], 2.5)
  await p.keyboard.press('Space')
  await p.waitForTimeout(1200)
  await p.screenshot({ path: '../after.png' })
  await p.keyboard.press('h')
  const save = p.waitForEvent('download')
  await p.locator('#saveGLB').click()
  const model = await save
  assert.equal(
    digest(await readFile(await model.path())),
    digest(await readFile('dist/glb/last-orbit.glb')),
  )
  await p.keyboard.press('4')
  await p.waitForFunction(() => ac.sources.length === 6)
  await p.waitForTimeout(1350)
  await p.screenshot({ path: '../showcase.png' })
  assert.deepEqual(errors, [])
  console.log('Verified offline playback, replay, and exact GLB recovery from the downloaded file')
} finally {
  await b.close()
  await server?.close()
}
