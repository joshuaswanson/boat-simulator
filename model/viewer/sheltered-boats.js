import * as THREE from 'three'
import { advanceSea } from './sea.js'

const { clamp, lerp } = THREE.MathUtils
const PLACES_ALONG = 64
/** `cruises` in m/s; `limbs` are what reaches out beyond the hull, from one end to the other with its thickness; `folds` when those are oars, which can be drawn in; `backs` is false for what cannot go astern; `dives` for what can go under even here; `ducks` for what lowers all that stands up whenever something hangs low ahead; `draught` is given where something reaches below the hull; `effort` is how hard she is driven here, where that differs from the open sea */
const OWN = {
  kayak: { cruises: 1.6 }, rowboat: { cruises: 1.6, effort: 0.85, folds: true, limbs: [[0, -1.7, 0, 1.7, 0.35]] }, raft: { cruises: 1.1, effort: 0.85, folds: true, body: [-2.5, 2.7, 1.4], limbs: [[-0.9, -3.0, -0.9, 3.0, 0.3]] }, pedalboat: { cruises: 1.3 },
  jetski: { cruises: 6.5, motor: true, backs: false }, airboat: { cruises: 7.3, fan: true, motor: true, slides: true, backs: false }, speedboat: { cruises: 6.0, motor: true },
  submersible: { cruises: 1.0, draught: 2.12, dives: true }, seaplane: { cruises: 3.6, flies: true, fan: true, motor: true, backs: false, effort: 0.34, body: [-3.85, 4.35, 0.42], apart: 1.45, limbs: [[0.4, -7.1, 0.4, 7.1, 0.9]] },
  stocherkahn: { cruises: 1.4, ducks: true }, gondola: { cruises: 1.6 }, landingcraft: { cruises: 3.6, motor: true }, sailboat: { cruises: 2.5, motor: true, backs: false }, motorlifeboat: { cruises: 4.2, motor: true },
  yellowsub: { cruises: 2.6 }, vaka: { cruises: 1.8, apart: 2.35, backs: false }, longship: { cruises: 2.4, backs: false, folds: true, limbs: [[-5, -5.0, -5, 5.0, 0.5], [4.5, -5.0, 4.5, 5.0, 0.5]] },
  trawler: { cruises: 2.8, motor: true }, galleon: { cruises: 2.2, backs: false }, steamboat: { cruises: 2.6, motor: true }, motoryacht: { cruises: 3.2, motor: true },
  dreadnought: { cruises: 3, motor: true }, uboat: { cruises: 3, motor: true }, oilrig: { cruises: 1, motor: true, body: [-46, 46, 37], draught: 21 }, icebreaker: { cruises: 3, motor: true }, ferry: { cruises: 3, motor: true }, submarine: { cruises: 3, motor: true },
  freighter: { cruises: 3, motor: true }, titanic: { cruises: 3, motor: true }, cruise: { cruises: 3, motor: true }, carrier: { cruises: 3, motor: true },
}

function atHeight({ half, columns, rows, bottom, top }, height) {
  const row = clamp((height - bottom) / (top - bottom), 0, 1) * (rows - 1), low = Math.floor(row), high = Math.min(low + 1, rows - 1)
  return Array.from({ length: PLACES_ALONG }, (_, k) => {
    const at = k / (PLACES_ALONG - 1) * (columns - 1), i = Math.floor(at), j = Math.min(i + 1, columns - 1), across = r => lerp(half[r * columns + i], half[r * columns + j], at - i)
    return lerp(across(low), across(high), row - low)
  })
}

const reach = new THREE.Box3()
function tallest(model) {
  model.updateMatrixWorld(true)
  let high = 0
  model.traverseVisible(part => {
    if (!part.isMesh || part.material.visible === false) return
    const own = part.isInstancedMesh ? part : part.geometry
    if (!own.boundingBox) own.computeBoundingBox()
    high = Math.max(high, reach.copy(own.boundingBox).applyMatrix4(part.matrixWorld).max.y)
  })
  return high - model.matrixWorld.elements[13]
}

const LOWEST_ARCH = 1.4, RAILS = Array.from({ length: 9 }, (_, i) => i / 8)
const broadest = (hull, heights) => heights.map(height => atHeight(hull, height)).reduce((most, widths) => most.map((wide, k) => Math.max(wide, widths[k])))

