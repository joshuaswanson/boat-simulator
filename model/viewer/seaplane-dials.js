import * as THREE from 'three'

const SIDE = 384, SCALE = SIDE / 1024, IVORY = '#e4e6df', DIM = '#9aa09a', RED = '#d23a22', GREEN = '#3fa34d', AMBER = '#d8a531', FACE = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'
const FULL = 2.45

function ticks(g, count, from, sweep, whole = 5) {
  for (let k = 0; k <= count; k++) {
    g.save()
    g.rotate(from + sweep * k / count)
    g.fillStyle = IVORY
    const long = k % whole === 0
    g.fillRect(long ? -7 : -3.5, -458, long ? 14 : 7, long ? 78 : 44)
    g.restore()
  }
}

function round(g, words, size, radius, from, sweep) {
  words.forEach((word, k) => {
    const a = from + sweep * k / (words.length - 1)
    g.font = `600 ${size}px ${FACE}`
    g.fillStyle = IVORY
    g.fillText(word, radius * Math.sin(a), -radius * Math.cos(a))
  })
}

function band(g, from, to, colour) {
  g.strokeStyle = colour
  g.lineWidth = 26
  g.beginPath()
  g.arc(0, 0, 472, -Math.PI / 2 + from, -Math.PI / 2 + to)
  g.stroke()
}

function name(g, word, y = 190, size = 62) {
  g.fillStyle = DIM
  g.font = `600 ${size}px ${FACE}`
  g.fillText(word, 0, y)
}

const arc = share => FULL * (2 * share - 1)
const scale = (word, words, count, ...bands) => g => {
  for (const [from, to, colour] of bands) band(g, arc(from), arc(to), colour)
  ticks(g, count, -FULL, 2 * FULL)
  round(g, words, 104, 300, -FULL, 2 * FULL)
  name(g, word, 205)
}

function height(g) {
  ticks(g, 50, 0, 2 * Math.PI)
  for (let k = 0; k < 10; k++) {
    g.font = `600 118px ${FACE}`
    g.fillStyle = IVORY
    g.fillText(k, 305 * Math.sin(k * Math.PI / 5), -305 * Math.cos(k * Math.PI / 5))
  }
  name(g, 'METRES', -150, 58)
}

function bank(g) {
  g.fillStyle = IVORY
  for (const a of [-1.05, 0, 1.05]) {
    g.save()
    g.rotate(a)
    g.fillRect(-13, -440, 26, 88)
    g.restore()
  }
  g.font = `600 84px ${FACE}`
  g.fillText('L', -345, -60)
  g.fillText('R', 345, -60)
  g.strokeStyle = '#2c302e'
  g.lineWidth = 118
  g.beginPath()
  g.arc(0, -470, 760, Math.PI / 2 - 0.42, Math.PI / 2 + 0.42)
  g.stroke()
  g.fillStyle = IVORY
  for (const x of [-72, 72]) g.fillRect(x - 5, 226, 10, 128)
}

function heading(g) {
  for (let k = 0; k < 72; k++) {
    g.save()
    g.rotate(k * Math.PI / 36)
    g.fillStyle = IVORY
    g.fillRect(-4, -470, 8, k % 2 ? 30 : 56)
    if (k % 6 === 0) {
      const quarter = 'NESW'[k / 18]
      g.font = `600 ${quarter ? 124 : 92}px ${FACE}`
      g.fillText(quarter ?? k / 2, 0, -340)
    }
    g.restore()
  }
}

function climb(g) {
  ticks(g, 20, -Math.PI / 2 - FULL, 2 * FULL, 5)
  round(g, ['10', '5', '0', '5', '10'], 104, 300, -Math.PI / 2 - FULL, 2 * FULL)
  name(g, 'CLIMB  M/S', 0, 58)
}

function clock(g) {
  ticks(g, 60, 0, 2 * Math.PI)
  for (let k = 1; k <= 12; k++) {
    g.font = `600 104px ${FACE}`
    g.fillStyle = IVORY
    g.fillText(k, 310 * Math.sin(k * Math.PI / 6), -310 * Math.cos(k * Math.PI / 6))
  }
}

const FACES = [
  scale('KNOTS', ['0', '20', '40', '60', '80', '100', '120'], 60, [0.36, 0.55, IVORY], [0.45, 0.83, GREEN], [0.83, 0.94, AMBER], [0.94, 1, RED]), () => {}, height, bank,
  heading, climb, scale('R.P.M. × 100', ['0', '5', '10', '15', '20', '25'], 50, [0.24, 0.80, GREEN], [0.92, 1, RED]), scale('BOOST', ['10', '20', '30', '40'], 30, [0.2, 0.7, GREEN], [0.92, 1, RED]),
  scale('OIL', ['0', '50', '100'], 20, [0.5, 0.8, GREEN], [0, 0.2, RED]), scale('FUEL', ['E', '½', 'F'], 8, [0, 0.12, RED]), clock, scale('CYL °C', ['0', '100', '200', '300'], 30, [0.35, 0.78, GREEN], [0.9, 1, RED]),
]

export function printDials() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 4 * SIDE, height: 3 * SIDE }), g = canvas.getContext('2d')
  g.fillStyle = '#0b0c0c'
  g.fillRect(0, 0, canvas.width, canvas.height)
  FACES.forEach((draw, k) => {
    const x = k % 4 * SIDE, y = Math.floor(k / 4) * SIDE
    g.save()
    g.beginPath()
    g.rect(x, y, SIDE, SIDE)
    g.clip()
    g.translate(x + SIDE / 2, y + SIDE / 2)
    g.scale(SCALE, SCALE)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    draw(g)
    g.restore()
  })
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}

