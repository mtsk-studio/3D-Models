import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { pack } from './pack.js'

// Adapted from the controls and lighting of the supplied standalone Haven viewer.
export async function start(window, raw, signal, exit, versions) {
  const { document } = window
  const matchMedia = window.matchMedia.bind(window)
  let raf, environment
  function facts() {
    const v = versions[look]
    const title = document.createElement('strong')
    title.textContent = v.name + ' · ' + v.assets + ' assets · ' + (v.bytes / 1e6).toFixed(2) + ' MB'
    $('facts').replaceChildren(
      title,
      v.triangles.toLocaleString('en-US') +
        ' triangles · ' +
        v.vertices.toLocaleString('en-US') +
        ' vertices',
      document.createElement('br'),
      'GLB 2.0 · ' + v.clips + ' clips · Free for any use',
    )
    $('save').title = 'Export Haven · ' + v.name + ' (.glb)'
  }
  const $ = (id) => document.getElementById(id),
    V = (...a) => new T.Vector3(...a),
    P = Math.PI,
    { sin, cos, abs, min, max } = Math
  const icons = {
    exit: 'M20 12H4m7-7-7 7 7 7',
    sun: 'M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
    moon: 'M19 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z',
    grid: 'M3 3h7v7H3Zm11 0h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z',
    down: 'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
    walk: 'M16 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0M5 12l2-4 5-1 5 5h3m-8-5-2 8 5 2 1 5m-8-6-2 5-4 1',
    reset: 'M4 11a8 8 0 1 1 1 6M4 4v7h7',
    help: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 3q-1 0-1 2m0 3v.1',
    full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    x: 'M6 6l12 12M18 6 6 18',
  }
  const icon = (k) => '<svg viewBox="0 0 24 24"><path d="' + icons[k] + '"/></svg>'
  document
    .querySelectorAll('[data-i]')
    .forEach((e) => e.insertAdjacentHTML('afterbegin', icon(e.dataset.i)))
  let timeout
  function note(t) {
    $('notice').textContent = t
    $('notice').hidden = false
    clearTimeout(timeout)
    timeout = setTimeout(() => ($('notice').hidden = true), 2300)
  }
  const views = {
    Overview: null,
    Living: [-0.093, 1.502, -0.707, -2.651, 0.921, 2.217],
    Kitchen: [-0.182, 1.651, 0.921, -2.813, 1.092, -2.718],
    Bedroom: [1.514, 1.516, 3.097, 3.29, 1.109, 0.094],
    Bathroom: [1.521, 1.557, -1.303, 3.348, 1.267, -3.242],
    Balcony: [0.145, 1.482, 4.693, -2.97, 1.012, 5.122],
  }
  let shade,
    renderer,
    scene,
    cam,
    controls,
    home,
    context,
    ground,
    sun,
    ambient,
    edge,
    night = false,
    look = 1,
    active = 'Overview',
    selected,
    isolated = null,
    walk = false,
    dirty = true,
    last = 0,
    yaw = 0,
    pitch = 0,
    lights = true,
    pointer,
    cursor
  const items = [],
    jointList = [],
    lamps = [],
    wear = new Map(),
    keys = new Set(),
    ray = new T.Raycaster()
  const canvas = $('scene')
  function size() {
    renderer.setPixelRatio(
      Math.min(
        window.devicePixelRatio,
        1.8,
        Math.sqrt(2510000 / (window.innerWidth * window.innerHeight)),
      ),
    )
    renderer.setSize(window.innerWidth, window.innerHeight, false)
    cam.aspect = window.innerWidth / window.innerHeight
    cam.updateProjectionMatrix()
    dirty = true
  }
  function lighting() {
    const dark = night,
      inside = walk && !isolated
    document.body.classList.toggle('dark', dark || inside)
    $('night').innerHTML =
      icon(dark ? 'moon' : 'sun') + '<span class="mode">' + (dark ? 'Night' : 'Day') + '</span>'
    $('night').setAttribute('aria-pressed', String(dark))
    $('night').title = 'Switch to ' + (dark ? 'day' : 'night')
    scene.background = new T.Color(inside ? (dark ? 0x162742 : 0xcbe2e7) : dark ? 0x233039 : 0xeae7df)
    ground.material.color.set(dark ? 0x08131d : 0x342410)
    sun.position.set(inside ? -3.09 : 4.8, inside ? 4.31 : 9, inside ? 10.23 : 7.88)
    sun.color.set(dark ? 0xb9d2ff : 0xffe0ac)
    sun.intensity = dark ? 0.19 : inside ? 3.57 : 2.68
    edge.intensity = dark ? 0.22 : inside ? 0.781 : 0.59
    ambient.intensity = dark ? 0.558 : inside ? 1.13 : 0.997
    scene.environmentIntensity = dark ? 0.197 : inside ? 0.557 : 0.491
    renderer.toneMappingExposure = dark ? 1.15 : inside ? 1.18 : 1.006
    for (let [m, src] of wear) {
      m.map = look >= 2 ? src.old || src.base : src.base
      m.color.copy(src.col).multiplyScalar(look === 3 ? 0.53 : look === 2 ? 0.779 : 1)
      if (look >= 2) m.color.multiply(new T.Color(0xfff2e2))
      if (m.name === 'glow') m.emissiveIntensity = lights ? (dark ? 3.99 : 1.036) : 0
      m.needsUpdate = true
    }
    context.visible = inside
    scene.fog = inside ? new T.Fog(scene.background, 7, 36) : null
    for (let [q, l] of lamps) {
      l.intensity =
        lights && !q.off && (q.visible || q.userData.hang)
          ? q.userData.light.power * (dark ? 1.82 : 0.328)
          : 0
    }
    renderer.shadowMap.needsUpdate = true
    dirty = true
  }
  function isActive(o) {
    let s = o.userData.state
    return !s || s === look || (s === 2 && look === 3)
  }
  function visibility() {
    let ov = !isolated && !walk
    for (let a of items) {
      const t = a.userData
      a.visible = isolated ? a === isolated : isActive(a)
      if (
        !isolated &&
        ov &&
        (t.cut === 'roof' ||
          t.cut === 'south' ||
          t.cut === 'east' ||
          t.hang ||
          (t.cut === 'partition' && a.name.includes('lintel')))
      )
        a.visible = false
      if (!isolated && !ov && t.cut === 'roof' && t.label !== 'Ceiling') a.visible = true
    }
    ground.visible = ov
    shade.visible = !isolated
    for (let o of shade.children) if (o.position.y < 0) o.visible = ov
    $('back').hidden = !isolated
    $('walk').hidden = !!isolated
    $('walk').classList.toggle('on', walk)
    $('walk').innerHTML = icon('walk') + (walk ? 'Exit' : 'Walk')
    $('hint').textContent = isolated
      ? 'Drag to rotate  ·  Scroll to zoom'
      : walk
        ? 'Drag to look  ·  WASD to move  ·  Select an object'
        : 'Drag to orbit  ·  Scroll to zoom  ·  Select an object'
    $('pad').hidden = !walk || (!matchMedia('(pointer: coarse)').matches && window.innerWidth > 760)
    for (let b of $('views').children)
      b.setAttribute('aria-pressed', String(!isolated && active === b.textContent))
    lighting()
  }
  function lookAt() {
    cam.lookAt(
      cam.position
        .clone()
        .add(V(Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch), Math.cos(pitch) * Math.sin(yaw))),
    )
  }
  function frame(center, w, h, d, dir) {
    cam.near = isolated ? 0.006 : 0.36
    cam.fov = 28
    let ax = V(0, 1, 0).cross(dir).normalize(),
      ay = dir.clone().cross(ax).normalize()
    let dist = 0
    for (let i of [-1, 1])
      for (let j of [-1, 1])
        for (let k of [-1, 1]) {
          let v = V((i * w) / 2, (j * h) / 2, (k * d) / 2)
          let halfX = cam.aspect * 0.895,
            halfY = window.innerWidth > 940 ? 0.837 : window.innerWidth < 600 ? 0.643 : 0.583
          dist = max(
            dist,
            v.dot(dir) +
              max(abs(ax.dot(v)) / halfX, abs(ay.dot(v)) / halfY) / Math.tan((cam.fov * P) / 360),
          )
        }
    controls.enabled = true
    controls.enableDamping = false
    controls.target.copy(center)
    cam.position.copy(center).addScaledVector(dir, dist)
    controls.minDistance = max(0.041, dist * 0.035)
    controls.maxDistance = dist * 3.6
    controls.maxPolarAngle = isolated ? P : P * 0.482
    controls.update()
    controls.enableDamping = true
  }
  function view(k, keep = false) {
    $('query').value = ''
    if (!keep) closePanel()
    isolated = null
    selected = null
    active = k
    $('specific').hidden = true
    keys.clear()
    pointer = null
    controls.enabled = false
    walk = !!views[k]
    if (walk) {
      const [x, y, z, u, v, w] = views[k]
      cam.near = 0.03
      cam.fov = cam.aspect < 0.8 ? 88 : 68
      cam.position.set(x, y, z)
      yaw = Math.atan2(w - z, u - x)
      pitch = Math.atan2(v - y, Math.hypot(w - z, u - x))
      lookAt()
    } else frame(V(0, 0.534, 0.1), 11.3, 3.38, 10.41, V(0.486, 1.249, 1.081).normalize())
    cam.updateProjectionMatrix()
    visibility()
  }
  function closePanel() {
    $('panel').hidden = true
    $('library').setAttribute('aria-pressed', 'false')
  }
  const aliases = {
    'Tall refrigerator': 'fridge freezer',
    'OLED television': 'tv',
    'Dune sectional': 'sofa couch',
    'Induction hob': 'stove cooktop',
    'Water closet': 'toilet',
    'Laundry washer': 'washing machine',
    'Kitchen tap': 'faucet',
    'Basin tap': 'faucet',
  }
  const interactive = new Set()
  function list() {
    const query = $('query').value.toLowerCase().trim()
    $('list').replaceChildren()
    let found = 0
    for (let room of ['Living', 'Kitchen', 'Dining', 'Bedroom', 'Bathroom', 'Balcony', 'Structure']) {
      let entries = items.filter(
        (o) =>
          o.userData.room === room &&
          isActive(o) &&
          (!$('interactive').checked || interactive.has(o)) &&
          [room, o.userData.label, o.userData.id, o.userData.kind, aliases[o.userData.label]]
            .join(' ')
            .toLowerCase()
            .includes(query),
      )
      if (!entries.length) continue
      const caption = document.createElement('div')
      caption.className = 'cap'
      caption.textContent = room + '  /  ' + entries.length
      $('list').append(caption)
      for (let a of entries) {
        const btn = document.createElement('button')
        btn.textContent = a.userData.label
        let tag = document.createElement('span')
        tag.textContent = a.userData.id
        btn.append(tag)
        if (a === selected) btn.classList.add('chosen')
        btn.onclick = () => select(a, null, true)
        $('list').append(btn)
        found++
      }
    }
    if (!found) $('list').textContent = 'No matching assets in this condition.'
  }
  function library() {
    $('notice').hidden = true
    list()
    $('panel').hidden = false
    $('library').setAttribute('aria-pressed', 'true')
  }
  function ops() {
    const q = selected
    if (!q) return
    let t = q.userData
    $('ops').replaceChildren()
    function add(name, on, fn) {
      let b = document.createElement('button')
      b.textContent = name
      b.classList.toggle('on', on)
      b.onclick = () => {
        fn()
        ops()
        dirty = true
      }
      $('ops').append(b)
    }
    if (t.light)
      add(q.off ? 'Lamp on' : 'Lamp off', !q.off, () => {
        q.off = !q.off
        let l = lamps.find((e) => e[0] === q)
        if (l) l[1].intensity = q.off ? 0 : t.light.power * (night ? 1.8 : 0.65)
        q.traverse((m) => {
          if (m.isMesh && m.material.name === 'glow') m.visible = !q.off
        })
      })
    if (t.screen) {
      let a = q.getObjectByName('TV_Display')
      add(a.visible ? 'TV off' : 'TV on', a.visible, () => (a.visible = !a.visible))
    }
    if (t.hob)
      add('Heat', !!q.heat, () => {
        q.heat = !q.heat
        q.traverse((o) => {
          if (o.isMesh && o.material.name === 'plain') {
            if (!o.custom) {
              const source = wear.get(o.material)
              o.material = o.material.clone()
              if (source) wear.set(o.material, source)
              o.custom = true
            }
            o.material.emissive.set(q.heat ? 0xff3513 : 0x000000)
          }
        })
      })
    q.traverse((o) => {
      let j = o.userData.joint
      if (j) add(j.name, !!o.target, () => toggle(o))
    })
    $('solo').textContent = isolated ? 'Return' : 'Isolate'
  }
  function toggle(o) {
    o.target = o.target ? 0 : 1
    if (o.parent.userData.switch) {
      lights = !lights
      lighting()
    }
    if (o.userData.joint.type === 'flow') o.visible = true
    dirty = true
  }
  function select(o, hit = null, fromList = false) {
    let iso = !!isolated
    if (iso && isolated !== o) isolated = null
    selected = o
    if (hit?.userData.joint) toggle(hit)
    else if (hit && !o.userData.hob && !o.userData.light && !o.userData.screen) {
      let a = o.children.filter((x) => x.userData.joint)
      if (a.length === 1) toggle(a[0])
    }
    $('specific').hidden = false
    const t = o.userData
    $('category').textContent = t.room + ' / ' + t.kind + ' / ' + t.id
    $('title').textContent = t.label
    let size = new T.Box3().setFromObject(o).getSize(V())
    $('size').textContent =
      size
        .toArray()
        .map((v) => v.toFixed(2))
        .join(' × ') + ' m'
    if (!fromList) {
      $('query').value = ''
      if (!interactive.has(o)) $('interactive').checked = false
    }
    library()
    ops()
    let btn = $('list').querySelector('.chosen')
    if (btn) $('list').scrollTop = btn.offsetTop - $('list').offsetTop - 42
    if (iso && isolated !== o) solo()
  }
  function solo() {
    if (isolated) {
      view(active)
      return
    }
    let a = selected
    if (!a) return
    isolated = a
    walk = false
    let b = new T.Box3().setFromObject(a),
      s = b.getSize(V())
    let dir = V(0.667, 0.451, 1).applyQuaternion(a.quaternion).normalize()
    frame(b.getCenter(V()), s.x, s.y, s.z, dir)
    cam.updateProjectionMatrix()
    visibility()
    ops()
    closePanel()
  }
  function save(id = '') {
    const data = pack(raw, id, look)
    const name = (id ? selected.name : 'Haven') + '-' + $('style').value + '.glb'
    let a = document.createElement('a')
    a.download = name
    a.href = URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' }))
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 40000)
    note('Saved ' + name)
  }
  function controlsUI() {
    for (const o of items) {
      const { light, hob, screen } = o.userData
      if (light || hob || screen) interactive.add(o)
      o.traverse((child) => {
        if (child.userData.joint) interactive.add(o)
      })
    }
    facts()
    $('exit').onclick = exit
    $('share').onclick = async () => {
      const url = new URL(location.href)
      url.search = ''
      try {
        await navigator.clipboard.writeText(url.href)
        note('Apartment link copied')
      } catch {
        window.prompt('Copy apartment link', url.href)
      }
    }
    for (let k of Object.keys(views)) {
      let a = document.createElement('button')
      a.textContent = k
      a.onclick = () => view(k)
      $('views').append(a)
    }
    $('night').onclick = () => {
      night = !night
      lighting()
    }
    $('walk').onclick = () => view(walk ? 'Overview' : 'Living')
    $('back').onclick = () => view(active)
    $('save').onclick = () => save()
    $('piece').onclick = () => save(selected.userData.id)
    $('solo').onclick = solo
    $('shot').onclick = async () => {
      if (!selected) return
      if (!isolated) solo()
      const t = scene.background,
        alias = selected.name
      scene.background = null
      renderer.setClearColor(0x000000, 0)
      renderer.render(scene, cam)
      let url = canvas.toDataURL('image/png')
      scene.background = t
      dirty = true
      let link = document.createElement('a')
      link.href = url
      link.download = alias + '.png'
      link.click()
    }
    $('style').onchange = () => {
      look = $('style').selectedIndex
      facts()
      view(active)
      note($('style').value + '  ·  ' + items.filter(isActive).length + ' assets')
    }
    $('reset').onclick = () => {
      jointsReset()
      view('Overview')
    }
    $('help').onclick = () => ($('pop').hidden = !$('pop').hidden)
    $('ok').onclick = () => ($('pop').hidden = true)
    $('full').onclick = () =>
      document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen().catch(() => {})
    if (!document.fullscreenEnabled) $('full').hidden = true
    $('library').onclick = () => {
      if ($('panel').hidden) library()
      else closePanel()
    }
    $('close').onclick = closePanel
    $('query').oninput = list
    $('interactive').onchange = list
    window.onresize = () => {
      size()
      if (!$('panel').hidden) return
      if (isolated) {
        isolated = null
        solo()
      } else if (!walk) view(active)
    }
    window.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (document.body.classList.contains('hide')) document.body.classList.remove('hide')
        else if (!$('pop').hidden) $('pop').hidden = true
        else if (!$('panel').hidden) closePanel()
        else if (walk || isolated) view('Overview')
        else exit()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.matches('input,select')) return
      if (e.code === 'KeyH' && !e.repeat) document.body.classList.toggle('hide')
      keys.add(e.code)
    }
    window.onkeyup = (e) => keys.delete(e.code)
    window.onblur = () => keys.clear()
    document.querySelectorAll('[data-k]').forEach((b) => {
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId)
        keys.add(b.dataset.k)
      }
      b.onlostpointercapture = b.onpointerup = () => keys.delete(b.dataset.k)
    })
    canvas.addEventListener('pointerdown', (e) => {
      pointer = [e.clientX, e.clientY]
      cursor = pointer
      if (walk) canvas.setPointerCapture(e.pointerId)
    })
    canvas.addEventListener('pointermove', (e) => {
      if (walk && pointer) {
        yaw -= (e.clientX - cursor[0]) * 0.0047
        pitch = T.MathUtils.clamp(pitch + (e.clientY - cursor[1]) * 0.0047, -1.42, 1.42)
        cursor = [e.clientX, e.clientY]
        lookAt()
        dirty = true
      }
    })
    canvas.addEventListener('pointercancel', () => (pointer = null))
    canvas.addEventListener('pointerup', (e) => {
      const orig = pointer
      pointer = null
      if (!orig || e.button !== 0 || Math.hypot(orig[0] - e.clientX, orig[1] - e.clientY) > 5) return
      ray.setFromCamera(
        new T.Vector2((e.clientX * 2) / window.innerWidth - 1, 1 - (e.clientY * 2) / window.innerHeight),
        cam,
      )
      for (let { object: o } of ray.intersectObjects(home.children, true)) {
        let a = o,
          joint,
          visible = true
        while (a !== home) {
          if (a.userData.joint) joint = a
          visible &&= a.visible
          if (a.parent === home) break
          a = a.parent
        }
        if (!visible) continue
        if (a.userData.kind === 'Shell' && !isolated) {
          closePanel()
          break
        }
        select(a, joint || o)
        return
      }
    })
  }
  function jointsReset() {
    for (let j of jointList) {
      j.target = 0
      j.f = 0
      j.moving = false
      pose(j)
    }
    for (let a of items) {
      a.off = false
      a.traverse((o) => {
        if (o.userData.tv || o.material?.name === 'glow') o.visible = true
        if (a.heat && o.material?.name === 'plain') o.material.emissive.set(0)
      })
      a.heat = false
    }
    lights = true
  }
  function pose(o) {
    let j = o.userData.joint,
      t = o.f || 0,
      k = t * t * (3 - 2 * t)
    if (j.type === 'flow') {
      o.scale.y = max(0.0001, k)
      o.visible = t > 0.002
    } else if (j.type === 'slide') o.position[j.axis] = j.rest + k * j.amount
    else if (j.type === 'spin') o.rotation[j.axis] = t
    else o.rotation[j.axis] = j.rest + k * j.amount
  }
  function clear(x, z) {
    if (x < -5.3 || x > 5.3 || z < -4.061 || z > (x < 0.91 ? 5.701 : 4.077)) return false
    if (abs(x - 1.05) < 0.197 && abs(z - 0.073) > 0.348 && abs(z + 1.91) > 0.352) return false
    if (x > 1 && abs(z + 0.93) < 0.197) return false
    if (abs(z - 4.25) < 0.119 && !(x > -0.324 && x < 0.815)) return false
    for (let a of items) {
      const b = a.userData.bounds
      if (!b || !a.visible) continue
      let dx = x - a.position.x,
        dz = z - a.position.z,
        h = a.rotation.y
      if (
        abs(dx * cos(h) - dz * sin(h)) < b[0] / 2 + 0.097 &&
        abs(dx * sin(h) + dz * cos(h)) < b[1] / 2 + 0.097
      )
        return false
    }
    return true
  }
  function tick(ms) {
    let dt = min(0.082, max(0, (ms - last) * 0.001))
    last = ms
    if (walk) {
      const f =
          +(keys.has('KeyW') || keys.has('ArrowUp')) - +(keys.has('KeyS') || keys.has('ArrowDown')),
        r = +(keys.has('KeyD') || keys.has('ArrowRight')) - +(keys.has('KeyA') || keys.has('ArrowLeft'))
      if (f || r) {
        let step = (dt * (keys.has('ShiftLeft') ? 3.02 : 1.54)) / Math.hypot(f, r),
          p = cam.position
        let dx = step * (f * cos(yaw) - r * sin(yaw)),
          dz = step * (f * sin(yaw) + r * cos(yaw))
        for (let i = 0; i < 4; i++) {
          if (clear(p.x + dx / 4, p.z)) p.x += dx / 4
          if (clear(p.x, p.z + dz / 4)) p.z += dz / 4
        }
        for (let o of jointList) {
          if (
            ['Bathroom door', 'Bedroom door', 'Sliding terrace doors'].includes(
              o.parent.userData.label,
            ) &&
            Math.hypot(o.parent.position.x - p.x, o.parent.position.z - p.z) < 0.994
          )
            o.target = 1
        }
        if (Math.abs(p.z - 4.25) < 0.91 && p.x < 0.9 && p.x > -0.58) {
          let sl = jointList.find((o) => o.userData.joint.name === 'Slide panel')
          if (sl) sl.target = 1
        }
        lookAt()
        dirty = true
      }
    } else controls.update()
    for (let o of jointList) {
      let a = o.userData.joint,
        n = o.target || 0
      if (a.type === 'spin') {
        if (!n) continue
        o.f = (o.f + dt * (o.name.includes('Fan') ? 3.82 : 6.69)) % (P * 2)
      } else if (n !== o.f) {
        o.f += T.MathUtils.clamp(n - o.f, -dt * 1.39, dt * 1.39)
        if (n === o.f) renderer.shadowMap.needsUpdate = true
      } else continue
      pose(o)
      dirty = true
    }
    if (dirty) {
      renderer.render(scene, cam)
      dirty = false
      if (!$('status').hidden) {
        $('status').hidden = true
        document.body.dataset.ready = '1'
      }
    }
    raf = window.requestAnimationFrame(tick)
  }
  function distant() {
    let ctx = new T.Group()
    scene.add(ctx)
    const M = new T.Matrix4(),
      C = new T.Color(),
      b = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial({ roughness: 1 }), 150)
    for (let i = 0; i < 150; i++) {
      let h = 1 + Math.abs(sin(i * 42.568)) * 11
      M.makeScale(3 + abs(cos(i)) * 4, h, 3.5).setPosition(
        ((i % 30) - 15) * 4.623,
        h * 0.5 - 8.6,
        19 + ((i / 30) | 0) * 6,
      )
      b.setMatrixAt(i, M)
      b.setColorAt(i, C.set([0xb4bcb6, 0xcccac1, 0x93a7a9, 0xccc1ad][i % 4]))
    }
    ctx.add(b)
    const windows = new T.InstancedMesh(
      new T.BoxGeometry(),
      new T.MeshStandardMaterial({ roughness: 0.72 }),
      30 * 6 * 5,
    )
    let idx = 0
    const X = new T.Matrix4(),
      p0 = V(),
      s0 = V(),
      qq = new T.Quaternion()
    for (let j = 0; j < 30; j++) {
      b.getMatrixAt(j, X)
      X.decompose(p0, qq, s0)
      for (let v = 0; v < 6; v++)
        for (let k = 0; k < 5; k++) {
          const y = p0.y + s0.y * 0.5 - 0.83 - v * 1.689
          M.makeScale(s0.x * 0.112, 1.04, 0.115).setPosition(
            p0.x + (k - 2) * s0.x * 0.19,
            y,
            p0.z - 1.736,
          )
          windows.setMatrixAt(idx, M)
          windows.setColorAt(
            idx,
            C.set([0x435b68, 0xb1b3a8, 0x83939b, 0xd8c49a][(k * 7 + j * 3 + v) % 4]),
          )
          idx++
        }
    }
    ctx.add(windows)
    const trees = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
      123,
    )
    for (let i = 0; i < 123; i++) {
      M.makeScale(1.19 + 0.63 * sin(i * 3), 1.1 + 0.47 * sin(i), 2.11).setPosition(
        sin(i * 27) * 31,
        -1.46 + 0.73 * sin(i * 61.2),
        11 + 3.8 * cos(i * 3.993),
      )
      trees.setMatrixAt(i, M)
      trees.setColorAt(i, C.set([0x415841, 0x586d40, 0x77834e, 0x38584b][i % 4]))
    }
    ctx.add(trees)
    let land = new T.Mesh(new T.PlaneGeometry(270, 270), new T.MeshStandardMaterial({ color: 0x788270 }))
    land.rotation.x = -P / 2
    land.position.y = -7.91
    ctx.add(land)
    return ctx
  }

  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timeout)
      if (raf) window.cancelAnimationFrame(raf)
      controls?.dispose()
      environment?.dispose()
      sun?.shadow.dispose()
      const resources = new Set()
      scene?.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
        if (o.geometry) resources.add(o.geometry)
        if (o.material) {
          resources.add(o.material)
          for (const t of Object.values(o.material)) if (t?.isTexture) resources.add(t)
        }
      })
      for (const { base, old } of wear.values()) {
        if (base) resources.add(base)
        if (old) resources.add(old)
      }
      for (const resource of resources) resource.dispose()
      renderer?.dispose()
      renderer?.forceContextLoss()
      raw = null
    },
    { once: true },
  )
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: true,
  })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = true
  renderer.toneMapping = T.ACESFilmicToneMapping
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(37, 1, 0.018, 240)
  size()
  controls = new OrbitControls(cam, canvas)
  controls.enableDamping = true
  controls.addEventListener('change', () => (dirty = true))
  const g = await new GLTFLoader().parseAsync(raw, '')
  signal.throwIfAborted()
  home = g.scene
  scene.add(home)
  items.push(...home.children)
  let jobs = []
  home.traverse((o) => {
    if (o.userData.joint) {
      jointList.push(o)
      o.f = 0
      pose(o)
    }
    if (!o.isMesh) return
    o.castShadow =
      !o.material.transparent &&
      o.userData.label !== 'Ceiling' &&
      !o.name.includes('Ceiling') &&
      !o.parent?.name.includes('Ceiling')
    o.receiveShadow = true
    const m = o.material
    if (!wear.has(m)) {
      if (m.map) m.map.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)
      let a = { base: m.map, col: m.color.clone() }
      wear.set(m, a)
      const id = m.userData.worn
      if (id != null)
        jobs.push(
          g.parser.getDependency('texture', id).then((t) => {
            if (!t) return
            t.colorSpace = T.SRGBColorSpace
            t.anisotropy = 4
            a.old = t
          }),
        )
    }
  })
  await Promise.all(jobs)
  signal.throwIfAborted()
  sun = new T.DirectionalLight(0xffe1b8, 2.71)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 7.75, bottom: -7.75, near: 0.1, far: 33 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.012
  sun.shadow.bias = -0.00014
  ambient = new T.HemisphereLight(0xf8fdff, 0xdfbb96, 1.44)
  edge = new T.DirectionalLight(0xffeece, 0.9)
  edge.position.set(-7, 9, -4)
  scene.add(sun, ambient, edge)
  let pm = new T.PMREMGenerator(renderer),
    env = new RoomEnvironment()
  environment = pm.fromScene(env, 0.04)
  scene.environment = environment.texture
  pm.dispose()
  env.dispose()
  ground = new T.Mesh(new T.PlaneGeometry(165, 165), new T.ShadowMaterial({ opacity: 0.225 }))
  ground.material.color.set(0x382616)
  ground.rotation.x = -P / 2
  ground.position.y = -0.339
  ground.receiveShadow = true
  scene.add(ground)
  context = distant()
  shade = new T.Group()
  scene.add(shade)
  let texture = document.createElement('canvas')
  texture.width = texture.height = 128
  let c = texture.getContext('2d'),
    rad = c.createRadialGradient(64, 64, 0, 64, 64, 64)
  rad.addColorStop(0, 'rgba(255,255,255,.61)')
  rad.addColorStop(0.5, 'rgba(255,255,255,.52)')
  rad.addColorStop(0.82, 'rgba(255,255,255,.21)')
  rad.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = rad
  c.fillRect(0, 0, 128, 128)
  const plane = new T.PlaneGeometry(1, 1),
    mat = new T.MeshBasicMaterial({
      map: new T.CanvasTexture(texture),
      transparent: true,
      color: 0x261609,
      opacity: 0.63,
      depthWrite: false,
    })
  function contact(x, y, z, w, d, r, m = mat) {
    const shadow = new T.Mesh(plane, m)
    shadow.position.set(x, y, z)
    shadow.rotation.set(-Math.PI / 2, r, 0, 'YXZ')
    shadow.scale.set(w, d, 1)
    shade.add(shadow)
  }
  for (let a of items) {
    let b = a.userData.bounds
    if (!b || a.userData.state || a.position.y > 0.12) continue
    let { x, z } = a.position
    let h = z > 4 ? 0.005 : 0.032
    contact(x, h, z, b[0] * 1.43, b[1] * 1.429, a.rotation.y)
  }
  let platform = mat.clone()
  platform.opacity = 0.45
  for (let j = 0; j < 4; j++) contact(-4 + j * 2.66, -0.338, 0.074, 6.579, 13.679, 0, platform)
  contact(-2.31, -0.338, 4.951, 10.293, 4.03, 0, platform)

  for (let o of items)
    if (o.userData.light) {
      const a = o.userData.light,
        l = new T.PointLight(0xffb061, a.power, a.reach, 1.52)
      l.position.copy(o.localToWorld(V(a.x, a.y, a.z)))
      scene.add(l)
      lamps.push([o, l])
    }
  controlsUI()
  view('Overview')
  tick(0)
}
