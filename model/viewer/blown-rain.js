import * as THREE from 'three'
import { beneath, lookBeneath } from './beneath.js'

const CLEARANCE = 0.004, AFT = new THREE.Vector3(-1, 0, 0)

/** the panes' outer faces, each corner with its place on the pane and the way the slipstream crosses it */
function outsides(panes) {
  const position = [], place = [], stream = [], corners = [0, 1, 2].map(() => new THREE.Vector3()), edge = new THREE.Vector3(), across = new THREE.Vector3(), up = new THREE.Vector3(), out = new THREE.Vector3(), flow = new THREE.Vector3()
  for (const { geometry: { index, attributes }, matrixWorld } of panes) for (let i = 0; i < index.count; i += 3) {
    corners.forEach((corner, k) => corner.fromBufferAttribute(attributes.position, index.getX(i + k)).applyMatrix4(matrixWorld))
    out.crossVectors(edge.subVectors(corners[1], corners[0]), across.subVectors(corners[2], corners[0])).normalize()
    if (out.x < -0.5) out.negate()
    const ahead = out.x > 0.35
    across.set(-out.z, 0, out.x).normalize()
    up.crossVectors(across, out).normalize()
    if (up.y < 0) up.negate()
    for (const corner of corners) {
      flow.copy(AFT)
      if (ahead) flow.z = 1.6 * corner.z
      position.push(...edge.copy(corner).addScaledVector(out, CLEARANCE).toArray())
      place.push(corner.dot(across), corner.dot(up))
      stream.push(flow.dot(across), flow.dot(up))
    }
  }
  const glass = new THREE.BufferGeometry()
  for (const [name, values, size] of [['position', position, 3], ['place', place, 2], ['stream', stream, 2]]) glass.setAttribute(name, new THREE.Float32BufferAttribute(values, size))
  return glass
}

