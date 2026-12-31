import * as THREE from 'three'

const MOST = 8
/** where her sides have been driven in, newest first, on her own plan: the foremost point of each and how far it was driven, and how far to either side it reaches */
export const dents = { uDents: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uDentWide: { value: new Array(MOST).fill(0) } }
export function dent(x, z, wayX, wayZ, wide) {
  const { uDents: { value: places }, uDentWide: { value: widths } } = dents
  places.unshift(places.pop().set(x, z, wayX, wayZ))
  widths.unshift(wide)
  widths.pop()
}
export const undent = () => dents.uDentWide.value.fill(0)

/** Where a point of her crumpled hull lay before she was struck. A loop that can end early crashes the Metal shader compiler. */
export const DENTS_GLSL = /* glsl */`
  uniform vec4 uDents[${MOST}];
  uniform float uDentWide[${MOST}];
  vec2 undented_(vec2 at) {
    for (int i = 0; i < ${MOST}; i++) {
      float wide_ = max(uDentWide[i], 1e-3), deep_ = max(length(uDents[i].zw), 1e-4);
      vec2 off_ = at - uDents[i].xy, way_ = uDents[i].zw / deep_;
      float along_ = dot(off_, way_), share_ = (1.0 - smoothstep(0.55 * wide_, wide_, abs(off_.x * way_.y - off_.y * way_.x))) * step(1e-3, uDentWide[i]) * step(along_, 2.0 * deep_);
      at += way_ * ((along_ - deep_ * share_) / (1.0 - 0.5 * share_) - along_);
    }
    return at;
  }`
