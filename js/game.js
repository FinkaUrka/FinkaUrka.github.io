const W = 800, H = 450, FLOOR = 380
const el = (id) => document.getElementById(id)
const show = (id, html) => { const e = el(id); if (id === 'hint' && html) html = html.replace('E — ', Golem.isTouch ? 'Действие: ' : 'E — '); e.style.display = html ? 'block' : 'none'; if (html !== null && e.innerHTML !== html) e.innerHTML = html }
// громкость отдельных записей (1 = как есть): скрип двери приглушён
const SFX_VOL = { 'door-creak-open': 0.3 }
const sfx = (name) => Golem.sound.playFile('assets/sfx/' + name + '.mp3', { vol: SFX_VOL[name] ?? 1 })
let game, scene, G, loop, flow

Golem.input.bind({ i1: 'Digit1', i2: 'Digit2', i3: 'Digit3', i4: 'Digit4', i5: 'Digit5', i6: 'Digit6', i7: 'Digit7', i8: 'Digit8', i9: 'Digit9', clear: 'Backspace', drink: 'KeyC', replay: 'KeyR', tab: 'KeyQ' })

const owns = (id) => G.own.includes(id)
const day = () => DAYS[G.day]
const lvl = (id) => G.up[id] || 0
const save = () => Golem.store.set('fox-save', { day: G.day, money: G.money, own: G.own, up: G.up, stars: G.stars, dinner: G.dinner, trust: G.trust, mood: G.mood })
const sleepEnergy = () => Math.min(ENERGY.max, SLEEP.base + (owns('bed') ? SLEEP.bed : 0) + (owns('poster') ? SLEEP.poster : 0) + (DINNERS.find((d) => d.id === G.dinner) || { energy: 0 }).energy)
const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n)
const orderSum = (list) => Math.round(list.reduce((s, i) => s + ITEMS[i].price, 0) * (owns('tv') ? 1.15 : 1))

// Фоны комнат стоят обычным слоем страницы под прозрачным холстом игры
const PICS = {}
for (const key of ['bg-home', 'bg-diner']) {
  if (!window.GOLEM_ART[key]) continue
  const img = PICS[key] = new Image()
  // на Яндекс Играх и из папки берём свой файл из assets/bg: чужой адрес там запрещён
  const own = /(^|\.)yandex\./.test(location.hostname) || location.protocol === 'file:'
  img.onerror = () => {
    if (own && !img.retried) { img.retried = true; img.src = window.GOLEM_ART[key] } else img.failed = true
  }
  img.src = own ? 'assets/bg/' + key.slice(3) + '.png' : window.GOLEM_ART[key]
}
const bgBox = document.body.appendChild(document.createElement('div'))
bgBox.id = 'bg'
const bgImg = bgBox.appendChild(new Image())
let bgOn = false
const hasPic = (key) => !!PICS[key] && !PICS[key].failed

// false: картинки нет, рисуем кодом
function backdrop (key) {
  if (!hasPic(key)) return false
  bgImg.src = PICS[key].src; bgOn = true
  return true
}

