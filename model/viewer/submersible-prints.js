import * as THREE from 'three'
import { GAUGE } from './submersible-plan.js'

const ACROSS = 2048, SCALE = 2, TAU = 2 * Math.PI, SANS = '"Helvetica Neue", Arial, sans-serif', HAND = '"Bradley Hand", "Segoe Print", "Noteworthy", "Comic Sans MS", cursive'
const TAPES = ['DEPTH SONAR', 'ALTIMETER', 'CTD PROBE', 'GYRO COMPASS', 'UQC PHONE', 'NAV LOGGER', 'FWD LIGHTS', 'ARM LIGHTS', 'STBD ARM', 'PORT ARM', 'BATT BUS A', 'BATT BUS B', 'VIDEO REC 1', 'VIDEO REC 2', 'CO2 SCRUBBER', 'THRUST PORT', 'THRUST STBD', 'TRIM PUMP', 'BALLAST BLOW', 'O2 MONITOR', 'HULL TEMP', 'TRANSPONDER', 'STROBE', 'SAMPLE PUMP', 'INVERTER 24V', 'GROUND FAULT', 'FLOWMETER', 'CLOCK SYNC', 'SPARE', 'DATA 2']

function mulberry(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

/** everything printed, stamped or scribbled in the cabin, drawn once on one sheet */
export function createPrints() {
  const canvas = Object.assign(document.createElement('canvas'), { width: ACROSS, height: ACROSS }), pen = canvas.getContext('2d'), roll = mulberry(11)
  pen.scale(SCALE, SCALE)
  pen.fillStyle = '#b9b9b2'
  pen.fillRect(0, 0, 1024, 1024)

  const write = (text, x, y, size, { colour = '#17191b', align = 'left', weight = 600, face = SANS, spacing = 0 } = {}) => {
    Object.assign(pen, { font: `${weight} ${size}px ${face}`, fillStyle: colour, textAlign: align, letterSpacing: `${spacing}px` })
    pen.fillText(text, x, y)
  }
  const line = (x0, y0, x1, y1, colour = '#17191b', wide = 1) => {
    Object.assign(pen, { strokeStyle: colour, lineWidth: wide })
    pen.beginPath()
    pen.moveTo(x0, y0)
    pen.lineTo(x1, y1)
    pen.stroke()
  }
  function sheet(x, y, w, h, colour, draw) {
    pen.save()
    pen.beginPath()
    pen.rect(x, y, w, h)
    pen.clip()
    pen.translate(x, y)
    pen.fillStyle = colour
    pen.fillRect(0, 0, w, h)
    draw(w, h)
    pen.restore()
  }
  function age(w, h, much) {
    for (let k = 0; k < 14; k++) {
      const x = roll() * w, y = roll() * h, r = (0.1 + 0.35 * roll()) * w, stain = pen.createRadialGradient(x, y, 0, x, y, r)
      stain.addColorStop(0, `rgba(84, 66, 38, ${much * roll()})`)
      stain.addColorStop(1, 'rgba(84, 66, 38, 0)')
      pen.fillStyle = stain
      pen.fillRect(0, 0, w, h)
    }
  }
  function scribble(text, x, y, size, colour) {
    pen.save()
    pen.translate(x, y)
    pen.rotate((roll() - 0.5) * 0.035)
    write(text, 0, 0, size * (0.94 + 0.12 * roll()), { colour, face: HAND, weight: 500 })
    pen.restore()
  }

  for (let k = 0; k < 5; k++) sheet(8 + 200 * k, 8, 190, 76, '#a9a9a4', () => {
    pen.strokeStyle = '#2b2d2e'
    pen.strokeRect(5, 5, 180, 66)
    write(`VIEWPORT ${k + 1}`, 14, 28, 19, { weight: 700, spacing: 1 })
    write(`S/N 04${17 + 6 * k}   90\u00b0 CONE`, 14, 46, 12, { weight: 500 })
    write('TESTED 675 BAR', 14, 63, 12, { weight: 500 })
  })

  sheet(8, 100, 300, 420, '#e3dfd0', (w, h) => {
    pen.fillStyle = '#9f1f16'
    pen.fillRect(0, 0, w, 40)
    write('DIVE CHECKLIST', 14, 28, 21, { colour: '#f3efe2', weight: 700, spacing: 1 })
    const steps = ['Hatch seal clean, dogged', 'O2 on, flow 0.8 l/min', 'Scrubber fan running', 'Hull penetrators dry', 'Batteries A and B above 95 %', 'Ground faults clear', 'UQC phone check with ship', 'Sonar and altimeter up', 'Lights, both arms stowed', 'Drop weights armed', 'Vent main ballast', 'Log time off surface', 'Check trim at 100 m']
    steps.forEach((step, k) => {
      const y = 68 + 26 * k
      pen.strokeStyle = '#17191b'
      pen.strokeRect(14, y - 12, 13, 13)
      write(step, 38, y, 14.5, { weight: 500 })
      if (k < 11) {
        line(16, y - 6, 20, y - 1, '#1d3a86', 2.2)
        line(20, y - 1, 30, y - 15, '#1d3a86', 2.2)
      }
    })
    age(w, h, 0.16)
  })

  sheet(320, 100, 330, 440, '#e9e6da', (w, h) => {
    write('DIVE LOG', 16, 30, 20, { weight: 700 })
    for (let k = 0; k < 15; k++) line(12, 62 + 25 * k, w - 12, 62 + 25 * k, '#9db2bd', 1)
    for (const x of [82, 156]) line(x, 40, x, h - 22, '#9db2bd', 1)
    write('TIME', 18, 54, 11)
    write('DEPTH', 92, 54, 11)
    write('REMARKS', 166, 54, 11)
    const notes = [['0812', '0', 'off surface'], ['0840', '690', 'jellies, many'], ['0921', '1740', 'trim +20 kg'], ['0958', '2490', 'bottom in sight'], ['1004', '2500', 'pillow lava'], ['1022', '2498', 'smokers! 340 C'], ['1031', '2497', 'crabs, shrimp'], ['1050', '2499', 'sample 1 + 2'], ['1117', '2500', 'whale bones'], ['1140', '2500', 'old wreck, bow']]
    notes.forEach((row, k) => row.forEach((text, i) => scribble(text, [18, 92, 164][i], 83 + 25 * k, 17, '#22345f')))
    Object.assign(pen, { strokeStyle: '#22345f', lineWidth: 1.6 })
    pen.beginPath()
    for (let k = 0; k <= 44; k++) pen.lineTo(170 + 3 * k, 420 - 62 * Math.exp(-(((k - 21) / 5) ** 2)) - 26 * Math.exp(-(((k - 34) / 4) ** 2)) + 3 * roll())
    pen.stroke()
    age(w, h, 0.10)
  })

  sheet(662, 100, 350, 230, '#d8d8d0', (w, h) => {
    pen.fillStyle = '#1c2f45'
    pen.fillRect(0, 0, w, 36)
    write('OPERATING LIMITS', 14, 25, 19, { colour: '#eceee9', weight: 700, spacing: 1 })
    ;[['Maximum depth', '4500 m'], ['Descent rate', '35 m/min'], ['Battery, reserve', '20 %'], ['CO2, maximum', '1.5 %'], ['O2', '19 \u2013 23 %'], ['Life support', '72 h']].forEach(([name, much], k) => {
      write(name, 16, 64 + 29 * k, 17, { weight: 500 })
      write(much, w - 16, 64 + 29 * k, 17, { align: 'right', weight: 700 })
      line(14, 72 + 29 * k, w - 14, 72 + 29 * k, '#8b8e8c', 1)
    })
    age(w, h, 0.08)
  })
  sheet(662, 342, 170, 170, '#e8cf52', (w, h) => {
    ;['arm 2 sticks', 'when cold \u2013', 'cycle twice'].forEach((text, k) => scribble(text, 14, 52 + 36 * k, 25, '#1c2230'))
    age(w, h, 0.10)
  })
  sheet(842, 342, 170, 170, '#e7a6a0', (w, h) => {
    ;['UQC ch. 3', '8.1 kHz', 'on the hour'].forEach((text, k) => scribble(text, 14, 52 + 36 * k, 25, '#26202a'))
    age(w, h, 0.10)
  })

  sheet(8, 540, 320, 320, '#dedbce', () => {
    pen.translate(160, 160)
    for (let k = 0; k <= 60; k++) {
      const a = Math.PI / 2 + (TAU - GAUGE.sweep) / 2 + GAUGE.sweep * k / 60, c = Math.cos(a), s = Math.sin(a), long = k % 10 ? k % 5 ? 9 : 14 : 22
      line(150 * c, 150 * s, (150 - long) * c, (150 - long) * s, k >= 45 ? '#a81c12' : '#17191b', k % 10 ? 1.8 : 3.4)
      if (k % 10 === 0) write(String(k * GAUGE.reads / 60), 108 * c, 108 * s + 9, 25, { align: 'center', weight: 700 })
    }
    write('DEPTH', 0, 66, 19, { align: 'center', weight: 700, spacing: 2 })
    write('metres of sea water', 0, 88, 12, { align: 'center', weight: 500 })
    write('38 \u2013 4417', 0, 132, 11, { align: 'center', weight: 500 })
  })
  sheet(340, 560, 260, 120, '#e6e6e0', () => {
    write('OXYGEN', 14, 42, 36, { weight: 800, colour: '#14532c', spacing: 1 })
    write('UN 1072   200 BAR', 14, 70, 18, { weight: 600 })
    write('NO OIL  \u2013  NO GREASE', 14, 98, 17, { weight: 600, colour: '#a01c12' })
  })
  sheet(340, 690, 260, 110, '#d9b11f', w => {
    pen.fillStyle = '#17191b'
    pen.fillRect(6, 6, w - 12, 34)
    write('CAUTION', w / 2, 32, 26, { colour: '#d9b11f', align: 'center', weight: 800, spacing: 2 })
    write('PRESSURE BOUNDARY', w / 2, 66, 17, { align: 'center', weight: 700 })
    write('Do not drill, weld or strike', w / 2, 90, 15, { align: 'center', weight: 500 })
  })
  TAPES.forEach((text, k) => sheet(620 + 200 * (k % 2), 540 + 30 * Math.floor(k / 2), 190, 26, '#111214', (w, h) => {
    write(text, w / 2 + (roll() - 0.5) * 6, h / 2 + 6.5, 18, { colour: '#d9d9d2', align: 'center', weight: 700, spacing: 2 })
  }))
  return Object.assign(new THREE.CanvasTexture(canvas), { flipY: false, anisotropy: 8, colorSpace: THREE.SRGBColorSpace })
}
