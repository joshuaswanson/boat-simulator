import { answerWith } from './tank.js'

let answer
onmessage = ({ data }) => {
  if (data.shape) return void (answer = answerWith(data.shape))
  const reply = answer(data), { surface } = reply
  postMessage(reply, [surface.spot.buffer, surface.facing.buffer, surface.body.buffer, surface.triangles.buffer, surface.torn.buffer])
}
