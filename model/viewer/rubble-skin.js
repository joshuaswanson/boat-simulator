import * as THREE from 'three'
import { MAPPED_NOISE } from './noise.js'
import { SCAN } from './scanned.js'

/** the scanned surfaces laid over heaps of broken masonry, for the pieces of masonry.js; `shared` holds the scans and the noise, `daylight` how much sky a spot sees */
export function createRubbleSkin(shared, daylight) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95 })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, shared)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 made, tint;\nvarying vec4 vMade, vTint;\nvarying vec3 vAt, vOut;\nvarying vec2 vOn;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vMade = vec4(mod(made.x, 16.0), made.yz / 255.0, made.w); vTint = tint; vOn = uv; vAt = position; vOut = normal;
        #ifdef USE_INSTANCING
          vAt = (instanceMatrix * vec4(position, 1.0)).xyz;
        #endif`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray uColour, uSlopes;
      varying vec4 vMade, vTint;
      varying vec3 vAt, vOut;
      varying vec2 vOn;
      vec2 slope_;
      ${daylight.common}
      ${MAPPED_NOISE}
      vec3 look_(int layer, vec2 at) { return texture(uColour, vec3(at, float(layer))).rgb; }
      void feel_(int layer, vec2 at, float strength) { slope_ = (texture(uSlopes, vec3(at, float(layer))).xy * 2.0 - 1.0) * strength; }
      void heap_(int layer, vec2 at, vec2 way, float wide, vec3 tone, float strength, float lift, inout vec3 c, inout float top_) {
        vec2 q = vec2(at.x * way.x + at.y * way.y, at.y * way.x - at.x * way.y) / wide;
        vec3 s = texture(uSlopes, vec3(q, float(layer))).rgb;
        float over_ = smoothstep(-0.07, 0.07, s.b + lift - top_);
        vec2 t = (s.xy * 2.0 - 1.0) * strength;
        c = mix(c, look_(layer, q) * tone * (0.42 + 0.95 * s.b), over_);
        slope_ = mix(slope_, vec2(t.x * way.x - t.y * way.y, t.x * way.y + t.y * way.x), over_);
        top_ = mix(top_, s.b + lift, over_);
      }`).replace('#include <color_fragment>', /* glsl */`
      int kind = int(vMade.x + 0.5);
      float seed = vMade.y;
      vec2 at = vOn + vec2(seed * 97.0, 0.0);
      vec3 c = vTint.rgb;
      slope_ = vec2(0.0);
      if (kind == 10) {
        float drifts_ = smooth_(vOn * 0.55) * 0.6 + 0.4 * smooth_(vOn * 1.7 + 9.0), top_ = -1.0;
        vec3 own_ = mix(vec3(0.88, 0.86, 0.82), vTint.rgb / max(dot(vTint.rgb, vec3(0.3, 0.5, 0.2)), 0.05) * 0.84, (0.08 + 0.34 * smoothstep(0.35, 0.70, smooth_(vOn * 0.38 + 50.0))) * vMade.z);
        heap_(${SCAN.RUBBLE}, vOn + seed * 7.0, vec2(0.924, 0.383), 2.3, own_ * 0.80, 1.9, 0.0, c, top_);
        heap_(${SCAN.RUBBLE}, vOn + 5.3, vec2(-0.259, 0.966), 4.9, own_ * 0.92, 2.1, 0.42 * (drifts_ - 0.42), c, top_);
        heap_(${SCAN.GRAVEL}, vOn + 1.7, vec2(0.643, -0.766), 3.1, vec3(1.25, 1.55, 1.80), 1.5, 0.85 * (smooth_(vOn * 0.6 + 77.0) - 0.56), c, top_);
        c = mix(c, vec3(0.285, 0.255, 0.215) * (0.75 + 0.5 * cloudy_(vOn * 6.0)), 0.55 * smoothstep(0.50, 0.78, smooth_(vOn * 0.8 + 130.0)));
      } else {
        if (kind == 1) { c *= look_(${SCAN.BRICK}, at / 2.5); feel_(${SCAN.BRICK}, at / 2.5, 1.1); }
        else if (kind == 3) { vec3 tile = look_(${SCAN.PLASTER}, at) * 2.0; c = vec3(0.34, 0.135, 0.075) * (0.55 + 0.9 * hash_(vec2(seed * 71.0, 3.0))) * tile; }
        else if (kind == 4) { c *= look_(${SCAN.PLANKS}, vOn.yx * 0.6 + seed) * 2.0; feel_(${SCAN.PLANKS}, vOn.yx * 0.6 + seed, 0.7); }
        else { c *= look_(${SCAN.PLASTER}, at / 2.6) * 2.0 * (0.72 + 0.5 * cloudy_(at * 1.1)); feel_(${SCAN.PLASTER}, at / 2.6, 1.0); }
        float lies_ = smoothstep(-0.1, 0.8, vOut.y), settled_ = smoothstep(0.25, 0.75, smooth_(vAt.xz * 2.3 + vAt.y));
        if (vMade.w > 12.5) c = mix(c * 0.9, vec3(0.300, 0.268, 0.226) * (0.65 + 0.70 * cloudy_(at * 7.0)), 0.16 + (0.14 + 0.46 * lies_) * settled_);
      }
      c *= min(1.0, 0.42 / max(dot(c, vec3(0.3, 0.55, 0.15)), 0.01));
      if (vMade.w > 12.5) c *= 1.0 - vTint.a;
      sky_ = max(seenSky_(vAt.xz, 5.0), 0.6);
      diffuseColor.rgb = c;`)
      .replace('#include <lights_fragment_maps>', daylight.lights)
      .replace('#include <normal_fragment_maps>', /* glsl */`
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vOn), st1 = dFdy(vOn);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0), T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          if (det > 0.0) normal = normalize(normal + (T * slope_.x + B * slope_.y) * inversesqrt(det));
        }`)
  }
  return material
}
