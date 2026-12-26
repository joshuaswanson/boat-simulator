import * as THREE from 'three'
import { beneath, lookBeneath } from './beneath.js'
import { LENGTH, MIDDLE, beamAt, floorAt, railAt } from './clinker.js'
import { createField, updateField } from './field.js'
import { SKY_GLSL, UPRIGHT, flash, lace, seenHeight, squall, washed, weather } from './sea.js'

const { clamp, lerp } = THREE.MathUtils
const ALONG = 44, ACROSS = 14, PROBES = 30
const REACH = 0.12

export function createBilge(dinghy, light) {
  const position = new THREE.BufferAttribute(new Float32Array((ALONG + 1) * (ACROSS + 1) * 3), 3), depth = new THREE.BufferAttribute(new Float32Array((ALONG + 1) * (ACROSS + 1)), 1), index = []
  for (let i = 0; i < ALONG; i++) for (let j = 0; j < ACROSS; j++) {
    const a = i * (ACROSS + 1) + j, c = a + ACROSS + 1
    index.push(a, a + 1, c, a + 1, c + 1, c)
  }
  const geometry = new THREE.BufferGeometry().setAttribute('position', position).setAttribute('depth', depth).setIndex(index)
  const uniforms = { uFlash: flash, uPour: squall, uLight: { value: light }, uGale: weather.uniforms.uGale, uFair: weather.uniforms.uFair, uLace: lace, uBeneath: beneath.uBeneath, uTime: { value: 0 }, uStir: { value: 0 }, uFade: { value: 1 } }
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float depth;
      varying float vDepth;
      varying vec3 vBoat, vWorld;
      void main() {
        vDepth = depth;
        vBoat = position;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${SKY_GLSL}
      uniform sampler2D uLace, uBeneath;
      uniform float uTime, uStir, uFade;
      varying float vDepth;
      varying vec3 vBoat, vWorld;
      float ripple(vec2 p) { return vnoise(p * 2.6 + uTime * 0.9) * 0.62 + vnoise(p.yx * 5.7 - uTime * 1.3) * 0.28 + vnoise(p * 12.0 + uTime * 1.8) * 0.10; }
      void main() {
        if (vDepth < 0.001) discard;
        vec2 p = vBoat.xz;
        float here = ripple(p), rough = 0.05 + 0.22 * uStir;
        vec2 slope = (vec2(ripple(p + vec2(0.03, 0.0)), ripple(p + vec2(0.0, 0.03))) - here) / 0.03 * rough * 0.6;
        slope *= 0.5 / max(0.5, length(slope));
        vec3 flat3 = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
        if (flat3.y < 0.0) flat3 = -flat3;
        vec3 n = normalize(flat3 + vec3(slope.x, 0.0, slope.y)), eye = normalize(cameraPosition - vWorld);
        if (dot(n, eye) < 0.05) n = normalize(n + eye * (0.05 - dot(n, eye)));
        float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, eye), 0.0), 5.0);
        vec3 r = reflect(-eye, n);
        r.y = abs(r.y) + 0.05;
        vec2 screen = gl_FragCoord.xy / vec2(textureSize(uBeneath, 0));
        float shallow = smoothstep(0.0, 0.10, vDepth), path = vDepth * (1.0 + 0.6 * (1.0 - max(dot(eye, n), 0.0)));
        vec3 under = texture2D(uBeneath, clamp(screen + slope * 0.03 * shallow, 0.002, 0.998)).rgb;
        float froth = texture2D(uLace, p / 1.15 + slope * 0.9 + uTime * 0.03).r * 0.55 + texture2D(uLace, p.yx / 0.46 + slope.yx * 0.7 - uTime * 0.05).r * 0.45;
        float foam = smoothstep(0.78 - 0.34 * uStir, 1.10 - 0.34 * uStir, froth) * smoothstep(0.0, 0.03, vDepth) * smoothstep(0.15, 0.6, uStir);
        vec3 passed = exp(-vec3(1.5, 0.75, 0.9) * path * (1.4 + 1.5 * uStir)), clear = passed * (1.0 - fresnel) * (1.0 - 0.9 * foam);
        vec3 c = mix(vec3(0.030, 0.062, 0.058) * (1.0 - passed), skyBase(normalize(r)), fresnel);
        c = mix(c, vec3(0.62, 0.66, 0.675) * (0.75 + 0.25 * n.y), foam * mix(0.5, 0.75, uFair));
        c += vec3(0.9, 0.86, 0.75) * pow(max(dot(normalize(uLight + eye), n), 0.0), 200.0) * mix(0.4, 1.4, uFair) * (1.0 - foam);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += under * clear * mix(1.0, 0.88, shallow);
        gl_FragColor.a = smoothstep(0.001, 0.008, vDepth) * uFade;
      }`,
  }))
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.onBeforeRender = lookBeneath

  const drowned = createField(new Float32Array(4), 1, 1, THREE.RGBAFormat)
  washed.uDrowned.value = drowned
  const flow = { volume: 0, stir: 0 }, plane = { a: 0, b: 0, c: 0 }, local = new THREE.Vector3(), scratch = new THREE.Vector4()
  let holed = 0
  const heightAt = (x, z) => plane.c + plane.a * (x - MIDDLE) + plane.b * z

  function lay() {
    const { slope, level } = dinghy.pool, k = Math.hypot(slope.x, 1, slope.y)
    Object.assign(plane, { a: slope.x, b: slope.y, c: level * k })
    for (let i = 0; i <= ALONG; i++) {
      const x = lerp(0.015, LENGTH - 0.06, i / ALONG), half = beamAt(x) - 0.004, rail = railAt(x)
      let from = null, to = null, deepest = -Infinity, at = 0
      const depthAt = z => Math.min(heightAt(x, z), rail + 0.05) - floorAt(x, z)
      for (let j = 0; j <= PROBES; j++) {
        const z = lerp(-half, half, j / PROBES), d = depthAt(z)
        if (d > deepest) { deepest = d; at = z }
        if (d > 0) { from ??= z; to = z }
      }
      from ??= at
      to ??= at
      for (const [end, way] of [[from, -1], [to, 1]]) {
        let a = end, b = clamp(end + way * 2 * half / PROBES, -half, half)
        for (let pass = 0; pass < 6; pass++) { const m = (a + b) / 2; if (depthAt(m) > 0) a = m; else b = m }
        if (way < 0) from = b; else to = b
      }
      for (let j = 0; j <= ACROSS; j++) {
        const z = lerp(from, to, j / ACROSS), o = i * (ACROSS + 1) + j
        position.setXYZ(o, x, Math.min(heightAt(x, z), rail + 0.05), z)
        depth.setX(o, deepest > 0 ? Math.max(depthAt(z), 0.002 * (j > 0 && j < ACROSS)) : 0)
      }
    }
    position.needsUpdate = depth.needsUpdate = true
  }

  return {
    flow, meshes: [mesh],
    update(t, dt) {
      const upright = dinghy.upright > UPRIGHT
      holed = THREE.MathUtils.damp(holed, upright ? Math.max(dinghy.swamped, dinghy.intact < 0.5 ? 1 : 0) : 0, 12, dt)
      uniforms.uTime.value = t
      const moving = clamp(dinghy.pool.speed.length() * 0.45 + 3 * dinghy.shipped + 0.5 * dinghy.knock, 0, 1)
      flow.volume = dinghy.volume
      flow.stir += (moving - flow.stir) * (1 - Math.exp(-(moving > flow.stir ? 8 : 0.9) * dt))
      uniforms.uStir.value = flow.stir
      uniforms.uFade.value = 1 - holed
      mesh.visible = upright && dinghy.volume > 0.002 && holed < 0.98
      if (mesh.visible) lay()
      drowned.values[3] = holed
      updateField(drowned)
    },
    planeAt(eye, model, out) {
      const { x, z } = eye, sea = seenHeight(x, z)
      out.set((seenHeight(x + REACH, z) - sea) / REACH, -1, (seenHeight(x, z + REACH) - sea) / REACH, sea - eye.y)
      if (dinghy.upright < UPRIGHT || holed > 0.5) return out
      model.worldToLocal(local.copy(eye))
      if (local.x < 0 || local.x > LENGTH || Math.abs(local.z) > beamAt(local.x) || local.y > railAt(local.x) + 0.25) return out
      const inside = dinghy.volume > 0.002 ? heightAt(local.x, local.z) - local.y : -1
      if (local.y > railAt(local.x) && out.w > inside) return out
      return out.set(plane.a, -1, plane.b, inside)
    },
    depthOver(eye, model) { return clamp(this.planeAt(eye, model, scratch).w, -1, 9) },
  }
}
