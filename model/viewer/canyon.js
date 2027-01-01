import * as THREE from 'three'
import { haze } from './sea.js'
import { createRocks } from './canyon-rocks.js'
import { createPlants } from './canyon-plants.js'
import { ALONG, CELL, DEEP, FALLS, TILE, centre, chance, currentAt, datum, first, groundAt, halfWidth, level, surfaceAt } from './canyon-land.js'

const { clamp, smoothstep } = THREE.MathUtils
export const SUNWARD = new THREE.Vector3(0.42, 0.80, 0.43).normalize()
const LAPS = [-1, 0, 1], PIECES = 12, G = 9.81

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

/** the walls and the bed: fine beside the river and coarser further up */
function rock(land, material) {
  const across = []
  for (let a = 0, step = 0.5; a < 330; a += step) { across.push(a); step = a < 24 ? 0.5 : Math.min(step * 1.035, 9) }
  const rows = [...across.slice(1).reverse().map(a => -a), ...across], wide = rows.length, pieces = []
  for (let p = 0; p < PIECES; p++) {
    const columns = TILE / PIECES, at = new Float32Array(3 * (columns + 1) * wide), index = []
    for (let i = 0, o = 0; i <= columns; i++) for (let j = 0; j < wide; j++, o++) {
      const x = p * columns + i, z = centre(x) + rows[j]
      at.set([x, groundAt(x, z), z], 3 * o)
      if (i < columns && j < wide - 1) index.push(o, o + 1, o + wide, o + 1, o + wide + 1, o + wide)
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    for (const lap of LAPS) {
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.set(lap * TILE, -FALLS * lap, 0)
      Object.assign(mesh, { castShadow: true, receiveShadow: true })
      land.add(mesh)
      pieces.push(mesh)
    }
  }
  return pieces
}

function grains() {
  const random = chance(77), map = new THREE.Data3DTexture(Uint8Array.from({ length: 32 ** 3 }, () => 256 * random()), 32, 32, 32)
  return Object.assign(map, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
}
const NOISE = { uNoise: { value: grains() } }
/** walls nearer than `uNearer` are lowered to the height of the bank as far as `uOpened` says, where they would hide the boat */
export const sight = { uOpened: { value: 0 }, uNearer: { value: 0 } }
const ROCK_GLSL = `
  uniform highp sampler3D uNoise;
  float n_(vec3 p) { vec3 i = floor(p), f = fract(p); return texture(uNoise, (i + f * f * (3.0 - 2.0 * f) + 0.5) / 32.0).r; }
  float f_(vec3 p) { return 0.5 * n_(p) + 0.25 * n_(p * 2.1) + 0.125 * n_(p * 4.3) + 0.0625 * n_(p * 8.7); }`
function sandstone() {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, NOISE, sight)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock; varying float vStands; uniform float uOpened, uNearer;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRock = position;\n#ifdef USE_INSTANCING\nvRock = (instanceMatrix * vec4(position, 1.0)).xyz;\n#endif\nvStands = 0.0; vRock.y += ${(FALLS / TILE).toFixed(6)} * vRock.x;
      if (uOpened > 0.0) {
        float near = uOpened * (1.0 - smoothstep(uNearer - 2.5, uNearer, -(modelViewMatrix * vec4(vRock.x, position.y, vRock.z, 1.0)).z));
        #ifdef USE_INSTANCING
          vStands = instanceMatrix[3].y + ${(FALLS / TILE).toFixed(6)} * instanceMatrix[3].x > 1.3 ? near : 0.0;
        #else
          float over = max(vRock.y - 1.5, 0.0) * near;
          transformed.y -= over * 0.97;
          vRock.y -= over * 0.97;
        #endif
      }`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRock; varying float vStands;${ROCK_GLSL}`).replace('#include <color_fragment>', `
      if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vStands) discard;
      float warp = 3.0 * f_(vRock * 0.045), bed = vRock.y + warp, band = n_(vec3(bed * 0.16, 3.0, 1.0)), fine = n_(vec3(bed * 1.7, 7.0, vRock.x * 0.02)), lam = n_(vec3(bed * 7.0, 1.0, vRock.z * 0.05)), grit = f_(vRock * vec3(3.0, 5.0, 3.0));
      vec3 hue = mix(vec3(0.36, 0.125, 0.060), vec3(0.58, 0.27, 0.135), smoothstep(0.25, 0.75, band));
      hue = mix(hue, vec3(0.66, 0.46, 0.30), smoothstep(0.72, 0.88, fine) * 0.7);
      float stain = smoothstep(0.50, 0.72, f_(vec3(vRock.x * 0.5, vRock.y * 0.03, vRock.z * 0.5))) * (1.0 - smoothstep(0.2, 0.7, vNormal.y));
      hue = mix(hue * (0.70 + 0.35 * lam + 0.45 * grit), vec3(0.055, 0.030, 0.024), 0.55 * stain);
      float wet = 1.0 - smoothstep(0.9, 2.4, vRock.y + 0.8 * grit);
      hue = mix(hue, mix(vec3(0.15, 0.10, 0.07), vec3(0.27, 0.19, 0.13), grit * 1.6), 0.75 * (1.0 - smoothstep(1.5, 4.5, vRock.y)));
      hue *= 1.0 - 0.5 * wet;
      float close = 1.0 - smoothstep(8.0, 45.0, length(vViewPosition));
      float sand = n_(vRock * 42.0) * 0.6 + n_(vRock * 97.0) * 0.4;
      hue *= mix(1.0, 0.72 + 0.56 * sand, close);
      hue = mix(hue, vec3(0.40, 0.25, 0.15) * (0.7 + 0.6 * sand), 0.65 * smoothstep(0.80, 0.95, inverseTransformDirection(normalize(vNormal), viewMatrix).y));
      diffuseColor.rgb = mix(vec3(dot(hue, vec3(0.35, 0.5, 0.15))), hue, 0.80);`)
      .replace('#include <normal_fragment_maps>', `
      { vec3 q = vRock * vec3(1.0, 2.6, 1.0); float e = 0.12, far = length(vViewPosition), much = 0.55 / (1.0 + far * 0.012);
        vec3 g = vec3(f_((vRock + vec3(e,0,0)) * vec3(0.8,2.2,0.8)) - f_((vRock - vec3(e,0,0)) * vec3(0.8,2.2,0.8)), f_((vRock + vec3(0,e,0)) * vec3(0.8,2.2,0.8)) - f_((vRock - vec3(0,e,0)) * vec3(0.8,2.2,0.8)), f_((vRock + vec3(0,0,e)) * vec3(0.8,2.2,0.8)) - f_((vRock - vec3(0,0,e)) * vec3(0.8,2.2,0.8))) / (2.0 * e);
        float fine = 1.0 - smoothstep(4.0, 30.0, far);
        if (fine > 0.0) { vec3 k = vRock * 7.0; const float d = 0.25; g += 1.3 * fine * vec3(f_(k + vec3(d,0,0)) - f_(k - vec3(d,0,0)), f_(k + vec3(0,d,0)) - f_(k - vec3(0,d,0)), f_(k + vec3(0,0,d)) - f_(k - vec3(0,0,d))) / (2.0 * d); }
        normal = normalize(normal - much * (viewMatrix * vec4(g, 0.0)).xyz); }`)
  }
  return material
}

