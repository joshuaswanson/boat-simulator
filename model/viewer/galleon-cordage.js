import * as THREE from 'three'
import { MASTS } from './galleon-plan.js'
import { skin } from './galleon-skin.js'
import { BREAKS, layOver, segmentAt } from './galleon-spars.js'
import { pieces } from './raft-cargo.js'
import { rememberRest } from './raft-skin.js'
import { seenHeight } from './sea.js'

const { clamp, damp, lerp } = THREE.MathUtils
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const POINTS = 24, WIDE = POINTS + 2, PARTS_AT = 1.05, FALLEN_AWAY = 0.5, G = 9.81, NEAR_A_ROPE = 0.16, BENDS = 1.5, RUNG_GIVES = 1.08, RUNG_REACHES = 1.6, ROPE_STEP = 1 / 60, SOUNDED = 7
const CUTS = 2 * (POINTS - 1), RIGGING = ['tarred', 'mast', 'dark', 'rope', 'gilt'], SPLINTER = 0xb08a55

const TETHERED = /* glsl */`
  attribute vec4 tether;
  uniform mat4 uCarried[7];
  uniform sampler2D uRopes;
  uniform float uAtSea;
  vec3 ropeAt(float line, float at) { return texelFetch(uRopes, ivec2(int(at), int(line)), 0).xyz; }
  vec3 along_(float line, float w) { float s = clamp(w, 0.0, 1.0) * ${(POINTS - 1).toFixed(1)}, i = min(floor(s), ${(POINTS - 2).toFixed(1)}); float f = s - i;
    vec3 a = ropeAt(line, i), b = ropeAt(line, i + 1.0), before = i > 0.5 ? ropeAt(line, i - 1.0) : 2.0 * a - b, after = i < ${(POINTS - 2.5).toFixed(1)} ? ropeAt(line, i + 2.0) : 2.0 * b - a;
    return a + 0.5 * f * (b - before + f * (2.0 * before - 5.0 * a + 4.0 * b - after + f * (3.0 * (a - b) + after - before))); }
  vec3 bend_(float line, float i) { return ropeAt(line, min(i + 1.0, ${(POINTS - 1).toFixed(1)})) - ropeAt(line, max(i - 1.0, 0.0)); }
  vec3 heading_(float line, float w) { float s = clamp(w, 0.0, 1.0) * ${(POINTS - 1).toFixed(1)}, i = min(floor(s), ${(POINTS - 2).toFixed(1)}); return mix(bend_(line, i), bend_(line, i + 1.0), s - i); }
  vec3 swung_(vec3 v, vec3 from, vec3 to) { vec3 a = normalize(from), b = normalize(to + a * 1e-5), c = cross(a, b); float d = dot(a, b); return d < -0.999 ? -v : v + cross(c, v) + cross(c, cross(c, v)) / (1.0 + d); }
  vec3 carried_(vec3 p, inout vec3 n) {
    if (uAtSea < 0.5) return p;
    if (tether.w < -0.5) { mat4 by = uCarried[int(tether.x + 0.5)]; n = mat3(by) * n; return (by * vec4(p, 1.0)).xyz; }
    vec3 foot = mix(ropeAt(tether.x, ${POINTS}.0), ropeAt(tether.y, ${POINTS}.0), tether.z), head = mix(ropeAt(tether.x, ${POINTS + 1}.0), ropeAt(tether.y, ${POINTS + 1}.0), tether.z);
    vec3 now = mix(along_(tether.x, tether.w), along_(tether.y, tether.w), tether.z), way = mix(heading_(tether.x, tether.w), heading_(tether.y, tether.w), tether.z);
    n = swung_(n, head - foot, way);
    return now + swung_(p - mix(foot, head, tether.w), head - foot, way);
  }`

function tetherTo(material, uniforms, key) {
  const before = material.onBeforeCompile, own = material.customProgramCacheKey
  material.customProgramCacheKey = () => `${own.call(material)} ${key}`
  material.onBeforeCompile = shader => {
    before?.(shader)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${TETHERED}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\ncarried_(position, objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 unused_ = vec3(0.0, 1.0, 0.0);\ntransformed = carried_(position, unused_);')
  }
  return material
}

/** the several shrouds of a topmast all meet at one point below its cap */
const isMasthead = (x, y, z) => Object.values(MASTS).some(mast => Math.abs(y - mast.cap + 0.12) < 0.03 && Math.abs(Math.abs(z) - 0.10) < 0.03 && Math.abs(x - mast.x - 0.45) < 0.1)

/** the part of a flat shape where `over` is positive */
function trim(shape, over) {
  const kept = []
  shape.forEach((a, k) => {
    const b = shape[(k + 1) % shape.length], inside = over(a) > 0
    if (inside) kept.push(a)
    if (inside === over(b) > 0) return
    const f = over(a) / (over(a) - over(b))
    kept.push({ p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f), l: a.l.map((v, i) => lerp(v, b.l[i], f)) })
  })
  return kept
}