export const pointers = { uHands: { value: new Float32Array(12) }, uLong: { value: 0 }, uAttitude: { value: new THREE.Vector2() }, uBall: { value: 0 } }

export function readDials({ knots, pitch, roll, height, turning, ball, heading, climbing, revs, boost, oil, fuel, warmth, clock }) {
  const share = v => arc(THREE.MathUtils.clamp(v, 0, 1)), hands = pointers.uHands.value
  hands.set([share(knots / 120), 0, 2 * Math.PI * height / 1000, 1.05 * THREE.MathUtils.clamp(turning / 0.16, -1.4, 1.4), heading, -Math.PI / 2 + FULL * THREE.MathUtils.clamp(climbing / 10, -1, 1), share(revs / 2500), share((boost - 10) / 30), share(oil), share(fuel), 2 * Math.PI * clock / 12, share(warmth / 300)])
  pointers.uLong.value = 2 * Math.PI * (height / 100)
  pointers.uAttitude.value.set(pitch, roll)
  pointers.uBall.value = THREE.MathUtils.clamp(ball, -1, 1)
}

export const DIALS_GLSL = /* glsl */`
  uniform float uHands[12], uLong, uBall;
  uniform vec2 uAttitude;
  vec2 spun_(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(c * q.x + s * q.y, c * q.y - s * q.x); }
  float hand_(vec2 q, float a, float long_, float wide, float soft) {
    vec2 t = spun_(q, a);
    float w = mix(wide, wide * 0.25, clamp(-t.y / long_, 0.0, 1.0));
    return (1.0 - smoothstep(w - soft, w + soft, abs(t.x))) * smoothstep(-long_ - soft, -long_ + soft, t.y) * (1.0 - smoothstep(0.2 - soft, 0.2 + soft, t.y));
  }
  float bar_(vec2 q, vec2 at, vec2 half_, float soft) { vec2 d = abs(q - at) - half_; return 1.0 - smoothstep(-soft, soft, max(d.x, d.y)); }
  vec3 dial_(sampler2D prints, vec2 at) {
    vec2 grid = vec2(4.0, 3.0), cell = min(floor(at * grid), grid - 1.0), q = fract(at * grid) * 2.0 - 1.0;
    int which = int(cell.x + 4.0 * cell.y + 0.5);
    float soft = max(length(fwidth(q)), 1e-4);
    vec3 face = texture2D(prints, at).rgb, white = vec3(0.78, 0.79, 0.75);
    if (which == 1) {
      vec2 t = spun_(q, uAttitude.y);
      float up = t.y - 1.35 * clamp(uAttitude.x, -0.45, 0.45);
      vec3 world = mix(vec3(0.045, 0.20, 0.42), vec3(0.13, 0.075, 0.035), smoothstep(-soft, soft, up));
      world = mix(world, white, bar_(vec2(t.x, up), vec2(0.0), vec2(1.0, 0.012), soft));
      for (int k = 1; k < 4; k++) world = mix(world, white, bar_(vec2(t.x, abs(up)), vec2(0.0, 0.2356 * float(k)), vec2(k == 2 ? 0.26 : 0.14, 0.008), soft));
      float r = length(q), a = atan(t.x, -t.y);
      world = mix(world, vec3(0.02), smoothstep(0.80 - soft, 0.80 + soft, r));
      world = mix(world, white, bar_(vec2(abs(fract(a / 0.5236 + 0.5) - 0.5) * 0.5236 * r, r), vec2(0.0, 0.88), vec2(0.010, 0.05), soft) * step(abs(a), 1.1));
      float plane = max(bar_(vec2(abs(q.x), q.y), vec2(0.40, 0.0), vec2(0.18, 0.018), soft), 1.0 - smoothstep(0.035 - soft, 0.035 + soft, r));
      return mix(world, vec3(0.80, 0.36, 0.03), plane);
    }
    if (which == 4) {
      face = texture2D(prints, (cell + 0.5 + 0.5 * spun_(q, uHands[4])) / grid).rgb;
      return mix(face, vec3(0.80, 0.36, 0.03), max(bar_(q, vec2(0.0, -0.10), vec2(0.018, 0.30), soft), bar_(q, vec2(0.0, -0.06), vec2(0.20, 0.022), soft)));
    }
    if (which == 3) {
      float at_ = 0.40 * uBall, low = -0.918 + sqrt(2.203 - at_ * at_);
      face = mix(face, vec3(0.62, 0.63, 0.60), 1.0 - smoothstep(0.095 - soft, 0.095 + soft, length(q - vec2(at_, low))));
      return mix(face, white, hand_(q, uHands[3], 0.66, 0.045, soft));
    }
    if (which == 2) face = mix(face, white, hand_(q, uHands[2], 0.46, 0.075, soft));
    if (which == 10) face = mix(face, white, hand_(q, uHands[10], 0.46, 0.05, soft));
    float turn = which == 2 ? uLong : which == 10 ? uHands[10] * 12.0 : uHands[which];
    face = mix(face, white, hand_(q, turn, 0.80, 0.042, soft));
    return mix(face, vec3(0.03), 1.0 - smoothstep(0.09 - soft, 0.09 + soft, length(q)));
  }`
