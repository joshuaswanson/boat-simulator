import * as THREE from 'three'
import { level } from './level.js'
import { SMOOTHED, createField } from './field.js'
import { NOISE_GLSL } from './swamp-sky.js'

export const ACROSS = 512
const FINE = 0.1
const STEP = 1 / 60
export const UNREFLECTED = 1

function fullScreen(fragmentShader, uniforms) {
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader }))
  mesh.frustumCulled = false
  scene.add(mesh)
  return { uniforms, render: renderer => renderer.render(scene, eye) }
}

/** the bow shoulders water aside, and the screw or the oars churn what closes in astern */
const WAKE = /* glsl */`
      float bow = smoothstep(0.62, 0.95, along) * (1.0 - smoothstep(1.0, 1.0 + 0.9 / uSpan.y, along)) * smoothstep(-0.15, 0.10, off_) * (1.0 - smoothstep(0.25, 0.75, off_));
      v += bow * min(pace * pace * 0.05, 1.0) * min(uSpan.z, 2.2) * 0.9 * (0.45 + 1.25 * sin(uTime * 6.2831853 * pace / (0.9 + 0.045 * min(pace * pace, 60.0)) + 2.0 * smooth_(land * 0.6)));
      float churned = smoothstep(0.0, 0.4, astern) * (1.0 - smoothstep(1.0, 3.0 + 0.9 * pace, astern)) * (1.0 - smoothstep(0.25, 0.85, abs(at.y) / (0.75 * broad + 0.05 * astern))), quick = smoothstep(0.7, 5.0, pace);
      v += churned * uWash * quick * 0.75 * (hash_(floor(land * 5.0) + floor(uTime * 20.0)) + 0.6 * smooth_(land * 2.3 + uTime * 5.0) - 0.8);`
const TRAIL = /* glsl */`
      float breaks = smoothstep(0.55, 1.6, abs(v)) * smoothstep(1.5, 5.0, pace), slaps = smoothstep(0.35, 1.1, abs(v)) * (1.0 - smoothstep(0.1, 0.5, bed.b)), spot = hash_(floor(land * 7.0) + floor(uTime * 24.0));
      froth = mix(c.a, (l.a + r.a + d.a + u.a) * 0.25, 0.10) * mix(0.9925, 0.9965, smoothstep(0.1, 0.6, c.a)) + (1.0 - smoothstep(0.45, 0.95, c.a)) * (churned * uWash * (0.010 + 0.030 * quick) * quick * (1.0 + 0.10 * pace) * (0.35 + 1.3 * smooth_(vec2(at.x * 0.35 + uTime * pace * 0.35, at.y * 2.2))) + bow * 0.060 * smoothstep(1.8, 5.5, pace) + 0.030 * breaks + 0.030 * slaps) * spot;`

