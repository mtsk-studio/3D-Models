// Rigid-node rig, dimensions in metres. Supply the loaded glTF scene or its TITAN_T30 subtree.
export function createTitan(root) {
  const get = (name) => root.getObjectByName(name)
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
    { sin, cos, PI } = Math
  const mast = get('Mast'),
    links = Array.from({ length: mast.userData.links }, (_, i) => get('Chain_' + i))
  const state = {
    height: 0,
    tilt: 0,
    spacing: 0.562,
    steer: 0,
    distance: 0,
    throttle: 0,
    brake: 0,
    inching: 0,
    hood: 0,
    beacon: 0,
    liftLever: 0,
    tiltLever: 0,
    spreadLever: 0,
  }
  function set(values = {}) {
    Object.assign(state, values)
    let a = (clamp(state.tilt, -5, 9) * PI) / 180,
      h = clamp(state.height, 0, 2.8),
      mid = h * 0.5,
      b = (clamp(state.steer, -48, 48) * PI) / 180
    mast.rotation.z = a
    get('Inner_stage').position.y = mid
    get('Carriage').position.y = h - mid - 0.31
    let side = clamp(state.spacing, 0.25, 0.89) * 0.5
    const rise = 1.505 + mid,
      R = 0.06,
      total = 1.505 + 1.473 + PI * R
    links.forEach((q, i) => {
      const u = ((i + 0.5) * total) / links.length - rise,
        t = clamp(u / R, 0, PI)
      q.position.set(
        0.08 - R * cos(t),
        1.57 + mid + Math.min(u, 0) + R * sin(t) - Math.max(0, u - PI * R),
        0,
      )
      q.rotation.z = -t
    })
    for (let s of [-1, 1]) {
      let k = s > 0 ? 'R' : 'L'
      get('Fork_' + k).position.z = s * side
      get('Sheave_' + k).rotation.z = -mid / R
      let x = 0.619 - 0.094 * cos(a) - 0.592 * sin(a),
        y = -0.579 - 0.094 * sin(a) + 0.592 * cos(a)
      get('Tilt_ram_' + k).rotation.z = Math.atan2(-x, y)
      get('Tilt_piston_' + k).position.y = Math.hypot(x, y)
      let angle = Math.atan(Math.tan(b) / (1 + (s * 0.457 * Math.tan(b)) / 1.64))
      get('Rear_' + k + '_Knuckle').rotation.y = angle
      get('Rear_' + k + '_Wheel').rotation.z = -state.distance / 0.298
      get('Front_' + k + '_Wheel').rotation.z = -state.distance / 0.376
    }
    get('Steering').rotation.y = -b * 8
    get('Service_hatch').rotation.z = clamp(state.hood, 0, 1) * 0.57
    get('Service_hatch').position.x = -0.835 + 0.103 * clamp(state.hood, 0, 1)
    get('Beacon').rotation.y = state.beacon
    ;[state.throttle, state.brake, state.inching].forEach(
      (v, i) => (get('Pedal_' + i).rotation.z = 0.46 * clamp(v, 0, 1)),
    )
    ;[state.liftLever, state.tiltLever, state.spreadLever].forEach(
      (v, i) => (get('Lever_' + i).rotation.z = 0.32 * clamp(v, -1, 1)),
    )
    const load = get('Pallet_Datum').children[0]
    if (load && ['Freight', 'Liquid', 'Wood_pallet', 'Plastic_pallet'].includes(load.name))
      load.position.y = Math.max(-0.053, -0.021 - h)
    return state
  }
  set()
  return { state, set, driver: get('Driver_Hips'), load: get('Pallet_Datum') }
}
