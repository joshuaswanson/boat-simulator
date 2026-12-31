import * as THREE from 'three'
import { nearby, origin } from './sea.js'

const CELLS = 512, CELL = 0.02, SIZE = CELLS * CELL, STEP = 1 / 60
const TOUCHES = 16, EDDIES = 10, EDDY_LASTS = 5.5

export function createPond(renderer) {
  const target = () => new THREE.WebGLRenderTarget(CELLS, CELLS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  let now = target(), next = target(), owed = 0, column = null, row = null, turn = 0
  const touches = [], eddies = nearby.uEddies.value, spins = nearby.uEddySpin.value
  const uniforms = {
    uBefore: { value: null }, uShift: { value: new THREE.Vector2() }, uCorner: { value: new THREE.Vector2() },
    uPath: { value: Array.from({ length: TOUCHES }, () => new THREE.Vector4()) }, uTouch: { value: Array.from({ length: TOUCHES }, () => new THREE.Vector4()) },
    uHullNow: { value: new THREE.Vector4(1, 0, 0, 0) }, uHullWas: { value: new THREE.Vector4(1, 0, 0, 0) }, uDraught: { value: new THREE.Vector2() },
  }
  const scene = new THREE.Scene(), eye = new THREE.Camera()
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D uBefore;
      uniform vec2 uShift, uCorner, uDraught;
      uniform vec4 uPath[${TOUCHES}], uTouch[${TOUCHES}], uHullNow, uHullWas;
      float displaced(vec2 at, vec4 hull, float draught) {
        vec2 d = at - hull.zw;
        float t = (d.x * hull.x - d.y * hull.y + 1.5) / 3.2, z = abs(d.x * hull.y + d.y * hull.x);
        float half_ = 0.54 * (1.0 - pow(clamp(t, 0.0, 1.0), 3.4)) * smoothstep(-0.03, 0.10, t) * step(t, 1.0);
        return draught * smoothstep(-0.02, 0.16, half_ - z) * step(0.01, half_);
      }
      vec4 was(vec2 uv) { return max(abs(uv.x - 0.5), abs(uv.y - 0.5)) > 0.5 ? vec4(0.0) : texture2D(uBefore, uv); }
      void main() {
        vec2 uv = vUv + uShift, d = vec2(${(1 / CELLS).toFixed(8)}, 0.0), at = uCorner + vUv * ${SIZE.toFixed(3)};
        vec4 c = was(uv), l = was(uv - d.xy), r = was(uv + d.xy), b = was(uv - d.yx), t = was(uv + d.yx);
        vec4 e = was(uv + d.xx) + was(uv - d.xx) + was(uv + vec2(d.x, -d.x)) + was(uv + vec2(-d.x, d.x));
        vec4 around = (l + r + b + t) * 0.2 + e * 0.05;
        float speed = (c.g + (around.r - c.r) * 1.05) * 0.9915, height = (c.r + speed) * 0.9988;
        height = mix(height, around.r, 0.012);
        float bubbles = mix(c.b, around.b, 0.05) * 0.9925 - 0.0004, fresh = c.a * 0.955;
        height += clamp((displaced(at, uHullNow, uDraught.x) - displaced(at, uHullWas, uDraught.y)) * 0.30, -0.02, 0.02);
        for (int i = 0; i < ${TOUCHES}; i++) {
          if (uTouch[i].x <= 0.0) continue;
          vec2 along = uPath[i].zw - uPath[i].xy, off = at - uPath[i].xy;
          float near = length(off - along * clamp(dot(off, along) / max(dot(along, along), 1e-6), 0.0, 1.0)) / uTouch[i].x, w = exp(-near * near);
          height += uTouch[i].y * w;
          bubbles += uTouch[i].z * w;
          fresh += uTouch[i].z * w;
        }
        vec2 rim = smoothstep(0.0, 0.08, vUv) * (1.0 - smoothstep(0.92, 1.0, vUv));
        float held = mix(0.9, 1.0, rim.x * rim.y);
        gl_FragColor = vec4(clamp(height, -0.16, 0.16) * held, clamp(speed, -0.06, 0.06) * held, clamp(bubbles, 0.0, 1.3) * held, clamp(fresh, 0.0, 1.0));
      }`,
  }))
  quad.frustumCulled = false
  scene.add(quad)

  function step(hull, draught) {
    const c = Math.floor(origin.x / CELL) - CELLS / 2, r = Math.floor(origin.y / CELL) - CELLS / 2
    uniforms.uShift.value.set((c - (column ?? c)) / CELLS, (r - (row ?? r)) / CELLS)
    column = c
    row = r
    uniforms.uCorner.value.set(c * CELL - origin.x, r * CELL - origin.y)
    uniforms.uHullWas.value.copy(uniforms.uHullNow.value)
    uniforms.uHullWas.value.z = last.x - origin.x
    uniforms.uHullWas.value.w = last.y - origin.y
    uniforms.uHullNow.value.set(Math.cos(hull.heading), Math.sin(hull.heading), 0, 0)
    last.copy(origin)
    uniforms.uDraught.value.set(draught, uniforms.uDraught.value.x)
    for (let i = 0; i < TOUCHES; i++) {
      const touch = touches[i]
      uniforms.uTouch.value[i].x = 0
      if (!touch) continue
      uniforms.uPath.value[i].set(touch.ax - origin.x, touch.az - origin.y, touch.bx - origin.x, touch.bz - origin.y)
      uniforms.uTouch.value[i].set(touch.radius, touch.lift, touch.bubbles, 0)
    }
    touches.splice(0, TOUCHES)
    uniforms.uBefore.value = now.texture
    renderer.setRenderTarget(next)
    renderer.render(scene, eye)
    ;[now, next] = [next, now]
  }
  const last = new THREE.Vector2().copy(origin)

  return {
    touch(ax, az, bx, bz, radius, lift, bubbles) {
      if (touches.length < 3 * TOUCHES) touches.push({ ax: ax + origin.x, az: az + origin.y, bx: bx + origin.x, bz: bz + origin.y, radius, lift, bubbles })
    },
    swirl(x, z, radius, spin) {
      eddies[turn].set(x + origin.x, z + origin.y, radius, 0)
      spins[turn] = spin
      turn = (turn + 1) % EDDIES
    },
    still() {
      nearby.uPondAt.value.w = 0
      nearby.uPond.value = null
      for (const target of [now, next]) target.dispose()
    },
    update(dt, hull, draught) {
      for (const e of eddies) e.w = Math.min(e.w + dt / EDDY_LASTS, 1)
      owed = Math.min(owed + dt, 3 * STEP)
      if (owed < STEP) return
      const shadows = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false
      for (; owed >= STEP; owed -= STEP) step(hull, draught)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = shadows
      nearby.uPond.value = now.texture
      nearby.uPondAt.value.set(column * CELL, row * CELL, 1 / SIZE, 1)
    },
  }
}
