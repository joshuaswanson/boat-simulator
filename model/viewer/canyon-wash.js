import * as THREE from 'three'
import { FALLS, TILE } from './canyon-land.js'
import { NOISE, ROCK_GLSL } from './canyon-noise.js'
import { hullMap, railOf } from './ripples.js'
import { SMOOTHED } from './field.js'

export const ACROSS = 512, CELL = 0.085, SPAN = ACROSS * CELL
const DECKED = new Set(['kayak'])
const PLOUGHS = 1.6
/** the share of a full wave that a hull pushes up: a kayak slips through where a hull as wide as `PLOUGHS` metres shoulders the water aside */
export const shoulders = ({ half }) => Math.min((2 * half.reduce((a, b) => Math.max(a, b)) / PLOUGHS) ** 2, 1)
const STEP = 1 / 60, turn = 2 * Math.PI / TILE

/** what the boat and the river are, to whatever draws or moves the water about her */
export const boatWater = {
  uRiver: { value: null }, uGround: { value: null }, uLean: { value: null }, uHere: { value: new THREE.Vector2() }, uDrop: { value: 0 },
  uHull: { value: null }, uHullBox: { value: new THREE.Vector3(1, 0, 1) }, uApart: { value: 0 }, uShoulders: { value: 1 }, uToBoat: { value: new THREE.Matrix4() }, uStands: { value: 1 }, uDecked: { value: 0 }, uSwamped: { value: false },
}
export const CENTRE_GLSL = `float centre_(float x) { float t = ${turn.toFixed(9)} * x; return 96.0 + 30.0 * sin(t) + 11.0 * sin(2.0 * t + 1.1) + 5.0 * sin(5.0 * t + 0.4); }`
/** `land` is a place measured along the river from the start of the tile the boat is in */
export const RIVER_GLSL = /* glsl */`
  uniform sampler2D uRiver, uLean, uHull, uGround;
  uniform vec2 uHere;
  uniform float uDrop, uApart, uStands, uDecked;
  uniform bool uSwamped;
  uniform vec3 uHullBox;
  uniform mat4 uToBoat;
  ${CENTRE_GLSL}
  vec2 onRiver_(vec2 land) { return vec2((land.x * 2.0 + 0.5) / 1536.0, ((land.y - centre_(land.x)) * 2.0 + 48.5) / 97.0); }
  /** the current both ways, the height of the surface in the scene, and its depth */
  vec4 river_(vec2 land) { vec2 at = onRiver_(land); vec4 r = texture2D(uRiver, at); r.z += texture2D(uLean, at).w + uDrop - ${(FALLS / TILE).toFixed(8)} * land.x; return r; }
  /** how high the stone stands, and the surface at a height of the scene, both measured from the river's even fall */
  float ground_(vec2 land) { return texture2D(uGround, vec2(land.x / ${TILE.toFixed(1)}, (land.y - centre_(land.x)) / 48.0 + 0.5)).r; }
  float stands_(vec2 land, float y) { return y - uDrop + ${(FALLS / TILE).toFixed(8)} * land.x; }
  /** the river a little way out from its bank, where it runs freely */
  vec2 outFrom_(vec2 land, float by) { float aside = land.y - centre_(land.x); return vec2(land.x, land.y - sign(aside) * min(by, abs(aside))); }
  vec3 aboard_(vec2 land, float y) { return (uToBoat * vec4(land.x - uHere.x, y, land.y - uHere.y, 1.0)).xyz; }
  float sheer_(float along) { return texture2D(uHull, vec2(along / uHullBox.x, 0.5)).g; }
  /** how high water may stand over her before it is shed: a wave runs over the ends of a closed deck */
  float sheds_(float along) { return mix(uHullBox.z, sheer_(along) + 0.5 * smoothstep(0.24, 0.40, abs(along / uHullBox.x - 0.5)), uDecked); }
  /** how far outside her planking a place lies, at its own height on her side */
  float offHull_(vec3 b) {
    float half_ = texture2D(uHull, vec2(b.x / uHullBox.x, clamp((b.y - uHullBox.y) / (uHullBox.z - uHullBox.y), 0.0, 1.0))).r;
    float aside = abs(abs(b.z) - uApart) - half_, past = max(-b.x, b.x - uHullBox.x);
    return (past > 0.0 ? length(vec2(past, max(aside, 0.0))) : aside) + max(uHullBox.y - b.y, 0.0) * 2.0;
  }`

/** The water the boat herself throws about: its height, how fast it rises, its foam, and the air beaten into it.
    It is kept in a frame that drifts with the current under her, so that waves are not smeared by being carried along. */
