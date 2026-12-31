import * as THREE from 'three'
import { TILE, bankAt, chance, groundAt, inHouse, level, ferns, knees, logs, nearest, openness, reeds, trees } from './swamp-land.js'
import { flightFeathers, growEgret, growWing, plumage, strokeAt } from './swamp-egret.js'
import { growGator, hide } from './swamp-gator.js'

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI, v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
/** where on a log, along it, across it and up, a bird has room to stand */
const CLEAR_OF_SNAGS = [-2.35, 0.085, 0.283]
const DETAILED = 30, GATOR_DETAILED = 13, SHY = 15, SINKS_IN = 9, HURRIES_IN = 3.5, SURFACES_IN = 16, SETTLED = 34, MOVES_WITHIN = 1.8, WADES = 0.15, STARTLED = 17

export function createAnimals(land, ripples) {
  const random = chance(77), lairs = [], perches = []
  for (let k = 0; k < 16000 && lairs.length < 14; k++) {
    const x = TILE * random(), z = TILE * random(), y = groundAt(x, z), open = openness(x, z), basks = k % 2 === 1 && lairs.filter(l => l.basks).length < 5
    if (basks ? y > 0.02 && y < 0.4 && open < 1.9 : lairs.filter(l => !l.basks).length < 9 && y < -0.7 && open > 0.35 && open < 1.05) if (lairs.every(l => Math.hypot(nearest(l.x - x), nearest(l.z - z)) > 24) && Math.hypot(...inHouse(x, z)) > 14 && trees.every(t => Math.hypot(nearest(t.x - x), nearest(t.z - z)) > 1.9) && (!basks || [...reeds, ...ferns, ...knees].every(r => Math.hypot(nearest(r.x - x), nearest(r.z - z)) > 1.7))) lairs.push({ x, z, basks, heading: TAU * random(), size: 0.72 + 0.55 * random(), swim: { value: new THREE.Vector4(6 * random(), 0, 0.7 * (random() - 0.5), 0) }, hidden: 0, beat: 6 * random() })
  }
  for (const item of [...logs.map(l => { const c = l.size * Math.cos(l.turn), s = l.size * Math.sin(l.turn), [along, aside, top] = CLEAR_OF_SNAGS; return { x: l.x + along * c + aside * s, z: l.z - along * s + aside * c, y: l.y + top * l.size } }), ...knees.filter(k => k.size > 0.8 && openness(k.x, k.z) < 1.35).map(k => ({ x: k.x, z: k.z, y: k.y + k.size - 0.03 }))]) if (openness(item.x, item.z) < 1.9 && perches.length < 16 && random() < 0.6 && Math.hypot(...inHouse(item.x, item.z)) > 7 && trees.every(t => Math.hypot(nearest(t.x - item.x), nearest(t.z - item.z)) > 1.5) && perches.every(p => Math.hypot(nearest(p.x - item.x), nearest(p.z - item.z)) > 15)) perches.push({ ...item, heading: TAU * random(), beat: 6 * random() })

  const fine = growGator(), plainer = growGator(false)
  const coat = plumage(), standing = growEgret(false), soaring = growEgret(true), wing = growWing(), mirroredWing = wing.clone().scale(1, 1, -1)
  mirroredWing.index.array.reverse()
  const mesh = (geometry, material) => {
    if (!geometry.boundingSphere) {
      geometry.computeBoundingSphere()
      geometry.boundingSphere.radius *= MOVES_WITHIN
    }
    return Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true })
  }

  for (const gator of lairs) {
    const skin = hide(gator.swim, gator.basks ? 0 : 1)
    gator.group = new THREE.Group()
    Object.assign(gator, { detailed: mesh(fine, skin), plain: mesh(plainer, skin) })
    gator.group.add(gator.detailed, gator.plain)
    gator.group.scale.setScalar(gator.size)
    Object.assign(gator, { atX: gator.x, atZ: gator.z, aim: gator.heading })
    land.add(gator.group)
  }
  for (const bird of perches) {
    const stroke = { value: new THREE.Vector4() }, quills = flightFeathers(stroke), winged = shape => Object.assign(mesh(shape, quills.material), { customDepthMaterial: quills.shade })
    Object.assign(bird, { stroke, group: new THREE.Group(), stands: new THREE.Group(), flies: new THREE.Group(), wings: [winged(wing), winged(mirroredWing)], aloft: 0, at: v3(bird.x, bird.y + 0.56, bird.z), way: v3() })
    bird.fringes = [standing, soaring].map(shape => Object.assign(mesh(shape.loose, coat), { castShadow: false }))
    bird.stands.add(mesh(standing.solid, coat), Object.assign(mesh(standing.trailing, coat), { castShadow: false }), bird.fringes[0])
    bird.flies.add(mesh(soaring.solid, coat), bird.fringes[1], Object.assign(mesh(soaring.trailing, coat), { castShadow: false }), ...bird.wings)
    bird.group.add(bird.stands, bird.flies)
    land.add(bird.group)
  }

  function prowl(gator, t, dt, here, base) {
    const dx = nearest(gator.atX - here.x), dz = nearest(gator.atZ - here.y), far = Math.hypot(dx, dz), { group, swim } = gator
    group.visible = far < 75
    gator.detailed.visible = far < GATOR_DETAILED
    gator.plain.visible = !gator.detailed.visible
    group.position.set(here.x + dx - base.x, 0, here.y + dz - base.y)
    if (gator.basks) {
      const y = groundAt(gator.atX, gator.atZ), c = Math.cos(gator.heading), s = Math.sin(gator.heading), ahead = groundAt(gator.atX + 0.7 * c, gator.atZ - 0.7 * s), behind = groundAt(gator.atX - 0.9 * c, gator.atZ + 0.9 * s), left = groundAt(gator.atX - 0.25 * s, gator.atZ - 0.25 * c), right = groundAt(gator.atX + 0.25 * s, gator.atZ + 0.25 * c)
      const lies = Math.max(y, (ahead + behind) / 2) + 0.112 * gator.size, floats = level.value - 0.092 * gator.size, afloat = smoothstep(floats - lies, -0.05, 0.15)
      group.position.y = Math.max(lies, floats)
      group.rotation.set(Math.atan2(left - right, 0.5) * (1 - afloat), gator.heading, Math.atan2(ahead - behind, 1.6) * (1 - afloat), 'YZX')
      swim.value.z = 0.5 + 0.12 * Math.sin(t * 0.21 + gator.beat)
      return
    }
    gator.sunk = clamp((gator.sunk ?? 0) + (far < SHY ? dt / lerp(HURRIES_IN, SINKS_IN, smoothstep(far, 3, 9)) : -dt / SURFACES_IN), 0, 1)
    gator.hidden = gator.sunk ** 2.2
    if (far < SETTLED * 2) {
      const roam = Math.hypot(nearest(gator.x - gator.atX), nearest(gator.z - gator.atZ)), ax = gator.atX + 3.5 * Math.cos(gator.heading), az = gator.atZ - 3.5 * Math.sin(gator.heading), blocked = bankAt(ax, az) > -0.5 || openness(ax, az) > 1.15
      const turn = blocked ? 0.5 : roam > 13 ? 0.4 * Math.sign(Math.sin(Math.atan2(-nearest(gator.z - gator.atZ), nearest(gator.x - gator.atX)) - gator.heading)) : 0.10 * Math.sin(t * 0.13 + gator.beat), pace = 0.10 + 0.22 * Math.max(Math.sin(t * 0.09 + gator.beat), 0) + 0.5 * gator.hidden * (1 - gator.hidden)
      gator.heading += turn * dt
      gator.atX += Math.cos(gator.heading) * pace * dt * (blocked ? 0.3 : 1)
      gator.atZ -= Math.sin(gator.heading) * pace * dt * (blocked ? 0.3 : 1)
      swim.value.x += dt * (1.2 + 7 * pace)
      swim.value.y = damp(swim.value.y, 0.5 + 2 * pace, 2, dt)
      if (far < 24 && gator.hidden < 0.7 && Math.random() < dt * (2 + 9 * pace)) ripples.plop((here.x + dx + 0.9 * gator.size * Math.cos(gator.heading)) , here.y + dz - 0.9 * gator.size * Math.sin(gator.heading), 0.10 + 0.6 * pace, 0.2)
    }
    group.position.y = Math.max(groundAt(gator.atX, gator.atZ) + 0.112 * gator.size, level.value - 0.092 * gator.size) + 0.006 * Math.sin(t * 0.8 + gator.beat) - 0.75 * gator.hidden
    group.rotation.set(0, gator.heading, 0.035 + 0.12 * gator.hidden, 'YZX')
  }

  function wade(bird, t, dt, here, base, noise) {
    const { at, way, group } = bird, dx = nearest(at.x - here.x), dz = nearest(at.z - here.y), far = Math.hypot(dx, dz), drowned = bird.y < level.value - WADES
    if (!bird.aloft && (far < STARTLED + 9 * noise || drowned && far < 125)) {
      bird.aloft = 0.001
      const a = Math.atan2(dz, dx) + 0.9 * (Math.random() - 0.5)
      way.set(Math.cos(a), 0, Math.sin(a))
    }
    if (bird.aloft) {
      bird.aloft += dt
      const pace = 6.8 * smoothstep(bird.aloft, 0, 1.6), rises = lerp(2.6, 0.5, smoothstep(bird.aloft, 2, 7)) * smoothstep(bird.aloft, 0, 0.4) * (at.y < 26 ? 1 : 0)
      at.addScaledVector(way, pace * dt)
      at.y += rises * dt
      const turned = 0.16 * Math.sin(bird.aloft * 0.35) * dt, c = Math.cos(turned), s = Math.sin(turned)
      way.set(way.x * c - way.z * s, 0, way.x * s + way.z * c)
      const beat = bird.aloft * lerp(17, 12.5, smoothstep(bird.aloft, 0, 3))
      strokeAt(beat, lerp(1.15, 0.8, smoothstep(bird.aloft, 0, 3)), bird.stroke)
      group.rotation.set(0, Math.atan2(-way.z, way.x), 0.30 * (1 - smoothstep(bird.aloft, 0.8, 3)))
      if (far > 125) Object.assign(bird, { aloft: 0 }), at.set(bird.x, bird.y + 0.56, bird.z)
    } else {
      group.rotation.set(0, bird.heading + 0.5 * Math.sin(Math.floor(t * 0.16 + bird.beat) * 2.4), 0.04 * Math.sin(t * 0.5 + bird.beat))
    }
    bird.stands.visible = !bird.aloft
    bird.flies.visible = Boolean(bird.aloft)
    for (const fringe of bird.fringes) fringe.visible = far < DETAILED
    group.visible = far < 140 && (Boolean(bird.aloft) || !drowned)
    group.position.set(here.x + dx - base.x, at.y + (bird.aloft ? 0.03 * Math.sin(bird.aloft * 13) : 0), here.y + dz - base.y)
  }

  let t = 0
  return {
    gators: lairs, egrets: perches,
    update(dt, here, base, noise) {
      t += dt
      for (const gator of lairs) prowl(gator, t, dt, here, base)
      for (const bird of perches) wade(bird, t, dt, here, base, noise)
    },
  }
}
