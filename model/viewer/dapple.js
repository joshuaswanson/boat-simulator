import { sunlit } from './sea.js'

const uniforms = { uDapple: { value: 0 }, uRipple: { value: 0 } }

export function dappleFrom(depth) {
  uniforms.uDapple.value = depth > 0 ? sunlit() : 0
  uniforms.uRipple.value = performance.now() / 1000
}

export function dapple(shader) {
  Object.assign(shader.uniforms, uniforms)
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAfloat;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvAfloat = (modelMatrix * vec4(transformed, 1.0)).xyz;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', /* glsl */`#include <common>
      uniform float uDapple, uRipple;
      varying vec3 vAfloat;
      float dancing(vec2 p) {
        vec2 i = p;
        float bright = 0.0;
        for (int k = 0; k < 4; k++) {
          float t = uRipple * (0.7 - 0.12 * float(k)) + float(k) * 2.1;
          i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
          bright += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.012), p.y / (cos(i.y + t) / 0.012)));
        }
        return pow(clamp(1.17 - pow(bright / 4.0, 1.4), 0.0, 1.0), 8.0);
      }`)
    .replace('#include <opaque_fragment>', /* glsl */`
      float upward_ = max(inverseTransformDirection(normal, viewMatrix).y, 0.0);
      outgoingLight *= 1.0 + uDapple * exp(vAfloat.y / 26.0) * upward_ * (2.2 * dancing(mod(vAfloat.xz * 2.4, 6.2832) - 250.0) - 0.15);
      outgoingLight *= mix(vec3(1.0), vec3(0.50, 0.86, 1.06), uDapple);
      #include <opaque_fragment>`)
}
