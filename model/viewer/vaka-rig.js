import * as THREE from 'three'
import { WIND, weather } from './sea.js'
import { Tubes } from './tubes.js'
import { COLUMNS, ClawCloth, FOOT, ROWS, boomAt, luffAt, spotAt } from './vaka-cloth.js'
import { SPREAD, sailMotif } from './vaka-motif.js'
import { APART, DECK, MASTS, hullBreadth, sheerAt } from './vaka-plan.js'
import { worn } from './vaka-skin.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils
const FINER = 3, ACROSS = (COLUMNS - 1) * FINER + 1, UP = (ROWS - 1) * FINER + 1, SPAR = 30, LINE = 16, TIED = 22, HOOPS = 9, STREAMER = 14
const blend = Array.from({ length: FINER }, (_, k) => { const t = k / FINER; return [-0.5 * t ** 3 + t * t - 0.5 * t, 1.5 * t ** 3 - 2.5 * t * t + 1, -1.5 * t ** 3 + 2 * t * t + 0.5 * t, 0.5 * t ** 3 - 0.5 * t * t] })
const LIES_AT = 1.42, BESIDE = 0.10, TWICE = 4 * Math.PI

function smoothed(from, columns, rows, to, between) {
  const wide = (columns - 1) * FINER + 1, tall = (rows - 1) * FINER + 1, pass = (count, last, get, put) => {
    for (let c = 0; c < count; c++) {
      const at = Math.min(Math.floor(c / FINER), last - 1), w = blend[c - at * FINER]
      put(c, w ? w[0] * get(Math.max(at - 1, 0)) + w[1] * get(at) + w[2] * get(at + 1) + w[3] * get(Math.min(at + 2, last)) : get(last))
    }
  }
  for (let r = 0; r < rows; r++) for (let k = 0; k < 3; k++) pass(wide, columns - 1, i => from[(r * columns + i) * 3 + k], (c, v) => { between[(r * wide + c) * 3 + k] = v })
  for (let c = 0; c < wide; c++) for (let k = 0; k < 3; k++) pass(tall, rows - 1, i => between[(i * wide + c) * 3 + k], (r, v) => { to[(r * wide + c) * 3 + k] = v })
}

function matting(light, motif) {
  const made = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.94, color: 0xffffff })
  made.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uWet: worn.uWet, uMotif: { value: motif }, uSunward: { value: light.clone().normalize() } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 flat_;\nvarying vec2 vFlat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlat = flat_;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uWet;
        uniform vec3 uSunward;
        uniform sampler2D uMotif;
        varying vec2 vFlat;
        float chance(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), f.x), f.y); }`)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 strip = mat2(0.7071, 0.7071, -0.7071, 0.7071) * vFlat / 0.030, cell = floor(strip), in_ = fract(strip) - 0.5;
        float close_ = 1.0 - smoothstep(0.25, 0.9, length(fwidth(strip))), over = mod(cell.x + cell.y, 2.0), own = chance(over > 0.5 ? vec2(cell.y, floor(cell.x / 34.0)) : vec2(cell.x, floor(cell.y / 34.0) + 50.0)), ridge = over > 0.5 ? in_.y : in_.x;
        float mat_ = vFlat.y / 0.92 + 0.05 * sin(vFlat.x * 1.7), course = floor(mat_), seam = abs(fract(mat_) - 0.5), thin = fwidth(mat_);
        float stained = drift(vFlat * 0.8 + 3.0) * 0.55 + drift(vFlat * vec2(3.1, 1.4)) * 0.30 + drift(vFlat * 9.0) * 0.15;
        vec3 reed = mix(vec3(0.42, 0.275, 0.125), vec3(0.63, 0.455, 0.245), 0.25 + 0.5 * stained + 0.35 * (chance(vec2(course, 7.0)) - 0.5));
        reed *= mix(0.86, (0.74 + 0.36 * own) * (1.0 - 0.62 * smoothstep(0.34, 0.5, abs(ridge))), close_);
        float joined = smoothstep(0.468 - thin, 0.482, seam) * min(0.03 / max(thin, 0.03) , 1.0);
        reed *= 1.0 - 0.26 * joined;
        vec4 paint = texture2D(uMotif, vec2((vFlat.x - ${SPREAD.left.toFixed(3)}) / ${SPREAD.wide.toFixed(3)}, 1.0 - (vFlat.y + 0.3) / ${SPREAD.wide.toFixed(3)}));
        float worn_ = smoothstep(0.22, 0.55, stained + 0.25 * own * close_);
        diffuseColor.rgb = mix(reed, paint.rgb / max(paint.a, 0.02) * (0.75 + 0.5 * own * close_), paint.a * mix(0.62, 0.92, worn_)) * (1.0 - 0.42 * uWet);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.92, 0.60, uWet);')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        {
          float behind = max(dot(-normal, normalize((viewMatrix * vec4(uSunward, 0.0)).xyz)), 0.0);
          #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * behind * (1.0 - 0.3 * joined) * 0.42;
          #endif
          reflectedLight.indirectDiffuse *= 1.15;
        }`)
  }
  made.customProgramCacheKey = () => 'vaka sail'
  return made
}

