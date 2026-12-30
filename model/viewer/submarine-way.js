import * as THREE from 'three'
import { COCKPIT, CONN } from './submarine-plan.js'

const { clamp, degToRad, euclideanModulo, smoothstep } = THREE.MathUtils
const HASTE = 0.9, STRIDE = 0.72, RUNG = 0.60, HATCH_SWINGS = [0.15, 1.45], HATCH_SHUTS = [3.4, 4.6], SECONDS_TO_TURN_BACK = 0.6, QUICKEST_TURN = 2.3
const OVERHEAD = 10.4, WAITS_AT = 5.6, SURFACED = 0.8
const WALKING = -1.33

const ROUTE = [
  [0, COCKPIT.x, COCKPIT.y, 0], [1.5, 38.98, 11.30, 0], [2.6, 39.03, 10.1, 0], [8.2, 39.03, -1.10, 0], [9.0, 39.07, WALKING, -0.25], [10.0, 39.18, WALKING, -1.40], [10.8, 39.10, WALKING, -2.25], [11.4, 38.66, -1.38, -2.60],
  [12.1, 37.85, WALKING, -2.48], [12.9, 37.0, WALKING, -1.85], [14.6, 34.9, WALKING, -1.62], [15.4, 34.05, -1.31, -1.42], [16.3, 33.5, -1.15, -0.75], [17.2, CONN.x, CONN.y, 0],
]
const GAZE = {
  down: {
    yaw: [[0, 0], [7.9, 0], [9.0, -60], [9.9, -88], [10.7, -125], [11.4, -172], [12.0, -182], [12.6, -196], [13.6, -184], [14.8, -188], [15.6, -235], [16.4, -310], [17.2, -360]],
    pitch: [[0, 0], [1.2, -0.95], [2.4, -1.10], [5, -0.88], [6.8, -0.78], [8.0, -0.25], [9.0, -0.08], [10, 0], [11.2, -0.10], [12.2, 0], [17.2, 0]],
  },
  up: {
    yaw: [[0, 0], [7.6, 0], [8.3, 10], [9.2, 75], [10.2, 85], [10.9, 45], [11.5, 0], [12.4, -22], [13.4, 2], [14.6, -8], [15.8, -50], [16.4, -45], [17.2, 0]],
    pitch: [[0, 0], [1.2, 0.15], [2.2, 0.75], [3.5, 1.10], [7.4, 1.0], [8.6, 0.35], [9.5, 0], [17.2, 0]],
  },
}
const LONG = ROUTE.at(-1)[0]

export function smoothThrough(times, values) {
  const last = times.length - 1, slopes = times.map((_, i) => i < last ? (values[i + 1] - values[i]) / (times[i + 1] - times[i]) : 0)
  const tangents = times.map((_, i) => i === 0 || i === last || slopes[i - 1] * slopes[i] <= 0 ? 0 : 2 / (1 / slopes[i - 1] + 1 / slopes[i]))
  return t => {
    const i = clamp(times.findLastIndex(from => from <= t), 0, last - 1), h = times[i + 1] - times[i], u = clamp((t - times[i]) / h, 0, 1), v = u * u * (3 - 2 * u)
    return values[i] + v * (values[i + 1] - values[i]) + h * u * (1 - u) * ((1 - u) * tangents[i] - u * tangents[i + 1])
  }
}
export const column = (rows, k) => smoothThrough(rows.map(row => row[0]), rows.map(row => row[k]))
const [routeX, routeY, routeSide] = [1, 2, 3].map(k => column(ROUTE, k))
const gazes = Object.fromEntries(Object.entries(GAZE).map(([way, { yaw, pitch }]) => [way, { yaw: column(yaw.map(([t, turn]) => [t, degToRad(turn)]), 1), pitch: column(pitch, 1) }]))

const SAMPLES = 480, trodden = [{ walked: 0, climbed: 0 }]
for (let i = 1; i <= SAMPLES; i++) {
  const [from, to] = [i - 1, i].map(k => k / SAMPLES * LONG), { walked, climbed } = trodden.at(-1), afoot = to > 8.2
  trodden.push({ walked: walked + (afoot ? Math.hypot(routeX(to) - routeX(from), routeSide(to) - routeSide(from)) : 0), climbed: climbed + (afoot ? 0 : Math.abs(routeY(to) - routeY(from))) })
}
function stepsAt(t) {
  const { walked, climbed } = trodden[Math.round(clamp(t / LONG, 0, 1) * SAMPLES)]
  return { strides: walked / STRIDE, rungs: climbed / RUNG }
}

export const nearest = turn => euclideanModulo(turn + Math.PI, 2 * Math.PI) - Math.PI

export function createWay(eye, guide) {
  let along = 0, pace = 0, below = false, tread = 0
  const heard = { clang: 0, tread: null }

  function arrive() {
    along = below ? LONG : 0
    pace = 0
    Object.assign(guide, { yaw: 0, pitch: 0, holds: 0 })
    eye.copy(below ? CONN : COCKPIT)
  }

  return {
    heard,
    get below() { return eye.y < OVERHEAD },
    get ajar() { return smoothstep(along, ...HATCH_SWINGS) * (1 - smoothstep(along, ...HATCH_SHUTS)) },
    get height() { return eye.y },
    settle(down) {
      below = down
      arrive()
    },
    go(down, deep, dt) {
      below = down
      Object.assign(heard, { clang: 0, tread: null })
      const before = along, waits = !down && deep > SURFACED && along < WAITS_AT
      pace += clamp((waits ? 0 : down ? 1 : -1) - pace, -dt / SECONDS_TO_TURN_BACK, dt / SECONDS_TO_TURN_BACK)
      along = clamp(along + pace * dt / HASTE, 0, LONG)
      const { strides, rungs } = stepsAt(along), afoot = along > 8.2, step = Math.floor(strides) + Math.floor(rungs), moves = smoothstep(along, 0.6, 2.4) * (1 - smoothstep(along, LONG - 1, LONG))
      if (step !== tread) heard.tread = afoot ? 'deck' : 'rung'
      tread = step
      const [opens] = HATCH_SWINGS, [, shuts] = HATCH_SHUTS
      if (before < shuts && along >= shuts || before > opens && along <= opens) heard.clang = 1
      if (before <= opens && along > opens || before >= shuts && along < shuts) heard.clang = 0.4
      const sway = Math.sin(Math.PI * (strides + rungs))
      eye.set(routeX(along), routeY(along) - moves * (afoot ? 0.022 : 0.014) * Math.abs(sway), routeSide(along) + moves * 0.010 * sway)
      const { yaw, pitch } = gazes[down ? 'down' : 'up'], turn = off => clamp(off * (1 - Math.exp(-9 * dt)), -QUICKEST_TURN * dt, QUICKEST_TURN * dt)
      guide.yaw += turn(nearest(yaw(along) - guide.yaw))
      guide.pitch += turn(pitch(along) - guide.pitch)
      guide.holds = clamp(guide.holds + (along > 0 && along < LONG ? dt : -dt) / 0.5, 0, 1)
    },
  }
}
