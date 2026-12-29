import * as THREE from 'three'

const SIDE = 512, SCALE = SIDE / 1024, BLACK = '#0c0d0c', IVORY = '#dfe2dc', RED = '#c4301c', DIM = '#8d928c', FACE = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif'

function blank(g) {
  const shade = g.createRadialGradient(0, 0, 60, 0, 0, 490)
  shade.addColorStop(0, '#161817')
  shade.addColorStop(1, BLACK)
  g.fillStyle = shade
  g.fillRect(-512, -512, 1024, 1024)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
}

function ticks(g, count, from, sweep, colour) {
  for (let k = 0; k <= count; k++) {
    const whole = k % 5 === 0
    g.save()
    g.rotate(from + sweep * k / count)
    g.fillStyle = colour?.(k / count) ?? IVORY
    g.fillRect(whole ? -8 : -4, -455, whole ? 16 : 8, whole ? 82 : 46)
    g.restore()
  }
}

function round(g, words, size, radius, from, sweep) {
  words.forEach((word, k) => {
    const a = from + sweep * k / (words.length - 1)
    g.font = `700 ${size}px ${FACE}`
    g.fillStyle = IVORY
    g.fillText(word, radius * Math.sin(a), -radius * Math.cos(a))
  })
}

function pressure(g) {
  blank(g)
  g.strokeStyle = RED
  g.lineWidth = 34
  g.beginPath()
  g.arc(0, 0, 436, -Math.PI / 2 + 1.25, -Math.PI / 2 + 2.36)
  g.stroke()
  ticks(g, 40, -2.36, 4.72)
  round(g, ['0', '5', '10', '15', '20'], 104, 300, -2.36, 4.72)
  g.fillStyle = DIM
  g.font = `600 56px ${FACE}`
  g.fillText('BOILER', 0, 190)
}

function speed(g) {
  blank(g)
  ticks(g, 40, -2.36, 4.72)
  round(g, ['0', '4', '8', '12', '16'], 104, 300, -2.36, 4.72)
  g.fillStyle = DIM
  g.font = `600 56px ${FACE}`
  g.fillText('KNOTS', 0, 190)
}

function rudder(g) {
  blank(g)
  ticks(g, 30, -1.8, 3.6, u => u === 0.5 ? RED : IVORY)
  round(g, ['30', '20', '10', '0', '10', '20', '30'], 92, 300, -1.8, 3.6)
  g.fillStyle = DIM
  g.font = `600 60px ${FACE}`
  g.fillText('RUDDER', 0, 210)
}

function compass(g) {
  blank(g)
  for (let k = 0; k < 72; k++) {
    g.save()
    g.rotate(k * Math.PI / 36)
    g.fillStyle = IVORY
    g.fillRect(-4, -470, 8, k % 2 ? 24 : 48)
    g.restore()
  }
  ;['N', '45', 'E', '135', 'S', '225', 'W', '315'].forEach((name, k) => {
    g.save()
    g.rotate(k * Math.PI / 4)
    g.fillStyle = k ? IVORY : RED
    g.font = `700 ${k % 2 ? 78 : 150}px ${FACE}`
    g.fillText(name, 0, -330)
    g.restore()
  })
  for (const side of [-1, 1]) {
    g.beginPath()
    g.moveTo(0, -230)
    g.lineTo(62 * side, 0)
    g.lineTo(0, 230)
    g.fillStyle = side < 0 ? RED : '#6d716c'
    g.fill()
  }
}

function revs(g) {
  blank(g)
  ticks(g, 60, -2.36, 4.72)
  round(g, ['0', '20', '40', '60', '80', '100', '120'], 92, 304, -2.36, 4.72)
  g.fillStyle = DIM
  g.font = `600 56px ${FACE}`
  g.fillText('REVS', 0, 190)
}

