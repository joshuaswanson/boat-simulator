import * as THREE from 'three'
import { createFlying } from './flying-masonry.js'
import { level } from './level.js'
import { noiseMap } from './noise.js'
import { AIR, createSky, surroundings } from './town-sky.js'
import { createWater } from './town-water.js'
import { DAYLIGHT, SUNWARD, TILE, daylightMap, fromLand, groundMap, heightAt } from './tuebingen-land.js'
import { createGround } from './tuebingen-ground.js'
import { facade } from './tuebingen-facade.js'
import { createTownCrush } from './tuebingen-crush.js'
import { createGunnery } from './tuebingen-shot.js'
import { createHoles } from './tuebingen-holes.js'
import { createClods } from './round-shot.js'
import { createGrass } from './tuebingen-grass.js'
import { createPunts } from './tuebingen-punts.js'
import { createRubbleSkin } from './rubble-skin.js'
import { createHouses } from './tuebingen-houses.js'
import { createStonework } from './tuebingen-stonework.js'
import { createTrees } from './tuebingen-trees.js'

const OPEN = { below: [0.17, 0.165, 0.11], about: [0.19, 0.18, 0.125], hides: 0.12 }
const even = (...values) => Object.assign(new THREE.DataTexture(new Uint8Array(values), 1, 1), { needsUpdate: true }), SEES = 160
export async function createTuebingen({ renderer, scene, fine, spray, drift, sound }) {
  const land = new THREE.Group(), sky = createSky(SUNWARD), sun = new THREE.DirectionalLight(0xffecd0, 5.2)
  const daylight = daylightMap()
  await createGround(land, daylight)
  const built = await facade(renderer, daylight)
  const looks = createHouses(land, built)
  createStonework(land, built)
  const trees = createTrees(land), ground = groundMap()
  scene.environment = surroundings(renderer, sky, OPEN)
  scene.environmentIntensity = 0.95
  const water = createWater({ renderer, scene, tile: TILE, sunward: SUNWARD, ground, sky: even(215, 215, 215, 255), bounce: even(40, 40, 40, 255), noise: noiseMap(), body: [0.092, 0.122, 0.066], dims: [1.15, 1.0, 1.75] })
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(fine)
  Object.assign(sun.shadow.camera, { left: -SEES, right: SEES, top: SEES, bottom: -SEES, near: 10, far: 900 })
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.35
  scene.add(land, sky.dome, water.mesh, sun, sun.target)
  water.mesh.renderOrder = 2
  const grass = createGrass(land)
  const punts = await createPunts(land, built), rubble = createRubbleSkin(built.shared, DAYLIGHT), ruins = createFlying({ land, material: rubble, spray, drift, water, restsAt: (x, z) => fromLand(x, z) < 0 ? heightAt(x, z) : null, tile: TILE }), ORIGIN = new THREE.Vector2()
  let crush = null
  const pressedAt = (x, z) => crush?.pressedAt(x, z) ?? 0, clods = createClods({ scene, spray, drift, water, restsAt: (x, z) => fromLand(x, z) < 0 ? heightAt(x, z) : null, tile: TILE, zero: () => level.value, hue: [0.085, 0.060, 0.036], dust: [[0.16, 0.12, 0.08], [0.34, 0.27, 0.19]] })
  return {
    land, water, sun, ruins, punts,
    trees,
    gunnery: createGunnery({ ruins, punts, trees, holes: createHoles({ land, material: rubble }), clods, sound, pressedAt }),
    /** surveyed only once something too big for the river comes */
    get crush() {
      if (!crush) built.side = THREE.DoubleSide
      return crush ??= createTownCrush({ renderer, land, material: rubble, ruins, looks, flattened(pressedAt, middle) { trees.fell(pressedAt, middle); punts.crush(pressedAt) } })
    },
    /** whether a bridge has been broken down */
    fallen: ({ x, z, c, s, total, deck }) => crush !== null && [0.3, 0.5, 0.7].some(t => { const left = crush.pressedAt(x + c * total * t, z + s * total * t); return left && left < deck(t) - 1 }),
    fit: water.fit,
    update(dt, here, ahead, boat, toBoat, camera) {
      land.position.set(-here.x, -level.value, -here.y)
      sky.uniforms.uTime.value += dt
      built.eye.set(here.x + camera.position.x, level.value + camera.position.y, here.y + camera.position.z)
      trees.settle(here.x + camera.position.x, here.y + camera.position.z, camera)
      water.update(dt, here, boat, toBoat)
      punts.update(dt)
      trees.topple(dt)
      grass(dt, here.x + camera.position.x, here.y + camera.position.z)
      ruins.fly(dt, here, ORIGIN)
      if (crush) {
        crush.seenFrom(here.x + camera.position.x, here.y + camera.position.z)
        crush.settle(dt)
      }
      const grain = 2 * SEES / fine, x = Math.round(here.x / grain) * grain - here.x, z = Math.round(here.y / grain) * grain - here.y
      sun.target.position.set(x, 0, z)
      sun.position.copy(SUNWARD).multiplyScalar(420).add(sun.target.position)
    },
  }
}
