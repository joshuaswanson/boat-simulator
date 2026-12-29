import { Displacement } from './displacement.js'
import { DECK, breadth } from './dreadnought-plan.js'

const IRONCLAD = {
  breadth, stations: { from: -30.6, step: 4.4, count: 15 }, narrowest: 1, shortest: 6, swell: false,
  sides: [31, 29, 26, 21, 16, 11, 6, 1, -4, -9, -14, -19, -24, -28, -31.5], sample: { high: 0.6, back: 1.4, off: 0.15, top: DECK, wide: 6 }, bow: 14,
  speed: { full: 7.4, seconds: 15, lost: 0.42, cruise: 0.62, settled: 4.6, under: 2.4 }, turn: { sharpest: 0.050, at: 5, seconds: 3.6, rudder: 1.6, steadying: 26 }, blown: { back: 0.014, aside: 0.012 },
  heave: { stiffness: 1.05, damping: 1.05, felt: 0.96 }, pitch: { stiffness: 1.05, damping: 0.92, felt: 0.92 }, roll: { stiffness: 0.42, damping: 0.24, felt: 0.84 }, lean: { outward: 0.12, wind: 0.02 },
  wake: { stern: -30, step: 7.5, full: 6 },
}

export class Ironclad extends Displacement {
  constructor(velocity) { super(velocity, IRONCLAD) }
}
