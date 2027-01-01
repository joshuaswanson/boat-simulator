import * as THREE from 'three'
import { MAPPED_NOISE, noiseMap } from './noise.js'
import { SCAN, layers } from './scanned.js'
import { DAYLIGHT } from './tuebingen-land.js'

/** how a wall is made, and what else a face may be; `face` is [how long the wall is or what fills an opening, how high its eaves stand, style + a share of its own, kind] */
export const STYLE = { PLAIN: 0, SHUTTERED: 1, TIMBERED: 2, ASHLAR: 3 }, KIND = { WALL: 0, TILES: 1, FLAT: 2, JOINERY: 3, MASONRY: 4, CONCRETE: 5, ASPHALT: 6 }, WINDOW = -1, DOOR = -2, GLAZED = -3
/** the colours of shutters; which one a house has lies in the share of its mark that `keyed` gives */
export const LEAVES = [[0.050, 0.092, 0.060], [0.155, 0.075, 0.050], [0.17, 0.185, 0.185], [0.015, 0.20, 0.17], [0.33, 0.022, 0.025], [0.25, 0.28, 0.18], [0.58, 0.55, 0.48], [0.20, 0.235, 0.25], [0.42, 0.16, 0.05]]
const KEYS = 31
export const keyed = (leaf, share) => (Math.floor(share * KEYS) + (leaf + 0.5) / LEAVES.length) / KEYS
export const leafOf = mark => LEAVES[Math.floor((mark % 1) * KEYS % 1 * LEAVES.length)]
export const STOREY = { old: 2.7, young: 2.95 }, PITCH = { old: 1.9, young: 2.6 }, SILL = 0.95, GLASS = { half: 0.5, tall: 1.4 }, STAIN = 0.75

