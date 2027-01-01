import * as THREE from 'three'

const SIZE = 2048
export const NAME = 'ATLANTIC ROSE'
export const plate = (text, back, ink, head) => ({ text, back, ink, head })
export const PLATFORM_SIGNS = {
  name: { text: [NAME], ink: '#12263a', font: 900, tall: 230 },
  roof: { text: [NAME], ink: '#f2f2ea', font: 900, tall: 170 },
  smoking: plate(['NO SMOKING'], '#e9e9e4', '#111', ['#b01810', 'DANGER']),
  pressure: plate(['HIGH PRESSURE'], '#e9e9e4', '#111', ['#b01810', 'DANGER']),
  loads: plate(['OVERHEAD LOADS'], '#e8b30c', '#111', ['#111', 'CAUTION']),
  noise: plate(['EAR PROTECTION', 'REQUIRED'], '#1a4f8f', '#f4f4f0'),
  hats: plate(['HARD HAT AREA'], '#1a4f8f', '#f4f4f0'),
  muster: plate(['MUSTER', 'STATION'], '#0e6b3c', '#f4f4f0'),
  exit: plate(['ESCAPE ROUTE'], '#0e6b3c', '#f4f4f0'),
  fire: plate(['FIRE HOSE'], '#b01810', '#f4f4f0'),
  volts: plate(['11 000 VOLTS'], '#e8b30c', '#111', ['#111', 'DANGER']),
  mud: { text: ['MUD PUMP ROOM'], ink: '#1c2226', font: 700, tall: 80 },
  engine: { text: ['ENGINE ROOM 1'], ink: '#1c2226', font: 700, tall: 80 },
  cement: { text: ['CEMENT UNIT'], ink: '#1c2226', font: 700, tall: 80 },
  shaker: { text: ['SHALE SHAKERS'], ink: '#1c2226', font: 700, tall: 80 },
  swl: { text: ['SWL 60 t'], ink: '#111', font: 900, tall: 100 },
  cargo: { text: ['NORDHAV', 'OFFSHORE'], ink: '#eceae2', font: 900, tall: 100 },
  tare: { text: ['MAX GROSS 12 000 kg', 'TARE 2 340 kg', 'PAYLOAD 9 660 kg'], ink: '#eceae2', font: 600, tall: 34 },
  keep: { text: ['KEEP CLEAR'], ink: '#e8b90f', font: 900, tall: 110 },
  persons: { text: ['50 PERSONS', 'SWL 11.4 t'], ink: '#15191b', font: 800, tall: 44 },
  weight: { text: ['12.8 t  D 21 m'], ink: '#f2f2ea', font: 900, tall: 90 },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(n => [`boat${n}`, { text: [`LIFEBOAT ${n}`], ink: '#15191b', font: 900, tall: 80 }])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => [`leg${n}`, { text: [`C${n}`], ink: '#15191b', font: 900, tall: 190 }])),
  ...Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`draught${i + 16}`, { text: [String(i + 16)], ink: '#efeee6', font: 700, tall: 60 }])),
}

function drawAtlas(texts) {
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = canvas.getContext('2d'), where = {}
  let x = 8, y = 8, row = 0
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  for (const [id, { text, draw, size, back, ink, head, font = 800, tall = 44 }] of Object.entries(texts)) {
    if (draw) {
      const [wide, high] = size
      if (x + wide + 8 > SIZE) { x = 8; y += row + 10; row = 0 }
      g.save()
      g.translate(x, y)
      draw(g, wide, high)
      g.restore()
      where[id] = { u0: x / SIZE, u1: (x + wide) / SIZE, v0: 1 - (y + high) / SIZE, v1: 1 - y / SIZE, aspect: wide / high }
      x += wide + 10
      row = Math.max(row, high)
      continue
    }
    const face = size => `${font} ${size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`
    g.font = face(tall)
    const pad = back ? 22 : 6, header = head ? 62 : 0, wide = Math.ceil(Math.max(...text.map(t => g.measureText(t).width)) + 2 * pad), high = Math.ceil(text.length * tall * 1.12 + 2 * pad + header)
    if (x + wide + 8 > SIZE) { x = 8; y += row + 10; row = 0 }
    if (back) {
      g.fillStyle = back
      g.beginPath()
      g.roundRect(x, y, wide, high, 10)
      g.fill()
      g.strokeStyle = ink
      g.lineWidth = 3
      g.beginPath()
      g.roundRect(x + 6, y + 6, wide - 12, high - 12, 6)
      g.stroke()
    }
    if (head) {
      g.fillStyle = head[0]
      g.fillRect(x + 6, y + 6, wide - 12, header)
      g.fillStyle = head[0] === '#111' ? '#e8b30c' : '#fff'
      g.font = face(46)
      g.fillText(head[1], x + wide / 2, y + 8 + header / 2)
    }
    g.fillStyle = ink
    g.font = face(tall)
    text.forEach((t, i) => g.fillText(t, x + wide / 2, y + header + pad + tall * 1.12 * (i + 0.54)))
    where[id] = { u0: x / SIZE, u1: (x + wide) / SIZE, v0: 1 - (y + high) / SIZE, v1: 1 - y / SIZE, aspect: wide / high }
    x += wide + 10
    row = Math.max(row, high)
  }
  return { canvas, where }
}

export function createSigns(texts) {
  const { canvas, where } = drawAtlas(texts), position = [], normal = [], uv = [], index = []
  return {
    aspect: id => where[id].aspect,
    put(id, centre, along, up, tall) {
      const { u0, u1, v0, v1, aspect } = where[id], n = along.clone().cross(up).normalize(), first = position.length / 3
      for (const [s, t, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) {
        const p = centre.clone().addScaledVector(along, s * tall * aspect / 2).addScaledVector(up, t * tall / 2)
        position.push(p.x, p.y, p.z)
        normal.push(n.x, n.y, n.z)
        uv.push(u, v)
      }
      index.push(first, first + 1, first + 2, first, first + 2, first + 3)
    },
    lay(id, sheet, matrix) {
      const { u0, u1, v0, v1 } = where[id], first = position.length / 3, p = new THREE.Vector3(), n = new THREE.Vector3(), turned = new THREE.Matrix3().getNormalMatrix(matrix), { attributes } = sheet
      for (let i = 0; i < attributes.position.count; i++) {
        p.fromBufferAttribute(attributes.position, i).applyMatrix4(matrix)
        n.fromBufferAttribute(attributes.normal, i).applyMatrix3(turned).normalize()
        position.push(p.x, p.y, p.z)
        normal.push(n.x, n.y, n.z)
        uv.push(THREE.MathUtils.lerp(u0, u1, attributes.uv.getX(i)), THREE.MathUtils.lerp(v1, v0, attributes.uv.getY(i)))
      }
      for (let i = 0; i < sheet.index.count; i++) index.push(first + sheet.index.getX(i))
      return { first, count: attributes.position.count }
    },
    build(renderer) {
      const geometry = new THREE.BufferGeometry(), map = new THREE.CanvasTexture(canvas)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = renderer.capabilities.getMaxAnisotropy()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      geometry.setIndex(index)
      return { geometry, map }
    },
  }
}
