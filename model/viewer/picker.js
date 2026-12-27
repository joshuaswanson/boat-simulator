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
  function open(on) {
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
  show(chosen)
  return { show }
}
