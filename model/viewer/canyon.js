import * as THREE from 'three'
import { haze } from './sea.js'
import { createRocks } from './canyon-rocks.js'
import { createPlants } from './canyon-plants.js'
import { sandstone, sight } from './canyon-stone.js'
import { createWalls } from './canyon-walls.js'
import { surveyShore } from './canyon-shore.js'
import { createWater } from './canyon-water.js'
import { SUNWARD } from './canyon-scale.js'
import { UNREFLECTED } from './ripples.js'
import { FALLS, TILE, datum } from './canyon-land.js'

const { smoothstep } = THREE.MathUtils
export { SUNWARD, sight }

function sky() {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSun: { value: SUNWARD } },
    vertexShader: 'varying vec3 vAt; void main() { vAt = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vAt; uniform vec3 uSun;
      void main() { vec3 d = normalize(vAt); float up = max(d.y, 0.0), near = max(dot(d, uSun), 0.0);
        vec3 c = mix(vec3(0.62, 0.72, 0.80), vec3(0.085, 0.24, 0.60), pow(up, 0.55)) + vec3(1.0, 0.85, 0.6) * (0.25 * pow(near, 12.0) + 30.0 * smoothstep(0.99985, 0.99996, near));
        gl_FragColor = vec4(d.y < 0.0 ? vec3(0.30, 0.16, 0.09) : c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }))
  mesh.frustumCulled = false
  return mesh
}

export function createCanyon({ renderer, scene, place }) {
  const land = new THREE.Group(), dome = sky(), sun = new THREE.DirectionalLight(0xffeccf, 4.6), river = createWater({ renderer, scene, land })
  const stone = sandstone(), rocks = createRocks(land, stone), plants = createPlants(land, sight)
  const walls = createWalls(land, stone)
  surveyShore(renderer, walls, rocks, land)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(2048)
  Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 10, far: 700 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.25
  const maker = new THREE.PMREMGenerator(renderer), around = new THREE.Scene()
  around.add(sky())
  scene.environment = maker.fromScene(around, 0, 1, 3000).texture
  scene.environmentIntensity = 0.26
  scene.add(new THREE.HemisphereLight(0xc2c0bc, 0xbd9a80, 2.3))
  scene.add(dome, land, sun, sun.target)
  haze.hazeAir.value.set([0.50, 0.50, 0.55, 2400])
  haze.hazeSun.value.set([SUNWARD.x / Math.hypot(SUNWARD.x, SUNWARD.z), SUNWARD.z / Math.hypot(SUNWARD.x, SUNWARD.z), 0.2])
  for (const mesh of [rocks, plants].flatMap(({ meshes }) => meshes)) mesh.layers.set(UNREFLECTED)
  return {
    sun, land, plants, sight, stone, walls,
    water: river,
    fit(hull, shape) { river.fit(hull, shape) }, draw(eye, here, time, picture) { picture() }, listen() {},
    update(dt, here, ahead, boat, toBoat) {
      place.copy(here)
      const lap = Math.floor(here.x / TILE)
      land.position.set(lap * TILE - here.x, -FALLS * lap - datum(here.x), -here.y)
      river.update(dt, here, lap, land.position.y, boat, toBoat)
      walls.settle(here.x, lap)
      rocks.settle(here.x, here.y, lap)
      plants.settle(here.x, here.y, lap, dt)
      sun.target.position.set(0, 0, 0)
      sun.position.copy(SUNWARD).multiplyScalar(380)
    },
  }
}
