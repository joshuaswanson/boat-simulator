import * as oilrig from './oilrig.js'
import * as rowboat from './rowboat.js'
import * as yacht from './yacht.js'

export const BOATS = {
  yacht: { title: 'Sailboat', ...yacht },
  rowboat: { title: 'Rowboat', ...rowboat },
  oilrig: { title: 'Oil rig', ...oilrig },
}
export const FIRST = 'yacht'
