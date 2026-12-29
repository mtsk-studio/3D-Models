import R from '@dimforge/rapier3d-compat'
const { sin, cos, min, max, abs, PI, hypot } = Math
const vec = (x = 0, y = 0, z = 0) => ({ x, y, z }),
  zero = vec(),
  clamp = (v, a, b) => max(a, min(v, b)),
  rad = PI / 180
export const stepTime = 1 / 120
let loading
export function ready() {
  return (loading ??= R.init())
}
export function testYard(outside = false) {
  const world = new R.World(vec(0, -9.81))
  world.timestep = stepTime
  world.numSolverIterations = 10
  world.maxCcdSubsteps = 2
  const body = (x, y, z, desc = R.RigidBodyDesc.dynamic()) =>
    world.createRigidBody(desc.setTranslation(x, y, z))
  const fixed = body(0, 0, 0, R.RigidBodyDesc.fixed())
  function box(b, x, y, z, w, h, d, m = 0, mu = 0.66, rot = 0) {
    let q = R.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
      .setTranslation(x, y, z)
      .setMass(m)
      .setFriction(mu)
      .setRestitution(0.02)
    if (rot) q.setRotation({ x: 0, y: sin(rot / 2), z: 0, w: cos(rot / 2) })
    return world.createCollider(q, b)
  }
  const labels = new Map()
  const wall = (x, y, z, w, h, d, r = 0, label = 'Wall') => {
    let ob = box(fixed, x, y, z, w, h, d, 0, 0.58, r)
    labels.set(ob.handle, label)
    return ob
  }
  wall(0, -0.12, 0, 30, 0.24, 25, 0, 'Ground')
  for (let s of [-1, 1]) {
    wall(s * 12, 3.5, 0, 0.2, 7, 19)
    wall(0, 3.5, 9 * s, 24, 7, 0.2)
  }
  const base = body(
    0,
    0,
    0,
    R.RigidBodyDesc.dynamic()
      .enabledTranslations(true, false, true)
      .enabledRotations(false, true, false)
      .setCanSleep(false)
      .setAngularDamping(0.25),
  )
  box(base, -0.124, 0.36, 0, 2.387, 0.44, 0.773, 1830)
  box(base, -0.568, 0.742, 0, 1.014, 0.457, 1.129, 525)
  box(base, -1.161, 0.825, 0, 0.672, 0.478, 1.064, 239)
  box(base, -1.414, 0.404, 0, 0.262, 0.435, 0.996, 66)
  box(base, -0.046, 2.108, 0, 1.485, 0.148, 1.077, 160)
  box(base, -0.364, 1.274, 0, 0.53, 0.614, 0.513, 80)
  box(base, -0.609, 2.278, 0.36, 0.152, 0.17, 0.143, 3)
  const tires = []
  for (let side of [-1, 1]) {
    box(base, -0.733, 1.49, 0.492 * side, 0.114, 1.126, 0.081, 8)
    box(base, 0.648, 1.425, 0.492 * side, 0.111, 1.26, 0.082, 8)
    box(base, 0.491, 1.791, 0.641 * side, 0.092, 0.172, 0.129, 1)
    box(base, 0.717, 0.78, 0.457 * side, 0.712, 0.092, 0.344, 4)
    box(base, -0.122, 0.296, 0.522 * side, 0.825, 0.214, 0.101, 4)
    for (let front of [true, false]) {
      const r = front ? 0.374 : 0.296
      let desc = R.ColliderDesc.cylinder(front ? 0.13 : 0.105, r)
        .setMass(19)
        .setTranslation(front ? 0.75 : -0.89, r + 0.002, side * (front ? 0.488 : 0.457))
        .setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 })
      let tire = world.createCollider(desc, base)
      if (!front) tires.push(tire)
    }
  }
  const mast = body(1.266, 0.32, 0)
  const extend = []
  for (let s of [-1, 1]) {
    box(mast, 0, 0.765, s * 0.407, 0.128, 1.977, 0.096, 100)
    extend.push(box(mast, 0.096, 0.744, s * 0.347, 0.106, 1.851, 0.082, 0))
  }
  box(mast, 0, 1.735, 0, 0.101, 0.116, 0.941, 42)
  box(mast, 0, -0.095, 0, 0.107, 0.147, 0.88, 50)
  const car = body(1.454, 0.01, 0)
  box(car, 0, 0.588, 0, 0.081, 1.053, 1.078, 135)
  const blades = []
  for (let s of [-1, 1]) {
    box(car, 0.079, 0.287, 0.281 * s, 0.064, 0.538, 0.118, 18)
    blades.push(box(car, 0.613, 0.031, 0.281 * s, 1.147, 0.052, 0.118, 41, 0.69))
  }
  for (const body of [base, mast, car]) body.enableCcd(true)
  const monitored = [base, mast, car].flatMap((b) =>
    Array.from({ length: b.numColliders() }, (_, i) => b.collider(i)),
  )
  let recent = '',
    lastHit = 0,
    impactDir = 0
  function inspect(c) {
    world.contactPairsWith(c, (o) => {
      const label = labels.get(o.handle)
      if (!label || label === 'Ground') return
      world.contactPair(c, o, (m) => {
        if (m.numSolverContacts() && m.solverContactDist(0) < 0.0015) {
          if (lastHit <= 0) impactDir = abs(state.speed) > 0.06 ? Math.sign(state.speed) : 0
          recent = label
          lastHit = 0.34
        }
      })
    })
  }
  const hinge = world.createImpulseJoint(
    R.JointData.revolute(vec(1.266, 0.32), zero, vec(0, 0, 1)),
    base,
    mast,
    true,
  )
  const rails = world.createImpulseJoint(
    R.JointData.prismatic(vec(0.188, -0.31), zero, vec(0, 1)),
    mast,
    car,
    true,
  )
  for (let j of [hinge, rails]) {
    j.setContactsEnabled(false)
    j.configureMotorModel(R.MotorModel.AccelerationBased)
  }
  hinge.setLimits(-5 * rad, 9 * rad)
  rails.setLimits(0, 2.8)
  let loads = []
  function spawn(name, x, z, mass = 210, angle = 0) {
    let b = body(
      x,
      0.001,
      z,
      R.RigidBodyDesc.dynamic()
        .setRotation({ x: 0, y: sin(angle / 2), z: 0, w: cos(angle / 2) })
        .setCcdEnabled(true)
        .setLinearDamping(0.035)
        .setAngularDamping(0.11),
    )
    for (let u of [-0.429, 0, 0.429]) box(b, 0, 0.05, u, 1.08, 0.1, 0.137, 4)
    box(b, 0, 0.124, 0, 1.08, 0.046, 0.997, 11)
    if (name === 'Freight') box(b, 0, 0.647, 0, 1.01, 1, 0.941, mass - 23)
    else if (name === 'Liquid')
      for (let k of [-1, 1])
        world.createCollider(
          R.ColliderDesc.cylinder(0.449, 0.286)
            .setMass((mass - 23) * 0.5)
            .setTranslation(0.238 * k, 0.596, 0.211 * k),
          b,
        )
    loads.push({ name, b, mass })
  }
  spawn('Freight', 4.37, 0, 235)
  spawn('Liquid', outside ? 2.25 : 4.37, 3.45, 415)
  spawn('Wood_pallet', 4.37, outside ? -1.65 : -3.45, 23)
  spawn('Plastic_pallet', outside ? -2.5 : -3.85, outside ? -1.86 : -3.45, 23, PI)
  const state = {
    wheels: [0, 0, 0, 0],
    speed: 0,
    yaw: 0,
    steer: 0,
    height: 0,
    tilt: 0,
    distance: 0,
    load: 0,
    x: 0,
    z: 0,
    acc: 0,
  }
  let steer = 0,
    travel = 0,
    angle = 0,
    velocity = 0,
    hyd = 0,
    wrist = 0
  function step(input = {}) {
    const dt = stepTime
    const blocked = lastHit > 0 && impactDir !== 0 && input.gas === impactDir
    const gas = blocked ? 0 : input.gas || 0,
      brake = !!input.brake || blocked,
      wheel = input.wheel || 0,
      up = input.up || 0,
      roll = input.roll || 0
    const dq = base.rotation(),
      yaw = 2 * Math.atan2(dq.y, dq.w),
      c = cos(yaw),
      s = sin(yaw)
    let v = base.linvel(),
      speed = v.x * c - v.z * s
    steer += clamp(
      wheel * min(48, 72 / (abs(speed) + 0.43)) - steer,
      -dt * (wheel ? 86 : 97),
      dt * (wheel ? 86 : 97),
    )
    for (let rear of [false, true]) {
      let offset = rear ? -0.89 : 0.75,
        loc = base.translation(),
        ax = yaw + (rear ? steer * rad : 0)
      let pt = vec(loc.x + c * offset, 0.32, loc.z - s * offset)
      let vel = base.velocityAtPoint(pt),
        slip = vel.x * sin(ax) + vel.z * cos(ax)
      let f = clamp(-slip * 940, -dt * 12800, dt * 12800)
      base.applyImpulseAtPoint(vec(f * sin(ax), 0, f * cos(ax)), pt, true)
    }
    let vmax = input.creep ? 0.55 : (gas < 0 ? 2.25 : 3.6) / (1 + state.height * 0.28)
    const drive = brake ? 0 : gas * clamp((vmax - abs(speed)) * (input.creep ? 6 : 1.6), 0, 1) * 6100
    const retard = brake ? 14300 : gas * speed < 0 ? 9900 : gas ? 109 : 2180
    let force = clamp((-speed * 3610) / dt, -retard, retard) + drive
    base.applyImpulse(vec(force * c * dt, 0, -force * s * dt), true)
    hyd += clamp(up * (up > 0 ? 0.582 : 0.514) - hyd, -2.4 * dt, 2.4 * dt)
    wrist += clamp(roll * 8 - wrist, -42 * dt, 42 * dt)
    angle = clamp(angle + wrist * dt, -5, 9)
    travel = clamp(travel + hyd * dt, max(0, -angle * 0.025), 2.8)
    rails.configureMotorPosition(travel, 16500, 245)
    hinge.configureMotorPosition(angle * rad, 19600, 245)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        t = Math.tan(steer * rad),
        r = 0.5 * Math.atan(t / (1 - (s * 0.457 * t) / 1.64))
      const a = cos(r) * Math.SQRT1_2,
        b = sin(r) * Math.SQRT1_2
      tires[i].setRotationWrtParent({ x: a, y: b, z: -b, w: a })
      extend[i].setTranslationWrtParent(vec(0.096, 0.744 + state.height / 2, s * 0.347))
    }
    world.step()
    lastHit -= dt
    for (let c of monitored) inspect(c)
    for (let { b } of loads)
      if (
        !b.isSleeping() &&
        Math.hypot(b.translation().x - base.translation().x, b.translation().z - base.translation().z) <
          3.1
      )
        for (let i = 0; i < b.numColliders(); i++) inspect(b.collider(i))
    state.contact = lastHit > 0 ? recent : ''

    const q = base.rotation(),
      pos = base.translation(),
      az = 2 * Math.atan2(q.y, q.w)
    const mr = mast.rotation(),
      tilt =
        2 * Math.atan2(mr.z * cos(az / 2) + mr.x * sin(az / 2), mr.w * cos(az / 2) + mr.y * sin(az / 2))
    const m = mast.translation(),
      k = car.translation()
    const height = clamp(
      ((m.x - k.x) * cos(az) - (m.z - k.z) * sin(az)) * sin(tilt) + (k.y - m.y) * cos(tilt) + 0.31,
      0,
      2.8,
    )
    if (up && abs(height - travel) > 0.045) {
      travel = height
      hyd = 0
    }
    if (roll && abs(angle - tilt / rad) > 1.4) {
      angle = tilt / rad
      wrist = 0
    }
    let supported = 0
    for (let blade of blades)
      world.contactPairsWith(blade, (o) => {
        const load = loads.find((item) => item.b.handle === o.parent().handle)
        if (load && load.b.translation().y > 0.012) supported = load.mass
      })
    state.acc += 0.085 * (clamp((speed - velocity) / dt, -4, 4) - state.acc)
    state.distance += speed * dt
    const rate = base.angvel().y
    for (let k = 0; k < 4; k++) {
      const front = k < 2,
        sign = k % 2 ? 1 : -1,
        radius = front ? 0.376 : 0.298
      const tangential = speed + sign * rate * (front ? 0.488 : 0.457)
      const side = v.x * s + v.z * c - rate * (front ? 0.75 : -0.89)
      const heading = front
        ? 0
        : Math.atan(Math.tan(steer * rad) / (1 - (sign * 0.457 * Math.tan(steer * rad)) / 1.64))
      state.wheels[k] -= ((tangential * cos(heading) - side * sin(heading)) * dt) / radius
    }
    velocity = speed
    Object.assign(state, {
      height,
      tilt: tilt / rad,
      load: supported,
      yaw: az,
      steer,
      speed,
      x: pos.x,
      z: pos.z,
    })
    return state
  }
  function rearDistance() {
    let best = 4
    const c = cos(state.yaw),
      s = sin(state.yaw)
    for (let z of [-0.465, -0.235, 0, 0.235, 0.465])
      for (let y of [0.072, 0.389, 0.77]) {
        let origin = vec(state.x - 1.55 * c + z * s, y, state.z + 1.55 * s + z * c)
        const h = world.castRay(
          new R.Ray(origin, vec(-c, 0, s)),
          best,
          true,
          undefined,
          undefined,
          undefined,
          base,
        )
        if (h) best = min(best, h.timeOfImpact)
      }
    return best
  }
  return {
    world,
    base,
    loads,
    wall,
    step,
    state,
    rearDistance,
    clearance(origin, dir, len) {
      const hit = world.castRay(new R.Ray(origin, dir), len, true, R.QueryFilterFlags.ONLY_FIXED)
      return hit ? max(0.35, hit.timeOfImpact - 0.15) : len
    },
    dispose() {
      world.free()
    },
  }
}