function orders(g) {
  blank(g)
  ;['FULL', 'HALF', 'SLOW', 'STOP', 'SLOW', 'HALF', 'FULL'].forEach((order, k) => {
    const middle = (k - 3) * Math.PI / 5, edge = middle - Math.PI / 10
    g.save()
    g.rotate(edge)
    g.fillStyle = IVORY
    g.fillRect(-4, -476, 8, 330)
    g.restore()
    g.save()
    g.rotate(middle)
    g.fillStyle = k === 3 ? RED : IVORY
    g.font = `700 92px ${FACE}`
    g.fillText(order, 0, -385)
    g.restore()
  })
  g.save()
  g.rotate(0.7 * Math.PI)
  g.fillStyle = IVORY
  g.fillRect(-4, -476, 8, 330)
  g.restore()
  g.fillStyle = IVORY
  g.font = `700 74px ${FACE}`
  g.fillText('ASTERN', -170, 330)
  g.fillText('AHEAD', 170, 330)
}

export const pointers = { uBoiler: { value: 0 }, uRevs: { value: 0 }, uKnots: { value: 0 }, uRudder: { value: 0 }, uHeading: { value: 0 } }

export function readGauges({ speed, rudder, heading, full }) {
  const across = share => 4.72 * Math.min(Math.max(share, 0), 1) - 2.36
  pointers.uBoiler.value = across(0.52 + 0.24 * Math.abs(speed) / full)
  pointers.uRevs.value = across(0.80 * Math.abs(speed) / full)
  pointers.uKnots.value = across(Math.abs(speed) * 1.944 / 16)
  pointers.uRudder.value = 1.4 * rudder
  pointers.uHeading.value = heading
}

export const DIALS_GLSL = /* glsl */`
  uniform float uBoiler, uRevs, uKnots, uRudder, uHeading;
  vec3 dial_(sampler2D prints, vec2 at) {
    vec2 grid = vec2(3.0, 2.0), cell = min(floor(at * grid), grid - 1.0), q = fract(at * grid) * 2.0 - 1.0;
    float which = cell.x + 3.0 * cell.y, a = which < 0.5 ? uBoiler : which < 1.5 ? uKnots : which < 2.5 ? uRudder : which < 3.5 ? uHeading : uRevs, c = cos(a), s = sin(a);
    vec2 turned = vec2(c * q.x + s * q.y, c * q.y - s * q.x);
    float soft = max(length(fwidth(q)), 1e-4);
    vec3 face = texture2D(prints, at).rgb, card = texture2D(prints, (cell + 0.5 + 0.5 * turned) / grid).rgb;
    if (which == 3.0) return card;
    if (which == 4.0) return face;
    float wide = mix(0.040, 0.010, clamp(-turned.y / 0.80, 0.0, 1.0));
    float hand = (1.0 - smoothstep(wide - soft, wide + soft, abs(turned.x))) * smoothstep(-0.80 - soft, -0.80 + soft, turned.y) * (1.0 - smoothstep(0.20 - soft, 0.20 + soft, turned.y));
    face = mix(face, vec3(0.62, 0.045, 0.020), hand);
    return mix(face, vec3(0.05), 1.0 - smoothstep(0.11 - soft, 0.11 + soft, length(q)));
  }`

export function printGauges() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 3 * SIDE, height: 2 * SIDE }), g = canvas.getContext('2d')
  ;[pressure, speed, rudder, compass, orders, revs].forEach((draw, k) => {
    const x = k % 3 * SIDE, y = Math.floor(k / 3) * SIDE
    g.save()
    g.beginPath()
    g.rect(x, y, SIDE, SIDE)
    g.clip()
    g.translate(x + SIDE / 2, y + SIDE / 2)
    g.scale(SCALE, SCALE)
    draw(g)
    g.restore()
  })
  return Object.assign(new THREE.CanvasTexture(canvas), { colorSpace: THREE.SRGBColorSpace, flipY: false, anisotropy: 8 })
}
