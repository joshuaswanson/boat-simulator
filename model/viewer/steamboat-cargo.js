import * as THREE from 'three'
import { createFlotsam } from './flotsam.js'
import { seenHeight, weather } from './sea.js'
import { BOILER_DECK, MAIN_DECK, ROOF, STERN, breadth } from './steamboat-plan.js'
import { skin, worn } from './steamboat-skin.js'

const { clamp, smoothstep } = THREE.MathUtils
const SIDES = [-1, 1], LEANS_FROM = 0.27, WASHES_AT = 0.7, FLOATS_OFF_AT = 0.5, EDGE = { main: x => breadth(x, MAIN_DECK), roof: () => 5.6 }, LAST_LOSSES_AT = 3, REACHES = 1.12
const MADE_OF = { bale: ['burlap', 'cotton', 'strap'], barrel: ['barrel', 'strap'], crate: ['crate'], log: ['cordwood', 'logend'], chair: ['green', 'rope'], yawl: ['green', 'crate', 'white'] }
const SIZE = { bale: [0.82, 0.41, 0.46], barrel: [0.36, 0.47, 0.36], log: [0.118, 0.118, 0.64], chair: [0.60, 0.60, 0.60], yawl: [2.16, 0.42, 0.78] }
const HELD = { bale: 1, barrel: 0.5, crate: 0.7, log: 0.9, chair: 0.5, yawl: 1.6 }, LONG = { bale: 1.4, barrel: 0.9, crate: 1.0, log: 0.5, chair: 0.9, yawl: 3.4 }, AFLOAT = { bale: -0.10, barrel: 0.05, crate: 0.05, log: 0.02, chair: -0.15, yawl: 0.22 }

function stowage() {
  const items = [], add = (kind, x, y, z, half = SIZE[kind]) => items.push({ kind, at: new THREE.Vector3(x, y, z), half, side: Math.sign(z) || 1 })
  for (const side of SIDES) {
    for (const [i, x] of [-6, -4.38, -2.76, -1.14, 0.48].entries()) if (i !== 3) [2.55, 3.42, 4.29].forEach((z, row) => {
      for (let level = 0; level < (row < 2 ? 3 : 1 + i % 2); level++) add('bale', x, MAIN_DECK + 0.40 + 0.79 * level, side * z)
    })
    for (let k = 0; k < 8; k++) for (let j = 0; j < 6; j++) add('log', 5 + 0.22 * k + (j % 2 ? 0.11 : 0), MAIN_DECK + 0.11 + 0.19 * j, side * 3.4)
    for (const x of [-13.9, -10, -6.1, -2.2, 1.7, 5.4]) add('chair', x, BOILER_DECK + 0.57, side * 4.28)
    add('chair', 11.6, BOILER_DECK + 0.57, side * 3.6)
    add('yawl', -15, ROOF + 0.62, side * 3.9)
  }
  for (const [x, z, y] of [[12, -4, 0], [12.7, -3.5, 0], [12.75, -4.25, 0], [12.45, -3.85, 0.92], [11.9, 4.2, 0], [12.7, 3.75, 0]]) add('barrel', x, MAIN_DECK + 0.45 + y, z)
  for (const [x, z, y, long, wide, tall] of [[14.6, -4, 0, 1, 0.8, 0.7], [14.5, -3.95, 0.7, 0.7, 0.6, 0.5], [14.5, 4, 0, 1.1, 0.9, 0.8], [15.6, 3.5, 0, 0.7, 0.7, 0.6]]) add('crate', x, MAIN_DECK + y + tall / 2, z, [long / 2 + 0.07, tall / 2 + 0.02, wide / 2 + 0.12])
  return items
}

/** 1 on the surface of the box a piece fills, less inside it */
const outness = (p, { at, half }) => Math.max(Math.abs(p.x - at.x) / half[0], Math.abs(p.y - at.y) / half[1], Math.abs(p.z - at.z) / half[2])
const overlaps = (a, b, axis, k, slack) => Math.abs(a.at[axis] - b.at[axis]) < a.half[k] + b.half[k] - slack

