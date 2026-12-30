import * as THREE from 'three'
import { BENEATH_GLSL, beneath, lookBeneath } from './beneath.js'
import { seenHeight, weather } from './sea.js'
import { WATER_NOISE } from './waterline.js'

const { clamp, damp, smoothstep } = THREE.MathUtils
const G = 9.81, ORIFICE = 0.6, AIR_IS_THINNER = 28, SPLASHES = 8, FARTHEST = 7, NEGLIGIBLE = 0.003
const SLOSH = { stiffness: 6.5, damping: 1.1, reach: 0.35 }, REACH = 0.7
const UP = new THREE.Vector3(0, 1, 0)

/** the share of a box, its sides seen edge-on as a, b and c, that lies below a height */
function shareBelow(height, sides) {
  const cube = v => Math.max(v, 0) ** 3, [a, b, c] = sides
  return (cube(height) - cube(height - a) - cube(height - b) - cube(height - c) + cube(height - a - b) + cube(height - a - c) + cube(height - b - c) - cube(height - a - b - c)) / (6 * a * b * c)
}

/** water forced through the seams of a closed cabin by the sea outside, while its air bubbles out above */
export class FloodingCabin {
  constructor({ low, high, seams, room }) {
    Object.assign(this, { middle: new THREE.Vector3(...low).add(new THREE.Vector3(...high)).multiplyScalar(0.5), reach: new THREE.Vector3(...high).sub(new THREE.Vector3(...low)).multiplyScalar(0.5), room })
    this.seams = seams.map(({ at, area, inward }) => ({ at: new THREE.Vector3(...at), inward: new THREE.Vector3(...inward), area, spot: new THREE.Vector3(), outside: 0, inside: 0, jet: 0 }))
    this.centre = new THREE.Vector3()
    this.surface = new THREE.Vector3()
    this.sway = new THREE.Vector3()
    this.before = new THREE.Vector3()
    this.push = new THREE.Vector3()
    this.empty()
  }

  empty() {
    this.fill = this.rushing = this.churned = this.level = 0
    this.surface.copy(UP)
    this.sway.set(0, 0, 0)
    this.push.set(0, 0, 0)
    this.settled = false
    for (const seam of this.seams) seam.jet = 0
  }

  slosh(dt, motion) {
    if (this.settled) this.push.lerp(WANTED.subVectors(motion, this.before).divideScalar(dt).clampLength(0, 8), 1 - Math.exp(-12 * dt))
    this.before.copy(motion)
    this.settled = true
    WANTED.copy(this.push).setY(this.push.y + G).normalize()
    this.sway.addScaledVector(WANTED.sub(this.surface), SLOSH.stiffness * dt).multiplyScalar(Math.exp(-SLOSH.damping * dt))
    this.surface.addScaledVector(this.sway, dt)
    this.surface.y = Math.max(this.surface.y, 0.2)
    this.surface.normalize()
  }

  settle(model) {
    AXES.setFromMatrix4(model.matrixWorld)
    const sides = [0, 1, 2].map(i => Math.max(Math.abs(COLUMN.fromArray(AXES.elements, 3 * i).dot(this.surface)) * 2 * this.reach.getComponent(i), 0.02)), whole = sides[0] + sides[1] + sides[2]
    let under = 0, over = whole
    for (let i = 0; i < 22; i++) {
      const height = (under + over) / 2
      if (shareBelow(height, sides) < this.fill) under = height
      else over = height
    }
    this.centre.copy(this.middle).applyMatrix4(model.matrixWorld)
    this.level = this.surface.dot(this.centre) - whole / 2 + under
  }

  through(seam, air) {
    const head = seam.outside - seam.inside - air, wet = head > 0 ? seam.outside > 0 : seam.inside > 0
    return Math.sign(head) * ORIFICE * seam.area * this.leaky * Math.sqrt(2 * G * Math.abs(head)) * (wet ? 1 : AIR_IS_THINNER)
  }

  seep(dt) {
    let least = -4, most = 60
    for (let i = 0; i < 34; i++) {
      const air = (least + most) / 2
      if (this.seams.reduce((sum, seam) => sum + this.through(seam, air), 0) > 0) least = air
      else most = air
    }
    let water = 0
    for (const seam of this.seams) {
      const rate = this.through(seam, least), carries = rate > 0 ? seam.outside > 0 : seam.inside > 0
      if (carries) water += rate
      seam.jet = damp(seam.jet, carries && rate > 0 ? Math.sqrt(2 * G * Math.max(seam.outside - seam.inside - least, 0)) : 0, 9, dt)
    }
    this.fill = clamp(this.fill + water * dt / this.room, 0, 1)
    this.rushing = damp(this.rushing, smoothstep(water, 0, 0.06), 3, dt)
    this.churned = Math.max(this.churned * Math.exp(-0.12 * dt), this.rushing)
  }

