import * as rowboat from './rowboat.js'
import * as yacht from './yacht.js'

export const BOATS = {
  yacht: { title: 'Sailboat', ...yacht },
  rowboat: { title: 'Rowboat', ...rowboat },
}
export const FIRST = 'yacht'
