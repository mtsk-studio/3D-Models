// Orthographic silver cube. Rotate the basis about screen-space axes so a drag
// always follows the pointer, even after turning the cube upside down.
const logo = document.querySelector('#logo')
const canvas = logo.querySelector('canvas')
const ctx = canvas.getContext('2d')
let axes, pointer
function rotate(dx, dy) {
  const distance = Math.hypot(dx, dy)
  if (!distance) return
  const u = -dy / distance,
    v = dx / distance,
    c = Math.cos(distance),
    s = Math.sin(distance)
  axes = axes.map(([x, y, z]) => {
    const k = (x * u + y * v) * (1 - c)
    return [x * c + v * z * s + u * k, y * c - u * z * s + v * k, z * c + (u * y - v * x) * s]
  })
  draw()
}
function draw() {
  ctx.clearRect(0, 0, 144, 144)
  ctx.lineJoin = 'round'
  for (let i = 0; i < 3; i++) {
    const a = axes[i],
      b = axes[(i + 1) % 3],
      d = axes[(i + 2) % 3],
      sign = Math.sign(a[2])
    if (Math.abs(a[2]) < 0.001) continue
    const path = new Path2D()
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = (k) => 72 + 39 * (sign * a[k] + u * b[k] + v * d[k])
      path.lineTo(p(0), p(1))
    }
    path.closePath()
    const light = sign * (-0.43 * a[0] - 0.83 * a[1] + 0.32 * a[2])
    const value = 126 + 94 * light
    const metal = ctx.createLinearGradient(14, 0, 97, 138)
    for (const [at, delta] of [
      [0, 28],
      [0.32, 8],
      [0.48, 32],
      [0.72, -5],
      [1, -40],
    ]) {
      const n = Math.round(value + delta)
      metal.addColorStop(at, 'rgb(' + n + ',' + (n + 4) + ',' + (n + 10) + ')')
    }
    ctx.fillStyle = metal
    ctx.fill(path)
    ctx.lineWidth = 3.4
    ctx.strokeStyle = 'rgba(84,91,102,.52)'
    ctx.stroke(path)
    ctx.lineWidth = 1.6
    ctx.strokeStyle = 'rgba(255,255,255,.92)'
    ctx.stroke(path)
  }
}
function home() {
  axes = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ]
  rotate(-0.7854, 0)
  rotate(0, 0.53)
}
home()
logo.onpointerdown = (e) => {
  if (pointer || e.button !== 0) return
  logo.setPointerCapture(e.pointerId)
  pointer = e
}
logo.onpointermove = (e) => {
  if (e.pointerId !== pointer?.pointerId) return
  rotate((e.clientX - pointer.clientX) * 0.032, (e.clientY - pointer.clientY) * 0.032)
  pointer = e
}
logo.onlostpointercapture = () => {
  pointer = null
}
logo.ondblclick = home
logo.onkeydown = (e) => {
  const delta = {
    ArrowLeft: [-0.26, 0],
    ArrowRight: [0.26, 0],
    ArrowDown: [0, 0.26],
    ArrowUp: [0, -0.26],
  }[e.key]
  if (delta) rotate(...delta)
  else if (e.key === 'Home') home()
  else return
  e.preventDefault()
}
logo.onclick = (e) => {
  if (e.detail === 0) rotate(0.52, 0.12)
}
