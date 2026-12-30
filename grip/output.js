import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { makeArm, disposeArm } from './rig.js'
import { sample, actions, propPose } from './motions.js'
import { makeProp, dropProp } from './props.js'
export const sides = (cfg) => (cfg.side === 'both' ? [-1, 1] : cfg.side === 'left' ? [-1] : [1])
export const lead = (cfg) => (cfg.side === 'left' ? -1 : cfg.side === 'right' ? 1 : cfg.lead)
export const mirror = (action, cfg) => (action.group === 'Two hands' ? 1 : lead(cfg))
export const buildArms = (cfg) =>
  sides(cfg).map((s) =>
    makeArm({ ...cfg, accessory: cfg.side === 'both' && lead(cfg) === s ? 0 : cfg.accessory }, s),
  )
export function applyFrame(arms, prop, a, t, cfg, edit = null) {
  for (let arm of arms) {
    let { state } = sample(a, t, cfg, arm.side)
    if (edit) state = edit[arm.side]
    arm.pose(state)
  }
  if (prop) propPose(prop, a, sample(a, t, cfg, lead(cfg)).prop, mirror(a, cfg))
}
function bake(a, arms, prop, cfg) {
  const n = Math.round(a.seconds * 60),
    time = [],
    data = []
  function mark(b, p = 'quaternion') {
    data.push({ b, p, values: [] })
  }
  for (let arm of arms) {
    mark(arm.bones[0], 'position')
    for (let b of arm.bones.slice(0, 18)) mark(b)
  }
  if (prop) {
    mark(prop, 'position')
    mark(prop)
    for (let node of prop.children)
      if (node.isGroup) {
        if (
          node.name === 'Feed' ||
          node.name === 'Plate' ||
          node.name.startsWith('Key_') ||
          node.name.startsWith('Rung_')
        )
          mark(node, 'position')
        if (node.name.startsWith('Rung_')) mark(node, 'scale')
        if (node.name === 'Escutcheon' || node.name === 'Lock') mark(node)
        if (node.name === 'Lock') {
          mark(node, 'position')
          mark(node.getObjectByName('Slot'))
        }
      }
  }
  for (let i = 0; i <= n; i++) {
    time.push((i / n) * a.seconds)
    applyFrame(arms, prop, a, i / n, cfg)
    for (let { b, p, values } of data) {
      let v = b[p].toArray(),
        k = values.length
      if (k && p === 'quaternion' && v.reduce((sum, x, j) => sum + x * values[k - 4 + j], 0) < 0)
        v = v.map((x) => -x)
      values.push(...v)
    }
  }
  const tracks = data.map(({ b, p, values }) => {
    const C = p === 'quaternion' ? T.QuaternionKeyframeTrack : T.VectorKeyframeTrack
    const len = p === 'quaternion' ? 4 : 3,
      fixed = values.every((x, i) => Math.abs(x - values[i % len]) < 1e-7)
    return new C(
      b.name + '.' + p,
      fixed ? [0, a.seconds] : time,
      fixed ? [...values.slice(0, len), ...values.slice(0, len)] : values,
    )
  })
  return new T.AnimationClip('GRIP_' + a.key, a.seconds, tracks)
}
export async function exportModel({
  cfg,
  action = actions[0],
  include = false,
  mode = 'all',
  t = 0,
  edit = null,
} = {}) {
  const scene = new T.Scene(),
    arms = buildArms(cfg)
  scene.name = 'GRIP'
  scene.userData = {
    author: 'MTSK Studio',
    source: 'Adapted MakeHuman CC0 mesh and Aksel skin by mindfront',
    units: 'm',
    library: 'GRIP',
    ...cfg,
  }
  let prop =
    mode !== 'all' && mode !== 'bind' && include && !edit
      ? makeProp(action.prop, mirror(action, cfg))
      : null
  try {
    arms.forEach((arm) => {
      scene.add(arm.body)
      arm.body.userData = arm.actor.userData
    })
    if (prop) scene.add(prop)
    const clips = (mode === 'all' ? actions : mode === 'single' ? [action] : []).map((a) =>
      bake(a, arms, prop, cfg),
    )
    if (mode !== 'bind')
      applyFrame(
        arms,
        prop,
        mode === 'all' ? actions[0] : action,
        mode === 'pose' ? t : 0,
        cfg,
        mode === 'pose' ? edit : null,
      )
    else for (let arm of arms) arm.bones[0].position.x += (cfg.side === 'both' ? 0.109 : 0) * arm.side
    scene.updateMatrixWorld(true)
    return await new GLTFExporter().parseAsync(scene, {
      binary: true,
      trs: true,
      animations: clips,
      onlyVisible: true,
    })
  } finally {
    for (let arm of arms) {
      arm.actor.add(arm.body)
      disposeArm(arm)
    }
    dropProp(prop)
  }
}
export function download(buffer, name) {
  let a = document.createElement('a'),
    href = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }))
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