function ends(corners, rest) {
  let low = corners[0], high = corners[0]
  const at = v3(), box = new THREE.Box3()
  for (const corner of corners) {
    const y = rest.getY(corner)
    if (y < rest.getY(low)) low = corner
    if (y > rest.getY(high)) high = corner
    box.expandByPoint(at.fromBufferAttribute(rest, corner))
  }
  const middle = spot => {
    const near = v3(), all = [...new Set(corners)].filter(corner => at.fromBufferAttribute(rest, corner).distanceTo(spot) < 0.1)
    for (const corner of all) near.add(at.fromBufferAttribute(rest, corner))
    return near.divideScalar(all.length)
  }
  return { foot: middle(v3().fromBufferAttribute(rest, low)), head: middle(v3().fromBufferAttribute(rest, high)), box }
}

function splintersAt(name, part, long) {
  const thick = (name === 'mizzen' ? 0.22 : 0.30) * (part === 'top' ? 0.66 : 1.0), shape = [], index = [], x = MASTS[name].x + (part === 'top' ? name === 'mizzen' ? 0.39 : 0.51 : 0), y = BREAKS[name][part]
  for (let k = 0; k < 26; k++) {
    const a = 2.4 * k, r = thick * 0.88 * Math.sqrt((k + 0.5) / 26), own = Math.abs(Math.sin(k * 12.9898 + 4 * long) * 43758.5) % 1, tall = long * (0.10 + 0.42 * own * own), wide = thick * 0.22, base = shape.length / 3
    for (let c = 0; c < 4; c++) shape.push(x + r * Math.cos(a) + wide * Math.cos(a + c * Math.PI / 2), y - Math.sign(long) * 0.30, r * Math.sin(a) + wide * Math.sin(a + c * Math.PI / 2))
    shape.push(x + r * Math.cos(a) * 1.05, y + tall, r * Math.sin(a) * 1.05)
    for (let c = 0; c < 4; c++) index.push(base + c, base + (c + 1) % 4, base + 4)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: SPLINTER, roughness: 0.9, side: THREE.DoubleSide, flatShading: true }))
}