function clawSheet(size, material) {
  const geometry = new THREE.BufferGeometry(), index = [], plain = new Float32Array(COLUMNS * ROWS * 3), fine = new Float32Array(ACROSS * UP * 3), flat = new Float32Array(ACROSS * UP * 2)
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLUMNS; c++) plain.set(spotAt(r, c, 1), (r * COLUMNS + c) * 3)
  smoothed(plain, COLUMNS, ROWS, fine, new Float32Array(ACROSS * ROWS * 3))
  for (let i = 0; i < ACROSS * UP; i++) flat.set([fine[3 * i], fine[3 * i + 1]], 2 * i)
  for (let r = 0; r < UP - 1; r++) for (let c = 0; c < ACROSS - 1; c++) { const a = r * ACROSS + c; index.push(a, a + 1, a + ACROSS, a + 1, a + ACROSS + 1, a + ACROSS) }
  for (const name of ['position', 'normal']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(ACROSS * UP * 3), 3).setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('flat_', new THREE.BufferAttribute(flat, 2))
  geometry.setIndex(index)
  return Object.assign(new THREE.Mesh(geometry, material), { castShadow: true, receiveShadow: true, frustumCulled: false })
}

export function createRig(light, skins) {
  const group = new THREE.Group(), motif = sailMotif(), cloth_ = matting(light, motif), spare = new Float32Array(ACROSS * ROWS * 3), cord = skins('cord', { aloft: true }), wind = [0, 0, 0], from = new THREE.Vector3(), to = new THREE.Vector3(), up = new THREE.Vector3(), along = new THREE.Vector3(), abeam = new THREE.Vector3(), over = new THREE.Vector3(), turn = new THREE.Quaternion(), axis = new THREE.Vector3()
  const lines = new Tubes(Array(MASTS.length * 7).fill(LINE), cord)
  group.add(lines.mesh)

  const masts = MASTS.map((mast, m) => {
    const pivot = new THREE.Group(), cloth = new ClawCloth(mast.size), sheet = clawSheet(mast.size, cloth_), pole = new Tubes([SPAR], skins('mast', { aloft: true }), 0.7), spars = new Tubes([SPAR, SPAR], skins('spar', { aloft: true }), 0.35), bundle = new Tubes([SPAR], bundled()), ties = new Tubes([...Array(TIED).fill(25), ...Array(HOOPS).fill(17), 40], cord), streamers = new Tubes([STREAMER, STREAMER], skins('feather', { aloft: true })), tall = mast.top - DECK
    pivot.position.set(mast.x, DECK, 0)
    pole.lay(0, (t, out) => out.set(-0.06 * t, tall * t, 0), t => lerp(0.135, 0.068, t ** 1.3) * (t > 0.99 ? 0.3 : 1))
    pole.done()
    pivot.add(sheet, pole.mesh, spars.mesh, bundle.mesh, ties.mesh, streamers.mesh)
    group.add(pivot)
    const x0 = mast.x, stays = [[x0 - 1.5, 1], [x0 - 1.5, -1], [x0 + 0.5, 1], [x0 + 0.5, -1]].map(([x, side]) => new THREE.Vector3(x, sheerAt(x) - 0.02, side * (APART + hullBreadth(x, sheerAt(x)) + 0.02)))
    stays.push(...(m ? [new THREE.Vector3(-9.2, sheerAt(-9.2) + 0.08, APART), new THREE.Vector3(-9.2, sheerAt(-9.2) + 0.08, -APART)] : [new THREE.Vector3(9.3, sheerAt(9.3) + 0.08, APART), new THREE.Vector3(9.3, sheerAt(9.3) + 0.08, -APART)]))
    const head = new THREE.Vector3(-0.06, tall - 0.30, 0)
    return { mast, pivot, cloth, sheet, spars, bundle, ties, streamers, stays, head, long: stays.map(stay => stay.distanceTo(from.copy(head).add(pivot.position)) + 0.03), wave: 0 }
  })

  function bundled() {
    const made = new THREE.MeshStandardMaterial({ roughness: 0.95, color: 0xa47a42 })
    made.onBeforeCompile = shader => {
      shader.uniforms.uWet = worn.uWet
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRoll;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoll = uv;').replace('#include <uv_vertex>', '#include <uv_vertex>')
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uWet;\nvarying vec2 vRoll;').replace('#include <color_fragment>', 'diffuseColor.rgb *= (0.62 + 0.38 * sin(vRoll.y * 31.4 + vRoll.x * 1.3) * sin(vRoll.y * 12.57 - vRoll.x * 0.7)) * (0.9 + 0.1 * sin(vRoll.x * 190.0)) * (1.0 - 0.42 * uWet);')
    }
    made.defines = { USE_UV: '' }
    return made
  }

  function stitch({ sheet, cloth }) {
    const { position, normal } = sheet.geometry.attributes, p = position.array, n = normal.array
    smoothed(cloth.p, COLUMNS, ROWS, p, spare)
    for (let r = 0; r < UP; r++) for (let c = 0; c < ACROSS; c++) {
      const i = (r * ACROSS + c) * 3, l = c ? i - 3 : i, q = c < ACROSS - 1 ? i + 3 : i, u = r ? i - ACROSS * 3 : i, d = r < UP - 1 ? i + ACROSS * 3 : i
      const ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2], bx = p[d] - p[u], by = p[d + 1] - p[u + 1], bz = p[d + 2] - p[u + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, long = Math.hypot(x, y, z) || 1
      n[i] = x / long
      n[i + 1] = y / long
      n[i + 2] = z / long
    }
    position.needsUpdate = normal.needsUpdate = true
  }

  const AT = [0, 0, 0]
  /** below the tack the spars run on straight and cross */
  function onSpar(cloth, luff, s, out) {
    const at = luff ? luffAt : s => boomAt(s, cloth.open), past = Math.min(s, 0) / 0.02, foot = at(0.02), end = at(Math.max(s, 0)), a = end[0] + past * (foot[0] - end[0]), b = end[1] + past * (foot[1] - end[1])
    cloth.place([a * cloth.size, b * cloth.size + FOOT], AT, 0)
    return out.fromArray(AT)
  }

  function dressSpars({ cloth, spars, bundle, ties, sheet }) {
    const { open, size } = cloth, gathered = Math.sqrt(1 - open)
    spars.lay(0, (t, out) => onSpar(cloth, true, lerp(-0.022, 1.015, t), out), t => size * lerp(0.062, 0.028, t) * (t > 0.995 ? 0.3 : 1))
    spars.lay(1, (t, out) => { onSpar(cloth, false, lerp(-0.030, 1.015, t), out).z += BESIDE * size * (1 - smoothstep(t, 0.02, 0.12)) }, t => size * lerp(0.066, 0.028, t) * (t > 0.995 ? 0.3 : 1))
    spars.done()
    sheet.visible = open > 0.02
    bundle.mesh.visible = open < 0.97
    if (bundle.mesh.visible) {
      const middle = (t, out) => { onSpar(cloth, true, 0.03 + 0.93 * t, out); return out.lerp(onSpar(cloth, false, 0.03 + 0.93 * t, to), 0.5 * (1 - smoothstep(open, 0, 0.25))) }
      bundle.lay(0, middle, t => (0.03 + size * 0.16 * gathered) * (0.80 + 0.20 * Math.sin(t * 58)) * smoothstep(t, 0, 0.06) ** 0.5 * lerp(1, 0.45, t) + 0.01)
      bundle.done()
    }
    for (let k = 0; k < TIED; k++) {
      const luff = k % 2 === 0, s = 0.05 + 0.92 * Math.floor(k / 2) / (TIED / 2 - 1), r = size * lerp(luff ? 0.062 : 0.066, 0.028, s) + 0.008
      onSpar(cloth, luff, s, from)
      along.copy(onSpar(cloth, luff, s + 0.01, to)).sub(from).normalize()
      abeam.set(Math.sin(cloth.swing), 0, Math.cos(cloth.swing))
      over.crossVectors(along, abeam)
      ties.lay(k, (u, out) => out.copy(from).addScaledVector(abeam, r * Math.cos(TWICE * u)).addScaledVector(over, r * Math.sin(TWICE * u)).addScaledVector(along, 0.05 * (u - 0.5)), () => 0.009)
    }
    for (let k = 0; k < HOOPS; k++) {
      const high = FOOT + 0.35 + k * 0.95 * size
      ties.lay(TIED + k, (u, out) => out.set(-0.10 + 0.25 * Math.cos(6.283 * u) * Math.cos(cloth.swing) - 0.02, high + 0.03 * u, -Math.sin(cloth.swing) * 0.24 * Math.cos(6.283 * u) * 0.8 + 0.125 * Math.sin(6.283 * u)), () => 0.011)
    }
    onSpar(cloth, true, 0.012, from)
    ties.lay(TIED + HOOPS, (u, out) => out.set(from.x - 0.02 + 0.115 * size * Math.cos(44 * u), from.y + 0.10 * (u - 0.5), from.z + 0.115 * size * Math.sin(44 * u)), () => 0.013)
    ties.done()
  }

  function stream(one, dt, still) {
    const { cloth, streamers } = one, hard = clamp(Math.hypot(wind[0], wind[2]) / 9, 0, 1.3)
    one.wave += dt * (3 + 9 * hard)
    for (const [k, luff] of [[0, true], [1, false]]) {
      onSpar(cloth, luff, 1.0, from)
      const long = 1.5 * cloth.size, far = Math.hypot(wind[0], wind[2]) || 1, blown = still ? 0 : smoothstep(hard, 0.05, 0.9)
      streamers.lay(k, (t, out) => {
        const wag = 0.16 * t * Math.sin(one.wave - 6.5 * t + 2 * k) * blown, reach = long * t * Math.sin(1.5 * blown), hang = long * t * Math.cos(1.5 * blown)
        out.set(from.x + (wind[0] * reach - wind[2] * wag) / far, from.y - hang + wag * 0.4, from.z + (wind[2] * reach + wind[0] * wag) / far)
      }, t => lerp(0.034, 0.008, t) * cloth.size)
    }
    streamers.done()
  }

  function slung(n, a, b, long, radius) {
    const far = a.distanceTo(b), sag = Math.sqrt(Math.max(long * long - far * far, 0)) * 0.55, parted = far > long * 1.02
    lines.lay(n, (t, out) => { out.lerpVectors(a, b, parted ? t * 0.02 : t).y -= 4 * Math.min(sag, 1.6) * t * (1 - t) }, () => parted ? 0.001 : radius)
  }

  function reeve(one, m) {
    const { pivot, stays, head, long, cloth } = one
    pivot.updateMatrix()
    const masthead = up.copy(head).applyMatrix4(pivot.matrix)
    stays.forEach((stay, k) => slung(m * 7 + k, masthead, stay, long[k], 0.013))
    onSpar(cloth, false, 0.5, from).applyMatrix4(pivot.matrix)
    const lee = Math.sign(cloth.swing) || 1
    to.set(one.mast.x - 3.4, DECK + 0.76, lee * 2.02)
    slung(m * 7 + 6, from, to, Math.min(from.distanceTo(to) * 1.01, 6), 0.013)
  }

  const down = new THREE.Vector3()
  return {
    group, masts,
    reset() { for (const { cloth } of masts) Object.assign(cloth, { fresh: true, laid: undefined }) },
    update(dt, ship, upright) {
      const c = Math.cos(ship.heading), s = Math.sin(ship.heading), wx = WIND.x * weather.wind - ship.velocity.x, wz = WIND.y * weather.wind - ship.velocity.y, gust = 1 + 0.16 * ship.gust, sails = ship.sails
      wind[0] = (wx * c - wz * s) * gust
      wind[1] = -ship.heave.speed
      wind[2] = (wx * s + wz * c) * gust
      masts.forEach((one, m) => {
        const { fallen, side } = ship.masts[m], tipped = fallen ? LIES_AT * (1 - Math.cos(Math.PI / 2 * fallen)) : 0, ahead = m ? -0.35 : 0.35
        one.pivot.quaternion.setFromAxisAngle(axis.set(side, 0, -ahead).normalize(), tipped)
        turn.copy(one.pivot.quaternion).invert()
        down.copy(upright).applyQuaternion(turn)
        one.cloth.update(dt, ship, down, fallen ? [0, -2, 0] : wind, fallen ? 0.5 * sails[m] : sails[m], worn.uWet.value, Boolean(fallen))
        stitch(one)
        dressSpars(one)
        stream(one, dt, Boolean(fallen))
        reeve(one, m)
      })
      lines.done()
    },
  }
}
