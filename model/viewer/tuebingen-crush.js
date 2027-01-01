import * as THREE from 'three'
import { NONE, createCrush, heapOf } from './crush.js'
import { buildings, crossings, groundAt } from './tuebingen-land.js'
import { PRESSED } from './tuebingen-facade.js'

const { floor, ceil, hypot, max, min } = Math
const CELL = 0.5, WEST = 300, NORTH = 280, ACROSS = 3280, ROWS = 960, BEYOND = ACROSS * ROWS, BRIDGE_BED = -1.7, TALLEST_TREE = 36
const cellOf = (i, j) => { const a = i - WEST / CELL, b = j - NORTH / CELL; return a < 0 || b < 0 || a >= ACROSS || b >= ROWS ? BEYOND : b * ACROSS + a }
const reaches = (x, z) => x > WEST && z > NORTH && x < WEST + ACROSS * CELL && z < NORTH + ROWS * CELL

function survey(looks) {
  const field = () => new Float32Array(BEYOND + 1), roofs = field(), heaps = field(), within = field(), whose = new Int16Array(BEYOND + 1).fill(NONE), plots = [], made = []
  const lay = (id, x, z, high) => {
    const i = floor(x / CELL), j = floor(z / CELL), o = cellOf(i, j)
    if (o === BEYOND || whose[o] !== NONE && whose[o] !== id) return
    if (whose[o] === NONE) { whose[o] = id; plots[id].cells.push([i, j]) }
    roofs[o] = max(roofs[o], high)
  }
  const finish = (id, edges) => {
    const plot = plots[id], { cells, foot, high } = plot, is = cells.map(([i]) => i), js = cells.map(([, j]) => j)
    plot.bounds = { i0: min(...is), i1: max(...is), j0: min(...js), j1: max(...js) }
    for (const [i, j] of cells) {
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, o = cellOf(i, j)
      let far = Infinity
      for (const [ax, az, bx, bz] of edges) {
        const dx = bx - ax, dz = bz - az, t = min(max(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0), 1)
        far = min(far, hypot(x - ax - t * dx, z - az - t * dz))
      }
      within[o] = far
      heaps[o] = heapOf(high, max(foot, groundAt(x, z) - 0.3), far, i, j, id)
    }
    plot.roofAt = (i, j) => {
      let sum = 0, many = 0
      for (const [u, v] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const o = cellOf(i + u, j + v); if (whose[o] === id) { sum += roofs[o]; many++ } }
      return many ? sum / many : high
    }
  }
  let n = -1
  for (const { foot, faces } of buildings()) {
    n++
    if (!faces.some(([, corners]) => corners.some(([x, , z]) => reaches(x, z)))) continue
    const id = plots.length, tops = faces.filter(([roof]) => roof)
    plots.push({ cells: [], foot, buried: foot - 0.6, pitch: 0, corners: [], high: min(...tops.flatMap(([, corners]) => corners.map(p => p[1]))) })
    made.push(looks[n])
    for (const [, corners] of tops) {
      const flat = corners.map(([x, , z]) => new THREE.Vector2(x, z))
      for (const three of THREE.ShapeUtils.triangulateShape(THREE.ShapeUtils.isClockWise(flat) ? flat.slice().reverse() : flat, [])) {
        const [a, b, c] = three.map(k => corners[THREE.ShapeUtils.isClockWise(flat) ? corners.length - 1 - k : k]), whole = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])
        if (Math.abs(whole) < 1e-3) continue
        for (let j = floor(min(a[2], b[2], c[2]) / CELL); j <= max(a[2], b[2], c[2]) / CELL; j++) for (let i = floor(min(a[0], b[0], c[0]) / CELL); i <= max(a[0], b[0], c[0]) / CELL; i++) {
          const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL, v = ((x - a[0]) * (c[2] - a[2]) - (z - a[2]) * (c[0] - a[0])) / whole, w = ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) / whole
          if (v >= -0.01 && w >= -0.01 && v + w <= 1.01) lay(id, x, z, a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]))
        }
      }
    }
    if (!plots[id].cells.length) { plots.pop(); made.pop(); continue }
    finish(id, faces.filter(([roof]) => !roof).map(([, corners]) => { const low = corners.slice().sort((p, q) => p[1] - q[1]); return [low[0][0], low[0][2], low[1][0], low[1][2]] }))
  }
  for (const { x, z, c, s, total, wide, deck } of crossings) {
    const id = plots.length, half = wide / 2, at = (along, aside) => [x + c * along - s * aside, z + s * along + c * aside]
    plots.push({ cells: [], foot: BRIDGE_BED, buried: BRIDGE_BED - 0.5, pitch: 0, corners: [], high: deck(0.5) })
    made.push({ hue: [0.42, 0.40, 0.36], bare: false, paint: [0.05, 0.06, 0.055], seed: 0.3 + 0.1 * id % 1, decay: 0.3, stone: true })
    for (let along = 0; along < total; along += 0.3) for (let aside = -half; aside < half; aside += 0.3) lay(id, ...at(along, aside), deck(along / total) + 0.2)
    if (!plots[id].cells.length) { plots.pop(); made.pop(); continue }
    finish(id, [[...at(0, half), ...at(total, half)], [...at(0, -half), ...at(total, -half)]])
  }
  return { roofs, heaps, within, whose, plots, lookOf: id => made[id] }
}

/** how far down each spot has been pressed, also for the shaders */
function createPressed() {
  const down = new Float32Array(BEYOND + 1), data = new Uint16Array(BEYOND), map = Object.assign(new THREE.DataTexture(data, ACROSS, ROWS, THREE.RedFormat, THREE.HalfFloatType), { needsUpdate: true })
  let from = Infinity, to = -1
  PRESSED.uPressed.value = map
  PRESSED.uPressedCorner.value.set(WEST, NORTH, CELL, 0)
  return {
    at: o => down[o],
    put(o, high) {
      if (o === BEYOND) return
      down[o] = high
      data[o] = THREE.DataUtils.toHalfFloat(high)
      from = min(from, floor(o / ACROSS))
      to = max(to, floor(o / ACROSS))
    },
    done(renderer) {
      if (to < from) return
      PRESSED.uPressedCorner.value.w = 1
      const gl = renderer.getContext(), { __webglTexture: known } = renderer.properties.get(map)
      if (known) {
        renderer.state.activeTexture(gl.TEXTURE0)
        renderer.state.bindTexture(gl.TEXTURE_2D, known)
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 2)
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, ACROSS, to - from + 1, gl.RED, gl.HALF_FLOAT, data.subarray(ACROSS * from, ACROSS * (to + 1)))
      } else map.needsUpdate = true
      from = Infinity
      to = -1
    },
  }
}

export function createTownCrush({ renderer, land, material, ruins, looks, flattened }) {
  const pressed = createPressed(), town = { ...survey(looks), cell: CELL, cellOf, nearest: v => v, groundAt, pressed, copies: [[0, 0]], casts: true, tallest: TALLEST_TREE, flattened }
  return Object.assign(createCrush({ renderer, town, land, material, ruins }), { pressedAt: (x, z) => pressed.at(cellOf(floor(x / CELL), floor(z / CELL))) })
}
