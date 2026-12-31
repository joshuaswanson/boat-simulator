{
  const { to, picture, titles, auto, aboard, force } = JSON.parse(sessionStorage.getItem('crossing') ?? '{}'), slider = document.querySelector('#storm input')
  document.body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches)
  if (picture && to === document.currentScript.dataset.place) {
    document.body.classList.add('sailing', 'changing')
    document.getElementById('still').style.background = `url(${picture}) center / cover`
    document.querySelectorAll('.picker > button > span').forEach((name, i) => { name.textContent = titles[i] })
    for (const button of document.querySelectorAll('#storm button')) button.setAttribute('aria-pressed', button.value === (auto ? 'auto' : 'keys') || button.value === (aboard ? 'helm' : 'outside'))
    if (document.currentScript.dataset.place === 'ocean' && force !== undefined) slider.value = force
  }
}
