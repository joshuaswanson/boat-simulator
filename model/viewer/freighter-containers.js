import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createField, updateField } from './field.js'
import { HATCH, HOUSES, STOWAGE } from './freighter-plan.js'
import { FACES_GLSL } from './motoryacht-faces.js'

const { long: LONG, wide: WIDE, tall: TALL, across: ACROSS, rows: ROWS } = STOWAGE, SHORT = 6.058
const PART = { side: 0, roof: 1, front: 2, door: 3, frame: 4, casting: 5, rod: 6, floor: 7 }
const LINES_ = [
  { name: 'KESTREL', paint: 0x16335c, ink: 0xf3f0e6, share: 0.26 }, { name: 'NORTHWAY', paint: 0x8c2a1c, ink: 0xf0ece2, share: 0.15 }, { name: 'MERIDIAN', paint: 0xb9561a, ink: 0xf6f1e4, share: 0.13 }, { name: 'SUNDA SEA', paint: 0x1f6b52, ink: 0xf2efe4, share: 0.12 },
  { name: 'CALDERA', paint: 0x9aa09f, ink: 0x1c2b46, share: 0.10 }, { name: 'BALTICA', paint: 0x2d6f9c, ink: 0xf4f2ea, share: 0.10 }, { name: 'ORIENTE', paint: 0x5d2330, ink: 0xe9dcc0, share: 0.08 }, { name: 'POLARIS', paint: 0xc9cbc6, ink: 0x18508a, share: 0.06 },
]
const CODES = 8, SHEET = { wide: 2048, high: 1024 }, GRID = { across: ROWS * 2 + 2, along: 526, cell: 0.4, from: -105, half: (ROWS + 1) * ACROSS / 2 }