  update(dt, model, motion, leaky) {
    if (!dt) return
    this.leaky = leaky
    this.slosh(dt, motion)
    this.settle(model)
    let dry = !this.fill
    for (const seam of this.seams) {
      seam.spot.copy(seam.at).applyMatrix4(model.matrixWorld)
      seam.outside = Math.max(seenHeight(seam.spot.x, seam.spot.z) - seam.spot.y, 0)
      seam.inside = this.fill > 0 ? Math.max(this.level - this.surface.dot(seam.spot), 0) : 0
      if (seam.outside) dry = false
    }
    if (dry) for (const seam of this.seams) seam.jet = 0
    else this.seep(dt)
  }

  /** how far below the water inside a place in the world is */
  over(at) { return this.fill > NEGLIGIBLE ? this.level - this.surface.dot(at) : -1 }
}
const WANTED = new THREE.Vector3(), AXES = new THREE.Matrix3(), COLUMN = new THREE.Vector3()

function createJets(cabin, uTime) {
  const count = cabin.seams.length, tube = new THREE.CylinderGeometry(1, 1, 1, 10, 28, true).translate(0, 0.5, 0), shape = new THREE.InstancedBufferGeometry()
  shape.index = tube.index
  shape.setAttribute('position', tube.attributes.position)
  const at = new THREE.InstancedBufferAttribute(new Float32Array(3 * count), 3), going = new THREE.InstancedBufferAttribute(new Float32Array(4 * count), 4)
  shape.setAttribute('at', at.setUsage(THREE.DynamicDrawUsage))
  shape.setAttribute('going', going.setUsage(THREE.DynamicDrawUsage))
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 at;
      attribute vec4 going;
      uniform float uTime;
      varying float vAlong, vRound, vPace, vFacing;
      void main() {
        float t = position.y * going.w, pace = length(going.xyz), wild = float(gl_InstanceID) * 7.3;
        vec3 way = normalize(going.xyz + vec3(0.0, -${G} * t, 0.0) + 1e-5), side = normalize(cross(way, vec3(0.31, 0.2, 0.93))), other = cross(way, side);
        float wide = (0.0035 + 0.0016 * pace) * (0.55 + 2.6 * position.y) * (1.0 + 0.35 * sin(31.0 * position.y - 26.0 * uTime + wild) + 0.25 * sin(67.0 * position.y - 41.0 * uTime));
        vec3 out_ = side * position.x + other * position.z;
        vec3 p = at + going.xyz * t + vec3(0.0, -0.5 * ${G} * t * t, 0.0) + out_ * wide;
        vec4 seen = viewMatrix * vec4(p, 1.0);
        vAlong = position.y; vRound = atan(position.z, position.x); vPace = pace;
        vFacing = abs(dot(normalize(mat3(viewMatrix) * out_), normalize(seen.xyz)));
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying float vAlong, vRound, vPace, vFacing;
      ${WATER_NOISE}
      void main() {
        float threads = noise(vec2(vRound * 3.0, vAlong * 9.0 - uTime * 11.0)) * 0.6 + noise(vec2(vRound * 7.0 + 3.0, vAlong * 26.0 - uTime * 19.0)) * 0.4;
        float whole = smoothstep(0.30 + 0.30 * vAlong, 0.62 + 0.30 * vAlong, threads + 0.35 * (1.0 - vAlong)), strength = smoothstep(0.15, 1.1, vPace);
        gl_FragColor = vec4(mix(vec3(0.40, 0.50, 0.50), vec3(0.82, 0.88, 0.88), threads), whole * strength * mix(0.25, 0.75, vFacing));
      }`,
  })
  const mesh = Object.assign(new THREE.Mesh(shape, material), { frustumCulled: false, renderOrder: 4, visible: false })
  const inward = new THREE.Vector3(), landing = Array.from({ length: SPLASHES }, () => new THREE.Vector4())
  return {
    mesh, landing,
    update(model, eye) {
      let shown = 0
      for (const spot of landing) spot.set(0, 0, 0, 0)
      cabin.seams.forEach((seam, i) => {
        inward.copy(seam.inward).transformDirection(model.matrixWorld).multiplyScalar(seam.jet * 0.75)
        const above = Math.max(cabin.surface.dot(seam.spot) - (cabin.fill > NEGLIGIBLE ? cabin.level : seam.spot.y - 1.2), 0), falls = clamp((inward.y + Math.sqrt(inward.y ** 2 + 2 * G * above)) / G, 0.02, 0.55), sprays = seam.jet > 0.15 && above > 0.01
        at.setXYZ(i, seam.spot.x, seam.spot.y, seam.spot.z)
        going.setXYZW(i, inward.x, inward.y, inward.z, sprays ? falls : 0)
        if (sprays && shown < SPLASHES) landing[shown++].set(seam.spot.x + inward.x * falls - eye.x, 0, seam.spot.z + inward.z * falls - eye.z, smoothstep(seam.jet, 0.2, 3))
      })
      mesh.visible = shown > 0
      at.needsUpdate = going.needsUpdate = true
    },
  }
}

/** what is seen from a seat inside: the cabin's own water, and the sea only beyond its walls and windows */
export function createFloodedView(renderer, cabin, churn = 0) {
  const glazing = new THREE.Mesh(undefined, new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })), frame = new THREE.Vector2()
  Object.assign(glazing, { matrixAutoUpdate: false, matrixWorldAutoUpdate: false, frustumCulled: false })
  const target = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
  function soundTheGlass(camera, model) {
    renderer.getDrawingBufferSize(frame)
    if (target.width !== frame.x || target.height !== frame.y) target.setSize(frame.x, frame.y)
    glazing.matrixWorld.copy(model.matrixWorld)
    renderer.setRenderTarget(target)
    renderer.clear()
    renderer.render(glazing, camera)
    renderer.setRenderTarget(null)
  }

  const uTime = { value: 0 }, jets = createJets(cabin, uTime), group = new THREE.Group(), eye = new THREE.Vector3()
  const uniforms = {
    ...beneath, uTime, uGale: weather.uniforms.uGale, uNear: { value: 0.04 }, uAspect: { value: 1 }, uSea: { value: new THREE.Vector4(0, -1, 0, -9) }, uInner: { value: new THREE.Vector4(0, -1, 0, -9) },
    uEye: { value: new THREE.Vector3() }, uTurn: { value: new THREE.Matrix3() }, uReach: { value: cabin.reach }, uRushing: { value: 0 }, uChurn: { value: 0 }, uPanes: { value: target.depthTexture }, uFrom: { value: new THREE.Vector2() }, uSplash: { value: jets.landing },
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, uniforms,
    vertexShader: /* glsl */`
      varying vec3 vRay;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vRay = transpose(mat3(viewMatrix)) * vec3((position.x + projectionMatrix[2][0]) / projectionMatrix[0][0], (position.y + projectionMatrix[2][1]) / projectionMatrix[1][1], -1.0);
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform mat4 projectionMatrix;
      uniform vec4 uSea, uInner, uSplash[${SPLASHES}];
      uniform vec3 uEye, uReach;
      uniform mat3 uTurn;
      uniform float uNear, uTime, uGale, uAspect, uRushing, uChurn;
      uniform highp sampler2D uPanes;
      uniform vec2 uFrom;
      varying vec3 vRay;
      varying vec2 vUv;
      ${BENEATH_GLSL}
      ${WATER_NOISE}
      float below(vec4 plane, float t) { return dot(plane.xyz, vRay * t) + plane.w; }
      float crossing(vec4 plane) { float slope = dot(plane.xyz, vRay); return abs(slope) < 1e-5 ? -1.0 : -plane.w / slope; }
      float toTheWall(vec3 ray) {
        vec3 way = uTurn * ray;
        way = mix(way, vec3(1e-5), lessThan(abs(way), vec3(1e-5)));
        vec3 t = (sign(way) * uReach - uEye) / way;
        return max(min(t.x, min(t.y, t.z)), 0.0);
      }
      float paneAt(vec2 screen) {
        float d = texture2D(uPanes, screen).r;
        return d > 0.999999 ? 1e4 : projectionMatrix[3][2] / (2.0 * d - 1.0 + projectionMatrix[2][2]);
      }
      vec2 onScreen(vec3 along) {
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * along, 1.0);
        return p.w > 0.01 ? p.xy / p.w * 0.5 + 0.5 : vec2(-1.0);
      }
      float swell(vec2 p) { return noise(p * 3.1 + uTime * vec2(0.7, 0.5)) + 0.5 * noise(p * 7.3 - uTime * vec2(0.9, 1.3)) + 0.25 * noise(p * 17.0 + uTime * vec2(1.9, -1.4)); }

      vec3 outdoors(vec2 screen, float from, float scene, out float wet) {
        vec3 seen = texture2D(uBeneath, screen).rgb;
        float deep = below(uSea, from), end = min(scene, from + ${FARTHEST.toFixed(1)}), out_ = crossing(uSea);
        wet = smoothstep(-0.002, 0.002, deep);
        bool surfaced = out_ > from && out_ < end;
        float path = max((surfaced ? out_ : end) - from, 0.0) * length(vRay), up = normalize(vRay).y, gloom = exp(-0.13 * max(uSea.w, 0.0)) * mix(1.0, 0.78, min(uGale * 0.5, 1.0));
        vec3 glow = vec3(0.20, 0.39, 0.37) * gloom, murk = mix(vec3(0.050, 0.165, 0.175) * gloom, glow, smoothstep(-0.7, 0.95, up));
        vec2 wide = vUv * vec2(uAspect, 1.0);
        float swirl = cloud(wide * 2.2 + vec2(uTime * 0.6, uTime * 0.35)), stirred = min(uGale * 0.5, 1.0) * exp(-0.8 * max(uSea.w, 0.0));
        murk = mix(murk, glow * 1.25 + 0.05 * gloom, smoothstep(0.42, 0.78, swirl) * 0.42 * stirred);
        vec3 under = seen * vec3(0.66, 0.92, 0.88) * gloom;
        if (surfaced) under = mix(under, glow * 1.35, 0.45);
        under = mix(murk, under, exp(-vec3(1.45, 0.72, 0.80) * (path + 0.10)));
        float lip = exp(-pow(deep / (0.0025 + 1.2 * fwidth(deep)), 2.0));
        return mix(mix(seen, under, wet), mix(seen, glow * 1.3, 0.5), 0.6 * lip);
      }

      void main() {
        float scene = soundingAt(vUv), pane = paneAt(vUv), wall = pane < 1e3 ? pane : scene < 1e3 ? scene : toTheWall(vRay), here = below(uInner, uNear), soaked = smoothstep(-0.0008, 0.0008, here), rim = exp(-pow(here / 0.0022, 2.0));
        vec2 wide = vUv * vec2(uAspect, 1.0), screen = vUv;
        vec2 drift = vec2(cloud(wide * 2.6 + vec2(uTime * 0.5, -uTime * 0.8)), cloud(wide.yx * 2.9 + vec2(uTime * 0.7, uTime * 0.4) + 7.0)) - 0.5;
        screen += drift * 0.030 * soaked + vec2(0.0, 0.05) * rim;
        float top = crossing(uInner), end = min(scene, wall);
        bool lookingDown = here <= 0.0 && top > uNear && top < end, lookingUp = here > 0.0 && top > uNear && top < end;
        vec3 lean = vec3(0.0);
        vec2 spot = (vRay * top).xz + uFrom;
        if (lookingDown || lookingUp) {
          float h = swell(spot), e = 0.02, lively = 0.045 + 0.10 * uRushing;
          lean = lively * vec3(swell(spot + vec2(e, 0.0)) - h, 0.0, swell(spot + vec2(0.0, e)) - h) / e * 0.35;
          screen += lean.xz * (lookingUp ? 0.10 : 0.045 * min((end - top) * 6.0, 1.0));
        }
        screen = clamp(screen, 0.002, 0.998);
        float covered = smoothstep(-0.3, 0.6, uSea.w), light = mix(1.0, 0.66 * exp(-0.10 * max(uSea.w, 0.0)), covered), wet;
        vec3 dry = scene > wall + 0.002 ? outdoors(screen, wall, max(scene, wall), wet) : texture2D(uBeneath, screen).rgb * mix(vec3(1.0), vec3(0.80, 1.02, 1.0), covered) * light;
        vec3 c = dry;
        float path = lookingDown ? end - top : here > 0.0 ? (lookingUp ? top : end) : 0.0;
        path *= length(vRay);
        if (path > 0.0) {
          vec3 silt = vec3(0.16, 0.29, 0.27) * light * (1.0 + 0.5 * uRushing);
          if (lookingUp) {
            float steep = abs(dot(normalize(vRay), normalize(uInner.xyz)));
            c = mix(c, silt * mix(1.0, 1.8, smoothstep(0.45, 0.85, steep)), 0.35 + 0.65 * smoothstep(0.75, 0.45, steep));
          }
          c = mix(silt, c * vec3(0.86, 0.97, 0.95), exp(-vec3(1.25, 0.62, 0.66) * (1.0 + 0.9 * uRushing) * path));
        }
        if (lookingDown) {
          vec3 up = normalize(-uInner.xyz + lean), ray = normalize(vRay), bounce = reflect(ray, up);
          float facing = clamp(dot(-ray, up), 0.0, 1.0), shine = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
          vec2 mirrored = onScreen(vRay * top + bounce * 0.9);
          vec2 inside = smoothstep(vec2(0.0), vec2(0.12), mirrored) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - mirrored);
          vec3 above = mix(vec3(0.34, 0.37, 0.36) * light, texture2D(uBeneath, clamp(mirrored, 0.002, 0.998)).rgb * light, inside.x * inside.y);
          c = mix(c, above, shine);
          float froth = 0.0;
          for (int i = 0; i < ${SPLASHES}; i++) {
            float away = length((vRay * top).xz - uSplash[i].xz);
            froth += uSplash[i].w * exp(-pow(away / 0.17, 2.0));
          }
          float lace = noise(spot * 38.0 + uTime * vec2(1.1, -0.8)) * 0.55 + noise(spot * 83.0 - uTime * 1.7) * 0.45, brink = (1.0 - smoothstep(0.0, 0.035, path)) * 0.35 * (0.3 + uRushing);
          froth = min(froth, 1.0) + 0.16 * uRushing;
          c = mix(c, vec3(0.80, 0.86, 0.85) * light, clamp(smoothstep(0.85 - 0.62 * froth, 1.10 - 0.45 * froth, lace) * 0.85 + brink * lace, 0.0, 0.9));
          if (uChurn > 0.0) {
            vec2 roll = spot + 0.12 * vec2(cloud(spot * 3.0 + uTime * 0.35), cloud(spot.yx * 3.0 - uTime * 0.3));
            float clots = cloud(roll * 2.3 + uTime * vec2(0.16, -0.11)) * 0.65 + cloud(roll * 8.0 - uTime * vec2(0.2, 0.27)) * 0.35, ashore = 1.0 - smoothstep(0.0, 0.16, path);
            float suds = smoothstep(0.62 - 0.30 * uChurn - 0.22 * ashore, 0.90 - 0.22 * uChurn - 0.22 * ashore, clots + 0.10 * (lace - 0.5));
            c = mix(c, vec3(0.70, 0.79, 0.78) * light, suds * (0.35 + 0.45 * uChurn) * (0.75 + 0.35 * lace));
          }
        }
        if (here > 0.0) c += bubbles(wide * 26.0 + drift * 5.0 + vec2(uTime * 0.7, -uTime * 3.1)) * 0.14 * uRushing * light * smoothstep(0.35, 0.7, cloud(wide * 2.0 + uTime * 0.4));
        gl_FragColor = vec4(mix(c, c * 0.62 + vec3(0.03, 0.07, 0.07) * light, rim * (1.0 - soaked)), 1.0);
      }`,
  }))
  Object.assign(mesh, { frustumCulled: false, renderOrder: 98, visible: false })
  mesh.onBeforeRender = lookBeneath
  group.add(mesh, jets.mesh)

  return {
    group, uSea: uniforms.uSea,
    glaze(geometry) { glazing.geometry = geometry },
    get panes() { return target.depthTexture },
    get wetted() { return mesh.visible },
    get covered() { return uniforms.uSea.value.w },
    look(t, camera, model) {
      eye.setFromMatrixPosition(camera.matrixWorld)
      const { uSea, uInner, uEye, uTurn } = uniforms, sea = seenHeight(eye.x, eye.z), top = cabin.centre.y - cabin.reach.length()
      uSea.value.set((seenHeight(eye.x + REACH, eye.z) - seenHeight(eye.x - REACH, eye.z)) / (2 * REACH), -1, (seenHeight(eye.x, eye.z + REACH) - seenHeight(eye.x, eye.z - REACH)) / (2 * REACH), sea - eye.y)
      uInner.value.set(-cabin.surface.x, -cabin.surface.y, -cabin.surface.z, cabin.over(eye))
      uEye.value.copy(eye).applyMatrix4(TO_MODEL.copy(model.matrixWorld).invert()).sub(cabin.middle)
      uTurn.value.setFromMatrix4(TO_MODEL)
      uTime.value = t
      uniforms.uFrom.value.set(eye.x - cabin.centre.x, eye.z - cabin.centre.z)
      uniforms.uNear.value = camera.near
      uniforms.uAspect.value = camera.aspect
      uniforms.uRushing.value = cabin.rushing
      uniforms.uChurn.value = churn * (0.3 + 0.7 * cabin.churned)
      mesh.visible = cabin.fill > NEGLIGIBLE || sea > top
      if (mesh.visible) soundTheGlass(camera, model)
      jets.update(model, eye)
    },
    leave() { mesh.visible = jets.mesh.visible = false },
  }
}
const TO_MODEL = new THREE.Matrix4()
