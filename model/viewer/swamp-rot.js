import * as THREE from 'three'
import { bankAt, carcasses, indexed, level, midges, stiltsNear, trunksNear } from './swamp-land.js'
import { flowAt } from './swamp-flow.js'
import { Shape } from './swamp-plants.js'
import { UNREFLECTED } from './swamp-water.js'

const { clamp, lerp, smoothstep } = THREE.MathUtils, TAU = 2 * Math.PI
/** what lies over the picture leaves alone the alpha in which solid things mark their cover */
const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }

/** a drowned sunfish some days dead, swollen and floating on its back */
export function growCarcass() {
  const shape = new Shape(), tint = [], RINGS = 30, ROUND = 22, long = 0.36, p = new THREE.Vector3(), n = new THREE.Vector3(), hue = new THREE.Color(), lot = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }
  const blotch = (u, v) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return lerp(lerp(lot(i, j), lot(i + 1, j), f), lerp(lot(i, j + 1), lot(i + 1, j + 1), f), g) }
  const deep = t => 0.082 * Math.sin(Math.PI * Math.min(t * 0.92 + 0.045, 1)) ** 0.62 * (1 - 0.72 * smoothstep(t, 0.55, 0.98)), wide = t => 0.052 * Math.sin(Math.PI * Math.min(t * 0.95 + 0.04, 1)) ** 0.6 * (1 - 0.85 * smoothstep(t, 0.45, 0.96))
  const dye = (r, g, b) => { hue.setRGB(r, g, b); tint.push(hue.r, hue.g, hue.b) }
  for (let i = 0; i <= RINGS; i++) for (let k = 0; k <= ROUND; k++) {
    const t = i / RINGS, a = TAU * k / ROUND, up = Math.cos(a), swollen = up > 0 ? 1 + 0.25 * smoothstep(t, 0.12, 0.35) * (1 - smoothstep(t, 0.50, 0.72)) : 1, spots = blotch(t * 14, a * 3.2), fine = blotch(t * 60, a * 14)
    p.set((0.5 - t) * long, deep(t) * up * swollen - 0.036, wide(t) * Math.sin(a))
    n.set(0.35 * (0.4 - t), up / deep(t), Math.sin(a) / wide(t)).normalize()
    shape.corner(p, n, t, k / ROUND)
    const pale = smoothstep(up, -0.25, 0.55), rotten = smoothstep(spots * 0.75 + fine * 0.25, 0.52, 0.74), bright = 0.72 + 0.4 * fine
    dye(lerp(lerp(0.075, 0.47, pale), 0.17, 0.75 * rotten) * bright, lerp(lerp(0.080, 0.42, pale), 0.12, 0.75 * rotten) * bright, lerp(lerp(0.045, 0.30, pale), 0.095, 0.75 * rotten) * bright)
    if (i && k) { const o = (i - 1) * (ROUND + 1) + k - 1; shape.index.push(o, o + ROUND + 1, o + 1, o + 1, o + ROUND + 1, o + ROUND + 2) }
  }
  const fin = (root, tips, normal) => {
    const first = shape.count
    shape.corner(root, normal, 0, 0)
    dye(0.20, 0.16, 0.09)
    tips.forEach((tip, k) => { shape.corner(tip, normal, 1, k); const ray = k % 2 ? 0.55 : 1; dye(0.24 * ray, 0.18 * ray, 0.10 * ray) })
    for (let k = 1; k < tips.length; k++) shape.index.push(first, first + k, first + k + 1)
  }
  const fan = (root, from, to, reach, tilt, rays = 11) => fin(root, Array.from({ length: rays }, (_, k) => { const a = lerp(from, to, k / (rays - 1)), r = reach * (0.80 + 0.20 * (k % 2) + 0.12 * lot(k, reach * 90)); return new THREE.Vector3(root.x + r * Math.cos(a), root.y + r * Math.sin(a) * Math.cos(tilt), root.z + r * Math.sin(a) * Math.sin(tilt)) }), new THREE.Vector3(0, Math.sin(Math.abs(tilt)) + 0.2, Math.cos(tilt)).normalize())
  fan(new THREE.Vector3(-0.47 * long, -0.036, 0), Math.PI * 0.70, Math.PI * 1.30, 0.082, 0.5)
  for (const side of [-1, 1]) {
    fan(new THREE.Vector3(0.17 * long, 0.012, side * 0.040), Math.PI * 0.55, Math.PI * 0.98, 0.066, side * 0.95)
    const eye = new THREE.Vector3(0.40 * long, -0.036, side * wide(0.10) * 0.93), first = shape.count
    for (let i = 0; i <= 5; i++) for (let k = 0; k <= 10; k++) {
      const b = Math.PI / 2 * i / 5, a = TAU * k / 10
      n.set(Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), side * Math.cos(b))
      shape.corner(p.copy(eye).addScaledVector(n, 0.0105), n, 0, 0)
      const clouded = i < 3 ? [0.44, 0.45, 0.42] : [0.12, 0.09, 0.05]
      dye(...clouded)
      if (i && k) { const o = first + (i - 1) * 11 + k - 1; shape.index.push(o, o + 1, o + 11, o + 1, o + 12, o + 11) }
    }
  }
  const geometry = shape.build()
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
  return geometry
}
export const carcassHide = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, side: THREE.DoubleSide })

