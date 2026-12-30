import { Vulnerable } from './foundering.js'
import { MAIN, breadth } from './motoryacht-plan.js'

const SILLS = 1.1, FORE_DECK = { from: 8, sheer: 5.2 }

const MOTOR_YACHT = {
  breadth, stations: { from: -23, step: 3.4, count: 14 }, narrowest: 0.25, shortest: 4, swell: false,
  sides: [20.8, 20, 18.8, 17.2, 15.2, 12.8, 10, 7, 4, 1, -2, -5, -8, -11, -14, -17, -20, -23], sample: { high: 0.3, back: 0.8, off: 0.06, top: 4.4, wide: 2.2 }, bow: 11,
  speed: { full: 8.2, seconds: 9, lost: 0.5, cruise: 0.62, settled: 5, under: 2.5 }, turn: { sharpest: 0.085, at: 5, seconds: 2.2, rudder: 2.2, steadying: 14 }, blown: { back: 0.022, aside: 0.018 },
  heave: { stiffness: 2.1, damping: 1.7, felt: 0.96 }, pitch: { stiffness: 2.0, damping: 1.5, felt: 0.94 }, roll: { stiffness: 0.66, damping: 0.40, felt: 0.82 }, lean: { outward: 0.075, wind: 0.065 },
  wake: { stern: -23.6, step: 5.4, full: 5.6 },
  loss: {
    rail: x => x > FORE_DECK.from ? FORE_DECK.sheer + 1.6 : MAIN + SILLS + 2.2, finds: 0.05, mostHead: 4, strained: [10.8, 12], working: 0.45, pumped: 0.35, drowns: [0.25, 0.6], shoved: 0.05,
    tonnes: 480, waterplane: 319, stiffAcross: 1.0, stiffAlong: 60, mostList: 0.45, mostTrim: 0.10, lostAt: 210, turnsOver: [1.15, 0.65], capsized: 2.7, secondsToCapsize: 11, sinks: 0.012, plunge: 0.45, deepest: 55,
  },
}

export class MotorYacht extends Vulnerable {
  constructor(velocity) { super(velocity, MOTOR_YACHT) }
}
