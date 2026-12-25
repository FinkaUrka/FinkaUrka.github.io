// Экранные кнопки «влево, вправо, действие»: работают и пальцем, и мышью
const Pad = (() => {
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'pad'
  const held = { left: false, right: false }
  let tapped = false

  function button (name, text, title) {
    const b = box.appendChild(document.createElement('div'))
    b.className = 'pad-' + name; b.textContent = text; b.setAttribute('aria-label', title)
    const release = () => { if (name in held) held[name] = false; b.classList.remove('down') }
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault()
      try { b.setPointerCapture(e.pointerId) } catch (err) {}
      b.classList.add('down')
      if (name in held) held[name] = true; else tapped = true
    })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(type, release)
    b.addEventListener('contextmenu', (e) => e.preventDefault())
    return b
  }
  button('left', '◀', 'Влево'); button('right', '▶', 'Вправо')
  const act = button('act', 'Действие', 'Действие')

  return {
    dir: () => (held.right ? 1 : 0) - (held.left ? 1 : 0),
    action: () => tapped || Golem.input.pressed('action'),
    tap: () => { tapped = true },
    // нажатие живёт один кадр игры
    frameEnd: () => { tapped = false },
    show (on) {
      if (box.classList.contains('on') === on) return
      box.classList.toggle('on', on)
      if (!on) { held.left = held.right = false; tapped = false }
    },
    // подсветка, когда есть что сделать
    ready: (on) => act.classList.toggle('ready', on)
  }
})()
