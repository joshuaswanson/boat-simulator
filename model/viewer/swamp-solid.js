import { TILE, TRUNK, knees, level, logs, nearest, stilts, trees } from './swamp-land.js'
import { CELL } from './ways.js'

const ACROSS = TILE / CELL, CELLS = ACROSS * ACROSS, FELT = 8
const KNEE = 0.19, LOG = { half: 3.1, girth: 0.24, every: 0.8 }
const flare = up => 1 + 1.6 * Math.exp(-Math.max(up + 0.4, 0) / 1.25)
export const trunkGirth = tree => TRUNK[tree.kind] * tree.size * 1.75 * flare(level.value - tree.y) / flare(-tree.y)
export const kneeGirth = knee => knee.y + knee.size > level.value ? KNEE * knee.size : 0
/** a log is felt as a row of posts along it */
export function postsOf(log, each) {
  if (log.y + LOG.girth * log.size < level.value - 0.15) return
  const c = Math.cos(log.turn) * log.size, s = Math.sin(log.turn) * log.size
  for (let along = -LOG.half; along <= LOG.half; along += LOG.every) each(along * c, -along * s, LOG.girth * log.size)
}

let felt = null, feltAt = NaN
/** trees that boats have brought down: each its stump, and its trunk once that has come to rest */
export const downed = []
let changed = false
export function landChanged() {
  feltAt = NaN
  changed = true
}
/** true once after trees have come down */
export function hasChanged() {
  const was = changed
  changed = false
  return was
}
function eachDowned({ tree, stump, log }, each) {
  if (stump.high > level.value) each(tree.x, tree.z, stump.girth, null)
  if (!log) return
  const c = Math.cos(log.a), s = Math.sin(log.a), flat = Math.sin(log.leans), climbs = Math.cos(log.leans)
  for (let along = 0; along < log.long; along += 0.8) {
    const girth = log.thick * (1 - 0.9 * along / log.long) ** 0.75, high = log.butt + along * climbs - level.value
    if (high - girth < 0.6 && high + girth > -0.15) each(log.x + along * flat * c, log.z + along * flat * s, girth, log)
  }
}
export function downedNear(x, z, reach, found) {
  for (const one of downed) if (Math.hypot(nearest(one.tree.x - x), nearest(one.tree.z - z)) < reach + 30) eachDowned(one, (atX, atZ, girth, log) => {
    const dx = nearest(atX - x), dz = nearest(atZ - z)
    if (Math.hypot(dx, dz) < reach) found(dx, dz, girth, log)
  })
}

const round = i => ((i % ACROSS) + ACROSS) % ACROSS

/** how far each place is from the nearest solid thing, and from the nearest that stands tall */
export function roomEverywhere() {
  if (feltAt === level.value) return felt
  feltAt = level.value
  const tall = new Float32Array(CELLS).fill(FELT)
  const mark = (room, x, z, girth) => {
    const span = Math.ceil((FELT + girth) / CELL), ci = Math.floor(x / CELL), cj = Math.floor(z / CELL)
    for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
      const o = round(cj + j) * ACROSS + round(ci + i), far = Math.hypot((ci + i + 0.5) * CELL - x, (cj + j + 0.5) * CELL - z) - girth
      if (far < room[o]) room[o] = far
    }
  }
  for (const tree of trees) if (!tree.felled) mark(tall, tree.x, tree.z, trunkGirth(tree))
  for (const post of stilts) if (post.tall) mark(tall, post.x, post.z, post.girth)
  const low = tall.slice()
  for (const post of stilts) if (!post.tall) mark(low, post.x, post.z, post.girth)
  for (const knee of knees) if (kneeGirth(knee)) mark(low, knee.x, knee.z, kneeGirth(knee))
  for (const log of logs) postsOf(log, (dx, dz, girth) => mark(low, log.x + dx, log.z + dz, girth))
  for (const one of downed) eachDowned(one, (x, z, girth) => mark(low, x, z, girth))
  return felt = { tall, low }
}
