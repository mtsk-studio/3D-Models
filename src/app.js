import { loadWheels } from './wheel/transfer.js'
import { fetchModel, transferSize } from './download.js'
import { trackLoading, paint } from './loading.js'
import './logo.js'
import {
  createElement,
  ArrowUpRight,
  ArrowDownWideNarrow,
  Armchair,
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  LampDesk,
  LayoutGrid,
  Link2,
  List,
  Maximize,
  Minimize,
  Minus,
  Monitor,
  Pause,
  Plane,
  Play,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  Ship,
  Sword,
  X,
} from 'lucide'

const icons = {
  ArrowUpRight,
  ArrowDownWideNarrow,
  Armchair,
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  LampDesk,
  LayoutGrid,
  Link2,
  List,
  Maximize,
  Minimize,
  Minus,
  Monitor,
  Pause,
  Plane,
  Play,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  SlidersHorizontal,
  Ship,
  Sword,
  X,
}
const icon = (name, size = 18) =>
  createElement(icons[name], { width: size, height: size, 'aria-hidden': 'true', 'stroke-width': 1.85 })
const $ = (s) => document.querySelector(s)

const all = (s) => [...document.querySelectorAll(s)]
all('[data-icon]').forEach((i) => i.replaceWith(icon(i.dataset.icon)))

const file = (m) => './glb/' + m.id + '.glb?v=' + m.version
const downloadPath = (m) =>
  m.rig === 'last-orbit'
    ? './interactive/last-orbit-offline.html?v=' + m.version + '-' + m.viewerVersion
    : file(m)
const downloadName = (m) => (m.rig === 'last-orbit' ? 'Last Orbit.html' : m.filename)
const image = (m) => './previews/' + m.id + '.webp?v=' + (m.previewVersion || m.version)
const bytes = (m) =>
  m.bytes < 1e6 ? Math.round(m.bytes / 1000) + ' KB' : (m.bytes / 1e6).toFixed(2) + ' MB'
const count = (v) => v.toLocaleString('en-US')
const gallery = $('#gallery'),
  model = $('#model'),
  about = $('#about'),
  search = $('#search'),
  sort = $('#sort')
const allModels = 'All models'
let category = allModels,
  results = [],
  sequence = [],
  current,
  session,
  pending,
  revision = 0,
  timer
