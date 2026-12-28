import * as THREE from 'three'
import { rainfall } from './weather.js'

const PACE = 3.4
export const BRIDGE_WIPERS = { panes: 7, pitch: 9.6 / 7, first: -4.8, pivot: 2.29, long: 1.06, blade: 0.72, swing: 0.62 }
export const CONTROL_ROOM_WIPERS = { panes: 13, pitch: 1.4, first: -9.1, pivot: 2.47, long: 1.28, blade: 0.86, swing: 0.44 }
const RAKE = Math.atan2(2.2, 2.37)
export const UNWIPED = { pitch: 1, first: 0, pivot: 0, long: 0, blade: 0, swing: 1 }
export const WHEELHOUSE_WIPERS = { panes: 3, pitch: 1.2, first: -1.8, pivot: 1.41, long: 1.18, blade: 0.84, swing: 0.44, screen: { foot: [9.6 - 1.02 * Math.tan(RAKE), 1.02, 0], rake: RAKE } }
const phase = k => k * 0.55

export function createWipers({ panes, pitch, first, pivot, long, blade: reach, swing, screen }) {
  const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 })
  const arm = new THREE.BoxGeometry(0.012, long - 0.7 * reach, 0.016).translate(0, -(long - 0.7 * reach) / 2, 0), blade = new THREE.BoxGeometry(0.020, reach, 0.010).translate(-0.012, reach / 2 - long, 0), boss = new THREE.CylinderGeometry(0.026, 0.030, 0.05, 20).rotateZ(Math.PI / 2)
  const arms = Array.from({ length: panes }, (_, k) => {
    const wiper = new THREE.Group()
    wiper.position.set(0.012, pivot, first + (k + 0.5) * pitch)
    wiper.add(...[arm, blade, boss].map(shape => new THREE.Mesh(shape, black)))
    return wiper
  })
  let running = 0, mounted = arms
  if (screen) {
    const raked = new THREE.Group().add(...arms)
    raked.position.fromArray(screen.foot)
    raked.rotation.z = screen.rake
    mounted = [raked]
  }
  return {
    mounted,
    sweep(t) {
      running = rainfall() > 0.15 ? 1 : 0
      arms.forEach((wiper, k) => { wiper.rotation.x = running ? swing * Math.sin(PACE * t + phase(k)) : swing })
    },
  }
}

export function wetGlass(geometry, wet, time, { front, floor, middle }, { pitch, first, pivot, long, blade, swing }) {
  const n = v => v.toFixed(6)
  const material = new THREE.ShaderMaterial({
    uniforms: { uWet: wet, uTime: time }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `${geometry.attributes.place ? 'attribute vec3 place;' : '#define place position'}\nvarying vec3 vAt; varying float vAway; void main() { vAt = place; vec4 p = modelViewMatrix * vec4(position, 1.0); vAway = -p.z; gl_Position = projectionMatrix * p; }`,
    fragmentShader: /* glsl */`
      uniform float uWet, uTime;
      varying vec3 vAt;
      varying float vAway;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      vec3 bead(vec2 p, float cell, float turn, float share, float soaked) {
        vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p / cell, id = floor(q), f = fract(q);
        float own = hash(id + cell * 91.0), g = hash(id * 1.7 + 3.1), r = (0.05 + 0.21 * g * g) * smoothstep(0.0, 0.3, share * soaked - own);
        vec2 d = f - (0.27 + 0.46 * vec2(hash(id + 7.7), hash(id + 19.3)));
        d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
        d.x += 0.10 * (noise(q * 3.0) - 0.5);
        d.y *= 0.80;
        float away = length(d), edge = fwidth(q.x) + 0.02;
        return step(0.02, r) * (1.0 - smoothstep(r - edge, r + edge, away)) * vec3(d / max(r, 0.01), 1.0);
      }
      void main() {
        bool ahead = vAt.x > ${n(front - 0.06)};
        vec2 p = ahead ? vec2(vAt.z, vAt.y) : vec2(vAt.x, vAt.y);
        float soaked = uWet;
        if (ahead) {
          float along = vAt.z - ${n(middle + first)}, k = floor(along / ${n(pitch)});
          vec2 arm = vec2(along - (k + 0.5) * ${n(pitch)}, vAt.y - ${n(floor + pivot)});
          float reach = length(arm), at = atan(arm.x, -arm.y) / ${n(swing)}, pace = uTime * ${PACE} + k * 0.55;
          if (abs(at) < 1.0 && reach < ${n(long)} && reach > ${n(long - blade)} && uWet > 0.05) {
            float there = asin(-at), since = min(mod(pace - there, 6.283185), mod(pace - 3.141593 + there, 6.283185)) / ${PACE};
            soaked *= smoothstep(0.03, 2.6, since) * 0.8;
          }
        }
        vec3 drop = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          float k = float(i);
          vec3 more = bead(p + 3.7 * k, 0.011 * pow(1.47, k), 0.47 + 1.13 * k, 0.95 - 0.13 * k, soaked);
          if (more.z > drop.z) drop = more;
        }
        float lane = 0.055, wander = 0.018 * (noise(vec2(p.y * 9.0, floor(p.x / lane) * 7.0)) - 0.5), column = floor((p.x + wander) / lane), own = hash(vec2(column, 4.0));
        float across = fract((p.x + wander) / lane) - 0.5, fall = fract(p.y * 0.55 + uTime * (0.22 + 0.5 * own) + own * 9.0), trail = smoothstep(0.0, 0.05, fall) * (1.0 - smoothstep(0.05, 0.75, fall));
        float thin = (0.10 + 0.10 * noise(vec2(p.y * 46.0, column))) * step(own, 0.75) * soaked, rill = smoothstep(0.02, 0.2, soaked) * trail * (1.0 - smoothstep(thin * 0.6, thin + 0.02, abs(across)));
        if (rill > drop.z) drop = vec3(across / max(thin, 0.02), 0.2, rill);
        float near = 1.0 - smoothstep(2.0, 9.0, vAway), upside = 0.5 - 0.5 * clamp(drop.y, -1.0, 1.0), rim = dot(drop.xy, drop.xy);
        vec3 water = mix(vec3(0.10, 0.125, 0.13), vec3(0.66, 0.71, 0.73), smoothstep(0.25, 0.85, upside)) * (1.0 - 0.45 * smoothstep(0.55, 1.0, rim));
        float film = soaked * 0.10 * noise(p * vec2(13.0, 5.0) + vec2(0.0, uTime * 1.6));
        gl_FragColor = vec4(mix(vec3(0.42, 0.47, 0.48), water, drop.z), max(0.035 + film, 0.62 * drop.z * mix(0.35, 1.0, near)));
      }`,
  })
  return Object.assign(new THREE.Mesh(geometry, material), { renderOrder: 3 })
}
