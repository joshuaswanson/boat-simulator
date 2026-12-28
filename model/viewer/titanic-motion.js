import { Displacement } from './displacement.js'
import { POST, WELL_DECK, breadth } from './titanic-plan.js'

const LINER = {
  breadth, stations: { from: -124, step: 19.5, count: 13 }, narrowest: 1, shortest: 11, swell: true,
  sides: [131, 128, 122, 114, 104, 92, 78, 62, 46, 30, 14, -4, -22, -40, -58, -76, -94, -110, -122], sample: { high: 1, back: 4, off: 0.3, top: WELL_DECK, wide: 6 }, bow: 74,
  speed: { full: 11.6, seconds: 20, lost: 0.42, cruise: 0.62, settled: 6.5, under: 3.5 }, turn: { sharpest: 0.030, at: 8, seconds: 5.5, rudder: 1.2, steadying: 40 }, blown: { back: 0.013, aside: 0.010 },
  heave: { stiffness: 0.55, damping: 0.78, felt: 0.95 }, pitch: { stiffness: 0.68, damping: 0.70, felt: 0.93 }, roll: { stiffness: 0.17, damping: 0.13, felt: 0.8 }, lean: { outward: 0.14, wind: 0.018 },
  wake: { stern: POST + 1, step: 15, full: 8 },
}

export class Liner extends Displacement {
  constructor(velocity) { super(velocity, LINER) }
}
