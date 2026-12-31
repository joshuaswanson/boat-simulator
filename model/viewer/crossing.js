import { PLACES } from './boats.js'

const KEPT = 'crossing', WIDEST = 1600

/** what was brought along from the other place, if this page was opened by crossing over */
export function arrivalAt(place) {
  const crossing = JSON.parse(sessionStorage.getItem(KEPT) ?? 'null')
  if (crossing?.to !== place) return null
  delete crossing.picture
  delete crossing.titles
  sessionStorage.setItem(KEPT, JSON.stringify(crossing))
  return crossing
}

export function remember(place, boat) {
  sessionStorage.setItem(KEPT, JSON.stringify({ to: place, boat }))
}

/** leaves for another place with the last picture seen, which stays up until that place is ready */
export function crossTo(place, still, { boat, ...brought }) {
  const { boats, first, page, title } = PLACES[place], next = boat in boats ? boat : first, small = document.createElement('canvas'), scale = Math.min(WIDEST / still.width, 1)
  Object.assign(small, { width: still.width * scale, height: still.height * scale })
  small.getContext('2d').drawImage(still, 0, 0, small.width, small.height)
  sessionStorage.setItem(KEPT, JSON.stringify({ ...brought, to: place, boat: next, titles: [boats[next].title, title], picture: small.toDataURL('image/jpeg', 0.85) }))
  location.href = page
}

addEventListener('pageshow', e => { if (e.persisted) document.body.classList.remove('changing') })
