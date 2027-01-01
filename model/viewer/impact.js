import * as THREE from 'three'

const { clamp, lerp } = THREE.MathUtils
/** `tonnes` of the laden boat; `hard` is how much of a blow masonry takes for each share she takes herself; `tough`, in kilojoules, is what stoves her in; `rig` is what brings her masts down */
const BUILT = {
  kayak: { tonnes: 0.1, hard: 0.02, tough: 2.5, of: 'plastic' }, rowboat: { tonnes: 0.35, hard: 0.05, tough: 7, of: 'wood' }, raft: { tonnes: 1.5, hard: 0.05, tough: 20, of: 'wood' }, pedalboat: { tonnes: 0.45, hard: 0.03, tough: 6, of: 'plastic' },
  jetski: { tonnes: 0.43, hard: 0.10, tough: 14, of: 'plastic' }, airboat: { tonnes: 0.98, hard: 0.35, tough: 26, of: 'steel' }, speedboat: { tonnes: 1.72, hard: 0.25, tough: 40, of: 'plastic' }, submersible: { tonnes: 17, hard: 1.6, tough: 700, of: 'steel' }, seaplane: { tonnes: 2.15, hard: 0.10, tough: 20, of: 'steel' },
  stocherkahn: { tonnes: 0.68, hard: 0.08, tough: 11, of: 'wood' }, gondola: { tonnes: 0.75, hard: 0.06, tough: 9, of: 'wood' }, landingcraft: { tonnes: 8.7, hard: 0.9, tough: 260, of: 'steel' }, sailboat: { tonnes: 12, hard: 0.22, tough: 150, of: 'plastic', rig: 9 }, motorlifeboat: { tonnes: 17.4, hard: 0.6, tough: 520, of: 'steel' },
  yellowsub: { tonnes: 60, hard: 2.4, tough: 1500, of: 'steel' }, vaka: { tonnes: 13, hard: 0.3, tough: 130, of: 'wood', rig: 22 }, longship: { tonnes: 20, hard: 0.3, tough: 190, of: 'wood', rig: 60 },
  trawler: { tonnes: 320, hard: 3, tough: 5200, of: 'steel' }, galleon: { tonnes: 690, hard: 1, tough: 6000, of: 'wood', rig: 260 }, steamboat: { tonnes: 455, hard: 0.7, tough: 3000, of: 'wood' }, motoryacht: { tonnes: 480, hard: 0.8, tough: 4200, of: 'steel' },
  dreadnought: { tonnes: 5200, hard: 9, tough: 90000, of: 'steel' }, uboat: { tonnes: 770, hard: 5, tough: 16000, of: 'steel' }, oilrig: { tonnes: 38000, hard: 8, tough: 200000, of: 'steel' }, icebreaker: { tonnes: 13600, hard: 12, tough: 160000, of: 'steel' },
  ferry: { tonnes: 6500, hard: 4, tough: 60000, of: 'steel' }, submarine: { tonnes: 18700, hard: 10, tough: 200000, of: 'steel' }, freighter: { tonnes: 41000, hard: 7, tough: 250000, of: 'steel' }, titanic: { tonnes: 52300, hard: 6, tough: 260000, of: 'steel' },
  cruise: { tonnes: 100000, hard: 7, tough: 400000, of: 'steel' }, carrier: { tonnes: 100000, hard: 12, tough: 600000, of: 'steel' },
}
/** cubic metres, or tonnes, of water that sink those whose flooding is reckoned as a weight */
const DROWNS = { steamboat: 330, trawler: 115, vaka: 9 }
const LEAKS = 0.13, FILLS_IN = 55

export const builtOf = name => BUILT[name] ?? { tonnes: 1, hard: 0.1, tough: 10, of: 'plastic' }

/** Kilojoules spent when she meets masonry at `speed`, `arm` metres off the line through her middle: the further off, the more she only swings. */
export function blowOf(name, speed, arm, length) {
  const { tonnes, hard, tough } = builtOf(name), whole = 0.5 * tonnes * speed * speed / (1 + 10 * arm * arm / (length * length))
  const own = whole / (1 + hard)
  return { whole, masonry: whole - own, own, severity: own / tough }
}

/** what a blow does to the boat herself: water finds its way in where she is cracked, and masts come down */
export function createLeaks() {
  let leaks = []
  const rateOf = severity => severity < LEAKS ? 0 : clamp((severity - LEAKS) / 0.7, 0.05, 1.6) ** 1.3
  return {
    clear() { leaks = [] },
    open(severity, x, z) { if (rateOf(severity)) leaks.push({ rate: rateOf(severity), x, z }) },
    get many() { return leaks.length },
    update(dt, name, vessel) {
      const { ship } = vessel
      for (const { rate, x, z } of leaks) {
        const share = rate * dt / FILLS_IN, flow = vessel.aboardWater?.flow
        if (vessel.havoc) Object.assign(vessel.havoc.gash, { x, z, area: Math.max(vessel.havoc.gash.area, 0.05 * rate) })
        else if (typeof ship.hold === 'number') {
          const taken = share * (ship.spec?.loss?.lostAt ?? DROWNS[name] ?? 10)
          ship.hold += taken
          if (typeof ship.along === 'number') ship.along += 0.5 * taken * x
          if (typeof ship.across === 'number') ship.across += 0.4 * taken * z
        } else if (flow) pour(flow, x, z, share)
        else if (typeof ship.damage === 'number') ship.damage += share
        if (typeof ship.flooded === 'number') ship.flooded = Math.min(ship.flooded + share, 1)
      }
    },
  }
}

/** water welling up through the bottom about (x, z), reckoned from the middle of the hull */
function pour({ depth, x: along, z: across, n }, x, z, share) {
  let low = Infinity, high = -Infinity
  for (let i = 0; i < n; i++) { low = Math.min(low, along[i]); high = Math.max(high, along[i]) }
  for (let i = 0; i < n; i++) depth[i] += share * lerp(1.1, 0.35, clamp(Math.hypot(along[i] - (low + high) / 2 - x, across[i] - z) / 1.6, 0, 1))
}

/** Brings down the masts that stand within `reach` of `x`; says whether any did. */
export function dismast(vessel, x, reach) {
  const { ship, havoc } = vessel
  if (havoc) {
    const name = ['main', 'mizzen'].find(one => !havoc.masts[one].broken)
    if (name) havoc.snap(name)
    return Boolean(name)
  }
  if (Array.isArray(ship.masts)) {
    const mast = ship.masts[x >= 0 ? 0 : 1].fallen ? ship.masts.find(one => !one.fallen) : ship.masts[x >= 0 ? 0 : 1]
    if (mast) Object.assign(mast, { set: ship.sails[ship.masts.indexOf(mast)], fallen: 0.001, side: ship.tack || 1, snapped: true })
    return Boolean(mast)
  }
  if (!ship.strain) return false
  const names = ['fore', 'main', 'mizzen'], nearest = names[clamp(Math.round((0.5 - x / reach) * 2), 0, 2)], name = [nearest, ...names].find(one => ship.strain.stands(one, 'low'))
  if (name) ship.strain.snap(name, 'low')
  return Boolean(name)
}