let catalog = JSON.parse($('#initial-catalog').textContent)
const symbols = {
  'All models': 'Layers',
  Aviation: 'Plane',
  Characters: 'Bot',
  Electronics: 'Monitor',
  Fantasy: 'Sword',
  Furniture: 'Armchair',
  Lighting: 'LampDesk',
  Vehicles: 'Ship',
}
function renderCategories() {
  const categories = [allModels, ...new Set(catalog.map((m) => m.category).sort())]
  if (!categories.includes(category)) category = allModels
  $('#categories').replaceChildren()
  for (const name of categories) {
    const btn = document.createElement('button')
    btn.append(icon(Object.hasOwn(symbols, name) ? symbols[name] : 'Box', 17), name)
    btn.dataset.name = name
    btn.onclick = () => {
      category = name
      render()
    }
    $('#categories').append(btn)
  }
}
const cardLabels = {
  'last-orbit': '4 states',
  'chiron-wheel': 'Brake test',
  kestrel: 'Flight mode',
  'port-azura': 'City builder',
  grip: '20 clips',
  nightshift: 'Walk in',
  nocturne: 'Brew coffee',
  ascend: '2–61 stops',
  titan: 'Drive mode',
  haven: '4 versions',
}
const immersiveRigs = ['last-orbit', 'ascend', 'nightshift', 'nocturne', 'grip', 'port-azura']
function card(m, i) {
  const article = document.createElement('article')
  const open = document.createElement('a')
  open.className = 'card'
  open.href = '#/' + m.id
  open.setAttribute('aria-label', 'View ' + m.name + ' in 3D')
  const thumb = document.createElement('div')
  thumb.className = 'thumb'
  thumb.style.backgroundColor = m.background
  const img = new Image()
  img.alt = ''
  img.decoding = 'async'
  if (!i && !location.hash) img.fetchPriority = 'high'
  img.loading = i < 3 ? 'eager' : 'lazy'
  if (location.hash && catalog.some((item) => '#/' + item.id === location.hash))
    img.dataset.preview = image(m)
  else img.src = image(m)
  const badge = document.createElement('span')
  badge.className = 'orbit'
  badge.innerHTML =
    '<svg width="19" height="16" viewBox="0 0 22 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.5 13C18 12.5 21 10.9 21 8.6 21 6 16.5 4 11 4S1 6 1 8.6C1 11 4.4 12.8 10 13"/><path d="m7 10 3.1 3L7 16"/></svg>360°'
  thumb.append(img, badge)
  const caption = document.createElement('div')
  caption.className = 'caption'
  const title = document.createElement('h2')
  title.textContent = m.name
  const meta = document.createElement('p')
  for (const label of [
    m.category,
    m.rear ? 'Front & rear' : (cardLabels[m.rig] ?? 'GLB'),
    m.rear ? '2 GLBs' : bytes(m.offlineBytes ? { bytes: m.offlineBytes } : m),
  ]) {
    const part = document.createElement('span')
    part.textContent = label
    meta.append(part)
  }
  caption.append(title, meta)
  if (m.rig) {
    const azura = m.rig === 'port-azura'
    open.setAttribute(
      'aria-label',
      azura ? 'Customize Port Azura in 3D' : 'View ' + m.name + ' in 3D with rig controls',
    )
    const tag = document.createElement('span')
    tag.className = 'rig-tag'
    tag.append(
      icon('SlidersHorizontal', 14),
      azura ? 'Customize city' : m.rig === 'chiron-wheel' ? 'Test wheel' : 'Rig controls',
    )
    thumb.append(tag)
    caption.append(tag.cloneNode(true))
  }
  open.append(thumb, caption)
  open.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    sequence = results
    history.pushState({ gallery: true }, '', open.href)
    route()
  })
  const download = document.createElement('a')
  download.className = 'icon save'
  download.href = downloadPath(m)
  download.download = downloadName(m)
  download.title = 'Download ' + m.name + ' (.glb)'
  if (m.rig === 'chiron-wheel')
    download.title = 'Download Chiron front wheel (.glb) · Open viewer for rear'
  if (m.rig === 'haven') download.title = 'Download Haven · Occupied (.glb)'
  if (m.rig === 'port-azura') download.title = 'Download Port Azura · Default island (.glb)'
  if (m.rig === 'grip') download.title = 'Download GRIP · Default pair with 20 clips (.glb)'
  if (m.rig === 'last-orbit')
    download.title = 'Download Last Orbit with sound, lightning and GLB (offline HTML)'
  download.setAttribute('aria-label', download.title)
  download.append(icon('Download', 19))
  article.append(open, download)
  return article
}
function render() {
  const q = search.value.trim().toLowerCase().split(/\s+/)
  results = catalog.filter(
    (m) =>
      (category === allModels || m.category === category) &&
      q.every((t) =>
        (
          m.name +
          ' ' +
          m.category +
          ' ' +
          m.description +
          ' ' +
          m.filename +
          ' GLB' +
          (m.rig ? ' rigged rig controls interactive special' : '') +
          (m.rig === 'ascend'
            ? ' elevator lift hall cabin floors ride building basement customizable shaft'
            : '') +
          (m.rig === 'chiron-wheel'
            ? ' wheel tire tyre hypercar brake test rpm michelin automotive car rim'
            : '') +
          (m.rig === 'kestrel'
            ? ' xf29a airplane aircraft pilot plane flying simulator runway mouse '
            : '') +
          (m.rig === 'titan'
            ? ' industrial forklift truck warehouse pallet driving simulator equipment cab'
            : '') +
          (m.rig === 'aegis' ? ' pilot hatch cockpit' : '') +
          (m.rig === 'haven'
            ? ' apartment interior home bedroom walk clean occupied abandoned aftermath'
            : '') +
          (m.rig === 'koyo' ? ' koyo temple japan autumn petals shoji bell' : '') +
          (m.rig === 'midnight' ? ' train engine railway railroad headlamp chimney track 407' : '') +
          (m.rig === 'resolute' ? ' battleship navy ship bb71 aircraft cockpit bridge interior' : '') +
          (m.rig === 'pip' ? ' pip01 robot character wave walk blink wink scan' : '')
        )
          .toLowerCase()
          .includes(t),
      ),
  )
  const fn = {
    name: (a, b) => a.name.localeCompare(b.name),
    size: (a, b) => a.bytes - b.bytes,
    tris: (a, b) => a.triangles - b.triangles,
  }[sort.value]
  if (fn) results.sort(fn)
  $('#sort-label').textContent = sort.selectedOptions[0].textContent
  all('#categories button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.name === category))
  $('#empty').hidden = !!results.length
  $('#result-count').textContent = results.length + ' models found'
  gallery.replaceChildren(...results.map(card))
}
$('#clear').onclick = () => {
  category = allModels
  search.value = ''
  render()
  search.focus()
}
search.oninput = render
sort.onchange = render
all('[data-layout]').forEach(
  (btn) =>
    (btn.onclick = () => {
      gallery.classList.toggle('list', btn.dataset.layout === 'list')
      all('[data-layout]').forEach((b) => b.setAttribute('aria-pressed', b === btn))
    }),
)
$('#about-open').onclick = $('#usage').onclick = () => about.showModal()
$('#about .close').onclick = () => about.close()
function expand(active) {
  model.classList.toggle('expanded', active)
  const btn = $('#expand')
  btn.title = active ? 'Exit expanded view' : 'Expand viewer'
  btn.setAttribute('aria-label', btn.title)
  btn.replaceChildren(icon(active ? 'Minimize' : 'Maximize'))
}
$('#expand').onclick = () => expand(!model.classList.contains('expanded'))
function showRig() {
  expand(false)
  const panel = $('#rig-panel')
  const tabs = panel.querySelectorAll('#rig-tabs button')
  if (tabs.length && tabs[tabs.length - 1].getAttribute('aria-pressed') === 'true') tabs[0].click()
  panel.focus({ preventScroll: true })
  const details = $('.details')
  if (panel.getBoundingClientRect().bottom > details.getBoundingClientRect().bottom || details.scrollTop)
    details.scrollTop += panel.getBoundingClientRect().top - details.getBoundingClientRect().top - 12
}
$('#show-rig').onclick = showRig
function closeModel() {
  if (model.classList.contains('expanded')) {
    expand(false)
    return
  }
  if (history.state?.gallery) history.back()
  else {
    history.replaceState(null, '', location.pathname + location.search)
    route()
  }
}
$('#model .close').onclick = closeModel
model.oncancel = (e) => {
  e.preventDefault()
  closeModel()
}
for (const dialog of [about, model]) {
  dialog.onclick = (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog === about ? about.close() : closeModel()
  }
}
function step(dir) {
  const next = sequence[(sequence.indexOf(current) + dir + sequence.length) % sequence.length]
  history.replaceState(history.state, '', '#/' + next.id)
  route()
}
$('#next').onclick = () => step(1)
$('#prev').onclick = () => step(-1)
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || about.open) return
  if (!model.open && e.key === '/' && document.activeElement !== search) {
    e.preventDefault()
    search.focus()
  }
  if (
    model.open &&
    !document.activeElement.matches('canvas,input,select,textarea') &&
    ['ArrowLeft', 'ArrowRight'].includes(e.key)
  )
    step(e.key === 'ArrowLeft' ? -1 : 1)
})
function setRotation(active) {
  $('#rotate').setAttribute('aria-pressed', active)
  $('#rotate').replaceChildren(icon(active ? 'Pause' : 'Play'))
  session?.spin(active)
}
$('#rotate').onclick = () => setRotation($('#rotate').getAttribute('aria-pressed') !== 'true')
$('#wire').onclick = () => {
  const on = $('#wire').getAttribute('aria-pressed') !== 'true'
  $('#wire').setAttribute('aria-pressed', on)
  session?.wireframe(on)
}
$('#in').onclick = () => session?.zoom(0.81)
$('#out').onclick = () => session?.zoom(1.24)
$('#reset').onclick = () => {
  setRotation(false)
  session?.reset()
}
$('#copy').onclick = async () => {
  const original = location.href
  const clean = new URL(original)
  clean.searchParams.delete('viewer')
  const url = clean.href
  try {
    await navigator.clipboard.writeText(url)
    if (original !== location.href) return
    $('#copy').replaceChildren(icon('Check'))
    $('#copy-state').textContent = 'Link copied'
  } catch {
    $('#copy-state').textContent = url
  }
  clearTimeout(timer)
  timer = setTimeout(() => {
    $('#copy').replaceChildren(icon('Link2'))
    $('#copy-state').textContent = ''
  }, 3500)
}
function showProgress({ value, label, amount }) {
  const bar = $('#progress')
  const percent = value == null ? '' : value + '%'
  if (value == null) bar.removeAttribute('value')
  else bar.value = value
  bar.setAttribute('aria-valuetext', [label, percent, amount].filter(Boolean).join(' '))
  $('#transfer').classList.toggle('ready', value === 100)
  if ($('#preparing').textContent !== label) $('#preparing').textContent = label
  $('#loaded-bytes').hidden = !amount
  $('#loaded-bytes').textContent = amount
  $('#percent').textContent = percent
}
function details(m) {
  model.classList.toggle('has-rig', Boolean(m.rig))
  $('#rig-panel').replaceChildren()
  $('#show-rig').hidden = !m.rig
  $('#expand').hidden = ['chiron-wheel', 'haven', 'titan', 'kestrel', ...immersiveRigs].includes(m.rig)
  $('#rig-views').replaceChildren()
  $('#stats').hidden = $('#desc').hidden = false
  $('#index').textContent = sequence.indexOf(m) + 1 + ' / ' + sequence.length
  $('#prev').disabled = $('#next').disabled = sequence.length <= 1
  $('#category').replaceChildren(
    icon(Object.hasOwn(symbols, m.category) ? symbols[m.category] : 'Box', 16),
    m.category,
  )
  $('#model-title').textContent = m.name
  if (m.rig) {
    const label = document.createElement('button')
    label.className = 'rig-tag'
    label.append(icon('SlidersHorizontal', 14), 'Rig controls · ' + m.animations + ' clips')
    label.setAttribute('aria-controls', 'rig-panel')
    label.onclick = showRig
    $('#rig-panel').textContent = 'Preparing rig controls…'
    $('#category').append(label)
  }
  $('#desc').textContent = m.description
  $('#stats').replaceChildren()
  for (const [name, value, note] of [
    ['Format', 'GLB 2.0 · ' + bytes(m), count(m.bytes) + ' bytes'],
    ['Triangles', count(m.triangles), 'Triangle count across all instances in the default scene.'],
    ['Vertices', count(m.vertices), 'Vertex entries per instance, including seams and unused entries.'],
    ['Meshes', count(m.meshes), 'Distinct mesh definitions in the file.'],
    ['Materials', count(m.materials)],
    ['Textures', count(m.textures)],
    ['Animations', count(m.animations)],
    ...(m.skins ? [['Skins', count(m.skins)]] : []),
    ...(m.joints ? [['Rig joints', count(m.joints)]] : []),
    ...(m.compression.length ? [['Compression', m.compression.join(', ')]] : []),
    [
      'Size (W × H × D)',
      Math.max(...m.dimensions) >= 2000
        ? m.dimensions.map((mm) => Number((mm / 1000).toFixed(3))).join(' × ') + ' m'
        : m.dimensions.map((mm) => Number((mm / 10).toFixed(mm < 10 ? 4 : 2))).join(' × ') + ' cm',
      'Default scene bounds along X, Y and Z, including any base.',
    ],
    ...(m.author ? [['Author', m.author]] : []),
    ...(m.copyright ? [['Copyright', m.copyright]] : []),

    ['Usage', 'Free for any use'],
  ]) {
    const key = document.createElement('dt'),
      val = document.createElement('dd')
    key.textContent = name
    val.textContent = value
    if (note) {
      val.title = note
      const detail = document.createElement('span')
      detail.className = 'sr'
      detail.textContent = ' ' + note
      val.append(detail)
    }
    $('#stats').append(key, val)
  }
  $('#download').href = downloadPath(m)
  $('#download').download = downloadName(m)
  $('#download').lastChild.textContent = m.offlineBytes ? 'Download model' : 'Download GLB'
  $('#copy-state').textContent = ''
  $('#copy').replaceChildren(icon('Link2'))
  $('.stage').style.setProperty('--tint', m.background)
  $('#placeholder img').src = image(m)
  $('#transfer').hidden = false
  $('#load-error').hidden = true
  $('#placeholder').hidden = false
  $('#controls').hidden = $('#tip').hidden = true
  $('#wire').setAttribute('aria-pressed', 'false')
  setRotation(false)
}
async function route() {
  const m = catalog.find((it) => '#/' + it.id === location.hash)
  if (m === current) return
  const token = ++revision
  pending?.abort()
  pending = null
  session?.dispose()
  session = null
  clearTimeout(timer)
  current = m
  document.title = m ? m.name + ' · 3D Models' : '3D Models · MTSK Studio'
  if (!m) {
    for (const img of document.querySelectorAll('img[data-preview]')) {
      img.src = img.dataset.preview
      delete img.dataset.preview
    }
    model.close()
    expand(false)
    return
  }
  if (!sequence.includes(m)) sequence = catalog
  details(m)
  if (!model.open) model.showModal()
  model.scrollTop = $('.details').scrollTop = 0
  function fallback() {
    if (revision !== token) return
    if (m.rig) {
      const retry = document.createElement('button')
      retry.className = 'rig-retry'
      retry.textContent = 'Reload viewer and controls'
      retry.onclick = () => reloadViewer(Date.now())
      $('#rig-panel').replaceChildren('Couldn’t start the interactive viewer. ', retry)
    }
    $('#transfer').hidden = true
    $('#load-error').hidden = false
    $('#placeholder').hidden = false
    $('#controls').hidden = $('#tip').hidden = true
  }
  try {
    // Start the GLB and lazy viewer bundle together. Switching models cancels the stream.
    pending = new AbortController()
    const { signal } = pending
    const progress = trackLoading(signal, showProgress)
    if (m.rig === 'chiron-wheel') {
      expand(false)
      progress.stage(null, 'Loading wheels…')
      $('#rig-panel').textContent = 'Loading wheels…'
      const bundle = import('./wheel/index.js')
      const wheels = loadWheels(m, file, signal, progress)
      const { mountWheel } = await bundle
      if (token !== revision) return
      session = mountWheel(model, file, m, signal, progress, closeModel, wheels)
      await session.ready
      return
    }
    if (m.rig === 'kestrel') {
      expand(false)
      $('#rig-panel').textContent = 'Opening the aircraft inspector…'
      const { mountKestrel } = await import('./kestrel.js')
      if (token !== revision) return
      session = mountKestrel(model, file(m), m, signal, progress, closeModel)
      await session.ready
      return
    }
    if (immersiveRigs.includes(m.rig)) {
      expand(false)
      $('#rig-panel').textContent = 'Preparing the interactive model…'
      const { mountInteractive } = await import('./interactive.js')
      if (token !== revision) return
      session = mountInteractive(model, m, signal, progress, closeModel)
      await session.ready
      return
    }
    if (m.rig === 'titan') {
      expand(false)
      $('#rig-panel').textContent = 'Preparing the forklift and controls…'
      const { mountTitan } = await import('./titan/index.js')
      if (token !== revision) return
      session = mountTitan(model, file(m), m, signal, progress, closeModel)
      await session.ready
      return
    }
    if (m.rig === 'haven') {
      expand(false)
      $('#rig-panel').textContent = 'Preparing the apartment, room views and asset library…'
      const { mountHaven } = await import('./haven/index.js')
      if (token !== revision) return
      session = mountHaven(model, file(m), m, signal, progress, closeModel)
      await session.ready
      return
    }
    const [{ mount }, data, rig] = await Promise.all([
      import('./viewer.js'),
      fetchModel(file(m), m, signal, (loaded) => progress.bytes(loaded, transferSize(m))),
      m.rig === 'aegis'
        ? import('./aegis.js')
        : m.rig === 'pip'
          ? import('./pip.js')
          : m.rig === 'koyo'
            ? import('./koyo.js')
            : m.rig === 'midnight'
              ? import('./midnight.js')
              : m.rig === 'resolute'
                ? import('./resolute.js')
                : null,
    ])
    if (token !== revision) return
    progress.stage(90, 'Preparing 3D scene…')
    await paint()
    signal.throwIfAborted()
    if (m.rig && !rig?.attachRig) throw Error('A newer viewer is required for these controls.')
    session = mount($('#viewport'), data, m.view, () => setRotation(false), fallback, {
      compression: m.compression,
      attachRig: rig?.attachRig,
    })
    await session.ready
    await progress.finish()
    $('#placeholder').hidden = true
    $('#controls').hidden = $('#tip').hidden = false
  } catch (error) {
    if (token !== revision) return
    console.warn('Cannot display ' + file(m), error)
    pending?.abort()
    pending = null
    session?.dispose()
    session = null
    fallback()
  }
}
window.addEventListener('hashchange', route)
window.addEventListener('popstate', route)
renderCategories()
render()
route()

