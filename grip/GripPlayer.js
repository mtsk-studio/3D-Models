import { AnimationMixer, LoopOnce, LoopRepeat } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Load one independent GRIP instance. Update with elapsed seconds each frame.
export async function loadGrip(url) {
  const { scene: root, animations } = await new GLTFLoader().loadAsync(url)
  const mixer = new AnimationMixer(root)
  const actions = new Map(
    animations.map((clip) => [clip.name.replace(/^GRIP_/, ''), mixer.clipAction(clip)]),
  )
  let current
  const owned = new Set()
  root.traverse((part) => {
    if (!part.isMesh) return
    if (part.isSkinnedMesh) {
      part.frustumCulled = false
      owned.add(part.skeleton)
    }
    owned.add(part.geometry)
    for (const mat of [part.material].flat()) {
      owned.add(mat)
      for (const value of Object.values(mat)) if (value?.isTexture) owned.add(value)
    }
  })
  function play(key, fade = 0.12, repeat = true) {
    const next = actions.get(key.replace(/^GRIP_/, ''))
    if (!next) throw new Error('Unknown GRIP action ' + key)
    const prev = current
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1)
    next.setLoop(repeat ? LoopRepeat : LoopOnce, repeat ? Infinity : 1)
    next.clampWhenFinished = !repeat
    next.play()
    if (prev && prev !== next) {
      if (fade > 0) prev.crossFadeTo(next, fade, false)
      else prev.stop()
    }
    current = next
    mixer.update(0)
    return next
  }
  return {
    root,
    actions,
    play,
    update(deltaSeconds) {
      mixer.update(deltaSeconds)
    },
    socket(name = 'GripSocket_R') {
      return root.getObjectByName(name)
    },
    dispose() {
      mixer.stopAllAction()
      mixer.uncacheRoot(root)
      root.removeFromParent()
      for (const resource of owned) resource.dispose()
      owned.clear()
    },
  }
}
