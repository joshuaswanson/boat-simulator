import { NAME, NUMBER } from './flattop-plan.js'
import { plate } from './signs.js'

const stencil = (text, tall, ink = '#4c5356') => ({ text: [text], ink, font: 800, tall })
export const MODEXES = ['100', '101', '102', '103', '104', '105', '106', '107', '110', '112', '200', '201', '203', '205', '207', '210', '211', '300', '301', '302', '304', '306', '307']

function insignia(g, wide, high) {
  const r = high * 0.46, x = wide / 2, y = high / 2
  g.fillStyle = g.strokeStyle = '#59636a'
  g.lineWidth = high * 0.05
  g.strokeRect(x - 2 * r, y - r * 0.27, 4 * r, r * 0.54)
  g.fillRect(x - 2 * r, y - r * 0.09, 4 * r, r * 0.18)
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.fill()
  g.fillStyle = '#b9bfc1'
  g.beginPath()
  for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5 - Math.PI / 2, d = r * (k % 2 ? 0.38 : 0.98); g.lineTo(x + d * Math.cos(a), y + d * Math.sin(a)) }
  g.fill()
}

export const FLATTOP_SIGNS = {
  number: { text: [NUMBER], ink: '#f1f1ea', font: 800, tall: 420 },
  name: { text: [NAME.split('').join('\u2009')], ink: '#1b2022', font: 800, tall: 90 },
  insignia: { draw: insignia, size: [220, 100] },
  navy: stencil('NAVY', 90), tail: stencil('AR', 200, '#3a4145'), squadron: stencil('VFA-90', 60),
  ...Object.fromEntries([...MODEXES, '600', '601', '602', '610', '611'].map(n => [`modex${n}`, stencil(n, 70, '#1b2022')])),
  ...Object.fromEntries([20, 21, 22, 23, 24, 25, 26, 27].map(n => [`unit${n}`, stencil(`TRC 0${n}`, 60, '#1b2022')])),
  remove: { text: ['REMOVE', 'BEFORE', 'FLIGHT'], ink: '#d9d3c8', font: 800, tall: 60 }, streamer: { text: ['REMOVE BEFORE FLIGHT'], ink: '#d9d3c8', font: 800, tall: 34 },
  propellers: plate(['BEWARE OF JET BLAST', 'PROPELLERS AND ROTORS'], '#a3190f', '#f4f4f0'),
  smoking: plate(['NO SMOKING'], '#e9e9e4', '#111', ['#b01810', 'DANGER']),
  intakes: plate(['JET INTAKES'], '#e8b30c', '#111', ['#111', 'CAUTION']),
  noise: plate(['EAR PROTECTION', 'REQUIRED'], '#1a4f8f', '#f4f4f0'),
  foam: plate(['AFFF STATION'], '#0e6b3c', '#f4f4f0'),
  fire: plate(['FIRE PLUG'], '#b01810', '#f4f4f0'),
  rescue: { text: ['RESCUE'], ink: '#a3190f', font: 900, tall: 60 },
  draught: { text: ['40', '38', '36', '34', '32'], ink: '#eceae2', font: 700, tall: 60 },
}
