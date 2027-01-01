import * as THREE from 'three'
import { chance } from './chance.js'
import { DOOR, GLASS, GLAZED, KIND, PITCH, SILL, STAIN, STOREY, STYLE, WINDOW, keyed, leafOf, shadowOfFacade } from './tuebingen-facade.js'
import { buildings, fromLand, heightAt } from './tuebingen-land.js'

const { hypot, floor, max, min, cos, sin, PI, round, abs, atan2, tan } = Math
const PLASTERS = [[0.72, 0.66, 0.50], [0.76, 0.73, 0.64], [0.70, 0.59, 0.40], [0.66, 0.50, 0.37], [0.74, 0.69, 0.60], [0.61, 0.63, 0.57], [0.72, 0.57, 0.46], [0.78, 0.75, 0.69], [0.64, 0.57, 0.45], [0.57, 0.44, 0.36]]
const YELLOW = [0.78, 0.61, 0.17], SANDSTONE = [0.47, 0.39, 0.28], SLATE = [0.085, 0.09, 0.105], BRICK = [0.30, 0.15, 0.10], STONE = [0.56, 0.52, 0.45], ZINC = [0.20, 0.21, 0.21], FRAME = [0.70, 0.68, 0.62], SPANDREL = [0.30, 0.29, 0.31], WHITE = [0.70, 0.69, 0.64], UNLIT = [0.03, 0.028, 0.025]
const PLOT = 100, FLAT = 0.985, CLOSE = 75, EAVES = 0.45, VERGE = 0.14, THICK = 0.13
const TOWER = { x: 1113.7, z: 378.7, r: 2.95, eaves: 12.9, tip: 19.6, foot: 1.5 }
const CASTLE_WALLS = [0.62, 0.56, 0.45], CHURCH = [1105, 255, 1185, 312], CASTLE = [660, 315, 775, 410], THE_TOWER = [1100, 366, 1121, 383]
const within = (x, z, [x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1
const oldTown = (x, z) => z < 400 && z > 120 && x > 690 && x < 1320
const normalOf = corners => {
  let x = 0, y = 0, z = 0
  corners.forEach(([ax, ay, az], k) => { const [bx, by, bz] = corners[(k + 1) % corners.length]; x += (ay - by) * (az + bz); y += (az - bz) * (ax + bx); z += (ax - bx) * (ay + by) })
  const long = hypot(x, y, z) || 1
  return [x / long, y / long, z / long]
}
const plus = (p, v, far) => [p[0] + v[0] * far, p[1] + v[1] * far, p[2] + v[2] * far]
const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function holds(corners, x, y) {
  let inside = false
  for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
    const [a, b] = [corners[i], corners[j]]
    if (a.y > y !== b.y > y && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
/** the two directions within a face: along it, level, and up it */
const axes = n => {
  const level = hypot(n[0], n[2]), right = level > 1e-3 ? [n[2] / level, 0, -n[0] / level] : [1, 0, 0]
  return [right, crossed(n, right)]
}
const ownAxes = (corners, n) => { const [right, up] = axes(n); return { right, up, on: corners.map(p => new THREE.Vector2(dot(p, right), dot(p, up))) } }

/** how high the land is under every corner */
export const groundUnder = position => Array.from({ length: position.length / 3 }, (_, k) => heightAt(position[3 * k], position[3 * k + 2]))
class Shell {
  position = []; normal = []; uv = []; face = []; paint = []; index = []
  constructor(windows) { this.windows = windows }
  add(corners, n, { face, paint, from, about }) {
    const { on } = ownAxes(corners, n), left = min(...on.map(p => p.x)), low = from ?? min(...on.map(p => p.y)), first = this.position.length / 3
    corners.forEach((p, k) => { 
      const turned = about && atan2(p[2] - about.z, p[0] - about.x), facing = about && atan2(n[2], n[0])
      this.position.push(...p)
      this.normal.push(...about ? [cos(turned), 0, sin(turned)] : n)
      this.uv.push(about ? -about.r * (facing + atan2(sin(turned - facing), cos(turned - facing))) : on[k].x - left, on[k].y - low)
      this.face.push(...face)
      this.paint.push(...paint)
    })
    const turning = THREE.ShapeUtils.area(on) < 0
    for (const one of THREE.ShapeUtils.triangulateShape(turning ? on.slice().reverse() : on, [])) for (const k of one) this.index.push(first + (turning ? corners.length - 1 - k : k))
  }
  /** a rectangle on a wall about a point, with its own measure from there */
  sheet(at, right, n, [x0, y0, x1, y1], out, { face, paint }) {
    const first = this.position.length / 3
    for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { this.position.push(at[0] + right[0] * x + n[0] * out, at[1] + y, at[2] + right[2] * x + n[2] * out); this.normal.push(...n); this.uv.push(x, y); this.face.push(...face); this.paint.push(...paint) }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  /** a slab standing out from a wall; its back is never seen */
  slab(at, right, n, [x0, y0, x1, y1], out, paint) {
    const look = { face: [0, 0, 0, KIND.JOINERY], paint }, BACK = -0.14, left = right.map(v => -v), corner = (x, y, d) => [at[0] + right[0] * x + n[0] * d, at[1] + y, at[2] + right[2] * x + n[2] * d]
    this.sheet(at, right, n, [x0, y0, x1, y1], out, look)
    this.add([corner(x1, y0, out), corner(x1, y0, BACK), corner(x1, y1, BACK), corner(x1, y1, out)], right, look)
    this.add([corner(x0, y0, BACK), corner(x0, y0, out), corner(x0, y1, out), corner(x0, y1, BACK)], left, look)
    this.add([corner(x0, y1, out), corner(x1, y1, out), corner(x1, y1, BACK), corner(x0, y1, BACK)], [0, 1, 0], look)
    this.add([corner(x0, y0, BACK), corner(x1, y0, BACK), corner(x1, y0, out), corner(x0, y0, out)], [0, -1, 0], look)
  }
  geometry() {
    const made = new THREE.BufferGeometry().setIndex(this.index)
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['face', 4], ['paint', 3]]) made.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size))
    made.setAttribute('ground', new THREE.Float32BufferAttribute(groundUnder(this.position), 1))
    return made
  }
}

const style = mark => floor(mark)
/** the parts that every window is put together from, each drawn once and repeated by the graphics card, in squares that are left out when they are out of sight */
const SQUARE_OF_PANES = 200, AS_BUILT = [[0, 0, 0], [1, 0, 0], [0, 0, 1]]
const PARTS = {
  pane: (shell, { aside, foot }) => shell.sheet(...AS_BUILT, [-aside, foot, aside, GLASS.tall + 0.13], 0.03, { face: [WINDOW, 0, 0, KIND.WALL], paint: FRAME }),
  frame(shell) {
    const { half, tall } = GLASS, edge = half + 0.13
    for (const side of [[-edge, 0, -half, tall], [half, 0, edge, tall], [-edge, tall, edge, tall + 0.13]]) shell.slab(...AS_BUILT, side, 0.085, FRAME)
    shell.slab(...AS_BUILT, [-edge - 0.05, -0.11, edge + 0.05, 0], 0.15, FRAME)
  },
  rails(shell) { for (const side of [-1, 1]) for (const [y0, y1] of [[0.02, 0.1], [0.66, 0.74], [1.3, 1.38]]) shell.slab(...AS_BUILT, [side * 0.84 - 0.22, y0, side * 0.84 + 0.22, y1], 0.07, FRAME) },
}
class Windows {
  sets = new Map()
  add(part, shape, at, right, n, mark, paint) {
    const key = [part, ...Object.values(shape), floor(at[0] / SQUARE_OF_PANES), floor(at[2] / SQUARE_OF_PANES)].join(' ')
    if (!this.sets.has(key)) this.sets.set(key, { part, shape, matrix: [], face: [], paint: [], ground: [] })
    const set = this.sets.get(key)
    set.matrix.push(...right, 0, 0, 1, 0, 0, ...n, 0, ...at, 1)
    set.face.push(...part === 'pane' ? [WINDOW, 0, mark, KIND.WALL] : [0, 0, 0, KIND.JOINERY])
    set.paint.push(...paint)
    set.ground.push(heightAt(at[0], at[2]))
  }
  addTo(land, material, shadow) {
    for (const { part, shape, matrix, face, paint, ground } of this.sets.values()) {
      const one = new Shell()
      PARTS[part](one, shape)
      const made = one.geometry()
      for (const [name, values, size] of [['face', face, 4], ['paint', paint, 3], ['ground', ground, 1]]) made.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(values), size))
      const mesh = Object.assign(new THREE.InstancedMesh(made, material, ground.length), { castShadow: part !== 'pane', receiveShadow: true, customDepthMaterial: shadow })
      mesh.instanceMatrix.array.set(matrix)
      mesh.computeBoundingSphere()
      land.add(mesh)
    }
  }
}
function opening(shell, at, right, n, { z: mark, paint, shuttered, close, stained = true }) {
  shell.windows.add('pane', { aside: shuttered ? 1.1 : GLASS.half + 0.13, foot: style(mark) === STYLE.TIMBERED || !stained ? -0.13 : -0.13 - STAIN }, at, right, n, mark, paint)
  if (!close) return
  shell.windows.add('frame', {}, at, right, n, mark, FRAME)
  if (shuttered) shell.windows.add('rails', {}, at, right, n, mark, leafOf(mark))
}

