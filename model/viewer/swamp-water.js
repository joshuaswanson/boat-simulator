import * as THREE from 'three'
import { TILE, level } from './swamp-land.js'
import { NOISE_GLSL } from './swamp-sky.js'

const ACROSS = 512, CELL = 0.1, SPAN = ACROSS * CELL, STEP = 1 / 60
export const UNREFLECTED = 1

function fullScreen(fragmentShader, uniforms) {
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader }))
  mesh.frustumCulled = false
  scene.add(mesh)
  return { uniforms, render: renderer => renderer.render(scene, eye) }
}

/** ripples about the boat: height, its speed, how far weed has been pushed aside, and froth */
function createRipples(renderer, ground) {
  const target = () => new THREE.WebGLRenderTarget(ACROSS, ACROSS, { type: THREE.FloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })
  let now = target(), next = target(), owed = 0
  const corner = new THREE.Vector2(NaN, NaN), wanted = new THREE.Vector2(), plops = Array.from({ length: 4 }, () => new THREE.Vector4())
  const pass = fullScreen(/* glsl */`
    uniform sampler2D uWas, uGround;
    uniform sampler2D uBody;
    uniform vec2 uShift, uCorner, uBoat;
    uniform vec4 uSpan;
    uniform vec4 uWay, uPlops[4];
    uniform float uTime, uLevel;
    varying vec2 vUv;
    ${NOISE_GLSL}
    vec4 was(vec2 at) { vec2 p = at + uShift; return p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 ? vec4(0.0) : texture2D(uWas, p); }
    void main() {
      const float e = 1.0 / ${ACROSS}.0;
      vec4 c = was(vUv), l = was(vUv - vec2(e, 0.0)), r = was(vUv + vec2(e, 0.0)), d = was(vUv - vec2(0.0, e)), u = was(vUv + vec2(0.0, e));
      vec2 land = uCorner + vUv * ${SPAN.toFixed(1)}, off = land - uBoat, at = vec2(off.x * uWay.x - off.y * uWay.y, off.x * uWay.y + off.y * uWay.x);
      vec4 bed = texture2D(uGround, land / ${TILE}.0);
      bed.r -= uLevel;
      float open = (1.0 - smoothstep(0.35, 0.75, bed.g)) * (1.0 - smoothstep(-0.10, 0.02, bed.r));
      float v = c.g + (l.r + r.r + d.r + u.r - 4.0 * c.r) * ${(2.1 ** 2 / CELL ** 2 * STEP).toFixed(4)}, pace = uWay.z, blown = uWay.w;
      v = v * 0.9935 + (l.g + r.g + d.g + u.g - 4.0 * c.g) * 0.045;
      float h = c.r + v * ${STEP.toFixed(6)};
      h *= 0.9990;
      float along = (at.x - uSpan.x) / uSpan.y, lies = step(0.0, along) * step(along, 1.0), body = texture2D(uBody, vec2(clamp(along, 0.0, 1.0), 0.5)).r, off_ = abs(abs(at.y) - uSpan.w) - body;
      float hull = lies * smoothstep(0.0, 0.03, body) * (1.0 - smoothstep(-0.30 * min(body, 1.1), 0.0, off_)), sunk = -0.09 * min(uSpan.z, 1.8) * mix(1.0, 0.55, smoothstep(4.0, 12.0, pace));
      h = mix(h, sunk, 0.42 * hull);
      v = mix(v, 0.0, 0.30 * hull);
      float astern = uSpan.x - at.x, broad = uSpan.z + uSpan.w, spread = 0.78 * broad + 0.16 * astern, behind = smoothstep(0.0, 0.5, astern) * (1.0 - smoothstep(2.0, 9.0, astern)) * (1.0 - smoothstep(0.4, 1.0, abs(at.y) / spread));
      vec2 gusts = vec2(at.x * 1.25 + uTime * 6.5, at.y * 1.9);
      v += behind * blown * 0.20 * (smooth_(gusts) + 0.5 * smooth_(gusts * 2.1 + 7.0) - 0.75);
      for (int i = 0; i < 4; i++) { float far = distance(land, uPlops[i].xy); v -= uPlops[i].z * exp(-far * far / (uPlops[i].w * uPlops[i].w)); }
      h *= open; v *= open;
      vec2 rim = min(vUv, 1.0 - vUv);
      float edge = smoothstep(0.0, 0.06, min(rim.x, rim.y));
      h *= mix(0.94, 1.0, edge); v *= mix(0.94, 1.0, edge);
      float near = (l.b + r.b + d.b + u.b) * 0.25, brushed = smoothstep(-0.12, 0.0, along) * (1.0 - smoothstep(1.0, 1.10, along)) * (1.0 - smoothstep(-0.05, 0.38 + 0.03 * pace, off_));
      float clear = max(mix(c.b, near, 0.06) * 0.99985, max(brushed, 0.98 * smoothstep(0.35, 0.7, behind * blown)));
      float edges = lies * smoothstep(-0.28, -0.08, off_) * (1.0 - smoothstep(0.06, 0.40, off_)) * (1.0 - smoothstep(0.80, 0.93, along)) * smoothstep(2.5, 9.0, pace);
      float froth = mix(c.a, (l.a + r.a + d.a + u.a) * 0.25, 0.22) * 0.984 + (edges * 0.065 + behind * 0.040 * smoothstep(2.0, 9.0, pace) + behind * blown * 0.012) * hash_(floor(land * 9.0) + floor(uTime * 30.0));
      gl_FragColor = vec4(clamp(h, -0.4, 0.4), clamp(v, -4.0, 4.0), clear, min(froth, 1.0) * open);
    }`, { uLevel: level, uWas: { value: null }, uGround: { value: ground }, uShift: { value: new THREE.Vector2() }, uCorner: { value: corner }, uBody: { value: null }, uSpan: { value: new THREE.Vector4() }, uBoat: { value: new THREE.Vector2() }, uWay: { value: new THREE.Vector4() }, uPlops: { value: plops }, uTime: { value: 0 } })
  let k = 0
  return {
    corner, get map() { return now.texture },
    fit({ stern, length, wide, apart, body }) {
      pass.uniforms.uBody.value?.dispose()
      pass.uniforms.uBody.value = linear(new THREE.DataTexture(Float32Array.from(body), body.length, 1, THREE.RedFormat, THREE.FloatType))
      pass.uniforms.uSpan.value.set(stern, length, wide, apart)
    },
    plop(x, z, strength, wide) { plops[k++ % 4].set(x, z, strength, wide) },
    update(dt, here, boat) {
      owed = Math.min(owed + dt, 4 * STEP)
      while (owed >= STEP) {
        owed -= STEP
        wanted.set(Math.floor((here.x - SPAN / 2) / CELL) * CELL, Math.floor((here.y - SPAN / 2) / CELL) * CELL)
        pass.uniforms.uShift.value.set(Number.isNaN(corner.x) ? 0 : (wanted.x - corner.x) / SPAN, Number.isNaN(corner.y) ? 0 : (wanted.y - corner.y) / SPAN)
        corner.copy(wanted)
        pass.uniforms.uBoat.value.copy(here)
        pass.uniforms.uWay.value.set(Math.cos(boat.heading), Math.sin(boat.heading), boat.pace, boat.blown)
        pass.uniforms.uTime.value = (pass.uniforms.uTime.value + STEP) % 97
        pass.uniforms.uWas.value = now.texture
        renderer.setRenderTarget(next)
        pass.render(renderer)
        ;[now, next] = [next, now]
        for (const plop of plops) plop.z = 0
      }
      renderer.setRenderTarget(null)
    },
  }
}

