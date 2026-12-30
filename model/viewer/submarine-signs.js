import { panel } from './bridge-screens.js'

const PAINTS = { plain: ['#e9e6da', '#20262b'], dark: ['#1d2226', '#e9e6da'], red: ['#a3211b', '#f6f1e6'], yellow: ['#dcae1c', '#17181a'], green: ['#1f6a43', '#f3f1e6'], blue: ['#1e4a7c', '#f0eee4'] }
const SIGNS = {
  bridge: ['Bridge access', 'dark'], control: ['Control room', 'dark'], sonar: ['Sonar', 'dark'], radio: ['Radio room', 'dark', 'Authorized entry only'],
  captain: ['Commanding officer', 'dark'], executive: ['Executive officer', 'dark'], electronics: ['Electronics', 'dark'], ladder: ['Hold both rails', 'yellow'],
  watertight: ['Watertight door', 'red', 'Keep shut when dived'], hatch: ['Upper hatch', 'red', 'Shut before diving'], blow: ['HP air blow', 'yellow'], air: ['HP air 4500 psi', 'yellow'],
  fire: ['Fire point', 'red'], voltage: ['440 V', 'yellow', 'Danger'], phone: ['JA phone', 'plain'], lockers: ['Fire axe', 'plain'],
  quiet: ['Quiet', 'blue', 'Crew sleeping'], stow: ['Foul weather gear', 'plain'], drain: ['Trunk drain', 'plain'], frame38: ['Frame 38', 'plain'],
  frame40: ['Frame 40', 'plain'], frame43: ['Frame 43', 'plain'], frame46: ['Frame 46', 'plain'], breathing: ['Emergency air', 'blue'],
  lamp: ['Battle lantern', 'yellow'], first: ['First aid', 'green'], notice: ['Plan of the day', 'plain'], valve: ['Valve 3', 'plain'],
  fan: ['Fan coil unit', 'plain'], bus: ['Bus 2', 'plain'], ventilation: ['Ventilation', 'plain'], escape: ['Escape trunk', 'green'],
}

const fits = (p, text, size, width) => {
  p.g.font = `600 ${size}px "Helvetica Neue", Arial, sans-serif`
  return size * Math.min(1, width / p.g.measureText(text).width)
}

export function paintSigns() {
  const wide = 512, high = 128, p = panel(2 * wide, 16 * high)
  Object.values(SIGNS).forEach(([text, paint, under], k) => {
    const [ground, ink] = PAINTS[paint], x = (k % 2) * wide, y = Math.floor(k / 2) * high
    p.box(x, y, wide, high, ground)
    p.g.strokeStyle = ink
    p.g.lineWidth = 4
    p.g.strokeRect(x + 9, y + 9, wide - 18, high - 18)
    p.write(text, x + wide / 2, y + high * (under ? 0.41 : 0.52), fits(p, text, under ? 48 : 58, wide - 60), ink, 'center', 600)
    if (under) p.write(under, x + wide / 2, y + high * 0.73, 29, ink, 'center', 500)
  })
  return p.map
}
