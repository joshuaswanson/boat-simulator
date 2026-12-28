import * as THREE from 'three'

const TAU = 2 * Math.PI

function sabre(g, lean) {
  g.save()
  g.rotate(lean)
  g.beginPath()
  g.moveTo(-18, 215)
  g.quadraticCurveTo(-46, -60, 22, -330)
  g.quadraticCurveTo(12, -70, 20, 215)
  g.closePath()
  g.fill()
  g.lineWidth = 17
  g.beginPath()
  g.arc(16, 262, 47, -1.75, 1.7)
  g.stroke()
  g.fillRect(-52, 205, 108, 19)
  g.fillRect(-14, 215, 29, 100)
  g.beginPath()
  g.arc(0, 324, 23, 0, TAU)
  g.fill()
  g.restore()
}

export function skullAndSabres(g, ink, ground) {
  const carve = () => { if (!ground) g.globalCompositeOperation = 'destination-out' }
  g.fillStyle = g.strokeStyle = ink
  g.save()
  g.translate(0, 50)
  sabre(g, 0.87)
  g.scale(-1, 1)
  sabre(g, 0.87)
  g.restore()
  g.save()
  g.translate(0, -70)
  g.lineJoin = 'round'
  const head = () => {
    g.beginPath()
    g.moveTo(0, -205)
    g.bezierCurveTo(128, -207, 186, -112, 170, -16)
    g.bezierCurveTo(165, 24, 158, 40, 148, 66)
    g.bezierCurveTo(134, 90, 100, 92, 92, 112)
    g.lineTo(86, 176)
    g.quadraticCurveTo(0, 200, -86, 176)
    g.lineTo(-92, 112)
    g.bezierCurveTo(-100, 92, -134, 90, -148, 66)
    g.bezierCurveTo(-158, 40, -165, 24, -170, -16)
    g.bezierCurveTo(-186, -112, -128, -207, 0, -205)
    g.closePath()
  }
  head()
  carve()
  g.strokeStyle = ground ?? ink
  g.lineWidth = 30
  g.stroke()
  g.globalCompositeOperation = 'source-over'
  g.fill()
  carve()
  g.fillStyle = ground ?? ink
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(side * 26, 4)
    g.bezierCurveTo(side * 34, -46, side * 100, -58, side * 126, -28)
    g.bezierCurveTo(side * 146, 12, side * 112, 62, side * 74, 58)
    g.bezierCurveTo(side * 44, 54, side * 22, 38, side * 26, 4)
    g.fill()
    g.beginPath()
    g.moveTo(side * 4, 56)
    g.quadraticCurveTo(side * 34, 88, side * 22, 108)
    g.quadraticCurveTo(side * 10, 112, side * 4, 98)
    g.fill()
  }
  g.lineWidth = 7
  for (let k = -3; k <= 3; k++) {
    g.beginPath()
    g.moveTo(k * 23, 126 - Math.abs(k) * 1.5)
    g.lineTo(k * 22, 186 - k * k * 1.6)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(-80, 154)
  g.quadraticCurveTo(0, 170, 80, 154)
  g.stroke()
  g.restore()
}

export function paint(wide, tall, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: wide, height: tall })
  draw(canvas.getContext('2d'))
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, anisotropy: 8 })
}

const LONG = 3.6, TALL = 2.4
export function createFlag(place, time) {
  const cloth = paint(960, 640, g => {
    g.fillStyle = '#100f0f'
    g.fillRect(0, 0, 960, 640)
    g.translate(470, 325)
    g.scale(0.72, 0.72)
    skullAndSabres(g, '#d8d1bd', '#100f0f')
  })
  const material = new THREE.MeshStandardMaterial({ map: cloth, roughness: 0.92, side: THREE.DoubleSide }), blow = { value: 1 }, shape = new THREE.PlaneGeometry(LONG, TALL, 44, 14).translate(LONG / 2, -TALL / 2, 0), flag = new THREE.Mesh(shape, material)
  material.customProgramCacheKey = () => 'jolly roger'
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uTime: time, uBlow: blow })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      uniform float uTime, uBlow;
      vec3 streamed(vec2 at) {
        float f = at.x, down = 1.0 - at.y, pace = uTime * (2.4 + 8.5 * uBlow), limp = 1.0 - uBlow, wave = pace - f * 8.5 + down * 1.3;
        vec3 p = vec3(f * ${LONG.toFixed(2)} * (0.30 + 0.70 * uBlow), -down * ${TALL.toFixed(2)}, 0.0);
        p.z = f * (0.34 * sin(wave) + 0.13 * sin(wave * 2.1 + 2.0 * down)) * (0.4 + 0.6 * uBlow) + limp * 0.35 * f * sin(f * 9.0 + down * 2.0);
        p.y -= limp * 1.9 * f * f + 0.10 * f * sin(wave * 0.6) + 0.12 * f;
        return p;
      }`)
      .replace('#include <beginnormal_vertex>', 'vec3 here_ = streamed(uv), objectNormal = normalize(cross(streamed(uv + vec2(0.01, 0.0)) - here_, streamed(uv + vec2(0.0, 0.01)) - here_));')
      .replace('#include <begin_vertex>', 'vec3 transformed = here_;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      float weave = fract(sin(dot(floor(vMapUv * 240.0), vec2(12.99, 78.2))) * 43758.5), fray = 0.012 + 0.030 * abs(sin(vMapUv.y * 61.0) * sin(vMapUv.y * 23.0 + 1.0)) + 0.014 * fract(sin(floor(vMapUv.y * 90.0) * 91.7) * 4375.5);
      if (vMapUv.x > 1.0 - fray || length((vMapUv - vec2(0.83, 0.27)) * vec2(1.5, 1.0)) < 0.022 || length((vMapUv - vec2(0.13, 0.75)) * vec2(1.5, 1.0)) < 0.016) discard;
      diffuseColor.rgb *= 0.82 + 0.25 * weave;`)
  }
  flag.position.set(...place)
  flag.castShadow = flag.userData.slight = true
  flag.frustumCulled = false
  return { flag, blow }
}