export function createBlownRain(panes, uWet, uTime, uSea) {
  const uniforms = { uWet, uTime, uSea, uBeneath: beneath.uBeneath, uBlown: { value: 0 }, uFallen: { value: 0 }, uDriven: { value: 0 }, uFrame: { value: new THREE.Vector2(1, 1) } }
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec2 place, stream;
      varying vec2 vAt, vStream;
      varying vec3 vAlong;
      void main() { vAt = place; vStream = stream; vec4 p = modelMatrix * vec4(position, 1.0); vAlong = p.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uBeneath;
      uniform float uWet, uTime, uBlown, uFallen, uDriven;
      uniform vec2 uFrame;
      uniform vec4 uSea;
      varying vec2 vAt, vStream;
      varying vec3 vAlong;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
      float texel;

      vec3 bead(vec2 p, float cell, float turn, float share) {
        mat2 way = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
        vec2 q = way * p / cell, id = floor(q);
        float own = hash(id + cell * 910.0), size = hash(id * 1.7 + 3.1), life = fract(uTime * (0.02 + 0.05 * hash(id + 5.0)) + own * 13.0);
        float r = (0.07 + 0.25 * size * size) * step(own, share) * smoothstep(0.0, 0.10, life) * (1.0 - smoothstep(0.97, 1.0, life));
        vec2 d = (fract(q) - (0.34 + 0.32 * vec2(hash(id + 7.7), hash(id + 19.3)))) * way;
        d += 0.05 * (vec2(noise(q * 4.0 + own * 7.0), noise(q * 4.0 + 31.0)) - 0.5) * smoothstep(0.1, 0.3, r);
        d.y *= d.y > 0.0 ? 0.92 : 0.80;
        float edge = max(texel / cell, 0.015), away = length(d);
        return r < 0.02 ? vec3(0.0) : vec3(d / r, 1.0 - smoothstep(r - edge, r + 0.5 * edge, away));
      }

      vec3 rill(vec2 p, vec2 way, float gone, float wide, float run, float share, float thin, out float cleared) {
        vec2 side = vec2(-way.y, way.x);
        float a = dot(p, way), b = dot(p, side);
        b += 0.020 * (noise(vec2(a * 9.0, b * 5.0)) - 0.5) + 0.006 * (noise(vec2(a * 41.0, b * 9.0 + 4.0)) - 0.5);
        float lane = floor(b / wide), own = hash(vec2(lane, wide * 531.0)), s = (a - gone * (0.45 + 1.1 * own)) / run + own * 17.0, row = floor(s), pick = hash(vec2(lane * 3.1 + row, row * 1.7 + wide * 77.0));
        cleared = 0.0;
        if (pick > share) return vec3(0.0);
        float size = hash(vec2(row, lane + 9.0)), r = (0.0017 + 0.0024 * size) * thin, x = (fract(b / wide) - 0.5 - 0.35 * (size - 0.5)) * wide, y = (fract(s) - 0.90) * run, behind = -y, edge = max(texel, 0.0002);
        vec2 head = vec2(x, y > 0.0 ? y : y * 0.42);
        vec3 water = vec3(head / r, 1.0 - smoothstep(r - edge, r + 0.5 * edge, length(head)));
        if (behind > 0.0) {
          float old = behind / (0.90 * run), film = r * (0.80 - 0.62 * old) * (0.65 + 0.7 * noise(vec2(a * 210.0, lane)));
          float unbroken = 1.0 - smoothstep(0.10, 0.34, old + 0.22 * (noise(vec2(a * 60.0, lane + 3.0)) - 0.5));
          vec3 tail = vec3(x / max(film, 1e-4), 0.0, unbroken * (1.0 - smoothstep(film - edge, film + 0.5 * edge, abs(x))));
          float step_ = 0.0075 * thin, slot = floor(a / step_), left = r * (0.25 + 0.55 * hash(vec2(slot, lane))) * (1.0 - old) * step(0.25, hash(vec2(slot + 3.0, lane)));
          vec2 spot = vec2(x + 0.5 * r * (hash(vec2(slot, lane + 5.0)) - 0.5), (fract(a / step_) - 0.5) * step_);
          vec3 crumb = vec3(spot / max(left, 1e-4), (1.0 - unbroken) * step(1e-4, left) * (1.0 - smoothstep(left - edge, left + 0.5 * edge, length(spot))));
          if (tail.z > water.z) water = tail;
          if (crumb.z > water.z) water = crumb;
          cleared = (1.0 - smoothstep(r * 0.9, r * 1.9, abs(x))) * (1.0 - smoothstep(0.3, 1.0, old));
        }
        water.xy = side * water.x + way * water.y;
        return water;
      }

      void main() {
        if (dot(uSea.xyz, vAlong) + uSea.w > 0.0) discard;
        texel = 0.5 * length(fwidth(vAt));
        float soaked = smoothstep(0.02, 0.9, uWet);
        vec3 drop = vec3(0.0);
        vec2 driven = normalize(vStream + vec2(0.0, -0.10));
        float swept = 0.0, cleared;
        for (int i = 0; i < 2; i++) {
          float k = float(i);
          vec3 fall = rill(vAt + 5.3 * k, vec2(0.0, -1.0), uFallen, 0.026 + 0.021 * k, 0.21 + 0.16 * k, 0.55 * soaked * (1.0 - uBlown), 0.85 + 0.35 * k, cleared);
          swept = max(swept, cleared);
          if (fall.z > drop.z) drop = fall;
          vec3 blown = rill(vAt + 2.9 * k, driven, uDriven, 0.017 + 0.013 * k, 0.17 + 0.17 * k, 0.75 * soaked * uBlown, 0.55 + 0.30 * k, cleared);
          swept = max(swept, cleared);
          if (blown.z > drop.z) drop = blown;
        }
        for (int i = 0; i < 5; i++) {
          float k = float(i);
          vec3 more = bead(vAt + 3.7 * k, 0.0038 * pow(1.55, k), 0.47 + 1.13 * k, soaked * (0.90 - 0.13 * k) * (1.0 - uBlown * 0.17 * k));
          more.z *= 1.0 - swept;
          if (more.z > drop.z) drop = more;
        }
        vec2 screen = gl_FragCoord.xy / uFrame;
        float r = clamp(length(drop.xy), 0.0, 1.0), haze = soaked * 0.05 * noise(vAt * vec2(31.0, 17.0));
        mat2 pane = mat2(dFdx(vAt), dFdy(vAt));
        vec2 lean = inverse(pane) * drop.xy;
        lean = normalize(lean + 1e-6) * r;
        vec2 bent = screen - lean * (0.05 + 0.20 * r * r) * vec2(uFrame.y / uFrame.x, 1.0);
        vec3 seen = texture2D(uBeneath, abs(1.0 - abs(1.0 - bent))).rgb;
        seen *= 1.0 - 0.55 * smoothstep(0.62, 1.0, r) * smoothstep(-0.7, 0.8, drop.y);
        seen += 0.16 * smoothstep(0.45, 0.95, r) * smoothstep(0.1, 0.9, -drop.y) * dot(seen, vec3(0.6));
        seen += 0.50 * smoothstep(0.24, 0.08, length(drop.xy - vec2(-0.32, 0.46))) * dot(texture2D(uBeneath, vec2(screen.x, 0.92)).rgb, vec3(0.4));
        gl_FragColor = vec4(mix(vec3(0.62, 0.66, 0.68), seen, drop.z), max(0.025 + haze, 0.96 * drop.z));
      }`,
  })
  const glass = Object.assign(new THREE.Mesh(outsides(panes), material), { renderOrder: 3, frustumCulled: false })
  glass.onBeforeRender = renderer => {
    renderer.getDrawingBufferSize(uniforms.uFrame.value)
    if (uWet.value > 0.02) lookBeneath(renderer)
  }
  return {
    glass,
    flow(dt, airspeed) {
      uniforms.uBlown.value = THREE.MathUtils.smoothstep(airspeed, 9, 26)
      uniforms.uFallen.value += dt * 0.11
      uniforms.uDriven.value += dt * (0.05 + 0.017 * airspeed)
    },
  }
}