// слой повторяет место холста на экране и сдвиг камеры
function placeBackdrop () {
  const on = bgOn && scene && game.canvas
  bgBox.style.display = on ? 'block' : 'none'
  if (!on) return
  const r = game.canvas.getBoundingClientRect(), k = r.height / H
  Object.assign(bgBox.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  bgImg.style.transform = 'translateY(' + -scene.cameras.main.scrollY * k + 'px)'
}

function rect (x, y, w, h, color, alpha = 1) { return scene.add.rectangle(x, y, w, h, color, alpha).setOrigin(0) }
function label (x, y, text, color = '#f3e6d2', size = 16) {
  return scene.add.text(x, y, text, { fontFamily: 'monospace', fontSize: size + 'px', color }).setOrigin(0.5)
}
// нарисованные кадры: лис по одежде, остальные звери по виду
const FRAMES = {
  'fox-tee': 'assets/sprites/anthropomorphic-red-fox-man-tired-eyes.json',
  'fox-uni': 'assets/sprites/the-same-anthropomorphic-red-fox-man-in.json',
  wolf: 'assets/sprites/realistic-anthropomorphic-grey-wolf-man.json',
  rabbit: 'assets/sprites/realistic-anthropomorphic-rabbit-woman.json',
  bear: 'assets/sprites/realistic-anthropomorphic-brown-bear.json',
  cat: 'assets/sprites/realistic-anthropomorphic-black-cat.json',
  raccoon: 'assets/sprites/realistic-anthropomorphic-raccoon-man.json'
}

function animal (x, species, outfit, y = FLOOR) {
  const spr = scene.add.image(x, y, beast(scene, species, outfit, 0)).setOrigin(0.5, 0.97).setScale(2).setDepth(5)
  const key = species === 'fox' ? 'fox-' + outfit : species
  spr.anim = FRAMES[key] ? Golem.frames2d(scene, spr, key) : null
  const meta = spr.anim && scene.cache.json.get('meta-' + key)
  spr.hasIdle = !!(meta && meta.actions && meta.actions.idle)
  if (spr.hasIdle) spr.anim.act('idle')
  return spr
}
// frame: как у beast(), 1 и 2 значат шаг
function pose (spr, species, outfit, frame) {
  spr.moving = frame === 1 || frame === 2
  if (!spr.anim) spr.setTexture(beast(scene, species, outfit, frame))
  else if (spr.moving) spr.anim.act('walk')
  else if (spr.hasIdle) spr.anim.act('idle')
}

function clearWorld () {
  scene.tweens.killAll()
  scene.children.removeAll(true)
  scene.cameras.main.setBounds(0, 0, W, H).setScroll(0, 0)
  bgOn = false
  G.walkers = []; G.task = null; G.smoke = null; G.event = null; G.air = null
}

function task (x, text, fn) { G.task = { x, text, fn } }

function addFox (x, outfit) {
  G.outfit = outfit; G.x = x; G.side = 1
  G.fox = animal(x, 'fox', outfit).setDepth(6)
  G.anim = G.fox.anim
}

function faceBeast (spr, dir) { if (spr.anim) spr.anim.face(dir); else spr.setFlipX(dir < 0) }

function faceFox (dir) {
  G.side = dir < 0 ? -1 : 1
  faceBeast(G.fox, G.side)
}

function poseFox (frame) { pose(G.fox, 'fox', G.outfit, frame) }

// переодевание: новый спрайт на том же месте
function dress (outfit) {
  const side = G.side
  G.fox.destroy(); addFox(G.x, outfit); faceFox(side)
}

// ---------- дом ----------
function home (evening) {
  clearWorld(); G.stage = evening ? 'home' : 'night'; G.min = 25; G.max = 740
  if (!backdrop('bg-home')) {
    rect(0, 0, W, H, 0x241c22); rect(0, FLOOR, W, 70, 0x3b2a1e)
    for (let x = 0; x < W; x += 80) rect(x, FLOOR, 2, 70, 0x2a1d14)
    rect(240, 90, 100, 110, 0x6b4a30); rect(248, 98, 84, 94, 0x14213d)
    scene.add.circle(310, 122, 12, 0xf2e8c0)
    rect(422, 180, 76, 96, 0x8a6a4a); rect(428, 186, 64, 84, 0x7fa6b8)
    rect(428, 310, 64, 18, 0xd8dde0); rect(452, 328, 16, 52, 0xb8bec4); rect(456, 295, 6, 16, 0x9aa0a6)
    rect(695, 215, 70, 165, 0x7a4a26); scene.add.circle(707, 300, 4, 0xe7c35a)
    scene.add.circle(580, 60, 110, 0xffb45a, 0.08); rect(565, 40, 30, 18, 0xffcf80)
  }
  furnish()
  if (evening) {
    addFox(190, 'tee'); lieDown()
    G.blanket = blanket()
    label(400, 40, 'День ' + (G.day + 1) + ' из ' + DAYS.length + '. Пора на смену…')
    if (DAY_NEWS[G.day]) label(400, 66, DAY_NEWS[G.day], '#ffcf80', 14)
    task(190, 'E — встать с кровати', () => {
      G.blanket.destroy(); G.fox.setCrop().setAngle(0).setPosition(G.x, FLOOR)
      poseFox(3); G.busy = 1
      G.after = () => task(730, 'E — выйти из дома', () => { sfx('door-creak-open'); street(true) })
    })
  } else {
    addFox(720, 'tee'); faceFox(-1)
    const sink = homePic() ? 550 : 460, water = homePic() ? 260 : 310
    task(sink, 'E — умыться', () => {
      sfx('water-splash-big'); G.busy = 1
      for (let i = 0; i < 14; i++) {
        const d = scene.add.circle(sink, water, 3, 0x9fd4ef).setDepth(8)
        scene.tweens.add({ targets: d, x: sink + Golem.rand(-45, 45), y: water + Golem.rand(-70, 60), alpha: 0, duration: 800, onComplete: () => d.destroy() })
      }
      G.after = mirror

    })
  }
}

// на картинке квартиры кровать выше, а раковина и дверь стоят правее нарисованных кодом
const homePic = () => hasPic('bg-home')
// лёжа рисуется только голова с плечами: ноги и хвост не торчат из-под одеяла
const lieDown = () => G.fox.setAngle(-90).setPosition(homePic() ? 172 : 190, homePic() ? 272 : 325).setCrop(0, 0, G.fox.width, Math.round(G.fox.height * 0.55))
const blanket = () => scene.add.image(homePic() ? 98 : 94, homePic() ? 244 : 276, quiltTexture()).setOrigin(0).setScale(2).setDepth(7)

// стёганое одеяло: рисуется по пикселям (1 пиксель = 2 на экране)
function quiltTexture () {
  const key = 'quilt', w = 60, h = 37
  if (scene.textures.exists(key)) return key
  const tex = scene.textures.createCanvas(key, w, h), c = tex.getContext()
  const dot = (x, y, color) => { c.fillStyle = color; c.fillRect(x, y, 1, 1) }
  // верх повторяет тело: грудь, колени, ступни
  const bump = (x, mid, size, lift) => lift * Math.max(0, 1 - ((x - mid) / size) ** 2)
  const top = (x) => Math.round(13 - Math.max(bump(x, 10, 17, 9), bump(x, 30, 13, 7), bump(x, 46, 9, 5)) + (x > 54 ? x - 54 : 0))
  for (let x = 0; x < w; x++) {
    const t = top(x), b = h - 2 - Math.round(1.5 + 1.5 * Math.sin(x * 0.42))
    const fold = Math.sin(x * 0.42 + 1.2) // складки свисающего края
    for (let y = t; y <= b; y++) {
      const d = y - t, hang = y > 23
      const patch = (Math.floor((x + y) / 7) + Math.floor((x - y + 70) / 7)) % 2
      let color = patch ? '#8e2f3f' : '#a33a45'
      if (d < 4) color = patch ? '#b84a4c' : '#c95a52'
      if (hang) color = fold > 0.35 ? (patch ? '#8e2f3f' : '#a33a45') : fold < -0.45 ? '#4f1b30' : '#6e2437'
      if ((x + y) % 7 === 0 || (x - y + 70) % 7 === 0) color = hang ? '#8a4a3c' : '#d98a5a' // строчка
      if (y === 23 && d > 3) color = '#4f1b30'
      if (y >= b - 2) color = y === b - 1 ? '#e0a458' : '#5a1e33' // кайма
      dot(x, y, color)
    }
    dot(x, t, '#e8836a'); dot(x, t - 1, '#2a0f1f'); dot(x, b + 1, '#2a0f1f')
  }
  // белый отворот простыни у плеч
  for (let x = 0; x < 9; x++) {
    for (let y = top(x); y < 29 - (x >> 1); y++) dot(x, y, x === 8 ? '#8d86a8' : x === 0 || y > 24 - (x >> 1) ? '#b9b3cc' : x === 5 ? '#cfc9dc' : '#efeaf2')
    dot(x, top(x) - 1, '#2a0f1f')
  }
  for (let y = top(9); y < 25; y++) dot(9, y, '#4f1b30')
  tex.refresh()
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST)
  return key
}