/** the river's skin, which carries its foam and ripples along with the current */
function water(land) {
  const geometry = [], uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...NOISE, uTime: { value: 0 }, uSunward: { value: SUNWARD }, uShift: { value: new THREE.Vector3() } }
  const material = new THREE.ShaderMaterial({ uniforms, lights: true, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 runs; attribute vec2 aside; varying vec2 vRiver; varying float vBends; varying vec3 vAt, vLand, vUp; varying vec4 vRuns; uniform vec3 uShift;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vLand = position; vUp = normal; vRuns = runs; vRiver = vec2(position.x, aside.x); vBends = aside.y; gl_Position = projectionMatrix * viewMatrix * w; vec4 worldPosition = w; vec3 transformedNormal = normalMatrix * normal;
#include <shadowmap_vertex>
}`,
    fragmentShader: `#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec2 vRiver; varying float vBends; varying vec3 vAt, vLand, vUp; varying vec4 vRuns; uniform float uTime; uniform vec3 uSunward;${ROCK_GLSL}
      float streaks_(vec2 p) { return 1.0 - abs(2.0 * n_(vec3(p, 50.0)) - 1.0); }
      /** foam torn into strands along the current, full of holes of every size */
      vec2 froth_(vec2 p) { vec2 q = p + 0.9 * vec2(n_(vec3(p * 0.8, 61.0)), n_(vec3(p * 0.8, 73.0)));
        float big = n_(vec3(q * vec2(0.34, 0.95), 80.0)), net = streaks_(q * vec2(1.1, 2.9)) * 0.6 + streaks_(q * vec2(2.9, 6.1) + 9.0) * 0.4, fine = n_(vec3(q * vec2(9.0, 14.0), 90.0)) * 0.6 + n_(vec3(q * 31.0, 95.0)) * 0.4;
        return vec2(0.46 * big + 0.38 * net + 0.16 * fine, fine); }
      float relief(vec2 p) { return n_(vec3(p * 0.9, 0.0)) * 0.55 + n_(vec3(p * 2.3, 4.0)) * 0.28 + n_(vec3(p * 5.9, 9.0)) * 0.13 + n_(vec3(p * 14.0, 2.0)) * 0.05; }
      vec4 layer(vec2 p) { const float e = 0.06; float c = relief(p); return vec4(relief(p + vec2(e, 0.0)) - c, relief(p + vec2(0.0, e)) - c, c, n_(vec3(p * 3.1, 20.0)) * 0.5 + n_(vec3(p * 8.3, 31.0)) * 0.32 + n_(vec3(p * 21.0, 40.0)) * 0.18) / vec4(e, e, 1.0, 1.0); }
      void main() {
        if (vRuns.w < 0.015) discard;
        vec2 flow = vRuns.xy; float speed = length(flow), a = fract(uTime * 0.7), b = fract(uTime * 0.7 + 0.5), m = abs(2.0 * a - 1.0);
        vec4 l = mix(layer(vLand.xz - flow * (a - 0.5) / 0.7), layer(vLand.xz + 17.3 - flow * (b - 0.5) / 0.7), m);
        float away = distance(vAt, cameraPosition), rough = (0.05 + 0.055 * speed + 0.35 * vRuns.z) / (1.0 + away * 0.02);
        vec3 n = normalize(vUp + vec3(-l.x, 0.0, -l.y) * rough), toEye = normalize(cameraPosition - vAt);
        float facing = max(dot(n, toEye), 0.0), shiny = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec3 r = reflect(-toEye, n); r.y = abs(r.y);
        vec3 above = mix(vec3(0.45, 0.58, 0.72), vec3(0.085, 0.24, 0.60), pow(r.y, 0.55)), walls = vec3(0.30, 0.125, 0.065) * (0.5 + 0.9 * n_(vec3(r.x * 9.0, r.y * 22.0, r.z * 9.0)));
        vec3 mirror = mix(walls, above, smoothstep(0.45, 0.72, r.y + 0.35 * abs(r.x)));
        float deep = vRuns.w; vec3 body = mix(vec3(0.105, 0.066, 0.036), vec3(0.052, 0.066, 0.034), 1.0 - exp(-2.2 * deep)) * (0.7 + 0.6 * max(vUp.y, 0.0));
        body += vec3(0.05, 0.10, 0.065) * smoothstep(0.08, 0.5, 1.0 - vUp.y);
        float lit = getShadowMask();
        body *= 0.45 + 0.55 * lit;
        vec3 c = mix(body, mirror, shiny) + lit * vec3(1.0, 0.86, 0.66) * 9.0 * pow(max(dot(r, uSunward), 0.0), 260.0);
        vec2 runsBy = vec2(flow.x, flow.y - vBends * flow.x) / 0.7, f = mix(froth_(vRiver - runsBy * (a - 0.5)), froth_(vRiver + 17.3 - runsBy * (b - 0.5)), m);
        float churn = clamp(vRuns.z, 0.0, 1.0), need = mix(0.86, 0.20, pow(churn, 0.62)), foam = smoothstep(need, need + 0.16, f.x), milk = smoothstep(need - 0.26, need + 0.10, f.x) * smoothstep(0.02, 0.2, churn);
        float light = 0.36 + 0.76 * lit * max(dot(normalize(vUp + vec3(-l.x, 0.0, -l.y) * 0.5), uSunward), 0.0);
        c = mix(c, vec3(0.30, 0.37, 0.31) * light, 0.55 * milk);
        c = mix(c, vec3(0.95, 0.94, 0.90) * light * (0.66 + 0.42 * f.y + 0.16 * foam), foam * (0.72 + 0.28 * churn));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
  const ROWS = 97, columns = ALONG / PIECES, flow = new THREE.Vector2()
  for (let p = 0; p < PIECES; p++) {
    const g = new THREE.BufferGeometry(), index = [], many = (columns + 1) * ROWS
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * many), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(3 * many), 3))
    const aside = new Float32Array(2 * many)
    for (let i = 0, o = 0; i <= columns; i++) for (let j = 0; j < ROWS; j++, o++) { const x = (p * columns + i) * CELL; aside.set([(j - (ROWS - 1) / 2) * CELL, centre(x + 0.5) - centre(x - 0.5)], 2 * o) }
    g.setAttribute('aside', new THREE.BufferAttribute(aside, 2))
    g.setAttribute('runs', new THREE.BufferAttribute(new Float32Array(4 * many), 4))
    for (let i = 0; i < columns; i++) for (let j = 0; j < ROWS - 1; j++) { const o = i * ROWS + j; index.push(o, o + 1, o + ROWS, o + 1, o + ROWS + 1, o + ROWS) }
    g.setIndex(index)
    geometry.push(g)
    for (const lap of LAPS) {
      const mesh = new THREE.Mesh(g, material)
      mesh.receiveShadow = true
      mesh.position.set(lap * TILE, -FALLS * lap, 0)
      land.add(mesh)
    }
  }
  let laid = NaN, last = new Float32Array(ROWS)
  /** foam drifts on down the river from where it was beaten up, and thins as it goes */
  function carryFoam(runs, columns) {
    for (let i = 0; i <= columns; i++) {
      const before = last.slice()
      for (let j = 0; j < ROWS; j++) {
        const o = 4 * (i * ROWS + j), east = runs[o], from = clamp(j - (east > 0.4 ? clamp(runs[o + 1] / east, -1.5, 1.5) : 0), 0, ROWS - 1.01), k = Math.floor(from), came = before[k] + (before[k + 1] - before[k]) * (from - k)
        last[j] = runs[o + 2] = Math.max(runs[o + 2], east > 0.25 ? came * Math.exp(-CELL / (2.2 + 2.3 * east)) : 0.9 * runs[o + 2])
      }
    }
  }
  function lay() {
    if (laid === level.value) return
    laid = level.value
    geometry.forEach((g, p) => {
      const { position, normal, runs } = g.attributes
      for (let i = 0, o = 0; i <= columns; i++) for (let j = 0; j < ROWS; j++, o++) {
        const x = (p * columns + i) * CELL, z = centre(x) + (j - (ROWS - 1) / 2) * CELL, y = surfaceAt(x, z), e = 0.4
        const sx = (surfaceAt(x + e, z) - surfaceAt(x - e, z)) / (2 * e), sz = (surfaceAt(x, z + e) - surfaceAt(x, z - e)) / (2 * e), long = Math.hypot(sx, 1, sz), deep = y - groundAt(x, z)
        currentAt(x, z, flow)
        const fast = flow.length(), froude = fast / Math.sqrt(G * Math.max(deep, 0.1)), rising = Math.max((sx * flow.x + sz * flow.y) / (fast + 0.3), 0)
        position.setXYZ(o, x, y, z)
        normal.setXYZ(o, -sx / long, 1 / long, -sz / long)
        runs.setXYZW(o, flow.x, flow.y, clamp(0.9 * smoothstep(froude, 0.55, 1.3) * smoothstep(fast, 1.2, 3) + 2.2 * rising * smoothstep(fast, 0.6, 2), 0, 1), deep)
      }
      carryFoam(runs.array, columns)
      position.needsUpdate = normal.needsUpdate = runs.needsUpdate = true
      g.computeBoundingSphere()
    })
  }
  return { uniforms, lay }
}

