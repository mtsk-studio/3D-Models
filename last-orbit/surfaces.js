import * as T from 'three'
// Tile widths in mm: 264 steel, 116 brass, 70 leather. The height gradients
// are evaluated across the wrap, so the highlights carry through a UV seam.
export function materialTile(kind) {
  const steel = kind === 'steel',
    leather = kind === 'leather'
  let seed = steel ? 7487 : leather ? 9121 : 32417
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const n = steel ? 1024 : 512,
    N = n * n
  function canvas() {
    const c = document.createElement('canvas')
    c.width = c.height = n
    return c
  }
  function field(w, h = w) {
    const a = document.createElement('canvas')
    a.width = w
    a.height = h
    const ctx = a.getContext('2d'),
      d = ctx.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      d.data[i * 4] = random() * 255
      d.data[4 * i + 3] = 255
    }
    ctx.putImageData(d, 0, 0)
    const c = canvas().getContext('2d')
    c.fillStyle = c.createPattern(a, 'repeat')
    c.scale(n / w, n / h)
    c.fillRect(0, 0, w, h)
    const pixels = c.getImageData(0, 0, n, n).data
    const out = new Float32Array(N)
    for (let i = 0; i < N; i++) out[i] = pixels[4 * i] / 128 - 1
    return out
  }
  const low = field(5, 6),
    mid = field(17, 22),
    high = field(75),
    grain = field(12, n),
    flow = field(7, 46)
  const scratch = canvas().getContext('2d')
  for (let i = 0; i < (steel ? 4200 : leather ? 180 : 1580); i++) {
    const x = n * random(),
      y = n * random(),
      l = 1 + random() ** 5 * (leather ? 31 : 91)
    const a = (random() - 0.5) * (random() < 0.72 ? 0.125 : 5),
      dx = l * Math.cos(a),
      dy = l * Math.sin(a)
    scratch.lineWidth = 0.25 + random() * 0.88
    scratch.strokeStyle = 'rgba(255,255,255,' + (0.13 + 0.64 * random()) + ')'
    for (const ox of [0, x < n / 2 ? n : -n])
      for (const oy of [0, y < n / 2 ? n : -n]) {
        scratch.beginPath()
        scratch.moveTo(x + ox, y + oy)
        scratch.lineTo(x + ox + dx, y + oy + dy)
        scratch.stroke()
      }
  }
  const sc = scratch.getImageData(0, 0, n, n).data
  const height = new Float32Array(N)
  const contexts = [0, 1, 2].map(() => canvas().getContext('2d'))
  const images = contexts.map((c) => c.createImageData(n, n)),
    [rgb, nrm, mr] = images.map((a) => a.data)
  // Irregular, stretched grain islands on the leather. Dye collects in the valleys.
  const cells = Float32Array.from({ length: 64 * 48 * 2 }, () => random() * 0.84 + 0.08)
  function pebble(x, y) {
    let a = 10,
      b = 10
    const k = Math.floor(y),
      j = Math.floor(x)
    for (let v = k - 1; v <= k + 1; v++)
      for (let u = j - 1; u <= j + 1; u++) {
        const idx = (((v + 48) % 48) * 64 + ((u + 64) % 64)) * 2
        const d = (x - u - cells[idx]) ** 2 + (y - v - cells[idx + 1]) ** 2
        if (d < a) {
          b = a
          a = d
        } else if (d < b) b = d
      }
    return Math.min(1, 3.25 * (Math.sqrt(b) - Math.sqrt(a)))
  }
  for (let i = 0; i < N; i++) {
    const x = i % n,
      y = (i / n) | 0,
      p = 4 * i
    const pit = random() < 0.018 ? random() : 0,
      fine = random() - 0.5,
      cut = sc[p + 3] / 255
    const stain = low[i] * 0.46 + mid[i] * 0.35 + high[i] * 0.19
    let v,
      r,
      m = 254,
      red = 1,
      green = 1,
      blue = 1
    if (leather) {
      const peb = pebble(
        x / 8 + 0.32 * high[i] + 0.6 * mid[i],
        (y * 48) / n + 0.2 * high[i] + 0.8 * low[i],
      )
      const wear = stain + flow[i] * 0.23 + high[i] * 0.18
      v = 158 + 58 * peb + 45 * wear + 23 * fine - 63 * pit + 39 * cut
      red = 1.035
      green = 0.965 + 0.05 * wear
      blue = 0.9 - 0.08 * wear
      height[i] = peb * 26 + wear * 17 + fine * 13 - pit * 32 - cut * 41
      r = 199 + 31 * (1 - peb) - 48 * wear + 17 * fine
    } else {
      // A long forge weld bends around slower waves, with shorter grinding marks across it.
      const wave =
        6.283185 * ((y / n) * 23 + low[i] * 1.84 + mid[i] * 0.52 + flow[i] * 0.19 + 0.047 * high[i])
      const fold = steel
        ? Math.sin(wave) + 0.46 * Math.sin(2 * wave + 0.5) + 0.32 * Math.sin(wave * 4)
        : 0
      const patina = Math.max(0, -stain - 0.15)
      const sweep = grain[i] + fine * 0.37
      v = (steel ? 201 : 224) + fold * 14 + stain * 24 + sweep * 14 + fine * 9 - 54 * pit + cut * 47
      red = 1 - patina * 0.32
      green = 1 - patina * 0.09
      blue = 1 + patina * 0.18
      height[i] = fold * 4.4 + high[i] * 3 + sweep * 6 + fine * 5 - pit * 28 - cut * 29
      r = 190 - fold * 14 - stain * 45 + sweep * 21 + fine * 19 + pit * 41 + cut * 59
      m = 253 - 55 * patina - pit * 16
    }
    rgb[p] = v * red
    rgb[p + 1] = v * green
    rgb[p + 2] = v * blue
    rgb[p + 3] = 255
    mr[p] = mr[p + 1] = r
    mr[p + 2] = m
    mr[p + 3] = 255
  }
  for (let i = 0; i < N; i++) {
    const x = i % n,
      j = i - x,
      p = i * 4
    const dx = (height[j + ((x + n - 1) % n)] - height[j + ((x + 1) % n)]) * 0.014
    const dy = (height[(i + n) % N] - height[(i + N - n) % N]) * 0.014
    const l = 127 / Math.sqrt(1 + dx * dx + dy * dy)
    nrm[p] = 128 + dx * l
    nrm[p + 1] = 128 + dy * l
    nrm[p + 2] = 128 + l
    nrm[p + 3] = 255
  }
  const [map, normalMap, roughnessMap] = contexts.map((ctx, k) => {
    ctx.putImageData(images[k], 0, 0)
    const tex = new T.CanvasTexture(ctx.canvas)
    tex.name = kind + ' ' + ['color', 'normal', 'finish'][k]
    tex.wrapS = tex.wrapT = T.RepeatWrapping
    tex.anisotropy = 8
    tex.colorSpace = k ? T.NoColorSpace : T.SRGBColorSpace
    if (k !== 1) tex.userData.mimeType = 'image/jpeg'
    return tex
  })
  return { map, normalMap, roughnessMap, metalnessMap: roughnessMap }
}