function printLiveries() {
  const canvas = Object.assign(document.createElement('canvas'), { width: SHEET.wide, height: SHEET.high }), g = canvas.getContext('2d'), row = SHEET.high / 8
  g.fillStyle = '#000'
  g.fillRect(0, 0, SHEET.wide, SHEET.high)
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  LINES_.forEach(({ name }, k) => {
    let size = 128
    do g.font = `800 ${size -= 2}px "Avenir Next", "Helvetica Neue", Arial, sans-serif`; while (g.measureText(name).width > 1000)
    g.fillText(name, 512, (k + 0.5) * row + 4)
  })
  for (let k = 0; k < CODES; k++) {
    g.textAlign = 'left'
    g.font = '600 58px "Helvetica Neue", Arial, sans-serif'
    g.fillText(`${['KSB', 'NWY', 'MRD', 'SDS', 'CLD', 'BLT', 'ORT', 'PLR'][k]}U ${481207 + 53719 * k} ${(k * 7 + 3) % 10}`, 1040, k * row + 40)
    g.font = '600 40px "Helvetica Neue", Arial, sans-serif'
    g.fillText(k % 2 ? '42G1' : '45G1', 1040, k * row + 96)
    g.font = '500 21px "Helvetica Neue", Arial, sans-serif'
    ;['MAX GROSS  30 480 KG', 'TARE        3 750 KG', 'NET        26 730 KG', 'CU CAP       67.7 CU M'].forEach((line, n) => g.fillText(line, 1660, k * row + 22 + n * 27))
  }
  const map = new THREE.CanvasTexture(canvas)
  Object.assign(map, { flipY: false, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
  return map
}

function container(long) {
  const parts = [], hx = long / 2, hy = TALL / 2 - 0.004, hz = WIDE / 2, post = 0.15, rail = 0.11, sill = 0.16, sunk = 0.035
  const face = (part, at, u, v, w, h) => {
    const plane = new THREE.PlaneGeometry(w, h), U = new THREE.Vector3(...u), V = new THREE.Vector3(...v)
    plane.applyMatrix4(new THREE.Matrix4().makeBasis(U, V, U.clone().cross(V)).setPosition(...at))
    keep(part, plane, w, h)
  }
  const keep = (part, shape, w = 0, h = 0) => {
    const count = shape.attributes.position.count, uv = shape.attributes.uv
    shape.setAttribute('part', new THREE.Float32BufferAttribute(new Float32Array(count).fill(part), 1))
    for (let i = 0; i < count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h)
    parts.push(shape)
  }
  const bar = (part, x, y, z, w, h, d) => keep(part, new THREE.BoxGeometry(w, h, d).translate(x, y, z))
  face(PART.side, [0, 0.02, hz - sunk], [1, 0, 0], [0, 1, 0], long - 2 * post, 2 * hy - rail - sill)
  face(PART.side, [0, 0.02, sunk - hz], [-1, 0, 0], [0, 1, 0], long - 2 * post, 2 * hy - rail - sill)
  face(PART.roof, [0, hy - 0.02, 0], [1, 0, 0], [0, 0, -1], long - post, 2 * hz - rail)
  face(PART.floor, [0, -hy + 0.05, 0], [1, 0, 0], [0, 0, 1], long - post, 2 * hz - rail)
  face(PART.front, [hx - sunk, 0.02, 0], [0, 0, -1], [0, 1, 0], WIDE - 2 * post, 2 * hy - rail - sill)
  face(PART.door, [-hx + 0.05, 0, 0], [0, 0, 1], [0, 1, 0], WIDE - 2 * post, 2 * hy - rail - sill)
  for (const z of [-1, 1]) {
    bar(PART.frame, 0, hy - rail / 2, z * (hz - rail / 2), long - 0.3, rail, rail)
    bar(PART.frame, 0, -hy + sill / 2, z * (hz - 0.06), long - 0.3, sill, 0.12)
    for (const x of [-1, 1]) {
      bar(PART.frame, x * (hx - post / 2 - 0.004), 0, z * (hz - post / 2 - 0.004), post, 2 * hy - 0.2, post)
      for (const y of [-1, 1]) bar(PART.casting, x * (hx - 0.09), y * (hy - 0.06), z * (hz - 0.081), 0.18, 0.12, 0.162)
    }
    for (const at of [0.28, 0.78]) {
      bar(PART.rod, -hx + 0.02, 0, z * at, 0.036, 2 * hy - 0.3, 0.036)
      bar(PART.rod, -hx + 0.015, -0.32, z * (at + 0.12), 0.03, 0.05, 0.30)
    }
  }
  for (const x of [-1, 1]) {
    bar(PART.frame, x * (hx - 0.07), hy - 0.06, 0, 0.13, 0.12, WIDE - 0.3)
    bar(PART.frame, x * (hx - 0.07), -hy + 0.08, 0, 0.13, 0.16, WIDE - 0.3)
  }
  return mergeGeometries(parts)
}

export const COVER_GLSL = /* glsl */`
  uniform sampler2D uStowed;
  vec2 tallAt(vec2 at) { return texture2D(uStowed, vec2((at.x - ${GRID.from.toFixed(2)}) / ${(GRID.along * GRID.cell).toFixed(3)}, 0.5 + at.y / ${(2 * GRID.half).toFixed(4)})).rg; }
  float openSky(vec3 at, vec3 facing, vec2 of) {
    if (abs(at.z) > ${(GRID.half + 14).toFixed(2)} || at.y > 35.0 || at.y < 8.0) return 1.0;
    float open = 0.0, whole = 0.0, level = clamp(facing.y, 0.0, 1.0);
    for (int i = 0; i < 6; i++) {
      float a = 0.5236 + 1.0472 * float(i);
      vec2 way = vec2(cos(a), sin(a));
      float weigh = max(dot(facing.xz, way), 0.0) + level * 0.6 + 0.02, steep = 0.0;
      for (int k = 0; k < 4; k++) {
        float far = k == 0 ? 0.55 : k == 1 ? 1.9 : k == 2 ? 5.0 : 12.0;
        steep = max(steep, (dot(tallAt(at.xz + way * far), of) - at.y) / far);
      }
      open += weigh * (1.0 - steep / sqrt(1.0 + steep * steep));
      whole += weigh;
    }
    return open / whole;
  }`

function paint(liveries, stowed, worn) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })
  material.customProgramCacheKey = () => 'freighter containers'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uLiveries: { value: liveries }, uStowed: { value: stowed }, uWet: worn.uWet })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float part;\nattribute vec3 tint, ink;\nattribute vec4 mark;\nvarying vec2 vOn;\nvarying vec3 vTint, vInk, vOwn, vBody, vShip, vFace, vAlong, vUpward;\nvarying vec4 vMark;\nflat varying float vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOn = uv; vPart = part; vTint = tint; vInk = ink; vMark = mark; vOwn = normal; vBody = position;\nmat3 turned = mat3(instanceMatrix);\nvShip = (instanceMatrix * vec4(position, 1.0)).xyz;\nvFace = turned * normal;\nmat3 toEye = mat3(modelViewMatrix) * turned;\nvAlong = toEye * (abs(normal.x) > 0.5 ? vec3(0.0, 0.0, -sign(normal.x)) : vec3(normal.z == 0.0 ? 1.0 : sign(normal.z), 0.0, 0.0));\nvUpward = toEye * (abs(normal.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0));')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uLiveries;\nuniform float uWet;\nvarying vec2 vOn;\nvarying vec3 vTint, vInk, vOwn, vBody, vShip, vFace, vAlong, vUpward;\nvarying vec4 vMark;\nflat varying float vPart;\n${FACES_GLSL.shared}${COVER_GLSL}
  float printed(vec2 at, vec2 low, vec2 high, vec4 cell) {
    vec2 u = (at - low) / (high - low);
    float ink = texture2D(uLiveries, vec2(mix(cell.x, cell.z, u.x), mix(cell.w, cell.y, u.y))).r;
    return ink * step(0.0, u.x) * step(u.x, 1.0) * step(0.0, u.y) * step(u.y, 1.0);
  }`)
      .replace('#include <color_fragment>', /* glsl */`
  int part_ = int(vPart + 0.5);
  float seed = vMark.z, cold = vMark.w, lean_ = 0.0, tilt_ = 0.0, gloss_ = 1.0, hollow = 0.0, letters = 0.0;
  vec3 coat = vTint;
  vec2 on = vOn;
  float row_ = vMark.x / 8.0, code_ = vMark.y / 8.0;
  if (part_ <= 2) {
    float pitch = part_ == 0 ? 0.278 : 0.25, across = on.x / pitch, width = fwidth(across), f = fract(across), fine = 1.0 - smoothstep(0.22, 0.75, width);
    float up_ = smoothstep(0.10, 0.10 + 0.04 + width, f) - smoothstep(0.26 - 0.04 - width, 0.26, f), down_ = smoothstep(0.60, 0.64 + width, f) - smoothstep(0.76 - 0.04 - width, 0.76, f);
    float depth_ = (part_ == 1 ? 0.22 : 0.48) * (1.0 - 0.75 * cold);
    lean_ = (down_ - up_) * depth_ * fine;
    hollow = smoothstep(0.18, 0.28, f) * (1.0 - smoothstep(0.58, 0.68, f)) * fine * depth_;
  }
  vec2 dents = vec2(drift_(on * 1.3 + seed * 91.0), drift_(on * 1.3 + seed * 37.0 + 9.0)) - 0.5;
  lean_ += dents.x * (part_ <= 3 ? 0.13 : 0.0);
  tilt_ += dents.y * (part_ <= 3 ? 0.13 : 0.0);
  if (part_ == 0) {
    letters = printed(on, vec2(0.75, 0.62), vec2(uLong > 7.0 ? 7.6 : 5.0, uLong > 7.0 ? 1.72 : 1.36), vec4(0.0, row_, 0.5, row_ + 0.125));
    letters = max(letters, printed(on, vec2(uLong - 2.35, 1.88), vec2(uLong - 0.55, 2.10), vec4(0.505, code_, 0.80, code_ + 0.072)));
  }
  if (part_ == 3) {
    float leaf = abs(on.x - 1.069), shut = 1.0 - smoothstep(0.008, 0.014 + fwidth(on.x), leaf);
    coat *= 1.0 - 0.75 * shut;
    float swage = abs(fract(on.y / 0.56) - 0.5) * 0.56;
    tilt_ += (smoothstep(0.02, 0.04, swage) - smoothstep(0.05, 0.07, swage)) * 0.4 * (1.0 - smoothstep(0.01, 0.05, fwidth(on.y)));
    letters = printed(on, vec2(1.18, 1.92), vec2(2.05, 2.10), vec4(0.505, code_, 0.80, code_ + 0.115));
    letters = max(letters, printed(on, vec2(1.22, 1.20), vec2(2.00, 1.62), vec4(0.805, code_, 1.0, code_ + 0.122)));
    letters = max(letters, printed(on, vec2(0.12, 1.86), vec2(0.98, 2.02), vec4(0.0, row_, 0.5, row_ + 0.125)));
  }
  if (part_ == 2 && cold > 0.5) {
    float machine = step(0.10, on.x) * step(on.x, 2.04) * step(0.12, on.y) * step(on.y, 2.16), grille = smoothstep(0.3, 0.7, abs(fract(on.y * 14.0) - 0.5) * 2.0);
    float fan = 1.0 - smoothstep(0.33, 0.35, min(length(on - vec2(0.62, 1.72)), length(on - vec2(1.52, 1.72))));
    float vents = step(0.25, on.x) * step(on.x, 1.90) * step(0.30, on.y) * step(on.y, 1.10);
    coat = mix(coat, mix(vec3(0.42, 0.44, 0.44), vec3(0.03), max(fan, vents * grille)), machine);
  }
  if (part_ == 5) coat = mix(coat, vec3(0.20, 0.16, 0.14), 0.45);
  if (part_ == 6) coat = mix(coat, vec3(0.34, 0.35, 0.35), 0.55);
  if (part_ == 7) coat = vec3(0.055, 0.045, 0.038);
  float fade = drift_(vec2(on.x * 0.35 + seed * 50.0, on.y * 0.8)) * 0.6 + drift_(on * vec2(1.7, 0.5) + seed * 13.0) * 0.4;
  coat = mix(coat, vec3(dot(coat, vec3(0.3, 0.5, 0.2))) * 1.25, 0.30 + 0.34 * fract(seed * 7.3) * (0.5 + fade)) * (0.92 + 0.22 * fade);
  coat = mix(coat, vInk, letters * (0.80 + 0.18 * fade));
  float foot = part_ <= 3 ? 1.0 - smoothstep(0.0, 0.55, on.y) : part_ == 4 ? 0.45 : 0.25, age = 0.25 + 0.75 * fract(seed * 3.7);
  float eaten = drift_(vBody.xy * vec2(2.2, 3.1) + vBody.z * 2.7 + seed * 71.0) * 0.55 + drift_(vBody.xz * 7.0 + vBody.y * 6.0 + seed * 23.0) * 0.45;
  float drips = part_ == 0 || part_ == 2 || part_ == 3 ? drift_(vec2(on.x * 5.5 + seed * 17.0, on.y * 0.25)) * smoothstep(0.4, 2.3, on.y + 1.1 * drift_(vec2(on.x * 3.0, seed * 9.0))) : 0.0;
  float rust = clamp(0.8 * smoothstep(0.80 - 0.20 * foot * age, 1.02 - 0.12 * foot * age, eaten + 0.06 * age) + 0.30 * age * smoothstep(0.62, 0.98, drips), 0.0, 1.0);
  coat = mix(coat, mix(vec3(0.21, 0.085, 0.040), vec3(0.12, 0.048, 0.026), eaten), 0.80 * rust);
  gloss_ = mix(1.0, 1.5, rust);
  diffuseColor.rgb = coat * (1.0 - 0.30 * hollow);
  vec3 facing_ = normalize(vFace);
  float open_ = openSky(vShip + facing_ * 0.06, facing_, vec2(0.0, 1.0));
  float soaked_ = uWet * smoothstep(-0.3, 0.6, facing_.y) * open_;
  diffuseColor.rgb *= 1.0 - 0.22 * soaked_;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(roughness * gloss_, 0.24, 0.8 * soaked_), 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + normalize(vAlong) * lean_ + normalize(vUpward) * tilt_);')
      .replace('#include <aomap_fragment>', 'float shut_ = part_ == 7 ? 0.25 : open_; reflectedLight.indirectDiffuse *= mix(0.07, 1.0, shut_) * (1.0 - 0.25 * hollow); reflectedLight.indirectSpecular *= mix(0.05, 1.0, shut_ * shut_);')
  }
  return material
}