function createReflection(renderer, scene) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }), eye = new THREE.PerspectiveCamera(), seen = new THREE.Matrix4(), from = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(), turned = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4(), size = new THREE.Vector2()
  eye.layers.set(0)
  return {
    target, seen,
    draw(camera, share) {
      renderer.getDrawingBufferSize(size).multiplyScalar(share).floor()
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y)
      from.setFromMatrixPosition(camera.matrixWorld)
      turned.extractRotation(camera.matrixWorld)
      at.set(0, 0, -1).applyMatrix4(turned).add(from)
      up.set(0, 1, 0).applyMatrix4(turned)
      eye.position.set(from.x, -from.y, from.z)
      eye.up.set(up.x, -up.y, up.z).negate()
      eye.lookAt(at.x, -at.y, at.z)
      eye.far = camera.far
      eye.updateMatrixWorld()
      eye.projectionMatrix.copy(camera.projectionMatrix)
      seen.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse)
      plane.set(up.set(0, 1, 0), 0.02).applyMatrix4(eye.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const e = eye.projectionMatrix.elements
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
      clip.multiplyScalar(2 / clip.dot(q))
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      const shadows = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.clear()
      renderer.render(scene, eye)
      renderer.setRenderTarget(null)
      renderer.shadowMap.autoUpdate = shadows
    },
  }
}

