const CONTROLS = '#storm [role=group], #storm output, #storm input, #depth, #pad, #sound, #pause', APART = 10, FADE = 26, LEAST = 92

export function createPicker(boats, chosen, choose) {
  const picker = document.getElementById('boats'), opener = picker.querySelector('button'), name = opener.querySelector('span'), list = picker.querySelector('[role=menu]')
  const choices = Object.entries(boats).map(([value, { title }]) => {
    const choice = Object.assign(document.createElement('button'), { value, textContent: title, tabIndex: -1 })
    choice.setAttribute('role', 'menuitemradio')
    choice.addEventListener('click', () => { choose(value); open(false); choice.blur() })
    list.append(choice)
    return choice
  })
  const isOpen = () => picker.classList.contains('open')
  function fit() {
    list.style.maxHeight = ''
    const { left, right } = list.getBoundingClientRect(), top = opener.getBoundingClientRect().bottom + 8
    const below = [...document.querySelectorAll(CONTROLS)].filter(control => getComputedStyle(control).visibility === 'visible').map(control => control.getBoundingClientRect())
    const floor = below.filter(box => box.width && box.right > left - APART && box.left < right + APART && box.top > top).reduce((lowest, box) => Math.min(lowest, box.top), innerHeight)
    list.style.maxHeight = `${Math.max(floor - APART - top, LEAST)}px`
    fade()
  }
  function fade() {
    const { scrollTop, scrollHeight, clientHeight } = list
    list.style.setProperty('--above', `${Math.min(scrollTop, FADE)}px`)
    list.style.setProperty('--below', `${Math.max(Math.min(scrollHeight - clientHeight - scrollTop, FADE), 0)}px`)
  }
  function open(on) {
    if (on) {
      fit()
      const current = choices.find(choice => choice.getAttribute('aria-checked') === 'true')
      list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2
      fade()
    }
    picker.classList.toggle('open', on)
    opener.setAttribute('aria-expanded', String(on))
  }
  function show(value) {
    name.textContent = boats[value].title
    for (const choice of choices) choice.setAttribute('aria-checked', String(choice.value === value))
  }
  opener.addEventListener('click', e => {
    open(!isOpen())
    if (e.detail) opener.blur()
    else if (isOpen()) choices.find(c => c.getAttribute('aria-checked') === 'true').focus()
  })
  addEventListener('pointerdown', e => { if (!picker.contains(e.target)) open(false) }, true)
  addEventListener('keydown', e => {
    if (!isOpen()) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.code], at = choices.indexOf(document.activeElement)
    if (e.code === 'Escape') { open(false); opener.focus() }
    else if (step && at >= 0) choices[(at + step + choices.length) % choices.length].focus()
    else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }, true)
  list.addEventListener('scroll', fade, { passive: true })
  addEventListener('resize', () => { if (isOpen()) fit() })
  show(chosen)
  return { show }
}
