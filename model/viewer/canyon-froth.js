import * as THREE from 'three'

const ACROSS = 512
/** the layers the froth is heaped from: how wide the pattern lies in metres, how high it heaps, and how it is turned so that none repeats with another */
const LAYERS = [{ wide: 7.9, high: 0.34, turn: 0.35 }, { wide: 2.7, high: 0.17, turn: 1.9 }, { wide: 0.74, high: 0.030, turn: 4.0 }]

/** churned water from above, over and over: its height, how that slopes both ways, and its bubbles */
export function createFroth(renderer) {
  const target = new THREE.WebGLRenderTarget(ACROSS, ACROSS, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4, depthBuffer: false })
  const material = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`varying vec2 vUv;
      vec2 toss(vec2 c, float many) { c = mod(c, many); return fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))) + many) * 43758.5453); }
      float blobs(vec2 p, float many) { p *= many; vec2 i = floor(p), f = p - i; float near = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 c = vec2(x, y), d = c + toss(i + c, many) - f; near = min(near, dot(d, d)); }
        return 1.0 - near; }
      float drift(vec2 p, float many) { p *= many; vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
        return mix(mix(toss(i, many).x, toss(i + vec2(1.0, 0.0), many).x, f.x), mix(toss(i + vec2(0.0, 1.0), many).x, toss(i + 1.0, many).x, f.x), f.y); }
      float heap(vec2 p) {
        p += 0.050 * (vec2(drift(p, 7.0), drift(p + 0.37, 7.0)) - 0.5) + 0.022 * (vec2(drift(p, 19.0), drift(p + 0.71, 19.0)) - 0.5);
        float wide = drift(p, 4.0) * 0.6 + drift(p, 9.0) * 0.4;
        float wisps = pow(1.0 - abs(2.0 * drift(p + 0.03 * drift(p, 23.0), 11.0) - 1.0), 2.0) * 0.6 + pow(1.0 - abs(2.0 * drift(p, 27.0) - 1.0), 2.0) * 0.4;
        return clamp(0.42 * wide + 0.22 * blobs(p, 8.0) + 0.12 * blobs(p, 17.0) + 0.06 * blobs(p, 37.0) + 0.24 * wisps, 0.0, 1.0); }
      void main() { const float e = 1.0 / ${ACROSS}.0; float h = heap(vUv);
        gl_FragColor = vec4(h, (heap(vUv + vec2(e, 0.0)) - h) / e, (heap(vUv + vec2(0.0, e)) - h) / e, sqrt(max(blobs(vUv, 61.0) * blobs(vUv + 0.5, 113.0), 0.0))); }` })
  const scene = new THREE.Scene(), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
  sheet.frustumCulled = false
  scene.add(sheet)
  renderer.setRenderTarget(target)
  renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1))
  renderer.setRenderTarget(null)
  material.dispose()
  sheet.geometry.dispose()
  return target.texture
}

const turned = ({ turn, wide }) => { const c = (Math.cos(turn) / wide).toFixed(6), s = (Math.sin(turn) / wide).toFixed(6); return `mat2(${c}, ${s}, -${s}, ${c})`.replaceAll('--', '') }
export const FROTH_GLSL = /* glsl */`
  uniform sampler2D uFroth;
  /** how the froth heaps up, as height and slopes in metres, and with them how thick it lies from 0 to 1 */
  vec4 froth_(vec2 p, vec2 lags) {
    const mat2 wide = ${turned(LAYERS[0])}, mid = ${turned(LAYERS[1])}, small = ${turned(LAYERS[2])};
    vec4 a = texture2D(uFroth, wide * lags), b = texture2D(uFroth, mid * p), c = texture2D(uFroth, small * p);
    return vec4(${LAYERS[0].high} * (a.r - 0.5) + ${LAYERS[1].high} * (b.r - 0.5), ${LAYERS[0].high} * (a.yz * wide) + ${LAYERS[1].high} * (b.yz * mid) + ${LAYERS[2].high.toFixed(3)} * (c.yz * small), 0.34 * a.r + 0.38 * b.r + 0.28 * c.r);
  }
  float heaves_(vec2 p, vec2 lags, float fine) {
    const mat2 wide = ${turned(LAYERS[0])}, mid = ${turned(LAYERS[1])};
    return ${LAYERS[0].high} * (textureLod(uFroth, wide * lags, 3.0).r - 0.5) + fine * ${LAYERS[1].high} * (textureLod(uFroth, mid * p, 3.0).r - 0.5);
  }`