/** metal-framed glass of any size, measured from the middle of its foot */
const glazing = (shell, at, right, n, wide, tall, out = 0.03) => shell.sheet(at, right, n, [-wide / 2, 0, wide / 2, tall], out, { face: [GLAZED, Math.round(wide * 100) + tall / 10, 0, KIND.WALL], paint: FRAME })

/** how far an outline reaches, left and right of its widest stretch, everywhere between two heights */
function breadthOf(on, low, high) {
  const at = y => {
    const met = on.flatMap((a, k) => { const b = on[(k + 1) % on.length]; return a.y > y !== b.y > y ? [a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)] : [] }).sort((a, b) => a - b)
    let best = [0, 0]
    for (let k = 0; k + 1 < met.length; k += 2) if (met[k + 1] - met[k] > best[1] - best[0]) best = [met[k], met[k + 1]]
    return best
  }
  const [a, b] = [at(low), at(high)]
  return [max(a[0], b[0]), min(a[1], b[1])]
}
const rounds = ([x, , z]) => hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + 0.25
const besideTheTower = ([x, , z]) => hypot(x - TOWER.x, z - TOWER.z) < TOWER.r + 1.1

/** the low block beside the tower carries a terrace instead of a roof and has dark windows without shutters */
const TERRACED = { at: [1257.2, 358.1], top: 13 }, TERRACED_ROWS = [{ y: 5.45, wide: 0.85, tall: 1.25 }, { y: 7.95, wide: 0.85, tall: 1.3 }, { y: 10.85, wide: 0.95, tall: 1.6 }]
/** the houses with shops at street level: where each stands and which way the shops look */
const SHOPPING = [[1262.5, 328, 1, 0], [1262.5, 328, 0, 1], [1275.5, 328.5, 1, 0], [1275.5, 328.5, 0, 1], [1292, 286, -1, 0], [1288, 265.5, -1, 0], [1285, 248, -1, 0], [1309, 342.5, 0, 1], [1299.0, 330.8, -1, 0], [1299.0, 330.8, 0, 1]], SHOP = { bay: 3.4, pier: 0.55, sill: 0.4, tall: 2.15 }, LINTEL = [0.10, 0.10, 0.105]
function shopfront(shell, place, right, n, from, to, soil) {
  const many = max(round((to - from) / SHOP.bay), 1), bay = (to - from) / many, glass = bay - SHOP.pier
  for (let k = 0; k < many; k++) {
    const middle = from + (k + 0.5) * bay, door = k === floor(many / 2)
    glazing(shell, place(middle, soil + (door ? 0.04 : SHOP.sill)), right, n, glass, SHOP.tall + (door ? SHOP.sill - 0.04 : 0), 0.05)
    shell.slab(place(middle, soil + SHOP.sill + SHOP.tall), right, n, [-glass / 2 - 0.06, 0, glass / 2 + 0.06, 0.34], 0.14, LINTEL)
    if (!door) shell.slab(place(middle, soil + SHOP.sill), right, n, [-glass / 2 - 0.06, -0.07, glass / 2 + 0.06, 0], 0.12, STONE)
  }
}
/** the white house where the arcaded wall ends: the survey holds only its lowest floor */
const PAVILION = { at: [1299.0, 330.8], surveyed: 11.5, top: 13.6, glass: 17.4, back: 1301.8, front: 1296.2, from: 331.7, to: 337.5 }
function glassStorey(shell) {
  const { top, glass, back, front, from, to } = PAVILION, deep = back - front, half = (to - from) / 2, middle = (from + to) / 2, tall = glass - top
  const west = [[0, 0, 1], [-1, 0, 0]], south = [[1, 0, 0], [0, 0, 1]]
  shell.slab([back, top, middle], ...west, [-half, 0, half, tall], deep, UNLIT)
  for (let k = 0; k < 3; k++) glazing(shell, [front, top + 0.1, from + (k + 0.5) * 2 * half / 3], ...west, 2 * half / 3 - 0.08, tall - 0.2)
  for (let k = 0; k < 3; k++) glazing(shell, [front + (k + 0.5) * deep / 3, top + 0.1, to], ...south, deep / 3 - 0.08, tall - 0.2)
  shell.slab([back + 0.3, glass, middle], ...west, [-half - 0.6, 0, half + 0.6, 0.28], deep + 1.1, WHITE)
  shell.slab([back + 0.1, top, middle], ...west, [-half - 0.5, -0.02, half + 0.55, 0.1], deep + 0.65, WHITE)
}
/** the way out onto the roof terrace beside the white tower, from the timbered house behind it */
const WAY_OUT = { x: 1257.2, z: 355.5, y: TERRACED.top + 0.05, half: [4.8, 1.1], wide: 1.5, tall: 2.15 }
const behindTheTerrace = ([x, , z], n) => n[2] > 0.9 && abs(x - WAY_OUT.x) < WAY_OUT.half[0] && abs(z - WAY_OUT.z) < WAY_OUT.half[1]
function wayOut(shell, place, right, n) {
  const at = [place[0] + right[0] * (WAY_OUT.x - place[0]) / right[0], WAY_OUT.y, place[2] + right[2] * (WAY_OUT.x - place[0]) / right[0]], half = WAY_OUT.wide / 2
  glazing(shell, at, right, n, WAY_OUT.wide, WAY_OUT.tall, 0.05)
  for (const side of [[-half - 0.12, 0, -half, WAY_OUT.tall + 0.12], [half, 0, half + 0.12, WAY_OUT.tall + 0.12], [-half, WAY_OUT.tall, half, WAY_OUT.tall + 0.12], [-half - 0.12, -0.08, half + 0.12, 0]]) shell.slab(at, right, n, side, 0.1, FRAME)
}
function wall(shell, corners, n, house) {
  const { right, on } = ownAxes(corners, n), left = min(...on.map(p => p.x)), long = max(...on.map(p => p.x)) - left, low = min(...on.map(p => p.y)), top = max(...on.map(p => p.y))
  const feet = corners.filter((_, k) => on[k].y < low + 0.5), ground = max(...feet.map(([x, , z]) => heightAt(x + n[0], z + n[2]))), aloft = low > ground + 1.5, soil = aloft ? house.soil + Math.ceil((low - house.soil - 0.4) / house.storey) * house.storey - SILL + 0.45 : max(low, ground)
  const { style, mark, paint, old, eaves, storey, random } = house, middle = corners.reduce((sum, p) => plus(sum, p, 1 / corners.length), [0, 0, 0])
  const gabled = top > eaves + 0.5 || house.walls.some(other => other.low[1] > top - 0.3 && dot(other.n, n) > 0.95 && abs(dot(plus(other.corners[0], corners[0], -1), n)) < 0.3 && other.low[0] < max(...corners.map(p => p[0])) + 0.1 && other.high[0] > min(...corners.map(p => p[0])) - 0.1)
  if (!aloft) house.soil = max(house.soil, soil)
  const surface = style === STYLE.TIMBERED && long < 1.7 ? STYLE.PLAIN + mark % 1 : mark
  shell.add(corners, n, { face: [long, aloft ? -99 : eaves - soil + (gabled ? 500 : 0), surface, KIND.WALL], paint, from: aloft ? low : soil })
  if (style === STYLE.ASHLAR || long < 1.7) return
  if (house.modern) return void modernFront(shell, on, plus(corners[0], right, left - on[0].x), right, n, left, soil)
  const pitch = old ? PITCH.old : PITCH.young, origin = plus(corners[0], right, left - on[0].x), close = fromLand(middle[0], middle[2]) > -CLOSE, doorAt = !aloft && !house.entered && long > 5 ? random() : -1
  const shop = !aloft && long > 3 && top - soil > SHOP.sill + SHOP.tall + 0.4 && SHOPPING.some(([x, z, u, v]) => x === house.x && z === house.z && u * n[0] + v * n[2] > 0.7)
  if (shop) shopfront(shell, (x, y) => [origin[0] + right[0] * x, y, origin[2] + right[2] * x], right, n, 0.3, long - 0.3, soil)
  for (let row = shop ? 1 : 0; soil + SILL + row * storey + GLASS.tall < top; row++) {
    const y = soil + SILL + row * storey, [from, to] = breadthOf(on, max(y - 0.2, low + 0.02), y + GLASS.tall + 0.25), free = to - from, across = max(floor((free - 0.5) / pitch), free > 1.7 ? 1 : 0), apart = free > long - 0.3 ? free / max(across, 1) : pitch * 1.06, shuttered = style === STYLE.SHUTTERED && apart > 2.24 && mark % 1 > 0.3
    for (let k = 0; k < across; k++) {
      const x = (from + to) / 2 - left + (k - (across - 1) / 2) * apart, place = [origin[0] + right[0] * x, y, origin[2] + right[2] * x]
      if (house.poets && besideTheTower(place)) continue
      if (behindTheTerrace(place, n)) {
        if (!house.leadsOut && y > WAY_OUT.y - storey) { house.leadsOut = true; wayOut(shell, place, right, n) }
        if (y < WAY_OUT.y + 0.1 || y < WAY_OUT.y + WAY_OUT.tall + 0.3 && abs(place[0] - WAY_OUT.x) < WAY_OUT.wide / 2 + 1.2) continue
      }
      if (!row && k === floor(doorAt * across)) {
        house.entered = true
        shell.sheet([place[0], soil, place[2]], right, n, [-0.66, 0, 0.66, 2.2], 0.035, { face: [DOOR, 0, mark, KIND.WALL], paint })
      } else opening(shell, place, right, n, { z: mark - (style === STYLE.SHUTTERED && !shuttered ? 1 : 0), paint, shuttered: shuttered && free > across * apart - 0.1, close, stained: row > 0 })
    }
  }
  if (close && !aloft && long > 4 && random() < 0.7) {
    const x = long - 0.14, high = min(breadthAt(on, left + x), top) - 0.15
    shell.slab([origin[0] + right[0] * x, 0, origin[2] + right[2] * x], right, n, [-0.045, soil, 0.045, high], 0.1, ZINC)
  }
}
/** the front of the modern house by the bridge: shops behind glass, two rows of wide windows between white piers, small ones in the gable */
const ROWS = [{ up: -1.1, tall: 4.15, pitch: 2.6, gap: 0, ajar: true }, { up: 3.85, tall: 2.2, pitch: 2.6, gap: 0 }, { up: 7.75, tall: 1.75, pitch: 2.0, gap: 0.3, below: 0.75 }, { up: 10.85, tall: 1.75, pitch: 2.0, gap: 0.3, below: 0.75 }, { up: 14.1, tall: 1.05, pitch: 1.95, gap: 0.8 }, { up: 17.0, tall: 1.45, pitch: 1.4, gap: 0.1, most: 1 }], SHELVES = [{ up: 3.12, tall: 0.6, out: 0.85 }, { up: 6.25, tall: 0.12, out: 1.15 }]
function modernFront(shell, on, origin, right, n, left, low) {
  const place = (x, y) => [origin[0] + right[0] * x, y, origin[2] + right[2] * x]
  for (const { up, tall: full, pitch, gap, below = 0, most = Infinity, ajar } of ROWS) {
    const y = ajar ? max(SHOPS + up, low + 0.1) : SHOPS + up, tall = full - (y - SHOPS - up), [from, to] = breadthOf(on, y - below, y + tall + 0.3), many = min(floor((to - from - 0.5) / pitch), most), apart = gap ? pitch : (to - from - 0.5) / many
    if (y - below < low) continue
    for (let k = 0; k < many; k++) {
      const x = (from + to) / 2 - left + (k - (many - 1) / 2) * apart
      glazing(shell, place(x, y), right, n, apart - gap, tall)
      if (below) shell.slab(place(x, y - below), right, n, [-(apart - gap) / 2, 0, (apart - gap) / 2, below - 0.02], 0.02, SPANDREL)
    }
  }
  for (const { up, tall, out } of SHELVES) {
    const [from, to] = breadthOf(on, SHOPS + up, SHOPS + up + tall)
    if (SHOPS > low - 0.5 && to > from) shell.slab(place(from - left, SHOPS + up), right, n, [0, 0, to - from, tall], out, WHITE)
  }
}
/** how high an outline stands at a place along it */
function breadthAt(on, x) {
  let high = -Infinity
  on.forEach((a, k) => { const b = on[(k + 1) % on.length]; if (a.x > x !== b.x > x) high = max(high, a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)) })
  return high
}

