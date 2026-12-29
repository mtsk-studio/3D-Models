// Authored in local +X forward, +Y up, +Z right. Sizes are full extents in metres.
export function fixture(bounds, name, x, z, yaw = 0, y = 0) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const box = (u, h, v, w, b, d, tag) =>
    bounds.push([x + u * c + v * s, y + h, z - u * s + v * c, w, b, d, yaw, tag])
  if (name === 'Pallet_rack') {
    for (let i of [-1, 1]) {
      for (let j of [-1, 1]) box(i * 1.412, 1.895, j * 0.516, 0.107, 3.79, 0.084, 'Rack upright')
      box(i * 1.412, 1.85, 0, 0.042, 3.49, 0.99, 'Rack bracing')
    }
    for (let level of [0.178, 1.657, 3.129]) {
      for (let u of [-1, 1]) box(0, level, u * 0.511, 2.82, 0.124, 0.084, 'Shelf beam')
      box(0, level + 0.036, 0, 2.78, 0.048, 1.019, 'Shelf deck')
    }
  } else if (name === 'Guardrail') {
    for (let k of [-1, 1]) {
      box(0.8 * k, 0.483, 0, 0.144, 0.966, 0.144, 'Barrier post')
      box(0.8 * k, 0.024, 0, 0.243, 0.048, 0.244, 'Barrier base')
    }
    for (let l of [0.31, 0.788]) box(0, l, 0, 1.534, 0.133, 0.093, 'Guardrail')
  } else if (name === 'Container_20ft') {
    box(0, 1.296, 0, 6.058, 2.592, 2.438, 'Container')
    box(3.072, 1.296, 0, 0.102, 2.44, 2.08, 'Container doors')
  } else if (name === 'Hand_truck') {
    box(-0.479, 0.149, 0, 0.48, 0.298, 0.548, 'Pallet truck')
    box(-0.66, 0.717, 0, 0.21, 0.96, 0.32, 'Pallet truck handle')
    for (let i of [-1, 1]) box(0.285, 0.066, i * 0.206, 1.15, 0.07, 0.17, 'Pallet truck forks')
  } else if (name === 'Safety_signs') {
    for (let k of [-0.73, 0, 0.73]) {
      box(k, 0.776, 0, 0.059, 1.552, 0.059, 'Signpost')
      box(k, 0.024, 0, 0.314, 0.048, 0.291, 'Sign base')
      box(k, 1.381, 0, 0.628, 0.521, 0.063, 'Sign')
    }
  } else {
    for (let v of [-0.429, 0, 0.429]) box(0, 0.05, v, 1.08, 0.1, 0.14, 'Stored pallet')
    box(0, 0.124, 0, 1.08, 0.046, 1, 'Stored pallet')
    if (name === 'Freight') box(0, 0.647, 0, 1.02, 1, 0.96, 'Stored cartons')
    if (name === 'Liquid')
      for (let i of [-1, 1]) box(0.238 * i, 0.596, 0.211 * i, 0.568, 0.897, 0.568, 'Stored drums')
  }
}
export function outdoor() {
  const props = [],
    bounds = []
  function add(name, x, z, r = 0, y = 0) {
    props.push([name, x, z, r, y])
    fixture(bounds, name, x, z, r, y)
  }
  for (let x of [-6, -3, 0, 3, 6]) {
    add('Pallet_rack', x, -4)
    for (let i of [-0.64, 0.64])
      for (let j of [0, 1, 2]) {
        if ((x + 3 * j * i) % 4 < -0.72) continue
        add(x + j > 2 ? 'Liquid' : 'Freight', x + i, -4, 0, 0.24 + 1.479 * j - (j === 2 ? 0.007 : 0))
      }
  }
  add('Container_20ft', -6, 1.2, -Math.PI / 2)
  add('Guardrail', -3.9, 0.55, -Math.PI / 2)
  add('Hand_truck', -3.53, 2.77, 0.81)
  add('Safety_signs', 4.97, -2.71)
  add('Guardrail', 5.81, 2.63)
  for (let i = 0; i < 5; i++) add('Wood_pallet', 4.7, 4.12, 0, 0.147 * i)
  return { props, bounds }
}
