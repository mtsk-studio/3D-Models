import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { AnimationMixer, Quaternion, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

test('GRIP exports smooth thumb loops and a lateral forearm wave', async (t) => {
  const entry = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((m) => m.id === 'grip')
  const bytes = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/grip.glb'),
  ).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== entry?.hash)
    return t.skip('The curated GRIP rig is absent from this library')
  const loader = new GLTFLoader()
  loader.register(() => ({ name: 'GeometryOnly', loadTexture: async () => null }))
  const { scene, animations } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  assert.equal(new Set(animations.map((a) => a.name)).size, 20)
  for (const clip of animations) {
    const thumbs = clip.tracks.filter((tr) => /^Thumb_0[123]_[LR]\.quaternion$/.test(tr.name))
    assert.equal(thumbs.length, 6, clip.name)
    for (const track of thumbs) {
      const start = new Quaternion().fromArray(track.values)
      const prev = start.clone(),
        next = new Quaternion()
      for (let i = 4; i < track.values.length; i += 4) {
        next.fromArray(track.values, i)
        assert(Math.abs(next.length() - 1) < 0.00001, track.name)
        // Guard against abrupt roll changes at the tip, including on ladder release.
        assert(prev.angleTo(next) < Math.PI / 16, clip.name + ' ' + track.name + ' frame ' + i / 4)
        prev.copy(next)
      }
      assert(start.angleTo(prev) < 0.002, clip.name + ' thumb loop seam')
    }
  }
  const mixer = new AnimationMixer(scene)
  const point = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3())
  function sample(name, times, fn) {
    mixer.stopAllAction()
    const clip = animations.find((a) => a.name === 'GRIP_' + name)
    mixer.clipAction(clip).play()
    return times.map((t) => {
      mixer.setTime(t * clip.duration)
      return fn()
    })
  }
  const [right, left, again] = sample('wave', [0.316, 0.469, 0.622], () => point('Hand_R').x)
  assert(right - left > 0.15 && again - left > 0.15, 'Raised hand should travel side to side')
  const box = sample('carry', [0.24, 0.46, 0.59, 0.75], () => {
    const r = point('Thumb_End_R'),
      l = point('Thumb_End_L')
    assert(Math.abs(r.x + l.x) < 0.001 && r.x > 0.055 && r.x < 0.11, 'Opposed thumb placement')
    return r
  })
  assert(box[1].y - box[0].y > 0.12 && box[2].y - box[3].y > 0.12, 'Lift and lower the crate')
  assert(
    Math.max(...box.map((p) => p.x)) - Math.min(...box.map((p) => p.x)) < 0.001,
    'Stable loaded grip',
  )
})
