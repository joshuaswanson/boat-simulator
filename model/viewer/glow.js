import * as THREE from 'three'

const HALVINGS = 5
const full = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/** The picture on the screen has been through the neutral tone curve, which is undone here to tell a flame from white paint. */
const GATHER = /* glsl */`
  uniform sampler2D uSeen;
  uniform float uAbove;
  varying vec2 vUv;
  vec3 light(vec2 at) {
    vec3 shown = texture2D(uSeen, at).rgb;
    shown = mix(shown / 12.92, pow((shown + 0.055) / 1.055, vec3(2.4)), step(0.04045, shown));
    float peak = max(shown.r, max(shown.g, shown.b)), was = 0.52 + 0.0576 / max(1.0 - peak, 0.008);
    return shown * min(max(was - uAbove, 0.0), 5.0);
  }
  void main() {
    vec2 e = 1.0 / vec2(textureSize(uSeen, 0));
    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
      vec3 c = light(vUv + (vec2(i, j) * 2.0 - 1.0) * e);
      float w = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
      sum += w * c;
      total += w;
    }
    gl_FragColor = vec4(sum / total, 1.0);
  }`
const SHRINK = /* glsl */`
  uniform sampler2D uSeen;
  varying vec2 vUv;
  void main() {
    vec2 e = 1.0 / vec2(textureSize(uSeen, 0));
    gl_FragColor = vec4(0.5 * texture2D(uSeen, vUv).rgb + 0.125 * (texture2D(uSeen, vUv + e).rgb + texture2D(uSeen, vUv - e).rgb + texture2D(uSeen, vUv + vec2(e.x, -e.y)).rgb + texture2D(uSeen, vUv + vec2(-e.x, e.y)).rgb), 1.0);
  }`
const SPREAD = /* glsl */`
  uniform sampler2D uSeen;
  varying vec2 vUv;
  void main() {
    vec2 e = 1.0 / vec2(textureSize(uSeen, 0));
    vec3 sum = vec3(0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) sum += (2.0 - abs(float(i))) * (2.0 - abs(float(j))) / 16.0 * texture2D(uSeen, vUv + vec2(i, j) * e).rgb;
    gl_FragColor = vec4(sum, 1.0);
  }`
const SHINE = SPREAD.replace('uniform sampler2D uSeen;', 'uniform sampler2D uSeen;\n  uniform float uStrength;').replace('gl_FragColor = vec4(sum, 1.0);', 'gl_FragColor = vec4(pow(1.0 - exp(-uStrength * sum), vec3(1.0 / 2.2)), 1.0);')

/** what is brighter than `above`, where white paint in full light is about 1, spills a little light about itself, as it does in a lens and in an eye */
export function createGlow(renderer, { above, strength }) {
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), size = new THREE.Vector2()
  quad.frustumCulled = false
  scene.add(quad)
  const pass = (fragmentShader, blending = {}) => new THREE.ShaderMaterial({ uniforms: { uSeen: { value: null }, uAbove: { value: above }, uStrength: { value: strength } }, vertexShader: full, fragmentShader, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...blending })
  const gather = pass(GATHER), shrink = pass(SHRINK), adds = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }
  const spread = pass(SPREAD, adds), shine = pass(SHINE, { ...adds, blendDst: THREE.OneMinusSrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
  const steps = Array.from({ length: HALVINGS }, () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }))
  let seen = null
  const run = (material, from, into) => {
    quad.material = material
    material.uniforms.uSeen.value = from
    renderer.setRenderTarget(into)
    renderer.render(scene, eye)
  }
  return () => {
    renderer.getDrawingBufferSize(size)
    if (seen?.image.width !== size.x || seen.image.height !== size.y) {
      seen?.dispose()
      seen = new THREE.FramebufferTexture(size.x, size.y)
      seen.minFilter = seen.magFilter = THREE.LinearFilter
      steps.forEach((step, k) => step.setSize(Math.max(size.x >> (k + 2), 1), Math.max(size.y >> (k + 2), 1)))
    }
    renderer.copyFramebufferToTexture(seen)
    const { autoClear } = renderer
    renderer.autoClear = false
    run(gather, seen, steps[0])
    for (let k = 1; k < HALVINGS; k++) run(shrink, steps[k - 1].texture, steps[k])
    for (let k = HALVINGS - 1; k > 0; k--) run(spread, steps[k].texture, steps[k - 1])
    run(shine, steps[0].texture, null)
    renderer.autoClear = autoClear
  }
}