function furnish () {
  const pic = homePic()
  if (owns('rug')) { rect(260, 392, 190, 26, 0x7a2e2a); rect(272, 398, 166, 14, 0xc96a1c) }
  // кровать: на картинке она уже есть, купленная добавляет высокое изголовье
  const wood = owns('bed') ? 0x8a4a22 : 0x5a3a24
  if (!pic) {
    rect(30, 345, 180, 20, wood); rect(30, owns('bed') ? 260 : 290, 14, owns('bed') ? 120 : 90, wood)
    rect(44, 328, 164, 20, 0xd9d0c0); rect(46, 318, 40, 14, 0xf4efe6)
  } else if (owns('bed')) { rect(8, 234, 14, 84, wood); rect(4, 228, 22, 8, 0xd9a25a) }
  const plant = pic ? 450 : 374, coffee = pic ? 625 : 520, tv = pic ? 290 : 575
  if (owns('plant')) { rect(plant - 14, 350, 28, 30, 0xa85a32); for (const [x, y] of [[0, 320], [-12, 334], [14, 332]]) scene.add.circle(plant + x, y, 15, 0x3f7a42) }
  if (owns('lamp')) { rect(226, 250, 5, 130, 0x44404a); rect(212, 236, 34, 22, 0xffd27a); scene.add.circle(229, 252, 58, 0xffc060, 0.14) }
  if (owns('coffee')) { rect(coffee, 330, 46, 50, 0x5a3a24); rect(coffee + 8, 298, 30, 32, 0x2a3036); rect(coffee + 17, 318, 12, 12, 0xf4efe6) }
  if (owns('tv')) { rect(tv, 350, 100, 30, 0x3b2a1e); rect(tv + 3, 282, 94, 64, 0x0e1018); rect(tv + 8, 287, 84, 54, 0x4a7fa6) }
  if (owns('poster')) { const x = pic ? 90 : 120, y = pic ? 195 : 130; rect(x, y, 80, 60, 0x8a5a2e); rect(x + 6, y + 6, 68, 48, 0x2b4a6a); scene.add.circle(x + 56, y + 20, 9, 0xf2e8c0) }
}

// ---------- итог дня и мебель ----------
// товары открытой вкладки: цена, подпись состояния, можно ли купить, что делает покупка
function goods () {
  if (G.tab === 'work') {
    return UPGRADES.map((u) => {
      const n = lvl(u.id), price = u.price * (n + 1), full = n >= u.max
      return { name: u.name + ' ' + n + '/' + u.max, price, state: full ? 'максимум' : price + ' ₽', bonus: u.bonus, ok: !full, take: () => { G.up[u.id] = n + 1 } }
    })
  }
  return DINNERS.map((d) => ({ name: d.name, price: d.price, state: G.dinner === d.id ? 'на столе' : d.price + ' ₽', bonus: '+' + d.energy + ' бодрости завтра', ok: !G.dinner, take: () => { G.dinner = d.id } }))
    .concat(FURNITURE.map((f) => ({ name: f.name, price: f.price, state: owns(f.id) ? 'куплено' : f.price + ' ₽', bonus: f.bonus, ok: !owns(f.id), take: () => { G.own.push(f.id) } })))
}

function shop () {
  G.mode = 'shop'; show('hint', '')
  show('order', 'День ' + G.day + ' позади ' + starText(G.stars[G.day - 1] || 0) + '<br>За смену: ' + G.today + ' ₽ (чаевые ' + G.tips + ' ₽). Накоплено: <b>' + G.money + ' ₽</b><br>Бодрость на завтра: <b>' + sleepEnergy() + '%</b>')
  show('panel', '<div class="tray">' + (G.tab === 'work' ? 'Улучшения на работе' : 'Ужин и уют дома') + ' (клавиши 1–' + goods().length + ')</div><div class="row">' +
    goods().map((g, i) => '<button data-a="' + i + '"' + (!g.ok || G.money < g.price ? ' disabled' : '') + '>' + (i + 1) + '. ' + g.name + '<small>' + g.state + '</small><small>' + g.bonus + '</small></button>').join('') +
    '<button data-a="tab" class="tab">' + (G.tab === 'work' ? 'К дому →' : '← К работе') + '<small>Q</small></button><button data-a="ok" class="ok">Следующий день<small>E / Enter</small></button></div>')
}

function buy (a) {
  if (a === 'ok') { show('order', ''); show('panel', ''); G.mode = 'walk'; return home(true) }
  if (a === 'tab') { G.tab = G.tab === 'work' ? 'home' : 'work'; Golem.sound.play('tap'); return shop() }
  const g = goods()[+a]
  if (!g || !g.ok || G.money < g.price) return Golem.sound.play('deny')
  G.money -= g.price; g.take(); save(); sfx('cash-register-ka-ching'); shop()
}

function mirror () {
  G.mode = 'mirror'
  G.overlay = [
    rect(0, 0, W, H, 0x07050a, 0.92), rect(232, 28, 336, 380, 0x8a6a4a), rect(244, 40, 312, 356, 0x50707e),
    mirrorPicture(),
    label(400, 425, 'Винсент: «Ещё одна смена позади…»')
  ]
  G.overlay.forEach((o) => o.setDepth(20))
}

// отражение: картинка из js/art.js, если её нет, рисунок кодом
function mirrorPicture () {
  if (window.GOLEM_ART['mirror-face'] && scene.textures.exists('mirror-face')) {
    const img = scene.add.image(400, 396, 'mirror-face').setOrigin(0.5, 1)
    return img.setScale(Math.min(312 / img.width, 356 / img.height))
  }
  return scene.add.image(400, 394, mirrorFace(scene, 1)).setOrigin(0.5, 1).setScale(3.8)
}

function goToBed () {
  G.mode = 'walk'
  task(150, 'E — лечь спать', () => {
    faceFox(1); poseFox(0); lieDown()
    blanket()
    const dark = rect(0, 0, W, H, 0x000000, 0).setDepth(15)
    scene.tweens.add({ targets: dark, fillAlpha: 0.75, duration: 1500 })
    label(400, 200, 'Z z z…', '#aab8ff', 36).setDepth(16)
    G.day++
    save(); G.mode = 'sleep'; G.wait = 1.8
  })
}

