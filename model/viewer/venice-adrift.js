import * as THREE from 'three'
import { groundAt, nearest, plan, unmoor } from './venice-land.js'

const { clamp, smoothstep } = THREE.MathUtils
/** a skiff, a launch and a gondola: half length and half breadth in metres, tonnes, and the kilojoules that hole each */
const CRAFT = [{ half: 2.7, beam: 0.76, tonnes: 0.25, tough: 6 }, { half: 3.2, beam: 0.93, tonnes: 0.9, tough: 13 }, { half: 5.4, beam: 0.70, tonnes: 0.45, tough: 9 }]
const PILE_HOLDS = 26, PILE_ROOT = -2.2, PILE_LIES = 1.46, PILE_THICK = 0.14, PILE_HIGH = 3, GOES_DOWN = 14, LIES_AT = 1.75, SLIPS_UNDER = 0.8, AGROUND = -0.45, CRUSHES = 0.27
const axis = new THREE.Vector3(), falls = new THREE.Matrix4(), root = new THREE.Matrix4()

/** The boats and piles along the quays, once something has run into them. */
export function createAdrift({ boats, posts, ruins }) {
  const loose = [], falling = []
  let changed = false, wasLeaning = false
  const alongside = ({ x, z, a, shape }, px, pz) => {
    const dx = nearest(px - x), dz = nearest(pz - z), c = Math.cos(a), s = Math.sin(a), along = dx * c - dz * s, across = dx * s + dz * c, { half, beam } = CRAFT[shape]
    return Math.hypot(Math.max(Math.abs(along) - half, 0), Math.max(Math.abs(across) - beam, 0))
  }
  const holed = (boat, energy) => energy > CRAFT[boat.shape].tough
  function hole(boat, blow, energy) {
    if (boat.fills) return
    boat.fills = clamp(energy / CRAFT[boat.shape].tough, 1, 6)
    boat.leans = (Math.random() < 0.5 ? -1 : 1) * (0.25 + 0.35 * Math.random())
    ruins.splinter(blow, Math.round(5 + 7 * boat.fills))
  }
  function castOff(boat) {
    if (boat.adrift) return
    Object.assign(boat, { adrift: true, vx: 0, vz: 0, spins: 0, down: 0, heel: 0 })
    loose.push(boat)
    plan.boats[boats.indexOf(boat)].gone = true
    unmoor(boat.x, boat.z)
  }
  function topple(post, towards, turning) {
    Object.assign(post, { falls: 1e-3, stood: post.matrix.clone(), towards, turning })
    falling.push(post)
    plan.posts[posts.indexOf(post)].gone = true
    unmoor(post.x, post.z)
  }
  /** one boat against the next, and against the piles they were tied to */
  function jostle(boat) {
    const { half, beam, tonnes } = CRAFT[boat.shape], c = Math.cos(boat.a), s = Math.sin(boat.a)
    if (boat.down > SLIPS_UNDER) return
    for (let along = -half + beam; along <= half - beam + 0.01; along += (half - beam) / 4) {
      const armX = along * c, armZ = -along * s, girth = beam * (1 - 0.5 * (along / half) ** 2), x = boat.x + armX, z = boat.z + armZ
      const part = (offX, offZ, into, share) => {
        const far = Math.hypot(offX, offZ) || 1, nx = offX / far, nz = offZ / far
        boat.x += nx * into * share
        boat.z += nz * into * share
        return [nx, nz]
      }
      for (const post of posts) {
        const offX = nearest(x - post.x), offZ = nearest(z - post.z), into = girth + 0.14 - Math.hypot(offX, offZ)
        if (into <= 0 || post.falls) continue
        const [nx, nz] = part(offX, offZ, into, 0.6), going = boat.vx * nx + boat.vz * nz
        if (going < 0) shove(boat, -1.2 * going * nx * tonnes, -1.2 * going * nz * tonnes, armX, armZ)
      }
      for (const other of boats) {
        const offX = nearest(x - other.x), offZ = nearest(z - other.z)
        if (other === boat || other.down > SLIPS_UNDER || Math.hypot(offX, offZ) > 7.5) continue
        const its = CRAFT[other.shape], oc = Math.cos(other.a), os = Math.sin(other.a), run = clamp(offX * oc - offZ * os, -its.half + its.beam, its.half - its.beam), sideX = offX - run * oc, sideZ = offZ + run * os
        const into = girth + its.beam * (1 - 0.5 * (run / its.half) ** 2) - Math.hypot(sideX, sideZ)
        if (into <= 0) continue
        castOff(other)
        const [nx, nz] = part(sideX, sideZ, into, 0.5), going = (boat.vx - other.vx) * nx + (boat.vz - other.vz) * nz
        other.x -= nx * into * 0.5
        other.z -= nz * into * 0.5
        if (going >= 0) continue
        const given = -1.1 * going * tonnes * its.tonnes / (tonnes + its.tonnes)
        shove(boat, nx * given, nz * given, armX, armZ)
        shove(other, -nx * given, -nz * given, run * oc, -run * os)
      }
    }
  }
  function shove(boat, pushX, pushZ, armX, armZ) {
    const { tonnes, half } = CRAFT[boat.shape]
    boat.vx += pushX / tonnes
    boat.vz += pushZ / tonnes
    boat.spins = clamp(boat.spins + 3 * (armZ * pushX - armX * pushZ) / (tonnes * half * half), -1.2, 1.2)
  }
  return {
    /** What a blow to something moored does to it, and to her; nothing if it is not moored there. */
    struck({ x, z, nx, nz, hit, slide }, tonnes, whole, over = false) {
      const boat = !over && boats.find(one => !one.adrift && alongside(one, x, z) < 0.55), post = !boat && posts.find(one => !one.falls && Math.hypot(nearest(one.x - x), nearest(one.z - z)) < 0.6)
      if (post) {
        if (whole < PILE_HOLDS) return { met: Math.min(whole, PILE_HOLDS), kept: null }
        topple(post, Math.atan2(-nz, -nx) + 0.5 * Math.atan2(slide, hit))
        return { met: PILE_HOLDS, kept: Math.sqrt(1 - PILE_HOLDS / whole) }
      }
      if (!boat) return null
      const { tonnes: own } = CRAFT[boat.shape], share = own / (own + tonnes), energy = whole * share
      castOff(boat)
      if (holed(boat, 0.6 * energy)) hole(boat, { x, z, nx, nz, hit, slide }, 0.6 * energy)
      const given = 1.2 * hit * tonnes * share
      shove(boat, -nx * given, -nz * given, nearest(x - boat.x), nearest(z - boat.z))
      return { met: energy, kept: 1 - share }
    },
    /** snaps every pile that something has come down on, `left(x, z)` being how high things may still stand there */
    flatten(left, middle) {
      for (const post of posts) {
        if (post.falls) continue
        const pressed = [[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([i, j]) => { const high = left(post.x + i * PILE_THICK, post.z + j * PILE_THICK); return high > 0 && high < PILE_HIGH })
        if (pressed) topple(post, Math.atan2(nearest(post.z - middle.z), nearest(post.x - middle.x)), 2.5)
      }
    },
    /** a hull that has been forced over a pile or a moored boat breaks the one and knocks the other loose */
    overrun({ x, y }, heading, { stern, length, outline }) {
      const c = Math.cos(heading), s = Math.sin(heading)
      const beneath = (px, pz, spare) => {
        const dx = nearest(px - x), dz = nearest(pz - y), share = (dx * c - dz * s - stern) / length
        return share > 0 && share < 1 && Math.abs(dx * s + dz * c) < outline[Math.round(share * (outline.length - 1))] - spare
      }
      for (const post of posts) if (!post.falls && beneath(post.x, post.z, 0.2)) topple(post, -heading, 2.5)
      for (const boat of boats) if (!boat.adrift && [-0.6, -0.3, 0, 0.3, 0.6].some(share => { const along = share * CRAFT[boat.shape].half; return beneath(boat.x + along * Math.cos(boat.a), boat.z - along * Math.sin(boat.a), 0) })) castOff(boat)
    },
    /** calls back with places along every loose boat near enough to touch her, each `weighing` so many tonnes */
    near(here, reach, strike) {
      for (const boat of loose) {
        const dx = nearest(boat.x - here.x), dz = nearest(boat.z - here.y), { half, beam, tonnes } = CRAFT[boat.shape]
        if (boat.down > SLIPS_UNDER || Math.hypot(dx, dz) > reach + half) continue
        const c = Math.cos(boat.a), s = Math.sin(boat.a), against = { weighs: tonnes }
        for (let along = -half + beam; along <= half - beam + 0.01; along += (half - beam) / 3) {
          const armX = along * c, armZ = -along * s, px = dx + armX, pz = dz + armZ, into = strike(px, pz, beam * (1 - 0.5 * (along / half) ** 2), against)
          if (!into) continue
          const far = Math.hypot(px, pz) || 1
          if (into > CRUSHES) hole(boat, { x: here.x + px, z: here.y + pz, nx: -px / far, nz: -pz / far, hit: 1, slide: 0 }, 2 * CRAFT[boat.shape].tough)
          boat.x += px / far * into * 0.5
          boat.z += pz / far * into * 0.5
          shove(boat, px / far * into * 2 * tonnes, pz / far * into * 2 * tonnes, armX, armZ)
        }
      }
    },
    update(dt) {
      changed = false
      for (const boat of [...loose]) {
        jostle(boat)
        const { half } = CRAFT[boat.shape], drag = Math.exp(-(boat.down > 0.2 ? 2.5 : 0.7) * dt), c = Math.cos(boat.a), s = Math.sin(boat.a)
        for (const end of [-half, half]) {
          const x = boat.x + end * c, z = boat.z - end * s
          if (groundAt(x + boat.vx * 0.2, z + boat.vz * 0.2) < AGROUND) continue
          const upX = groundAt(x + 0.5, z) - groundAt(x - 0.5, z), upZ = groundAt(x, z + 0.5) - groundAt(x, z - 0.5), steep = Math.hypot(upX, upZ) || 1, into = (boat.vx * upX + boat.vz * upZ) / steep
          boat.x -= upX / steep * dt * 0.6
          boat.z -= upZ / steep * dt * 0.6
          if (into > 0) {
            boat.vx -= 1.3 * into * upX / steep
            boat.vz -= 1.3 * into * upZ / steep
            boat.spins *= 0.6
          }
        }
        boat.vx *= drag; boat.vz *= drag; boat.spins *= drag
        boat.x += boat.vx * dt; boat.z += boat.vz * dt; boat.a += boat.spins * dt
        const moving = Math.hypot(boat.vx, boat.vz) + Math.abs(boat.spins) > 0.04 || boat.fills && boat.down < LIES_AT
        if (moving) boat.settled = false
        else if (!boat.settled) boat.settled = changed = true
        if (!boat.fills) { boat.heel *= Math.exp(-0.8 * dt); continue }
        const sinks = clamp(boat.down / LIES_AT + dt * (0.35 + 3 * boat.down / LIES_AT) * boat.fills / 2 / GOES_DOWN, 0, 1)
        boat.down = sinks * LIES_AT
        boat.heel = boat.leans * smoothstep(sinks, 0, 0.7)
      }
      for (const post of falling) {
        if (post.falls >= PILE_LIES) continue
        post.turning = ((post.turning ?? 0.5) + 2.2 * Math.sin(post.falls) * dt) * Math.exp(-0.9 * dt)
        post.falls = Math.min(post.falls + post.turning * dt, PILE_LIES)
        axis.set(Math.sin(post.towards), 0, -Math.cos(post.towards))
        post.matrix.copy(root.makeTranslation(post.x, PILE_ROOT, post.z)).multiply(falls.makeRotationAxis(axis, post.falls)).multiply(root.makeTranslation(-post.x, -PILE_ROOT, -post.z)).multiply(post.stood)
      }
      const leaning = falling.some(post => post.falls < PILE_LIES)
      if (wasLeaning && !leaning) changed = true
      wasLeaning = leaning
      return { leaning, changed }
    },
  }
}