/** ripples about the boat: height, its speed, how far weed has been pushed aside, and froth */
/** `cell` is how finely the water is felt; with `wakes`, boats that move under power raise real waves and leave a white trail */
export function createRipples(renderer, ground, tile, { cell: CELL = FINE, wakes = false } = {}) {
  const SPAN = ACROSS * CELL
  const target = () => new THREE.WebGLRenderTarget(ACROSS, ACROSS, { type: SMOOTHED, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  let now = target(), next = target(), owed = 0
  const corner = new THREE.Vector2(NaN, NaN), wanted = new THREE.Vector2(), plops = Array.from({ length: 4 }, () => new THREE.Vector4())
  const pass = fullScreen(/* glsl */`
    uniform sampler2D uWas, uGround;
    uniform sampler2D uBody;
    uniform vec2 uShift, uCorner, uBoat;
    uniform vec4 uSpan;
    uniform vec4 uWay, uPlops[4];
    uniform float uTime, uLevel, uWash;
    varying vec2 vUv;
    ${NOISE_GLSL}
    vec4 was(vec2 at) { vec2 p = at + uShift; return p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 ? vec4(0.0) : texture2D(uWas, p); }
    void main() {
      const float e = 1.0 / ${ACROSS}.0;
      vec4 c = was(vUv), l = was(vUv - vec2(e, 0.0)), r = was(vUv + vec2(e, 0.0)), d = was(vUv - vec2(0.0, e)), u = was(vUv + vec2(0.0, e));
      vec2 land = uCorner + vUv * ${SPAN.toFixed(3)}, off = land - uBoat, at = vec2(off.x * uWay.x - off.y * uWay.y, off.x * uWay.y + off.y * uWay.x);
      vec4 bed = texture2D(uGround, land / ${tile}.0);
      bed.r -= uLevel;
      float open = (1.0 - smoothstep(0.35, 0.75, bed.g)) * (1.0 - smoothstep(-0.10, 0.02, bed.r));
      float v = c.g + (l.r + r.r + d.r + u.r - 4.0 * c.r) * ${(2.1 ** 2 / CELL ** 2 * STEP).toFixed(4)}, pace = uWay.z, blown = uWay.w;
      v = v * 0.9935 + (l.g + r.g + d.g + u.g - 4.0 * c.g) * ${wakes ? '0.018' : '0.045'};
      float h = c.r + v * ${STEP.toFixed(6)};
      h *= 0.9990;
      float along = (at.x - uSpan.x) / uSpan.y, lies = step(0.0, along) * step(along, 1.0), body = texture2D(uBody, vec2(clamp(along, 0.0, 1.0), 0.5)).r, off_ = abs(abs(at.y) - uSpan.w) - body;
      float hull = lies * smoothstep(0.0, 0.03, body) * (1.0 - smoothstep(-0.30 * min(body, 1.1), 0.0, off_)), sunk = -0.09 * min(uSpan.z, 1.8) * mix(1.0, 0.55, smoothstep(4.0, 12.0, pace))${wakes ? ' * (1.0 + 1.5 * smoothstep(1.0, 5.0, pace))' : ''};
      h = mix(h, sunk, 0.42 * hull);
      v = mix(v, 0.0, 0.30 * hull);
      float astern = uSpan.x - at.x, broad = uSpan.z + uSpan.w, spread = 0.78 * broad + 0.16 * astern, behind = smoothstep(0.0, 0.5, astern) * (1.0 - smoothstep(2.0, 9.0, astern)) * (1.0 - smoothstep(0.4, 1.0, abs(at.y) / spread));
      vec2 gusts = vec2(at.x * 1.25 + uTime * 6.5, at.y * 1.9);
      v += behind * blown * 0.20 * (smooth_(gusts) + 0.5 * smooth_(gusts * 2.1 + 7.0) - 0.75);
      for (int i = 0; i < 4; i++) { float far = distance(land, uPlops[i].xy); v -= uPlops[i].z * exp(-far * far / (uPlops[i].w * uPlops[i].w)); }
      ${wakes ? WAKE : ''}
      h *= open; v *= open;
      vec2 rim = min(vUv, 1.0 - vUv);
      float edge = smoothstep(0.0, 0.06, min(rim.x, rim.y));
      h *= mix(0.94, 1.0, edge); v *= mix(0.94, 1.0, edge);
      float near = (l.b + r.b + d.b + u.b) * 0.25, brushed = smoothstep(-0.12, 0.0, along) * (1.0 - smoothstep(1.0, 1.10, along)) * (1.0 - smoothstep(-0.05, 0.38 + 0.03 * pace, off_));
      float clear = max(mix(c.b, near, 0.06) * 0.99985, max(brushed, 0.98 * smoothstep(0.35, 0.7, behind * blown)));
      float edges = lies * smoothstep(-0.28, -0.08, off_) * (1.0 - smoothstep(0.06, 0.40, off_)) * (1.0 - smoothstep(0.80, 0.93, along)) * smoothstep(2.5, 9.0, pace);
      float froth = mix(c.a, (l.a + r.a + d.a + u.a) * 0.25, 0.22) * 0.984 + (edges * 0.065 + behind * 0.040 * smoothstep(2.0, 9.0, pace) + behind * blown * 0.012) * hash_(floor(land * 9.0) + floor(uTime * 30.0));
      ${wakes ? TRAIL : ''}
      gl_FragColor = vec4(clamp(h, -0.4, 0.4), clamp(v, -4.0, 4.0), clear, min(froth, 1.0) * open);
    }`, { uLevel: level, uWas: { value: null }, uGround: { value: ground }, uShift: { value: new THREE.Vector2() }, uCorner: { value: corner }, uBody: { value: null }, uSpan: { value: new THREE.Vector4() }, uBoat: { value: new THREE.Vector2() }, uWash: { value: 0 }, uWay: { value: new THREE.Vector4() }, uPlops: { value: plops }, uTime: { value: 0 } })
  let k = 0
  return {
    corner, span: SPAN, cell: CELL, get map() { return now.texture },
    fit({ stern, length, wide, apart, body }) {
      pass.uniforms.uBody.value?.dispose()
      pass.uniforms.uBody.value = createField(Float32Array.from(body), body.length, 1, THREE.RedFormat)
      pass.uniforms.uSpan.value.set(stern, length, wide, apart)
    },
    plop(x, z, strength, wide) { plops[k++ % 4].set(x, z, strength, wide) },
    update(dt, here, boat) {
      owed = Math.min(owed + dt, 4 * STEP)
      while (owed >= STEP) {
        owed -= STEP
        wanted.set(Math.floor((here.x - SPAN / 2) / CELL) * CELL, Math.floor((here.y - SPAN / 2) / CELL) * CELL)
        pass.uniforms.uShift.value.set(Number.isNaN(corner.x) ? 0 : (wanted.x - corner.x) / SPAN, Number.isNaN(corner.y) ? 0 : (wanted.y - corner.y) / SPAN)
        corner.copy(wanted)
        pass.uniforms.uBoat.value.copy(here)
        pass.uniforms.uWay.value.set(Math.cos(boat.heading), Math.sin(boat.heading), boat.pace, boat.blown)
        pass.uniforms.uWash.value = boat.wash ?? 0
        pass.uniforms.uTime.value = (pass.uniforms.uTime.value + STEP) % 97
        pass.uniforms.uWas.value = now.texture
        renderer.setRenderTarget(next)
        pass.render(renderer)
        ;[now, next] = [next, now]
        for (const plop of plops) plop.z = 0
      }
      renderer.setRenderTarget(null)
    },
  }
}

export function createReflection(renderer, scene) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }), eye = new THREE.PerspectiveCamera(), seen = new THREE.Matrix4(), from = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(), turned = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2()
  eye.layers.set(0)
  return {
    target, seen,
    draw(camera, share) {
      renderer.getDrawingBufferSize(size).multiplyScalar(share).floor()
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
      from.setFromMatrixPosition(camera.matrixWorld)
      turned.extractRotation(camera.matrixWorld)
      at.set(0, 0, -1).applyMatrix4(turned).add(from)
      up.set(0, 1, 0).applyMatrix4(turned)
      eye.position.set(from.x, -from.y, from.z)
      eye.up.set(up.x, -up.y, up.z).negate()
      eye.lookAt(at.x, -at.y, at.z)
      eye.far = camera.far
      eye.updateMatrixWorld()
      eye.projectionMatrix.copy(camera.projectionMatrix)
      seen.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
      plane.set(up.set(0, 1, 0), 0.02).applyMatrix4(eye.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const e = eye.projectionMatrix.elements
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
      clip.multiplyScalar(2 / clip.dot(q))
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      const shadows = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = shadows
    },
  }
}