// ---------- улица ----------
function street (toWork, cut) {
  clearWorld(); G.stage = toWork ? 'toWork' : 'toHome'
  const len = 2200; G.min = 60; G.max = len - 60
  scene.cameras.main.setBounds(0, 0, len, H)
  const pic = false // улица нарисована кодом: так захотел автор
  rect(0, 0, len, H, 0x0b1020)
  for (let i = 0; !pic && i < 70; i++) rect(Math.floor(Math.abs(Math.sin(i * 12.9)) * len), Math.floor(Math.abs(Math.sin(i * 78.2)) * 140), 2, 2, 0xaab4d0, 0.6)
  for (let x = 0, i = 0; !pic && x < len; x += 210, i++) {
    const top = 90 + (i * 47) % 100
    rect(x, top, 196, FLOOR - 40 - top, [0x1c1a24, 0x211c20, 0x181e26][i % 3])
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) rect(x + 24 + a * 58, top + 20 + b * 52, 28, 30, (a * 7 + b * 5 + i * 3) % 6 === 0 ? 0xe8a84a : 0x0e1018)
  }
  // кирпич, карнизы и рамы окон
  for (let x = 0, i = 0; !pic && x < len; x += 210, i++) {
    const top = 90 + (i * 47) % 100
    rect(x - 4, top - 8, 204, 8, 0x3a3038)
    for (let y = top + 12, r = 0; y < FLOOR - 44; y += 12, r++) {
      rect(x, y, 196, 1, 0x000000, 0.25)
      for (let bx = x + (r % 2) * 12; bx < x + 196; bx += 24) rect(bx, y - 11, 1, 11, 0x000000, 0.2)
    }
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const wx = x + 24 + a * 58, wy = top + 20 + b * 52; if (wy + 30 < FLOOR - 42) { rect(wx + 13, wy, 2, 30, 0x2a2228); rect(wx - 3, wy + 30, 34, 4, 0x4a4048) } }
  }
  if (!pic) {
    rect(0, FLOOR - 40, len, 62, 0x2c2a30); rect(0, FLOOR + 22, len, 48, 0x12141c); rect(0, FLOOR + 20, len, 4, 0x4a4850)
    for (let x = 0; x < len; x += 64) rect(x, FLOOR - 40, 2, 60, 0x000000, 0.3)
    // мокрый асфальт
    for (let i = 0; i < 90; i++) rect(Math.floor(Math.abs(Math.sin(i * 5.3)) * len), FLOOR - 30 + (i * 17) % 98, 14 + (i % 4) * 8, 2, i % 3 ? 0x6a7490 : 0xe8a84a, 0.22)
  }
  atmosphere(len, pic)
  rect(60, 170, 180, 170, 0x35251f); rect(125, 230, 55, 110, 0x7a4a26); label(150, 205, 'ДОМ')
  rect(len - 270, 180, 220, 160, 0x2a1810); rect(len - 270, 180, 220, 34, 0xc96a1c)
  label(len - 160, 197, 'БУРГЕР 24', '#fff2d0', 22); rect(len - 250, 230, 90, 80, 0xf0b660); rect(len - 135, 230, 55, 110, 0x8a5a2e)
  const kinds = ['wolf', 'cat', 'bear', 'rabbit', 'raccoon']
  kinds.forEach((k, i) => {
    const dir = i % 2 ? 1 : -1
    const s = animal(450 + i * 330, k, 'coat', FLOOR - 16).setDepth(3).setTint(0xaaaabb)
    faceBeast(s, dir)
    G.walkers.push({ s, k, dir, t: i })
  })
  if (!cut) streetEvent(toWork)
  addFox(toWork ? 150 : len - 110, 'tee'); faceFox(toWork ? 1 : -1)
  scene.cameras.main.startFollow(G.fox, true)
  if (cut) return
  G.smoke = { t: 0 }
  G.cig = rect(0, 0, 10, 3, 0xf4efe6).setOrigin(0.5).setDepth(8)
  if (toWork) task(len - 108, 'E — войти в закусочную', () => { sfx('door-creak-open'); diner(false) })
  else task(150, 'E — зайти домой', () => { sfx('door-creak-open'); home(false) })
}

// ---------- финал: Винсент выходит из закусочной, в небе открывается портал ----------
function finale () {
  Golem.store.set('fox-save', null)
  Golem.store.set('best', Math.max(G.money, Golem.store.get('best', 0)))
  street(false, true)
  G.mode = 'cut'; G.cut = { t: 0, step: 0 }
  show('hint', ''); show('order', ''); show('panel', '')
}

const fixed = (o, depth) => o.setScrollFactor(0).setDepth(depth)

function openPortal () {
  Golem.sound.play('boss'); Golem.sound.music.intensity(2, 1)
  scene.cameras.main.shake(5500, 0.006)
  const sky = fixed(rect(0, 0, W, H, 0x7a0a0a, 0), 2)
  scene.tweens.add({ targets: sky, fillAlpha: 0.45, duration: 2000 })
  const rings = [[170, 78, 0xff3a1a, 0.25], [140, 62, 0x8a0f0f, 1], [112, 50, 0xe0401a, 1], [86, 38, 0xffa028, 1], [62, 28, 0x2a0408, 1], [30, 14, 0x000000, 1]]
  rings.forEach(([rx, ry, color, alpha], i) => {
    const e = fixed(scene.add.ellipse(400, 100, rx * 2, ry * 2, color, alpha), 3).setScale(0)
    scene.tweens.add({ targets: e, scale: 1, duration: 1600, delay: i * 120, ease: 'Back.out', onComplete: () => scene.tweens.add({ targets: e, scaleX: 1.08, scaleY: 0.92, duration: 260 + i * 70, yoyo: true, repeat: -1 }) })
  })
  // искры кружат у края, из портала сыплются тёмные твари
  for (let i = 0; i < 44; i++) {
    const s = fixed(rect(400, 100, 4, 4, i % 2 ? 0xffc040 : 0xff4a1a), 4).setAlpha(0)
    const a = i * 0.9, r = 120 + (i % 5) * 16
    scene.tweens.add({ targets: s, x: 400 + Math.cos(a) * r, y: 100 + Math.sin(a) * r * 0.45, alpha: { from: 1, to: 0 }, delay: 700 + i * 60, duration: 900, repeat: -1 })
  }
  for (let i = 0; i < 12; i++) {
    const d = fixed(scene.add.triangle(400, 100, 0, 0, 22, 6, 6, 18, 0x0a0406), 4).setAlpha(0)
    scene.tweens.add({ targets: d, x: 400 + Golem.rand(-330, 330), y: Golem.rand(230, 320), alpha: { from: 1, to: 0.7 }, angle: 540, delay: 1800 + i * 260, duration: 1700 })
  }
}