function choose(random) {
  let left = random()
  const line = LINES_.findIndex(({ share }) => (left -= share) < 0)
  return line < 0 ? 0 : line
}

function dressed(boxes, long, coats, geometry) {
  const mesh = new THREE.InstancedMesh(geometry, coats, boxes.length), tint = new Float32Array(boxes.length * 3), ink = new Float32Array(boxes.length * 3), mark = new Float32Array(boxes.length * 4), colour = new THREE.Color(), hsl = {}
  boxes.forEach((box, i) => {
    const cold = Math.random() < 0.05, line = cold ? 7 : choose(Math.random)
    colour.setHex(LINES_[line].paint).getHSL(hsl)
    colour.setHSL(hsl.h + 0.012 * (Math.random() - 0.5), hsl.s * (0.85 + 0.25 * Math.random()), hsl.l * (0.85 + 0.35 * Math.random())).toArray(tint, i * 3)
    colour.setHex(LINES_[line].ink).toArray(ink, i * 3)
    mark.set([line, Math.floor(CODES * Math.random()), Math.random(), cold ? 1 : 0], i * 4)
  })
  geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3))
  geometry.setAttribute('ink', new THREE.InstancedBufferAttribute(ink, 3))
  geometry.setAttribute('mark', new THREE.InstancedBufferAttribute(mark, 4))
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true })
  const shade = new THREE.InstancedMesh(new THREE.BoxGeometry(long - 0.14, TALL - 0.14, WIDE - 0.12), new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 16 }), boxes.length)
  Object.assign(shade, { instanceMatrix: mesh.instanceMatrix, frustumCulled: false, castShadow: true, renderOrder: -2 })
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return { boxes, mesh, shade }
}

