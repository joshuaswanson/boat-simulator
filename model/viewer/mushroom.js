import * as THREE from 'three'
import { engulf } from './blast.js'
import { haze } from './sea.js'

const SEA_ENDS = '3900.0', GRAIN = 512, STRIPS = 16, SUNK = 0.25, FADES = 150, GONE = 175
const grown = (t, seconds) => 1 - Math.exp(-t / seconds)
/** the size of the cloud in kilometres, `t` seconds after the flash */
const shapeAt = t => {
  const cap = 1.25 * grown(t, 0.35) + 3.3 * grown(t, 62), high = 0.55 + 7.6 * grown(t, 62), base = 0.9 * grown(t, 0.6) + 4.2 * grown(t, 40), dome = t < 7 ? 1.4 + 3.4 * grown(t, 3) : 0
  return { cap, high, base, dome, wide: 1.12 * Math.max(1.45 * cap, base, dome), tall: Math.max(high + 1.6 * cap, dome) + 0.1 }
}

const MARCH = /* glsl */`
  precision highp float;
  uniform float uAge, uCap, uHigh, uBase, uDome, uAway, uBright;
  uniform vec2 uFrame;
  uniform vec3 uSun;
  varying vec2 vAt;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float billows(vec3 p, int octaves) {
    float sum = 0.0, share = 0.5;
    for (int i = 0; i < octaves; i++) { sum += share * abs(2.0 * noise(p) - 1.0); p = p * 2.07 + 7.1; share *= 0.5; }
    return sum;
  }
  float joined(float a, float b, float k) { float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }
  /** how thick the cloud is at p, and how hot */
  float cloud(vec3 p, int octaves, out float hot, out float clear) {
    hot = clear = 0.0;
    float r = length(p.xz), ring = 0.56 * uCap, thick = 0.40 * uCap, young = exp(-uAge / 6.0);
    vec2 q = vec2(r - ring, (p.y - uHigh) * 1.12);
    float crown = (length(vec3(p.x, (p.y - uHigh - 0.10 * uCap) * mix(1.45, 1.05, young), p.z)) - 0.84 * uCap) * 0.8;
    float cap = joined(length(q) - thick, crown, 0.22 * uCap);
    float up = clamp(p.y / uHigh, 0.0, 1.0), girth = uCap * (0.21 + 0.20 * pow(1.0 - up, 3.0) + 0.22 * pow(up, 5.0)), stem = max(r - girth, p.y - uHigh);
    float skirt = (length(vec2(max(r - 0.78 * uBase, 0.0), max(p.y, 0.0) * (1.2 + 1.9 * noise(p * 1.1 + 4.0)))) - 0.20 * uBase) * 0.7;
    float inside = smoothstep(0.10, -0.12, (cap - stem) / uCap), solid = min(joined(cap, stem, 0.16 * uCap), skirt), rough = solid == skirt ? 0.13 * uBase : uCap * mix(0.15, 0.27, inside);
    clear = solid - rough;
    if (clear > 0.0) return 0.0;
    float roll = 2.4 * (1.0 - exp(-uAge / 45.0)) + 0.012 * uAge, turn = roll * smoothstep(0.0, 0.5 * uCap, r), c = cos(turn), s = sin(turn);
    vec2 rolled = mat2(c, -s, s, c) * q;
    vec3 inCap = vec3(p.xz / max(r, 1e-3) * (2.2 * ring + rolled.x), rolled.y).xzy / uCap, inStem = vec3(p.x, p.y - 0.10 * uAge, p.z) / uCap, inSkirt = vec3(p.x, p.y * 1.4, p.z) / uBase * (1.0 + 0.4 * exp(-uAge / 20.0));
    float torn, along = smoothstep(0.22, 0.55, r / uCap);
    if (solid == skirt) torn = billows(inSkirt * 5.5 + 11.0, octaves);
    else {
      float rising = inside < 0.98 ? billows(inStem * 6.5 + 11.0, octaves) : 0.0, rolling = 0.0;
      if (inside > 0.02) {
        float around = along > 0.02 ? billows(inCap * 2.9 + 11.0, octaves) : 0.0, over = along < 0.98 ? billows(vec3(p.x, (p.y - uHigh) * 0.9 - 0.02 * uAge, p.z) / uCap * 4.2 + 3.0, octaves) : 0.0;
        rolling = mix(over, around, along);
      }
      torn = mix(rising, rolling, inside);
    }
    float d = solid - rough * 2.1 * (torn - 0.20);
    if (solid != skirt) hot = clamp(0.30 - solid / (0.34 * uCap), 0.0, 1.0) * smoothstep(0.42, 0.10, torn) * smoothstep(-0.1, 0.7, up);
    return smoothstep(0.0, -0.045 * uCap, d);
  }
  vec3 glowing(float hot) {
    float cooled = uAge / (0.6 + 1.5 * hot);
    return mix(mix(vec3(3.2, 0.42, 0.05), vec3(13.0, 5.0, 1.0), exp(-cooled / 5.0)), vec3(34.0, 29.0, 22.0), exp(-cooled / 1.6)) * (0.35 * exp(-uAge / 34.0) + 0.65 * exp(-uAge / 9.0));
  }
  void main() {
    vec3 from = vec3(0.0, 0.02, uAway), way = normalize(vec3(vAt.x * uFrame.x, vAt.y * (uFrame.y + ${SUNK}) - ${SUNK}, 0.0) - from);
    float bound = 1.05 * max(1.12 * uCap, 1.02 * uBase), start = uAway - bound, stride = 2.0 * bound / 84.0, t = start + stride * hash(vec3(gl_FragCoord.xy, uAge));
    vec3 light = vec3(0.0);
    float left = 1.0, hot, clear, unused, spare;
    vec3 day = vec3(1.00, 0.93, 0.84) * uBright, shade = vec3(0.17, 0.20, 0.25) * (0.35 + 0.65 * uBright);
    for (int i = 0; i < 72 && t < uAway + bound && left > 0.02; i++, t += stride) {
      vec3 p = from + way * t;
      if (p.y < -${SUNK}) break;
      float thick = cloud(p, 5, hot, clear);
      if (thick < 0.01) {
        t += max(0.7 * clear - stride, 0.0);
        continue;
      }
      float over = 0.0;
      for (int k = 1; k < 3; k++) over += cloud(p + uSun * uCap * (0.05 + 0.075 * float(k * k - 1)), k == 1 ? 3 : 2, unused, spare);
      float sunlit = exp(-2.4 * over), open_ = 0.22 + 0.78 * smoothstep(-0.5, 0.9, (p.y - uHigh) / uCap);
      vec3 dust = mix(vec3(0.80, 0.75, 0.69), vec3(0.40, 0.25, 0.17), clamp(smoothstep(0.55, -0.55, (p.y - uHigh) / uCap) * 0.7 * smoothstep(0.02, 0.35, p.y / uHigh) + hot, 0.0, 1.0));
      vec3 seen = dust * (day * sunlit * 1.25 + shade * open_) + glowing(hot) * mix(1.5 * hot * hot, 0.9, exp(-uAge / 2.5));
      seen += vec3(2.6, 0.80, 0.18) * exp(-uAge / 11.0) * exp(-1.4 * length(p - vec3(0.0, uHigh, 0.0)) / uCap);
      float hides = 1.0 - exp(-thick * stride / uCap * 24.0);
      light += left * hides * seen;
      left *= 1.0 - hides;
    }
    float hides = 1.0 - left;
    vec2 at = vec2(vAt.x * uFrame.x, vAt.y * (uFrame.y + ${SUNK}) - ${SUNK});
    if (uDome > 0.0) {
      float r = length(at) / uDome, shell = smoothstep(1.0, 0.97, r) * (0.16 + 0.84 * pow(min(r, 1.0), 7.0)) * smoothstep(0.7, 1.4, uAge) * (1.0 - smoothstep(3.0, 6.5, uAge));
      shell *= 0.75 * (0.65 + 0.5 * noise(vec3(at * 2.2, uAge * 0.3)));
      light = light * (1.0 - 0.55 * shell) + vec3(0.95, 0.90, 0.84) * (uBright + 1.1 * exp(-uAge / 3.0)) * shell * (1.0 - 0.45 * hides);
      hides = 1.0 - (1.0 - hides) * (1.0 - shell);
    }
    float veil = 0.0;
    for (int k = 0; k < 3; k++) {
      float height = (at.y - uHigh * (0.42 + 0.24 * float(k)) + 0.05 * uCap * pow(at.x / uCap, 2.0)) / (uCap * (0.030 + 0.012 * float(k))), across = at.x / (uCap * (0.95 + 0.22 * float(k)));
      veil = max(veil, exp(-height * height) * smoothstep(1.0, 0.45, abs(across)));
    }
    veil *= smoothstep(6.0, 13.0, uAge) * (1.0 - smoothstep(60.0, 95.0, uAge));
    veil *= (1.0 - 0.88 * hides) * 0.5 * smoothstep(0.2, 0.7, noise(vec3(at.x * 1.8, at.y * 9.0, uAge * 0.05)));
    light = light * (1.0 - 0.6 * veil) + vec3(0.92, 0.90, 0.88) * uBright * veil * (1.0 - 0.4 * hides);
    hides = 1.0 - (1.0 - hides) * (1.0 - veil);
    gl_FragColor = vec4(light, hides);
  }`

