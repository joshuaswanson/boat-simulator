import * as THREE from 'three'
import { DENTS_GLSL, dents } from './dents.js'
import { level } from './level.js'
import { MAPPED_NOISE } from './noise.js'
import { ACROSS, UNREFLECTED, createReflection, createRipples, hullMap, railOf } from './ripples.js'
import { chance } from './chance.js'

const WAVES = 256
/** small waves running every way, whose map repeats without a seam: their slopes both ways, and their height */
function chop() {
  const random = chance(77), data = new Float32Array(3 * WAVES * WAVES), waves = Array.from({ length: 46 }, () => {
    const a = 6.283 * random(), k = 2 + 15 * random() ** 1.5, i = Math.round(k * Math.cos(a)), j = Math.round(k * Math.sin(a))
    return { i, j, p: 6.283 * random(), high: 1 / (Math.hypot(i, j) || 1) ** 1.85 }
  }).filter(({ i, j }) => i || j)
  for (let y = 0, o = 0; y < WAVES; y++) for (let x = 0; x < WAVES; x++, o += 3) for (const { i, j, p, high } of waves) {
    const t = 6.283185 * (i * x + j * y) / WAVES + p, c = Math.cos(t), s = Math.sin(t)
    data[o] += -high * i * s
    data[o + 1] += -high * j * s
    data[o + 2] += high * c
  }
  const steep = [0, 1, 2].map(c => { let sum = 0; for (let o = c; o < data.length; o += 3) sum += data[o] ** 2; return Math.sqrt(sum / WAVES ** 2) }), bytes = new Uint8Array(4 * WAVES * WAVES)
  for (let o = 0; o < WAVES * WAVES; o++) for (let c = 0; c < 3; c++) bytes[4 * o + c] = Math.max(0, Math.min(255, 127.5 + 42 * data[3 * o + c] / steep[c]))
  return Object.assign(new THREE.DataTexture(bytes, WAVES, WAVES), { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true })
}