const LAID_OVER = 0.8, place = new THREE.Vector3(), toScene = new THREE.Matrix4()
/** tells, for a boat lying over, whether the river at height 0 comes in over her rail and stands in her as high as it does outside */
export function railOf({ half, sheer, bottom, top, length, columns, rows }, { apart, dives }) {
  const points = []
  if (!dives) for (const share of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    const i = Math.round(share * (columns - 1)), high = sheer?.[Math.floor(share * sheer.length)] ?? top, row = Math.round((high - bottom) / (top - bottom) * (rows - 1)), wide = Math.max(...[0, 1, 2, 3].map(k => half[Math.max(row - k, 0) * columns + i])) + apart
    for (const side of [-1, 1]) points.push([share * length, high, side * wide])
  }
  return toBoat => {
    if (toBoat.elements[5] > LAID_OVER) return false
    toScene.copy(toBoat).invert()
    return points.some(at => place.set(...at).applyMatrix4(toScene).y < -0.02)
  }
}

/** how wide the boat is at each place along it and height above its keel, so that no water shows inside, and how high its side stands there */
export function hullMap({ half, sheer, top, columns, rows }) {
  return createField(Float32Array.from({ length: 2 * columns * rows }, (_, k) => k % 2 ? sheer?.[(k >> 1) % columns] ?? top : half[k >> 1]), columns, rows, THREE.RGFormat)
}