const linear = map => Object.assign(map, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true })
/** how wide the boat is at each place along it and height above its keel, so that no water shows inside */
function hullMap({ half, columns, rows }) {
  return linear(new THREE.DataTexture(Float32Array.from(half), columns, rows, THREE.RedFormat, THREE.FloatType))
}

export function createWater({ renderer, scene, ground, litter, ripple, sunward }) {
  const ripples = createRipples(renderer, ground), reflection = createReflection(renderer, scene), floats = renderer.extensions.has('OES_texture_float_linear')
  const uniforms = {
    uCarried: { value: new THREE.Vector2() }, uLevel: level, uGround: { value: ground }, uLitter: { value: litter }, uRipple: { value: ripple }, uSim: { value: null }, uCorner: { value: ripples.corner }, uHere: { value: new THREE.Vector2() }, uMirror: { value: reflection.target.texture }, uSeen: { value: reflection.seen }, uTime: { value: 0 },
    uHull: { value: null }, uToBoat: { value: new THREE.Matrix4() }, uHullBox: { value: new THREE.Vector3() }, uApart: { value: 0 }, uSunward: { value: sunward },
  }
  const material = new THREE.MeshStandardMaterial({ roughness: 0.6, envMapIntensity: 1, side: THREE.DoubleSide })
  material.customProgramCacheKey = () => 'swamp water'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;').replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vPlace;
        uniform float uLevel;
        uniform sampler2D uGround, uLitter, uRipple, uSim, uMirror, uHull;
        uniform vec2 uCorner, uHere;
        uniform mat4 uSeen, uToBoat;
        uniform vec3 uHullBox;
        uniform float uApart;
        uniform vec3 uSunward;
        uniform float uTime;
        uniform vec2 uCarried;
        ${NOISE_GLSL}
        float weedy_, frothy_, near_, slimy_, oily_;
        vec3 rainbow_;
        vec3 mirror_;
        float shiny_;
        vec2 speck_(vec2 p) { return vec2(hash_(p), hash_(p + 41.7)); }
        /** little round leaves lying side by side: distance to the nearest one's rim, and which one it is */
        vec3 leaflets_(vec2 p) {
          vec2 cell = floor(p); vec3 best = vec3(9.0, 0.0, 0.0);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 id = cell + vec2(i, j), at = id + 0.18 + 0.64 * speck_(id) - p;
            float turn = 6.283 * hash_(id + 9.1), lengthways = dot(at, vec2(cos(turn), sin(turn))), wide = dot(at, vec2(-sin(turn), cos(turn))), far = length(vec2(lengthways * 0.80, wide)) / (0.42 + 0.20 * hash_(id + 3.3));
            if (far < best.x) best = vec3(far, hash_(id + 17.0), lengthways);
          }
          return best;
        }`)
      .replace('#include <color_fragment>', /* glsl */`
        vec3 inBoat = (uToBoat * vec4(vPlace, 1.0)).xyz;
        vec2 onHull = vec2(inBoat.x / uHullBox.x, (inBoat.y - uHullBox.y) / (uHullBox.z - uHullBox.y));
        if (onHull.x > 0.0 && onHull.x < 1.0 && onHull.y > -0.2 && onHull.y < 1.0 && abs(abs(inBoat.z) - uApart) < texture2D(uHull, vec2(onHull.x, max(onHull.y, 0.0))).r - 0.012) discard;
        vec2 land = vPlace.xz + uHere, loose = land - uCarried;
        vec4 bed = texture2D(uGround, land / ${TILE}.0);
      bed.r -= uLevel;
        float away = distance(vPlace, cameraPosition), deep = max(-bed.r, 0.0), fresh = 1.0 - smoothstep(4.0, 34.0, away);
        near_ = 1.0 - smoothstep(3.0, 11.0, away);
        vec2 simAt = (land - uCorner) / ${SPAN.toFixed(1)}, rim = min(simAt, 1.0 - simAt);
        float inside = smoothstep(0.0, 0.05, min(rim.x, rim.y));
        vec4 sim = vec4(0.0);
        vec2 slope = vec2(0.0);
        if (inside > 0.0) {
          const float e = 1.0 / ${ACROSS}.0;
          sim = texture2D(uSim, simAt) * inside;
          slope = vec2(texture2D(uSim, simAt + vec2(e, 0.0)).r - texture2D(uSim, simAt - vec2(e, 0.0)).r, texture2D(uSim, simAt + vec2(0.0, e)).r - texture2D(uSim, simAt - vec2(0.0, e)).r) * inside / ${(2 * CELL).toFixed(2)};
        }
        float paws = smoothstep(0.40, 0.72, cloudy_(land * 0.045 + uTime * vec2(0.020, -0.013))) * smoothstep(1.15, 0.45, bed.a);
        vec2 stir = (texture2D(uRipple, loose * 0.33 + uTime * vec2(0.021, -0.017)).xy + texture2D(uRipple, loose * 0.71 - uTime * vec2(0.031, 0.026)).yx - 1.003) + 0.5 * (texture2D(uRipple, land * 0.06 + uTime * 0.004).xy - 0.5015);

        float patchy = smooth_(land * 2.3) * 0.45 + smooth_(land * 7.0) * 0.30 + smooth_(land * 23.0) * 0.25, cover = clamp(bed.b * 1.25 - 1.15 * sim.b, 0.0, 1.0);
        vec3 weedHue = vec3(0.158, 0.205, 0.042);
        float weedBump = 0.5;
        float torn = smooth_(land * vec2(0.55, 0.80) + 4.0 * smooth_(land * 0.21)), wrack = smooth_(land * 5.3 + 3.0 * smooth_(land * 1.1));
        cover *= smoothstep(0.12, 0.42, torn + 0.5 * bed.b * bed.b);
        weedy_ = smoothstep(0.0, 0.16, cover - patchy * 0.92);
        float strays = smoothstep(0.02, 0.5, bed.b + 0.10 * smoothstep(0.7, 1.2, bed.a));
        if (away < 16.0) {
          vec3 leaf = leaflets_(land * 92.0);
          float fine = 1.0 - smoothstep(0.35, 1.1, fwidth(land.x * 92.0) + fwidth(land.y * 92.0)), on = step(patchy * 0.92 - 0.10 + 0.28 * leaf.y, cover) + step(0.965, leaf.y) * strays, body = (1.0 - smoothstep(0.88, 1.06, leaf.x)) * min(on, 1.0);
          weedy_ = mix(weedy_, body, fine);
          weedBump = mix(0.5, 1.0 - leaf.x * leaf.x * 0.6, fine);
          weedHue = mix(weedHue, mix(vec3(0.112, 0.158, 0.028), vec3(0.235, 0.280, 0.070), leaf.y) * (0.62 + 0.55 * weedBump), fine);
        }
        weedHue *= (0.62 + 0.42 * smooth_(land * 0.8) + 0.38 * wrack) * (0.72 + 0.56 * smooth_(land * 41.0));
        weedHue = mix(weedHue, vec3(0.055, 0.042, 0.020), 0.75 * smoothstep(0.70, 0.86, wrack * 0.7 + 0.3 * smooth_(land * 17.0)));
        weedHue = mix(weedHue, vec3(0.20, 0.15, 0.045), 0.45 * smoothstep(0.62, 0.85, smooth_(land * 1.7 + 30.0)));

        slimy_ = oily_ = 0.0;
        rainbow_ = vec3(0.0);
        vec3 slimeHue = vec3(0.0);
        vec2 slumps = vec2(0.0);
        float shore = smoothstep(0.30, 0.75, bed.a), parted = 1.0 - smoothstep(0.15, 0.6, sim.b);
        if (away < 60.0) {
          vec2 wrung = land + 0.9 * vec2(smooth_(land * 0.9), smooth_(land * 0.9 + 31.0));
          float lump = smooth_(wrung * 3.1) * 0.6 + smooth_(wrung * 8.7) * 0.4, spread_ = cloudy_(land * 0.21 + 60.0) + 0.16 * shore - 0.10 + 0.10 * lump;
          slimy_ = smoothstep(0.560, 0.600, spread_) * shore * parted * (1.0 - 0.8 * smoothstep(0.5, 1.0, weedy_));
          float strands = pow(1.0 - abs(2.0 * smooth_(vec2(wrung.x * 13.0 + 9.0 * smooth_(wrung * 4.6), wrung.y * 27.0 + 13.0 * smooth_(wrung * 5.2 + 7.0))) - 1.0), 2.0) * (1.0 - smoothstep(6.0, 22.0, away));
          slimeHue = mix(mix(vec3(0.060, 0.066, 0.012), vec3(0.205, 0.215, 0.030), lump), vec3(0.100, 0.058, 0.018), 0.85 * smoothstep(0.52, 0.76, smooth_(land * 1.3 + 90.0))) * (0.80 + 0.40 * strands) * (0.70 + 0.60 * smooth_(land * 47.0));
          if (slimy_ > 0.0 && away < 18.0) {
            const float d = 0.02;
            slumps = vec2(smooth_((wrung + vec2(d, 0.0)) * 8.7) - smooth_((wrung - vec2(d, 0.0)) * 8.7), smooth_((wrung + vec2(0.0, d)) * 8.7) - smooth_((wrung - vec2(0.0, d)) * 8.7)) * 0.35;
            vec3 blister = leaflets_(land * 19.0);
            float swells = step(0.72, blister.y) * (1.0 - smoothstep(0.55, 0.75, blister.x)) * (1.0 - smoothstep(5.0, 12.0, away));
            slimeHue = mix(slimeHue, slimeHue * 0.55 + vec3(0.085, 0.080, 0.030), swells * (0.35 + 0.65 * smoothstep(0.25, 0.6, blister.x)));
          }
          float films = cloudy_(loose * 0.17 + 140.0);
          oily_ = smoothstep(0.50, 0.62, films) * parted * (1.0 - weedy_) * (1.0 - slimy_);
          float thick = 2.2 * films + 1.5 * cloudy_(loose * 0.75 + 2.5 * smooth_(loose * 0.4) + 11.0);
          rainbow_ = 0.5 + 0.5 * cos(6.283 * (thick * vec3(1.0, 1.21, 1.46) * 1.7 + vec3(0.0, 0.10, 0.22)));
        }
        weedy_ = max(weedy_, slimy_);
        slope = slope * mix(1.0, 0.35, weedy_) + slimy_ * slumps + stir * (0.018 + 0.15 * paws) * (1.0 - 0.9 * weedy_);
        slope /= 1.0 + 1.1 * length(slope);
        vec3 lies = normalize(vec3(-slope.x, 1.0, -slope.y)), toEye = normalize(cameraPosition - vPlace);
        float facing = max(dot(lies, toEye), 0.0);
        shiny_ = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
        vec4 mirrored = uSeen * vec4(vPlace + vec3(-slope.x, 0.0, -slope.y) * min(away, 14.0) * 0.55, 1.0);
        mirror_ = texture2D(uMirror, mirrored.xy / mirrored.w).rgb;
        mirror_ = min(mirror_, vec3(9.0));

        float through = deep * (1.0 + 0.75 / max(toEye.y, 0.25));
        vec3 bottom = texture2D(uLitter, (land - toEye.xz / max(toEye.y, 0.3) * deep * 0.7) / 2.2).rgb * 0.75, left = exp(-vec3(1.7, 3.1, 6.4) * through);
        diffuseColor.rgb = bottom * left + vec3(0.040, 0.027, 0.0095) * (1.0 - left);
        frothy_ = 0.0;
        float bubbles = smooth_(land * 31.0) * 0.5 + smooth_(land * 74.0) * 0.5;
        frothy_ = smoothstep(0.30, 0.85, sim.a * 1.15 + (bubbles - 0.62) * 0.9) * smoothstep(0.02, 0.12, sim.a);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, weedHue, weedy_), slimeHue, slimy_);
        if (away < 60.0) {
          float rafts = cloudy_(loose * vec2(0.42, 0.55) + 1.4 * smooth_(loose * 0.5) + 200.0) * 0.75 + 0.25 * smooth_(loose * 3.7);
          vec3 cells = leaflets_(loose * 34.0);
          float scummy = smoothstep(0.590, 0.622, rafts + 0.075 * (smooth_(loose * 15.0) - 0.5) + 0.10 * (cells.y - 0.5) * (1.0 - smoothstep(4.0, 14.0, away))) * parted;
          float close = 1.0 - smoothstep(0.3, 1.0, fwidth(loose.x * 34.0) + fwidth(loose.y * 34.0)), froth = mix(0.72, 0.45 + 0.75 * (1.0 - cells.x * cells.x) * (0.6 + 0.6 * cells.y), close);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.255, 0.200, 0.095), vec3(0.120, 0.080, 0.030), smooth_(loose * 1.9)) * froth, 0.92 * scummy);
          weedy_ = max(weedy_, scummy);
          slimy_ *= 1.0 - scummy;
          oily_ *= 1.0 - scummy;
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.355, 0.265) * (0.75 + 0.5 * bubbles), 0.82 * frothy_);
        float drifting = 0.0;
        if (away < 26.0) {
          vec2 plot = loose * 1.7, id = floor(plot), about = fract(plot) - 0.25 - 0.5 * speck_(id);
          float turn = 6.283 * hash_(id + 5.0), lengthways = dot(about, vec2(cos(turn), sin(turn))), wide = dot(about, vec2(-sin(turn), cos(turn)));
          drifting = step(0.80 - 0.25 * smoothstep(0.7, 1.1, bed.a), hash_(id + 2.2)) * step(abs(wide), 0.030 * (1.0 - pow(abs(lengthways) / 0.085, 2.0))) * step(abs(lengthways), 0.085) * (1.0 - sim.b);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.20, 0.10, 0.030), vec3(0.30, 0.22, 0.050), hash_(id + 8.0)), drifting);
        }
        weedy_ = max(max(weedy_, drifting), 0.8 * frothy_);`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(mat3(viewMatrix) * normalize(mix(lies, vec3(0.0, 1.0, 0.0), 0.4 * weedy_))), nonPerturbedNormal = normal;')
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 lit_ = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
        float reaches_ = smoothstep(0.1, 0.9, dot(reflectedLight.directDiffuse, vec3(1.0)) / max(dot(diffuseColor.rgb, vec3(1.0)), 1e-4)), dazzle_ = max(dot(reflect(-toEye, lies), uSunward), 0.0);
        mirror_ += reaches_ * vec3(1.0, 0.82, 0.55) * (3.0 * pow(dazzle_, 260.0) + 9.0 * pow(dazzle_, 2600.0));
        float shows = min((shiny_ + 0.055 * oily_ + 0.020 * slimy_) * mix(mix(1.0, 0.18, weedy_), 0.42, slimy_), 1.0);
        mirror_ *= mix(vec3(1.0), 0.45 + 1.15 * rainbow_, 0.5 * oily_);
        outgoingLight = lit_ * (1.0 - shows) + mirror_ * shows * vec3(0.96, 0.95, 0.92) + reflectedLight.directSpecular * 0.25 * weedy_;
        if (!gl_FrontFacing) {
          float above_ = smoothstep(0.50, 0.80, -toEye.y + 0.9 * dot(slope, toEye.xz));
          outgoingLight = mix(vec3(0.030, 0.014, 0.003), vec3(0.62, 0.36, 0.11), above_) * (0.75 + 0.6 * smooth_(land * 0.9)) * mix(vec3(1.0), vec3(0.16, 0.20, 0.05), weedy_);
        }
        #include <opaque_fragment>`)
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1100, 1100).rotateX(-Math.PI / 2), material)
  Object.assign(mesh, { receiveShadow: true, frustumCulled: false })
  mesh.layers.set(UNREFLECTED)
  return {
    mesh, ripples, floats,
    fit(hull, shape) {
      uniforms.uHull.value?.dispose()
      uniforms.uHull.value = hullMap(hull)
      uniforms.uHullBox.value.set(hull.length, hull.bottom, hull.top)
      uniforms.uApart.value = shape.apart
      ripples.fit(shape)
    },
    update(dt, here, boat, toBoat) {
      uniforms.uTime.value += dt
      uniforms.uHere.value.set(here.x % (TILE * 64), here.y % (TILE * 64))
      uniforms.uToBoat.value.copy(toBoat)
      ripples.update(dt, uniforms.uHere.value, boat)
      uniforms.uSim.value = ripples.map
    },
    /** the water about the boat has moved over the land by so much */
    carry(by) {
      uniforms.uCarried.value.add(by)
    },
    reflect(camera, share = 0.6) {
      mesh.visible = false
      reflection.draw(camera, share)
      mesh.visible = true
    },
  }
}
