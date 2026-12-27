import { Displacement } from './displacement.js'
import { GALLERY, TRANSOM, breadth } from './flattop-plan.js'

const CARRIER = {
  breadth, stations: { from: -154, step: 24.5, count: 13 }, narrowest: 1, shortest: 12, swell: true,
  sides: [148, 143, 134, 122, 108, 92, 74, 56, 36, 16, -4, -24, -44, -64, -84, -104, -124, -144], sample: { high: 1, back: 4, off: 0.3, top: GALLERY, wide: 12 }, bow: 86,
  speed: { full: 15.4, seconds: 18, lost: 0.38, cruise: 0.55, settled: 7, under: 4 }, turn: { sharpest: 0.027, at: 8, seconds: 5, rudder: 1.4, steadying: 40 }, blown: { back: 0.012, aside: 0.008 },
  heave: { stiffness: 0.42, damping: 0.72, felt: 0.95 }, pitch: { stiffness: 0.55, damping: 0.62, felt: 0.92 }, roll: { stiffness: 0.10, damping: 0.11, felt: 0.8 }, lean: { outward: 0.252, wind: 0.012 },
  wake: { stern: TRANSOM + 6, step: 17, full: 9 },
}

export class Flattop extends Displacement {
  constructor(velocity) { super(velocity, CARRIER) }
}
