export const BOATS = {
  rowboat: { title: 'Rowboat', fetch: () => import('./rowboat.js') },
  raft: { title: 'Raft', fetch: () => import('./raft.js') },
  airboat: { title: 'Airboat', fetch: () => import('./airboat.js') },
  seaplane: { title: 'Seaplane', fetch: () => import('./seaplane.js') },
  yacht: { title: 'Sailboat', fetch: () => import('./yacht.js') },
  yellowsub: { title: 'Submarine (Beatles)', fetch: () => import('./yellowsub.js') },
  longship: { title: 'Viking longship', fetch: () => import('./longship.js') },
  galleon: { title: 'Pirate ship', fetch: () => import('./galleon.js') },
  motoryacht: { title: 'Motor yacht', fetch: () => import('./motoryacht.js') },
  dreadnought: { title: 'Dreadnought', fetch: () => import('./dreadnought.js') },
  oilrig: { title: 'Oil rig', fetch: () => import('./oilrig.js') },
  submarine: { title: 'Submarine (nuclear)', fetch: () => import('./submarine.js') },
  freighter: { title: 'Freighter', fetch: () => import('./freighter.js') },
  titanic: { title: 'Titanic', fetch: () => import('./titanic.js') },
  carrier: { title: 'Aircraft carrier', fetch: () => import('./carrier.js') },
}
export const FIRST = 'yacht'