/** standing rigging, masts and their fittings, each tied to whichever lengths of mast hold them up */
export function createCordage(parts, model, spars, ship) {
  const lines = [], meshes = [], uniforms = { uCarried: { value: spars.matrices }, uRopes: { value: null }, uAtSea: { value: 0 } }, at = v3(), other = v3()

  const lineAt = (line, w, out) => out.lerpVectors(line.foot, line.head, w)
  const across = (line, y) => (y - line.foot.y) / (line.head.y - line.foot.y)
  function nearest(p, among) {
    let best = null, second = null
    for (const line of among) {
      const w = clamp(across(line, p.y), 0, 1), far = lineAt(line, w, other).distanceTo(p)
      if (!best || far < best.far) second = best, best = { line, w, far }
      else if (!second || far < second.far) second = { line, w, far }
    }
    return { best, second }
  }

  function saw(corners, rest, read, fan) {
    const { box } = ends(corners, rest), centre = box.getCenter(v3()), name = Object.keys(MASTS).find(m => Math.abs(centre.x - MASTS[m].x) < 1.2)
    const cut = ['low', 'top'].map(part => BREAKS[name][part]).find(y => y > box.min.y && y < box.max.y)
    const over = ({ p }) => { const a = Math.atan2(p.z, p.x - centre.x); return p.y - cut - 0.13 * Math.sin(2 * a + 1) - 0.10 * Math.sin(5 * a) - 0.07 * Math.sin(11 * a + 2) }
    for (let i = 0; i < corners.length; i += 3) {
      const three = [0, 1, 2].map(k => read(corners[i + k]))
      for (const above of [true, false]) {
        const segment = segmentAt(centre.x, cut + (above ? 0.01 : -0.01), 0)
        fan(trim(three, above ? over : v => -over(v)), () => [segment, 0, 0, -1])
      }
    }
  }

  for (const name of RIGGING) for (const part of parts.filter(p => p.material.name === name)) {
    rememberRest(part)
    const { geometry } = part, { rest, normal, uv1, strand } = geometry.attributes, turned = new THREE.Matrix3().getNormalMatrix(part.matrixWorld), stays = [], out = { position: [], normal: [], uv1: [], tether: [], ...strand && { strand: [] } }
    const put = (p, n, light, tether) => {
      out.position.push(p.x, p.y, p.z)
      out.normal.push(...HERE.copy(n).applyMatrix3(turned).normalize().toArray())
      out.uv1.push(light[0], light[1])
      if (strand) out.strand.push(light[2], light[3], light[4], light[5])
      out.tether.push(...tether)
    }
    const lightOf = corner => [uv1.getX(corner), uv1.getY(corner), ...strand ? [strand.getX(corner), strand.getY(corner), strand.getZ(corner), strand.getW(corner)] : []]
    const putAll = (corners, tether) => { for (const corner of corners) put(at.fromBufferAttribute(rest, corner), v3().fromBufferAttribute(normal, corner), lightOf(corner), typeof tether === 'function' ? tether(at) : tether) }
    const read = corner => ({ p: v3().fromBufferAttribute(rest, corner), n: v3().fromBufferAttribute(normal, corner), l: lightOf(corner) })
    const fan = (shape, tether) => { for (let k = 2; k < shape.length; k++) for (const { p, n, l } of [shape[0], shape[k - 1], shape[k]]) put(p, n, l, tether(p)) }
    /** cuts a rope into as many short lengths as it has places to bend */
    const joint = (corners, line, tether) => {
      const place = ({ p }) => CUTS * across(line, p.y)
      for (let i = 0; i < corners.length; i += 3) {
        const three = [0, 1, 2].map(k => read(corners[i + k])), spots = three.map(place)
        for (let k = clamp(Math.floor(Math.min(...spots)), 0, CUTS - 1); k <= clamp(Math.ceil(Math.max(...spots)) - 1, 0, CUTS - 1); k++) {
          let shape = three
          if (k > 0) shape = trim(shape, v => place(v) - k)
          if (k < CUTS - 1) shape = trim(shape, v => k + 1 - place(v))
          fan(shape, tether)
        }
      }
    }
    const all = pieces(part, (x, y, z) => !isMasthead(x, y, z)).map(piece => ({ ...piece, ...ends(piece.corners, rest) }))
    if (name === 'tarred') {
      for (const piece of all) {
        const { foot, head, corners, box } = piece, tall = box.max.y - box.min.y
        if (tall < 1.2) continue
        const from = segmentAt(foot.x, foot.y, foot.z), to = segmentAt(head.x, head.y, head.z)
        if (!from && !to) continue
        const line = { foot, head, from, to, long: foot.distanceTo(head), parted: false, loose: 0 }
        piece.line = line
        const k = lines.push(line) - 1
        joint(corners, line, p => [k, k, 0, clamp(across(line, p.y), 0, 1)])
      }
      for (const { corners, line, box } of all) {
        if (line) continue
        const gang = lines.filter(l => Math.sign(l.foot.z) === Math.sign(box.min.z + box.max.z) && l.foot.y < box.min.y + 0.3 && l.head.y > box.max.y - 0.3 && l.foot.distanceTo(l.head) > 1)
        const centre = box.getCenter(v3()), { best } = gang.length ? nearest(centre, gang) : {}
        if (!best || best.far > 1.2) { stays.push(...corners); continue }
        const own = gang.filter(l => l.from === best.line.from && l.to === best.line.to && l.long < best.line.long * 1.3)
        putAll(corners, p => {
          const { best: a, second: b } = nearest(p, own), way = b && lineAt(b.line, b.w, v3()).sub(lineAt(a.line, a.w, other))
          return [lines.indexOf(a.line), lines.indexOf((b ?? a).line), b ? clamp(v3().copy(p).sub(lineAt(a.line, a.w, other)).dot(way) / Math.max(way.lengthSq(), 1e-6), 0, 1) : 0, a.w]
        })
      }
    } else for (const { corners, box } of all) {
      const centre = box.getCenter(v3()), size = box.getSize(v3()), segment = segmentAt(centre.x, centre.y, centre.z), crossing = name === 'mast' && Math.abs(centre.z) < 0.1 && size.x < 0.9 && segmentAt(centre.x, box.min.y, 0) !== segmentAt(centre.x, box.max.y, 0)
      const { best } = size.length() < 0.8 && Math.abs(centre.z) > 1.05 ? nearest(centre, lines) : {}
      if (crossing) saw(corners, rest, read, fan)
      else if (best && best.far < NEAR_A_ROPE && best.w > 0) {
        const k = lines.indexOf(best.line)
        putAll(corners, p => [k, k, 0, clamp(across(best.line, p.y), 0, 1)])
      } else if (segment) putAll(corners, [segment, 0, 0, -1])
      else stays.push(...corners)
    }
    geometry.setIndex(stays)
    geometry.deleteAttribute('rest')
    if (!out.position.length) continue
    const own = new THREE.BufferGeometry(), sizes = { position: 3, normal: 3, uv1: 2, tether: 4, strand: 4 }
    for (const key in out) own.setAttribute(key, new THREE.Float32BufferAttribute(out[key], sizes[key]))
    const mesh = new THREE.Mesh(own, tetherTo(skin(name), uniforms, 'tethered'))
    if (name === 'mast') mesh.material.side = THREE.DoubleSide
    mesh.customDepthMaterial = tetherTo(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uniforms, 'tethered depth')
    Object.assign(mesh, { castShadow: true, receiveShadow: true, frustumCulled: false })
    model.add(mesh)
    meshes.push(mesh)
  }

  lines.forEach((line, k) => {
    line.mate = lines.slice(k + 1).filter(l => l.from === line.from && l.to === line.to && l.foot.z * line.foot.z > 0 && l.foot.distanceTo(line.foot) < RUNG_REACHES).sort((a, b) => a.foot.distanceTo(line.foot) - b.foot.distanceTo(line.foot))[0]
    line.apart = line.mate && Array.from({ length: POINTS }, (_, i) => lineAt(line, i / (POINTS - 1), v3()).distanceTo(lineAt(line.mate, i / (POINTS - 1), other)))
  })

  const texels = new Float32Array(4 * WIDE * lines.length), map = new THREE.DataTexture(texels, WIDE, lines.length, THREE.RGBAFormat, THREE.FloatType)
  uniforms.uRopes.value = map
  const write = (k, i, p) => p.toArray(texels, 4 * (k * WIDE + i))

  const breaks = spars.lengths.map(length => {
    const stump = splintersAt(length.name, length.part, 1), butt = splintersAt(length.name, length.part, -1)
    for (const mesh of [stump, butt]) Object.assign(mesh, { matrixAutoUpdate: false, frustumCulled: false, castShadow: true, visible: false })
    model.add(stump, butt)
    return { length, stump, butt }
  })

  const carry = (segment, p, out) => out.copy(p).applyMatrix4(spars.matrices[segment])
  function settle() {
    lines.forEach((line, k) => {
      line.parted = false
      line.loose = 0
      for (let i = 0; i < POINTS; i++) write(k, i, lineAt(line, i / (POINTS - 1), at))
      write(k, POINTS, line.foot)
      write(k, POINTS + 1, line.head)
    })
    map.needsUpdate = true
    uniforms.uAtSea.value = 0
    for (const { stump, butt } of breaks) stump.visible = butt.visible = false
  }
  settle()

  const foot = v3(), head = v3(), down = v3(), back = new THREE.Quaternion()
  /** lets go of a rope's foot, so that all of it but its head falls freely */
  function part(line, k) {
    line.parted = true
    line.sea ??= new Float32Array(Math.floor((POINTS - 1) / SOUNDED) + 1)
    line.nodes ??= Array.from({ length: POINTS }, () => ({ at: v3(), was: v3() }))
    line.nodes.forEach((node, i) => node.was.copy(ship.group.localToWorld(node.at.fromArray(texels, 4 * (k * WIDE + i)))))
  }

  function sound({ nodes, sea }) { for (let i = 0; i < sea.length; i++) sea[i] = seenHeight(nodes[i * SOUNDED].at.x, nodes[i * SOUNDED].at.z) }

  function fall({ nodes, sea }, dt) {
    for (const [i, node] of nodes.entries()) {
      const near = Math.min(Math.floor(i / SOUNDED), sea.length - 2), under = lerp(sea[near], sea[near + 1], i / SOUNDED - near) > node.at.y, speed = other.subVectors(node.at, node.was).divideScalar(dt), grip = 1 - Math.exp(-(under ? 3.5 : 0.8) * dt)
      speed.y -= G * (under ? 0.25 : 1) * dt
      speed.x += ((under ? -ship.velocity.x : 0) - speed.x) * grip
      speed.y -= speed.y * grip
      speed.z += ((under ? -ship.velocity.y : 0) - speed.z) * grip
      node.was.copy(node.at)
      node.at.addScaledVector(speed.clampLength(0, 18), dt)
    }
  }

  function drawTogether(a, b, most, share) {
    const far = a.distanceTo(b)
    if (far <= most) return
    other.subVectors(b, a).multiplyScalar(1 - most / far)
    a.addScaledVector(other, share)
    b.addScaledVector(other, share - 1)
  }

  function keepApart(end, from, least) {
    const far = end.at.distanceTo(from.at)
    if (far >= least) return
    other.subVectors(end.at, from.at).multiplyScalar(0.15 * (least / Math.max(far, 0.05) - 1))
    end.at.add(other)
    end.was.add(other)
  }

  function restrain(line) {
    const { nodes, long, mate, apart } = line, link = long / (POINTS - 1)
    ship.group.localToWorld(nodes[POINTS - 1].at.copy(carry(line.to, line.head, head)))
    if (mate?.parted) nodes.forEach((node, i) => { if (i < POINTS - 1) drawTogether(node.at, mate.nodes[i].at, apart[i] * RUNG_GIVES, 0.5) })
    for (let i = POINTS - 3; i >= 0; i--) keepApart(nodes[i], nodes[i + 2], link * BENDS)
    for (let i = POINTS - 2; i >= 0; i--) drawTogether(nodes[i].at, nodes[i + 1].at, link, i === POINTS - 2 ? 1 : 0.5)
  }

  function tighten({ nodes, long }) {
    for (let i = POINTS - 2; i >= 0; i--) {
      HERE.copy(nodes[i].at)
      drawTogether(nodes[i].at, nodes[i + 1].at, long / (POINTS - 1), 1)
      nodes[i].was.add(HERE.subVectors(nodes[i].at, HERE))
    }
  }

  function rest(line, k) {
    line.nodes.forEach((node, i) => {
      ship.group.worldToLocal(foot.copy(node.at))
      layOver(other.copy(foot))
      if (i < POINTS - 1 && other.distanceTo(foot) > 1e-5) {
        foot.copy(other)
        ship.group.localToWorld(node.at.copy(foot))
        node.was.lerp(node.at, 0.4)
      }
      write(k, i, foot)
    })
  }

  const isGone = line => spars.carrier(line.to)?.gone
  function dangle(dt) {
    const loose = lines.filter(line => line.parted && !isGone(line))
    if (!loose.length) return
    const steps = Math.ceil(dt / ROPE_STEP)
    for (const line of loose) sound(line)
    for (let n = 0; n < steps; n++) {
      for (const line of loose) fall(line, dt / steps)
      for (let pass = 0; pass < 8; pass++) for (const line of loose) restrain(line)
      for (const line of loose) tighten(line)
    }
    for (const line of loose) rest(line, lines.indexOf(line))
  }

  function lay(line, k, dt) {
    const by = spars.carrier(line.to), from = spars.carrier(line.from)
    carry(line.to, line.head, head)
    carry(line.from, line.foot, foot)
    if (!line.parted && by !== from && (foot.distanceTo(head) > line.long * PARTS_AT || (by?.free ?? false) || (from?.free ?? false) || (by?.lean ?? 0) > FALLEN_AWAY && line.foot.z * by.side < 0)) {
      part(line, k)
    }
    if (by?.gone && (line.parted || by === from)) {
      for (let i = 0; i < POINTS; i++) write(k, i, head)
      return
    }
    if (line.parted) return
    const slack = Math.max(line.long - foot.distanceTo(head), 0), rigid = by === from, sag = rigid ? 0 : Math.sqrt(0.375 * line.long * slack)
    line.loose = damp(line.loose, sag, 5, dt)
    for (let i = 0; i < POINTS; i++) {
      const w = i / (POINTS - 1)
      other.lerpVectors(foot, head, w).addScaledVector(down, 4 * line.loose * w * (1 - w))
      if (!rigid && i && i < POINTS - 1) layOver(other)
      write(k, i, other)
    }
  }

  return {
    lines, meshes, breaks, uniforms, settle,
    update(dt) {
      if (!spars.broken || !(dt > 0)) return
      uniforms.uAtSea.value = 1
      down.set(0, -1, 0).applyQuaternion(back.copy(ship.group.quaternion).invert())
      lines.forEach((line, k) => lay(line, k, Math.min(dt, 0.05)))
      dangle(Math.min(dt, 0.05))
      map.needsUpdate = true
      for (const { length, stump, butt } of breaks) {
        stump.visible = butt.visible = length.fallen
        const name = length.name, under = length.part === 'top' ? spars.matrices[1 + Object.keys(MASTS).indexOf(name)] : null
        if (under) stump.matrix.copy(under)
        butt.matrix.copy(length.matrix)
        stump.matrixWorldNeedsUpdate = butt.matrixWorldNeedsUpdate = true
      }
    },
  }
}
const HERE = v3()
