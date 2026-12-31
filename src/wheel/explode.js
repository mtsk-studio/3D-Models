// Offsets in metres from each node's neutral transform. Child entries are
// relative to the parent so the same tracks work on isolated subassemblies.
export function explodedView(named) {
  const tracks = []
  const shift = (name, z, y = 0, x = 0) => {
    const node = named(name)
    if (node)
      tracks.push({ node, rest: node.position.clone(), delta: node.position.clone().set(x, y, z) })
  }
  // Inboard, moving towards the rotor along the axle.
  shift('CV boot', -1.24)
  shift('Inboard drive', -1.125)
  shift('Ball joints', -1.01)
  shift('Upright', -0.85)
  shift('Wheel speed sensor', -0.875, 0.19)
  shift('Bearing cartridge', -0.685)
  shift('Cage 1', -0.072)
  shift('Cage 2', 0.072)
  shift('Dust shield', -0.55)
  shift('Hub and bearing', -0.448)
  shift('Disc bell', -0.298)
  shift('Cooling channels', -0.155)
  shift('Friction faces', -0.025)
  // Lift the caliper clear of the rotor so the pressure hardware is visible.
  shift('Hydraulic fittings', -0.625, 0.28)
  shift('Carrier fittings', -0.492, 0.265)
  shift('Caliper body', -0.3, 0.27)
  shift('Pistons', -0.132, 0.275)
  shift('Brake pads', 0.022, 0.275)
  shift('Parking caliper', -0.226, -0.222)
  shift('Parking actuator', -0.29)
  shift('Parking carrier', -0.14)
  shift('Parking pads', 0.15)
  // Rim hardware remains attached to the spinning side of the assembly.
  shift('Forged face', 0.39)
  shift('Trim weights', -0.181)
  shift('Pressure sender', 0.127)
  shift('Valve stem', 0.184)
  shift('Bolt set', 0.625)
  shift('Center cap', 0.76)
  shift('Emblem index', 0.08)
  // The pair of bead rings encloses a narrow gap before the liner.
  shift('Michelin tire', 3.37)
  shift('Bead cores', -2.166)
  shift('Inner liner', -1.563)
  shift('Radial textile ply', -1.021)
  shift('Reinforced belts', -0.486)
  const byNode = new Map(tracks.map((t) => [t.node, t]))
  return {
    pose(value) {
      for (const { node, rest, delta } of tracks) node.position.copy(rest).addScaledVector(delta, value)
    },
    // Measure a selected subset in assembled and exploded space. Framing
    // interpolates between the two bounds without scanning vertices on drag.
    bounds(items, center) {
      const offsets = new Set()
      let min = Infinity,
        max = -Infinity,
        top = -Infinity,
        bottom = Infinity
      for (const { o } of items) {
        let z = 0,
          y = 0
        for (let p = o; p; p = p.parent) {
          const track = byNode.get(p)
          if (track) {
            z += track.delta.z
            y += track.delta.y
          }
        }
        offsets.add(z + ',' + y)
        min = Math.min(min, z)
        max = Math.max(max, z)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
      if (offsets.size < 2) return null
      return {
        width: max - min,
        height: top - bottom,
        delta: center.clone().set(0, (top + bottom) / 2, (max + min) / 2),
      }
    },
  }
}
