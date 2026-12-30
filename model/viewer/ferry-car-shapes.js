import * as THREE from 'three'
import { KINDS } from './ferry-cars.js'
import { CABIN_DECK, CAR_DECK } from './ferry-plan.js'
import { underside } from './ferry-undersides.js'
import { FACES_GLSL } from './motoryacht-faces.js'

const CLOSE = 13, NEARBY = 46
const PAINTS = [[0xe4e5e4, 0.25, 0.0], [0x232527, 0.20, 0.4], [0x55595c, 0.18, 0.7], [0xa6a9ab, 0.16, 0.8], [0x24384f, 0.08, 0.6], [0x6a1a1b, 0.06, 0.4], [0x3c423e, 0.03, 0.6], [0x7d7466, 0.04, 0.7]]

function shine(worn, coats, pane) {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, transparent: pane, depthWrite: !pane, premultipliedAlpha: pane })
  material.customProgramCacheKey = () => `ferry cars ${pane}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uLit: worn.uLit, uWet: worn.uWet, uToShip: worn.uToShip, ...coats })
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 finish;\nattribute vec3 tint;\nattribute vec2 mark, print;\nvarying vec3 vFinish, vTint, vBody, vShip, vFace, vUpright;\nvarying float vStands;\nvarying vec2 vMark, vPrint;\nuniform mat4 uToShip;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish.rgb; vTint = tint; vMark = mark; vPrint = print; vBody = position;\nmat4 toShip = uToShip * modelMatrix * instanceMatrix;\nvShip = (toShip * vec4(position, 1.0)).xyz;\nvFace = mat3(toShip) * normal;\nvStands = normalize(toShip[1].xyz).y;\nvUpright = mat3(viewMatrix) * vec3(0.0, 1.0, 0.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform mat4 uToShip;\nuniform float uLit, uWet;\nuniform sampler2D uCoats, uPainted;\nvarying vec3 vFinish, vTint, vBody, vShip, vFace, vUpright;\nvarying float vStands;\nvarying vec2 vMark, vPrint;\n${FACES_GLSL.shared}`)
      .replace('#include <color_fragment>', /* glsl */`
        vec3 coat_ = texture2D(uCoats, vPrint).rgb;
        float painted_ = texture2D(uPainted, vPrint).r, pane_ = step(0.85, vFinish.b), alloy_ = step(0.1, vFinish.b) * step(vFinish.b, 0.3) * smoothstep(0.04, 0.25, coat_.g), dust_ = drift_(vBody.xy * vec2(2.1, 3.0) + vMark.x * 40.0);
        float grime_ = (1.0 - smoothstep(0.20, 0.80, vBody.y)) * (0.15 + 0.85 * fract(vMark.x * 13.0)) * (0.35 + 0.8 * dust_) * (1.0 - pane_);
        coat_ = mix(coat_, vTint * coat_.g * 1.25, painted_);
        coat_ = mix(coat_, coat_ * 0.55, alloy_);
        coat_ = mix(coat_, vec3(0.010, 0.013, 0.014), pane_);
        float beneath_ = step(0.4, vFinish.b) * step(vFinish.b, 0.6);
        coat_ = mix(coat_, mix(vec3(0.040), vec3(0.26, 0.24, 0.21), vFinish.g), beneath_);
        painted_ *= 1.0 - beneath_;
        diffuseColor.rgb = mix(coat_, vec3(0.11, 0.097, 0.08), 0.32 * grime_);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(vFinish.r, 0.17 + 0.10 * dust_, painted_) + 0.35 * grime_, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(max(vFinish.g, 0.6 * alloy_), 0.25 * vMark.y, painted_) * (1.0 - pane_);')
      .replace('#include <aomap_fragment>', /* glsl */`
        vec3 face_ = normalize(vFace);
        float within_ = step(vShip.y, ${CABIN_DECK.toFixed(1)}) * step(${(CAR_DECK - 0.6).toFixed(1)}, vShip.y) * step(abs(vShip.z), 13.8), out_ = max(61.0 - abs(vShip.x), 0.0), low_ = mix(0.35, 1.0, max(smoothstep(0.05, 0.60, vBody.y), smoothstep(0.9, 0.3, vStands)));
        float ends_ = (0.5 + 0.5 * face_.x * sign(vShip.x)) / (1.0 + square(out_ / 7.0)), sides_ = 0.16 * smoothstep(8.0, 12.5, abs(vShip.z)) * (0.35 + 0.65 * max(face_.z * sign(vShip.z), 0.0)), sky_ = smoothstep(58.0, 66.0, abs(vShip.x)) * max(face_.y, 0.0);
        float open_ = mix(1.0, clamp(0.018 + 0.62 * ends_ + sides_ + sky_, 0.0, 1.0), within_) * low_;
        reflectedLight.indirectDiffuse *= open_;
        vec3 warm_ = vec3(1.0, 0.86, 0.62) * max(uLit, 0.75) * within_ * low_ * (0.42 + 0.40 * max(face_.y, 0.0) + 0.16 * abs(face_.z));
        reflectedLight.indirectDiffuse += warm_ * diffuseColor.rgb;
        if (within_ > 0.5) {
          mat3 aboard_ = mat3(uToShip) * mat3(inverse(viewMatrix));
          vec3 way_ = normalize(aboard_ * reflect(-normalize(vViewPosition), normal)), sky_light = getIBLIrradiance(vUpright) / PI;
          float roof_ = abs(vShip.z) > 7.9 && vShip.y < 5.2 ? 5.0 : 8.1, side_ = abs(vShip.z) < 6.0 ? 5.95 : 13.4;
          vec3 far_ = vec3(((way_.x > 0.0 ? 64.0 : -64.0) - vShip.x) / (abs(way_.x) < 1e-3 ? 1e-3 : way_.x), ((way_.y > 0.0 ? roof_ : ${CAR_DECK.toFixed(1)}) - vShip.y) / (abs(way_.y) < 1e-3 ? 1e-3 : way_.y), ((way_.z > 0.0 ? side_ : -side_) - vShip.z) / (abs(way_.z) < 1e-3 ? 1e-3 : way_.z));
          far_ = max(far_, 0.0);
          float reach_ = min(far_.x, min(far_.y, far_.z)), lit_ = max(uLit, 0.75), soft_ = 0.04 + 0.6 * material.roughness;
          vec3 hit_ = vShip + way_ * reach_, seen_ = vec3(0.42, 0.385, 0.31) * lit_ * (0.55 + 0.45 * smoothstep(3.0, 7.5, hit_.y));
          if (reach_ == far_.x) seen_ = sky_light * (way_.y > 0.0 ? 1.0 : 0.45);
          else if (reach_ == far_.y) {
            if (way_.y < 0.0) seen_ = vec3(0.045) * lit_;
            else {
              seen_ *= 0.55 + 0.6 * smoothstep(0.30, 0.42, abs(fract(hit_.x / 2.42) - 0.5));
              float strip_ = min(abs(abs(hit_.z) - 2.95), abs(abs(hit_.z) - 10.4)), run_ = abs(fract(hit_.x / 4.84) - 0.5) * 4.84;
              seen_ += vec3(3.6, 3.1, 2.4) * lit_ * smoothstep(0.10 + soft_, 0.06, strip_) * smoothstep(0.62 + soft_, 0.55, run_);
            }
          } else if (side_ > 10.0) seen_ = mix(seen_, sky_light * 0.6, step(0.28, abs(fract(hit_.x / 2.0) - 0.5) + 0.0) * smoothstep(0.0, 0.1, 0.72 - abs(hit_.y - 6.7)));
          float grazing_ = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 5.0);
          reflectedLight.indirectSpecular = seen_ * mix(material.specularColor, vec3(1.0), grazing_ * (1.0 - material.roughness)) * (1.0 - 0.6 * material.roughness) * mix(0.35, 1.0, low_);
        }`)
      .replace('void main() {', 'float square(float v) { return v * v; }\nvoid main() {')
    if (pane) shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', 'gl_FragColor = vec4(reflectedLight.indirectSpecular + reflectedLight.directSpecular + 0.4 * diffuseColor.rgb, 0.52);')
      .replace('#include <premultiplied_alpha_fragment>', '')
  }
  return material
}

function shadows(count) {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vAt;\nvoid main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vAt;\nvoid main() { vec2 e = smoothstep(vec2(1.0), vec2(0.86, 0.70), abs(vAt)); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.78 * e.x * e.y); }',
  })
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, count)
  return Object.assign(mesh, { frustumCulled: false, renderOrder: -0.6 })
}

function paintFor(random) {
  let left = random()
  return PAINTS.find(([, share]) => (left -= share) < 0) ?? PAINTS[0]
}

/** the model's packed numbers opened out to metres, with room for one entry per car */
function lotOf(mesh, material, count) {
  const { attributes, index } = mesh.geometry, geometry = new THREE.BufferGeometry(), points = new Float32Array(attributes.position.count * 3), p = new THREE.Vector3()
  for (let i = 0; i < attributes.position.count; i++) p.fromBufferAttribute(attributes.position, i).applyMatrix4(mesh.matrixWorld).toArray(points, i * 3)
  geometry.setIndex(index)
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3))
  geometry.setAttribute('normal', attributes.normal)
  geometry.setAttribute('print', attributes.uv)
  geometry.setAttribute('finish', attributes.color)
  for (const [name, size] of [['tint', 3], ['mark', 2]]) geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage))
  const lot = new THREE.InstancedMesh(geometry, material, count), clear = material.transparent
  lot.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return Object.assign(lot, { count: 0, frustumCulled: false, receiveShadow: !clear, castShadow: !clear, renderOrder: clear ? -0.4 : 0 })
}

export function parkCars(cars, worn) {
  const group = new THREE.Group(), coats = { uCoats: { value: null }, uPainted: { value: null } }, body = shine(worn, coats, false), pane = shine(worn, coats, true)
  const at = new THREE.Matrix4(), sprung = new THREE.Matrix4(), tilt = new THREE.Matrix4(), euler = new THREE.Euler(), size = new THREE.Vector3(), eye = new THREE.Vector3(1e4, 0, 0), shade = shadows(cars.all.length)
  let lots = []
  group.add(shade)

  const place = (car, matrix) => car.state === 'overboard' ? matrix.compose(car.p, car.q, size.set(1, 1, 1)).premultiply(cars.back) : car.pose(matrix)

  function stand({ sprung: bodies, standing }, { tint, mark }, i) {
    for (const mesh of [...bodies, ...standing]) {
      const n = mesh.count++, { attributes } = mesh.geometry
      mesh.setMatrixAt(n, standing.includes(mesh) ? at : sprung)
      for (let k = 0; k < 3; k++) attributes.tint.array[n * 3 + k] = tint[i * 3 + k]
      for (let k = 0; k < 2; k++) attributes.mark.array[n * 2 + k] = mark[i * 2 + k]
    }
  }

  return {
    group,
    fill(scene, picture, painted) {
      coats.uCoats.value = picture
      coats.uPainted.value = painted
      scene.updateMatrixWorld(true)
      lots = Object.entries(KINDS).map(([kind, { works, furnished }]) => {
        const mine = cars.all.filter(car => car.kind === kind), tint = new Float32Array(mine.length * 3), mark = new Float32Array(mine.length * 2), colour = new THREE.Color()
        mine.forEach((car, i) => {
          const [paint, , metal] = works && Math.random() < 0.8 ? PAINTS[0] : paintFor(Math.random)
          colour.setHex(paint).multiplyScalar(0.85 + 0.3 * Math.random()).toArray(tint, i * 3)
          mark.set([car.seed, metal], i * 2)
        })
        const part = name => scene.getObjectByName(`${kind}-${name}`), made = (name, material = body) => lotOf(part(name), material, Math.max(mine.length, 1))
        const under = detailed => kind === 'truck' ? [] : [lotOf(new THREE.Mesh(underside(part('near'), part('near-wheels'), detailed)), body, Math.max(mine.length, 1))]
        const levels = [{ sprung: [made('near'), made('near-glass', furnished ? pane : body), ...under(true)], standing: [made('near-wheels')] }, { sprung: [made('mid'), ...under(true)], standing: [made('mid-wheels')] }, { sprung: [made('far'), ...under(false)], standing: [] }], meshes = levels.flatMap(level => [...level.sprung, ...level.standing])
        group.add(...meshes)
        return { mine, levels, meshes, tint, mark }
      })
    },
    seen(camera) { group.worldToLocal(camera.getWorldPosition(eye)) },
    update() {
      let n = 0
      for (const lot of lots) {
        const { mine, levels, meshes } = lot
        for (const mesh of meshes) mesh.count = 0
        mine.forEach((car, i) => {
          if (car.state === 'gone') return
          place(car, at)
          sprung.multiplyMatrices(at, tilt.makeRotationFromEuler(euler.set(car.roll, 0, -car.pitch)).setPosition(0, car.heave, 0))
          const away = size.setFromMatrixPosition(at).distanceTo(eye)
          stand(levels[away < CLOSE ? 0 : away < NEARBY ? 1 : 2], lot, i)
          if (car.state !== 'aboard' || car.tipped || car.hop > 0.3) return
          shade.setMatrixAt(n++, sprung.copy(at).multiply(tilt.makeScale(car.hx + 0.18, 1, car.hz + 0.22).setPosition(0, 0.012, 0)))
        })
        for (const { instanceMatrix, geometry: { attributes: { tint, mark } } } of meshes) instanceMatrix.needsUpdate = tint.needsUpdate = mark.needsUpdate = true
      }
      shade.count = n
      shade.instanceMatrix.needsUpdate = true
    },
  }
}
