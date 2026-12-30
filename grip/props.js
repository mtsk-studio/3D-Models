import * as T from 'three'
import { pitch, keyId, playingKeys, capY } from './interaction.js'
import {
  node,
  surface,
  mesh,
  bevel,
  disk,
  ell,
  lathe,
  rim,
  line,
  face,
  texture,
  txt,
  batch,
} from './atelier.js'
const P = Math.PI,
  H = P / 2,
  A = P * 2
export function makeProp(type, side = 1) {
  if (!type) return null
  const g = node(null, 'Demo_' + type),
    metal = surface('Brushed nickel', 0xc1c3c1, 0.25, 0.8),
    black = surface('Grip', 0x202629, 0.59),
    graphite = surface('Anodised alloy', 0x40484b, 0.36, 0.71),
    pad = surface('Elastomer', 0x11191c, 0.47),
    orange = surface('Vermilion', 0xff5226),
    ivory = surface('Porcelain', 0xf3f1e7),
    brass = surface('Solid brass', 0xd7a24f, 0.28, 0.69)
  const disc = (m, x, y, z, r, d = 2) => disk(g, m, x, y, z, r, d, H),
    ring = (m, x, y, z, r, w) => rim(g, m, x, y, z, r, w, 0)
  function sign(x, y, z, rx = 0, scale = 1) {
    for (let i = -1; i <= 1; i++)
      bevel(
        g,
        i === 0 ? orange : ivory,
        x + 5 * i * scale,
        y,
        z,
        2.8 * scale,
        10 * scale,
        0.7 * scale,
        0.2 * scale,
        rx,
        0,
        -0.32,
      )
  }
  function screw(x, y, z, r = 2) {
    disc(metal, x, y, z, r, 1.3)
    bevel(g, graphite, x, y, z + 0.68, r * 1.22, r * 0.28, 0.2, 0, 0, 0, x * 0.12)
  }
  if (type === 'Can') {
    const body = texture('SHIFT • citrus', 1024, 512, (b, w, h) => {
      b.fillStyle = '#f05522'
      b.fillRect(0, 0, w, h)
      for (let u of [256, 768]) {
        b.save()
        b.translate(u, 0)
        b.fillStyle = '#ffd044'
        b.beginPath()
        b.arc(0, 292, 156, 0, A)
        b.fill()
        for (let j = 0; j < 12; j++) {
          b.fillStyle = '#f05522'
          b.fillRect(-192, 232 + j * 17, 384, j + 1)
        }
        txt(b, 'S  P  A  R  K  L  I  N  G', 0, 68, 20, '#382119')
        b.transform(1, 0, -0.14, 1, 33, 0)
        txt(b, 'SHIFT', 0, 207, 126, '#fffbeb', '900')
        txt(b, 'C I T R U S', 0, 369, 31, '#411b11', 'bold')
        txt(b, '330 ml    •    11.2 FL OZ', 0, 459, 17, '#fffae9')
        b.restore()
      }
    })
    body.metalness = 0.23
    mesh(g, body, new T.CylinderGeometry(31, 31, 103, 72, 1, true))
    for (let i of [-1, 1]) {
      let cap = lathe(
        g,
        metal,
        0,
        0,
        0,
        [
          [31, 51.5],
          [30.8, 53],
          [29.5, 55.5],
          [26.7, 60],
          [26.8, 62],
          [25.4, 63],
          [24, 62],
          [23, 60],
          [0, 60],
        ],
        72,
      )
      if (i === -1) cap.rotation.x = P
      rim(g, metal, 0, 62 * i, 0, 26, 1.1)
    }
    rim(g, graphite, 0, 60.1, 0, 22.8, 0.52)
    ell(g, pad, 0, 60.3, -11, 9, 0.3, 6)
    let tab = rim(g, metal, 0, 61.1, 5, 6, 1.2)
    tab.scale.y = 1.46
    bevel(g, metal, 0, 61, -1.5, 12, 1.55, 9, 0.72)
    disk(g, graphite, 0, 61.9, 0, 2, 0.6)
  }
  if (type === 'Hammer' || type === 'Torch') {
    let shaft = node(g, 'Handle')
    shaft.rotation.z = H
    lathe(shaft, black, 0, 0, 0, [
      [0, -79],
      [14, -79],
      [18, -76],
      [18, -72],
      [15.8, -58],
      [16, 51],
      [17, 57],
      [15, 63],
      [0, 63],
    ])
    for (let j = -12; j <= 11; j++) rim(shaft, pad, 0, 5 * j, 0, 15.96, 0.77)
    for (let j of [-72, 55]) rim(shaft, orange, 0, j, 0, 17, 1.39)
    if (type === 'Torch') {
      lathe(shaft, graphite, 0, 0, 0, [
        [0, 55],
        [16.6, 55],
        [17, 68],
        [25, 84],
        [25, 117],
        [23, 119],
        [22, 117],
        [22, 103],
        [0, 103],
      ])
      for (let i = 0; i < 5; i++) rim(shaft, pad, 0, 81 + 5 * i, 0, 25, 1.8)
      lathe(shaft, metal, 0, 0, 0, [
        [22, 116],
        [17, 111],
        [8, 108],
        [0, 108],
      ])
      disk(shaft, ivory, 0, 109, 0, 10, 3)
      disk(
        shaft,
        surface('LED', 0xfff8c2, 0.25, 0, { emissive: 0xffe8bb, emissiveIntensity: 1.5 }),
        0,
        111,
        0,
        6,
        2,
      )
      disk(shaft, graphite, 0, -78, 0, 16, 7)
      disk(shaft, orange, 0, -82, 0, 11, 2)
    } else {
      disk(shaft, orange, 0, 103, 0, 13, 92, 0, 0, 10)
      for (let i of [63, 70, 77, 132]) rim(shaft, black, 0, i, 0, 13.2, 1.6)
      bevel(g, graphite, -157, 0, -1, 36, 26, 56, 7)
      disc(graphite, -158, 0, -34, 11, 22)
      disc(metal, -158, 0, -49, 16, 13)
      ring(metal, -158, 0, -54, 15.1, 1.18)
      for (let i of [-1, 1]) {
        let path = new T.Shape()
        path.moveTo(-173, 15)
        path.bezierCurveTo(-173, 46, -162, 60, -136, 77)
        path.lineTo(-133, 74)
        path.bezierCurveTo(-152, 49, -152, 36, -143, 16)
        path.closePath()
        mesh(
          g,
          graphite,
          new T.ExtrudeGeometry(path, {
            depth: 8,
            bevelThickness: 1.2,
            bevelSize: 1.2,
            bevelSegments: 3,
          }),
          0,
          6.3 * i + 4,
          0,
          H,
        )
      }
    }
    batch(shaft)
  }
  if (type === 'Lever') {
    const esc = node(g, 'Escutcheon')
    disk(esc, graphite, 0, 0, -62, 37, 7, H)
    disk(esc, metal, 0, 0, -57, 34, 5, H)
    disc(graphite, 0, 0, -51, 17, 8)
    for (let j of [-1, 1]) disk(esc, graphite, 0, j * 26, -54, 2, 1.6, H)
    batch(esc)
    disc(metal, 0, 0, -29, 13, 46)

    line(
      g,
      metal,
      [
        [0, 0, -21],
        [0, 0, -8],
        [3, 0, -3],
        [11, 0, 0],
        [23, 0, 0],
      ],
      13,
    )
    disk(g, black, 77, 0, 0, 15, 112, 0, H)
    for (let x of [20, 130]) disk(g, metal, x, 0, 0, 15.6, 5, 0, H)
    for (let x of [26, 122]) disk(g, graphite, x, 0, 0, 15.5, 3, 0, H)
  }
  if (type === 'Button') {
    let plate = node(g, 'Plate')
    bevel(plate, graphite, 0, 0, -23, 86, 86, 23, 6)
    bevel(plate, metal, 0, 0, -13, 82, 82, 4, 2)
    for (let i of [-1, 1]) for (let j of [-1, 1]) disk(plate, graphite, i * 32, j * 32, -10, 2, 3, H)
    rim(plate, black, 0, 0, -10, 25, 2.1, 0)
    rim(plate, orange, 0, 0, -9, 22, 1.11, 0)
    disc(orange, 0, 0, -6, 19.6, 12)
    ring(orange, 0, 0, -0.4, 18, 0.84)
    sign(0, 0, 0.1)
    batch(plate)
  }
  if (type === 'Key') {
    const body = node(g, 'Bow')
    body.rotation.z = H
    disk(body, brass, 0, 0, 0, 13.5, 5.3)
    rim(body, brass, 0, 0, 0, 12.7, 1.67)
    for (let i of [-1, 1]) {
      disk(body, graphite, 0, 2.65 * i, 0, 7, 0.26)
      disk(body, brass, 0, 2.81 * i, 0, 5.9, 0.16)
    }
    bevel(body, brass, 0, 0, -31, 8, 3.4, 38, 1)
    bevel(body, brass, 0, 0, -14, 14, 4, 4, 1)
    for (let i = 0; i < 6; i++)
      bevel(body, brass, 3, 0, -23 - i * 4.2, 4 + (i % 3), 3.3, 4.1, 0.6, 0, 0.72)
    batch(body)
    let lock = node(g, 'Lock')
    disk(lock, graphite, 0, 0, -22, 34, 23, H)
    disk(lock, metal, 0, 0, -9, 32, 5, H)
    rim(lock, metal, 0, 0, -5, 27, 2, 0)
    disk(lock, brass, 0, 0, -4, 16, 4, H)
    for (let j of [-1, 1]) disk(lock, graphite, j * 23, 0, -6, 2.2, 1.5, H)
    batch(lock)
    let slot = node(lock, 'Slot')
    bevel(slot, graphite, 0, 0, -1.8, 5, 15, 0.85, 0.36)
  }
  if (type === 'Ladder') {
    for (let i of [-1, 1]) {
      bevel(g, orange, i * 193, 0, 0, 29, 1528, 49, 5)
      bevel(g, graphite, i * 193, 0, 23, 15, 1501, 5, 2)
      for (let j of [-1, 1]) bevel(g, pad, i * 193, j * 759, 0, 32, 22, 52, 4)
      for (let j = -6; j <= 6; j++) screw(i * 193, j * 108, 26.1, 3)
    }
    for (let q = 0; q < 10; q++) {
      let b = node(g, 'Rung_' + q)
      disk(b, metal, 0, 0, 0, 16, 359, 0, H)
      for (let j of [-1, 1]) {
        disk(b, graphite, j * 171, 0, 0, 21, 16, 0, H)
        disk(b, orange, j * 161, 0, 0, 17, 5, 0, H)
      }
      for (let j of [-1, 1]) mesh(b, graphite, new T.TorusGeometry(16, 0.6, 6, 28), j * 152, 0, 0, 0, H)
      batch(b)
    }
  }
  if (type === 'Phone') {
    bevel(g, graphite, 0, 0, 0, 73, 149, 12, 5.95)
    bevel(g, pad, 0, 0, 5.1, 71.4, 146, 3.2, 1.59)
    const screen = (name, w, h, draw) => {
      const m = texture(
        name,
        w,
        h,
        (b, x, y) => {
          b.fillStyle = '#10222a'
          b.fillRect(0, 0, x, y)
          draw(b, x, y)
        },
        0.68,
      )
      m.roughness = 0.64
      m.metalness = 0
      m.color.setScalar(0.29)
      return m
    }
    const bezel = screen('OLED black', 16, 16, () => {})
    face(g, bezel, 0, 0, 6.76, 67, 141)
    const feed = node(g, 'Feed')
    const rows = screen('Trail collection', 536, 880, (b, w, h) => {
      const titles = ['Pine valley', 'Blue hour', 'Northern route', 'Still water', 'Ridge walk'],
        tags = ['11 photos', '8 photos', '24 photos', '16 photos', '5 photos']
      for (let i = 0; i < 5; i++) {
        b.save()
        b.translate(0, i * 176)
        b.fillStyle = '#20353e'
        b.beginPath()
        b.roundRect(11, 7, 514, 162, 22)
        b.fill()
        b.save()
        b.beginPath()
        b.roundRect(25, 21, 145, 134, 15)
        b.clip()
        let bg = b.createLinearGradient(0, 0, 0, 154)
        bg.addColorStop(0, ['#17788b', '#145a89', '#e77a57', '#385886', '#a8a7ce'][i])
        bg.addColorStop(1, '#fff0bd')
        b.fillStyle = bg
        b.fillRect(18, 0, 160, 164)
        b.fillStyle = '#ffe7ac'
        b.beginPath()
        b.arc(52 + 20 * i, 64, 15, 0, A)
        b.fill()
        for (let layer = 0; layer < 3; layer++) {
          b.fillStyle = ['#465a6a', '#265361', '#143641'][layer]
          b.beginPath()
          b.moveTo(12, 180)
          for (let x = 15; x < 182; x += 4)
            b.lineTo(
              x,
              95 +
                layer * 24 +
                19 * Math.sin(x * 0.033 + i + layer * 3) +
                10 * Math.sin(x * 0.076 + i * 7 + layer * 2),
            )
          b.lineTo(182, 180)
          b.fill()
        }
        b.restore()
        txt(b, titles[i], 192, 65, 34, '#f6f6ed', 'bold', 'left')
        txt(b, tags[i], 193, 112, 25, '#9db6be', 'normal', 'left')
        txt(b, '›', 490, 83, 44, '#b3c6c9')
        b.restore()
      }
    })
    face(feed, rows, 0, -11, 6.84, 67, 110)
    const header = screen('Gallery header', 536, 320, (b, w, h) => {
      txt(b, '10:08', 26, 36, 27, '#fbfbff', 'bold', 'left')
      b.fillStyle = '#02080c'
      b.beginPath()
      b.roundRect(199, 14, 138, 35, 19)
      b.fill()
      b.fillStyle = '#ecf6f2'
      b.fillRect(461, 25, 42, 17)
      b.fillRect(504, 29, 4, 9)
      for (let i = 0; i < 4; i++) b.fillRect(412 + 9 * i, 40 - 5 * i, 5, 5 + i * 5)
      txt(b, 'Library', 24, 155, 63, 'white', 'bold', 'left')
      txt(b, 'All albums', 26, 258, 29, '#b6e788', 'bold', 'left')
      txt(b, 'Shared', 227, 258, 29, '#a5bcc1', 'normal', 'left')
      b.fillStyle = '#b6e788'
      b.fillRect(26, 304, 148, 5)
    })
    face(g, header, 0, 50.85, 6.96, 67, 39.4)
    const nav = screen('Bottom bar', 536, 239, (b, w, h) => {
      b.fillStyle = '#2b454d'
      b.fillRect(0, 1, 536, 3)
      for (let i = 0; i < 3; i++) {
        const x = 92 + i * 176,
          col = i === 1 ? '#c9f99d' : '#a2bcc1'
        b.strokeStyle = col
        b.lineWidth = 5
        b.beginPath()
        if (i === 0) b.arc(x, 78, 19, 0, A)
        else if (i === 1) {
          for (let j = 0; j < 4; j++) b.roundRect(x - 19 + 23 * (j % 2), 60 + 23 * (j >> 1), 14, 14, 3)
        } else {
          b.arc(x, 77, 15, 0, A)
          b.moveTo(x + 11, 88)
          b.lineTo(x + 23, 100)
        }
        b.stroke()
        txt(b, ['Today', 'Library', 'Search'][i], x, 142, 24, col, 'bold')
      }
      b.fillStyle = '#ddd'
      b.beginPath()
      b.roundRect(168, 219, 200, 7, 5)
      b.fill()
    })
    face(g, nav, 0, -55.6, 6.96, 67, 29.85)
    for (let y of [9, 32]) bevel(g, metal, -36.45, y, 0, 2, 17, 4, 0.8)
    bevel(g, black, -15, 52, -6, 34, 34, 5, 2.31)
    for (let [x, y] of [
      [-22, 59],
      [-8, 45],
      [-22, 45],
    ]) {
      disc(graphite, x, y, -9, 6, 3)
      disc(pad, x, y, -10.7, 4.7, 0.7)
      disc(metal, x - 1, y - 1, -11, 1, 0.27)
    }
  }

  if (type === 'Crate') {
    let kraft = surface('Kraft board', 0xb5824d, 0.89),
      tape = surface('Packing tape', 0xc79757, 0.32),
      print = texture('Dispatch', 512, 342, (b, w, h) => {
        b.fillStyle = '#f5efd9'
        b.fillRect(0, 0, w, h)
        b.fillStyle = '#1d2527'
        b.fillRect(20, 19, 471, 74)
        txt(b, 'MTSK   /   GROUND', 256, 57, 41, '#fdfaee', '900')
        txt(b, 'R-27   •   A04     ↑↑', 255, 149, 49, '#202022')
        for (let i = 0; i < 89; i++) b.fillRect(34 + i * 5, 206, 1 + (i % 4), 85)
        txt(b, '0 4 3 8 9 2 1 6 6 7 0 1 5 9', 255, 313, 18, '#191a1a')
      })
    bevel(g, kraft, 0, 0, 0, 274, 180, 164, 2)
    for (let i of [-1, 1]) bevel(g, kraft, 0, 91, i * 41.2, 272, 2.4, 80.8, 0.84)
    bevel(g, tape, 0, 92.35, 0, 274, 0.57, 42, 0.24)
    for (let i of [-1, 1]) bevel(g, tape, i * 137.1, 64, 0, 0.55, 55, 42, 0.2)
    face(g, print, -32, 92.8, 34, 105, 70, -H)
    face(g, print, 44, 6, 82.3, 98, 65)
  }
  if (type === 'Wheel') {
    mesh(g, black, new T.TorusGeometry(148, 16, 24, 96))
    for (let i of [-1, 1]) ring(pad, 0, 0, i * 11, 138, 1.2)
    mesh(g, orange, new T.TorusGeometry(148, 16.45, 24, 10, 0.123), 0, 0, 0, 0, 0, H - 0.0615)
    for (let i of [-1, 1]) {
      const tilt = -i * 0.48,
        cs = Math.cos(tilt),
        sn = Math.sin(tilt)
      bevel(g, graphite, i * 95 * cs, i * 95 * sn, -6, 103, 33, 13, 5, 0, 0, tilt)
      bevel(g, metal, i * 95 * cs, i * 95 * sn - 13, 0, 77, 3, 3, 1.35, 0, 0, tilt)
      bevel(g, black, i * 80 * cs, i * 80 * sn + 3, 1, 55, 28, 7, 3.4, 0, 0, tilt)
      for (let j of [-1, 0, 1])
        bevel(g, pad, (i * 80 + 15 * j) * cs, (i * 80 + 15 * j) * sn + 3, 5, 13, 18, 3, 1.38, 0, 0, tilt)
      screw(i * 80 * cs, i * 80 * sn + 3, 6.4, 2)
    }
    bevel(g, graphite, 0, -93, -6, 42, 104, 14, 6)
    bevel(g, metal, 0, -98, 1, 21, 81, 5, 2)
    disc(graphite, 0, 0, -15, 55, 30)
    disc(black, 0, 0, 3, 59, 20)
    ring(black, 0, 0, 12, 55, 4)
    ring(metal, 0, 0, 14, 30, 1)
    disc(pad, 0, 0, 14, 29, 2)
    sign(0, 0, 15, 0, 2.3)
  }
  if (type === 'Keys') {
    bevel(g, graphite, 0, -6, 0, 331, 13, 116, 5)
    bevel(g, pad, 0, -0.42, 0, 323, 3, 108, 1.4)
    let rows = [
      'ESC 1 2 3 4 5 6 7 8 9 0 − + DEL',
      'TAB Q W E R T Y U I O P [ ]',
      'CAP A S D F G H J K L ; ENTER',
      'SHIFT Z X C V B N M , . / ↑',
      'CTRL ALT SPACE ALT ← ↓ →',
    ]
    const atlas = texture('Double shot legends', 1024, 512, (b, w, h) => {
      b.fillStyle = '#282e32'
      b.fillRect(0, 0, w, h)
      rows.forEach((row, j) =>
        row.split(' ').forEach((k, i) => {
          b.fillStyle =
            k === 'ESC' || k === 'ENTER'
              ? '#de572a'
              : k.length > 1 && k !== 'SPACE'
                ? '#545f62'
                : '#363d42'
          b.fillRect(i * 73, j * 102, 73, 102)
          txt(b, k, i * 73 + 36, j * 102 + 51, k.length === 1 ? 42 : 20, '#fffdf2')
        }),
      )
    })
    const rowsWidth = [
      [1.3, ...Array(12).fill(1), 1.7],
      [1.55, ...Array(11).fill(1), 2.45],
      [2.5, ...Array(10).fill(1), 2.5],
      [2.45, ...Array(10).fill(1), 2.55],
      [1.5, 1.5, 7, 2, 1, 1, 1],
    ]
    for (let [j, row] of rows.entries()) {
      let x = -7.5 * pitch,
        z = (j - 2) * pitch
      row.split(' ').forEach((k, i) => {
        const width = rowsWidth[j][i] * pitch,
          X = x + width * 0.5
        const moving = playingKeys.has(k),
          target = moving ? node(g, keyId(k)) : g
        let shell = k === 'ENTER' || k === 'ESC' ? orange : black
        bevel(target, shell, X, 5.7, z, width - 1.75, 8.4, 19, 1.58)
        let key = face(target, atlas, X, capY, z, width - 4.9, 15.9, -H),
          uv = key.geometry.attributes.uv
        for (let q = 0; q < uv.count; q++)
          uv.setXY(
            q,
            (73 * i + 1 + 71 * uv.getX(q)) / 1024,
            1 - (102 * j + 1 + 100 * (1 - uv.getY(q))) / 512,
          )
        if (k === 'F' || k === 'J') bevel(target, ivory, X, 10.06, z + 6.4, 5, 0.36, 0.74, 0.16)
        if (moving) batch(target)
        x += width
      })
    }
  }
  batch(g)
  if (side < 0)
    g.traverse((o) => {
      if (o.material?.map) {
        let uv = o.geometry.attributes.uv
        for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
      }
    })
  return g
}
export function dropProp(g) {
  if (g) {
    g.traverse((o) => {
      if (o.isMesh) {
        o.geometry.dispose()
        o.material.map?.dispose()
        o.material.dispose()
      }
    })
    g.removeFromParent()
  }
}