const STATIONS = 48
/** how high and how wide she stands above each stretch of her length, for what she may meet overhead */
function skyline(model, stern, length, above, lead) {
  const places = Array.from({ length: STATIONS }, (_, k) => ({ x: stern + (k + 0.5) / STATIONS * length, high: 0, wide: 0 })), p = new THREE.Vector3(), into = model.parent ? model.parent.matrixWorld.clone().invert() : new THREE.Matrix4(), whole = new THREE.Matrix4()
  model.updateMatrixWorld(true)
  model.traverseVisible(part => {
    const position = part.isMesh && !part.isInstancedMesh && part.material.visible !== false && part.geometry.attributes.position
    if (!position?.array) return
    whole.multiplyMatrices(into, part.matrixWorld)
    for (let i = 0; i < position.count; i += 2) {
      p.fromBufferAttribute(position, i).applyMatrix4(whole)
      const place = places[Math.floor((p.x + lead - stern) / length * STATIONS)]
      if (!place || p.y < above) continue
      place.high = Math.max(place.high, p.y)
      place.wide = Math.max(place.wide, Math.abs(p.z))
    }
  })
  return places
}

/** what sheltered water needs to know of a boat, all measured from her centre of mass, which lies `lead` behind the middle of her hull: her shape at the water, how high she stands above it, what can strike her, and how she is handled among them */
export function measure(name, hull, model, ship) {
  const { cruises, body: slab, apart = 0, limbs = [], backs = true, fan = false, motor = false, slides = false, flies = false, folds = false, dives = false, ducks = false, effort, draught = -hull.bottom } = OWN[name]
  const lead = -((ship.heart ?? ship.craft?.heart)?.x ?? 0), stern = lead + (slab ? slab[0] : model.position.x), length = slab ? slab[1] - slab[0] : hull.length, all = slab && Array(PLACES_ALONG).fill(slab[2]), body = all ?? atHeight(hull, 0), wide = Math.max(...body)
  const broad = Math.max(wide, ...hull.half) + apart, ends = Math.min(0.75 * broad, 0.4 * length)
  let rises
  return {
    /** the stretches of her that stand higher than `above`, each as a part that can strike something */
    get skyline() { return rises ??= skyline(model, stern, length, LOWEST_ARCH, lead) },
    set skyline(places) { rises = places },
    lead, stern, length, body, wide, floating: all ?? broadest(hull, [0, 0.08, 0.16]), outline: all ?? broadest(hull, RAILS.map(share => share * hull.top)), apart, cruises, backs, fan, motor, slides, flies, folds, dives, ducks, effort, broad: Math.max(broad, ...limbs.map(limb => limb[3])), hullWide: broad,
    draught, high: tallest(model), creeps: Math.min(cruises, 3.1), swings: Math.min(0.7, 5 / length), looks: 7.1 + 0.35 * length,
    parts: [[stern + ends, 0, stern + length - ends, 0, broad], ...limbs.map(([x0, z0, x1, z1, thick]) => [x0 + lead, z0, x1 + lead, z1, thick])],
  }
}

/** one way to push and turn every boat, whether she is moved by forces or keeps a speed along her heading */
export function hold(ship) {
  const way = new THREE.Vector2(), byForces = Boolean(ship.motion)
  const along = (x, z) => x * Math.cos(ship.heading) - z * Math.sin(ship.heading)
  /** her velocity follows at once, for whatever else touches her in the same moment */
  const drive = speed => {
    const more = speed - ship.speed
    ship.speed = speed
    ship.velocity.x += more * Math.cos(ship.heading)
    ship.velocity.y -= more * Math.sin(ship.heading)
  }
  return {
    get way() { return byForces ? way.set(ship.motion.x, ship.motion.z) : way.copy(ship.velocity) },
    get pace() { const { x, y } = this.way; return along(x, y) },
    get turning() { return byForces ? ship.spin.y : ship.turning },
    turn(rate) { if (byForces) ship.spin.y = rate; else ship.turning = rate },
    push(x, z) {
      if (byForces) { ship.motion.x += x; ship.motion.z += z } else drive(ship.speed + along(x, z))
    },
    slow(share) {
      if (byForces) { ship.motion.x *= share; ship.motion.z *= share } else drive(ship.speed * share)
    },
    /** drawn bodily along, whatever she is doing herself */
    haul(x, z, eased, dt) {
      if (byForces) return void (ship.motion.x += (x - ship.motion.x) * eased, ship.motion.z += (z - ship.motion.z) * eased)
      drive(ship.speed * (1 - eased))
      advanceSea(x * dt, z * dt, 0)
    },
    /** a sideways skid is held in, as a practised driver does */
    grip(share) {
      if (!byForces) return
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading), skid = -(ship.motion.x * s + ship.motion.z * c) * share
      ship.motion.x += skid * s
      ship.motion.z += skid * c
    },
  }
}
