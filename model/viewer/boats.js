export const BOATS = {
  kayak: { title: 'Kayak', fetch: () => import('./kayak.js') },
  rowboat: { title: 'Rowboat', fetch: () => import('./rowboat.js') },
  raft: { title: 'Raft', fetch: () => import('./raft.js') },
  pedalboat: { title: 'Pedal boat', fetch: () => import('./pedalboat.js') },
  jetski: { title: 'Jet ski', fetch: () => import('./jetski.js') },
  airboat: { title: 'Airboat', fetch: () => import('./airboat.js') },
  speedboat: { title: 'Speedboat', fetch: () => import('./speedboat.js') },
  submersible: { title: 'Deep-sea submersible', fetch: () => import('./submersible.js') },
  seaplane: { title: 'Seaplane', fetch: () => import('./seaplane.js') },
  stocherkahn: { title: 'Tübingen Stocherkahn', fetch: () => import('./stocherkahn.js') },
  gondola: { title: 'Venetian gondola', fetch: () => import('./gondola.js') },
  landingcraft: { title: 'Landing craft', fetch: () => import('./landingcraft.js') },
  sailboat: { title: 'Sailboat', fetch: () => import('./sailboat.js') },
  motorlifeboat: { title: 'Coast Guard lifeboat', fetch: () => import('./motorlifeboat.js') },
  yellowsub: { title: 'Yellow submarine', fetch: () => import('./yellowsub.js') },
  vaka: { title: 'Polynesian voyaging canoe', fetch: () => import('./vaka.js') },
  longship: { title: 'Viking longship', fetch: () => import('./longship.js') },
  trawler: { title: 'Fishing trawler', fetch: () => import('./trawler.js') },
  galleon: { title: 'Pirate ship', fetch: () => import('./galleon.js') },
  steamboat: { title: 'Mississippi steamboat', fetch: () => import('./steamboat.js') },
  motoryacht: { title: 'Motor yacht', fetch: () => import('./motoryacht.js') },
  dreadnought: { title: 'Dreadnought', fetch: () => import('./dreadnought.js') },
  uboat: { title: 'U-boat (WWII)', fetch: () => import('./uboat.js') },
  oilrig: { title: 'Oil rig', fetch: () => import('./oilrig.js') },
  icebreaker: { title: 'Icebreaker', fetch: () => import('./icebreaker.js') },
  ferry: { title: 'Car ferry', fetch: () => import('./ferry.js') },
  submarine: { title: 'Nuclear submarine', fetch: () => import('./submarine.js') },
  freighter: { title: 'Freighter', fetch: () => import('./freighter.js') },
  titanic: { title: 'Titanic', fetch: () => import('./titanic.js') },
  cruise: { title: 'Cruise ship', fetch: () => import('./cruise.js') },
  carrier: { title: 'Aircraft carrier', fetch: () => import('./carrier.js') },
}
export const FIRST = 'sailboat'
const names = Object.keys(BOATS), from = first => names.slice(names.indexOf(first)), because = (boats, reason) => Object.fromEntries(boats.map(name => [name, reason]))
const tooLarge = (first, waters) => because(from(first), `This boat is too large for ${waters}`), tooDeep = because(['submersible', 'yellowsub'], 'This river is too shallow for this boat')
/** `cramped` tells of each boat that cannot easily get about there why that is */
export const PLACES = {
  ocean: { title: 'Open ocean', page: './', boats: BOATS, first: FIRST },
  swamp: { title: 'Swamp', page: 'swamp.html', boats: BOATS, first: 'airboat', cramped: tooLarge('trawler', 'this swamp') },
  venice: { title: 'Venice', page: 'venice.html', boats: BOATS, first: 'gondola', cramped: tooLarge('dreadnought', 'these canals') },
  canyon: { title: 'Whitewater canyon', page: 'canyon.html', boats: BOATS, first: 'raft', cramped: { ...tooDeep, ...tooLarge('trawler', 'this river') } },
  tuebingen: { title: 'Tübingen', page: 'tuebingen.html', boats: BOATS, first: 'stocherkahn', cramped: { ...tooDeep, ...tooLarge('trawler', 'this river') } },
}
