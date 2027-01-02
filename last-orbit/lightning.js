import * as T from 'three'

// Control stations are in the sword's local millimetres. Discharge paths
// connect the corona and quillons to successive contacts along the cutting edges.
// The z coordinates pass above and below the face on alternating spans.
const channels = [
  [
    [-41, 22, 14],
    [-90, 43, 35],
    [-115, 89, 24],
    [-90, 160, 9],
    [-22, 193, 18],
    [78, 217, -8],
    [160, 190, -22],
    [231, 131, 0],
  ],
  [
    [-25, -38, -12],
    [-60, -93, -29],
    [-100, -151, -14],
    [-176, -202, 6],
    [-247, -195, 12],
    [-330, -154, 0],
  ],
  [
    [22, 42, 8],
    [65, 105, 35],
    [128, 128, 58],
    [188, 122, 31],
    [231, 131, 0],
  ],
  [
    [-3, -48, 3],
    [-12, -114, 31],
    [-69, -160, 43],
    [-130, -179, 13],
    [-210, -184, -4],
    [-278, -164, -16],
    [-330, -154, 0],
  ],
  [
    [231, 131, 0],
    [283, 157, 15],
    [341, 128, 31],
    [376, 79, 22],
    [427, 65, 0],
    [477, 104, -33],
    [533, 181, -49],
    [607, 193, -8],
    [664, 133, 25],
    [721, 57, 0],
    [781, 88, 24],
    [833, 78, 39],
    [900, 41, 0],
    [969, 61, -12],
    [1054, 34, -9],
    [1105, 0, 0],
  ],
  [
    [15, -45, -9],
    [30, -111, -31],
    [108, -136, -18],
    [192, -123, 31],
    [269, -157, 46],
    [337, -140, 14],
    [402, -80, 0],
    [492, -99, -38],
    [550, -83, 0],
    [625, -129, 22],
    [698, -136, 32],
    [754, -107, 15],
    [824, -60, 0],
    [897, -80, -29],
    [953, -41, -12],
    [1016, -21, 0],
    [1105, 0, 0],
  ],
  [
    [63, 91, -15],
    [117, 71, -35],
    [186, 64, -5],
    [231, 131, 0],
  ],
  [
    [99, -45, 20],
    [167, -31, 30],
    [237, -3, 18],
    [337, -23, 0],
    [402, -80, 0],
  ],
  [
    [-6, -116, -16],
    [91, -94, -26],
    [178, -72, 0],
    [215, -115, 18],
    [269, -157, 46],
  ],
]
const { sin, cos, PI } = Math
const mix = (a, b, t) => a + (b - a) * t
const smooth = T.MathUtils.smoothstep
const V = T.Vector3
// A repeatable hash keeps the shape stable between frames and through pause/replay.
function hash(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d)
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
function noise(x, seed) {
  const i = Math.floor(x)
  return mix(hash(seed + i), hash(seed + i + 1), smooth(x - i, 0, 1)) * 2 - 1
}

