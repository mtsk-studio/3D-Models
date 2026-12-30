export function screens(model, s, frozen = false) {
  const { levels, places } = s,
    floor = s.indicator,
    count = levels[floor].length
  const dir = s.dir,
    over = s.load > 1000,
    blocked = s.beam || s.occupant,
    notice = s.alarm ? 'ALARM' : over ? 'OVERLOAD' : blocked ? 'BLOCKED' : ''
  const key = [floor, dir, s.load, notice, s.phase, s.target, frozen].join()
  if (model.key === key) return
  model.key = key
  for (let { g, t, c, small } of model.panels) {
    let w = c.width,
      h = c.height
    const amber = '#ffba51'
    function line(text, x, y, size, color = amber, align = 'center', weight = '600') {
      g.textAlign = align
      g.font = weight + ' ' + size + 'px Arial'
      g.fillStyle = color
      g.textBaseline = 'middle'
      g.fillText(text, x, y)
    }
    g.fillStyle = '#080c10'
    g.fillRect(0, 0, w, h)
    if (frozen) {
      line('A S C E N D', w * 0.5, h * 0.5, h * 0.31)
    } else if (small) {
      line(levels[floor], 184, 70, count === 3 ? 86 : 109)
      line(dir ? (dir > 0 ? '▲' : '▼') : '−', 336, 65, 68)
    } else {
      line(levels[floor], 157, 148, count === 1 ? 254 : count === 2 ? 194 : 132, amber, 'center', '500')
      if (dir) line(dir > 0 ? '▲' : '▼', 385, 93, 94)
      else line('—', 382, 96, 77)
      line(s.target === null ? '01' : 'TO ' + levels[s.target], 714, 73, 45, '#dfdbd0', 'right')
      line(
        notice || places[floor].toUpperCase(),
        335,
        208,
        notice ? 54 : 60,
        notice ? '#ff6234' : '#fff6e2',
        'left',
      )
      g.fillStyle = '#535051'
      g.fillRect(47, 277, 674, 3)
      line(s.phase.toUpperCase(), 51, 329, 38, '#c9d5d9', 'left')
      line(s.load + ' KG', 708, 329, 39, '#ffce7f', 'right')
    }
    t.needsUpdate = true
  }
}
export function lightButtons(model, s, now) {
  for (const b of model.buttons) {
    const a = b.action,
      i = b.hall
    const active =
      i >= 0
        ? s.queue[i] & (a === 1 ? 2 : 4)
        : typeof a === 'number'
          ? s.queue[a] & 1
          : a === 'fan'
            ? s.fan
            : a === 'alarm'
              ? s.alarm
              : a === 'open'
                ? s.phase === 'Opening'
                : s.phase === 'Closing'
    let hit = b.until > now
    if (b.last === Boolean(active) && b.hit === hit) continue
    b.hit = hit
    b.last = Boolean(active)
    b.ring.emissive.set(hit || active ? (a === 'alarm' ? 0xff2400 : 0xff950b) : 0x000000)
    b.ring.emissiveIntensity = 2.45
    b.ring.color.set(hit || active ? 0xffab29 : 0x757d81)
    b.key.position.z = hit ? 0.012 : 0.018
  }
}