function reloadViewer(version) {
  const url = new URL(location.href)
  url.searchParams.set('viewer', version)
  location.replace(url)
}
// With Pages, the catalog and the code that attaches a new rig can change together.
// Keep open model sessions intact. Refresh the shell only once per new bundle.
async function needsUpdate(minute) {
  if (!import.meta.env.PROD) return false
  try {
    const response = await fetch('./viewer.json?minute=' + minute, {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    })
    if (!response.ok) return false
    const { entry } = await response.json()
    if (typeof entry !== 'string' || !entry.startsWith('assets/') || model.open || document.hidden)
      return false
    if (new URL(import.meta.url).pathname.endsWith('/' + entry)) return false
    if (new URL(location.href).searchParams.get('viewer') === entry) return false
    reloadViewer(entry)
    return true
  } catch {
    return false
  }
}
let checking = false,
  lastCheck = 0
async function refreshCatalog() {
  if (checking || document.hidden || model.open || Date.now() - lastCheck < 2000) return
  checking = true
  lastCheck = Date.now()
  try {
    const minute = Math.floor(Date.now() / 60000)
    if (await needsUpdate(minute)) return
    const response = await fetch('./catalog.json?minute=' + minute, {
      cache: 'no-cache',
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) return
    const next = await response.json()
    if (model.open || !Array.isArray(next) || JSON.stringify(next) === JSON.stringify(catalog)) return
    catalog = next
    sequence = []
    renderCategories()
    render()
    route()
  } catch {
    // Retain the current catalog during network outages and retry on the next check.
  } finally {
    checking = false
  }
}
document.addEventListener('visibilitychange', refreshCatalog)
window.addEventListener('focus', refreshCatalog)
window.addEventListener('pageshow', refreshCatalog)
model.addEventListener('close', refreshCatalog)
setInterval(refreshCatalog, 60000)
refreshCatalog()