export function createWash(renderer) {
  const target = () => new THREE.WebGLRenderTarget(ACROSS, ACROSS, { type: SMOOTHED, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  let now = target(), next = target(), owed = 0
  const corner = new THREE.Vector2(NaN, NaN), stored = new THREE.Vector2(NaN, NaN), drift = { x: 0, z: 0 }, was = new THREE.Matrix4(), last = { x: NaN, z: NaN, heading: 0 }
  let overRail = () => false
  const uniforms = { ...boatWater, ...NOISE, uWas: { value: null }, uShift: { value: new THREE.Vector2() }, uCorner: { value: corner }, uBulk: { value: new THREE.Vector2() }, uGoes: { value: new THREE.Vector3() }, uToBoatWas: { value: was }, uWash: { value: 0 }, uTime: { value: 0 } }
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D uWas;
      uniform vec2 uShift, uCorner, uBulk;
      uniform vec3 uGoes;
      uniform mat4 uToBoatWas;
      uniform float uWash, uTime, uShoulders;
      ${ROCK_GLSL}
      ${RIVER_GLSL}
      vec4 was_(vec2 at) { vec2 p = at + uShift; return p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 ? vec4(0.0) : texture2D(uWas, p); }
      float speck_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        const float e = 1.0 / ${ACROSS}.0, CELL_ = ${CELL.toFixed(4)};
        vec2 land = uCorner + vUv * ${SPAN.toFixed(4)}, off = land - uHere;
        vec4 r = river_(land);
        vec2 from = vUv - (r.xy - uBulk) * ${(STEP / SPAN).toFixed(9)};
        vec4 c = was_(from), w = was_(from - vec2(e, 0.0)), a = was_(from + vec2(e, 0.0)), n = was_(from - vec2(0.0, e)), s = was_(from + vec2(0.0, e));
        float h = c.r, v = c.g, still = stands_(land, r.z), deep = still + h - ground_(land);
        vec4 dry = step(vec4(still), vec4(ground_(land - vec2(CELL_, 0.0)), ground_(land + vec2(CELL_, 0.0)), ground_(land - vec2(0.0, CELL_)), ground_(land + vec2(0.0, CELL_))));
        w.r = mix(w.r, h, dry.x); a.r = mix(a.r, h, dry.y); n.r = mix(n.r, h, dry.z); s.r = mix(s.r, h, dry.w);
        float around = w.r + a.r + n.r + s.r - 4.0 * h;
        v += around * ${(1.9 ** 2 / CELL ** 2 * STEP).toFixed(4)};
        v = v * 0.994 + (w.g + a.g + n.g + s.g - 4.0 * c.g) * 0.030;
        h = (h + v * ${STEP.toFixed(6)}) * 0.9985;

        vec3 b = aboard_(land, r.z + h);
        float s_ = offHull_(b), churned = 0.0, beaten = 0.0;
        if (s_ < 2.0 && b.y < uHullBox.z + 0.4) {
          const float d = 0.10;
          vec2 out_ = vec2(offHull_(aboard_(land + vec2(d, 0.0), r.z + h)) - offHull_(aboard_(land - vec2(d, 0.0), r.z + h)), offHull_(aboard_(land + vec2(0.0, d), r.z + h)) - offHull_(aboard_(land - vec2(0.0, d), r.z + h)));
          out_ /= max(length(out_), 1e-4);
          vec2 past = uGoes.xy + uGoes.z * vec2(off.y, -off.x) - r.xy;
          float meets = dot(past, out_), slides = length(past - meets * out_), ring = smoothstep(-0.22, -0.02, s_) * (1.0 - smoothstep(0.02, 0.42, s_)), plunge = clamp((uToBoatWas * vec4(off.x, r.z + h, off.y, 1.0)).y - b.y, -0.12, 0.12) / -${STEP.toFixed(6)};
          float pile = uShoulders * clamp(0.085 * meets * abs(meets) + 0.02 * meets, -0.28, 0.55) * (0.85 + 0.3 * n_(vec3(land * 1.4, uTime * 0.7)));
          h = mix(h, pile, 0.20 * ring);
          v += uShoulders * ring * clamp(plunge, -3.0, 3.0) * 0.10;
          h *= 1.0 - 0.30 * (1.0 - smoothstep(-0.5, -0.2, s_));
          float rubs = smoothstep(0.5, 2.6, abs(meets)) + 0.55 * smoothstep(1.0, 4.0, slides), slams = smoothstep(0.35, 1.8, abs(plunge));
          churned = uShoulders * ring * (0.10 * rubs + 0.16 * slams) * (0.35 + 1.3 * speck_(floor(land * 11.0) + floor(uTime * 30.0)));
          beaten = uShoulders * ring * (0.05 * rubs + 0.10 * slams);
        }
        float astern = -b.x, jet = uWash * smoothstep(-0.2, 0.4, astern) * (1.0 - smoothstep(1.5, 5.5, astern)) * (1.0 - smoothstep(0.3, 1.0, abs(b.z) / (0.35 + 0.16 * max(astern, 0.0) + uApart)));
        v += jet * 0.55 * (n_(vec3(land * 4.5, uTime * 7.0)) - 0.5);
        h *= 1.0 - 0.06 * jet;
        churned += 0.075 * jet * speck_(floor(land * 9.0) + floor(uTime * 24.0));
        beaten += 0.06 * jet;
        churned += 0.05 * smoothstep(0.55, 1.5, abs(v));

        churned += 0.07 * max(max(dry.x, dry.y), max(dry.z, dry.w)) * smoothstep(0.06, 0.45, abs(v));

        float open = smoothstep(-0.04, 0.03, deep);
        vec2 rim = min(vUv, 1.0 - vUv);
        float edge = mix(0.93, 1.0, smoothstep(0.0, 0.05, min(rim.x, rim.y)));
        float foam = mix(c.b, 0.25 * (w.b + a.b + n.b + s.b), 0.06) * mix(0.984, 0.9915, smoothstep(0.1, 0.7, c.b)) + churned * (1.0 - smoothstep(0.7, 1.0, c.b));
        float air = mix(c.a, 0.25 * (w.a + a.a + n.a + s.a), 0.12) * 0.9955 + beaten * (1.0 - smoothstep(0.6, 1.0, c.a));
        gl_FragColor = vec4(clamp(h, -0.5, 0.7) * open * edge, clamp(v, -5.0, 5.0) * open * edge, min(foam, 1.0) * open, min(air, 1.0) * open);
      }` }))
  sheet.frustumCulled = false
  scene.add(sheet)
  return {
    corner, get map() { return now.texture },
    fit(hull, shape) {
      boatWater.uHull.value?.dispose()
      boatWater.uHull.value = hullMap(hull)
      overRail = railOf(hull, shape)
      boatWater.uHullBox.value.set(hull.length, hull.bottom, hull.top)
      boatWater.uApart.value = shape.apart
      boatWater.uShoulders.value = shoulders(hull)
      boatWater.uDecked.value = DECKED.has(hull.kind) ? 1 : 0
      last.x = NaN
    },
    /** `here` is where she is on the land and `current` how the river runs there */
    update(dt, here, lap, boat, toBoat, current) {
      boatWater.uSwamped.value = overRail(toBoat)
      const { uHere, uToBoat } = boatWater, leapt = !(Math.hypot(here.x - last.x, here.y - last.z) < 3)
      uHere.value.set(here.x - lap * TILE, here.y)
      if (leapt) { Object.assign(last, { x: here.x, z: here.y, heading: boat.heading }); uToBoat.value.copy(toBoat); was.copy(toBoat); stored.set(NaN, NaN) }
      if (dt <= 0) { place(here, lap); return }
      const spun = Math.atan2(Math.sin(boat.heading - last.heading), Math.cos(boat.heading - last.heading))
      uniforms.uGoes.value.set((here.x - last.x) / dt, (here.y - last.z) / dt, spun / dt)
      Object.assign(last, { x: here.x, z: here.y, heading: boat.heading })
      uniforms.uBulk.value.copy(current)
      uniforms.uWash.value = boat.wash >= 1 ? Math.min(boat.pace / 4, 1.4) : 0
      const steps = Math.min(Math.floor((owed += dt) / STEP), 4)
      owed = Math.min(owed - steps * STEP, STEP)
      for (let k = 0; k < steps; k++) {
        drift.x += current.x * dt / steps
        drift.z += current.y * dt / steps
        const x = Math.floor((here.x - drift.x - SPAN / 2) / CELL), z = Math.floor((here.y - drift.z - SPAN / 2) / CELL)
        uniforms.uShift.value.set(Number.isNaN(stored.x) ? 9 : (x - stored.x) / ACROSS, Number.isNaN(stored.y) ? 9 : (z - stored.y) / ACROSS)
        stored.set(x, z)
        place(here, lap)
        was.copy(k ? toBoat : uToBoat.value)
        uToBoat.value.copy(toBoat)
        uniforms.uTime.value = (uniforms.uTime.value + STEP) % 97
        uniforms.uWas.value = now.texture
        renderer.setRenderTarget(next)
        renderer.render(scene, eye)
        ;[now, next] = [next, now]
      }
      renderer.setRenderTarget(null)
    },
  }
  function place(here, lap) { if (!Number.isNaN(stored.x)) corner.set(stored.x * CELL + drift.x - lap * TILE, stored.y * CELL + drift.z) }
}