/** the longest stretch of a roof's edge that no neighbour's roof covers */
function bare(a, b, n, goesOn) {
  const along = plus(b, a, -1), long = hypot(...along), out = crossed(along.map(v => v / long), n), many = Math.ceil(long / 0.3)
  let best = [0, 0], since = 0
  for (let k = 0; k < many; k++) {
    const at = plus(a, along, (k + 0.5) / many)
    if ([0.25, 0.8, 1.6].some(back => goesOn(plus(at, out, -back), true))) since = k + 1
    else if (k + 1 - since > best[1] - best[0]) best = [since, k + 1]
  }
  return best.map(k => plus(a, along, k / many))
}

/** tiles that reach out over the walls, with their edge and underside */
function overhang(shell, corners, n, walls, look, goesOn) {
  corners.forEach((from, k) => {
    const [a, b] = bare(from, corners[(k + 1) % corners.length], n, goesOn), along = plus(b, a, -1), long = hypot(...along)
    if (long < 0.6) return
    const way = along.map(v => v / long), out = crossed(way, n), middle = plus(a, along, 0.5)
    const over = walls.some(({ n: m, corners: on, low, high }) => dot(out, m) > 0.25 && abs(dot(plus(middle, on[0], -1), m)) < 0.12 && middle[0] > low[0] - 0.1 && middle[0] < high[0] + 0.1 && middle[2] > low[2] - 0.1 && middle[2] < high[2] + 0.1 && middle[1] > high[1] - (abs(way[1]) > 0.1 ? 30 : 0.6))
    if (!over || goesOn(plus(middle, out, 0.35))) return
    const far = abs(way[1]) < 0.1 ? EAVES : VERGE, c = plus(b, out, far), d = plus(a, out, far), under = p => [p[0], p[1] - THICK, p[2]], wood = { face: [0, 0, 0, KIND.JOINERY], paint: [0.34, 0.27, 0.19] }, level = hypot(out[0], out[2]) || 1, side = [out[0] / level, 0, out[2] / level]
    shell.add([a, d, c, b], n, look)
    shell.add([under(d), under(c), c, d], side, { ...wood, paint: far === EAVES ? ZINC : [0.30, 0.23, 0.16] })
    shell.add([under(a), under(b), under(c), under(d)], n.map(v => -v), wood)
  })
}

