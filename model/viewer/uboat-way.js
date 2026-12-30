import * as THREE from 'three'
import { column, nearest } from './submarine-way.js'
import { ATTACK, AT_THE_LADDER, BRIDGE, COCKPIT, CONN, PERISCOPE } from './uboat-plan.js'

const { clamp, degToRad, smoothstep } = THREE.MathUtils
const HATCH_SWINGS = [0.2, 1.2], HATCH_SHUTS = [4.2, 5.2], SECONDS_TO_TURN_BACK = 0.5, QUICKEST_TURN = 2.4, RUNG = 0.54, STRIDE = 0.55
const IN_THE_TOWER = 5.4, WAITS_AT = 6.5, SURFACED = 0.5, STILL_SEES = 4, OFF_THE_LADDER = 8.9, SIDE_STEP = 2.2

const ROUTE = [
  [0, COCKPIT.x, COCKPIT.y, COCKPIT.z], [0.9, 3.00, 4.58, 0.22], [1.7, AT_THE_LADDER, 4.50, 0], [4.1, AT_THE_LADDER, 2.52, 0], [IN_THE_TOWER, AT_THE_LADDER, ATTACK.sight, 0], [OFF_THE_LADDER, AT_THE_LADDER, -0.50, 0],
  [9.6, 2.72, CONN.y, 0.36], [10.4, 3.02, CONN.y, 0.62], [11.1, CONN.x, CONN.y, CONN.z],
]
const TO_THE_SCOPE = [[0, AT_THE_LADDER, 0], [0.7, 2.32, 0.30], [1.4, 1.72, 0.50], [1.9, 1.36, 0.30], [SIDE_STEP, ATTACK.x - ATTACK.reach, 0]]
const LONG = ROUTE.at(-1)[0], [routeX, routeY, routeSide] = [1, 2, 3].map(k => column(ROUTE, k)), [stepX, stepSide] = [1, 2].map(k => column(TO_THE_SCOPE, k))
const gazeAlong = ({ yaw, pitch }) => ({ yaw: column(yaw.map(([t, turn]) => [t, degToRad(turn)]), 1), pitch: column(pitch, 1) })
const GAZE = {
  down: gazeAlong({ yaw: [[0, 0], [8.5, 0], [9.3, 42], [10.2, 22], [LONG, 0]], pitch: [[0, 0], [1.0, -0.95], [2.2, -1.05], [4.6, -0.40], [6.1, -0.95], [7.9, -0.70], [8.9, -0.15], [LONG, 0]] }),
  up: gazeAlong({ yaw: [[0, 0], [8.5, 0], [9.5, -50], [10.5, -30], [LONG, 0]], pitch: [[0, 0], [1.0, 0.2], [2.0, 0.8], [5.4, 1.05], [8.1, 1.0], [9.1, 0.3], [LONG, 0]] }),
}
const PEERS = 0.10

export function createWay(eye, guide) {
  let along = 0, aside = 0, pace = 0, trod = 0, below = false, seen = 0
  const heard = { clang: 0, tread: null }

  function stand() {
    const step = aside > 0 && along === IN_THE_TOWER, close = smoothstep(aside, SIDE_STEP - 0.4, SIDE_STEP)
    if (!step) return void eye.set(routeX(along), routeY(along), routeSide(along))
    eye.set(stepX(aside), ATTACK.sight, stepSide(aside))
    eye.x += close * ATTACK.reach * (1 - Math.cos(seen))
    eye.z -= close * ATTACK.reach * Math.sin(seen)
  }

  return {
    heard,
    get below() { return eye.y < BRIDGE + 0.14 },
    get ajar() { return smoothstep(along, ...HATCH_SWINGS) * (1 - smoothstep(along, ...HATCH_SHUTS)) },
    get height() { return eye.y },
    get peering() { return along === IN_THE_TOWER ? smoothstep(aside, SIDE_STEP - 0.5, SIDE_STEP) : 0 },
    get away() { return along > 0 },
    look(yaw) { seen = yaw },
    settle(order) {
      const scope = order > 0 && order <= PERISCOPE
      below = order > 0
      along = scope ? IN_THE_TOWER : below ? LONG : 0
      aside = scope ? SIDE_STEP : 0
      pace = seen = 0
      Object.assign(guide, { yaw: 0, pitch: scope ? PEERS : 0, holds: 0, braced: scope ? 1 : 0 })
      stand()
    },
    go(order, deep, dt) {
      Object.assign(heard, { clang: 0, tread: null })
      below = order > 0 || deep > SURFACED
      const scope = order > 0 ? order <= PERISCOPE && deep < PERISCOPE + STILL_SEES : below && aside > 0, goal = scope ? IN_THE_TOWER : below ? order > 0 ? LONG : Math.min(along, WAITS_AT) : 0, before = along
      const steps = scope && along === IN_THE_TOWER ? 1 : aside > 0 ? -1 : 0
      aside = clamp(aside + steps * dt, 0, SIDE_STEP)
      const wants = aside > 0 ? 0 : Math.sign(goal - along)
      pace += clamp(wants - pace, -dt / SECONDS_TO_TURN_BACK, dt / SECONDS_TO_TURN_BACK)
      if (aside > 0) pace = 0
      along = clamp(along + pace * dt, 0, LONG)
      if ((before - goal) * (along - goal) <= 0 && before !== goal) {
        along = goal
        pace = 0
      }
      const moved = Math.abs(along - before) + (steps && aside > 0 && aside < SIDE_STEP ? dt : 0), climbs = along > 1.5 && along < OFF_THE_LADDER && !aside, stride = climbs ? RUNG : STRIDE
      trod += moved
      if (trod > stride) {
        trod -= stride
        heard.tread = climbs ? 'rung' : 'deck'
      }
      if (before < HATCH_SHUTS[1] && along >= HATCH_SHUTS[1] || before > HATCH_SWINGS[0] && along <= HATCH_SWINGS[0]) heard.clang = 1
      if (before <= HATCH_SWINGS[0] && along > HATCH_SWINGS[0] || before >= HATCH_SHUTS[1] && along < HATCH_SHUTS[1]) heard.clang = 0.4
      const travelling = along !== goal || aside > 0 && aside < SIDE_STEP, peering = this.peering, sway = Math.sin(Math.PI * trod / stride)
      stand()
      if (travelling) eye.y -= 0.014 * Math.abs(sway)
      const gaze = GAZE[goal >= along ? 'down' : 'up'], turn = off => clamp(off * (1 - Math.exp(-9 * dt)), -QUICKEST_TURN * dt, QUICKEST_TURN * dt)
      const yaw = aside > 0 ? degToRad(26) * Math.sin(Math.PI * aside / SIDE_STEP) : gaze.yaw(along), pitch = aside > 0 ? PEERS * smoothstep(aside, 0.8, SIDE_STEP) : gaze.pitch(along)
      guide.yaw += turn(nearest(yaw - guide.yaw))
      guide.pitch += turn(pitch - guide.pitch)
      guide.holds = clamp(guide.holds + (travelling ? dt : -dt) / 0.5, 0, 1)
      guide.braced = peering
    },
  }
}
