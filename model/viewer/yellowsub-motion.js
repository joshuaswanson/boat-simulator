import { Submarine } from './submarine-motion.js'
import { breadth } from './yellowsub-plan.js'

const afloat = {
  speed: { full: 5.2, lost: 0.35 }, blown: { back: 0.02, aside: 0.03 }, lean: { outward: 0.10, wind: 0.05 }, turn: { sharpest: 0.24 },
  heave: { stiffness: 5.2, damping: 2.0 }, pitch: { stiffness: 4.6, damping: 1.5 }, roll: { stiffness: 3.4, damping: 0.75 },
}
const under = {
  speed: { full: 6.4, lost: 0 }, blown: { back: 0, aside: 0 }, lean: { outward: -0.20, wind: 0 }, turn: { sharpest: 0.30 },
  heave: { stiffness: 2.2, damping: 1.6 }, pitch: { stiffness: 1.8, damping: 1.7 }, roll: { stiffness: 1.7, damping: 1.1 },
}
const spec = () => ({
  breadth, stations: { from: -7.5, step: 1.5, count: 11 }, narrowest: 0.3, shortest: 3.5, swell: false,
  sides: [7.2, 6.2, 4.6, 2.6, 0.4, -2.0, -4.4, -6.4], sample: { high: 0, back: 0.8, off: 0.1, top: 1.2, wide: 1.5 }, bow: 5,
  speed: { ...afloat.speed, seconds: 3.4, cruise: 0.62, settled: 3.0, under: 1.8 }, turn: { ...afloat.turn, at: 2.6, seconds: 0.8, rudder: 2.6, steadying: 3.4 }, blown: { ...afloat.blown }, lean: { ...afloat.lean },
  heave: { ...afloat.heave }, pitch: { ...afloat.pitch }, roll: { ...afloat.roll }, wake: { stern: -9.4, step: 1.6, full: 4.4 },
  dives: { afloat, under, felt: { heave: 1, pitch: 0.92, roll: 0.9 }, hidden: [0.8, 3.4], drowned: [0.3, 5], floods: 3.5, blows: 3.5, pace: 4, plunge: 1.35, answers: 0.4, steepest: 0.30, eases: 0.9 },
})

export class YellowSubmarine extends Submarine {
  constructor(velocity) { super(velocity, spec()) }
}
