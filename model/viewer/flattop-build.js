import * as THREE from 'three'
import { CREW, fitGear, person } from './flattop-gear.js'
import { mouldHull } from './flattop-hull.js'
import { ROOF, buildIsland } from './flattop-island.js'
import { paintMarks } from './flattop-marks.js'
import { DECK, edge, stripAt } from './flattop-plan.js'
import { FLATTOP_SIGNS } from './flattop-signs.js'
import { parkAirWing } from './flattop-wing.js'
import { createSigns } from './signs.js'
import { Fittings, Steel } from './steel.js'
import { WIND, weather } from './sea.js'

const DECK_CLEARED_AT = 6.5
const breathe = () => new Promise(done => setTimeout(done))

function solidsOf(frame, massed) {
  const extra = massed.geometry(), a = frame.attributes.position.array, b = extra.attributes.position.array, i = frame.index.array, j = extra.index.array
  const position = new Float32Array(a.length + b.length), index = new Uint32Array(i.length + j.length)
  position.set(a)
  position.set(b, a.length)
  index.set(i)
  j.forEach((v, k) => { index[i.length + k] = v + a.length / 3 })
  return { position, index }
}

function beacons(lamps) {
  for (let x = -66; x < -48; x += 6.6) lamps.push({ x, y: 34.6, z: 21.6, colour: 0xffe2b4, size: 1 })
  for (const [y, z] of [[63.8, 28.6], [47.6, 16.4], [47.6, 40.8]]) lamps.push({ x: -54, y, z, colour: 0xff3a24, size: 0.9 })
  lamps.push({ x: -52, y: ROOF + 14, z: 28.6, colour: 0xfff0d8, size: 1 })
  for (let x = -160; x < 60; x += 15) for (const side of [-1, 1]) lamps.push({ x: x - side * 1.4, y: DECK + 0.08, z: stripAt(x) + side * 11.6, colour: 0xffeec8, size: 0.22 })
  for (let x = 70; x < 160; x += 18) for (const side of [-1, 1]) lamps.push({ x, y: DECK + 0.05, z: side * (edge(x, side) - 0.3), colour: 0x5a8cff, size: 0.2 })
}

export async function buildFlattop({ steel: material, glazing, painted }, renderer, worn) {
  const s = new Steel(), fine = new Fittings(), signs = createSigns(FLATTOP_SIGNS), group = new THREE.Group(), lamps = []
  const mesh = geometry => Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, frustumCulled: false })
  mouldHull(s)
  await breathe()
  const island = buildIsland(s, fine, signs, mesh, lamps, worn, painted)
  await breathe()
  fitGear(s, fine, signs, lamps)
  beacons(lamps)
  await breathe()
  const { parked, massed } = parkAirWing(mesh, signs, glazing), frame = s.geometry(), crowd = new Steel(61)
  for (const one of CREW) person(crowd, ...one)
  const crew = mesh(crowd.geometry())
  crew.geometry.computeBoundingSphere()
  group.add(mesh(frame), island.group, crew)
  const fittings = [...parked, ...fine.geometries().map(geometry => {
    geometry.computeBoundingSphere()
    return Object.assign(mesh(geometry), { frustumCulled: true })
  })]
  for (const fitting of fittings) fitting.userData.slight = true
  group.add(...fittings)
  return {
    group, frame, solids: solidsOf(frame, massed), fittings, signs, lamps, marks: paintMarks(renderer),
    work(t, dt, ship) {
      crew.visible = weather.force < DECK_CLEARED_AT
      const c = Math.cos(ship.heading), n = Math.sin(ship.heading), blowX = WIND.x * weather.wind - ship.velocity.x, blowZ = WIND.y * weather.wind - ship.velocity.y
      island.turn(t, Math.hypot(blowX, blowZ), Math.atan2(-(blowX * n + blowZ * c), blowX * c - blowZ * n), ship.rudder)
    },
  }
}
