import * as THREE from 'three'

const full = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const SPECKS = 1400, ROOM = 7, REACHES = 0.4

/** What an eye sees with its head under a river: water that takes the light with distance, sunlight gathered by the waves over whatever lies below, shafts of it in the silt and specks adrift. `takes` is how much of each colour a metre takes, `body` the water's own colour. */
export function createUnderwater(renderer, { takes, body, sunward }) {
  const size = new THREE.Vector2(), scene = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), before = new THREE.Matrix4()
  let picture = null
  const uniforms = {
    uPicture: { value: null }, uDepth: { value: null }, uBack: { value: new THREE.Matrix4() }, uToBoat: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uHere: { value: new THREE.Vector2() },
    uSurface: { value: 0 }, uTime: { value: 0 }, uInside: { value: false }, uLow: { value: new THREE.Vector3() }, uHigh: { value: new THREE.Vector3() }, uSunward: { value: sunward }, uTakes: { value: new THREE.Vector3(...takes) }, uBody: { value: new THREE.Vector3(...body) },
  }
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms, vertexShader: full,
    fragmentShader: /* glsl */`
      uniform sampler2D uPicture, uDepth;
      uniform mat4 uBack, uToBoat;
      uniform vec3 uEye, uLow, uHigh, uSunward, uTakes, uBody;
      uniform vec2 uHere;
      uniform float uSurface, uTime;
      uniform bool uInside;
      varying vec2 vUv;
      float hash_(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float cloud_(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash_(i), hash_(i + vec2(1.0, 0.0)), f.x), mix(hash_(i + vec2(0.0, 1.0)), hash_(i + 1.0), f.x), f.y); }
      float ridge_(vec2 p) { return 1.0 - abs(2.0 * cloud_(p) - 1.0); }
      float gathered_(vec2 p, float soft) {
        vec2 bent = p + 0.55 * vec2(cloud_(p * 0.9 + 0.35 * uTime), cloud_(p.yx * 0.9 - 0.31 * uTime + 7.0));
        float a = ridge_(bent * 1.9 + vec2(0.22, -0.13) * uTime), b = ridge_(mat2(0.8, 0.6, -0.6, 0.8) * bent * 2.7 - vec2(0.17, 0.21) * uTime);
        return pow(a * b, mix(5.0, 2.0, soft));
      }
      float shafts_(vec2 p) { return pow(smoothstep(0.30, 0.82, cloud_(p * 1.7 + 0.10 * uTime) * 0.55 + cloud_(p * 4.1 - 0.16 * uTime) * 0.45), 1.6); }
      vec2 above_(vec3 at) { return at.xz + uHere + uSunward.xz / max(uSunward.y, 0.25) * (uSurface - at.y); }
      void main() {
        vec4 glass = uBack * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
        vec3 lens = glass.xyz / glass.w;
        float edge = max(fwidth(lens.y), 1e-5), drowned = smoothstep(edge, -edge, lens.y - uSurface);
        vec3 dry = texture2D(uPicture, vUv).rgb, c = dry;
        if (drowned > 0.0) {
          vec4 at = uBack * vec4(vec3(vUv, texture2D(uDepth, vUv).r) * 2.0 - 1.0, 1.0);
          vec3 met = at.xyz / at.w, way = normalize(met - uEye);
          float far = distance(met, uEye), starts = 0.0;
          if (way.y > 0.0) far = min(far, max(uSurface - uEye.y, 0.0) / way.y);
          if (uInside) {
            vec3 from = (uToBoat * vec4(uEye, 1.0)).xyz, along = mat3(uToBoat) * way, out_ = (mix(uLow, uHigh, step(0.0, along)) - from) / (sign(along) * max(abs(along), 1e-4));
            starts = max(min(out_.x, min(out_.y, out_.z)), 0.0);
          }
          vec3 place = uEye + way * far, face = normalize(cross(dFdx(met), dFdy(met)) + 1e-9);
          float under = max(uSurface - place.y, 0.0), through = max(far - starts, 0.0);
          if (through > 0.0 && under > 0.02) {
            float lies = smoothstep(0.1, 0.8, abs(face.y)) * (1.0 - smoothstep(6.0, 16.0, far)), net = gathered_(above_(place), smoothstep(0.3, 4.0, under));
            c *= exp(-uTakes * 0.75 * under) * mix(1.0, 0.72 + 2.1 * net, lies * smoothstep(0.02, 0.25, under));
          }
          vec3 left = exp(-uTakes * through), gained = vec3(0.0), passes = vec3(1.0);
          const int STEPS = 20;
          float deepest = min(through, 9.0), stride = deepest / float(STEPS), grain = 0.5 + 0.7 * (hash_(gl_FragCoord.xy + 61.0 * fract(uTime)) - 0.5), toward = max(dot(way, uSunward), 0.0);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = uEye + way * (starts + (float(i) + grain) * stride);
            float shaft = shafts_(above_(p));
            vec3 down = exp(-uTakes * 0.55 * max(uSurface - p.y, 0.0));
            shaft = mix(0.4, shaft, smoothstep(0.8, 3.2, distance(p, uEye)));
            gained += passes * (1.0 - exp(-uTakes * stride)) * down * (0.60 + 1.9 * shaft * (0.45 + 1.8 * toward * toward));
            passes *= exp(-uTakes * stride);
          }
          gained += passes * (1.0 - exp(-uTakes * max(through - deepest, 0.0))) * 0.9 * exp(-uTakes * 0.55 * under);
          vec3 water = uBody * (0.62 + 1.5 * pow(smoothstep(-0.9, 1.0, way.y), 1.6)) * gained;
          c = mix(dry, c * left + water, drowned);
          float rim = exp(-pow((lens.y - uSurface) / (5.0 * edge), 2.0));
          c = mix(c, uBody * 1.6, 0.55 * rim * drowned);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  quad.frustumCulled = false
  scene.add(quad)

  const adrift = new THREE.Scene(), many = Float32Array.from({ length: 4 * SPECKS }, Math.random)
  const specks = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * SPECKS), 3)).setAttribute('spot', new THREE.BufferAttribute(many, 4)), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...uniforms, uHigh: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec4 spot;
      uniform vec3 uEye;
      uniform vec2 uHere;
      uniform float uTime, uHigh, uSurface;
      varying float vShows;
      void main() {
        vec3 wanders = vec3(0.10 * uTime + 0.15 * sin(0.5 * uTime + 40.0 * spot.w), -0.012 * uTime + 0.05 * sin(0.7 * uTime + 60.0 * spot.w), 0.06 * uTime + 0.12 * cos(0.4 * uTime + 50.0 * spot.w));
        vec3 at = uEye + mod(spot.xyz * ${ROOM.toFixed(1)} + wanders - vec3(uHere.x, 0.0, uHere.y) - uEye, ${ROOM.toFixed(1)}) - ${(ROOM / 2).toFixed(1)};
        vec4 seen = viewMatrix * vec4(at, 1.0);
        float wide = mix(0.0015, 0.0055, spot.w * spot.w * spot.w) * projectionMatrix[1][1] * uHigh / max(-seen.z, 0.05);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = clamp(wide, 1.3, 14.0);
        vShows = min(wide / 1.3, 1.0) * step(at.y, uSurface - 0.02) * smoothstep(0.15, 0.5, -seen.z) * (1.0 - smoothstep(0.35, 0.5, distance(at, uEye) / ${ROOM.toFixed(1)}));
      }`,
    fragmentShader: /* glsl */`
      varying float vShows;
      void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.42, 0.40, 0.28), 0.5 * vShows * smoothstep(0.5, 0.1, r)); }`,
  }))
  specks.frustumCulled = false
  adrift.add(specks)

  function makeReady() {
    renderer.getDrawingBufferSize(size)
    if (!picture) {
      picture = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 })
      picture.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType)
    } else if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y)
    uniforms.uPicture.value = picture.texture
    uniforms.uDepth.value = picture.depthTexture
  }
  function letGo() {
    if (!picture) return
    picture.depthTexture.dispose()
    picture.dispose()
    picture = null
  }
  return {
    /** draws `world` as `eye` sees it, which lies `high` over the water; `cabin` is the hull it looks out of, if any */
    draw(world, eye, { high, here, time, toBoat, cabin }) {
      if (high > REACHES) {
        letGo()
        return renderer.render(world, eye)
      }
      makeReady()
      uniforms.uBack.value.copy(before.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)).invert()
      uniforms.uEye.value.setFromMatrixPosition(eye.matrixWorld)
      uniforms.uSurface.value = uniforms.uEye.value.y - high
      uniforms.uHere.value.copy(here)
      uniforms.uTime.value = time
      uniforms.uToBoat.value.copy(toBoat)
      uniforms.uInside.value = Boolean(cabin)
      if (cabin) {
        uniforms.uLow.value.set(0, cabin.low, -cabin.wide)
        uniforms.uHigh.value.set(cabin.long, cabin.high, cabin.wide)
      }
      specks.material.uniforms.uHigh.value = size.y / 2
      specks.visible = !cabin
      const { autoClear } = renderer
      renderer.setRenderTarget(picture)
      renderer.clear()
      renderer.render(world, eye)
      renderer.autoClear = false
      renderer.render(adrift, eye)
      renderer.autoClear = autoClear
      renderer.setRenderTarget(null)
      renderer.render(scene, flat)
    },
  }
}