/** everything on the steamboat that is only lashed down or not at all; a piece is cut out of the ship's own meshes once it breaks loose */
export function createCargo({ root, model, ship, drift, flow, deck }) {
  const items = stowage().map(item => Object.assign(item, { group: new THREE.Group(), pieces: [], long: LONG[item.kind], afloat: AFLOAT[item.kind] })), sources = []
  const flotsam = createFlotsam(items, { root, model, ship, drift, breadth }), point = new THREE.Vector3()
  for (const item of items) {
    item.over = items.filter(other => other !== item && other.at.y > item.at.y + 0.1 && other.kind === item.kind && overlaps(item, other, 'x', 0, 0.02) && overlaps(item, other, 'z', 2, 0.1) && other.at.y - item.at.y < item.half[1] + other.half[1] + 0.12)
    item.outboard = items.filter(other => other !== item && other.side === item.side && other.kind === item.kind && Math.abs(other.at.z) > Math.abs(item.at.z) + 0.2 && overlaps(item, other, 'x', 0, 0.1) && overlaps(item, other, 'y', 1, 0.05))
    const x = Math.round((item.at.x - STERN - deck.start) / deck.cell), z = Math.round(item.at.z / deck.cell + (deck.rows - 1) / 2)
    item.cell = z * deck.columns + x
  }

  function restow() {
    for (const source of sources) {
      source.index.array.set(source.whole)
      source.index.needsUpdate = true
    }
    for (const item of items) {
      flotsam.stow(item)
      Object.assign(item, { sliding: false, gone: false, strain: 0, pace: 0, held: HELD[item.kind] * (0.5 + 1.2 * Math.random()) })
      item.group.visible = false
    }
  }

  function cutLoose(item) {
    item.gone = item.group.visible = true
    for (const { source, list } of item.pieces) {
      for (const i of list) source.index.array.fill(0, i, i + 3)
      source.index.needsUpdate = true
    }
    if (item.group.children.length) return
    for (const { source, list } of item.pieces) {
      const geometry = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geometry, source.loose ??= skin(source.name, source.home))
      Object.assign(geometry.attributes, source.attributes)
      geometry.setIndex(list.flatMap(i => [source.whole[i], source.whole[i + 1], source.whole[i + 2]]))
      Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false, matrixAutoUpdate: false })
      mesh.matrix.makeTranslation(-item.at.x, -item.at.y, -item.at.z).multiply(source.home)
      item.group.add(mesh)
    }
  }

  function straining(item, dt) {
    const { kind, at, side } = item, lean = side * ship.roll.value - LEANS_FROM
    if (kind === 'chair') return Math.max(lean, 0) * 3 * dt + smoothstep(weather.force, 9.5, 12) * 0.018 * dt
    if (kind === 'yawl') {
      ship.group.localToWorld(point.copy(at))
      return Math.max(lean - 0.06, 0) * 2.4 * dt + (seenHeight(point.x, point.z) - point.y > FLOATS_OFF_AT ? 9 : 0)
    }
    return (Math.max(lean, 0) * 1.0 + Math.min(Math.max((flow.depth[item.cell] ?? 0) - WASHES_AT, 0), 1.2) * 0.22) * dt
  }

  /** slides outboard over whatever is still stowed beneath it, then goes over the edge */
  function slide(item, dt) {
    const { group: { position, rotation }, side, half } = item, roof = item.kind === 'yawl'
    item.pace = clamp(item.pace + (9.81 * Math.sin(side * ship.roll.value) + 0.6) * dt, 0.35, 4.5)
    position.z += side * item.pace * dt
    let floor = (roof ? ROOF + 0.2 : MAIN_DECK) + half[1]
    if (!roof) for (const other of items) if (!other.gone && other.side === side && overlaps(item, other, 'x', 0, 0.05) && Math.abs(other.at.z - position.z) < other.half[2] + half[2] - 0.08 && other.at.y < position.y) floor = Math.max(floor, other.at.y + other.half[1] + half[1])
    item.drop = position.y > floor + 0.01 ? (item.drop ?? 0) + 9.81 * dt : 0
    position.y = Math.max(position.y - item.drop * dt, Math.min(floor, position.y))
    rotation.y += 0.10 * side * Math.sin(item.at.x * 7) * item.pace * dt
    if (Math.abs(position.z) < EDGE[roof ? 'roof' : 'main'](item.at.x) + 0.3 * half[2]) return
    item.sliding = false
    flotsam.toss(item, side * Math.max(item.pace / 1.5, 1), 0)
  }

  return {
    items,
    /** finds the triangles of each piece in the ship's meshes */
    take(parts) {
      const wanted = {}, corners = [0, 1, 2].map(() => new THREE.Vector3()), middle = new THREE.Vector3()
      for (const item of items) for (const name of MADE_OF[item.kind]) (wanted[name] ??= []).push(item)
      for (const part of parts) {
        const { name } = part.material, among = wanted[name]
        if (!among) continue
        const { geometry: { index, attributes }, matrixWorld } = part, source = { name, index, attributes, whole: index.array.slice(), home: matrixWorld.clone() }, lists = new Map()
        for (let i = 0; i < index.count; i += 3) {
          middle.set(0, 0, 0)
          for (let k = 0; k < 3; k++) middle.add(corners[k].fromBufferAttribute(attributes.position, index.getX(i + k)).applyMatrix4(matrixWorld))
          middle.divideScalar(3)
          let nearest, least = 1.001
          for (const item of among) {
            const off = outness(middle, item)
            if (off < least && corners.every(corner => outness(corner, item) < REACHES)) [nearest, least] = [item, off]
          }
          if (!nearest || nearest.kind === 'yawl' && middle.y < ROOF + 0.205 && name === 'white') continue
          if (!lists.has(nearest)) lists.set(nearest, [])
          lists.get(nearest).push(i)
        }
        if (!lists.size) continue
        index.setUsage(THREE.DynamicDrawUsage)
        sources.push(source)
        for (const [item, list] of lists) item.pieces.push({ source, list })
      }
      restow()
    },
    restow,
    advance(t, dt) {
      for (const item of items) {
        if (item.sliding) slide(item, dt)
        if (item.gone || ship.respite || ship.deep > LAST_LOSSES_AT && item.kind !== 'yawl') continue
        item.strain = Math.max(item.strain + straining(item, dt) - 0.004 * dt, 0)
        if (item.strain < item.held || item.over.some(other => !other.gone) || item.outboard.some(other => !other.gone)) continue
        cutLoose(item)
        if (item.kind === 'chair') flotsam.toss(item, item.side * 1.25, 0.72)
        else item.sliding = true
      }
      const gone = (kind, side) => { const those = items.filter(item => item.kind === kind && item.side === side); return those.filter(item => item.gone).length / those.length }
      worn.uBared.value.set(gone('bale', -1), gone('bale', 1), gone('log', -1), gone('log', 1))
      flotsam.advance(t, dt)
    },
  }
}
