import * as carrier from './carrier.js'
import * as longship from './longship.js'
import * as motoryacht from './motoryacht.js'
import * as oilrig from './oilrig.js'
import * as rowboat from './rowboat.js'
import * as yacht from './yacht.js'

export const BOATS = {
  rowboat: { title: 'Rowboat', ...rowboat },
  yacht: { title: 'Sailboat', ...yacht },
  longship: { title: 'Viking longship', ...longship },
  motoryacht: { title: 'Motor yacht', ...motoryacht },
  oilrig: { title: 'Oil rig', ...oilrig },
  carrier: { title: 'Aircraft carrier', ...carrier },
}
export const FIRST = 'yacht'