const SWARMS = 10, EACH = 80, SEEN = 26
/** flies about what has died, and midges dancing in columns over the shallows */
function createFlies() {
  const count = SWARMS * EACH, seed = new Float32Array(4 * count).map(() => Math.random()), swarm = Float32Array.from({ length: count }, (_, k) => Math.floor(k / EACH)), geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * count), 3))
  geometry.setAttribute('seed', new THREE.BufferAttribute(seed, 4))
  geometry.setAttribute('swarm', new THREE.BufferAttribute(swarm, 1))
  const uniforms = { uSwarms: { value: Array.from({ length: SWARMS }, () => new THREE.Vector4(0, -50, 0, 0)) }, uTime: { value: 0 }, uTall: { value: 800 } }
  const mesh = new THREE.Points(geometry, new THREE.ShaderMaterial({
    ...OVER, uniforms,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      attribute float swarm;
      uniform vec4 uSwarms[${SWARMS}];
      uniform float uTime, uTall;
      varying float vThere;
      vec3 roams(float t) { return vec3(sin(t * (2.1 + 2.3 * seed.x) + 40.0 * seed.y) + 0.45 * sin(t * (6.3 + 3.0 * seed.z) + 17.0 * seed.x), sin(t * (1.7 + 2.0 * seed.y) + 31.0 * seed.z) + 0.40 * sin(t * (7.1 + 2.0 * seed.x) + 9.0 * seed.w), cos(t * (1.9 + 2.2 * seed.z) + 23.0 * seed.w) + 0.45 * cos(t * (5.7 + 3.0 * seed.y) + 11.0 * seed.z)); }
      void main() {
        vec4 about = uSwarms[int(swarm + 0.5)];
        bool midge = about.w > 1.5;
        vec3 off = midge ? roams(uTime * 0.75) * vec3(0.26, 0.55, 0.26) * (0.3 + 0.9 * seed.w) : roams(uTime * 1.7) * vec3(0.24, 0.12, 0.24) * (0.2 + 1.3 * seed.w * seed.w) + vec3(0.0, 0.18, 0.0);
        float settles = midge ? 0.0 : smoothstep(0.35, 0.45, sin(uTime * (0.25 + 0.4 * seed.y) + 50.0 * seed.x));
        off = mix(off, vec3(0.26 * (seed.x - 0.5), 0.052 - 0.07 * abs(seed.z - 0.5), 0.06 * (seed.z - 0.5)), settles * step(seed.y, 0.6));
        vec4 seen = viewMatrix * vec4(about.xyz + off, 1.0);
        gl_Position = projectionMatrix * seen;
        float wide = uTall * projectionMatrix[1][1] * 0.5 * (midge ? 0.006 : 0.009) / max(-seen.z, 0.2);
        gl_PointSize = clamp(wide, 1.3, 14.0);
        vThere = step(0.5, about.w) * min(wide / 0.9, 1.0) * (1.0 - smoothstep(${(SEEN - 8).toFixed(1)}, ${SEEN.toFixed(1)}, -seen.z));
        if (vThere < 0.02 || about.y + off.y < 0.0) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying float vThere;
      void main() { gl_FragColor = vec4(0.016, 0.013, 0.010, vThere * (1.0 - smoothstep(0.30, 0.50, length(gl_PointCoord - 0.5)))); }`,
  }))
  mesh.frustumCulled = false
  mesh.layers.set(UNREFLECTED)
  mesh.onBeforeRender = renderer => { uniforms.uTall.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height }
  const deadNear = indexed(carcasses), midgesNear = indexed(midges), found = []
  return {
    mesh,
    /** how loud the nearest flies are, from 0 to 1 */
    update(dt, here, eye) {
      uniforms.uTime.value += dt
      found.length = 0
      let heard = 0
      deadNear(here.x + eye.x, here.y + eye.z, SEEN, (item, dx, dz, far) => {
        if (item.y > level.value - 0.02 && item.y - level.value > 0.5) return
        found.push([far, dx + eye.x, Math.max(item.y - level.value, 0), dz + eye.z, 1])
        heard = Math.max(heard, 1 / (1 + (Math.hypot(far, eye.y) / 2.2) ** 2))
      })
      midgesNear(here.x + eye.x, here.y + eye.z, SEEN, (item, dx, dz, far) => found.push([far, dx + eye.x, 1.35 + Math.max(item.y - level.value, 0), dz + eye.z, 2]))
      found.sort((a, b) => a[0] - b[0])
      uniforms.uSwarms.value.forEach((swarm, k) => { const one = found[k]; one ? swarm.set(one[1], one[2], one[3], one[4]) : swarm.set(0, -50, 0, 0) })
      return heard
    },
  }
}

const BUBBLES = 150, BREWS = [2.2, 11], RISES = 0.10
/** gas from the rot below comes up in fits and stands on the water in domes until it bursts */
function createGas(land, ripples) {
  const dome = new THREE.SphereGeometry(1, 14, 7, 0, TAU, 0, Math.PI / 2), flow = new THREE.Vector2(), place = new THREE.Matrix4()
  const mesh = new THREE.InstancedMesh(dome, new THREE.ShaderMaterial({
    ...OVER, side: THREE.FrontSide,
    vertexShader: 'varying vec3 vFacing, vToward; void main() { vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.0); vFacing = normalize(position); vToward = cameraPosition - at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }',
    fragmentShader: /* glsl */`
      varying vec3 vFacing, vToward;
      void main() {
        vec3 n = normalize(vFacing), e = normalize(vToward), m = reflect(-e, n);
        float rim = pow(1.0 - max(dot(n, e), 0.0), 2.6), glint = pow(max(dot(m, normalize(vec3(0.45, 0.62, -0.60))), 0.0), 60.0), sky = smoothstep(0.0, 0.9, m.y);
        vec3 film = mix(vec3(0.085, 0.065, 0.028), vec3(0.62, 0.60, 0.48), sky * 0.7) + 0.06 * cos(6.283 * (rim * 1.6 + vec3(0.0, 0.33, 0.67)));
        gl_FragColor = vec4(film + 1.6 * glint, clamp(0.16 + 0.72 * rim + glint, 0.0, 1.0));
      }`,
  }), BUBBLES)
  Object.assign(mesh, { frustumCulled: false, count: 0 })
  mesh.layers.set(UNREFLECTED)
  land.add(mesh)
  const domes = [], fits = []
  let next = 1.5
  return {
    /** calls `gurgles` with how near a fit has begun */
    update(dt, here, base, gurgles) {
      next -= dt
      if (next < 0) {
        next = 0.7 + 3.2 * Math.random()
        const a = TAU * Math.random(), r = lerp(...BREWS, Math.sqrt(Math.random())), x = here.x + r * Math.cos(a), z = here.y + r * Math.sin(a)
        let clear = bankAt(x, z) < -0.2
        trunksNear(x, z, 1.6, () => { clear = false })
        stiltsNear(x, z, 1.3, () => { clear = false })
        if (clear) {
          const strong = Math.random() ** 1.5
          fits.push({ x, z, left: 0.6 + 3.2 * strong, rate: 7 + 20 * strong, spread: 0.07 + 0.20 * strong, owed: 0 })
          gurgles(clamp(3 / r, 0.2, 1) * (0.4 + 0.6 * strong))
        }
      }
      for (let k = fits.length; k--;) {
        const fit = fits[k]
        flowAt(fit.x, fit.z, flow)
        fit.owed += fit.rate * dt
        for (; fit.owed > 1; fit.owed--) {
          if (domes.length >= BUBBLES) break
          const a = TAU * Math.random(), off = fit.spread * Math.sqrt(-Math.log(1 - 0.95 * Math.random())), big = 0.006 + 0.032 * Math.random() ** 3.2
          domes.push({ x: fit.x + off * Math.cos(a), z: fit.z + off * Math.sin(a), big, age: 0, lasts: 0.25 + 6.5 * Math.random() ** 2.6 })
          if (big > 0.016) ripples.plop(domes.at(-1).x, domes.at(-1).z, 6 * big, 0.10)
        }
        if ((fit.left -= dt) < 0) fits.splice(k, 1)
      }
      let n = 0
      for (let k = domes.length; k--;) {
        const one = domes[k]
        if ((one.age += dt) > one.lasts) { domes.splice(k, 1); continue }
        flowAt(one.x, one.z, flow)
        one.x += flow.x * dt
        one.z += flow.y * dt
        const wide = one.big * smoothstep(one.age, -0.03, RISES)
        mesh.setMatrixAt(n++, place.makeScale(wide, wide * 0.8, wide).setPosition(one.x - base.x, level.value + 0.001, one.z - base.y))
      }
      mesh.count = n
      mesh.instanceMatrix.needsUpdate = true
    },
  }
}

export function createRot(land, ripples) {
  const flies = createFlies(), gas = createGas(land, ripples), heard = { flies: 0, gurgle: 0 }
  return {
    mesh: flies.mesh, heard,
    update(dt, here, base, eye) {
      heard.gurgle = 0
      heard.flies = flies.update(dt, here, eye)
      gas.update(dt, here, base, near => { heard.gurgle = near })
    },
  }
}
