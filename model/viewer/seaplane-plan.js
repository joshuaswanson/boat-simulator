export const HUB = { x: 2.93, y: 1.72, z: 0 }, PROP_REACH = 1.25
export const APART = 1.45, STEP = 0.05, BOW = 4.35, HEEL = -3.85
const SEAM = 0.0026
export const SEAMS = [
  ...[-1, 1].flatMap(side => [-0.55, 0.12, 0.80].flatMap(x => [1.30, 1.85, 2.42].map(y => ({ at: [x, y, 0.585 * side], area: SEAM, inward: [0.25, 0.1, -side] })))),
  ...[-0.24, 0.24].map(z => ({ at: [1.27, 1.42, z], area: 0.005, inward: [-1, 0.2, 0] })),
  { at: [-1.72, 1.62, 0], area: 0.004, inward: [1, 0, 0] }, { at: [0.10, 2.68, 0.12], area: 0.003, inward: [0, -1, 0] },
  ...[-1.70, 1.25].flatMap(x => [-0.56, 0.56].flatMap(z => [1.24, 2.70].map(y => ({ at: [x, y, z], area: 0.0005, inward: [-Math.sign(x), 0, 0] })))),
]
export const CABIN_ROOM = 4.4
export const EYE = { x: 0.20, y: 2.40, z: -0.32 }, CABIN = { low: [-1.75, 1.22, -0.60], high: [1.30, 2.72, 0.60] }
export const TOP = 150
const RISE = 0.035, HINGE_X = 0.80 - 0.735 * 1.59, HINGE_Y = 2.78 + 0.03
/** moving parts: a point on each hinge and the hinge's direction */
export const HINGES = {
  aileronport: { at: [HINGE_X, HINGE_Y + RISE * 5.2, -5.2], along: [0, -RISE, 1] }, aileronstar: { at: [HINGE_X, HINGE_Y + RISE * 5.2, 5.2], along: [0, RISE, 1] }, flaps: { at: [HINGE_X, HINGE_Y + 0.05, 0], along: [0, 0, 1] },
  elevator: { at: [-5.625, 2.28, 0], along: [0, 0, 1] }, rudder: { at: [-5.825, 2.6, 0], along: [0, 1, 0] },
  steerport: { at: [HEEL - 0.07, 0.2, -APART], along: [0, 1, 0] }, steerstar: { at: [HEEL - 0.07, 0.2, APART], along: [0, 1, 0] },
  yoke: { at: [0.86, 1.93, -0.32], along: [1, 0, 0] }, throttle: { at: [1.08, 1.75, -0.055], along: [0, 0, 1] },
}
export const HANGS = { ...Object.fromEntries(Object.keys(HINGES).map(name => [name, name])), yokemetal: 'yoke', throttlearm: 'throttle', propblade: 'propeller', proptip: 'propeller', prophub: 'propeller' }
export const LAMPS = [
  { x: 0.82, y: 2.936, z: -4.35, colour: 0xfff0d2, size: 0.16 }, { x: 0.36, y: 3.05, z: -7.32, colour: 0xff2010, size: 0.06 }, { x: 0.36, y: 3.05, z: 7.32, colour: 0x10ff50, size: 0.06 }, { x: -5.72, y: 3.68, z: 0, colour: 0xff3018, size: 0.07 },
]

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b)
export const keelAt = x => x >= STEP ? -0.42 + 0.74 * clamp((x - 1.5) / (BOW - 1.5)) ** 2.1 : -0.31 + 0.42 * clamp((STEP - x) / (STEP - HEEL)) ** 1.15
export const deckAt = x => 0.40 + 0.09 * clamp((x - 0.5) / 3.5) ** 2 - 0.06 * clamp((-1.5 - x) / 2.3)
export const beamAt = x => 0.45 * Math.sqrt(Math.max(1 - 0.955 * clamp((x - 1.9) / (BOW - 1.9)) ** 2.3, 0)) - 0.21 * clamp((-0.6 - x) / (-0.6 - HEEL)) ** 1.4

const FLAT = [-300, -300, -300, -300]
export const hull = { kind: 'seaplane', length: BOW - HEEL, bottom: -0.42, top: 0.5, columns: 2, rows: 2, half: [0, 0, 0, 0], sheer: [0, 0] }
export const deck = { undecked: true, cell: 1, start: 0, columns: 2, rows: 2, top: FLAT, below: FLAT, hooded: [0, 0, 0, 0] }
