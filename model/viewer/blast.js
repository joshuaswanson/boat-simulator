import * as THREE from 'three'

const SPEED_OF_SOUND = 340, FASTER_AT_FIRST = 900, TALL = 4.2, FRONT = 13, BACK = 48
/** where a great explosion lies, how brightly it lights the sky and how red it has become */
export const blast = { value: new THREE.Vector4(1, 0, 0, 0) }
/** the shock running out over the sea: its centre, how far it has come and its strength */
export const shock = { value: new THREE.Vector4(0, 0, 0, 0) }
/** the same shock seen in the sky as a widening arc: bearing, sine of its half angle, strength */
export const arc = { value: new THREE.Vector4(1, 0, 0, 0) }

/** how far the spray torn up by the shock shuts out the view */
export const engulf = { value: 0 }

export const reachOf = age => SPEED_OF_SOUND * age + FASTER_AT_FIRST * (1 - Math.exp(-age / 2))

export function shockAt(x, z) {
  const { x: cx, y: cz, z: reach, w: strength } = shock.value
  if (!strength) return 0
  const ahead = Math.hypot(x - cx, z - cz) - reach
  return TALL * strength * Math.exp(-((ahead / (ahead > 0 ? FRONT : BACK)) ** 2))
}

export const SHOCK_GLSL = /* glsl */`
  uniform vec4 uShock;
  float shockLift(vec2 at, out vec2 lean) {
    vec2 off = at - uShock.xy;
    float far = length(off), ahead = far - uShock.z, reach = ahead > 0.0 ? ${FRONT.toFixed(1)} : ${BACK.toFixed(1)}, lift = ${TALL.toFixed(1)} * uShock.w * exp(-ahead * ahead / (reach * reach));
    lean = off / far * lift * 2.0 * ahead / (reach * reach);
    return lift;
  }`