const plain = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), easel = new THREE.Scene()
let march
function marcher() {
  if (march) return march
  const uniforms = Object.fromEntries(['uAge', 'uCap', 'uHigh', 'uBase', 'uDome', 'uAway', 'uBright'].map(name => [name, { value: 0 }]))
  Object.assign(uniforms, { uFrame: { value: new THREE.Vector2() }, uSun: { value: new THREE.Vector3() } })
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(position.x, 0.5 + 0.5 * position.y); gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: MARCH }))
  sheet.frustumCulled = false
  easel.add(sheet)
  return march = uniforms
}

/** the cloud of a nuclear explosion, painted a strip at a time from where the ship lies and hung up in the distance */
export function createMushroom(light) {
  const pictures = Array.from({ length: 3 }, () => ({ target: new THREE.WebGLRenderTarget(GRAIN, GRAIN, { type: THREE.HalfFloatType, depthBuffer: false }), frame: new THREE.Vector3(1, 1, 1), painted: -1 }))
  const uniforms = { uOld: { value: null }, uNew: { value: null }, uOldFrame: { value: new THREE.Vector3(1, 1, 1) }, uNewFrame: { value: new THREE.Vector3(1, 1, 1) }, uTurned: { value: 0 }, uSize: { value: new THREE.Vector2() }, uFoot: { value: new THREE.Vector3() }, uAside: { value: new THREE.Vector3() }, uLeft: { value: 1 }, uSeemsAs: { value: 1 }, uVeiled: { value: 0 }, hazeAir: haze.hazeAir }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      uniform vec2 uSize;
      uniform float uSeemsAs;
      uniform vec3 uFoot, uAside;
      varying vec2 vAt;
      void main() {
        vAt = vec2(position.x * uSize.x, position.y * (uSize.y + ${SUNK}) - ${SUNK});
        gl_Position = projectionMatrix * viewMatrix * vec4(uFoot - vec3(0.0, max(cameraPosition.y, 0.0) * max(length(uFoot.xz) / ${SEA_ENDS} - 1.0, 0.0), 0.0) + 1000.0 * uSeemsAs * (uAside * vAt.x + vec3(0.0, vAt.y, 0.0)), 1.0);
        gl_Position.z = 0.99999 * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uOld, uNew;
      uniform vec3 uOldFrame, uNewFrame;
      uniform vec4 hazeAir;
      uniform float uTurned, uLeft, uVeiled;
      varying vec2 vAt;
      vec4 picture(sampler2D from, vec3 frame) {
        vec2 km = vAt * frame.z, at = vec2(km.x / frame.x, (km.y + ${SUNK}) / (frame.y + ${SUNK}));
        return abs(at.x) < 1.0 && at.y > 0.0 && at.y < 1.0 ? texture2D(from, vec2(0.5 + 0.5 * at.x, at.y)) * smoothstep(1.0, 0.93, abs(at.x)) * smoothstep(1.0, 0.95, at.y) : vec4(0.0);
      }
      void main() {
        vec4 seen = mix(picture(uOld, uOldFrame), picture(uNew, uNewFrame), uTurned);
        if (seen.a < 0.004) discard;
        vec3 c = seen.rgb / seen.a;
        c = mix(c, hazeAir.rgb * 1.05, uVeiled / (1.0 + 0.8 * max(c.r - 0.8, 0.0)) * mix(1.0, 0.72, smoothstep(0.0, 4.0, vAt.y)));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor *= seen.a * uLeft;
      }`,
  }))
  mesh.frustumCulled = mesh.visible = false
  mesh.renderOrder = -0.9
  const toward = new THREE.Vector3()
  let strip = 0, painting = null, ageOfPainting = 0

  const cloud = {
    mesh, age: Infinity, dismissed: 0, foot: uniforms.uFoot.value,
    begin(at) {
      cloud.foot.copy(at)
      cloud.age = cloud.dismissed = strip = 0
      painting = null
      for (const picture of pictures) picture.painted = -1
      mesh.visible = false
    },
    advance(dt, drift) {
      if (cloud.age === Infinity) return
      cloud.age += dt
      cloud.foot.x -= drift.x * dt
      cloud.foot.z -= drift.y * dt
      if (cloud.dismissed) cloud.dismissed += dt
      if (cloud.age > GONE || cloud.dismissed > 4) cloud.end()
    },
    end() {
      cloud.age = Infinity
      mesh.visible = false
    },
    /** paints the next strip of the coming picture */
    paint(renderer, bright) {
      if (cloud.age === Infinity) return
      if (!painting) {
        painting = pictures.reduce((a, b) => a.painted <= b.painted ? a : b)
        ageOfPainting = cloud.age
        strip = 0
      }
      const look = marcher(), { cap, high, base, dome, wide, tall } = shapeAt(ageOfPainting), away = Math.hypot(cloud.foot.x, cloud.foot.z)
      toward.set(-cloud.foot.x / away, 0, -cloud.foot.z / away)
      uniforms.uAside.value.set(toward.z, 0, -toward.x)
      Object.entries({ uAge: ageOfPainting, uCap: cap, uHigh: high, uBase: base, uDome: dome, uAway: away / 1000, uBright: bright }).forEach(([name, value]) => { look[name].value = value })
      look.uFrame.value.set(wide, tall)
      look.uSun.value.set(light.dot(uniforms.uAside.value), light.y, light.dot(toward)).normalize()
      const before = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, clears = renderer.autoClear, { target } = painting, rows = GRAIN / STRIPS
      target.scissorTest = true
      target.scissor.set(0, strip * rows, GRAIN, rows)
      renderer.shadowMap.autoUpdate = renderer.autoClear = false
      renderer.setRenderTarget(target)
      renderer.render(easel, plain)
      renderer.setRenderTarget(before)
      renderer.shadowMap.autoUpdate = shadows
      renderer.autoClear = clears
      if (++strip < STRIPS) return
      painting.frame.set(wide, tall, cap)
      painting.painted = ageOfPainting
      painting = null
    },
    hang({ fair, farSight }, seemsAs) {
      uniforms.uSeemsAs.value = seemsAs
      const [newest, older] = [...pictures].filter(p => p !== painting && p.painted >= 0).sort((a, b) => b.painted - a.painted)
      mesh.visible = Boolean(newest) && cloud.age !== Infinity && farSight > 0
      if (!mesh.visible) return
      const { cap, wide, tall } = shapeAt(cloud.age), before = older ?? newest
      uniforms.uSize.value.set(wide * 1.15, tall * 1.1)
      uniforms.uOld.value = before.target.texture
      uniforms.uNew.value = newest.target.texture
      uniforms.uOldFrame.value.set(before.frame.x, before.frame.y, before.frame.z / cap)
      uniforms.uNewFrame.value.set(newest.frame.x, newest.frame.y, newest.frame.z / cap)
      const between = Math.max(newest.painted - before.painted, 1e-3)
      uniforms.uTurned.value = older ? THREE.MathUtils.clamp((cloud.age - newest.painted) / between - 1, 0, 1) : 1
      uniforms.uLeft.value = (1 - THREE.MathUtils.smoothstep(cloud.age, FADES, GONE)) * (1 - Math.min(cloud.dismissed / 4, 1)) * farSight
      uniforms.uVeiled.value = Math.max(1 - (1 - THREE.MathUtils.lerp(0.44, 0.17, fair)) * farSight, engulf.value)
    },
    release() {
      for (const { target } of pictures) target.dispose()
      mesh.geometry.dispose()
      mesh.material.dispose()
    },
  }
  return cloud
}