const SURFACES = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray uColour, uSlopes;
  varying vec4 vFace;
  varying vec3 vPaint, vAt, vOut;
  varying vec2 vOn;
  varying float vGround;
  float glass_, gloss_;
  ${DAYLIGHT.common}
  vec2 slope_;
  ${MAPPED_NOISE}
  vec3 look_(int layer, vec2 at) { return texture(uColour, vec3(at, float(layer))).rgb; }
  void feel_(int layer, vec2 at, float strength, float share) {
    vec3 s = texture(uSlopes, vec3(at, float(layer))).rgb;
    slope_ = mix(slope_, (s.xy * 2.0 - 1.0) * strength, share);
    gloss_ = mix(gloss_, s.b, share);
  }
  /** flat tiles with rounded ends, hung in overlapping rows; each lies a little out of true and was fired its own shade */
  const vec3 LEAVES[${LEAVES.length}] = vec3[](${LEAVES.map(leaf => `vec3(${leaf.map(v => v.toFixed(3)).join(', ')})`).join(', ')});
  vec3 tiles_(vec3 c, float wide) {
    vec2 tile = vec2(vOn.x / 0.18, vOn.y / 0.155 + 0.10 * (smooth_(vec2(vOn.x * 0.7, vOn.y * 0.3)) - 0.5));
    tile.x += 0.5 * mod(floor(tile.y), 2.0);
    vec2 in_ = fract(tile) - vec2(0.5, 0.0), own = floor(tile);
    float clear_ = 1.0 - smoothstep(0.05, 0.16, wide), tone = hash_(own), lip = in_.y - 0.30 * (1.0 - sqrt(max(1.0 - 3.6 * in_.x * in_.x, 0.0)));
    float shade = smoothstep(-0.02, 0.15, lip), seam = smoothstep(0.5, 0.46, abs(in_.x));
    vec3 baked = look_(${SCAN.PLASTER}, vOn * 1.7 + tone * 9.0) * 2.0;
    vec3 fired = c * mix(vec3(1.0), 0.62 + 0.78 * vec3(tone, tone * 0.96, tone * 0.90 + 0.04), clear_ * 0.85) * mix(vec3(1.0), baked, 0.6);
    fired = mix(fired, c * vec3(0.50, 0.50, 0.55), step(0.93, hash_(own + 31.0)) * clear_);
    fired *= mix(0.90, (0.34 + 0.66 * shade) * (0.72 + 0.28 * seam), clear_);
    slope_ = clear_ * vec2((hash_(own + 7.0) - 0.5) * 0.30, -0.16 - 0.22 * (1.0 - smoothstep(0.0, 0.3, lip)));
    float weather = cloudy_(vOn * vec2(0.30, 0.16) + vFace.z * 40.0), lichen = smoothstep(0.52, 0.70, cloudy_(vAt.xz * 0.9 + vAt.y + 20.0));
    fired *= 0.70 + 0.62 * weather;
    fired = mix(fired, vec3(0.055, 0.055, 0.045), 0.20 * smoothstep(0.50, 0.75, cloudy_(vec2(vOn.x * 1.3, vOn.y * 0.12) + 60.0)));
    gloss_ = 0.82;
    return mix(fired, mix(vec3(0.16, 0.165, 0.10), vec3(0.26, 0.25, 0.20), tone), 0.42 * lichen);
  }
  /** rendered and painted long ago: the trowel's marks, rain streaks, damp at the foot, faded where the sun comes */
  vec3 plaster_(vec3 c, vec2 at) {
    float worn = cloudy_(at * vec2(0.16, 0.20) + vFace.z * 50.0), streak = smooth_(vec2(at.x * 4.3, at.y * 0.20)) * smooth_(vec2(at.x * 13.0, at.y * 0.45 + 9.0));
    vec3 scan = look_(${SCAN.PLASTER}, at / 2.9) * 2.0, old = look_(${SCAN.WORN}, at / vec2(5.3, 6.1)) * 2.0;
    c = mix(c, c * 0.72 + dot(c, vec3(0.33)) * 0.34, smoothstep(0.35, 0.7, worn));
    c *= mix(vec3(1.0), scan, 0.85) * mix(vec3(1.0), old, 0.20 * smoothstep(0.42, 0.62, worn));
    c *= 1.0 - 0.15 * smoothstep(0.24, 0.66, streak);
    c *= 0.90 + 0.20 * cloudy_(at * 1.7);
    feel_(${SCAN.PLASTER}, at / 2.9, 0.9, 1.0);
    gloss_ = 0.93;
    return c;
  }
  vec3 stones_(vec3 tint, vec2 at, float size) {
    vec3 scan = look_(${SCAN.BLOCKS}, at / size);
    float grey = dot(scan, vec3(0.4, 0.4, 0.2));
    feel_(${SCAN.BLOCKS}, at / size, 1.5, 1.0);
    return tint * mix(vec3(grey), scan, 0.10) * 3.1 * (0.72 + 0.5 * cloudy_(at * 0.3));
  }`

const PAINTED = /* glsl */`
  glass_ = 0.0; gloss_ = 0.9; slope_ = vec2(0.0);
  float wide_ = max(fwidth(vOn.x), fwidth(vOn.y)), soft = clamp(wide_, 0.004, 0.25), seed = fract(vFace.z), style = floor(vFace.z);
  vec2 across = length(vOut.xz) > 0.01 ? normalize(vec2(vOut.z, -vOut.x)) : vec2(1.0, 0.0), at = vec2(dot(vAt.xz, across), vAt.y);
  if (vFace.w < 0.5 && vFace.x > 0.0 && vFace.x < 0.9) at = vec2(vOn.x, vAt.y);
  vec3 c = vPaint;
  if (vFace.w > 5.5) c = mix(vec3(0.10), vec3(0.27, 0.265, 0.25), step(0.30, abs(vOn.y / 17.0 - 0.5))) * (0.8 + 0.3 * smooth_(vOn * 21.0)) * (0.8 + 0.4 * cloudy_(vOn * 0.4));
  else if (vFace.w > 4.5) {
    c = plaster_(vec3(0.40, 0.385, 0.345), vOn * 1.3);
    float board = abs(fract(vOn.y / 0.22) - 0.5);
    c *= 1.0 - 0.10 * smoothstep(0.46, 0.5, board) * (1.0 - smoothstep(0.02, 0.1, wide_));
    c *= 1.0 - 0.45 * smoothstep(0.46, 0.72, cloudy_(vec2(vOn.x * 0.9, vOn.y * 0.10) + 5.0));
  } else if (vFace.w > 3.5) {
    c = stones_(vPaint, vOn, 2.5);
    float moss = smoothstep(0.44, 0.66, cloudy_(vOn * vec2(0.35, 0.5) + 3.0) + 0.22 * smoothstep(1.4, 0.1, vAt.y));
    c = mix(c, look_(${SCAN.MOSSY}, vec2(vOn.x / 2.3, 0.02 + 0.2 * smooth_(vOn))) * vec3(0.75, 0.9, 0.55), 0.62 * moss);
    c *= mix(1.0, 0.45, smoothstep(0.30, 0.0, vAt.y - 0.25 * smooth_(vOn * 2.0)));
  } else if (vFace.w > 2.5) {
    vec3 board = look_(${SCAN.PLANKS}, vec2(vOn.y, vOn.x) * 0.5 + seed) * 2.0;
    c *= mix(vec3(1.0), board, 0.45) * (0.85 + 0.25 * smooth_(at * 3.0));
  } else if (vFace.w > 1.5) c *= (0.6 + 0.7 * cloudy_(vAt.xz * 0.3)) * (0.85 + 0.3 * smooth_(vAt.xz * 11.0));
  else if (vFace.w > 0.5) c = tiles_(c, wide_);
  else if (style > 2.5) {
    vec2 block = vec2(vOn.x / 0.85 + 0.5 * mod(floor(vOn.y / 0.42), 2.0), vOn.y / 0.42), seam = min(fract(block), 1.0 - fract(block)) * vec2(0.85, 0.42);
    c = plaster_(c * mix(0.72 + 0.5 * hash_(floor(block)), 1.0, smoothstep(0.1, 0.4, wide_)), at);
    c *= 1.0 - 0.42 * (1.0 - smoothstep(0.0, 0.020 + soft, min(seam.x, seam.y))) * (1.0 - smoothstep(0.05, 0.2, wide_));
    c *= 1.0 - 0.5 * smoothstep(0.5, 0.75, cloudy_(at * vec2(0.5, 0.12) + 80.0));
    float n = floor(vFace.x / 5.5), apart = vFace.x / max(n, 1.0), aside = abs(fract(vOn.x / apart) - 0.5) * apart, tall_ = mod(vFace.y, 500.0), foot_ = tall_ > 22.0 ? tall_ - 7.5 : 3.0, rise = (vOn.y - foot_) / max(tall_ - 1.5 - foot_, 1.0);
    float lancet = n > 0.5 && tall_ > 7.0 && rise > 0.0 && rise < 1.0 ? 1.0 - smoothstep(0.95, 0.95 + soft, aside + 4.5 * max(rise - 0.78, 0.0)) : 0.0;
    float lead = step(0.06, abs(aside - 0.45)) * step(0.05, aside);
    c = mix(c, mix(vec3(0.36, 0.30, 0.22), vec3(0.02, 0.024, 0.028), lead), lancet);
    glass_ = 0.8 * lancet * lead;
  } else {
    c = plaster_(c, at);
    float shelter = vFace.x > -0.5 ? vFace.y - vOn.y : 9.0;
    c *= 1.0 - 0.38 * smoothstep(1.5, 0.0, shelter) * step(0.0, shelter);
    if (vFace.x > -0.5) {
      float ragged = vOn.y - 0.5 * cloudy_(at * vec2(0.8, 0.5) + 30.0);
      c *= 1.0 - 0.34 * smoothstep(1.0, 0.1, ragged) * step(0.0, vFace.y) * step(vOn.y, 0.8);
      float plinth = (1.0 - smoothstep(0.58, 0.58 + soft, vOn.y)) * step(0.0, vFace.y);
      if (plinth > 0.0) c = mix(c, stones_(vec3(0.30, 0.275, 0.235), at, 2.1), plinth);
      if (style > 1.5) {
        float n = max(floor((vFace.x - 0.5) / ${PITCH.old.toFixed(2)}), 1.0), apart = vFace.x / n, level_ = (vOn.y - ${SILL.toFixed(2)}) / ${STOREY.old.toFixed(2)}, bow = 0.05 * (smooth_(at * 0.45) - 0.5);
        vec2 in_ = vec2(fract(vOn.x / apart) - 0.5, fract(level_)) * vec2(apart, ${STOREY.old.toFixed(2)}) + bow;
        float beam = min(abs(in_.y + 0.06), min(abs(abs(in_.x) - 0.70), min(abs(in_.y - 2.35), abs(in_.y - 1.58)))), brace = in_.y > 1.66 ? abs(abs(in_.x) - 0.15 - 0.5 * (in_.y - 1.66)) : 9.0, deep = min(beam, brace + 0.015) + 0.02 * (smooth_(at * 6.0) - 0.5);
        float lower = vFace.y < 0.0 ? 0.0 : 0.78, wood = (1.0 - smoothstep(0.085, 0.085 + soft, deep)) * step(0.0, level_ - lower);
        vec3 grain = look_(${SCAN.PLANKS}, at * vec2(0.45, 0.45)) * 2.0;
        c *= 1.0 - 0.30 * (1.0 - smoothstep(0.085, 0.15, deep)) * step(0.0, level_ - lower);
        c = mix(c, vec3(0.095, 0.058, 0.040) * grain * (0.7 + 0.6 * smooth_(at * 2.0)), wood);
      }
    } else {
      vec2 in_ = vOn;
      float below = smoothstep(-${(STAIN + 0.13).toFixed(2)}, -0.15, in_.y) * step(in_.y, -0.1) * smoothstep(0.72, 0.5, abs(in_.x)) * smooth_(vec2(at.x * 9.0, at.y * 0.4));
      c *= 1.0 - 0.32 * below;
      if (vFace.x < -2.5) {
        float half_ = floor(vFace.y) * 0.005, tall_ = fract(vFace.y) * 10.0, leaf = 2.0 * half_ / max(floor(half_ / 0.45 + 0.5), 1.0), side = half_ - abs(vOn.x), bar = (0.5 - abs(fract((vOn.x + half_) / leaf) - 0.5)) * leaf;
        float pane = smoothstep(0.045, 0.045 + soft, min(min(side, bar), min(vOn.y, tall_ - vOn.y)));
        vec3 eye = normalize(vAt - uEye), to = vec3(dot(eye.xz, across), eye.y, -dot(eye, normalize(vOut)));
        vec2 room = vOn + to.xy / max(to.z, 0.15) * 2.4;
        vec3 within_ = mix(vec3(0.022, 0.023, 0.024), vec3(0.085, 0.078, 0.064), smoothstep(1.0, 2.6, room.y)) * (0.55 + 0.7 * hash_(floor(vAt.xz * 0.5) + floor(vAt.y * 0.35)));
        vec2 sheet_ = floor(vec2((vOn.x + half_) / leaf, 0.0)) + floor(vAt.xz * 0.4);
        float tilt_ = 0.10 * (hash_(sheet_) - 0.5), up = eye.y + tilt_ + 0.05 * (smooth_(vAt.xy * 0.7 + seed * 9.0) - 0.5), grazing = 0.16 + 0.84 * pow(1.0 - clamp(to.z, 0.0, 1.0), 4.0);
        vec3 mirrored = mix(vec3(0.05, 0.065, 0.045), mix(vec3(0.52, 0.60, 0.68), vec3(0.20, 0.33, 0.55), smoothstep(0.05, 0.7, up)), smoothstep(0.02, 0.10, up + 0.10 * (smooth_(vAt.xz * 0.6 + 7.0) - 0.5)));
        c = mix(vec3(0.045, 0.046, 0.048), within_ + mirrored * grazing, pane);
        glass_ = pane;
      } else if (vFace.x < -1.5) {
        in_.x = abs(in_.x);
        vec3 plank = look_(${SCAN.PLANKS}, in_ * 0.6 + seed) * 2.0;
        float leaf = step(in_.x, 0.52) * step(in_.y, 2.05);
        c = mix(stones_(vec3(0.42, 0.38, 0.31), at, 1.6), vec3(0.10, 0.062, 0.04) * plank * (0.55 + 0.6 * step(0.12, abs(fract(in_.x * 4.0) - 0.5))), leaf);
      } else {
        vec2 d = vec2(abs(in_.x) - ${GLASS.half.toFixed(2)}, abs(in_.y - 0.7) - 0.7);
        float edge = max(d.x, d.y), inside = 1.0 - smoothstep(0.0, soft, edge), frame = 1.0 - smoothstep(0.13, 0.13 + soft, edge), shuttered = step(0.5, style) * step(style, 1.5);
        float shutter = shuttered * (1.0 - smoothstep(0.24, 0.24 + soft, abs(abs(in_.x) - 0.84))) * (1.0 - smoothstep(0.0, soft, d.y)), shade = shuttered * (1.0 - smoothstep(0.24, 0.32, abs(abs(in_.x) - 0.86))) * (1.0 - smoothstep(0.0, 0.10, abs(in_.y - 0.64) - 0.7));
        vec3 wood = look_(${SCAN.PLANKS}, vec2(in_.y, in_.x) * 0.55 + seed) * 2.0, leaf = LEAVES[int(fract(seed * ${KEYS}.0) * ${LEAVES.length}.0)];
        float slat = fract(in_.y * 17.0), rail = step(0.19, abs(abs(in_.x) - 0.84)), clear_ = 1.0 - smoothstep(0.02, 0.05, wide_);
        c *= 1.0 - 0.35 * shade * (1.0 - shutter);
        c = mix(c, leaf * mix(vec3(1.0), wood, 0.6) * mix(0.8, mix(0.38 + 0.75 * slat, 1.0, rail), clear_), shutter);
        c = mix(c, vec3(0.62, 0.60, 0.54) * look_(${SCAN.PLASTER}, in_ * 0.7 + seed) * 2.0, frame * (1.0 - inside));
        float reveal = smoothstep(0.0, 0.045, -edge), bars = min(abs(in_.x), min(0.006 + min(abs(in_.y - 0.47), abs(in_.y - 0.93)), -d.x - 0.03)), pane = smoothstep(0.028, 0.028 + soft, min(bars, -d.y - 0.03)), own = hash_(floor(vAt.xz * 0.7) + floor(vAt.y * 0.4) + seed * 91.0);
        vec3 eye = normalize(vAt - uEye), to = vec3(dot(eye.xz, across), eye.y, -dot(eye, normalize(vOut)));
        vec2 back = in_ + to.xy / max(to.z, 0.15) * 0.22, room = in_ + to.xy / max(to.z, 0.15) * 2.6;
        float drawn = step(0.40, own) * smoothstep(0.02, 0.05, abs(back.x) - mix(0.14, 0.36, fract(own * 7.0))), fold = 0.72 + 0.28 * sin(back.x * 58.0 + 3.0 * smooth_(vec2(back.x * 6.0, 1.0)));
        vec3 within_ = mix(vec3(0.030, 0.027, 0.023), vec3(0.070, 0.060, 0.046), smoothstep(0.9, 2.2, room.y)) * (0.6 + 0.8 * own) * (1.0 - 0.5 * smoothstep(1.0, 2.5, abs(room.x)));
        within_ = mix(within_, vec3(0.30, 0.285, 0.245) * fold * smoothstep(1.5, 0.9, back.y * 0.9), 0.62 * drawn);
        within_ *= 1.0 - 0.6 * smoothstep(1.15, 1.4, in_.y);
        vec3 sash = vec3(0.74, 0.72, 0.66) * (0.78 + 0.25 * smooth_(in_ * 31.0));
        c = mix(c, mix(sash, within_, pane) * mix(0.35, 1.0, reveal), inside);
        glass_ = inside * pane;
        vec2 cell = floor(vec2(in_.x * 2.0 + 4.0, in_.y * 1.02));
        slope_ = mix(slope_, (vec2(hash_(cell + own * 7.0), hash_(cell.yx + own * 13.0)) - 0.5) * 0.05, glass_);
      }
    }
  }
  bool upright = vFace.w < 0.5 || vFace.w > 2.5;
  float up_ = vFace.w < 0.5 && vFace.x > -0.5 && vFace.y > 0.0 ? vOn.y : upright ? max(vAt.y - vGround, 0.5) : 12.0;
  sky_ = seenSky_(vAt.xz + normalize(vOut + 1e-4).xz * 1.6, up_);
  sky_ *= 1.0 - 0.45 * clamp(-vOut.y, 0.0, 1.0);`

/** how far great weights have pressed down what stood on each spot; the corner of that map, how wide its cells are, and whether there is anything to see of it */
export const PRESSED = { uPressed: { value: new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType) }, uPressedCorner: { value: new THREE.Vector4(0, 0, 1, 0) } }
PRESSED.uPressed.value.needsUpdate = true
/** where shot has gone through a wall or a roof, or with a radius below 0 only chipped the stone, and which way each of those faces looks */
export const HOLES = 24, holes = { uHoles: { value: Array.from({ length: HOLES }, () => new THREE.Vector4()) }, uHoleWays: { value: Array.from({ length: HOLES }, () => new THREE.Vector3()) }, uHoled: { value: 0 } }
const SHOT_THROUGH = {
  common: `uniform vec4 uHoles[${HOLES}];
  uniform vec3 uHoleWays[${HOLES}];
  uniform int uHoled;
  float torn_, chipped_;
  void shotAt_(vec3 at) {
    torn_ = chipped_ = 9.0;
    for (int i = 0; i < uHoled; i++) {
      vec3 off = at - uHoles[i].xyz;
      float r = abs(uHoles[i].w), deep = dot(off, uHoleWays[i]);
      if (abs(deep) > 0.9 || dot(off, off) > 9.0 * r * r + 1.0 || vFace.w < 1.5 && dot(vOut, uHoleWays[i]) < 0.4) continue;
      off -= deep * uHoleWays[i];
      vec2 along = vec2(at.x + at.z, at.y + 0.3 * at.x);
      float edge = length(off) - r * (1.0 + 0.55 * rolling_(along * 2.6 / sqrt(r) + float(i) * 7.0)) - 0.11 * (shaken_(floor(along / vec2(0.25, 0.075))) - 0.5);
      if (uHoles[i].w > 0.0) torn_ = min(torn_, edge);
      else chipped_ = min(chipped_, edge);
    }
  }`,
  test: 'shotAt_(vAt); if (torn_ < 0.0) discard;',
  scarred: `
  if (torn_ < 0.6 && vFace.w < 0.5) {
    float bare_ = 1.0 - smoothstep(0.17, 0.20, torn_ + 0.30 * rolling_(at * 3.7));
    c = mix(c, look_(${SCAN.BRICK}, at / 2.5) * vec3(0.66, 0.64, 0.62), bare_);
    c = mix(c, vec3(0.42, 0.37, 0.31), 0.35 * (1.0 - smoothstep(0.15, 0.60, torn_ + 0.5 * rolling_(at * 1.9))) * (1.0 - bare_));
    glass_ *= 1.0 - bare_;
  }
  if (chipped_ < 0.3) {
    float fresh_ = 1.0 - smoothstep(-0.04, 0.05, chipped_), splits_ = smoothstep(0.03, 0.0, abs(rolling_(at * 4.3) + 0.15 * rolling_(at * 17.0))) * (1.0 - smoothstep(0.0, 0.3, chipped_));
    c = mix(c, vec3(0.62, 0.56, 0.46) * (0.62 + 0.75 * cloudy_(at * 8.0)), 0.92 * fresh_);
    c *= (1.0 - 0.80 * smoothstep(-0.06, -0.26, chipped_ + 0.16 * rolling_(at * 9.0))) * (1.0 - 0.6 * splits_);
    slope_ += fresh_ * 1.6 * vec2(rolling_(at * 11.0), rolling_(at * 11.0 + 30.0));
  }`,
}
const BROKEN_OFF = {
  common: `uniform sampler2D uPressed;
  uniform vec4 uPressedCorner;
  float shaken_(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float rolling_(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(shaken_(i), shaken_(i + vec2(1.0, 0.0)), f.x), mix(shaken_(i + vec2(0.0, 1.0)), shaken_(i + 1.0), f.x), f.y) - 0.5;
  }
  bool brokenOff_(vec3 at) {
    vec2 along = vec2(at.x + at.z, at.y), brick = floor(along / vec2(0.27, 0.11)), on = (brick + 0.5) * vec2(0.27, 0.11);
    vec2 q = at.xz + vec2(rolling_(on * 0.62) * 1.5 + rolling_(on * 1.9 + 7.0) * 0.5, rolling_(on * 0.62 + 31.0) * 1.5 + rolling_(on * 1.9 + 57.0) * 0.5);
    ivec2 cell = ivec2(floor((q - uPressedCorner.xy) / uPressedCorner.z)), most = textureSize(uPressed, 0);
    if (any(lessThan(cell, ivec2(0))) || any(greaterThanEqual(cell, most))) return false;
    float left = texelFetch(uPressed, cell, 0).r;
    return left > 0.0 && at.y > left + 1.1 * rolling_(on * vec2(0.8, 0.0) + 90.0) + 0.16 * (shaken_(brick + 4.0) - 0.5);
  }`,
  test: 'if (uPressedCorner.w > 0.5 && brokenOff_(vAt)) discard;',
}
const PLACED = `vAt = position;
  #ifdef USE_INSTANCING
    vAt = (instanceMatrix * vec4(position, 1.0)).xyz;
  #endif`
