import * as THREE from 'three'
import { METAL, Pile, SPIRAL_GOLD, SPIRAL_WHITE, WOOD } from './masonry.js'
import { gondola, sandolo, topetta } from './venice-boats.js'
import { plan } from './venice-land.js'

const { cos, sin } = Math

function post() {
  const pile = new Pile().of(WOOD, [0.30, 0.245, 0.19], 0.3)
  return pile.turned(0, 0, [[-4.5, 0.13], [-0.4, 0.13], [0.0, 0.115], [0.4, 0.125], [0.93, 0.115], [0.985, 0.10], [1.0, 0.01]], 18)
}
/** a mooring pole painted with two stripes winding round it, under a gilded knob */
function striped(colour, mark) {
  const pile = new Pile(), high = 3.6, from = 0.35, sides = 22, r = 0.085
  pile.of(WOOD, [0.30, 0.245, 0.19], 0.6).turned(0, 0, [[-4.5, 0.10], [from, r]], sides)
  pile.mark = mark
  pile.of(WOOD, colour, 0.4).turned(0, 0, [[from, r], [1.4, r], [2.5, r], [high, r]], sides)
  pile.mark = 0
  pile.of(METAL, [0.72, 0.47, 0.11]).turned(0, 0, [[high, 0.10], [high + 0.05, 0.12], [high + 0.10, 0.07], [high + 0.16, 0.12], [high + 0.27, 0.15], [high + 0.38, 0.11], [high + 0.46, 0.01]], 22)
  return pile
}

const HULLS = [[[0.012, 0.050, 0.036], [0.020, 0.028, 0.034], [0.115, 0.020, 0.014], [0.36, 0.34, 0.28], [0.016, 0.060, 0.125]], [[0.055, 0.215, 0.270], [0.46, 0.45, 0.40], [0.016, 0.060, 0.170], [0.020, 0.110, 0.075], [0.150, 0.026, 0.018], [0.30, 0.42, 0.44]]]
const CLOTHS = [[0.018, 0.090, 0.400], [0.018, 0.090, 0.400], [0.030, 0.120, 0.360], [0.015, 0.255, 0.420], [0.050, 0.075, 0.175], [0.022, 0.060, 0.250]]
/** poles stand in the bed and move with the land; boats float */
export function layMoorings() {
  const red = [0.42, 0.030, 0.026], blue = [0.028, 0.070, 0.22], one = new THREE.Matrix4(), size = new THREE.Vector3(), turn = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), lean = new THREE.Quaternion(), axis = new THREE.Vector3()
  const posts = plan.posts.map(({ x, z, kind, high }, i) => ({ shape: kind, x, z, matrix: one.compose(at.set(x, 0, z), lean.setFromAxisAngle(axis.set(cos(i * 2.4), 0, sin(i * 2.4)), 0.012 + 0.03 * ((i * 0.618) % 1)).multiply(turn.setFromAxisAngle(UP, i * 1.7)), size.set(1, kind ? high / 3.7 : high, 1)).clone() }))
  const boats = plan.boats.map(({ x, z, turn: a, kind, seed }) => ({ shape: kind, x, z, a, seed: seed / 65536, cloth: (HULLS[kind] ?? CLOTHS)[seed * 7 % (HULLS[kind] ?? CLOTHS).length] }))
  return { posts, boats, postShapes: [post(), striped(red, SPIRAL_WHITE), striped(blue, SPIRAL_WHITE), striped(blue, SPIRAL_GOLD)], boatShapes: [sandolo, topetta, gondola].map(build => [build(true), build(false)]) }
}