export function createCanyon({ renderer, scene, place }) {
  const land = new THREE.Group(), dome = sky(), sun = new THREE.DirectionalLight(0xffeccf, 4.6), river = water(land)
  const stone = sandstone(), rocks = createRocks(land, stone), plants = createPlants(land, sight)
  rock(land, stone)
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
  const ripples = { plop() {} }
  haze.hazeAir.value.set([0.50, 0.50, 0.55, 2400])
  haze.hazeSun.value.set([SUNWARD.x / Math.hypot(SUNWARD.x, SUNWARD.z), SUNWARD.z / Math.hypot(SUNWARD.x, SUNWARD.z), 0.2])
  river.lay()
  return {
    sun, land, plants, sight, stone,
    water: { ripples, reflect() {} },
    fit() {}, draw(eye) { renderer.render(scene, eye) }, listen() {},
    update(dt, here) {
      place.copy(here)
      const lap = Math.floor(here.x / TILE)
      land.position.set(lap * TILE - here.x, -FALLS * lap - datum(here.x), -here.y)
      river.uniforms.uTime.value += dt
      river.lay()
      rocks.settle(here.x, here.y, lap)
      plants.settle(here.x, here.y, lap, dt)
      sun.target.position.set(0, 0, 0)
      sun.position.copy(SUNWARD).multiplyScalar(380)
    },
  }
}
