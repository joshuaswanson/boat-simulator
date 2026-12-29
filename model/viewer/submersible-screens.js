import * as THREE from 'three'
import { DEEPEST } from './submersible-plan.js'

const WIDE = 640, HIGH = 405, REDRAWN = 0.12, TAU = 2 * Math.PI, RANGE = 36
const INK = '#d9ecec', DIM = '#5f8088', LINE = '#1c3a44', CYAN = '#46d3e0', AMBER = '#f0a93a', BACK = '#04100f'

export function createScreens(floor) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2 * WIDE, height: 2 * HIGH }), pen = canvas.getContext('2d'), map = Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace })
  const echoes = Object.assign(document.createElement('canvas'), { width: HIGH, height: HIGH }), scope = echoes.getContext('2d'), log = []
  let since = 1, swept = 0, dived = 0
  const write = (text, x, y, size, colour = INK, align = 'left', weight = 600) => {
    Object.assign(pen, { font: `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`, fillStyle: colour, textAlign: align })
    pen.fillText(text, x, y)
  }
  const stroke = (colour, wide, draw) => {
    Object.assign(pen, { strokeStyle: colour, lineWidth: wide })
    pen.beginPath()
    draw()
    pen.stroke()
  }
  const degreesOf = ship => ((450 - THREE.MathUtils.radToDeg(ship.heading)) % 360 + 360) % 360

  const PAGES = {
    flight(ship) {
      write('DEPTH', 36, 52, 22, DIM)
      write(ship.deep.toFixed(ship.deep < 100 ? 1 : 0), 34, 142, 96, INK)
      write('m', 280, 142, 34, DIM)
      write('ALTITUDE', 36, 200, 22, DIM)
      write(ship.above < 60 ? ship.above.toFixed(1) : '--', 34, 262, 60, ship.above < 3 ? AMBER : CYAN)
      write('DESCENT', 36, 312, 22, DIM)
      write((Math.abs(ship.sinking) < 0.05 ? 0 : ship.sinking).toFixed(1), 34, 366, 48)
      const heading = degreesOf(ship)
      pen.save()
      pen.beginPath()
      pen.rect(330, 26, 286, 96)
      pen.clip()
      for (let mark = Math.floor((heading - 40) / 10) * 10; mark < heading + 40; mark += 10) {
        const x = 473 + (mark - heading) * 4.4, named = ((mark % 360) + 360) % 360
        stroke(DIM, 3, () => { pen.moveTo(x, 96); pen.lineTo(x, named % 30 ? 108 : 118) })
        if (named % 30 === 0) write({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[named] ?? String(named), x, 84, 30, INK, 'center')
      }
      pen.restore()
      stroke(AMBER, 4, () => { pen.moveTo(473, 122); pen.lineTo(473, 96) })
      pen.save()
      pen.beginPath()
      pen.arc(473, 262, 112, 0, TAU)
      pen.clip()
      pen.translate(473, 262)
      pen.rotate(-ship.roll.value)
      pen.translate(0, ship.pitch.value * 380)
      pen.fillStyle = '#0d4250'
      pen.fillRect(-300, -400, 600, 400)
      pen.fillStyle = '#3a2a14'
      pen.fillRect(-300, 0, 600, 400)
      stroke(INK, 3, () => { pen.moveTo(-300, 0); pen.lineTo(300, 0) })
      for (const k of [-2, -1, 1, 2]) stroke(DIM, 2, () => { pen.moveTo(-26, k * 33); pen.lineTo(26, k * 33) })
      pen.restore()
      stroke(AMBER, 5, () => { pen.moveTo(400, 262); pen.lineTo(446, 262); pen.moveTo(500, 262); pen.lineTo(546, 262) })
    },
    sonar(ship) {
      pen.drawImage(echoes, (WIDE - HIGH) / 2, 0)
      const x = WIDE / 2, y = HIGH / 2, r = HIGH / 2 - 14
      for (const k of [1 / 3, 2 / 3, 1]) stroke(LINE, 2, () => pen.arc(x, y, r * k, 0, TAU))
      stroke(LINE, 2, () => { pen.moveTo(x - r, y); pen.lineTo(x + r, y); pen.moveTo(x, y - r); pen.lineTo(x, y + r) })
      stroke(CYAN, 3, () => { pen.moveTo(x, y); pen.lineTo(x + r * Math.sin(swept), y - r * Math.cos(swept)) })
      write(`${RANGE} m`, 24, 44, 24, DIM)
      write(`${String(Math.round(degreesOf(ship)) % 360).padStart(3, '0')}°`, WIDE - 24, 44, 24, DIM, 'right')
    },
    systems(ship) {
      const rows = [['O₂', '20.8 %', 0.83], ['CO₂', '0.21 %', 0.21], ['CABIN', `${(21.5 - 6 * Math.min(ship.deep / DEEPEST, 1)).toFixed(1)} °C`, 0.55], ['WATER', `${(2.1 + 15 * Math.exp(-ship.deep / 280)).toFixed(1)} °C`, 0.10 + 0.75 * Math.exp(-ship.deep / 280)], ['HULL', `${Math.round(1 + ship.deep * 0.1005)} atm`, ship.deep / 6500], ['BATTERY', `${Math.round(96 - dived / 60)} %`, (96 - dived / 60) / 100]]
      rows.forEach(([name, text, share], i) => {
        const y = 62 + i * 60
        write(name, 34, y, 27, DIM)
        write(text, 350, y, 34, INK, 'right')
        pen.fillStyle = LINE
        pen.fillRect(384, y - 22, 220, 18)
        pen.fillStyle = CYAN
        pen.fillRect(384, y - 22, 220 * THREE.MathUtils.clamp(share, 0.01, 1), 18)
      })
    },
    chart() {
      for (let k = 0; k <= 5; k++) {
        const y = 34 + k * 66
        stroke(LINE, 2, () => { pen.moveTo(90, y); pen.lineTo(616, y) })
        write(String(k * 500), 78, y + 8, 22, DIM, 'right')
      }
      stroke(CYAN, 5, () => log.forEach((deep, i) => pen.lineTo(90 + 526 * i / 239, 34 + 330 * deep / DEEPEST)))
      const deep = log.at(-1) ?? 0
      pen.fillStyle = AMBER
      pen.beginPath()
      pen.arc(90 + 526 * (log.length - 1) / 239, 34 + 330 * deep / DEEPEST, 9, 0, TAU)
      pen.fill()
    },
  }
  const CELLS = { flight: [0, 0], sonar: [1, 0], systems: [0, 1], chart: [1, 1] }

  function sweep(ship) {
    const r = HIGH / 2 - 14, c = Math.cos(ship.heading), s = Math.sin(ship.heading)
    scope.fillStyle = 'rgba(4, 16, 15, 0.028)'
    scope.fillRect(0, 0, HIGH, HIGH)
    for (let k = 0; k < 9; k++) {
      const a = swept + k * 0.035, fore = Math.cos(a), out = Math.sin(a)
      for (let far = 1.5; far < RANGE; far += 0.45) {
        const spire = floor.echo((fore * c + out * s) * far, (out * c - fore * s) * far, ship.deep), ground = ship.above < 25 ? 0.04 + 0.22 * Math.max(floor.rise((fore * c + out * s) * far, (out * c - fore * s) * far), 0) : 0.02, loud = Math.min(spire + ground * Math.random() * 1.4, 1)
        if (loud < 0.06) continue
        scope.fillStyle = `hsl(${hueOf(loud)} 90% ${18 + 46 * loud}%)`
        scope.fillRect(HIGH / 2 + out * far / RANGE * r - 2, HIGH / 2 - fore * far / RANGE * r - 2, 5, 5)
      }
    }
    swept = (swept + 9 * 0.035) % TAU
  }
  const hueOf = loud => 185 - 145 * loud

  return {
    map,
    clear() {
      log.length = 0
      dived = 0
      scope.fillStyle = BACK
      scope.fillRect(0, 0, HIGH, HIGH)
    },
    draw(dt, ship) {
      since += dt
      dived += ship.deep > 1 ? dt : 0
      if (since < REDRAWN) return
      since = 0
      log.push(ship.deep)
      if (log.length > 240) log.splice(1, 1)
      sweep(ship)
      for (const [name, [i, j]] of Object.entries(CELLS)) {
        pen.save()
        pen.translate(i * WIDE, j * HIGH)
        pen.beginPath()
        pen.rect(0, 0, WIDE, HIGH)
        pen.clip()
        pen.fillStyle = BACK
        pen.fillRect(0, 0, WIDE, HIGH)
        PAGES[name](ship)
        pen.restore()
      }
      map.needsUpdate = true
    },
  }
}