export function lightning() {
  const capacity = 5900
  const g = new T.InstancedBufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const inputs = ['origin', 'endPoint', 'energy'].map((name) => {
    const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(
      T.DynamicDrawUsage,
    )
    g.setAttribute(name, a)
    return a
  })
  const resolution = { value: new T.Vector2() }
  const material = new T.ShaderMaterial({
    uniforms: { resolution },
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: T.CustomBlending,
    blendEquation: T.AddEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    vertexShader: `
      attribute vec3 origin,endPoint,energy;
      uniform vec2 resolution;
      varying vec2 coord;
      varying vec4 info;
      void main(){
        vec4 a=projectionMatrix*modelViewMatrix*vec4(origin,1.);
        vec4 b=projectionMatrix*modelViewMatrix*vec4(endPoint,1.);
        vec2 delta=(b.xy/b.w-a.xy/a.w)*.5*resolution;
        float len=max(.0001,length(delta));
        vec2 dir=delta/len;
        float scale=.0005*resolution.y*projectionMatrix[1][1]/max(.02,(a.w+b.w)*.5);
        float radius=max(.56,scale*energy.x);
        float pad=radius*(energy.z<0.?14.:9.);
        vec2 offset=dir*((2.*position.x-1.)*pad)+vec2(-dir.y,dir.x)*position.y*pad;
        coord=vec2(mix(-pad,len+pad,position.x),position.y*pad);
        info=vec4(len,radius,energy.y*min(1.,scale*energy.x/.55),energy.z);
        vec4 clip=mix(a,b,position.x);
        clip.xy+=2.*offset*clip.w/resolution;
        if(min(a.w,b.w)<.005)clip=vec4(3.,3.,3.,1.);
        gl_Position=clip;
      }`,
    fragmentShader: `
      varying vec2 coord;
      varying vec4 info;
      void main(){
        float along=coord.x-clamp(coord.x,0.,info.x);
        float d=length(vec2(along,coord.y))/info.y;
        if(info.w<0.){
          vec2 q=vec2(coord.x-.5*info.x,coord.y)/info.y;
          float r=length(q);
          float streak=exp(-abs(q.y)*6.-abs(q.x)*.28)+.38*exp(-abs(q.x)*5.-abs(q.y)*.53);
          vec3 flash=vec3(1.,.42,.016)*exp(-r*.46)*.43+vec3(1.,.87,.56)*(streak+exp(-r*r*4.));
          gl_FragColor=vec4(flash*info.z*(1.-smoothstep(10.,14.,r)),0.);
          return;
        }
        float line=exp(-d*d*2.8);
        float fringe=exp(-d*1.25);
        float haze=exp(-d*.39)*min(1.,info.x/(info.y*4.));
        vec3 light=vec3(5.,4.6,2.15)*line+vec3(2.36,1.32,.047)*fringe+vec3(.67,.207,.003)*haze;
        light*=1.-smoothstep(6.8,9.,d);
        gl_FragColor=vec4(light*info.z*mix(1.,.22,info.w*smoothstep(0.,1.,coord.x/info.x)),0.);
      }`,
  })
  const mesh = new T.Mesh(g, material)
  mesh.name = 'Supernova_discharge'
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 4
  const contact = new V()
  let count = 0
  function segment(a, b, width, power, taper = 0) {
    if (power < 0.006 || count >= capacity) return
    inputs[0].setXYZ(count, a.x, a.y, a.z)
    inputs[1].setXYZ(count, b.x, b.y, b.z)
    inputs[2].setXYZ(count++, width, power, taper)
  }
  // Flashes share the same depth test as the arc contacts.
  const flareTip = new V()
  function flashAt(point, power, radius) {
    flareTip.copy(point)
    flareTip.x += 0.24
    segment(point, flareTip, radius, power, -1)
  }
  // A branching leader changes path on breakdown, then dims in place.
  const prev = new V(),
    cur = new V(),
    joint = new V(),
    child = new V()
  function tendril(start, axis, side, up, id, age, level, polarity) {
    const phase = age * 7.9 + hash(id) * 11,
      k = Math.floor(phase),
      seed = id + 193 * k
    const power = level * (1 - (phase - k)) ** 1.4
    if (power < 0.052) return
    const bend = polarity * (19 + hash(seed) * 41),
      len = 22 + hash(seed + 1) * 46,
      z = hash(seed + 2) * 68 - 34
    prev.copy(start)
    for (let i = 1; i <= 13; i++) {
      const t = i / 13,
        q = seed + 61 * i
      cur
        .copy(start)
        .addScaledVector(axis, t * len + noise(t * 6, seed + 34) * 6 * t)
        .addScaledVector(
          side,
          bend * (1 - (1 - t) ** 1.84) + t * noise(t * 5, seed + 80) * 14 + (hash(q) - 0.5) * 9,
        )
        .addScaledVector(up, z * t + noise(t * 6, seed + 5) * 8 * t)
      segment(prev, cur, 0.85 - 0.52 * t, power * (1 - 0.85 * t))
      if (i === 6) joint.copy(cur)
      prev.copy(cur)
    }
    for (let i = 1; i <= 6; i++) {
      child
        .copy(joint)
        .addScaledVector(axis, 2 + (hash(seed + 14 * i) - 0.5) * 6)
        .addScaledVector(side, polarity * (3.3 + hash(seed + 7 * i) * 4))
        .addScaledVector(up, (hash(seed + 10 * i) - 0.5) * 10)
      segment(joint, child, 0.47, power * (7 - i) * 0.088)
      joint.copy(child)
    }
  }
  // Interpolate two scales of branching displacement along each pinned span.
  const routes = channels.map((points, index) => {
    const stations = points.map((v) => new V(...v))
    const spans = []
    for (let j = 1; j < stations.length; j++) {
      const a = stations[j - 1],
        b = stations[j],
        length = a.distanceTo(b)
      const n = Math.max(8, Math.ceil(length / 4.3))
      const axis = b.clone().sub(a).normalize()
      const side = new V(-axis.y, axis.x, 0).normalize()
      const up = new V().crossVectors(axis, side)
      const nodes = Array.from({ length: n + 1 }, () => new V())
      spans.push({ a, b, axis, side, up, n, nodes, length, id: 331 * index + j * 7791 })
    }
    return spans
  })
  const q = new V(),
    s = new V(),
    sparkEnd = new V()
  function branch(start, end, side, up, seed, age, strength, width, reach) {
    const n = Math.max(5, Math.ceil(start.distanceTo(end) / 4))
    q.copy(start)
    for (let i = 1; i <= n; i++) {
      const t = i / n
      const jitter = sin(t * PI)
      s.lerpVectors(start, end, t)
        .addScaledVector(
          side,
          jitter *
            (reach +
              noise(age * 13, seed + i * 408) * 6 +
              noise(age * 6, seed + Math.floor(i / 3) * 71) * 10),
        )
        .addScaledVector(up, jitter * (8 * noise(age * 11, seed - i * 5) + reach * 0.31))
      segment(q, s, width * (1 - 0.42 * t), strength * (1 - 0.54 * t))
      q.copy(s)
    }
  }
  // After 2.35 s only short, closed edge-to-edge paths remain. Each hit
  // lines up with an isolated crackle in the looping 2.5-7 s audio tail.
  const shocks = [
    [2.7, [427, 65, 0], [515, 96, 15], [596, 64, 0]],
    [3.49, [-29, -105, 25], [-101, -149, 29], [-180, -172, 0]],
    [4.89, [824, -60, 0], [919, -72, -19], [1016, -21, 0]],
    [5.6, [111, 7, 24], [153, 50, 48], [213, 64, 0]],
    [6.44, [402, -80, 0], [493, -110, 9], [550, -83, 0]],
  ].map(([at, ...points]) => ({ at, points: points.map((p) => new V(...p)) }))
  const alongBlade = new V(1, 0, 0),
    normal = new V(0, 1, 0),
    forward = new V(0, 0, 1)
  function residual(age) {
    const t = 2.5 + ((Math.max(2.5, age) - 2.5) % 4.5)
    shocks.forEach(({ at, points: [a, b, c] }, i) => {
      const dt = t - at
      const flash = smooth(dt, -0.068, 0) * (1 - smooth(dt, 0.035, 0.29))
      const shimmer = Math.max(0, cos(age * 5.1 + i * 2.27)) ** 9
      const power = (0.12 * shimmer + 1.24 * flash) * (0.86 + 0.14 * cos(age * 63))
      if (power < 0.02) return
      const side = i % 3 === 1 ? -1 : 1
      branch(a, b, normal, forward, 210 + i, age, power, 1.08, side * 10)
      branch(b, c, normal, forward, 475 + i, age, power, 0.91, side * 10)
      if (flash > 0.08) {
        contact.set(a.x, a.y, flash * 0.81)
        flashAt(a, flash * 0.77, 2.18)
        flashAt(c, flash * 0.9, 2.27)
        tendril(b, alongBlade, normal, forward, 910 + i, age, flash, side)
      }
      if (flash > 0.2) branch(a, c, normal, forward, 777 + i, age, power * 0.6, 0.65, side * 9)
    })
  }
  function update(active, age, heat, width, height) {
    contact.set(0, 0, 0)
    mesh.visible = active && age > 0.32
    if (!mesh.visible) return
    resolution.value.set(width, height)
    count = 0
    const charge = smooth(age, 0.41, 0.69) * (1 - smooth(age, 1.91, 2.39)),
      surge = Math.exp(-((age - 1.51) ** 2) / 0.21)
    // Envelope times in seconds are shared with the sharpest transients of the discharge.
    const kick = [0.48, 0.65, 0.79, 0.98, 1.19, 1.36, 1.53, 1.78, 1.94, 2.13, 2.28].reduce(
      (p, t) => Math.max(p, Math.exp(-Math.abs(age - t) * 32)),
      0,
    )
    const head = 115 + smooth(age, 0.53, 1.34) * 1130
    if (charge > 0.01)
      contact.set(
        Math.min(1095, head - 75 + 65 * sin(7 * age)),
        58 * sin(age * 11),
        charge * (0.61 + 0.47 * kick),
      )
    if (age > 2.32) residual(age)
    if (charge > 0.001)
      for (const [index, spans] of routes.entries()) {
        const main = index === 4 || index === 5
        const size = main ? 1.29 : index < 4 ? 1.07 : 0.76
        for (const { a, b, id, n, side, axis, up, length, nodes } of spans) {
          const start = main ? Math.min(a.x, b.x) : 0
          if (main && head < start - 65) continue
          const pulse = 0.77 + 0.22 * noise(age * 10, id + 50) + 0.14 * cos(age * 14 - id)
          const level =
            charge * pulse * (main ? 1.04 : index < 4 ? 0.8 : 0.56) * (1 + surge * 0.34 + kick * 0.59)
          const direction = hash(id) > 0.5 ? 1 : -1
          for (let i = 0; i <= n; i++) {
            const t = i / n,
              u = t * PI,
              seed = id + 101 * i
            const blend = sin(u) ** 0.65
            const bending = direction * length * 0.115 + noise(age * 3, id + 87) * length * 0.16
            const epoch = Math.floor(age * 8 + hash(id))
            const irregular =
              noise(t * 4.6, epoch * 379 + id) * 8 +
              7 * noise(age * 5 + t * 4, id + 971) +
              3.6 * noise(age * 13, seed + 1234) +
              3 * noise(age * 8, seed)
            const p = nodes[i]
              .lerpVectors(a, b, t)
              .addScaledVector(side, blend * (bending + irregular))
              .addScaledVector(
                up,
                blend * (18 * noise(age * 3, id + 689) + 9 * noise(age * 9, seed + 48)),
              )
              .addScaledVector(axis, blend * 4 * noise(age * 9, seed + 448))
            if (!i) continue
            const lit = main ? 1 - smooth(p.x, head - 40, head + 40) : 1
            const sweep = main ? Math.exp(-(((head - p.x) / 74) ** 2)) : 0
            segment(nodes[i - 1], p, size * (0.87 + 0.25 * hash(seed)), level * lit * (1 + sweep))
          }
          if (main && head < b.x - 5) continue
          const node = nodes[Math.floor(n * 0.51)]
          tendril(node, axis, side, up, id + 37028, age, level * 1.66, direction)
          if (main || index < 4) {
            tendril(nodes[2], axis, side, up, id + 412, age, level * 1.18, -direction)
            if (Math.abs(b.z) < 4 || b.x === 231) flashAt(b, level * (0.72 + kick * 1.4), 3.55)
            if (hash(id + 19) > 0.69) flashAt(node, level * (0.24 + kick * 0.6), 2.1)
          }
          // Forks start on the main channel and return to it. They never
          // have free-floating origins elsewhere in the scene.
          const fork = level * smooth(noise(age * 5, id + 881), -0.75, 0.35)
          branch(nodes[1], nodes[n - 1], side, up, id, age, fork * 1.35, 0.78, 26 * direction)
          if (main || index < 4) {
            const mid = Math.floor(n * 0.44)
            const power = level * smooth(noise(age * 4, id + 741), -0.36, 0.54)
            branch(nodes[mid], nodes[n], side, up, id + 210, age, power * 1.3, 0.62, -direction * 37)
          }
          // Short-lived hot ejecta start at the same contact points as the bolts.
          for (let k = 0; k < 8; k++) {
            const seed = id * 21 + k * 124
            const life = (age * (2.1 + hash(seed)) + hash(seed + 1)) % 1
            const len = 23 + hash(seed + 3) * 56
            const t = life * (2 - life)
            s.copy(b)
              .addScaledVector(side, (hash(seed + 4) - 0.5) * len * 2 * t)
              .addScaledVector(up, (hash(seed + 5) - 0.5) * len * 1.7 * t)
              .addScaledVector(axis, (hash(seed + 6) - 0.5) * len * t)
            sparkEnd.lerpVectors(s, b, 0.24)
            segment(sparkEnd, s, 0.45 + hash(seed + 7) * 0.55, level * (1 - life) ** 2 * 3.2, 1)
          }
        }
      }
    g.instanceCount = count
    for (const a of inputs) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, count * 3)
      a.needsUpdate = true
    }
  }
  return { mesh, update, contact }
}