const DORMER = { half: 0.72, tall: 1.75, apart: 2.9, rise: 0.55 }
function dormers(shell, corners, n, house, look) {
  const { right, up, on } = ownAxes(corners, n), xs = on.map(p => p.x), ys = on.map(p => p.y), left = min(...xs), long = max(...xs) - left, low = min(...ys), tall = max(...ys) - low, { half, apart, rise } = DORMER
  if (long < 5 || tall < 5 || n[1] > 0.86 || n[1] < 0.45) return
  const many = floor((long - 1.6) / apart), m = [n[0] / hypot(n[0], n[2]), 0, n[2] / hypot(n[0], n[2])], steep = hypot(n[0], n[2]) / n[1]
  for (let row = 0; row < (tall > 9.5 ? 2 : 1); row++) for (let k = 0; k < many; k++) {
    const x = left + long / 2 + (k - (many - 1) / 2) * apart, y = low + 1.2 + 3.9 * row, high = DORMER.tall, deep = (high + rise) / steep
    if (![[-1.2, -0.3], [1.2, -0.3], [1.2, 3.6], [-1.2, 3.6]].every(([u, v]) => holds(on, x + u, y + v))) continue
    const foot = plus(plus(corners[0], right, x - on[0].x), up, y - on[0].y), at = (i, h, back) => plus([foot[0] + right[0] * i, foot[1] + h, foot[2] + right[2] * i], m, -back), side = high / steep, paint = house.paint
    shell.add([at(-half, 0, 0), at(half, 0, 0), at(half, high, 0), at(0, high + rise, 0), at(-half, high, 0)], m, { face: [0, 0, house.mark, KIND.JOINERY], paint })
    shell.add([at(half, 0, 0), at(half, high, side), at(half, high, 0)], right, { face: [0, 0, 0, KIND.JOINERY], paint })
    shell.add([at(-half, 0, 0), at(-half, high, 0), at(-half, high, side)], right.map(v => -v), { face: [0, 0, 0, KIND.JOINERY], paint })
    for (const s of [1, -1]) {
      const slope = [[at(s * (half + 0.16), high - 0.12, -0.16), at(0, high + rise, -0.16), at(0, high + rise, deep), at(s * (half + 0.16), high - 0.12, (high - 0.12) / steep)]], tilt = hypot(rise, half), tip = [right[0] * s * rise / tilt, half / tilt, right[2] * s * rise / tilt]
      shell.add(slope[0], tip, look)
      shell.add(slope[0].map(p => [p[0], p[1] - 0.05, p[2]]), tip.map(v => -v), { face: [0, 0, 0, KIND.JOINERY], paint: [0.3, 0.24, 0.17] })
    }
    opening(shell, at(0, 0.18, 0), right, m, { z: house.mark % 1, paint, shuttered: false, close: false, stained: false })
  }
}

function chimney(shell, corners, n, random) {
  const { right, up, on } = ownAxes(corners, n), xs = on.map(p => p.x), ys = on.map(p => p.y), x = min(...xs) + (max(...xs) - min(...xs)) * (0.2 + 0.6 * random()), high = max(...ys), y = high - 1.1
  if (high - min(...ys) < 3 || ![[-0.6, -0.5], [0.6, -0.5], [0.6, 0.5], [-0.6, 0.5]].every(([u, v]) => holds(on, x + u, y + v))) return
  const [cx, cy, cz] = plus(plus(corners[0], right, x - on[0].x), up, y - on[0].y), back = [right[2], 0, -right[0]], tall = 1.5 + 0.7 * random(), half = 0.3 + 0.15 * random(), plain = { face: [0, 0, 0, KIND.JOINERY] }
  const block = (w, d, y0, y1, paint) => {
    const at = (i, j, h) => [cx + right[0] * i * w + back[0] * j * d, cy + h, cz + right[2] * i * w + back[2] * j * d]
    for (const [m, a, b] of [[back, 1, 1], [back.map(v => -v), -1, -1]]) shell.add([at(-1, a, y0), at(1, a, y0), at(1, b, y1), at(-1, b, y1)], m, { ...plain, paint })
    for (const a of [1, -1]) shell.add([at(a, -1, y0), at(a, 1, y0), at(a, 1, y1), at(a, -1, y1)], right.map(v => v * a), { ...plain, paint })
    shell.add([at(-1, -1, y1), at(1, -1, y1), at(1, 1, y1), at(-1, 1, y1)], [0, 1, 0], { ...plain, paint: paint.map(v => v * 0.5) })
  }
  block(half, 0.28, -1.2, tall, random() < 0.5 ? BRICK : STONE)
  block(half + 0.07, 0.35, tall, tall + 0.12, STONE)
}

