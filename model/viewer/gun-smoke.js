import * as THREE from 'three'
import { WIND, hazed, weather } from './sea.js'
import { INDOORS, shelter } from './weather.js'

const GRAVITY = 9.8
const { smoothstep } = THREE.MathUtils
export const FLASH = 2, WATER = -1

/** billows that leave a gun as white fire and cool into smoke, and the water its shells throw up */
export function createGunSmoke(drift, { count: PUFFS = 860, pale = 0 } = {}) {
  const geometry = new THREE.InstancedBufferGeometry(), place = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4), nature = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4)
  const puffs = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), speed: new THREE.Vector3(), age: 1, lasts: 1, size: 1, grows: 0, turn: 0, spin: 0, dense: 0, heat: 0, cools: 1, drag: 1, falls: 0 }))
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  geometry.setIndex([0, 1, 2, 0, 2, 3])
  geometry.setAttribute('place', place)
  geometry.setAttribute('nature', nature)
  const mesh = new THREE.Mesh(geometry, hazed(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uFair: weather.uniforms.uFair, uPale: { value: pale }, ...shelter },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      ${INDOORS.vertex}
      attribute vec4 place, nature;
      varying vec2 vAt, vUpright;
      varying vec4 vNature;
      varying float vNear;
      void main() {
        vec4 p = viewMatrix * vec4(place.xyz, 1.0);
        float c = cos(nature.x), s = sin(nature.x);
        vUpright = mat2(c, s, -s, c) * position.xy;
        p.xy += vUpright * place.w;
        vNear = nature.w > 1.5 ? 1.0 : smoothstep(1.5, 14.0, -p.z);
        p.xyz *= max(1.0 - (nature.w > 1.5 ? 6.0 : 0.6 * place.w) / length(p.xyz), 0.5);
        vSheltered = (uToShelter * vec4(cameraPosition + transpose(mat3(viewMatrix)) * p.xyz, 1.0)).xyz;
        vAt = position.xy;
        vNature = nature;
        gl_Position = place.w > 0.0 ? projectionMatrix * p : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${INDOORS.fragment}
      uniform float uFair, uPale;
      varying vec2 vAt, vUpright;
      varying vec4 vNature;
      varying float vNear;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      void main() {
        if (indoors()) discard;
        float dense = vNature.y, seed = vNature.z, heat = vNature.w, r = length(vAt), alpha;
        vec3 lit;
        if (heat > 1.5) {
          float a = atan(vAt.y, vAt.x), spikes = 0.45 + 0.55 * pow(noise(vec2(a * 2.6 + seed * 40.0, seed * 9.0)), 1.5);
          float core = exp(-34.0 * r * r), flare = exp(-5.5 * r / spikes) * (1.0 - smoothstep(0.7, 1.0, r));
          lit = (vec3(1.0, 0.90, 0.70) * 5.0 * core + vec3(1.0, 0.50, 0.16) * 1.7 * flare) * dense;
          alpha = 0.0;
        } else {
          vec2 own = vAt * 1.5 + seed * 37.0;
          float billow = noise(own * 1.3) * 0.50 + noise(own * 3.1 + 4.0) * 0.30 + noise(own * 7.3 + 9.0) * 0.20;
          float body = smoothstep(1.0, 0.30, r + 0.95 * (billow - 0.42));
          alpha = body * dense * vNear;
          if (alpha < 0.004) discard;
          float high = clamp(0.55 + 0.42 * vUpright.y + 0.9 * (billow - 0.5), 0.0, 1.0);
          if (heat < -0.5) lit = mix(vec3(0.30, 0.36, 0.38), vec3(0.72, 0.76, 0.77), high);
          else {
            lit = mix(mix(vec3(0.075, 0.072, 0.070), vec3(0.27, 0.265, 0.26), high), mix(vec3(0.17, 0.155, 0.14), vec3(0.62, 0.59, 0.54), high), uFair);
            lit = mix(lit, mix(mix(vec3(0.20, 0.21, 0.22), vec3(0.50, 0.52, 0.54), high), mix(vec3(0.46, 0.48, 0.52), vec3(0.96, 0.95, 0.93), high), uFair), uPale);
            float glow = clamp(heat * 1.35 + 1.1 * (billow - 0.5) - 0.35 * r, 0.0, 1.0);
            vec3 fire = mix(vec3(0.55, 0.05, 0.005), mix(vec3(2.2, 0.62, 0.08), vec3(4.6, 3.3, 1.7), smoothstep(0.55, 1.0, glow)), smoothstep(0.12, 0.60, glow));
            lit = mix(lit, fire, smoothstep(0.05, 0.40, glow) * step(0.001, heat));
          }
        }
        gl_FragColor = vec4(lit, 1.0);
        #include <colorspace_fragment>
        gl_FragColor = heat > 1.5 ? vec4(gl_FragColor.rgb, 0.0) : vec4(gl_FragColor.rgb * alpha, alpha);
      }`,
  }), 'glow'))
  mesh.frustumCulled = false
  mesh.renderOrder = 2.8
  let next = 0
  const pace = new THREE.Vector3()

  function emit(at, speed, look) {
    const p = puffs[next = (next + 1) % PUFFS]
    p.at.copy(at)
    p.speed.copy(speed)
    Object.assign(p, { age: 0, lasts: 6, size: 1, grows: 1, turn: 2 * Math.PI * Math.random(), spin: 0.5 * (Math.random() - 0.5), dense: 0.8, heat: 0, cools: 5, drag: 2, falls: 0 }, look)
  }

  function advance(dt) {
    const wind = 0.75 * weather.wind, tearing = 1 + smoothstep(weather.force, 5, 11)
    pace.set(WIND.x * wind - drift.x, 0.9, WIND.y * wind - drift.y)
    puffs.forEach((p, i) => {
      p.age += dt
      if (p.age >= p.lasts) return place.setW(i, 0)
      const left = 1 - p.age / p.lasts, fire = p.heat > 0 && p.heat < FLASH
      if (p.falls) p.speed.y -= p.falls * GRAVITY * dt
      else p.speed.lerp(pace, 1 - Math.exp(-dt * p.drag))
      p.drag += (0.8 - p.drag) * Math.min(1.6 * dt, 1)
      p.at.addScaledVector(p.speed, dt)
      place.setXYZW(i, p.at.x, p.at.y, p.at.z, p.size + p.grows * (1 - Math.exp(-2.2 * p.age)) + 0.22 * p.grows * p.age * tearing)
      nature.setXYZW(i, p.turn + p.spin * p.age, p.dense * (p.heat === FLASH ? left * left : left ** 1.3 / (1 + 0.16 * p.age * tearing)), (i * 0.618) % 1, fire ? p.heat * Math.exp(-p.cools * p.age) : p.heat)
    })
    place.needsUpdate = nature.needsUpdate = true
  }

  function clear() { for (const p of puffs) p.age = p.lasts }
  clear()
  return { mesh, emit, advance, clear }
}
