import * as T from 'three'
import { seed, canvas } from './finish.js'
export function skyline(scene) {
  const rand = seed(531)
  const { g, t } = canvas(1536, 768)
  const grad = g.createLinearGradient(0, 0, 0, 421)
  grad.addColorStop(0, '#417db7')
  grad.addColorStop(0.61, '#87c5e0')
  grad.addColorStop(0.91, '#ffe6c0')
  grad.addColorStop(1, '#919b9f')
  g.fillStyle = grad
  g.fillRect(0, 0, 1536, 768)
  for (let j = 0; j < 165; j++) {
    let x = rand() * 1536,
      y = rand() * 134 + 234
    for (let k = 0; k < 9; k++) {
      g.fillStyle = '#ffffff0b'
      g.beginPath()
      g.ellipse(x + rand() * 67, y + rand() * 8, rand() * 43 + 12, rand() * 5 + 2, 0, 0, 2 * Math.PI)
      g.fill()
    }
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(312, 48, 24),
    new T.MeshBasicMaterial({ map: t, side: T.BackSide, fog: false }),
  )
  scene.add(sky)
  const gl = canvas(256, 512)
  gl.g.fillStyle = '#727b83'
  gl.g.fillRect(0, 0, 256, 512)
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 18; j++) {
      gl.g.fillStyle = rand() > 0.96 ? '#f7d69c' : rand() > 0.3 ? '#374351' : '#4c5c70'
      gl.g.fillRect(i * 32 + 4, j * 28 + 3, 24, 19)
      gl.g.fillStyle = '#a8afb5'
      gl.g.fillRect(i * 32, j * 28, 32, 2)
    }
  const city = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ map: gl.t }), 215)
  let matrix = new T.Matrix4()
  for (let i = 0; i < 215; i++) {
    let a = rand() * Math.PI * 2,
      r = 23 + rand() * 129,
      h = rand() ** 2 * r * 1.35 + 18 + (i % 9 === 0 ? 80 : 0)
    matrix
      .makeScale(6 + rand() * 11, h, 8 + rand() * 6)
      .setPosition(Math.sin(a) * r, h / 2 - 5, Math.cos(a) * r)
    city.setMatrixAt(i, matrix)
    city.setColorAt(i, new T.Color().setHSL(0.55, 0.11, 0.47 + rand() * 0.43))
  }
  scene.add(city)
  const floor = new T.Mesh(
    new T.CircleGeometry(165, 64),
    new T.MeshStandardMaterial({ color: 0x849190 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.56
  scene.add(floor)
  return [sky, city, floor]
}
