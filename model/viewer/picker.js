const CONTROLS = '#storm [role=group], #storm output, #storm input, #depth, #pad, #sound, #pause', APART = 10, FEWEST = 1.5, NEVER_CUT = 3
const covers = matchMedia('(orientation: landscape) and (max-height: 520px)')

const CRAMPED = 'Can’t easily get around here', WARNING = `<svg class="warning" viewBox="0 0 24 24" role="img" aria-label="${CRAMPED}"><path d="M12 4 2.8 20h18.4zM12 10v4.6M12 17.3v.1"/></svg>`

export function createPicker(picker, options, chosen, choose, cramped = []) {
  const opener = picker.querySelector('button'), name = opener.querySelector('span'), list = picker.querySelector('[role=menu]')
  const reason = Object.assign(document.createElement('div'), { className: 'reason', textContent: CRAMPED, ariaHidden: 'true' })
  const hush = () => reason.classList.remove('shown')
  if (cramped.length) picker.append(reason)
  list.addEventListener('scroll', hush)
  function tell(choice) {
    const row = choice.getBoundingClientRect(), { right } = list.getBoundingClientRect(), box = picker.getBoundingClientRect()
    reason.style.left = `${right - box.left + 8}px`
    reason.style.top = `${row.top + row.height / 2 - box.top}px`
    reason.style.maxWidth = `${innerWidth - right - 20}px`
    reason.classList.add('shown')
  }
  function warn(choice) {
    choice.insertAdjacentHTML('beforeend', WARNING)
    choice.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') tell(choice) })
    choice.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hush() })
    choice.addEventListener('focus', () => { if (choice.matches(':focus-visible')) tell(choice) })
    choice.addEventListener('blur', hush)
    choice.lastChild.addEventListener('click', e => {
      if (e.pointerType === 'mouse') return
      e.stopPropagation()
      tell(choice)
    })
  }
  const choices = Object.entries(options).map(([value, { title }]) => {
    const choice = Object.assign(document.createElement('button'), { value, textContent: title, tabIndex: -1 })
    choice.setAttribute('role', 'menuitemradio')
    choice.addEventListener('click', () => { choose(value); open(false); choice.blur() })
    if (cramped.includes(value)) warn(choice)
    list.append(choice)
    return choice
  })
  const isOpen = () => picker.classList.contains('open')
  function fit() {
    list.style.maxHeight = ''
    const { left, right } = list.getBoundingClientRect(), top = opener.getBoundingClientRect().bottom + 8
    const below = covers.matches ? [] : [...document.querySelectorAll(CONTROLS)].filter(control => getComputedStyle(control).visibility === 'visible').map(control => control.getBoundingClientRect())
    const floor = below.filter(box => box.width && box.right > left - APART && box.left < right + APART && box.top > top).reduce((lowest, box) => Math.min(lowest, box.top), innerHeight)
    const room = floor - APART - top
    if (list.offsetHeight <= room || choices.length <= NEVER_CUT) return
    const [first] = choices, showing = Math.max(Math.floor((room - first.offsetTop) / first.offsetHeight - 0.5) + 0.5, FEWEST)
    list.style.maxHeight = `${first.offsetTop + showing * first.offsetHeight}px`
  }
  function open(on) {
    hush()
    if (on) {
      fit()
      const at = choices.findIndex(choice => choice.getAttribute('aria-checked') === 'true'), row = choices[at].offsetHeight, whole = Math.floor(list.clientHeight / row)
      const last = choices.length - 1, furthest = at === last ? last : last - whole
      list.scrollTop = Math.min(Math.round(at - whole / 2), furthest) * row
    }
    picker.classList.toggle('open', on)
    opener.setAttribute('aria-expanded', String(on))
  }
  function show(value) {
    name.textContent = options[value].title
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
  addEventListener('resize', () => { if (isOpen()) fit() })
  show(chosen)
  return { show }
}