function updateCut (dt) {
  const c = G.cut
  c.t += dt
  const walking = c.t < 1.6
  if (walking) { G.x -= 150 * dt; G.fox.x = G.x; faceFox(-1); G.step += dt; poseFox(1 + (Math.floor(G.step * 6) % 2)) } else poseFox(0)
  updateAir(dt, walking)
  if (c.step === 0 && c.t >= 2.2) { c.step = 1; openPortal() }
  if (c.step === 1 && c.t >= 4.8) {
    c.step = 2; Golem.sound.play('explode'); scene.cameras.main.flash(300, 255, 80, 40)
    fixed(label(400, 225, 'Вторжение началось', '#ffd0b0', 46), 12).setStroke('#5a0808', 10)
  }
  if (c.step === 2 && c.t >= 8.5) {
    c.step = 3
    const dark = fixed(rect(0, 0, W, H, 0x000000, 0), 30)
    scene.tweens.add({ targets: dark, fillAlpha: 1, duration: 900 })
  }
  if (c.step === 3 && c.t >= 9.6) { c.step = 4; G.won = true; fixed(label(400, 225, 'Конец. Пока что...', '#f3e6d2', 34), 31) }
  // перезагрузка страницы возвращает в главное меню
  if (c.step === 4 && (c.t >= 14 || (c.t >= 10.5 && Pad.action()))) { c.step = 5; location.reload() }
}

// ---------- закусочная ----------
function diner (after) {
  clearWorld(); G.stage = 'diner'; G.min = 40; G.max = 620
  const pic = backdrop('bg-diner'), room = pic ? 250 : 220
  if (!pic) {
    rect(0, 0, W, H, 0x1d1512); rect(0, 60, W, 14, 0xc96a1c); rect(0, FLOOR, W, 140, 0x3a3430)
    for (let x = 0; x < W; x += 60) rect(x, FLOOR, 30, 140, 0x2c2724)
    rect(20, 220, 70, 160, 0x5a3a24); rect(180, 190, 80, 190, 0x56606a); rect(218, 200, 3, 170, 0x2a3036)
    rect(660, 250, 110, 130, 0x777d83); rect(668, 240, 94, 12, 0x33363a)
  }
  const prices = day().menu.map((i) => ITEMS[i].name + ' ' + ITEMS[i].price).join('   ').replace(/(   [^ ]+ \d+   [^ ]+ \d+)   /, '$1\n')
  if (pic) {
    // выход, меню и гриль уже нарисованы: добавляем только подпись двери и цены под меню
    label(250, 165, 'ФОРМА')
    G.board = [label(633, 180, prices, '#f3e6d2', 13)]
  } else {
    label(55, 205, 'ВЫХОД'); label(220, 170, 'ФОРМА'); label(715, 225, 'ГРИЛЬ')
    G.board = [rect(420, 100, 340, 70, 0x0f0c0a), label(590, 135, prices, '#f3e6d2', 13)]
  }
  if (!after) {
    addFox(55, 'tee')
    task(room, 'E — переодеться в форму', () => {
      dress('uni'); Golem.sound.play('powerup')
      counter()
      task(590, 'E — встать за кассу', () => { G.tipMod = 1; managerTalk(startShift) })
    })
  } else {
    counter(); addFox(590, 'uni'); faceFox(-1)
    task(room, 'E — переодеться', () => {
      dress('tee'); Golem.sound.play('tap')
      // после последней смены вместо дороги домой начинается финал
      const last = G.day === DAYS.length - 1
      task(55, last ? 'E — выйти на улицу' : 'E — идти домой', () => { sfx('door-creak-open'); if (last) finale(); else street(false) })
    })
  }
}

// стойка стоит перед кассиром (место 590) и закрывает ноги; касса сбоку, чтобы не заслонять его
function counter () {
  rect(490, 318, 160, 74, 0x8a4a22).setDepth(7); rect(482, 308, 176, 12, 0xd9a25a).setDepth(7)
  rect(490, 340, 160, 8, 0xc96a1c).setDepth(7)
  rect(508, 276, 36, 32, 0x22262c).setDepth(7); rect(513, 281, 26, 14, 0x6fe0a0).setDepth(8)
}

// ---------- смена ----------
function startShift () {
  G.mode = 'shift'; G.x = 590; G.fox.setPosition(590, FLOOR); faceFox(-1); poseFox(0)
  G.served = 0; G.lives = G.livesMax = 3 + (owns('bed') ? 1 : 0); show('hint', '')
  G.energy = Math.min(ENERGY.max, (G.day === 0 ? ENERGY.max : sleepEnergy()) + G.mood); G.mood = 0; G.drank = false; G.combo = 0; G.tips = 0; G.today = 0
  G.replays = lvl('note'); G.cooking = []
  G.queue = Array.from({ length: day().guests }, (_, n) => makeGuest(day(), n))
  G.goal = Math.round(G.queue.reduce((s, g) => s + orderSum(g.order), 0) * day().goal / 10) * 10
  // камера ниже, чтобы панель кассы не закрывала героев; меню на стене дублирует панель
  scene.cameras.main.setBounds(0, 0, W, H + 70).setScroll(0, 70)
  if (G.board) G.board.forEach((o) => o.setVisible(false))
  nextGuest()
}

function nextGuest () {
  if (G.guestSpr) G.guestSpr.destroy()
  if (G.bar) G.bar.forEach((o) => o.destroy())
  G.bar = null; G.guestSpr = null; show('order', ''); show('panel', '')
  if (G.served >= day().guests) return endShift()
  const g = G.queue[G.served]
  G.guest = g; G.order = g.order.slice(); G.tray = []; G.cooking = []
  G.change = Math.random() < day().change ? 1.2 : 0; G.changed = ''
  G.phase = 'coming'; G.guestSpr = animal(40, g.kind, 'hood')
}

// звёзды: 1 за цель, 2 ещё и не больше одной ошибки, 3 без ошибок и на 10% выше всей суммы заказов (чаевые)
function endShift () {
  G.mode = 'walk'
  if (G.today < G.goal) {
    G.mode = 'end'; G.lost = true; G.endIn = 2
    show('order', 'Цель смены не выполнена: ' + G.today + ' из ' + G.goal + ' ₽. День придётся повторить.')
    return
  }
  const mistakes = G.livesMax - G.lives
  const stars = mistakes === 0 && G.today >= G.goal / day().goal * 1.1 ? 3 : mistakes <= 1 ? 2 : 1
  G.stars[G.day] = stars; G.dinner = null
  diner(true)
  Golem.pop.word('Смена сдана ' + starText(stars), { kind: 'good' }); Golem.sound.play('fanfare')
}

