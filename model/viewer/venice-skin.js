import * as THREE from 'three'
import { level } from './level.js'
import { MAPPED_NOISE, noiseMap } from './noise.js'
import { N, QUAY, SUNWARD, TILE, daylightMaps, groundNow, pressed } from './venice-land.js'
import { sight } from './venice-sight.js'

const FOLDER = new URL('venice/', import.meta.url), LAYERS = 10
export const time = { value: 0 }

export const BITES = 24
/** leaves fallen bridges out of a plain picture of the town */
export function withoutTheFallen(shader) {
  Object.assign(shader.uniforms, bites, { uGround: { value: groundNow() }, uPressed: pressed.any })
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 made;\nvarying vec3 vStands;\nvarying float vLies;').replace('#include <project_vertex>', `#include <project_vertex>
    vStands = transformed;
    vLies = abs(made.w - 14.0) < 0.5 || abs(made.w - 10.0) < 0.5 ? 1.0 : 0.0;
    #ifdef USE_INSTANCING
      vStands = (instanceMatrix * vec4(vStands, 1.0)).xyz;
    #endif`)
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vStands;\nvarying float vLies;\nuniform vec4 uFallen[${BRIDGES_DOWN}], uFallenSize[${BRIDGES_DOWN}];\nuniform sampler2D uGround;\nuniform float uPressed;`).replace('#include <map_fragment>', `
    if (uPressed > 0.5) { float left_ = texelFetch(uGround, ivec2(mod(vStands.xz / ${TILE}.0, 1.0) * ${N}.0), 0).g; if (left_ > 0.0 && vStands.y > left_ && vLies < 0.5) discard; }
    for (int i = 0; i < ${BRIDGES_DOWN}; i++) {
      vec2 d_ = vStands.xz - uFallen[i].xy, n_ = uFallen[i].zw;
      d_ -= ${TILE}.0 * floor(d_ / ${TILE}.0 + 0.5);
      if (abs(dot(d_, n_)) < uFallenSize[i].x && abs(d_.y * n_.x - d_.x * n_.y) < uFallenSize[i].y && vStands.y > uFallenSize[i].z) discard;
    }`)
}
const BRIDGES_DOWN = 6, vectors = many => Array.from({ length: many }, () => new THREE.Vector4())
/** where crashes have opened walls, as [x, y, z, radius] on one tile of land, with the way each wall looks and how far the hole is drawn out along it and up it, and which bridges have come down */
export const bites = { uBites: { value: vectors(BITES) }, uDrawnOut: { value: vectors(BITES) }, uBitten: { value: 0 }, uFallen: { value: vectors(BRIDGES_DOWN) }, uFallenSize: { value: vectors(BRIDGES_DOWN) }, uFell: { value: 0 } }

/** cuts a sheet of square tiles into the layers of one texture */
async function layers(renderer, name, colorSpace) {
  const sheet = await createImageBitmap(await (await fetch(new URL(name, FOLDER))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), side = sheet.width / 4, map = new THREE.DataArrayTexture(null, side, side, LAYERS)
  Object.assign(map, { colorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true })
  renderer.initTexture(map)
  const gl = renderer.getContext(), pen = new OffscreenCanvas(side, side).getContext('2d')
  renderer.state.activeTexture(gl.TEXTURE0)
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, renderer.properties.get(map).__webglTexture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  for (let k = 0; k < LAYERS; k++) {
    pen.drawImage(sheet, (k % 4) * side, Math.floor(k / 4) * side, side, side, 0, 0, side, side)
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas)
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY)
  sheet.close()
  return map
}

/** what little of the colours of daylight comes down through so much of the canal */
export const SUNK = 'vec3 sunk_(float deep) { return exp(-vec3(0.38, 0.26, 0.44) * max(deep, 0.0)); }'
/** the light the sunny water throws back: bright wandering threads */
export const CAUSTICS = /* glsl */`
  float threads_(vec2 p, float t) {
    float bright = 1.0;
    vec2 q = p;
    for (int i = 1; i <= 3; i++) {
      float k = float(i);
      q += vec2(cos(t * 0.9 + 1.7 * q.y + k), sin(t * 0.7 + 1.9 * q.x - k)) * 0.62 / k;
      bright = min(bright, abs(sin(q.x * 1.6 + k) * cos(q.y * 1.45 - k * 1.3)) + 0.02);
    }
    return pow(1.0 - bright, 6.0);
  }`

export async function createSkin(renderer, ground) {
  const [colour, slopes] = await Promise.all([layers(renderer, 'colour.webp', THREE.SRGBColorSpace), layers(renderer, 'slope.webp', THREE.NoColorSpace)]), [sky, bounce] = daylightMaps()
  const uniforms = { uNoise: { value: noiseMap() }, uColour: { value: colour }, uSlopes: { value: slopes }, uSky: { value: sky }, uBounce: { value: bounce }, uGround: { value: ground }, uPressed: pressed.any, uLevel: level, uTime: time, ...sight, ...bites, uSun: { value: SUNWARD } }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 1 })
  material.customProgramCacheKey = () => 'venice'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute vec4 made, tint, paint;
        attribute float whose;
        uniform sampler2D uGone;
        uniform float uSeenThrough;
        varying vec2 vUv_;
        varying vec3 vLand, vOut;
        varying vec4 vTint, vPaint;
        flat varying vec4 vMade;
        flat varying float vWhose, vGone;`)
      .replace('#include <project_vertex>', /* glsl */`#include <project_vertex>
        vUv_ = uv; vTint = tint; vMade = vec4(mod(made.x, 16.0), made.y / 255.0, made.z / 255.0, made.w);
        vec4 land_ = vec4(transformed, 1.0);
        vOut = normal; vPaint = vec4(1.0); vWhose = 0.0;
        #ifdef USE_INSTANCING
          land_ = instanceMatrix * land_; vOut = mat3(instanceMatrix) * normal; vPaint = paint;
          vWhose = fract(dot(mod(floor(instanceMatrix[3].xyz * 8.0 + 0.5), 3072.0), vec3(0.1031, 0.2371, 0.1973)));
        #endif
        vLand = land_.xyz;
        bool fallen_ = made.w > 13.5;
        int building_ = int(floor(made.x / 16.0) * 256.0 + floor(tint.a * 255.0 + 0.5) + whose + 0.5);
        vGone = fallen_ ? 0.0 : uSeenThrough * texelFetch(uGone, ivec2(building_ % 64, building_ / 64), 0).r;`)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        precision highp sampler2DArray;
        uniform sampler2DArray uColour, uSlopes;
        uniform sampler2D uSky, uBounce, uGround;
        uniform float uLevel, uTime, uPressed;
        uniform vec3 uSun;
        uniform vec4 uBites[${BITES}], uDrawnOut[${BITES}], uFallen[${BRIDGES_DOWN}], uFallenSize[${BRIDGES_DOWN}];
        uniform int uBitten, uFell;
        varying vec2 vUv_;
        varying vec3 vLand, vOut;
        varying vec4 vTint, vPaint;
        flat varying vec4 vMade;
        flat varying float vWhose, vGone;
        ${MAPPED_NOISE}
        ${CAUSTICS}
        ${SUNK}
        float sky_, bounce_, gloss_, metal_, bump_, sheen_, glass_;
        vec3 slope_, back_;
        float atHeight_(sampler2D map, vec2 at, float y) {
          vec3 v = texture2D(map, at).rgb;
          return y < 5.0 ? mix(v.r, v.g, clamp((y - 0.6) / 4.4, 0.0, 1.0)) : mix(v.g, v.b, clamp((y - 5.0) / 6.0, 0.0, 1.0));
        }
        vec3 look_(float layer, vec2 at) { return texture(uColour, vec3(at, layer)).rgb; }
        /** old bricks, sun-bleached and crusted with lime in patches */
        vec3 brick_(vec2 at) {
          vec3 c = look_(2.0, at / 2.5);
          float grey = dot(c, vec3(0.45, 0.40, 0.15));
          c = mix(vec3(grey) * vec3(1.32, 0.98, 0.80), c * vec3(0.92, 0.98, 1.10), 0.40 + 0.35 * smooth_(at * 0.37 + 5.0));
          c *= 0.74 + 0.52 * smooth_(at * 0.8);
          return mix(c, vec3(0.46, 0.41, 0.35) * (0.7 + 0.6 * grey / 0.25 * 0.5), 0.62 * smoothstep(0.44, 0.72, cloudy_(at * 0.9 + 90.0)));
        }
        /** old canvas lying slack: long soft folds that run from the ridge to the hem, gathered finer where the cord draws it in */
        float slack_(vec2 at, float girth) {
          float hem = min(at.y, girth - at.y), side_ = smoothstep(0.62 * girth * 0.5, 0.10, hem), lean = at.x + 0.10 * smooth_(at * vec2(0.9, 1.6) + 5.0) + 0.16 * (at.y - 0.5 * girth) * (smooth_(vec2(at.x * 0.8, 3.0)) - 0.5);
          float pleat = 1.0 - abs(2.0 * smooth_(vec2(lean * 3.1, at.y * 0.30 + 7.0)) - 1.0), crease = 1.0 - abs(2.0 * smooth_(vec2(lean * 8.3 + 0.5 * at.y, at.y * 0.45 + 31.0)) - 1.0), across = 1.0 - abs(2.0 * smooth_(vec2(at.x * 0.55 + 9.0, at.y * 5.5)) - 1.0);
          return 0.013 * pleat * pleat * pleat * (0.35 + 0.65 * side_) + 0.0048 * pow(crease, 5.0) + 0.0030 * pow(across, 6.0) * (1.0 - side_) + 0.0015 * smooth_(at * vec2(19.0, 13.0)) + 0.0045 * smooth_(vec2(at.x * 23.0, at.y * 1.5)) * smoothstep(0.24, 0.05, hem);
        }
        /** how high a great weight has left whatever stood here, or 0 where none came down */
        float left_(vec2 at) { return texelFetch(uGround, ivec2(mod(at / ${TILE}.0, 1.0) * ${N}.0), 0).g; }
        /** what lies behind a wall is seen only through a hole that was broken in it, never through the doors and windows beside that */
        bool seenThrough_(vec3 toEye) {
          for (int i = 0; i < uBitten; i++) {
            vec4 o_ = uDrawnOut[i];
            vec3 d_ = vLand - uBites[i].xyz;
            d_.xz -= ${TILE}.0 * floor(d_.xz / ${TILE}.0 + 0.5);
            float behind_ = -dot(d_.xz, o_.xy), nears_ = dot(toEye.xz, o_.xy), round_ = uBites[i].w;
            if (round_ <= 0.0 || behind_ > 7.0) continue;
            for (int k = -1; k <= 1; k++) {
              float far_ = nears_ > 1e-4 ? max(behind_ + 0.22 * float(k), 0.0) / nears_ : 0.0;
              if (far_ > 1.0) far_ = 0.0;
              vec3 land_ = vLand + toEye * far_, q_ = d_ + toEye * far_;
              q_ = vec3((q_.x * o_.y - q_.z * o_.x) / o_.z, q_.y / o_.w, 0.0);
              if (length(q_) / round_ + mix(0.20, 0.62, min(round_, 1.0)) * (smooth_(vec2(land_.x + land_.z, land_.y) * 1.9 / sqrt(round_) + 17.0) - 0.42) < 1.10) return true;
            }
          }
          return false;
        }
        /** scanned debris, turned by way: laid over what is there wherever it stands higher */
        void heap_(float layer, vec2 at, vec2 way, float wide, vec3 tone, float strength, float lift, inout vec3 c, inout float top_) {
          vec2 q = vec2(at.x * way.x + at.y * way.y, at.y * way.x - at.x * way.y) / wide;
          vec3 s = texture(uSlopes, vec3(q, layer)).rgb;
          float over_ = smoothstep(-0.07, 0.07, s.b + lift - top_);
          vec2 t = (s.xy * 2.0 - 1.0) * strength;
          c = mix(c, look_(layer, q) * tone * (0.42 + 0.95 * s.b), over_);
          slope_ = mix(slope_, vec3(t.x * way.x - t.y * way.y, t.x * way.y + t.y * way.x, 0.0), over_);
          top_ = mix(top_, s.b + lift, over_);
        }
        void feel_(float layer, vec2 at, float strength, float share) {
          vec3 s = texture(uSlopes, vec3(at, layer)).rgb;
          slope_ = mix(slope_, vec3((s.xy * 2.0 - 1.0) * strength, 0.0), share);
          gloss_ = mix(gloss_, s.b, share);
        }`)
      .replace('#include <color_fragment>', /* glsl */`
        int kind = int(vMade.x + 0.5), mark = int(vMade.w + 0.5);
        bool afloat = kind != 9 && (mark == 1 || mark == 9 || mark == 11 || mark == 12);
        float scar_ = 9.0, bared_ = 9.0, chipped_ = 9.0, loose_ = 0.5;
        float seed = vMade.y, high = vLand.y, over = afloat ? high : high - uLevel, far = length(vViewPosition);
        vec2 at = vUv_ + vec2(seed * 97.0, 0.0), place = mod(vLand.xz, ${TILE}.0);
        vec3 out_ = normalize(vOut);
        vec2 where_ = vec2(abs(out_.x) > abs(out_.z) ? place.y : place.x, high);
        if (vGone > 0.0 && high > ${QUAY.toFixed(1)} + 0.001 && vGone * 1.01 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
        if (uPressed > 0.5 && mark != 10 && mark != 14 && !afloat) {
          vec2 course_ = at / vec2(0.27, 0.075);
          course_.x += 0.5 * mod(floor(course_.y), 2.0);
          float loosened_ = hash_(floor(course_)), ragged_ = smooth_(vec2(vLand.x + vLand.z, vLand.y) * 1.3 + 9.0);
          vec2 about_ = vLand.xz + (vec2(loosened_, ragged_) - 0.5) * vec2(0.6, 1.2);
          if (kind > 1) {
            loosened_ = hash_(floor(at / vec2(0.19, 0.36)) + 3.0);
            about_ = vLand.xz + (vec2(smooth_(vLand.xz * 0.9 + 70.0), smooth_(vLand.xz * 0.9 + 110.0)) - 0.5) * 1.1 + (vec2(loosened_, hash_(vec2(loosened_ * 91.0, 7.0))) - 0.5) * 0.5;
          }
          float left = left_(about_);
          if (left > 0.0 && high > left + (kind > 1 ? 0.2 : 0.5) * (loosened_ - 0.5)) discard;
          if (kind == 0) for (int i = 0; i < 4; i++) {
            float beside_ = left_(about_ + vec2(i < 2 ? float(2 * i - 1) : 0.0, i < 2 ? 0.0 : float(2 * i - 5)) * 0.75);
            if (beside_ > 0.0 && high > beside_ - 0.6) bared_ = 0.0;
          }
        }
        if (uBitten + uFell > 0 && !afloat && mark != 10 && mark < 13) {
          vec2 course_ = at / vec2(0.27, 0.075);
          course_.x += 0.5 * mod(floor(course_.y), 2.0);
          loose_ = kind <= 1 ? 0.65 * hash_(floor(course_)) + 0.35 * smooth_(vLand.xy * 1.7 + vLand.z * 1.7) : 0.6 * smooth_(vLand.xz * 3.1 + vLand.y * 2.3) + 0.4 * smooth_(vLand.xy * 9.0 + vLand.z * 9.0);
          for (int i = 0; i < uBitten; i++) {
            vec3 d_ = vLand - uBites[i].xyz;
            d_.xz -= ${TILE}.0 * floor(d_.xz / ${TILE}.0 + 0.5);
            vec4 o_ = uDrawnOut[i];
            d_ = vec3((d_.x * o_.y - d_.z * o_.x) / o_.z, d_.y / o_.w, d_.x * o_.x + d_.z * o_.y);
            float round_ = abs(uBites[i].w), off_ = length(d_) / round_ + 0.22 * (loose_ - 0.5) + mix(0.20, 0.62, min(round_, 1.0)) * (smooth_(vec2(vLand.x + vLand.z, vLand.y) * 1.9 / sqrt(round_) + 17.0) - 0.42);
            if (uBites[i].w > 0.0) scar_ = min(scar_, off_);
            else chipped_ = min(chipped_, length(d_) / round_ + 1.1 * (loose_ - 0.5));
            bared_ = min(bared_, (off_ - 1.0) * round_);
          }
          if (scar_ < 1.0) discard;
          for (int i = 0; i < uFell; i++) {
            vec2 d_ = vLand.xz - uFallen[i].xy, n_ = uFallen[i].zw;
            d_ -= ${TILE}.0 * floor(d_ / ${TILE}.0 + 0.5);
            if (abs(dot(d_, n_)) < uFallenSize[i].x + 0.5 * (loose_ - 0.5) && abs(d_.y * n_.x - d_.x * n_.y) < uFallenSize[i].y && high > uFallenSize[i].z) discard;
          }
        }
        if (mark == 13 && !seenThrough_((vec4(vViewPosition, 0.0) * viewMatrix).xyz)) discard;
        slope_ = vec3(0.0); gloss_ = 0.9; metal_ = 0.0; bump_ = 0.0; glass_ = 0.0; back_ = vec3(0.0);
        vec3 c = vTint.rgb;
        float grime = cloudy_(where_ * vec2(0.55, 0.38) + seed * 31.0);
        if (kind == 0) {
          float fine = cloudy_(at * 1.9 + 11.0), coarse = cloudy_(at * vec2(0.34, 0.42) + 3.0), low = smoothstep(5.2, 0.6, high);
          float crumbs = far < 14.0 ? (cloudy_(at * 7.3 + 21.0) - 0.5) * 0.050 * (1.0 - smoothstep(8.0, 14.0, far)) : 0.0, lean = (vMade.z - 0.5) * 0.26 + 0.17 * low + crumbs, worn = coarse * 0.82 + fine * 0.18 + lean, soft = 0.0022 + min(fwidth(worn), 0.06), gone = smoothstep(0.700 - soft, 0.700 + soft, worn), under = smoothstep(0.682 - soft, 0.682 + soft, worn);
          float struck_ = 1.0 - smoothstep(0.24, 0.27, bared_);
          gone = max(gone, struck_);
          under = max(under, 1.0 - smoothstep(0.29, 0.33, bared_));
          vec3 plaster = look_(0.0, at / 3.1) * 2.0;
          feel_(0.0, at / 3.1, 0.7, 1.0);
          float old = smoothstep(0.30, 0.75, cloudy_(at * 0.23 + 40.0));
          plaster *= mix(vec3(1.0), look_(1.0, at / vec2(3.7, 4.3)) * 1.8, 0.42 * old);
          vec3 hue = vTint.rgb;
          float faded = smoothstep(0.35, 0.72, cloudy_(at * vec2(0.5, 0.21) + 70.0));
          hue = mix(hue, hue * 0.55 + dot(hue, vec3(0.33)) * 0.55 + 0.03, 0.55 * faded);
          hue = mix(hue, hue * vec3(0.78, 0.70, 0.64), 0.6 * smoothstep(0.42, 0.7, smooth_(at * vec2(0.9, 0.35) + 13.0)));
          float streak = smooth_(vec2(at.x * 5.3, high * 0.22)) * smooth_(vec2(at.x * 17.0, high * 0.5 + 9.0));
          hue *= 1.0 - 0.34 * smoothstep(0.20, 0.70, streak) * smoothstep(0.35, 0.65, grime);
          vec3 lime = vec3(0.50, 0.46, 0.40) * plaster * (0.7 + 0.5 * fine), brick = brick_(at);
          c = mix(mix(hue * plaster, lime, under), brick, gone);
          feel_(2.0, at / 2.5, 1.1, gone);
          if (far < 40.0) {
            const float d = 0.012;
            float there = lean + 0.82 * cloudy_((at + vec2(d, 0.0)) * vec2(0.34, 0.42) + 3.0) + 0.18 * cloudy_((at + vec2(d, 0.0)) * 1.9 + 11.0), above = lean + 0.82 * cloudy_((at + vec2(0.0, d)) * vec2(0.34, 0.42) + 3.0) + 0.18 * cloudy_((at + vec2(0.0, d)) * 1.9 + 11.0);
            vec2 rim = vec2(there - worn, above - worn) / d;
            slope_.xy += rim * (exp(-pow((worn - 0.682) / 0.010, 2.0)) + 1.2 * exp(-pow((worn - 0.700) / 0.010, 2.0))) * 0.95 * (1.0 - smoothstep(18.0, 40.0, far));
          }
        } else if (kind == 1) {
          c = brick_(at) * vTint.rgb;
          feel_(2.0, at / 2.5, 1.1, 1.0);
        } else if (kind == 2) {
          c = vTint.rgb * (0.56 + 0.42 * look_(0.0, vUv_ * 0.9 + seed).g * 2.0 - 0.10);
          feel_(0.0, vUv_ * 0.9 + seed, 0.55, 1.0);
          float black = smoothstep(0.52, 0.92, 0.55 * grime + 0.25 * max(-out_.y, 0.0) + 0.20 * smooth_(vec2(where_.x * 9.0, high * 0.9)) + 0.32 * cloudy_(where_ * vec2(3.1, 1.2) + 33.0));
          c = mix(c, c * vec3(0.36, 0.35, 0.33), 0.72 * black);
          gloss_ = 0.74;
          if (mark == 7 || mark == 8) {
            float run = (mark == 7 ? vUv_.x / 1.24 : vUv_.y / 0.58) + seed * 9.0, near_ = abs(fract(run + 0.5) - 0.5) * (mark == 7 ? 1.24 : 0.58), thin = max(fwidth(run) * (mark == 7 ? 1.24 : 0.58), 0.0022), ragged_ = 0.0015 + 0.0050 * smooth_(vUv_ * 23.0) * smooth_(vUv_ * 3.1 + 7.0);
            float joint = (1.0 - smoothstep(ragged_, ragged_ + thin, near_)) * min(0.004 / thin, 1.0);
            c *= 0.86 + 0.20 * hash_(vec2(floor(run + 0.0), seed * 57.0));
            c = mix(c, c * vec3(0.27, 0.25, 0.22), 0.85 * joint);
            gloss_ = mix(gloss_, 0.95, joint);
          }
          float pits = smooth_(vUv_ * 38.0 + seed * 11.0) * smooth_(vUv_ * 9.0 + 3.0);
          c *= (1.0 - 0.10 * smoothstep(0.35, 0.80, pits)) * (0.88 + 0.24 * cloudy_(vUv_ * vec2(1.9, 2.6) + seed * 23.0));
          bump_ -= 0.0012 * smoothstep(0.30, 0.85, pits);
        } else if (kind == 3) {
          vec2 q = vUv_ / 2.7 + seed * 5.0;
          c = look_(4.0, q);
          c = mix(c * vec3(0.95, 1.02, 1.1), vec3(dot(c, vec3(0.6, 0.3, 0.1))) * vec3(1.30, 0.92, 0.68), 0.25 + 0.45 * grime);
          c = mix(c, vec3(0.115, 0.120, 0.060), 0.55 * smoothstep(0.56, 0.80, cloudy_(vUv_ * 0.9 + 20.0 * seed)));
          feel_(4.0, q, 1.3, 1.0);
        } else if (kind == 4) {
          vec3 board = look_(6.0, vUv_ * vec2(0.71, 0.55) + seed) * 2.0;
          c = vTint.rgb * vPaint.rgb * mix(vec3(1.0), board, 0.55);
          c = mix(c, vec3(0.20, 0.175, 0.145) * board, vPaint.a * smoothstep(0.62, 0.80, smooth_(where_ * vec2(9.0, 3.0)) * 0.5 + 0.55 * grime));
          feel_(6.0, vUv_ * vec2(0.71, 0.55) + seed, 0.6, 1.0);
          gloss_ = 0.62;
          if (mark == 2 || mark == 3) {
            float round_ = vUv_.x / 6.2831853 + vUv_.y * 1.04, edge = fwidth(round_), half_ = smoothstep(-edge, edge, abs(fract(round_) - 0.5) - 0.25), chipped = smoothstep(0.66, 0.70, 0.35 * smooth_(vUv_ * vec2(9.0, 2.6)) + 0.65 * cloudy_(vUv_ * vec2(2.6, 0.9)) + 0.12 * smoothstep(1.5, 0.5, high));
            c = mix(vTint.rgb, mark == 2 ? vec3(0.66, 0.63, 0.56) : vec3(0.58, 0.34, 0.05), half_) * (0.72 + 0.28 * board.g);
            c = mix(c, vec3(0.17, 0.14, 0.11) * board, chipped);
            gloss_ = mix(0.42, 0.8, chipped);
          } else if (afloat) {
            vec2 g_ = vec2(vUv_.x, vUv_.y + 0.012 * smooth_(vUv_ * vec2(0.9, 3.0) + seed * 40.0)) + seed * 13.0;
            float near_ = 1.0 - smoothstep(0.004, 0.016, fwidth(vUv_.y) + fwidth(vUv_.x)), broad_ = smooth_(g_ * vec2(0.9, 26.0)), thin_ = mix(0.5, smooth_(g_ * vec2(4.0, 170.0)), near_), grain_ = 0.62 * broad_ + 0.38 * thin_, worn_ = cloudy_(vUv_ * vec2(1.7, 3.1) + seed * 17.0 + vPaint.g * 9.0);
            slope_ = vec3(0.0);
            c = mark == 11 ? vTint.rgb * vPaint.rgb : vTint.rgb;
            if (mark == 12) {
              float dull_ = smoothstep(0.52, 0.78, worn_);
              c *= (0.55 + 0.90 * grain_) * (0.84 + 0.30 * smooth_(vUv_ * vec2(1.2, 2.0) + 7.0));
              c = mix(c, vec3(dot(c, vec3(0.5, 0.35, 0.15))) * vec3(1.35, 1.12, 0.88), 0.55 * dull_);
              gloss_ = mix(0.20, 0.58, dull_);
            } else {
              float chip_ = smoothstep(0.735, 0.755, 0.62 * worn_ + 0.38 * smooth_(vUv_ * vec2(19.0, 47.0))), chalk_ = smoothstep(0.35, 0.80, cloudy_(vUv_ * vec2(0.6, 1.4) + 30.0));
              c *= (0.90 + 0.16 * grain_) * (0.90 + 0.18 * smooth_(vUv_ * vec2(2.3, 5.0)));
              c = mix(c, c * 0.86 + 0.030, 0.6 * chalk_);
              c = mix(c, vec3(0.23, 0.175, 0.115) * (0.6 + 0.7 * grain_), 0.85 * chip_);
              gloss_ = mix(mix(0.26, 0.46, chalk_), 0.8, chip_);
              bump_ -= 0.0006 * chip_;
            }
            bump_ += 0.00035 * near_ * grain_;
            c *= 1.0 - 0.30 * smoothstep(0.32, 0.05, high) * smoothstep(0.35, 0.65, cloudy_(where_ * vec2(5.0, 1.6) + 3.0));
          }
        } else if (kind == 5) {
          vec2 q = vUv_ / 2.3;
          c = vec3(0.235, 0.230, 0.222) * look_(5.0, q) * 2.0 * (0.72 + 0.5 * smooth_(vUv_ * 0.45)) * (0.85 + 0.3 * grime);
          feel_(5.0, q, 0.9, 1.0);
          gloss_ = 0.72;
        } else if (kind == 7) {
          vec2 q = vUv_;
          float own = hash_(vec2(vWhose * 91.0, seed * 37.0)), rows = 3.0;
          vec2 pane = floor(q * vec2(2.0, rows)), in_ = fract(q * vec2(2.0, rows)) - 0.5;
          float cloth = step(0.42, own) * (0.35 + 0.65 * smoothstep(0.18, 0.30, abs(q.x - 0.5) + 0.22 * step(0.72, own))) * (0.72 + 0.28 * sin(q.x * 62.0 + 4.0 * smooth_(q * 5.0)));
          c = mix(vec3(0.011, 0.010, 0.009), vec3(0.17, 0.155, 0.125), cloth * 0.8);
          slope_ = vec3((vec2(hash_(pane + own * 7.0), hash_(pane.yx + own * 13.0)) - 0.5) * 0.045 + in_ * 0.035, 0.0);
          gloss_ = 0.055; glass_ = 1.0;
        } else if (kind == 8) {
          vec2 weave = vUv_ * 420.0;
          float cloth_ = 1.0 - smoothstep(0.8, 2.4, fwidth(weave.x) + fwidth(weave.y));
          c *= (0.86 + 0.22 * smooth_(vUv_ * 7.0)) * (1.0 - 0.16 * cloth_ * (0.5 + 0.5 * sin(weave.x) * sin(weave.y)));
          back_ = 0.5 * c;
          if (mark == 9) {
            float girth = vMade.z * 4.0, hem = min(vUv_.y, girth - vUv_.y), ridge = 1.0 - smoothstep(0.0, 0.35, abs(vUv_.y - 0.5 * girth));
            float faded = 0.22 * smoothstep(0.25, 0.85, cloudy_(vUv_ * vec2(0.7, 0.9) + vPaint.r * 90.0)) + 0.16 * ridge, dirt = 0.45 * smoothstep(0.50, 0.90, cloudy_(vUv_ * vec2(3.9, 1.3) + 50.0)) + 0.5 * smoothstep(0.22, 0.03, hem);
            c = vPaint.rgb * vTint.rgb;
            c = mix(c, c * 0.72 + dot(c, vec3(0.33)) * 0.55 + 0.012, faded);
            c *= (1.0 - 0.13 * cloth_ * (0.5 + 0.5 * sin(weave.x) * sin(weave.y))) * (0.90 + 0.16 * smooth_(vUv_ * 5.0)) * (1.0 - 0.38 * min(dirt, 1.0));
            float seam = abs(fract(vUv_.x / 1.46 + 0.31) - 0.5) * 1.46, thread = max(fwidth(vUv_.x), 0.0015), stitched = step(0.45, fract(vUv_.y * 130.0));
            c *= 1.0 - 0.22 * (1.0 - smoothstep(0.007, 0.007 + thread, seam)) - 0.25 * stitched * (1.0 - smoothstep(0.0, thread, abs(seam - 0.005))) * step(thread, 0.006);
            c *= 1.0 - 0.18 * (1.0 - smoothstep(0.034, 0.034 + thread, hem));
            gloss_ = 0.84;
            if (far < 45.0) {
              const float d = 0.006;
              float now_ = slack_(vUv_, girth);
              slope_ = vec3(now_ - slack_(vUv_ + vec2(d, 0.0), girth), now_ - slack_(vUv_ + vec2(0.0, d), girth), 0.0) / d * (1.0 - smoothstep(25.0, 45.0, far));
            }
            back_ = vec3(0.0);
          }
        } else if (kind == 10) {
          float drifts_ = smooth_(vUv_ * 0.55) * 0.6 + 0.4 * smooth_(vUv_ * 1.7 + 9.0), fell_ = smooth_(vUv_ * 0.38 + 50.0), top_ = -1.0;
          vec3 own_ = mix(vec3(0.88, 0.86, 0.82), vTint.rgb / max(dot(vTint.rgb, vec3(0.3, 0.5, 0.2)), 0.05) * 0.84, (0.08 + 0.34 * smoothstep(0.35, 0.70, fell_)) * vMade.z);
          heap_(9.0, vUv_ + seed * 7.0, vec2(0.924, 0.383), 2.3, own_ * 0.80, 1.9, 0.0, c, top_);
          heap_(9.0, vUv_ + 5.3, vec2(-0.259, 0.966), 4.9, own_ * 0.92, 2.1, 0.42 * (drifts_ - 0.42), c, top_);
          heap_(8.0, vUv_ + 1.7, vec2(0.643, -0.766), 3.1, vec3(1.25, 1.65, 1.95), 1.5, 0.85 * (smooth_(vUv_ * 0.6 + 77.0) - 0.56), c, top_);
          c = mix(c, vec3(0.285, 0.255, 0.215) * (0.75 + 0.5 * cloudy_(vUv_ * 6.0)), 0.55 * smoothstep(0.50, 0.78, smooth_(vUv_ * 0.8 + 130.0)));
          gloss_ = 0.95;
        } else if (kind == 9) {
          gloss_ = 0.5;
          vec2 q = vUv_ * 2.0 - 1.0;
          float a_ = atan(q.x, q.y), r_ = length(q), edge = 0.0, vein = 1.0;
          if (mark == 5) {
            float w_ = 0.56 * sqrt(max(1.0 - q.y * q.y, 0.0)) * (1.0 - 0.28 * q.y);
            edge = w_ - abs(q.x);
            vein = min(abs(q.x) * 1.4, abs(fract((q.y - 0.7 * abs(q.x)) * 3.5) - 0.5) * 0.30 + 0.02);
          } else if (mark == 4) {
            edge = (0.50 + 0.48 * pow(abs(cos(2.5 * a_)), 0.8)) * mix(1.0, 0.66, smoothstep(1.3, 2.7, abs(a_))) - r_;
            vein = r_ * abs(sin(mod(a_ + 0.6283, 1.2566) - 0.6283));
          } else {
            edge = 0.66 + 0.30 * sqrt(abs(cos(2.5 * a_))) - r_;
            c *= 0.60 + 0.55 * smoothstep(0.05, 0.65, r_) - 0.18 * smoothstep(0.35, 0.0, abs(cos(2.5 * a_)));
          }
          #ifdef LEAFY
            diffuseColor.a = clamp(edge / max(fwidth(edge), 1e-4) + 0.5, 0.0, 1.0);
            if (diffuseColor.a < 0.02) discard;
          #endif
          if (mark != 6) {
            float fine_ = 1.0 - smoothstep(0.04, 0.16, fwidth(vein));
            c *= mix(1.0, 0.80 + 0.42 * smooth_(q * 2.3 + seed * 40.0), 0.8);
            c = mix(c, c * 1.55 + vec3(0.010, 0.016, 0.004), fine_ * (1.0 - smoothstep(0.012, 0.055, vein)));
          }
          slope_ = vec3(q * vec2(0.55, 0.25), 0.0);
          back_ = c * vec3(0.9, 1.0, 0.35);
        } else {
          c *= vPaint.a > 0.99 ? vec3(1.0) : vPaint.rgb;
          gloss_ = 0.55;
        }
        if (kind <= 2) {
          float damp = smoothstep(1.9 + 1.2 * grime, 0.55, high);
          c *= mix(vec3(1.0), vec3(0.62, 0.60, 0.56), 0.75 * damp);
          float salt = smoothstep(0.52, 0.80, cloudy_(where_ * 2.1 + 60.0)) * smoothstep(0.7, 1.3, high) * smoothstep(3.0, 1.7, high);
          c = mix(c, vec3(0.60, 0.58, 0.54), 0.45 * salt);
        }
        if (chipped_ < 1.0) c = loose_ < 0.34 ? c * 0.20 : mix(c, vec3(0.60, 0.33, 0.22), 0.45) * (0.55 + 0.75 * smooth_(where_ * 23.0));
        if (scar_ < 1.5) c *= mix(0.62, 1.0, smoothstep(1.0, 1.10, scar_)) * mix(1.0, 0.80, step(abs(smooth_(where_ * 2.3 + 5.0) - 0.5), 0.012) * step(1.1, scar_));
        if (kind <= 5 && high < 1.4 && !afloat && mark != 10 && mark < 13) {
          float ragged = 0.42 * cloudy_(where_ * vec2(1.7, 2.4) + 15.0) + 0.16 * smooth_(where_ * 11.0), tide = smoothstep(0.66, 0.50, high - ragged + 0.18), slime = smoothstep(0.50, 0.12, high - ragged + 0.18), weedy = smooth_(where_ * vec2(26.0, 7.0));
          c = mix(c, c * 0.30 + vec3(0.016, 0.019, 0.010), 0.85 * tide);
          c = mix(c, mix(vec3(0.030, 0.046, 0.012), vec3(0.085, 0.125, 0.026), weedy * smoothstep(-0.7, 0.35, high)), slime * (0.62 + 0.38 * weedy));
          float shells = step(0.80, smooth_(where_ * 34.0)) * smoothstep(0.10, -0.10, high);
          c = mix(c, vec3(0.22, 0.215, 0.18), 0.6 * shells);
          gloss_ = mix(gloss_, 0.45, slime);
          bump_ += 0.014 * slime * weedy;
        }
        if (mark >= 14) {
          if (kind != 10) {
            float settled_ = smoothstep(0.25, 0.75, 0.6 * smooth_(vLand.xz * 1.9 + vLand.y) + 0.4 * smooth_(vLand.xz * 6.1 + 13.0 * seed)), lies_ = smoothstep(-0.1, 0.8, out_.y);
            c = mix(c * 0.90, vec3(0.300, 0.268, 0.226) * (0.65 + 0.70 * cloudy_(at * 7.0)), 0.16 + (0.14 + 0.46 * lies_) * settled_);
          }
          c *= 1.0 - vTint.a;
        }
        float wet = smoothstep(0.22 + 0.10 * smooth_(where_ * 3.0), 0.04, over);
        if (afloat) { wet *= 0.4; c = mix(c, vec3(0.040, 0.052, 0.020), 0.6 * smoothstep(0.045, 0.0, high) * step(0.5, float(kind == 4 ? 1 : 0))); }
        c *= 1.0 - 0.42 * wet * step(float(kind), 6.5);
        gloss_ = mix(gloss_, 0.24, wet * step(float(kind), 6.5));
        if (over < 0.0 && cameraPosition.y < 0.0) c *= sunk_(-over);
        diffuseColor.rgb = c;
        vec2 spot = (vLand.xz + out_.xz * 1.3) / ${TILE}.0;
        sky_ = atHeight_(uSky, spot, high);
        bounce_ = atHeight_(uBounce, spot, high) * 0.5;
        if (mark >= 14) { float over_ = left_(vLand.xz); if (over_ > 0.0 && over_ < high + 0.9) sky_ = max(sky_, 0.85); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gloss_;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vUv_), st1 = dFdy(vUv_);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0), T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          if (det > 0.0) {
            float s = inversesqrt(det) * float(gl_FrontFacing ? 1.0 : 1.0);
            normal = normalize(normal + (T * slope_.x + B * slope_.y) * s);
          }
          float d = dot(q0, cross(q1, nonPerturbedNormal));
          if (abs(d) > 1e-9 && far < 60.0) {
            vec3 grad = sign(d) * (dFdx(bump_) * cross(q1, nonPerturbedNormal) + dFdy(bump_) * cross(nonPerturbedNormal, q0));
            normal = normalize(abs(d) * normal - clamp(grad, -1.2 * abs(d), 1.2 * abs(d)));
          }
        }`)
      .replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
        float down_ = clamp(0.5 - 0.5 * out_.y, 0.0, 1.0), open_ = sky_ * (0.45 + 0.55 * sky_);
        iblIrradiance *= mix(open_, 0.75 * open_, down_) * vec3(1.14, 1.0, 0.80);
        radiance *= mix(sky_ * sky_, sky_, glass_);
        irradiance = vec3(1.0, 0.80, 0.60) * (bounce_ * 9.0 + 0.10) * (0.6 + 0.4 * sky_) * (1.0 - 0.5 * max(out_.y, 0.0));`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        #if NUM_DIR_LIGHT_SHADOWS > 1
        float rises = over / uSun.y;
        if (over > 0.0 && rises < 11.0 && glass_ < 0.5) {
          vec3 water = vec3(vLand.x + uSun.x * rises, uLevel, vLand.z + uSun.z * rises), toward = vec3(uSun.x, -uSun.y, uSun.z);
          float faces = max(dot(out_, toward), 0.0);
          vec4 bed = textureLod(uGround, water.xz / ${TILE}.0, 0.0);
          if (faces > 0.0 && bed.b > 0.0) {
            float lit = townLit_(directionalShadowMap[1], vDirectionalShadowCoord[1].xyz + vec3(rises * uSun.x / ${TILE}.0 + uSun.x / uSun.y * over / ${TILE}.0, rises * uSun.z / ${TILE}.0 + uSun.z / uSun.y * over / ${TILE}.0, over / 69.0), 0.0016);
            vec2 p = water.xz * vec2(1.05, 1.25) + vec2(0.0, high * 0.35);
            float soft = smoothstep(0.0, 1.4, rises), bright = mix(1.0, 0.16 + 3.1 * threads_(p, uTime * 1.15), 0.55 + 0.37 * soft);
            reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * vec3(1.0, 0.93, 0.76) * lit * faces * bright * 1.8 * smoothstep(0.0, 1.4, bed.b) * (1.0 - smoothstep(5.0, 11.0, rises));
          }
        }
        reflectedLight.directDiffuse += back_ * RECIPROCAL_PI * directionalLights[0].color * 0.35 * max(-dot(normal, directionalLights[0].direction), 0.0) * sunlight_();
        #endif`)
  }
  const leafy = material.clone()
  Object.assign(leafy, { defines: { ...material.defines, LEAFY: '' }, alphaToCoverage: true, side: THREE.DoubleSide, onBeforeCompile: material.onBeforeCompile, customProgramCacheKey: () => 'venice leaves' })
  return { material, leafy, uniforms }
}
