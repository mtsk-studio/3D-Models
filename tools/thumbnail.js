import { mount } from '../src/viewer.js'
import { measure } from '../src/metrics.js'

// Use the same materials, lights, decoders and camera as the interactive viewer.
window.capture = async ({ view, background, compression }) => {
  const stage = document.createElement('div')
  stage.style.cssText = 'width:1000px;height:720px'
  document.body.append(stage)
  let lost = false
  const session = mount(
    stage,
    './model.glb',
    view,
    () => {},
    () => {
      lost = true
    },
    { capture: true, compression },
  )
  try {
    const object = await session.ready
    const canvas = stage.querySelector('canvas')
    const output = document.createElement('canvas')
    output.width = 1000
    output.height = 720
    const ctx = output.getContext('2d')
    ctx.drawImage(canvas, 0, 0)
    const rgba = ctx.getImageData(0, 0, 1000, 720).data
    if (lost || !rgba.some((value, i) => i % 4 === 3 && value > 32))
      throw Error('The model rendered an empty preview')
    ctx.globalCompositeOperation = 'destination-over'
    const gradient = ctx.createLinearGradient(0, 0, 90, 720)
    gradient.addColorStop(0, background)
    gradient.addColorStop(1, '#ffffff')
    ctx.globalAlpha = 0.24
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, 1000, 720)
    ctx.globalAlpha = 1
    ctx.fillStyle = background
    ctx.fillRect(0, 0, 1000, 720)
    return { stats: measure(object), webp: output.toDataURL('image/webp', 0.94).split(',')[1] }
  } finally {
    session.dispose()
    stage.remove()
  }
}