function guestArrived () {
  pose(G.guestSpr, G.guest.kind, 'hood', 0)
  // разговор идёт до таймера заказа
  if (G.served === G.day) return regularTalk(takeOrder)
  takeOrder()
}

function takeOrder () {
  G.phase = 'answer'
  G.look = day().look + G.order.length + (owns('plant') ? 1 : 0) + (owns('lamp') ? 1 : 0) - (G.energy < ENERGY.low ? 1 : 0)
  G.patience = G.patienceMax = Math.round(day().patience * G.guest.wait) + (owns('rug') ? 3 : 0) + (owns('coffee') ? 5 : 0) + lvl('calm') * 3
  const x = G.guestSpr.x - 33, y = FLOOR - 168
  G.bar = [rect(x - 2, y - 2, 70, 12, 0x0f0c0a).setDepth(9), rect(x, y, 66, 8, 0x6fd05a).setDepth(9)]
  drawPanel()
}

function drawPanel () {
  // поднос собран по видам, а не по очерёдности нажатий
  const tray = day().menu.filter((i) => G.tray.includes(i)).map((i) => icon(i) + ' ×' + G.tray.filter((k) => k === i).length).join('   ') || 'пусто'
  show('panel', '<div class="tray">Поднос (порядок любой): ' + tray + '</div><div class="tray" id="cook">' + cookText() + '</div><div class="row">' +
    day().menu.map((i) => '<button data-a="' + i + '">' + icon(i) + ' ' + ITEMS[i].name + '<small>' + (i + 1) + '</small></button>').join('') +
    (lvl('note') ? '<button data-a="replay"' + (G.replays ? '' : ' disabled') + '>Блокнот<small>R, осталось ' + G.replays + '</small></button>' : '') +
    '<button data-a="drink"' + (G.drank ? ' disabled' : '') + '>Свой кофе<small>' + (G.drank ? 'выпит' : 'C, бодрость +' + ENERGY.coffee) + '</small></button>' +
    '<button data-a="clear" class="bad">Убрать<small>Backspace</small></button><button data-a="ok" class="ok">Подать<small>E / Enter</small></button></div>')
}

el('panel').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button')
  if (b) { e.preventDefault(); act(b.dataset.a) }
})

// есть сохранение: спрашиваем, продолжать его или начать всё заново
function chooseStart () {
  G.mode = 'choose'
  show('order', 'Есть сохранение: вечер ' + (G.day + 1) + ' из ' + DAYS.length + ', накоплено ' + G.money + ' ₽<br><small>Новая игра сотрёт деньги, покупки и звёзды</small>')
  show('panel', '<div class="row"><button data-a="cont" class="ok">Продолжить<small>E / Enter</small></button><button data-a="new" class="bad">Новая игра<small>клавиша 2</small></button></div>')
}

function choose (a) {
  show('order', ''); show('panel', '')
  Golem.sound.play('tap')
  if (a === 'cont') { G.mode = 'walk'; return }
  Golem.store.set('fox-save', null); reset()
}

function act (a) {
  if (G && G.mode === 'choose') return choose(a)
  if (G && G.mode === 'shop') return buy(a)
  if (G && G.mode === 'talk') return answer(a)
  if (!G || G.mode !== 'shift' || G.phase !== 'answer') return
  if (a === 'ok') {
    if (G.cooking.length) return Golem.sound.play('deny')
    return G.tray.length && serve(sameOrder(G.tray, G.order))
  }
  if (a === 'replay') {
    if (!G.replays || G.look > 0) return
    G.replays--; G.look = 2.5; Golem.sound.play('open')
  } else if (a === 'drink') {
    if (G.drank) return
    // уставший лис взбодрился: возвращаем отнятую секунду, пока заказ ещё виден
    if (G.energy < ENERGY.low && G.look > 0) G.look += 1
    G.drank = true; G.energy = Math.min(ENERGY.max, G.energy + ENERGY.coffee); Golem.sound.play('powerup')
  } else if (a === 'clear') { if (G.cooking.length) G.cooking.pop(); else G.tray.pop() } else if (day().menu.includes(+a) && G.tray.length + G.cooking.length < 6) { G.cooking.push({ i: +a, t: 0 }); G.look = 0; G.change = 0; Golem.sound.play('tap') }
  drawPanel()
}

const slots = () => SLOTS + lvl('trays')
const cookTime = (i) => COOK[i] * (1 - 0.25 * lvl('grill'))
function cookText () {
  if (!G.cooking.length) return 'Кухня свободна (мест: ' + slots() + ')'
  const wait = G.cooking.length - slots()
  return 'Готовится: ' + G.cooking.slice(0, slots()).map((c) => ITEMS[c.i].name + ' ' + Math.min(99, Math.floor(c.t / cookTime(c.i) * 100)) + '%').join(', ') + (wait > 0 ? ', в очереди ' + wait : '')
}

function cook (dt) {
  if (!G.cooking.length) return
  for (const c of G.cooking.slice(0, slots())) c.t += dt
  const ready = G.cooking.filter((c) => c.t >= cookTime(c.i))
  if (ready.length) {
    G.cooking = G.cooking.filter((c) => !ready.includes(c))
    ready.forEach((c) => G.tray.push(c.i))
    Golem.sound.play('pop'); drawPanel()
  } else if (el('cook')) el('cook').textContent = cookText()
}

function serve (good) {
  if (good) {
    const sum = orderSum(G.order)
    const left = G.patience / G.patienceMax
    const fast = left >= TIPS.fast
    G.combo = fast ? G.combo + 1 : 0
    const rate = TIPS.rates[fast ? 0 : left >= TIPS.mid ? 1 : 2]
    const tip = Math.round(sum * rate * (1 + TIPS.comboStep * Math.max(0, Math.min(G.combo, TIPS.comboMax) - 1)) * G.tipMod)
    G.money += sum + tip; G.today += sum + tip; G.tips += tip; sfx('cash-register-ka-ching')
    G.reply = 'Спасибо! +' + sum + ' ₽, чаевые +' + tip + ' ₽'
    if (G.combo > 1) { Golem.pop.word('Комбо x' + G.combo + '!', { kind: 'good' }); Golem.sound.play('combo', { n: G.combo }) }
  } else {
    G.combo = 0; G.lives--; Golem.sound.play('deny'); scene.cameras.main.shake(200, 0.008)
    G.reply = 'Я просил другое: ' + orderText(G.order)
  }
  G.energy = Math.max(0, G.energy - ENERGY.perOrder - ENERGY.perItem * G.order.length)
  G.phase = 'reply'; G.wait = good ? 1.2 : 2.2
  show('panel', ''); show('order', G.reply)
  if (G.lives <= 0) { G.mode = 'end'; G.lost = true; G.endIn = 1.8 }
}

