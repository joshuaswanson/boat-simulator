const STILL = { aside: 0.08, far: 0.18 }, AHEAD_ABOVE = -0.15, ASTERN_BELOW = -0.6

const beyond = (value, still) => Math.sign(value) * Math.max(0, Math.abs(value) - still) / (1 - still)

/** How far the thumb is from the middle is the power, whichever way it points; only towards the bottom does that turn into going astern. */
export function pushOf(aside, up) {
  const far = Math.hypot(aside, up), way = far && Math.max(-1, Math.min(1, 2 * (up / far - ASTERN_BELOW) / (AHEAD_ABOVE - ASTERN_BELOW) - 1))
  return { x: beyond(aside, STILL.aside), y: way * beyond(far, STILL.far) }
}

export function createPad(element) {
  const knob = element.querySelector('i'), push = { x: 0, y: 0 }
  let finger = null

  function lean(x, y) {
    const reach = (element.clientWidth - knob.offsetWidth) / 2, length = Math.max(1, Math.hypot(x, y) / reach)
    knob.style.transform = `translate(${x / length}px, ${y / length}px)`
    Object.assign(push, pushOf(x / length / reach, -y / length / reach))
  }
  function follow(e) {
    if (e.pointerId !== finger) return
    const box = element.getBoundingClientRect()
    lean(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2)
  }
  function release() {
    finger = null
    element.classList.remove('held')
    lean(0, 0)
  }

  element.addEventListener('pointerdown', e => {
    if (finger !== null) return
    finger = e.pointerId
    element.setPointerCapture(finger)
    element.classList.add('held')
    follow(e)
  })
  element.addEventListener('pointermove', follow)
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(end, e => { if (e.pointerId === finger) release() })
  addEventListener('blur', release)
  return { push, release }
}
