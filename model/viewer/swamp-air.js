import * as THREE from 'three'
import { BEYOND } from './swamp-shade.js'
import { SUNWARD } from './swamp-sky.js'

/** a coarse point's middle lies where four fine points meet, and every pass has to pick the same one */
const DEPTH_AT = '#define OFF_THE_CORNER (0.25 / vec2(textureSize(uDepth, 0)))'
const full = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

const MARKED = 20, WITHIN_THE_CABIN = 1.1
/** solid things marked so leave in the picture's alpha how much of each point they cover, which lets the mist pass behind a wire thinner than a point */
export function markCover(whole) {
  whole.traverse(({ material }) => {
    for (const each of [material].flat()) {
      if (!each || each.alphaToCoverage) continue
      if (!each.transparent) Object.assign(each, { blending: THREE.NoBlending, opacity: MARKED })
      else if (each.blending === THREE.NormalBlending) Object.assign(each, { blending: THREE.CustomBlending, blendSrc: each.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
      else if (each.blending === THREE.AdditiveBlending) Object.assign(each, { blending: THREE.CustomBlending, blendSrc: each.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
      each.needsUpdate = true
    }
  })
}

/** draws the scene with the mist that hangs in it, lit wherever the sun comes through the trees */
export function createAir(renderer, sun, canopy) {
  const size = new THREE.Vector2(), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  picture.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  const beams = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
  const march = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: full,
    uniforms: { uDepth: { value: picture.depthTexture }, uShade: { value: sun.shadow.map.texture }, uToShade: { value: sun.shadow.matrix }, uCanopy: { value: canopy.shadow.map.texture }, uToCanopy: { value: canopy.shadow.matrix }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSunward: { value: SUNWARD }, uHere: { value: new THREE.Vector2() }, uTime: { value: 0 }, uFrame: { value: 0 } },
    fragmentShader: /* glsl */`${DEPTH_AT}
      ${BEYOND}
      uniform sampler2D uDepth, uShade, uCanopy;
      uniform mat4 uToShade, uToCanopy, uBack;
      uniform vec3 uEye, uSunward;
      uniform vec2 uHere;
      uniform float uTime, uFrame;
      varying vec2 vUv;
      float hash_(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float drift_(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash_(i), hash_(i + vec3(1, 0, 0)), f.x), mix(hash_(i + vec3(0, 1, 0)), hash_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash_(i + vec3(0, 0, 1)), hash_(i + vec3(1, 0, 1)), f.x), mix(hash_(i + vec3(0, 1, 1)), hash_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      void main() {
        float depth = texture2D(uDepth, vUv + OFF_THE_CORNER).r;
        vec4 at = uBack * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
        vec3 way = at.xyz / at.w - uEye;
        float far = min(length(way), 95.0);
        way = normalize(way);
        const int STEPS = 26;
        float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 5.588 * uFrame, vec2(0.06711056, 0.00583715)))), left = 1.0, before = 0.0;
        float toward = dot(way, uSunward), ahead = 0.05 + 0.95 * (0.06 * pow(max(toward, 0.0), 3.0) + 0.16 * pow(max(toward, 0.0), 24.0));
        vec3 gained = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          float s = far * pow((float(i) + grain) / float(STEPS), 1.6), stride = s - before;
          before = s;
          vec3 p = uEye + way * s;
          vec4 shade = uToShade * vec4(p, 1.0);
          vec3 in_ = shade.xyz / shade.w;
          float beyond = beyond_(in_.xy), lit = 0.0;
          if (beyond < 1.0) lit = step(in_.z - 0.0012, texture2D(uShade, in_.xy).r);
          if (beyond > 0.0) { vec4 over = uToCanopy * vec4(p, 1.0); lit = mix(lit, step(over.z - 0.005, texture2D(uCanopy, over.xy).r), beyond); }
          vec3 land = vec3(p.x + uHere.x, p.y, p.z + uHere.y);
          float wisps = drift_(land * vec3(0.10, 0.5, 0.10) + uTime * vec3(0.05, 0.0, 0.03)) * 0.65 + drift_(land * vec3(0.31, 1.3, 0.31) - uTime * vec3(0.04, 0.02, 0.0)) * 0.35;
          float thick = 0.0016 + 0.050 * exp(-max(p.y, 0.0) * 1.5) * smoothstep(0.50, 0.88, wisps) + 0.0062 * exp(-max(p.y, 0.0) * 0.10);
          float taken = exp(-thick * stride);
          gained += left * (1.0 - taken) * (lit * ahead * vec3(8.6, 6.7, 4.1) + vec3(0.17, 0.20, 0.19));
          left *= taken;
        }
        gl_FragColor = vec4(gained, left);
      }`,
  })
  const soften = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: full, uniforms: { uBeams: { value: null }, uDepth: { value: picture.depthTexture }, uNear: { value: 0.1 } },
    fragmentShader: /* glsl */`${DEPTH_AT}
      uniform sampler2D uBeams, uDepth;
      uniform float uNear;
      varying vec2 vUv;
      float far_(vec2 at) { return uNear / max(1.0 - texture2D(uDepth, at + OFF_THE_CORNER).r, 1e-6); }
      void main() {
        vec2 e = 1.0 / vec2(textureSize(uBeams, 0));
        float own = far_(vUv), total = 0.0;
        vec4 sum = vec4(0.0);
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
          vec2 at = vUv + vec2(i, j) * e;
          float w = exp(-abs(far_(at) - own) / (0.12 * own + 0.2)) * exp(-0.18 * float(i * i + j * j));
          sum += w * texture2D(uBeams, at);
          total += w;
        }
        gl_FragColor = sum / total;
      }`,
  })
  const finish = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: full, uniforms: { uPicture: { value: picture.texture }, uBeams: { value: null }, uDepth: { value: picture.depthTexture }, uNear: { value: 0.1 }, uCraft: { value: 10 }, uBack: march.uniforms.uBack, uEye: march.uniforms.uEye },
    fragmentShader: /* glsl */`${DEPTH_AT}
      uniform sampler2D uPicture, uBeams, uDepth;
      uniform float uNear, uCraft;
      uniform mat4 uBack;
      uniform vec3 uEye;
      varying vec2 vUv;
      float far_(vec2 at) { return uNear / max(1.0 - texture2D(uDepth, at + OFF_THE_CORNER).r, 1e-6); }
      vec4 upTo_(vec4 beams, float share) {
        if (share > 0.8) return beams;
        float through = pow(clamp(beams.a, 1e-3, 0.999), share);
        return vec4(beams.rgb * (1.0 - through) / (1.0 - min(beams.a, 0.999)), through);
      }
      vec4 beamsUpTo_(vec2 uv, float own) {
        vec2 coarse = vec2(textureSize(uBeams, 0)), at = uv * coarse - 0.5, corner = floor(at), f = at - corner;
        float total = 0.0;
        vec4 beams = vec4(0.0);
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
          vec2 spot = (corner + vec2(i, j) + 0.5) / coarse;
          float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) / (0.002 + abs(far_(spot) - own) / own);
          beams += w * upTo_(texture2D(uBeams, spot), own / min(far_(spot), 90.0));
          total += w;
        }
        return beams / max(total, 1e-6);
      }
      vec4 beamsAt_(vec2 uv) { return beamsUpTo_(uv, far_(uv)); }
      vec3 dimmer_(vec3 light) { return light / (1.0 + 3.0 * max(light.r, max(light.g, light.b))); }
      vec3 brighter_(vec3 light) { return light / max(1.0 - 3.0 * max(light.r, max(light.g, light.b)), 1e-3); }
      void main() {
        vec2 e = 1.0 / vec2(textureSize(uPicture, 0));
        vec4 seen = texture2D(uPicture, vUv);
        float covers = clamp((seen.a - 1.0) / ${(MARKED - 1).toFixed(1)}, 0.0, 1.0);
        vec3 c;
        if (covers < 0.02) {
          vec4 beams = 0.4 * beamsAt_(vUv) + 0.3 * beamsAt_(vUv - vec2(e.x, 0.0)) + 0.3 * beamsAt_(vUv + vec2(e.x, 0.0));
          c = seen.rgb * beams.a + beams.rgb;
        } else {
          vec2 nearest = vUv;
          vec4 beyond = vec4(0.0);
          vec3 behind = vec3(0.0);
          float close = 1e9, total = 1e-5;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 at = vUv + vec2(i, j) * e, aside = vUv + vec2(i, j) * 2.0 * e;
            float far = far_(at);
            if (far < close) { close = far; nearest = at; }
            vec4 other = texture2D(uPicture, aside);
            float open = pow(1.0 - clamp((other.a - 1.0) / ${(MARKED - 1).toFixed(1)}, 0.0, 1.0), 8.0);
            if (covers < 0.98 && open > 0.01) { behind += open * other.rgb; beyond += open * beamsAt_(aside); total += open; }
          }
          vec4 before = beamsUpTo_(nearest, min(close, uCraft));
          float shows = total > 0.01 ? 1.0 - covers : 0.0;
          behind /= total;
          beyond /= total;
          vec3 back = behind * beyond.a + beyond.rgb, front = max(seen.rgb - shows * behind, 0.0) / max(1.0 - shows, 0.02) * before.a + before.rgb;
          c = brighter_(mix(dimmer_(back), dimmer_(front), 1.0 - shows));
        }
        if (uEye.y < 0.5) {
          vec4 at = uBack * vec4(vec3(vUv, texture2D(uDepth, vUv + OFF_THE_CORNER).r) * 2.0 - 1.0, 1.0), glass = uBack * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
          vec3 met = at.xyz / at.w, lens = glass.xyz / glass.w, way = normalize(met - uEye);
          float far = distance(met, uEye), begins = distance(lens, uEye), edge = max(fwidth(lens.y), 1e-5), dips = way.y < 0.0 ? uEye.y / -way.y : 1e6;
          float drowned = max(smoothstep(edge, -edge, lens.y), step(met.y, -0.12) * step(dips, 3.0 * begins));
          float through = way.y > 0.0 && lens.y < 0.0 ? min(far, begins - lens.y / way.y) : far;
          float left = exp(-0.9 * max(through - ${WITHIN_THE_CABIN}, 0.0));
          c = mix(c, mix(vec3(0.21, 0.098, 0.018) * (0.10 + 0.90 * pow(smoothstep(-0.9, 0.9, way.y), 2.2)), seen.rgb, left), drowned);
        }
        vec2 off = vUv - 0.5;
        gl_FragColor = vec4(c * (1.0 - 0.34 * dot(off, off)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const run = (material, target) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, eye)
  }
  return {
    picture,
    draw(world, camera, { here, time }) {
      renderer.getDrawingBufferSize(size)
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y)
        for (const target of beams) target.setSize(size.x >> 1, size.y >> 1)
      }
      renderer.setRenderTarget(picture)
      renderer.clear()
      renderer.render(world, camera)
      const { uniforms } = march
      uniforms.uBack.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert()
      uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld)
      uniforms.uHere.value.copy(here)
      uniforms.uTime.value = time
      uniforms.uFrame.value = (uniforms.uFrame.value + 1) % 8
      run(march, beams[0])
      soften.uniforms.uBeams.value = beams[0].texture
      soften.uniforms.uNear.value = camera.near
      run(soften, beams[1])
      finish.uniforms.uBeams.value = beams[1].texture
      finish.uniforms.uNear.value = camera.near
      finish.uniforms.uCraft.value = camera.position.length()
      run(finish, null)
    },
  }
}