/** the poet's tower: a round of windows under a slate spire */
function tower(windows) {
  const shell = new Shell(windows), SIDES = 48, turned = k => 2 * PI * k / SIDES, rim = (k, r, y) => [TOWER.x + r * cos(turned(k)), y, TOWER.z + r * sin(turned(k))], slate = { face: [0, 0, 0.3, KIND.TILES], paint: SLATE }
  const round_ = (r0, y0, r1, y1, look) => {
    for (let k = 0; k < SIDES; k++) {
      const first = shell.position.length / 3, tilt = (r0 - r1) / (y1 - y0), long = hypot(1, tilt)
      for (const [j, r, y] of [[k + 1, r0, y0], [k, r0, y0], [k, r1, y1], [k + 1, r1, y1]]) { shell.position.push(...rim(j, r, y)); shell.normal.push(cos(turned(j)) / long, tilt / long, sin(turned(j)) / long); shell.uv.push(-turned(j) * r0, (y - (look.from ?? y0)) * long); shell.face.push(...look.face); shell.paint.push(...look.paint) }
      shell.index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
  }
  const soil = heightAt(TOWER.x, TOWER.z + TOWER.r)
  round_(TOWER.r, TOWER.foot - 1, TOWER.r, TOWER.eaves, { face: [0.5, 11.4, STYLE.PLAIN + 0.5, KIND.WALL], paint: YELLOW, from: soil })
  round_(3.35, TOWER.eaves - 0.15, 2.1, TOWER.eaves + 1.7, slate)
  round_(2.1, TOWER.eaves + 1.7, 0.06, TOWER.tip, slate)
  round_(0.05, TOWER.tip, 0.015, TOWER.tip + 1.3, { face: [0, 0, 0, KIND.JOINERY], paint: ZINC })
  round_(2.9, TOWER.eaves - 0.16, 3.35, TOWER.eaves - 0.15, { face: [0, 0, 0, KIND.JOINERY], paint: STONE })
  for (const turn of [0.35, 1.25, 2.15]) for (const up of [3.0, 6.0, 9.0]) opening(shell, [TOWER.x + (TOWER.r - 0.02) * cos(turn), TOWER.foot + up, TOWER.z + (TOWER.r - 0.02) * sin(turn)], [sin(turn), 0, -cos(turn)], [cos(turn), 0, sin(turn)], { z: 0.9, paint: YELLOW, shuttered: false, close: true, stained: false })
  return shell
}

/** The camera in the sky was dazzled by the tiles, and saw those in the shade blue. Tiles are fired from red to brown and weather toward grey. */
function fired(clay) {
  const mean = (clay[0] + clay[1] + clay[2]) / 3, [r, g, b] = clay.map(c => max(mean + (c - mean) * 1.75, 0.03) * 0.50), red = max(r, 0.8 * g, 0.8 * b), green = min(max(g, 0.36 * red), 0.80 * red)
  return [red, green, min(max(b, 0.20 * red), 0.82 * green)]
}

const SQUARE = 12
/** tells whether some other roof goes on at a place: at about that height, or `over` it */
function roofsAbove(houses) {
  const held = new Map()
  for (const { faces } of houses) for (const [roof, corners] of faces) {
    if (!roof) continue
    const xs = corners.map(p => p[0]), zs = corners.map(p => p[2])
    for (let i = floor(min(...xs) / SQUARE); i <= max(...xs) / SQUARE; i++) for (let j = floor(min(...zs) / SQUARE); j <= max(...zs) / SQUARE; j++) {
      const key = `${i} ${j}`
      if (!held.has(key)) held.set(key, [])
      held.get(key).push({ corners, n: normalOf(corners) })
    }
  }
  return ([x, y, z], over = false) => (held.get(`${floor(x / SQUARE)} ${floor(z / SQUARE)}`) ?? []).some(({ corners, n }) => {
    let within = false
    corners.forEach(([ax, , az], k) => { const [bx, , bz] = corners[(k + 1) % corners.length]; if (az > z !== bz > z && x < ax + (z - az) / (bz - az) * (bx - ax)) within = !within })
    const higher = corners[0][1] - ((x - corners[0][0]) * n[0] + (z - corners[0][2]) * n[2]) / n[1] - y
    return within && (over ? higher > 1.2 : abs(higher) < 1.2)
  })
}

const MODERN = -1, GREEN = 0, BROWN = 1, GREY = 2, TEAL = 3, RED = 4, SAGE = 5, PALE = 6, SLATY = 7, RUST = 8, SHOPS = 8.9, SPIRE = 50, SAME = 1.2
/** the houses anyone knows from photographs of the river front, from the Neckarbrücke to the tower, then those behind, those to the east and those in the streets either side of the bridge: the middle of each, how it is built, its plaster and its shutters */
const KNOWN = [
  [1270.2, 357.4, STYLE.PLAIN, [0.72, 0.71, 0.650], MODERN], [1257.2, 358.1, STYLE.PLAIN, [0.75, 0.69, 0.620]], [1264.0, 351.4, STYLE.PLAIN, [0.72, 0.70, 0.640]],
  [1257.2, 349.0, STYLE.TIMBERED, [0.74, 0.67, 0.500], BROWN], [1249.3, 348.4, STYLE.SHUTTERED, [0.40, 0.54, 0.505], TEAL], [1241.8, 347.0, STYLE.SHUTTERED, [0.78, 0.55, 0.095], RED],
  [1234.3, 346.6, STYLE.SHUTTERED, [0.69, 0.455, 0.385], SLATY], [1228.3, 345.9, STYLE.SHUTTERED, [0.78, 0.67, 0.625], RED], [1218.3, 345.0, STYLE.SHUTTERED, [0.77, 0.755, 0.67], SAGE],
  [1207.2, 341.4, STYLE.SHUTTERED, [0.78, 0.55, 0.185], BROWN], [1200.1, 339.4, STYLE.SHUTTERED, [0.78, 0.55, 0.185], BROWN], [1193.1, 343.8, STYLE.SHUTTERED, [0.62, 0.60, 0.530], BROWN],
  [1189.4, 347.2, STYLE.PLAIN, [0.62, 0.60, 0.530]], [1179.4, 342.5, STYLE.SHUTTERED, [0.73, 0.40, 0.085], GREEN], [1174.0, 346.6, STYLE.SHUTTERED, [0.77, 0.66, 0.360], GREEN],
  [1161.7, 347.6, STYLE.SHUTTERED, [0.69, 0.69, 0.630], SAGE], [1150.3, 351.6, STYLE.SHUTTERED, [0.74, 0.62, 0.580], RED], [1137.9, 354.0, STYLE.PLAIN, [0.74, 0.69, 0.550]],
  [1129.8, 356.1, STYLE.SHUTTERED, [0.74, 0.65, 0.410], PALE], [1132.3, 363.9, STYLE.PLAIN, [0.62, 0.58, 0.480]], [1118.4, 362.2, STYLE.SHUTTERED, [0.70, 0.71, 0.360], GREEN],
  [1109.3, 364.6, STYLE.PLAIN, [0.74, 0.55, 0.490]], [1111.3, 374.4, STYLE.SHUTTERED, [0.78, 0.61, 0.170], PALE], [1097.8, 370.4, STYLE.SHUTTERED, [0.76, 0.71, 0.560], GREY],
  [1090.0, 349.0, STYLE.SHUTTERED, [0.76, 0.71, 0.560], GREY], [1054.0, 360.5, STYLE.SHUTTERED, [0.40, 0.15, 0.120], PALE], [1112.8, 330.2, STYLE.PLAIN, [0.76, 0.59, 0.220]],
  [1340.0, 376.2, STYLE.PLAIN, [0.56, 0.60, 0.570]], [1333.2, 344.1, STYLE.PLAIN, [0.77, 0.65, 0.380]], [1360.0, 345.9, STYLE.PLAIN, [0.68, 0.71, 0.750]],
  [1382.6, 357.6, STYLE.PLAIN, [0.60, 0.58, 0.530]], [1403.5, 365.3, STYLE.PLAIN, [0.76, 0.75, 0.710]], [1426.5, 363.0, STYLE.PLAIN, [0.76, 0.75, 0.710]],
  [1190.5, 502.0, STYLE.PLAIN, [0.60, 0.62, 0.72]], [1200.5, 497.5, STYLE.PLAIN, [0.56, 0.47, 0.20]], [1217.0, 489.0, STYLE.PLAIN, [0.68, 0.53, 0.43]],
  [1174.0, 532.5, STYLE.PLAIN, [0.76, 0.56, 0.26]], [1194.0, 522.5, STYLE.PLAIN, [0.76, 0.56, 0.26]], [1156.5, 514.0, STYLE.PLAIN, [0.50, 0.30, 0.20]],
  [1155.0, 493.5, STYLE.SHUTTERED, [0.74, 0.72, 0.67], GREEN], [1120.0, 522.5, STYLE.PLAIN, [0.74, 0.64, 0.56]], [1136.5, 519.0, STYLE.PLAIN, [0.66, 0.63, 0.57]],
  [1146.5, 547.0, STYLE.PLAIN, [0.74, 0.71, 0.66]], [1127.5, 556.0, STYLE.PLAIN, [0.60, 0.62, 0.72]], [1244.5, 470.5, STYLE.PLAIN, [0.74, 0.71, 0.65]],
  [1258.0, 469.5, STYLE.PLAIN, [0.62, 0.63, 0.68]], [1256.0, 511.0, STYLE.PLAIN, [0.76, 0.66, 0.36]], [1306.5, 474.0, STYLE.PLAIN, [0.74, 0.60, 0.50]],
  [1315.5, 502.0, STYLE.PLAIN, [0.60, 0.43, 0.30]], [1319.5, 476.0, STYLE.PLAIN, [0.74, 0.60, 0.50]], [1350.5, 469.0, STYLE.SHUTTERED, [0.74, 0.73, 0.70], GREEN],
  [1333.5, 464.0, STYLE.PLAIN, [0.52, 0.42, 0.33]], [1311.0, 454.0, STYLE.PLAIN, [0.07, 0.06, 0.05]], [1345.0, 508.5, STYLE.PLAIN, [0.78, 0.50, 0.27]],
  [1343.5, 523.0, STYLE.PLAIN, [0.78, 0.55, 0.24]], [1367.0, 511.0, STYLE.PLAIN, [0.30, 0.10, 0.075]], [1395.5, 524.0, STYLE.PLAIN, [0.36, 0.37, 0.38]],
  [1362.0, 527.5, STYLE.PLAIN, [0.50, 0.50, 0.50]], [1385.5, 477.5, STYLE.PLAIN, [0.78, 0.77, 0.76]], [1455.5, 503.5, STYLE.PLAIN, [0.33, 0.31, 0.28]],
  [1309.0, 342.5, STYLE.PLAIN, [0.66, 0.54, 0.45]], [1262.5, 328.0, STYLE.SHUTTERED, [0.78, 0.76, 0.72], RUST], [1275.5, 328.5, STYLE.SHUTTERED, [0.78, 0.76, 0.72], RUST],
  [1292.0, 286.0, STYLE.PLAIN, [0.62, 0.46, 0.36]], [1288.0, 265.5, STYLE.PLAIN, [0.56, 0.17, 0.10]], [1285.0, 248.0, STYLE.PLAIN, [0.62, 0.53, 0.36]],
  [1282.5, 239.5, STYLE.PLAIN, [0.60, 0.51, 0.35]], [1280.5, 228.0, STYLE.PLAIN, [0.60, 0.38, 0.31]], [1278.5, 213.0, STYLE.PLAIN, [0.64, 0.55, 0.42]],
  [1299.0, 330.8, STYLE.PLAIN, [0.74, 0.73, 0.69]], [785.7, 620.9, STYLE.PLAIN, [0.53, 0.47, 0.28]], [977.5, 556.5, STYLE.PLAIN, [0.74, 0.65, 0.40]], [678.8, 654.0, STYLE.PLAIN, [0.58, 0.52, 0.52]],
  [1054.3, 518.6, STYLE.PLAIN, [0.78, 0.74, 0.48]], [1033.5, 542.3, STYLE.PLAIN, [0.49, 0.25, 0.19]], [928.6, 364.8, STYLE.SHUTTERED, [0.78, 0.77, 0.73], GREEN],
  [748.1, 462.0, STYLE.SHUTTERED, [0.76, 0.73, 0.65], GREY], [727.0, 446.5, STYLE.SHUTTERED, [0.76, 0.72, 0.56], RED], [702.9, 488.2, STYLE.PLAIN, [0.78, 0.60, 0.62]],
  [820.7, 406.1, STYLE.SHUTTERED, [0.72, 0.49, 0.45], RED], [812.8, 410.9, STYLE.SHUTTERED, [0.74, 0.70, 0.58], BROWN], [805.5, 415.9, STYLE.SHUTTERED, [0.74, 0.70, 0.58], BROWN],
  [795.3, 422.7, STYLE.TIMBERED, [0.74, 0.69, 0.56], BROWN], [1470.2, 415.4, STYLE.PLAIN, [0.68, 0.64, 0.55]], [1618.6, 474.6, STYLE.PLAIN, [0.74, 0.69, 0.48]],
]
function known(faces) {
  const reach = k => { const all = faces.flatMap(([, corners]) => corners.map(p => p[k])); return (min(...all) + max(...all)) / 2 }, x = reach(0), z = reach(2), found = KNOWN.find(([u, v]) => hypot(u - x, v - z) < SAME)
  return found && { x: found[0], z: found[1], style: found[2], paint: found[3], leaf: found[4] }
}

/** the strips that a round tower's wall was surveyed as, if the house has one, and the circle they stand on */
function roundPart(walls) {
  const strips = walls.filter(({ low, high, n }) => abs(n[1]) < 0.1 && hypot(high[0] - low[0], high[2] - low[2]) < 1.3), at = ({ corners }) => [0, 2].map(k => corners.reduce((sum, p) => sum + p[k] / corners.length, 0)), part = { strips: [] }
  for (const first of strips) for (const other of strips) {
    const turn = first.n[0] * other.n[2] - first.n[2] * other.n[0], [a, b] = [at(first), at(other)], r = ((a[0] - b[0]) * other.n[2] - (a[1] - b[1]) * other.n[0]) / turn
    if (abs(turn) < 0.4 || !(r > 1.5 && r < 8)) continue
    const x = a[0] - first.n[0] * r, z = a[1] - first.n[2] * r, around = strips.filter(strip => { const [u, v] = at(strip); const out = hypot(u - x, v - z); return abs(out - r) < 0.25 && (u - x) * strip.n[0] + (v - z) * strip.n[2] > 0.8 * out })
      .map(strip => { const [u, v] = at(strip); return { ...strip, one: strip, turn: atan2(v - z, u - x) } })
    if (around.length > part.strips.length) Object.assign(part, { strips: around, x, z, r })
  }
  return part.strips.length < 8 ? null : part
}
const BAY_OF_THE_TOWER = { from: 11.6, out: 0.12, windows: [{ up: 12.45, tall: 1.9, guarded: true }, { up: 15.6, tall: 2.0 }], barred: { at: [0.72, 1.62], up: 9.05, wide: 1.15, tall: 1.05 } }
function roundTower(shell, { strips, x, z, r }, { paint, mark }) {
  const tops = strips.map(({ high }) => high[1]).sort((a, b) => a - b), top = tops[floor(tops.length / 2)], soil = max(...strips.map(({ low, turn }) => max(low[1], heightAt(x + (r + 0.5) * cos(turn), z + (r + 0.5) * sin(turn)))))
  for (const { corners, n } of strips) 
shell.add(corners, n, { face: [0.5, top - soil, STYLE.PLAIN + mark % 1, KIND.WALL], paint, from: soil, about: { x, z, r } })
  const face = (a, out, y) => [[x + out * cos(a), y, z + out * sin(a)], [sin(a), 0, -cos(a)], [cos(a), 0, sin(a)]]
  const { from, out, windows, barred } = BAY_OF_THE_TOWER, half = (r + out) * tan(PI / 8)
  for (let k = 0; k < 8; k++) {
    const a = k * PI / 4, off = turn => abs(atan2(sin(turn - a), cos(turn - a)))
    if (!strips.some(({ turn }) => off(turn) < PI / 8)) continue
    const [at, right, n] = face(a, r + out, 0), corner = (side, y) => [at[0] + right[0] * side * half, y, at[2] + right[2] * side * half]
    shell.add([corner(-1, from), corner(1, from), corner(1, top), corner(-1, top)], n, { face: [0.5, top - soil, STYLE.PLAIN + mark % 1, KIND.WALL], paint, from: soil })
    shell.add([corner(1, from), corner(-1, from), [x, from, z]], [0, -1, 0], { face: [0, 0, 0, KIND.JOINERY], paint })
    for (const { up, tall, guarded } of windows) {
      const [foot] = face(a, r + out, up)
      glazing(shell, foot, right, n, 1.4, tall)
      if (guarded) for (const y of [0.25, 0.5, 0.75]) shell.slab(foot, right, n, [-0.75, y, 0.75, y + 0.025], 0.1, UNLIT)
    }
  }
  for (const turn of barred.at) {
    const [foot, right, n] = face(turn, r, barred.up)
    glazing(shell, foot, right, n, barred.wide, barred.tall, 0.05)
    for (let k = -4; k <= 4; k++) shell.slab(foot, right, n, [k * barred.wide / 8 - 0.011, -0.04, k * barred.wide / 8 + 0.011, barred.tall + 0.04], 0.1, UNLIT)
    for (const y of [0.2, 0.8]) shell.slab(foot, right, n, [-barred.wide / 2 - 0.06, y * barred.tall, barred.wide / 2 + 0.06, y * barred.tall + 0.03], 0.11, UNLIT)
  }
}
function terracedWall(shell, corners, n, { paint, mark }) {
  const at = [0, 2].map(k => [min(...corners.map(p => p[k])), max(...corners.map(p => p[k]))]), long = hypot(at[0][1] - at[0][0], at[1][1] - at[1][0]), middle = at.map(([low, high]) => (low + high) / 2), right = [n[2], 0, -n[0]], soil = heightAt(middle[0] + n[0], middle[1] + n[2])
  shell.add(corners, n, { face: [0.5, TERRACED.top - soil, STYLE.PLAIN + mark % 1, KIND.WALL], paint, from: soil })
  const many = floor(long / 2.2)
  for (const { y, wide, tall } of TERRACED_ROWS) for (let k = 0; k < many && y > soil + 0.3; k++) {
    const x = (k - (many - 1) / 2) * long / many, foot = [middle[0] + right[0] * x, y, middle[1] + right[2] * x]
    glazing(shell, foot, right, n, wide, tall)
    shell.slab(foot, right, n, [-wide / 2 - 0.08, -0.1, wide / 2 + 0.08, 0], 0.1, paint)
  }
  for (const [y, out] of [[10.45, 0.1], [TERRACED.top - 0.14, 0.08]]) shell.slab([middle[0], y, middle[1]], right, n, [-long / 2 - out, 0, long / 2 + out, 0.14], out, paint)
}

/** the collegiate church's belfry and slate spire, of which the survey holds only the rough outline */
const BELFRY = { x: 1116.15, z: 295.6, top: 63, half: [4.74, 4.47], turn: atan2(7.9, 3.5) }, ABOVE_THE_BELLS = 62.9
function spire() {
  const shell = new Shell(), { x, z, top, half, turn } = BELFRY, stone = { face: [0, 0, 0, KIND.JOINERY], paint: SANDSTONE }, slate = { face: [0, 0, 0.3, KIND.TILES], paint: SLATE }
  const ring = (r0, y0, r1, y1, look) => {
    for (let k = 0; k < 8; k++) {
      const at = (j, r, y) => [x + r * cos((j + 0.5) * PI / 4), y, z + r * sin((j + 0.5) * PI / 4)], corners = [at(k + 1, r0, y0), at(k, r0, y0), at(k, r1, y1), at(k + 1, r1, y1)], n = crossed(plus(corners[1], corners[0], -1), plus(corners[3], corners[0], -1)), long = hypot(...n)
      shell.add(corners, n.map(v => v / long), look)
    }
  }
  const post = (px, pz, r, y0, y1, face) => { for (const a of [0, 1, 2, 3]) { const u = cos(face + a * PI / 2), v = sin(face + a * PI / 2); shell.slab([px, y0, pz], [v, 0, -u], [u, 0, v], [-r, 0, r, y1 - y0], r, SANDSTONE) } }
  ring(4.2, top, 4.55, top + 0.25, stone)
  ring(4.55, top + 0.25, 4.55, top + 0.45, stone)
  ring(4.55, top + 0.45, 2.9, top + 0.46, stone)
  for (let k = 0; k < 32; k++) {
    const side = floor(k / 4), [a, b] = [side - 0.5, side + 0.5].map(j => j * PI / 4), t = k % 4 / 4, px = 4.4 * (cos(a) + (cos(b) - cos(a)) * t), pz = 4.4 * (sin(a) + (sin(b) - sin(a)) * t)
    post(x + px, z + pz, t ? 0.07 : 0.16, top + 0.45, top + (t ? 1.35 : 1.9), side * PI / 4)
  }
  ring(4.52, top + 1.3, 4.52, top + 1.48, stone)
  ring(4.52, top + 1.48, 4.28, top + 1.48, stone)
  ring(4.28, top + 1.48, 4.28, top + 1.3, stone)
  for (const [r0, up0, r1, up1] of [[3.3, 0.45, 2.3, 3.0], [2.3, 3.0, 1.65, 5.4], [1.65, 5.4, 1.35, 7.0], [1.75, 9.3, 0.85, 10.6], [0.85, 10.6, 0.32, 13.2], [0.32, 13.2, 0.05, 16.0]]) ring(r0, top + up0, r1, top + up1, slate)
  ring(1.35, top + 7.0, 1.5, top + 7.15, slate)
  ring(0.9, top + 7.15, 0.9, top + 9.3, { ...stone, paint: UNLIT })
  ring(1.5, top + 7.15, 0.9, top + 7.16, stone)
  ring(0.9, top + 9.3, 1.75, top + 9.29, { ...stone, paint: SLATE })
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * PI / 4; post(x + 1.3 * cos(a), z + 1.3 * sin(a), 0.1, top + 7.1, top + 9.35, a) }
  ring(0.05, top + 16, 0.02, top + 17.4, { ...stone, paint: ZINC })
  for (let k = 0; k < 4; k++) {
    const u = cos(turn + k * PI / 2), v = sin(turn + k * PI / 2), right = [v, 0, -u], n = [u, 0, v], face = (x0, y) => [x + half[k % 2] * u + right[0] * x0, y, z + half[k % 2] * v + right[2] * x0]
    for (const aside of [-1.15, 1.15]) {
      const arch = (wide, out, low, high, paint) => { const at = face(aside, 0), point = (i, y) => [at[0] + right[0] * i + n[0] * out, y, at[2] + right[2] * i + n[2] * out], curve = Array.from({ length: 13 }, (_, j) => { const t = j / 6 - 1; return point(-t * wide, high + 1.9 * wide * (1 - abs(t) ** 1.7)) }); shell.add([point(-wide, low), point(wide, low), ...curve], n, { face: [0, 0, 0, KIND.JOINERY], paint }) }
      arch(0.95, 0.10, 49.6, 54.4, SANDSTONE.map(c => c * 1.15))
      arch(0.72, 0.13, 49.9, 54.4, UNLIT)
      shell.slab(face(aside, 49.9), right, n, [-0.07, 0, 0.07, 5.7], 0.2, SANDSTONE)
    }
    const at = face(0, 58.15), dial = (r, out, paint) => shell.add(Array.from({ length: 32 }, (_, j) => { const a = j * PI / 16; return [at[0] + right[0] * r * cos(a) + n[0] * out, at[1] + r * sin(a), at[2] + right[2] * r * cos(a) + n[2] * out] }), n, { face: [0, 0, 0, KIND.JOINERY], paint })
    dial(1.25, 0.10, [0.55, 0.42, 0.14])
    dial(1.14, 0.13, [0.62, 0.60, 0.54])
    for (let hour = 0; hour < 12; hour++) { const a = hour * PI / 6; shell.slab([at[0] + right[0] * 0.95 * cos(a), at[1] + 0.95 * sin(a), at[2] + right[2] * 0.95 * cos(a)], right, n, [-0.05, -0.05, 0.05, 0.05], 0.15, UNLIT) }
    shell.slab(at, right, n, [-0.045, -0.1, 0.045, 0.9], 0.17, UNLIT)
    shell.slab(at, right, n, [-0.1, -0.05, 0.62, 0.05], 0.18, UNLIT)
  }
  return shell
}

