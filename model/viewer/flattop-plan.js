import { at } from './steel.js'

export const HALF = 166.4, DECK = 20, GALLERY = 16.4, HANGAR = 8.6, LINTEL = 15.8, DRAUGHT = 11.3, BEAM = 20.4, TRANSOM = -161, NUMBER = '90'
export const NAME = 'PACIFIC ROSE'
const STARBOARD = [[HALF, 12.6], [130, 18], [101, 22.6], [72, 30], [62, 35.2], [-100, 35.4], [-119.5, 34.8], [-126, 30.5], [-151, 23], [-HALF, 18.6]]
const PORT = [[HALF, 12.6], [150, 14.6], [110, 19.8], [88, 22], [62, 41], [-128, 41], [-131, 25.2], [-163, 24], [-HALF, 20.5]]
const follow = (rows, x) => {
  const i = Math.max(1, rows.findIndex(row => row[0] <= x)), [a, u] = rows[i - 1], [b, v] = rows[i]
  return u + (v - u) * Math.min(Math.max((a - x) / (a - b), 0), 1)
}
export const outlineOf = side => side > 0 ? STARBOARD : PORT
export const edge = (x, side) => follow(outlineOf(side), Math.max(x, -HALF))

export const LIFTS = [{ from: 7, to: 31, side: 1 }, { from: -38, to: -14, side: 1 }, { from: -119, to: -95, side: 1 }, { from: -125, to: -101, side: -1 }]
export const LIFT_DEEP = 15.6
export const liftAt = (x, side) => LIFTS.find(lift => lift.side === side && x > lift.from && x < lift.to)
export const rim = (x, side) => liftAt(x, side) ? edge(x, side) - LIFT_DEEP : edge(x, side)

export const ISLAND = { aft: -69, fore: -41, inner: 23.4, outer: 33.6 }
export const STRIP = { at: [-128, -0.9], slope: -0.142, inner: 10.2, outer: 12.9 }
export const stripAt = x => STRIP.at[1] + STRIP.slope * (x - STRIP.at[0])
const TURN = Math.atan(STRIP.slope)
export const beside = (x, across) => [x - across * Math.sin(TURN), stripAt(x) + across * Math.cos(TURN)]
export const WIRE_REACH = 15.4
export const WIRES = [-74, -87, -99.5, -112]
export const CATAPULTS = [[[50, 15.4], [152, 11.6]], [[48, -4], [152, -6.6]], [[-46, -20.4], [60, -28]], [[-62, -33.4], [54, -32.6]]]
export const SHIELDS = [{ x: 37, z: 16.4 }, { x: 34.6, z: -4 }, { x: -58, z: -19.6 }, { x: -74, z: -33.4 }].map(s => ({ ...s, long: 4.6, wide: 11 }))

const clamp = v => Math.min(Math.max(v, 0), 1), lerp = (a, b, t) => a + (b - a) * t
export const stem = y => y >= 0 ? 150.5 + 12.6 * (y / GALLERY) ** 1.35 : 150.5 + 7 * Math.exp(-(((y + 7.2) / 2.9) ** 2)) - 7 * Math.exp(-((7.2 / 2.9) ** 2)) * (1 + y / DRAUGHT)
const astern = x => clamp((-92 - x) / 69)
export const keel = x => -DRAUGHT + 10 * astern(x) ** 1.7
export function breadth(x, y) {
  const up = clamp(y / GALLERY), down = clamp((-y - 6.4) / 4.9)
  const t = clamp((stem(y) - x) / lerp(118, 46, up ** 0.8)), entry = (1 - (1 - t) ** lerp(1.55, 2, up)) ** lerp(1, 0.52, up)
  const run = astern(x), narrowed = BEAM - lerp(6, 1.4, up ** 0.6) * run ** 2, corner = clamp((TRANSOM + 4.5 - x) / 4.5)
  const full = (narrowed - 4.5 * (1 - Math.sqrt(1 - Math.min(corner, 0.999) ** 2))) * entry * Math.sqrt(Math.max(1 - down ** 2.4, 0)) ** (0.8 + 0.6 * (1 - t))
  const roof = Math.min(edge(x, 1), edge(x, -1)) - 0.9, top = BEAM * (1 - (1 - clamp((stem(GALLERY) - x) / 46)) ** 2) ** 0.52
  return full * (1 - Math.max(1 - roof / Math.max(top, 0.1), 0) * up ** 2.2)
}
export const EYE = at(-42.42, 34.74, 26.4)