function updateShift (dt) {
  if (G.phase === 'coming') {
    G.guestSpr.x += 320 * dt
    pose(G.guestSpr, G.guest.kind, 'hood', 1 + (Math.floor(G.guestSpr.x / 24) % 2))
    if (G.guestSpr.x >= 420) { G.guestSpr.x = 420; guestArrived() }
  } else if (G.phase === 'answer') {
    G.look -= dt; G.patience -= dt
    if (G.change > 0 && (G.change -= dt) <= 0) {
      const k = Golem.randInt(0, G.order.length - 1), old = G.order[k]
      G.order[k] = Golem.pick(day().menu.filter((i) => i !== old))
      G.changed = '<br>Ой, нет! Вместо «' + ITEMS[old].name + '» давайте «' + ITEMS[G.order[k]].name + '».'
      G.look += 1.5; Golem.sound.play('pop')
    }
    for (let i = 0; i < ITEMS.length; i++) if (Golem.input.pressed('i' + (i + 1))) act(String(i))
    if (Golem.input.pressed('clear')) act('clear')
    if (Golem.input.pressed('drink')) act('drink')
    if (Golem.input.pressed('replay')) act('replay')
    cook(dt)
    if (Golem.input.pressed('action')) act('ok')
    if (G.phase !== 'answer') return
    const left = Math.max(0, G.patience / G.patienceMax)
    G.bar[1].setScale(left, 1).setFillStyle(left >= TIPS.fast ? 0x6fd05a : left >= TIPS.mid ? 0xe8b23a : 0xe0503a)
    show('order', G.guest.name + ': ' + G.guest.text + (G.guest.usual && G.look > 0 ? ' <small>(любимый заказ)</small>' : '') + (G.look > 0 ? G.changed : '') + '<br>' + (G.look > 0 ? '<b>' + orderText(G.order) + '</b>' : '<b>Вспоминай заказ!</b>') + (G.energy < ENERGY.low ? '<br><small>Винсент устал: заказ виден на 1 с меньше</small>' : ''))
    if (G.patience <= 0) serve(false)
  } else if ((G.wait -= dt) <= 0) { G.served++; nextGuest() }
}

// ---------- общий цикл ----------
function reset () {
  ;['hint', 'order', 'panel'].forEach((id) => { show(id, ''); el(id).style.visibility = '' })
  el('pad').style.visibility = ''; Pad.show(false)
  const s = Golem.store.get('fox-save', null) || { day: 0, money: 0, own: [] }
  G = { mode: 'walk', day: s.day, money: s.money, own: s.own.slice(), up: Object.assign({}, s.up), stars: (s.stars || []).slice(), dinner: s.dinner || null, trust: s.trust || 0, mood: s.mood || 0, tipMod: 1, talk: null, tab: 'work', goal: 0, cooking: [], today: 0, tips: 0, combo: 0, energy: ENERGY.max, drank: false, lives: 3, served: 0, busy: 0, won: false, lost: false, step: 0 }
  home(true)
  if (Golem.store.get('fox-save', null)) chooseStart()
}

function update (dt) {
  if (!scene || !G) return
  step(dt)
  Soundtrack.update(G.day, G.mode)
  // кнопки ходьбы нужны там, где нет своей панели с кнопками
  Pad.show(G.mode === 'walk' || G.mode === 'mirror' || (G.mode === 'cut' && G.cut.step === 4))
  Pad.ready(G.mode === 'mirror' || (el('hint').style.display === 'block' && !/Иди/.test(el('hint').textContent)))
  Pad.frameEnd()
}

function step (dt) {
  Golem.screens.hud(G.mode === 'cut' ? ' ' : 'День ' + Math.min(G.day + 1, DAYS.length) + '   Деньги ' + G.money + ' ₽   Репутация ' + '♥'.repeat(Math.max(0, G.lives)) + (G.mode === 'shift' ? '   Смена ' + G.today + '/' + G.goal + ' ₽   Бодрость ' + G.energy + '%   Гость ' + Math.min(G.served + 1, day().guests) + '/' + day().guests : ''))
  if (G.mode === 'choose') {
    show('hint', '')
    if (Golem.input.pressed('i2')) choose('new')
    else if (Golem.input.pressed('action') || Golem.input.pressed('i1')) choose('cont')
    return
  }
  if (G.mode === 'sleep') { if ((G.wait -= dt) <= 0) { show('hint', ''); G.lives = 3; G.tab = 'work'; shop() } return }
  if (G.mode === 'shop') {
    for (let i = 0; i < 9; i++) if (Golem.input.pressed('i' + (i + 1))) return buy(String(i))
    if (Golem.input.pressed('tab')) return buy('tab')
    if (Golem.input.pressed('action')) buy('ok')
    return
  }
  for (const w of G.walkers) {
    w.t += dt; w.s.x += w.dir * 45 * dt
    if (w.s.x < 300 || w.s.x > 1900) { w.dir *= -1; faceBeast(w.s, w.dir) }
    pose(w.s, w.k, 'coat', 1 + (Math.floor(w.t * 3) % 2))
  }
  if (G.mode === 'cut') return updateCut(dt)
  if (G.mode === 'end') {
    if (G.endIn > 0 && (G.endIn -= dt) <= 0) {
      show('order', ''); show('hint', '')
      const best = Math.max(G.money, Golem.store.get('best', 0)); Golem.store.set('best', best)
      flow.over({ score: G.money, best })
    }
    return
  }
  if (G.mode === 'talk') return updateTalk()
  if (G.mode === 'shift') return updateShift(dt)
  if (G.mode === 'mirror') {
    // без подсказки: она закрывала реплику; выход по E или кнопке «Действие»
    show('hint', '')
    if (Pad.action()) { G.overlay.forEach((o) => o.destroy()); goToBed() }
    return
  }
  if (G.busy > 0) {
    show('hint', '')
    if ((G.busy -= dt) <= 0) { poseFox(0); const f = G.after; G.after = null; if (f) f() }
    return
  }
  const lying = G.fox.angle !== 0
  const dir = lying ? 0 : Pad.dir() || Math.sign(Math.round(Golem.input.axis().x * 2))
  if (dir) {
    G.x = Golem.clamp(G.x + dir * (G.stage.startsWith('to') ? 300 : 220) * dt, G.min, G.max)
    G.fox.x = G.x; faceFox(dir); G.step += dt
    poseFox(1 + (Math.floor(G.step * 6) % 2))
  } else if (!lying) poseFox(0)
  updateAir(dt, !!dir && G.x > G.min && G.x < G.max)
  if (G.smoke) {
    const side = G.side
    const mouth = G.anim ? 120 : 94
    G.cig.setPosition(G.x + side * 38, FLOOR - mouth)
    if ((G.smoke.t -= dt) <= 0) {
      G.smoke.t = 0.6
      const p = scene.add.circle(G.x + side * 45, FLOOR - mouth - 3, 3, 0xc8c8d0, 0.5).setDepth(8)
      scene.tweens.add({ targets: p, y: p.y - 45, x: p.x - side * 12, scale: 3, alpha: 0, duration: 1400, onComplete: () => p.destroy() })
    }
  }
  const ev = G.event
  if (ev && Math.abs(G.x - ev.x) < 45) {
    show('hint', ev.text + ' (можно пройти мимо)')
    if (Pad.action()) { G.event = null; poseFox(0); ev.fn() }
    return
  }
  const t = G.task
  if (!t) return
  const near = Math.abs(G.x - t.x) < 40
  show('hint', near ? t.text : (t.x > G.x ? 'Иди вправо →' : '← Иди влево') + ' (' + t.text.slice(4) + ')')
  if (near && Pad.action()) { G.task = null; t.fn() }
}