/** the same buildings as the sun sees them */
export function shadowOfFacade() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, PRESSED)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${PLACED}`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;\n${BROKEN_OFF.common}`).replace('#include <map_fragment>', BROKEN_OFF.test)
  }
  return material
}
/** the one skin of everything that was built here */
export async function facade(renderer, daylight) {
  const [colour, slopes] = await Promise.all([layers(renderer, 'colour.webp', THREE.SRGBColorSpace), layers(renderer, 'slope.webp', THREE.NoColorSpace)]), material = new THREE.MeshStandardMaterial({ roughness: 0.9 })
  const uniforms = { uNoise: { value: noiseMap() }, uColour: { value: colour }, uSlopes: { value: slopes }, uEye: { value: new THREE.Vector3() }, uDaylight: { value: daylight }, ...PRESSED, ...holes }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 face;\nattribute vec3 paint;\nvarying vec4 vFace;\nvarying vec3 vPaint, vAt, vOut;\nvarying vec2 vOn;\nvarying float vGround;\nattribute float ground;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace = face; vPaint = paint; vOn = uv; vOut = normal; vGround = ground;\n' + PLACED + `\n  #ifdef USE_INSTANCING\n    vOut = mat3(instanceMatrix) * normal;\n  #endif`)
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uEye;\n${BROKEN_OFF.common}\n${SURFACES}\n${SHOT_THROUGH.common}`).replace('#include <color_fragment>', `${BROKEN_OFF.test}\n${SHOT_THROUGH.test}\n${PAINTED}\n${SHOT_THROUGH.scarred}\n  diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(gloss_, 0.05, glass_);')
      .replace('#include <lights_fragment_maps>', DAYLIGHT.lights.replace('radiance *= sky_ * sky_', 'radiance *= mix(sky_ * sky_, sky_, glass_)'))
      .replace('#include <normal_fragment_maps>', /* glsl */`
        {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(vOn), st1 = dFdy(vOn);
          vec3 q1perp = cross(q1, normal), q0perp = cross(normal, q0), T = q1perp * st0.x + q0perp * st1.x, B = q1perp * st0.y + q0perp * st1.y;
          float det = max(dot(T, T), dot(B, B));
          if (det > 0.0) normal = normalize(normal + (T * slope_.x + B * slope_.y) * inversesqrt(det));
        }`)
  }
  return Object.assign(material, { eye: uniforms.uEye.value, shared: uniforms })
}
