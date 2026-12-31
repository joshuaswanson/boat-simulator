import * as THREE from 'three'
import { SUNWARD } from './swamp-sky.js'

const full = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** draws the scene with the mist that hangs in it, lit wherever the sun comes through the trees */
export function createAir(renderer, sun) {
  const size = new THREE.Vector2(), scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  quad.frustumCulled = false
  scene.add(quad)
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  picture.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  const beams = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
  const march = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, vertexShader: full,
    uniforms: { uDepth: { value: picture.depthTexture }, uShade: { value: null }, uToShade: { value: sun.shadow.matrix }, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSunward: { value: SUNWARD }, uHere: { value: new THREE.Vector2() }, uTime: { value: 0 }, uFrame: { value: 0 } },
    fragmentShader: /* glsl */`
      #include <packing>
      uniform sampler2D uDepth, uShade;
      uniform mat4 uToShade, uBack;
      uniform vec3 uEye, uSunward;
      uniform vec2 uHere;
      uniform float uTime, uFrame;
      varying vec2 vUv;
      float hash_(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float drift_(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash_(i), hash_(i + vec3(1, 0, 0)), f.x), mix(hash_(i + vec3(0, 1, 0)), hash_(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash_(i + vec3(0, 0, 1)), hash_(i + vec3(1, 0, 1)), f.x), mix(hash_(i + vec3(0, 1, 1)), hash_(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      void main() {
        float depth = texture2D(uDepth, vUv).r;
        vec4 at = uBack * vec4(vec3(vUv, depth) * 2.0 - 1.0, 1.0);
        vec3 way = at.xyz / at.w - uEye;
        float far = min(length(way), 95.0);
        way = normalize(way);
        const int STEPS = 26;
        float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy) + 5.588 * uFrame, vec2(0.06711056, 0.00583715)))), left = 1.0, before = 0.0;
        float toward = dot(way, uSunward), ahead = 0.05 + 0.95 * (0.34 * pow(max(toward, 0.0), 3.0) + 0.9 * pow(max(toward, 0.0), 24.0));
        vec3 gained = vec3(0.0);
        for (int i = 0; i < STEPS; i++) {
          float s = far * pow((float(i) + grain) / float(STEPS), 1.6), stride = s - before;
          before = s;
          vec3 p = uEye + way * s;
          vec4 shade = uToShade * vec4(p, 1.0);
          vec3 in_ = shade.xyz / shade.w;
          vec2 inside = min(in_.xy, 1.0 - in_.xy);
          float lit = 0.45;
          if (min(inside.x, inside.y) > 0.0) lit = mix(0.45, step(in_.z - 0.0012, unpackRGBAToDepth(texture2D(uShade, in_.xy))), smoothstep(0.0, 0.08, min(inside.x, inside.y)));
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
    fragmentShader: /* glsl */`
      uniform sampler2D uBeams, uDepth;
      uniform float uNear;
      varying vec2 vUv;
      float far_(vec2 at) { return uNear / max(1.0 - texture2D(uDepth, at).r, 1e-6); }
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
    depthTest: false, depthWrite: false, vertexShader: full, uniforms: { uPicture: { value: picture.texture }, uBeams: { value: null }, uDepth: { value: picture.depthTexture }, uNear: { value: 0.1 } },
    fragmentShader: /* glsl */`
      uniform sampler2D uPicture, uBeams, uDepth;
      uniform float uNear;
      varying vec2 vUv;
      float far_(vec2 at) { return uNear / max(1.0 - texture2D(uDepth, at).r, 1e-6); }
      vec4 beamsAt_(vec2 uv) {
        vec2 coarse = vec2(textureSize(uBeams, 0)), at = uv * coarse - 0.5, corner = floor(at), f = at - corner;
        float own = far_(uv), total = 0.0;
        vec4 beams = vec4(0.0);
        for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
          vec2 spot = (corner + vec2(i, j) + 0.5) / coarse;
          float w = (i == 0 ? 1.0 - f.x : f.x) * (j == 0 ? 1.0 - f.y : f.y) / (0.002 + abs(far_(spot) - own) / own);
          beams += w * texture2D(uBeams, spot);
          total += w;
        }
        return beams / max(total, 1e-6);
      }
      void main() {
        vec2 pixel = vec2(1.0 / float(textureSize(uPicture, 0).x), 0.0);
        vec4 beams = 0.4 * beamsAt_(vUv) + 0.3 * beamsAt_(vUv - pixel) + 0.3 * beamsAt_(vUv + pixel);
        vec3 seen = texture2D(uPicture, vUv).rgb, c = seen * beams.a + beams.rgb;
        vec2 e = 1.0 / vec2(textureSize(uPicture, 0)), nearest = vUv;
        float close = 1e9;
        for (int j = -2; j <= 2; j++) for (int i = -1; i <= 1; i++) { vec2 at = vUv + vec2(i, j) * e; float far = far_(at); if (far < close) { close = far; nearest = at; } }
        vec2 aside = vec2(2.0 * e.x, 0.0);
        if (min(far_(vUv - aside), far_(vUv + aside)) < 1.6 * close) aside = vec2(0.0, 2.0 * e.y);
        if (min(far_(vUv - aside), far_(vUv + aside)) > 1.6 * close) {
          vec3 behind = 0.5 * (texture2D(uPicture, vUv - aside).rgb + texture2D(uPicture, vUv + aside).rgb);
          float dim = dot(seen, vec3(0.333)), open = dot(behind, vec3(0.333)), covers = clamp(abs(open - dim) / max(max(open, dim), 1e-4), 0.0, 1.0);
          vec4 beyond = 0.5 * (beamsAt_(vUv - aside) + beamsAt_(vUv + aside)), before = beamsAt_(nearest);
          c = (1.0 - covers) * (behind * beyond.a + beyond.rgb) + max(seen - (1.0 - covers) * behind, 0.0) * before.a + covers * before.rgb;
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
      uniforms.uShade.value = sun.shadow.map.texture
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
      run(finish, null)
    },
  }
}
