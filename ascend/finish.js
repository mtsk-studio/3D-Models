import * as T from 'three'
export function seed(k = 17) {
  return () => (k = (Math.imul(k, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function canvas(w, h) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const t = new T.CanvasTexture(c)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return { g, t, c }
}
export const styles = ['Meridian', 'Industrial', 'Clinical', 'Weathered']
export function surface(style) {
  let rnd = seed()
  function paint(kind) {
    let { g, t } = canvas(512, 1024)
    const grad = (x, y, ...cols) => {
      let l = g.createLinearGradient(0, 0, x, y)
      cols.forEach((c, i) => l.addColorStop(i / (cols.length - 1), c))
      return l
    }
    const fill = (c) => {
      g.fillStyle = c
      g.fillRect(0, 0, 512, 1024)
    }
    const shade = (x, y, list) => {
      let l = g.createLinearGradient(0, 0, x, y)
      for (let [p, c] of list) l.addColorStop(p, c)
      fill(l)
    }
    if (kind === 'metal' || kind === 'brass') {
      fill(
        grad(
          512,
          0,
          '#969799',
          '#dedcd6',
          '#f5f4f0',
          '#bfc2c3',
          '#959795',
          '#e1e0db',
          '#f8f6ef',
          '#c7c6c3',
          '#9f9f9b',
        ),
      )
      for (let i = 0; i < 18000; i++) {
        g.fillStyle = rnd() > 0.5 ? 'rgba(250,250,250,.075)' : 'rgba(20,20,20,.055)'
        g.fillRect(rnd() * 780 - 200, rnd() * 1024, rnd() * 240, 0.2 + rnd() * 0.65)
      }
      shade(0, 1024, [
        [0, '#1915128c'],
        [0.04, '#ffffff40'],
        [0.37, '#53493708'],
        [0.6, '#22222852'],
        [0.72, '#fff5dc40'],
        [0.96, '#41342542'],
        [1, '#080809a0'],
      ])
    } else if (kind === 'wood') {
      fill(grad(512, 0, '#85563a', '#b3794e', '#956043', '#b17a50', '#976241', '#744328'))
      for (let i = 0; i < 4200; i++) {
        let x = rnd() * 560 - 24,
          a = 1 + rnd() * 12,
          k = rnd() * 9
        g.strokeStyle = rnd() > 0.42 ? '#260e071f' : '#ffcb8e1c'
        g.lineWidth = 0.5 + rnd() ** 4 * 5
        g.beginPath()
        for (let y = 0; y <= 1024; y += 16)
          g.lineTo(x + a * Math.sin(y * 0.006 + x * 0.008) + Math.sin(y * 0.014 + k) * 3, y)
        g.stroke()
      }
      for (let x = 0; x < 512; x += 128) {
        g.fillStyle = '#30190e3f'
        g.fillRect(x, 0, 2, 1024)
      }
    } else if (kind === 'stone' || kind === 'wall') {
      fill(kind === 'wall' ? '#ddceba' : '#aaa69f')
      for (let i = 0; i < 22000; i++) {
        let x = rnd() * 512,
          y = rnd() * 1024,
          w = kind === 'wall' ? rnd() * 55 : rnd() ** 5 * 5
        g.fillStyle = rnd() > 0.5 ? '#fff8e528' : '#3027251a'
        g.fillRect(x, y, w, 0.3 + rnd() * (kind === 'wall' ? 1 : 4))
      }
      for (let i = 0; i < 140; i++) {
        g.strokeStyle = '#43302209'
        g.lineWidth = rnd() * 2
        g.beginPath()
        let x = rnd() * 512
        for (let y = 0; y <= 1024; y += 7) g.lineTo((x += rnd() * 11 - 5), y)
        g.stroke()
      }
    } else {
      fill('#a1a6a6')
      for (let i = 0; i < 45000; i++) {
        g.fillStyle = rnd() < 0.5 ? '#ffffff18' : '#33272222'
        g.fillRect(rnd() * 512, rnd() * 1024, rnd() * 3, rnd() * 3)
      }
    }
    if (style === 3 && !['stone', 'wall'].includes(kind)) {
      for (let i = 0; i < 180; i++) {
        let k = rnd(),
          x = k < 0.25 ? rnd() * 512 : k < 0.6 ? rnd() * 42 : 512 - rnd() * 35,
          y = k < 0.25 ? 1024 - rnd() * 160 : rnd() * 1024
        let r = rnd() * 55
        let d = g.createRadialGradient(x, y, 0, x, y, r)
        d.addColorStop(0, '#5a270c83')
        d.addColorStop(1, '#5c290600')
        g.fillStyle = d
        g.fillRect(x - r, y - r, r * 2, r * 2)
        for (let j = 0; j < 48; j++) {
          g.fillStyle = ['#38180952', '#6b291364', '#aa5c2c33', '#24170d35'][j % 4]
          g.fillRect(x + rnd() * r - r / 2, y + rnd() * r - r / 2, 1 + rnd() * 4, rnd() ** 5 * 100 + 2)
        }
      }
    }
    for (let xy of [
      [512, 0],
      [0, 1024],
    ])
      shade(...xy, [
        [0, '#06040169'],
        [0.017, '#08040119'],
        [0.1, '#07040000'],
        [0.91, '#08060500'],
        [0.984, '#09060419'],
        [1, '#04040165'],
      ])
    t.name = kind
    return t
  }
  let mats = {}
  function mat(name, col, m = 0, r = 0.55, map = null, em = null, pow = 1) {
    const a = new T.MeshStandardMaterial({ color: col, metalness: m, roughness: r, map })
    a.name = name
    if (em) {
      a.emissive.set(em)
      a.emissiveIntensity = pow
    }
    return (mats[name] = a)
  }
  const steel = paint('metal'),
    brass = paint('brass'),
    wood = paint('wood'),
    wall = paint('wall'),
    stone = paint('stone'),
    iron = paint('iron')
  mat('Steel', 0xd2d7db, 0.72, 0.34, steel)
  mat('Trim', [0xffcb87, 0xbfc8cd, 0xf4f9ff, 0xc39050][style], 0.86, 0.23)
  mat('Bright', 0xe9e7df, 0.94, 0.18)
  mat('Bronze', [0xffd399, 0xc0d2dc, 0xdfebef, 0xc79962][style], 0.63, 0.33, brass)
  mat('Door', [0xf3e3cc, 0xd0d6df, 0xfafdfb, 0xcebea2][style], 0.6, 0.33, steel)
  mat(
    'Panels',
    [0xad886b, 0x6e8995, 0xf7fffc, 0x886645][style],
    style ? 0.32 : 0.04,
    style ? 0.48 : 0.39,
    style === 1 ? steel : style === 2 ? null : wood,
  )
  mat('Inlay', [0x332722, 0x333c45, 0x2d7c87, 0x492e1e][style], 0.48, 0.32)
  mat('Coal', 0x161d25, 0.42, 0.43)
  mat('Rubber', 0x14181c, 0.09, 0.75)
  mat('Black', 0x070c12, 0.15, 0.34)
  mat('Face', 0x282b2d, 0.5, 0.34)
  mat('Frame', 0x45515c, 0.54, 0.49)
  mat('Zinc', 0xabb7c4, 0.57, 0.34)
  mat('Cast', 0x8294a0, 0.42, 0.57, iron)
  mat('Blue', 0x285765, 0.43, 0.39)
  mat('Yellow', 0xffab16, 0.32, 0.32)
  mat('Red', 0xd53820, 0.18, 0.36)
  mat('Wire', 0x8b929d, 0.7, 0.39)
  mat('Floor', style === 2 ? 0xf9ffff : 0xd6cfc3, 0.21, 0.37, stone)
  mat('Tile', 0xf5f2eb, 0.08, 0.47, wall)
  mat('Cream', 0xe1dfd7, 0.2, 0.38)
  mat('White', 0xffffff, 0.1, 0.33)
  mat('Plant', 0x27573a, 0.03, 0.56)
  mat('Leaf', 0x629053, 0.1, 0.42)
  mat('Lamp', 0xfffaf1, 0.05, 0.42, null, style === 2 ? 0xc9eeff : 0xffdeb0, 3.1)
  mat('Amber', 0xffa62d, 0.26, 0.32, null, 0xff8e12, 1.9)
  mat('Green', 0x78ffba, 0.23, 0.3, null, 0x23ff9c, 1.2)
  mat('RedLED', 0xff4022, 0.2, 0.36, null, 0xf3240c, 1.8)
  let glass = mat('Glass', 0x90bccc, 0.25, 0.2)
  glass.transparent = true
  glass.opacity = 0.13
  glass.depthWrite = false
  glass.side = T.DoubleSide
  const atlas = canvas(2048, 2048),
    cache = new Map()
  const ink = new T.MeshStandardMaterial({
    map: atlas.t,
    transparent: false,
    alphaTest: 0.32,
    roughness: 0.61,
    emissiveMap: atlas.t,
    emissive: 0x646464,
    side: T.DoubleSide,
  })
  ink.name = 'Screen_print'
  let nextY = 4
  const rows = []
  function type(text, color = '#fff6e5', font = 58, family = 'Arial', weight = 600) {
    let k = [text, color, font, family, weight].join()
    if (cache.has(k)) return cache.get(k)
    let g = atlas.g
    g.font = weight + ' ' + font + 'px ' + family
    let w = Math.ceil(g.measureText(text).width + 6),
      h = Math.ceil(font * 1.26)
    let slot = rows.find((s) => s.h >= h && s.h < h + 26 && s.x + w <= 2044)
    if (!slot) {
      slot = { x: 4, y: nextY, h: h + 6 }
      rows.push(slot)
      nextY += slot.h + 6
    }
    const ax = slot.x,
      ay = slot.y
    if (ay + h >= 2048) throw Error('Label overflow ' + text)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = color
    g.fillText(text, ax + w / 2, ay + h * 0.53)
    let uv = [ax / 2048, 1 - (ay + h) / 2048, w / 2048, h / 2048, w / h]
    cache.set(k, uv)
    slot.x += w + 8
    return uv
  }
  return { m: mats, type, ink, mat }
}
export function env(renderer) {
  const { t, g } = canvas(1024, 512)
  let a = g.createLinearGradient(0, 0, 0, 512)
  ;['#8390a5', '#fcf9f0', '#b8ab97', '#8b8590', '#36383f', '#979597', '#575967'].forEach((c, i) =>
    a.addColorStop(i / 6, c),
  )
  g.fillStyle = a
  g.fillRect(0, 0, 1024, 512)
  for (let x = 0; x < 1024; x += 256) {
    for (let [j, w, c] of [
      [0, 56, '#31323a'],
      [50, 4, '#ccc6b3'],
      [56, 80, '#fefbf4'],
      [131, 17, '#595553'],
      [152, 5, 'white'],
      [180, 58, '#74767c'],
    ]) {
      g.fillStyle = c
      g.fillRect(x + j, 135, w, 210)
    }
  }
  t.mapping = T.EquirectangularReflectionMapping
  let p = new T.PMREMGenerator(renderer)
  const target = p.fromEquirectangular(t)
  t.dispose()
  p.dispose()
  return target
}
