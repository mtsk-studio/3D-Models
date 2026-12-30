import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { build } from './model.js'
import { elevator } from './controller.mjs'
import { bind } from './rig.mjs'
import { screens } from './display.js'
function motion(model, carOnly) {
  const { n, ground } = model,
    stop = ground < n - 1 ? Math.min(n - 1, ground + 2) : ground - 1,
    sim = elevator(n, undefined, ground),
    s = sim.s,
    sync = bind(model.root, n)
  const names = [
    'Car',
    'Counterweight',
    'TractionSheave',
    'GovernorDrive',
    'Tensioner',
    'CarRopes',
    'WeightRopes',
    'FlexLoop',
    'FlexFixed',
    'FlexCar',
    'DoorPulley_L',
    'DoorPulley_R',
    'Brake_L',
    'Brake_R',
    'CarDoor_Latch',
    'CarDoor_Left',
    'CarDoor_Right',
  ]
  for (let i of [ground, stop])
    for (let k of ['_Left', '_Right', '_Latch']) names.push('HallDoor_' + i + k)
  const entries = names
    .filter((k) => !carOnly || k.startsWith('DoorPulley') || k.startsWith('CarDoor'))
    .map((k) => ({ q: model.root.getObjectByName(k), v: { position: [], quaternion: [], scale: [] } }))
  const times = []
  sim.call(stop)
  sim.press('close')
  let returned = false
  for (let j = 0; j < 1500; j++) {
    let t = j / 30
    sync(s)
    times.push(t)
    for (let { q, v } of entries) {
      for (let prop in v) v[prop].push(...q[prop].toArray())
    }
    if (carOnly && s.phase === 'Closed') break
    if (s.phase === 'Open' && s.floor === stop && !returned) {
      sim.call(ground)
      returned = true
    }
    if (s.phase === 'Open' && s.floor === ground && returned) break
    sim.tick(1 / 30)
  }
  let tracks = []
  for (let { q, v } of entries) {
    for (let prop in v) {
      const data = v[prop],
        rot = prop === 'quaternion',
        stride = rot ? 4 : 3
      if (!data.some((x, i) => x !== data[i % stride])) continue
      const kind = rot ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack
      const tr = new kind(q.name + '.' + prop, times, data)
      tr.optimize()
      tracks.push(tr)
    }
  }
  const name = carOnly ? 'Close_doors' : 'G_to_' + s.levels[stop] + '_and_return'
  let out = [new T.AnimationClip(name, -1, tracks)]
  if (carOnly) {
    out.push(
      new T.AnimationClip(
        'Open_doors',
        -1,
        tracks.map((t) => {
          const stride = t.getValueSize(),
            tt = Array.from(t.times)
              .reverse()
              .map((x) => Math.max(0, t.times[t.times.length - 1] - x))
          const values = tt.flatMap((_, j) =>
            Array.from(t.values.slice((tt.length - 1 - j) * stride, (tt.length - j) * stride)),
          )
          return new t.constructor(t.name, tt, values)
        }),
      ),
    )
  }
  sync(elevator(n, undefined, ground).s)
  return out
}
export async function download(n, style, part, dispose, ground = 1) {
  const model = build(n, style, ground, part)
  try {
    const car = part === 'cab',
      root = car ? model.cab : model.root
    screens(model, elevator(n, undefined, ground).s, true)
    const animations = motion(model, car)
    if (car) {
      root.position.y = 0
      root.userData = { ...model.root.userData, component: 'Cabin' }
    }
    if (part === 'shaft') model.lobbies.forEach((q) => (q.visible = false))
    let exporter = new GLTFExporter()
    const bin = await exporter.parseAsync(root, {
      binary: true,
      animations,
      onlyVisible: true,
      trs: true,
    })
    const url = URL.createObjectURL(new Blob([bin], { type: 'model/gltf-binary' })),
      a = document.createElement('a')
    a.href = url
    const variant =
      style === 0 && ground === 1 && n === 6
        ? ''
        : '-' +
          (n - ground - 1) +
          'F-' +
          ground +
          'B-' +
          ['Meridian', 'Industrial', 'Clinical', 'Weathered'][style]
    a.download = 'Ascend' + variant + (part === 'full' ? '' : car ? '-Cabin' : '-Shaft') + '.glb'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 20000)
  } finally {
    dispose(model)
  }
}
