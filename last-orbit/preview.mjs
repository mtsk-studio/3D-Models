import { build } from 'vite'
import { chromium } from 'playwright-core'
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const folder = '../sequence'
await mkdir(folder, { recursive: true })
const result = await build({
  mode: 'orbitcapture',
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false,
    rolldownOptions: { input: 'last-orbit/viewer.js', output: { format: 'iife' } },
  },
})
const code = result.output.find((x) => x.isEntry).code
const pageHTML = (await readFile('last-orbit/template.html', 'utf8')).replace('/*bundle*/', () => code)
await writeFile(folder + '/frame.html', pageHTML)
const b = await chromium.launch({
  args: process.env.ORBIT_GPU
    ? ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
})
const fps = 24,
  length = 6
try {
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } })
  page.on('pageerror', (e) => console.error(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(0, 500))
  })
  await page.goto(pathToFileURL(resolve(folder, 'frame.html')).href)
  for (let i = 0; i < length * fps; i++) {
    const data = await page.evaluate((t) => window.frame(t, 1, 6), i / fps)
    await writeFile(folder + '/' + String(i).padStart(3, '0') + '.jpg', Buffer.from(data, 'base64'))
    if (i % 24 === 0) console.log('Frame', i)
  }
} finally {
  await b.close()
}
execFileSync('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-framerate',
  '24',
  '-i',
  folder + '/%03d.jpg',
  '-i',
  'last-orbit/Awakened.mp3',
  '-i',
  'last-orbit/Eclipse.mp3',
  '-i',
  'last-orbit/Supernova.mp3',
  '-i',
  'last-orbit/Lightning.mp3',
  '-filter_complex',
  '[1:a]volume=0.43,afade=in:d=0.24,afade=out:st=5:d=1[a];[2:a]volume=0.17,afade=in:d=0.24,adelay=1000:all=1,afade=out:st=5:d=1[e];[3:a]volume=0.56,adelay=1000:all=1[s];[4:a]volume=0.76,adelay=1000:all=1,afade=out:st=5.7:d=0.3[l];[a][e][s][l]amix=inputs=4:normalize=0,alimiter=limit=0.91:level=0:latency=1[m]',
  '-map',
  '0:v',
  '-map',
  '[m]',
  '-vf',
  'scale=1280:720:flags=lanczos',
  '-c:v',
  'libx264',
  '-crf',
  '15',
  '-preset',
  'fast',
  '-pix_fmt',
  'yuv420p',
  '-t',
  '6',
  '-c:a',
  'aac',
  '-b:a',
  '192k',
  '-movflags',
  '+faststart',
  '../Supernova.mp4',
])