/** builds them all and tells what each was made of, in the order of the survey */
export function createHouses(land, material) {
  const windows = new Windows(), plots = new Map([['the tower', tower(windows)], ['the spire', spire()]]), random = chance(1477), looks = [], shadow = shadowOfFacade()
  const houses = [...buildings()], goesOn = roofsAbove(houses)
  for (const { foot, clay, faces } of houses) {
    const [x, , z] = faces[0][1][0], key = `${floor(x / PLOT)} ${floor(z / PLOT)}`
    if (!plots.has(key)) plots.set(key, new Shell(windows))
    const shell = plots.get(key), old = oldTown(x, z), castle = within(x, z, CASTLE), holy = within(x, z, CHURCH) || castle, poets = within(x, z, THE_TOWER), one = known(faces), share = keyed(one ? max(one.leaf ?? GREY, 0) : [GREEN, GREEN, GREEN, GREEN, GREEN, BROWN, BROWN, BROWN, GREY, GREY][floor(10 * random())], one ? 0.35 + 0.6 * random() : 0.999 * random())
    const style = one ? one.style : castle ? STYLE.PLAIN : holy ? STYLE.ASHLAR : poets || !old ? STYLE.PLAIN : random() < 0.3 ? STYLE.TIMBERED : STYLE.SHUTTERED
    const paint = one ? one.paint : castle ? CASTLE_WALLS : holy ? SANDSTONE : poets ? YELLOW : PLASTERS[floor(random() * PLASTERS.length)].map(c => c * (0.92 + 0.12 * random()))
    const raised = one?.x === PAVILION.at[0] && one.z === PAVILION.at[1], terraced = Boolean(one) && one.x === TERRACED.at[0] && one.z === TERRACED.at[1], all = faces.map(([roof, outline]) => { const corners = terraced ? outline.map(([x, y, z]) => [x, min(y, TERRACED.top), z]) : raised ? outline.map(([x, y, z]) => [x, y > PAVILION.surveyed ? PAVILION.top : y, z]) : outline; return { roof, corners, n: normalOf(corners) } }), walls = all.filter(({ roof }) => !roof).map(one => ({ ...one, low: [0, 1, 2].map(k => min(...one.corners.map(p => p[k]))), high: [0, 1, 2].map(k => max(...one.corners.map(p => p[k]))) }))
    const roofs = all.filter(({ roof }) => roof), eaves = min(...roofs.flatMap(({ corners }) => corners.map(p => p[1]))), house = { x: one?.x, z: one?.z, style, mark: style + share, paint, old, eaves, random, poets, modern: one?.leaf === MODERN, storey: old ? STOREY.old : STOREY.young, soil: foot, walls }
    const round = holy || poets ? null : roundPart(walls)
    for (const { corners, n } of walls.filter(one => !round?.strips.some(strip => strip.one === one) && !(holy && one.low[1] > ABOVE_THE_BELLS)).sort((a, b) => a.low[1] - b.low[1])) if (terraced) terracedWall(shell, corners, n, house); else if (!poets || !corners.every(rounds)) wall(shell, corners, n, house)
    looks.push({ hue: paint, bare: false, paint: leafOf(share), seed: share, decay: 0.4, stone: holy })
    if (round) roundTower(shell, round, house)
    if (raised) glassStorey(shell)
    let smokes = old && !holy ? 2 : 1
    for (const { corners, n } of roofs) {
      if (holy && corners.every(p => p[1] > ABOVE_THE_BELLS)) continue
      if (poets && corners.every(rounds)) continue
      const flat = n[1] > FLAT, look = { face: [0, 0, share, flat ? KIND.FLAT : KIND.TILES], paint: flat ? clay.map(c => c * 0.6) : within(x, z, CHURCH) && corners.every(p => p[1] > SPIRE) ? SLATE : fired(clay) }
      shell.add(corners, n, look)
      if (flat) continue
      overhang(shell, corners, n, walls, look, goesOn)
      if (holy) continue
      if (old) dormers(shell, corners, n, house, look)
      if (smokes > 0 && random() < 0.6) { chimney(shell, corners, n, random); smokes-- }
    }
  }
  for (const shell of plots.values()) land.add(Object.assign(new THREE.Mesh(shell.geometry(), material), { castShadow: true, receiveShadow: true, customDepthMaterial: shadow }))
  windows.addTo(land, material, shadow)
  return looks
}