export function createWater({ renderer, scene, tile: TILE, sunward: SUNWARD, ground, sky, bounce, noise, body = [0.072, 0.150, 0.112], dims = [1.55, 0.92, 1.25] }) {
  const ripples = createRipples(renderer, ground, TILE, { cell: 0.16, wakes: true }), reflection = createReflection(renderer, scene)
  const uniforms = {
    uLevel: level, uGround: { value: ground }, uChop: { value: chop() }, uNoise: { value: noise }, uSkyMap: { value: sky }, uBounceMap: { value: bounce }, uSim: { value: null }, uCorner: { value: ripples.corner }, uHere: { value: new THREE.Vector2() }, uMirror: { value: reflection.target.texture }, uSeen: { value: reflection.seen }, uTime: { value: 0 },
    ...dents, uHull: { value: null }, uToBoat: { value: new THREE.Matrix4() }, uHullBox: { value: new THREE.Vector3() }, uApart: { value: 0 }, uSwamped: { value: false }, uSunward: { value: SUNWARD },
  }
  let overRail = () => false
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide })
  material.customProgramCacheKey = () => `town water ${TILE}`
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vPlace;
        uniform float uLevel, uApart, uTime;
        uniform sampler2D uGround, uChop, uSkyMap, uBounceMap, uSim, uMirror, uHull;
        uniform vec2 uCorner, uHere;
        uniform mat4 uSeen, uToBoat;
        ${DENTS_GLSL}
        uniform bool uSwamped;
        uniform vec3 uHullBox, uSunward;
        ${MAPPED_NOISE}
        float shiny_, frothy_, daylight_, warm_;
        vec3 mirror_;
        vec2 waves_(vec2 at, float size, vec2 drift) { return (texture2D(uChop, at / size + drift * uTime).xy - 0.5) * 6.07; }`)
      .replace('#include <color_fragment>', /* glsl */`
        vec3 inBoat = (uToBoat * vec4(vPlace, 1.0)).xyz;
        inBoat.xz = undented_(inBoat.xz);
        vec2 onHull = vec2(inBoat.x / uHullBox.x, (inBoat.y - uHullBox.y) / (uHullBox.z - uHullBox.y));
        if (!uSwamped && onHull.x > 0.0 && onHull.x < 1.0 && onHull.y > -0.2 && onHull.y < 1.0 && abs(abs(inBoat.z) - uApart) < texture2D(uHull, vec2(onHull.x, max(onHull.y, 0.0))).r - 0.012) discard;
        vec2 land = vPlace.xz + uHere, spot = land / ${TILE}.0;
        vec4 bed = texture2D(uGround, spot);
        float away = distance(vPlace, cameraPosition), deep = max(uLevel - bed.r, 0.0), broad = smoothstep(4.0, 15.0, bed.b);
        vec2 simAt = (land - uCorner) / ${ripples.span.toFixed(2)}, rim = min(simAt, 1.0 - simAt);
        float inside = smoothstep(0.0, 0.05, min(rim.x, rim.y));
        vec4 sim = vec4(0.0);
        vec2 slope = vec2(0.0), raised = vec2(0.0);
        if (inside > 0.0) {
          const float e = 1.0 / ${ACROSS}.0;
          sim = texture2D(uSim, simAt) * inside;
          slope = vec2(texture2D(uSim, simAt + vec2(e, 0.0)).r - texture2D(uSim, simAt - vec2(e, 0.0)).r, texture2D(uSim, simAt + vec2(0.0, e)).r - texture2D(uSim, simAt - vec2(0.0, e)).r) * inside / ${(2 * ripples.cell).toFixed(2)};
        }
        raised = slope;
        float gusts = smoothstep(0.30, 0.72, cloudy_(land * 0.030 + uTime * vec2(0.024, -0.017)));
        vec2 stir = waves_(land, 5.2, vec2(0.031, -0.023)) + 0.8 * waves_(land.yx + 3.7, 2.1, vec2(-0.052, 0.061)).yx + 0.55 * waves_(land + 9.0, 13.0, vec2(-0.016, 0.019)) + 0.45 * waves_(land.yx, 0.83, vec2(0.11, 0.09)).yx * (1.0 - smoothstep(8.0, 30.0, away));
        slope += stir * mix(0.013 + 0.011 * gusts, 0.040 + 0.030 * gusts, broad) * mix(1.0, 0.6, smoothstep(20.0, 160.0, away)) * smoothstep(0.02, 0.3, deep);
        slope /= 1.0 + 0.9 * length(slope);
        float blurred_ = smoothstep(90.0, 420.0, away);
        slope *= 1.0 - 0.90 * blurred_;
        stir *= 1.0 - 0.80 * blurred_;
        vec3 lies = normalize(vec3(-slope.x, 1.0, -slope.y)), toEye = normalize(cameraPosition - vPlace);
        float facing = max(dot(lies, toEye), 0.0);
        shiny_ = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        mirror_ = vec3(0.0);
        float farOff = mix(5.0, 24.0, broad), rough_ = mix(0.010, 0.022, broad);
        for (int i = 0; i < 8; i++) {
          float share = (float(i) + 0.5) / 4.0 - 1.0;
          vec2 other = slope * (1.0 + 0.30 * share) + rough_ * share * vec2(stir.y, -stir.x) + rough_ * share * normalize(toEye.xz);
          vec3 goes = reflect(-toEye, normalize(vec3(-other.x, 1.0, -other.y)));
          goes.y = max(goes.y, 0.015);
          vec4 mirrored = uSeen * vec4(vPlace + goes * farOff, 1.0);
          mirror_ += min(texture2D(uMirror, mirrored.xy / mirrored.w).rgb, vec3(9.0)) / 8.0;
        }
        daylight_ = texture2D(uSkyMap, spot).r;
        warm_ = texture2D(uBounceMap, spot).r * 0.5;

        float through = deep * (1.0 + 0.75 / max(toEye.y, 0.25));
        vec3 left = exp(-vec3(${dims.map(v => v.toFixed(3)).join(', ')}) * through), mud = vec3(0.105, 0.098, 0.062) * (0.65 + 0.7 * cloudy_(land * 0.8)), stones = vec3(0.115, 0.112, 0.105) * (0.7 + 0.6 * smooth_(land * 1.7));
        vec3 bottom = mix(mud, stones, step(0.5, bed.r));
        float cloudyWater = 0.82 + 0.30 * smooth_(land * 0.11 + 4.0) + 0.12 * sim.r * 4.0;
        diffuseColor.rgb = bottom * left + vec3(${body.map(v => v.toFixed(3)).join(', ')}) * cloudyWater * (1.0 - left);
        diffuseColor.rgb *= clamp(1.0 - 1.9 * dot(raised, normalize(uSunward.xz)) + 0.9 * sim.r, 0.62, 1.45);
        float bubbles = smooth_(land * 31.0) * 0.5 + smooth_(land * 74.0) * 0.5;
        float lace = 1.0 - abs(2.0 * smooth_(land * 2.7 + 1.3 * smooth_(land * 1.3)) - 1.0), aired = smoothstep(0.02, 0.45, sim.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.33, 0.27), 0.62 * aired);
        frothy_ = smoothstep(0.38, 0.95, sim.a * 0.95 + (bubbles - 0.55) * 0.95 + (lace - 0.45) * 0.60) * smoothstep(0.02, 0.18, sim.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.66, 0.62) * (0.75 + 0.5 * bubbles), 0.82 * frothy_);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(mat3(viewMatrix) * normalize(mix(lies, vec3(0.0, 1.0, 0.0), 0.4 * frothy_))), nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance *= daylight_ * (0.45 + 0.55 * daylight_) * vec3(1.25, 1.0, 0.70);\nirradiance = vec3(1.0, 0.86, 0.70) * (warm_ * 7.0 + 0.08);')
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 lit_ = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float reaches_ = smoothstep(0.1, 0.9, dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 1e-4)), dazzle_ = max(dot(reflect(-toEye, lies), uSunward), 0.0);
        mirror_ += reaches_ * vec3(1.0, 0.88, 0.70) * (2.0 * pow(dazzle_, 300.0) + 12.0 * pow(dazzle_, 3200.0));
        outgoingLight = lit_ * (1.0 - shiny_) + mirror_ * min(shiny_ * mix(1.0, 0.25, frothy_), 1.0) * vec3(0.94, 0.98, 0.96);
        if (!gl_FrontFacing) {
          float above_ = smoothstep(0.50, 0.80, -toEye.y + 0.9 * dot(slope, toEye.xz));
          outgoingLight = mix(vec3(${body.map(v => (0.8 * v).toFixed(3)).join(', ')}), vec3(0.42, 0.62, 0.54), above_ * daylight_) * (0.75 + 0.6 * smooth_(land * 0.9));
        }
        #include <opaque_fragment>`)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500).rotateX(-Math.PI / 2), material)
  Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
  mesh.layers.set(UNREFLECTED)
  return {
    mesh, ripples, material,
    fit(hull, shape) {
      uniforms.uHull.value?.dispose()
      uniforms.uHull.value = hullMap(hull)
      overRail = railOf(hull, shape)
      uniforms.uHullBox.value.set(hull.length, hull.bottom, hull.top)
      uniforms.uApart.value = shape.apart
      ripples.fit(shape)
    },
    update(dt, here, boat, toBoat) {
      uniforms.uTime.value += dt
      uniforms.uHere.value.set(here.x % (TILE * 64), here.y % (TILE * 64))
      uniforms.uToBoat.value.copy(toBoat)
      uniforms.uSwamped.value = overRail(toBoat)
      ripples.update(dt, uniforms.uHere.value, boat)
      uniforms.uSim.value = ripples.map
    },
    reflect(camera, share = 0.6) {
      mesh.visible = false
      reflection.draw(camera, share)
      mesh.visible = true
    },
  }
}