function launch () {
  Soundtrack.reset()
  if (game) return reset()
  game = new Phaser.Game({
    type: Phaser.AUTO, width: W, height: H, pixelArt: true, transparent: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: {
      key: 'play',
      preload () {
        for (const [k, path] of Object.entries(window.GOLEM_ART)) if (path && !k.startsWith('bg-')) this.load.image(k, path)
        Golem.frames2d.load(this, FRAMES)
        for (const [k, path] of Object.entries(FRAMES)) this.load.json('meta-' + k, path)
      },
      create () {
        scene = this
        // если ленты «стоит» нет, стоящий персонаж держит первый кадр шага
        this.events.on('prerender', () => { for (const o of this.children.list) if (o.anim && !o.moving && !o.hasIdle) o.setFrame(0, false, false) })
        reset()
      }
    }
  })
}
const overlays = (v) => ['hint', 'order', 'panel', 'pad'].forEach((id) => { el(id).style.visibility = v })

// нажатие по подсказке тоже выполняет действие
el('hint').addEventListener('pointerdown', (e) => { e.preventDefault(); Pad.tap() })
Golem.test.state(() => G && scene ? {
  mode: G.mode, x: G.x, target: G.task ? G.task.x : null, busy: G.busy > 0, phase: G.phase,
  hold: !!G.hold, trust: G.trust, mood: G.mood, order: G.order, cooking: G.cooking.length, goal: G.goal, today: G.today, stars: G.stars.join(), dinner: G.dinner, served: G.served, lives: G.lives, score: G.money, day: G.day + 1, own: G.own.join(), won: G.won, lost: G.lost, energy: G.energy, drank: G.drank, combo: G.combo, tips: G.tips
} : { mode: 'load' })
Golem.test.focus('shop', () => { G.day = 3; G.money = 3000; G.today = 900; G.stars = [3, 2, 2]; shop() })
Golem.test.focus('late', () => { G.day = 4; G.own = ['rug', 'plant', 'lamp', 'coffee', 'bed', 'tv']; G.up = { note: 2, grill: 1, trays: 1, calm: 1 }; diner(false); dress('uni'); counter(); startShift() })
Golem.test.focus('street', () => street(true))
Golem.test.focus('choose', () => { G.day = 1; G.money = 420; chooseStart() })
Golem.test.focus('bed', () => { G.hold = true; home(true) })
Golem.test.focus('walk', () => { G.hold = true; street(true) })
Golem.test.focus('room', () => { G.own = ['rug', 'plant', 'lamp', 'coffee', 'bed', 'tv', 'poster']; G.hold = true; home(true) })
Golem.test.focus('diner', () => { G.hold = true; diner(false) })
// магазин остаётся на экране: бот только покупает и не уходит
Golem.test.focus('catalog', () => { G.day = 3; G.money = 3000; G.today = 900; G.stars = [3, 2, 2]; G.tab = 'home'; G.hold = true; shop() })
Golem.test.focus('tired', () => { G.day = 4; diner(false); dress('uni'); counter(); startShift(); G.energy = 30 })
Golem.test.focus('event', () => { G.hold = true; street(true); G.x = G.fox.x = 1110; G.event.fn(); G.event = null })
Golem.test.focus('mirror', () => { G.hold = true; home(true); mirror() })
Golem.test.focus('finale', () => { G.day = 4; finale() })
// смена с первого разговора: менеджер, затем гость
Golem.test.focus('talk', () => { G.day = 0; diner(false); dress('uni'); counter(); G.tipMod = 1; managerTalk(startShift) })
loop = Golem.loop(update, placeBackdrop)
flow = Golem.flow({
  title: 'Спасибо за заказ', subtitle: 'Пять ночных смен Винсента: заработай и обустрой дом', lang: 'ru',
  controls: ['Кнопки ◀ ▶ или A/D: идти', 'Кнопка «Действие» или E: действие', '1–5 или мышь: собрать заказ по памяти', 'C: выпить кофе, раз за смену', 'R: заглянуть в блокнот (после покупки)'],
  loop, music: 'retro', orientation: 'landscape', start: launch, mainMenu: { layout: 'poster' },
  pause: () => { overlays('hidden'); if (scene) scene.scene.pause() },
  resume: () => { overlays(''); if (scene) scene.scene.resume() }
})
