const button = document.getElementById('go')

export function createLine(element) {
  let loaded = 0, shown = 0, last = 0, drawing = false
  function draw(now) {
    shown += (loaded - shown) * (1 - Math.exp(-5 * Math.min((now - last) / 1000, 0.1)))
    last = now
    if (shown > 0.999) shown = 1
    element.style.setProperty('--loaded', shown)
    drawing = shown < 1
    if (drawing) requestAnimationFrame(draw)
  }
  return {
    fill(share) {
      loaded = Math.min(Math.max(share, loaded), 1)
      if (drawing) return
      drawing = true
      last = performance.now()
      requestAnimationFrame(draw)
    },
    empty() {
      loaded = shown = 0
      element.style.setProperty('--loaded', 0)
    },
  }
}
export const { fill } = createLine(document.getElementById('loading'))

export function onSetSail(begin) {
  fill(1)
  const go = () => {
    button.removeEventListener('click', go)
    removeEventListener('keydown', press)
    button.blur()
    document.body.classList.add('sailing')
    begin()
  }
  const press = e => {
    if (e.code !== 'Enter' && e.code !== 'Space' || e.repeat) return
    e.preventDefault()
    go()
  }
  button.addEventListener('click', go)
  addEventListener('keydown', press)
}