function lashings(stacks) {
  const rod = new THREE.CylinderGeometry(0.02, 0.02, 1, 5, 1, true), steel = new THREE.MeshStandardMaterial({ color: 0x6f7476, roughness: 0.5, metalness: 0.4 }), mesh = new THREE.InstancedMesh(rod, steel, stacks.length * 4), at = new THREE.Matrix4(), low = new THREE.Vector3(), high = new THREE.Vector3(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nothing = new THREE.Matrix4().makeScale(0, 0, 0)
  Object.assign(mesh, { frustumCulled: false, receiveShadow: true })
  const lash = () => {
    stacks.forEach(({ x, z, count }, k) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([end, side], n) => {
      low.set(x + end * (LONG / 2 + 0.12), HATCH + 0.02, z + side * 1.05)
      high.set(x + end * (LONG / 2 + 0.03), HATCH + 2 * TALL - 0.1, z - side * 1.10)
      const length = high.distanceTo(low), way = high.clone().sub(low).divideScalar(length)
      mesh.setMatrixAt(k * 4 + n, count < 2 ? nothing : at.compose(low.clone().lerp(high, 0.5), turn.setFromUnitVectors(up, way), new THREE.Vector3(1, length, 1)))
    }))
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, lash }
}

export function createContainers(cargo, worn) {
  const group = new THREE.Group(), tall = new Float32Array(GRID.along * GRID.across * 2), stowed = createField(tall, GRID.along, GRID.across, THREE.RGFormat), liveries = printLiveries(), { mesh: rods, lash } = lashings(cargo.stacks)
  stowed.minFilter = stowed.magFilter = THREE.NearestFilter
  worn.uStowed = { value: stowed }
  const lots = [LONG, SHORT].map(long => {
    const material = paint(liveries, stowed, worn), compile = material.onBeforeCompile
    material.customProgramCacheKey = () => `freighter containers ${long}`
    material.onBeforeCompile = shader => {
      compile(shader)
      shader.fragmentShader = shader.fragmentShader.replaceAll('uLong', (long - 0.3).toFixed(3))
    }
    return dressed(cargo.boxes.filter(box => box.long === long), long, material, container(long))
  })
  for (const { mesh, shade } of lots) group.add(mesh, shade)
  group.add(rods)
  const place = new THREE.Matrix4(), spot = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), nothing = new THREE.Matrix4().makeScale(0, 0, 0)

  function measure() {
    tall.fill(-20)
    for (let j = 0; j < GRID.across; j++) for (let i = 0; i < GRID.along; i++) {
      const x = GRID.from + (i + 0.5) * GRID.cell, z = (j + 0.5) / GRID.across * 2 * GRID.half - GRID.half, o = (j * GRID.along + i) * 2
      for (const { x: [aft, fore], half, top } of HOUSES) if (x > aft && x < fore && Math.abs(z) < half) tall[o + 1] = Math.max(tall[o + 1], top)
    }
    for (const stack of cargo.stacks) {
      if (!stack.count) continue
      const top = cargo.topOf(stack), from = Math.round((stack.x - LONG / 2 - GRID.from) / GRID.cell), to = Math.round((stack.x + LONG / 2 - GRID.from) / GRID.cell), middle = (stack.z + GRID.half) / (2 * GRID.half) * GRID.across
      for (let j = Math.round(middle) - 1; j <= Math.round(middle); j++) for (let i = from; i < to; i++) {
        const o = (j * GRID.along + i) * 2
        tall[o] = Math.max(tall[o], top)
        tall[o + 1] = Math.max(tall[o + 1], top)
      }
    }
    updateField(stowed)
  }

  return {
    group,
    update() {
      if (cargo.changed) {
        measure()
        lash()
      }
      for (const { boxes, mesh } of lots) {
        let moved = false
        boxes.forEach((box, i) => {
          const { state } = box
          if (state === 'stowed' && !box.fresh || state === 'gone' && box.unseen) return
          moved = true
          box.fresh = false
          if (state === 'gone') {
            box.unseen = true
            mesh.setMatrixAt(i, nothing)
            return
          }
          place.compose(spot.set(...box.p), box.q, one)
          if (state === 'adrift') place.premultiply(cargo.back)
          mesh.setMatrixAt(i, place)
        })
        if (moved) mesh.instanceMatrix.needsUpdate = true
      }
      cargo.changed = false
    },
  }
}
