import * as THREE from 'three'
import { ALONG, CELL, FALLS, TILE, centre, currentAt, groundAt, level, surfaceAt } from './canyon-land.js'
import { FROTH_GLSL, createFroth } from './canyon-froth.js'
import { NOISE, ROCK_GLSL } from './canyon-noise.js'
import { LAPS, PIECES, SUNWARD } from './canyon-scale.js'
import { ACROSS, RIVER_GLSL, CELL as FINE, SPAN, boatWater, createWash } from './canyon-wash.js'
import { lace } from './sea.js'
import { createReflection, UNREFLECTED } from './ripples.js'
import { createField, updateField } from './field.js'

const { clamp, smoothstep } = THREE.MathUtils, G = 9.81, ROWS = 97
const PATCH = 32, PATCH_CELLS = 256
/** how fast the broad patches of foam drift, as a share of the fine ones on top */
const LAGS = 0.8
/** water hides the water behind it, so it is drawn from here outwards, before all else that is seen through */
const NEAREST_FIRST = -10000

/** the river's skin, which carries its foam and ripples along with the current */
export function createWater({ renderer, scene, land }) {
  const wash = createWash(renderer), reflection = createReflection(renderer, scene)
  const river = new Float32Array(4 * ALONG * ROWS), leans = new Float32Array(4 * ALONG * ROWS), [flows, lean] = [river, leans].map(data => Object.assign(createField(data, ALONG, ROWS, THREE.RGBAFormat), { wrapS: THREE.RepeatWrapping }))
  boatWater.uRiver.value = flows
  boatWater.uLean.value = lean
  const stretches = new Float32Array(4 * ALONG), stretch = Object.assign(createField(stretches, ALONG, 1, THREE.RGBAFormat), { wrapS: THREE.RepeatWrapping })
  const moved = new THREE.Vector2()
  let pace = 1, lapped = 0
  const geometry = [], uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...NOISE, uTime: { value: 0 }, uCarried: { value: new THREE.Vector2() }, uStretch: { value: stretch }, uSunward: { value: SUNWARD }, ...boatWater, uSim: { value: null }, uLace: lace, uFroth: { value: createFroth(renderer) }, uCorner: { value: wash.corner }, uPatch: { value: new THREE.Vector2() }, uMirror: { value: reflection.target.texture }, uSeen: { value: reflection.seen } }
  const surface = defines => new THREE.ShaderMaterial({ defines, uniforms, lights: true, side: THREE.DoubleSide, transparent: true, forceSinglePass: true,
    vertexShader: `#include <common>
#include <shadowmap_pars_vertex>
attribute vec4 runs; attribute vec2 aside; varying float vCarried; uniform sampler2D uStretch; uniform vec2 uCarried; varying vec2 vRiver; varying float vBends; varying vec3 vAt, vLand, vUp; varying vec4 vRuns; varying float vSpills; uniform vec2 uPatch, uCorner; uniform sampler2D uSim; uniform float uTime;${ROCK_GLSL}
${RIVER_GLSL}
${FROTH_GLSL}
      /** the water slops up and down against its banks, harder where it runs hard */
      float slops_(vec2 land, float deep) {
        vec2 by = onRiver_(outFrom_(land, 1.3)); float fast = length(texture2D(uRiver, by).xy), wild = texture2D(uLean, by).z;
        float k = n_(vec3(land * 0.55, uTime * 0.9)) + 0.6 * n_(vec3(land * 1.25 + 7.0, uTime * 1.7)) - 0.8;
        return k * (0.04 + 0.02 * min(fast, 4.0) + 0.14 * wild) * (1.0 - smoothstep(0.5, 1.8, deep));
      }
      float heaped_(vec2 by, vec4 runs, float fine) {
        float stretched = by.x + texture2D(uStretch, vec2(by.x / ${TILE}.0, 0.5)).r;
        return 0.55 * smoothstep(0.15, 0.8, runs.z) * heaves_(vec2(stretched - uCarried.x, by.y), vec2(stretched - uCarried.y, by.y), fine);
      }
      void main() {
        vSpills = 0.0;
        #ifdef CLOSE
          vec2 spot = position.xz + uPatch;
          vec4 river = river_(spot), leans = texture2D(uLean, onRiver_(spot)), w = vec4(spot.x - uHere.x, river.z, spot.y - uHere.y, 1.0);
          vUp = normalize(vec3(-leans.x, 1.0, -leans.y));
          vRuns = vec4(river.xy, leans.z, river.w);
          vRiver = vec2(spot.x, spot.y - centre_(spot.x));
          vBends = centre_(spot.x + 0.5) - centre_(spot.x - 0.5);
          vec2 simAt = (spot - uCorner) / ${SPAN.toFixed(4)};
          if (all(greaterThan(simAt, vec2(0.0))) && all(lessThan(simAt, vec2(1.0)))) w.y += texture2D(uSim, simAt).r;
          vec2 rim = ${(PATCH / 2).toFixed(1)} - abs(position.xz);
          w.y += slops_(spot, river.w) + heaped_(vRiver, vRuns, smoothstep(0.0, 3.0, min(rim.x, rim.y)));
          vec3 b = (uToBoat * w).xyz;
          float over = b.y - sheds_(b.x) + 0.02 - 0.8 * max(offHull_(vec3(b.x, min(b.y, uHullBox.z), b.z)), 0.0);
          if (over > 0.0) { float sheds = min(over, 1.6) / max(uToBoat[1][1], 0.4) * uStands; w.y -= sheds; vSpills = sheds; }
          vLand = vec3(spot.x, w.y, spot.y);
          vec3 normal = vUp;
        #else
          vec4 w = modelMatrix * vec4(position, 1.0);
          vLand = vec3(w.x + uHere.x, position.y, w.z + uHere.y); vUp = normal; vRuns = runs; vRiver = vec2(vLand.x, aside.x); vBends = aside.y; w.y += slops_(vLand.xz, runs.w) + heaped_(vRiver, vRuns, 0.0);
        #endif
        vCarried = texture2D(uStretch, vec2(vRiver.x / ${TILE}.0, 0.5)).r;
        vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; vec4 worldPosition = w; vec3 transformedNormal = normalMatrix * normal;
#include <shadowmap_vertex>
}`,
    fragmentShader: `#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec2 vRiver; varying float vBends; varying vec3 vAt, vLand, vUp; varying vec4 vRuns; varying float vSpills, vCarried; uniform float uTime; uniform vec2 uCarried; uniform vec3 uSunward; uniform vec2 uPatch, uCorner; uniform sampler2D uSim, uMirror, uLace; uniform mat4 uSeen;${ROCK_GLSL}
${RIVER_GLSL}
${FROTH_GLSL}
      float relief(vec2 p) { return n_(vec3(p * 0.9, 0.45 * uTime)) * 0.55 + n_(vec3(p * 2.3, 4.0 + 0.8 * uTime)) * 0.28 + n_(vec3(p * 5.9, 9.0)) * 0.13 + n_(vec3(p * 14.0, 2.0)) * 0.05; }
      vec4 layer(vec2 p) { const float e = 0.06; float c = relief(p); return vec4(relief(p + vec2(e, 0.0)) - c, relief(p + vec2(0.0, e)) - c, c, n_(vec3(p * 3.1, 20.0)) * 0.5 + n_(vec3(p * 8.3, 31.0)) * 0.32 + n_(vec3(p * 21.0, 40.0)) * 0.18) / vec4(e, e, 1.0, 1.0); }
      void main() {
        float high = stands_(vLand.xz, vAt.y), deep = high - ground_(vLand.xz);
        const float d = 0.28;
        vec2 climbs = vec2(ground_(vLand.xz + vec2(d, 0.0)) - ground_(vLand.xz - vec2(d, 0.0)), ground_(vLand.xz + vec2(0.0, d)) - ground_(vLand.xz - vec2(0.0, d))) / (2.0 * d);
        float shore = max(deep, 0.0) / max(length(climbs), 0.30);
        vec2 ashore = climbs / max(length(climbs), 0.05), by = onRiver_(outFrom_(vLand.xz, 1.3));
        float beats = clamp(0.17 * length(texture2D(uRiver, by).xy) + 0.9 * texture2D(uLean, by).z, 0.0, 1.0);
        float touches = 0.0, hides = 0.0;
        vec4 sim = vec4(0.0);
        vec2 tilt = vec2(0.0), simAt = (vLand.xz - uCorner) / ${SPAN.toFixed(4)}, rim = min(simAt, 1.0 - simAt);
        float inside = smoothstep(0.0, 0.05, min(rim.x, rim.y));
        if (inside > 0.0) {
          const float e = 1.0 / ${ACROSS}.0;
          sim = texture2D(uSim, simAt) * inside;
          tilt = vec2(texture2D(uSim, simAt + vec2(e, 0.0)).r - texture2D(uSim, simAt - vec2(e, 0.0)).r, texture2D(uSim, simAt + vec2(0.0, e)).r - texture2D(uSim, simAt - vec2(0.0, e)).r) * inside / ${(2 * FINE).toFixed(3)};
          tilt /= 1.0 + 0.5 * length(tilt);
        }
        #ifdef CLOSE
          vec3 hers = (uToBoat * vec4(vAt, 1.0)).xyz;
          float off = offHull_(hers);
          if (!uSwamped && off < -0.012 && hers.y < mix(uHullBox.z + 0.05, sheer_(hers.x), uDecked)) discard;
          touches = exp(-max(off, 0.0) * 3.5);
          hides = exp(-max(off, 0.0) * 9.0);
        #else
          if (max(abs(vLand.x - uPatch.x), abs(vLand.z - uPatch.y)) < ${(PATCH / 2 - 0.5).toFixed(2)}) discard;
        #endif
        float laps = shore > 3.5 ? 0.0 : sin(7.5 * shore + 2.6 * uTime + 9.0 * n_(vec3(vLand.xz * 0.6, uTime * 0.25))) * exp(-1.5 * shore) * smoothstep(0.0, 0.12, shore) * (0.10 + 0.16 * beats);
        tilt += ashore * laps;
        vec3 up = normalize(vUp + vec3(-tilt.x, 0.0, -tilt.y));
        vec2 flow = vRuns.xy; float speed = length(flow), stretched = vRiver.x + vCarried;
        vec2 whole = vec2(stretched - uCarried.x, vRiver.y), lags = vec2(stretched - uCarried.y, vRiver.y);
        vec4 l = layer(whole);
        float away = distance(vAt, cameraPosition), rough = (0.05 + 0.055 * speed + 0.35 * vRuns.z) / (1.0 + away * 0.02);
        vec3 n = normalize(up + vec3(-l.x, 0.0, -l.y) * rough), toEye = normalize(cameraPosition - vAt);
        float facing = max(dot(n, toEye), 0.0), shiny = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec3 r = reflect(-toEye, n); r.y = abs(r.y);
        vec3 above = mix(vec3(0.45, 0.58, 0.72), vec3(0.085, 0.24, 0.60), pow(r.y, 0.55)), walls = vec3(0.30, 0.125, 0.065) * (0.5 + 0.9 * n_(vec3(r.x * 9.0, r.y * 22.0, r.z * 9.0)));
        vec3 mirror = mix(walls, above, smoothstep(0.45, 0.72, r.y + 0.35 * abs(r.x)));
        float flat_ = (1.0 - smoothstep(0.12, 0.5, vRuns.z)) * (1.0 - smoothstep(0.25, 0.8, abs(vAt.y))) * smoothstep(0.80, 0.97, vUp.y);
        if (flat_ > 0.0) {
          vec3 seen = vec3(0.0);
          for (int i = 0; i < 4; i++) {
            float share = (float(i) + 0.5) / 2.0 - 1.0;
            vec3 m = normalize(n + vec3(0.02 * share * toEye.x - 0.012 * share * l.y, 0.0, 0.02 * share * toEye.z + 0.012 * share * l.x)), g = reflect(-toEye, m);
            g.y = max(g.y, 0.02);
            vec4 q = uSeen * vec4(vAt.x + g.x * 14.0, max(vAt.y, 0.0) + g.y * 14.0, vAt.z + g.z * 14.0, 1.0);
            seen += min(texture2D(uMirror, q.xy / q.w).rgb, vec3(9.0)) / 4.0;
          }
          mirror = mix(mirror, seen, flat_);
        }
        vec3 body = mix(vec3(0.105, 0.066, 0.036), vec3(0.052, 0.066, 0.034), 1.0 - exp(-2.2 * max(deep, 0.0))) * (0.7 + 0.6 * max(vUp.y, 0.0));
        body += vec3(0.05, 0.10, 0.065) * smoothstep(0.08, 0.5, 1.0 - vUp.y);
        float lit = getShadowMask();
        body *= (0.45 + 0.55 * lit) * (1.0 - 0.55 * hides);
        body = mix(body, vec3(0.20, 0.27, 0.22) * (0.4 + 0.6 * lit), 0.75 * smoothstep(0.02, 0.6, sim.a));
        body *= clamp(1.0 - 1.3 * dot(tilt, normalize(uSunward.xz)), 0.6, 1.5);
        mirror *= 1.0 - 0.5 * hides;
        shiny *= 1.0 - 0.75 * smoothstep(0.15, 0.6, vRuns.z);
        mirror *= 1.0 - 0.45 * exp(-9.0 * shore);
        float clear_ = exp(-1.7 * max(deep, 0.0) / max(toEye.y, 0.24)) * (1.0 - shiny);
        vec3 c = mix(body, mirror, shiny) + lit * vec3(1.0, 0.90, 0.76) * 2.2 * (1.0 - smoothstep(0.1, 0.5, vRuns.z + 1.5 * sim.b + sim.a)) * pow(max(dot(r, uSunward), 0.0), 260.0);
        vec2 runsBy = vec2(flow.x, flow.y - vBends * flow.x) / 0.7;
        vec4 froth = froth_(whole, lags);
        float churn = clamp(max(vRuns.z, max(0.82 * sim.b, 0.8 * smoothstep(0.03, 0.4, vSpills))) + 0.10 * sim.b, 0.0, 1.0);
        if (shore < 4.0) {
          float reach = (0.05 + 0.62 * beats) * (0.25 + 1.5 * n_(vec3(vRiver * vec2(0.9, 1.4) - runsBy * 0.1, uTime * 0.8))), edge = 1.0 - smoothstep(0.25 * reach, reach, shore), scum = exp(-0.9 * shore) * smoothstep(0.50, 0.78, n_(vec3(vRiver * 0.45 - runsBy * 0.15, uTime * 0.12 + 30.0)));
          churn = max(churn, max(edge * (0.30 + 0.62 * beats), scum * (0.20 + 0.45 * beats)));
        }
        float thick = smoothstep(0.35, 0.80, churn), near = 1.0 - smoothstep(4.0, 22.0, away);
        vec2 torn = vec2(0.9 * n_(vec3(whole * 0.8, 3.0)) + 0.35 * n_(vec3(whole * 2.9, 8.0)), 0.7 * n_(vec3(whole * 0.9, 17.0)) + 0.3 * n_(vec3(whole * 3.3, 23.0)));
        float web = texture2D(uLace, (whole + torn) / vec2(5.3, 1.9)).r, bubbles = texture2D(uFroth, whole / 0.55).a;
        float patches = texture2D(uFroth, lags / vec2(31.0, 13.0)).r, strands = texture2D(uLace, (lags + 0.6 * torn).yx / vec2(1.1, 4.1)).r;
        float stirred = churn * mix(0.58, 1.08, smoothstep(0.30, 0.68, patches)), need = mix(0.86, 0.33, pow(stirred, 0.75)), knit = froth.w + 0.21 * (web - 0.34) + 0.16 * thick * (strands - 0.34);
        float air = clamp((knit - need) / mix(0.20, 0.50, thick), 0.0, 1.0), milk = smoothstep(-0.20, 0.30, knit - need) * smoothstep(0.02, 0.25, churn), foam = smoothstep(0.34, 1.0, air);
        vec3 heaped = normalize(up + vec3(-froth.y, 0.0, -froth.z) * mix(0.35, 0.75, thick));
        float sunny = lit * max(dot(heaped, uSunward), 0.0) * (1.0 - 0.35 * hides);
        vec3 light = vec3(0.34, 0.375, 0.38) * (0.7 + 0.3 * heaped.y) + vec3(1.0, 0.955, 0.87) * 0.72 * sunny;
        c = mix(c, mix(vec3(0.13, 0.205, 0.135), vec3(0.47, 0.61, 0.50), air) * light, 0.85 * milk);
        c = mix(c, vec3(0.93, 0.95, 0.93) * light * mix(1.0, 0.74 + 0.46 * bubbles, near), foam * 0.94);
        float covers = 1.0 - clear_ * (1.0 - 0.85 * milk) * (1.0 - foam * 0.94);
        if (toEye.y < 0.0) {
          float opens = smoothstep(0.50, 0.82, -toEye.y + 1.6 * dot(n.xz, toEye.xz));
          vec3 inside_ = vec3(0.060, 0.092, 0.046) * (0.55 + 0.45 * lit) * (0.8 + 0.9 * l.z);
          c = mix(mix(inside_, vec3(0.62, 0.74, 0.76) * (0.45 + 0.55 * lit), 0.85 * opens), vec3(0.34, 0.42, 0.34) * (0.35 + 0.65 * lit), 0.8 * max(milk * 0.6, foam));
          covers = mix(1.0, 0.72, opens);
        }
        gl_FragColor = vec4(c, covers);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
  const material = surface({}), closeBy = new THREE.Mesh(new THREE.PlaneGeometry(PATCH, PATCH, PATCH_CELLS, PATCH_CELLS).rotateX(-Math.PI / 2), surface({ CLOSE: 1 })), meshes = [closeBy]
  Object.assign(closeBy, { receiveShadow: true, frustumCulled: false })
  scene.add(closeBy)
  const pieces = [], columns = ALONG / PIECES, flow = new THREE.Vector2()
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
      meshes.push(mesh)
      pieces.push({ mesh, middle: (lap + (p + 0.5) / PIECES) * TILE })
    }
  }
  for (const mesh of meshes) mesh.layers.set(UNREFLECTED)
  closeBy.renderOrder = NEAREST_FIRST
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
  /** how far ahead or behind the current has drawn out whatever it carries: what drifts past at one even pace is stretched where the river runs fast and bunches up where it is slow */
  function drawOut() {
    const speeds = Float32Array.from({ length: ALONG }, (_, k) => {
      let sum = 0, total = 1e-3
      for (let j = 0; j < ROWS; j++) { const fast = Math.max(river[4 * (j * ALONG + k)], 0); sum += fast ** 3; total += fast ** 2 }
      return sum / total
    }), SMOOTH = 10, near = (k, d) => speeds[(k + d + ALONG) % ALONG], even = speeds.map((_, k) => { let sum = 0; for (let d = -SMOOTH; d <= SMOOTH; d++) sum += near(k, d); return sum / (2 * SMOOTH + 1) })
    const usual = even.reduce((a, b) => a + b, 0) / ALONG, takes = even.map(v => 1 / clamp(v, 0.55 * usual, 1.8 * usual)), whole = takes.reduce((a, b) => a + b, 0)
    pace = ALONG / whole
    let gone = 0
    takes.forEach((time, k) => { stretches[4 * k] = (gone + time / 2) * pace * CELL - (k + 0.5) * CELL; gone += time })
    updateField(stretch)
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
        runs.setXYZW(o, flow.x, flow.y, clamp(0.9 * smoothstep(froude, 0.55, 1.3) * smoothstep(fast, 1.2, 3) + 2.2 * rising * smoothstep(fast, 0.6, 2) + 0.6 * smoothstep(fast, 3.2, 7), 0, 1), deep)
      }
      carryFoam(runs.array, columns)
      for (let i = 0; i < columns; i++) for (let j = 0; j < ROWS; j++) {
        const k = p * columns + i, o = i * ROWS + j, t = 4 * (j * ALONG + k)
        const high = position.getY(o) + FALLS * k * CELL / TILE, whole = Math.round(4 * high) / 4
        river.set([runs.getX(o), runs.getY(o), whole, runs.getW(o)], t)
        leans.set([-normal.getX(o) / normal.getY(o), -normal.getZ(o) / normal.getY(o), runs.getZ(o), high - whole], t)
      }
      position.needsUpdate = normal.needsUpdate = runs.needsUpdate = true
      g.computeBoundingSphere()
    })
    updateField(flows)
    updateField(lean)
    drawOut()
  }
  lay()
  const current = new THREE.Vector2(), deck = new THREE.Vector3()
  return {
    uniforms, wash, ripples: { plop() {} },
    fit: (hull, shape) => wash.fit(hull, shape),
    update(dt, here, lap, drop, boat, toBoat) {
      lay()
      uniforms.uTime.value += dt
      uniforms.uCarried.value.add(moved.set(pace * dt - (lap - lapped) * TILE, LAGS * pace * dt - (lap - lapped) * TILE))
      lapped = lap
      boatWater.uDrop.value = drop
      currentAt(here.x, here.y, current)
      wash.update(dt, here, lap, boat, toBoat, current)
      uniforms.uSim.value = wash.map
      for (const { mesh, middle } of pieces) mesh.renderOrder = NEAREST_FIRST + 1 + Math.abs(middle - boatWater.uHere.value.x)
      const step = PATCH / PATCH_CELLS, { x, y } = boatWater.uHere.value
      uniforms.uPatch.value.set(Math.round(x / step) * step, Math.round(y / step) * step)
      const { uHullBox, uStands, uToBoat } = boatWater
      deck.set(0, surfaceAt(here.x, here.y) + FALLS * lap + drop, 0).applyMatrix4(uToBoat.value)
      uStands.value = boatWater.uSwamped.value ? 0 : 1 - smoothstep(deck.y - uHullBox.value.z, 0.35, 0.8)
    },
    reflect(camera, share) { reflection.draw(camera, 0.7 * share) },
  }
}

