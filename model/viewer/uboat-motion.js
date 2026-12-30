import { Submarine } from './submarine-motion.js'
import { breadth } from './uboat-plan.js'

const afloat = {
  speed: { full: 9.1, lost: 1.3 }, blown: { back: 0.010, aside: 0.012 }, lean: { outward: 0.14, wind: 0.020 }, turn: { sharpest: 0.052 },
  heave: { stiffness: 1.7, damping: 0.85 }, pitch: { stiffness: 1.5, damping: 0.80 }, roll: { stiffness: 0.58, damping: 0.13 },
}
const under = {
  speed: { full: 3.9, lost: 0 }, blown: { back: 0, aside: 0 }, lean: { outward: -0.20, wind: 0 }, turn: { sharpest: 0.040 },
  heave: { stiffness: 1.2, damping: 1.1 }, pitch: { stiffness: 0.60, damping: 1.1 }, roll: { stiffness: 0.60, damping: 0.65 },
}
const spec = () => ({
  breadth, stations: { from: -31, step: 4.8, count: 14 }, narrowest: 0.3, shortest: 5, swell: true,
  sides: [31.5, 30, 28, 25, 21, 16.5, 11, 5, -1, -7, -13, -19, -24.5, -28.5], sample: { high: 0, back: 1.8, off: 0.15, top: 1.2, wide: 2.5 }, bow: 23,
  speed: { ...afloat.speed, seconds: 10, cruise: 0.66, settled: 5.6, under: 3 }, turn: { ...afloat.turn, at: 6, seconds: 2.4, rudder: 1.7, steadying: 20 }, blown: { ...afloat.blown }, lean: { ...afloat.lean },
  heave: { ...afloat.heave }, pitch: { ...afloat.pitch }, roll: { ...afloat.roll }, wake: { stern: -25, step: 4.6, full: 7 },
  dives: { afloat, under, felt: { heave: 0.95, pitch: 0.90, roll: 0.95 }, hidden: [0.9, 5.4], drowned: [0.4, 6.5], floods: 6, blows: 7, pace: 5.5, plunge: 1.0, answers: 0.18, steepest: 0.26, eases: 0.55 },
})

export class UBoat extends Submarine {
  constructor(velocity) { super(velocity, spec()) }
}
