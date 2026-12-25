// Разговоры, случаи на улице и атмосфера ночи

// ---------- разговор с двумя ответами ----------
// choices: [{ t: ответ лиса, reply: что сказали в ответ, fn }]
function talk (who, line, choices, done) {
  G.talk = { who, line, choices, done, back: G.mode, picked: null }
  G.mode = 'talk'; show('hint', '')
  show('order', '<b>' + who + '</b>: ' + line)
  show('panel', '<div class="tray">Что ответить? (клавиши 1 и 2)</div><div class="row">' +
    choices.map((c, i) => '<button class="say" data-a="' + i + '">' + (i + 1) + '. ' + c.t + '</button>').join('') + '</div>')
}
function answer (a) {
  const t = G.talk
  if (!t) return
  if (t.picked) {
    if (a !== 'ok') return
    G.talk = null; G.mode = t.back; show('order', ''); show('panel', '')
    if (t.done) t.done()
    return
  }
  const c = t.choices[+a]
  if (!c) return
  t.picked = c
  const note = c.fn ? c.fn() : ''
  Golem.sound.play('tap')
  show('order', '<b>' + t.who + '</b>: ' + c.reply + (note ? '<br><small>' + note + '</small>' : ''))
  show('panel', '<div class="row"><button class="ok" data-a="ok">Дальше<small>E / Enter</small></button></div>')
}
function updateTalk () {
  if (Golem.input.pressed('i1')) return answer('0')
  if (Golem.input.pressed('i2')) return answer('1')
  if (Golem.input.pressed('action')) answer('ok')
}

// награды; возвращают подпись под ответом
const kind = (n = 1) => { G.trust += n }
const coins = (n) => { G.money += n; sfx('cash-register-ka-ching'); return (n > 0 ? '+' : '') + n + ' ₽' }
const mood = (n) => { G.mood += n; Golem.sound.play('powerup'); return 'Настроение: ' + (n > 0 ? '+' : '') + n + ' к бодрости на смене' }
const tipRate = (k) => { G.tipMod *= k; return 'Чаевые в эту смену ' + (k > 1 ? '+' : '−') + Math.round(Math.abs(k - 1) * 100) + '%' }

// ---------- менеджер: перед каждой сменой ----------
const BOSS = 'Менеджер Барсук'
const MANAGER = [
  ['Новая неделя, Винсент. Улыбаться гостям сегодня будешь?', 'Постараюсь, шеф.', 'Вот это настрой.', 'Если они первыми.', 'Ну-ну. Гости это чувствуют.'],
  ['Добавили чизбургер. Будешь предлагать его всем?', 'Предложу с удовольствием.', 'Люблю такой подход.', 'Пусть сами читают меню.', 'Читать они не любят.'],
  ['Кофемашина капризничает. Посмотришь?', 'Посмотрю.', 'Спасибо, выручил.', 'Это не моя работа.', 'Тут всё наша работа.'],
  ['Ты бледный. Справишься сегодня?', 'Справлюсь. Спасибо, что спросили.', 'Держись. Если что, я рядом.', 'Как обычно.', 'Как обычно так как обычно.'],
  ['Пятница. Неделя была тяжёлой, да?', 'Зато команда хорошая.', 'Рад слышать. Дожмём!', 'Скорее бы домой.', 'Понимаю. Доработай красиво.']
]
function managerTalk (done) {
  const m = MANAGER[G.day]
  talk(BOSS, m[0], [
    { t: m[1], reply: m[2], fn: () => { kind(); return tipRate(1.15) } },
    { t: m[3], reply: m[4], fn: () => mood(10) }
  ], done)
}

// ---------- постоянный гость: один разговор за смену, номер гостя равен дню ----------
const REGULARS = [
  ['Опять ночная? Выглядишь так же, как я.', 'Значит, нам обоим нужен отпуск.', 'Ха. Точно подмечено.', 'Заказывайте.', 'Ладно, ладно.'],
  ['Я опаздываю на поезд! Успеете?', 'Успею, не волнуйтесь.', 'Ой, спасибо вам!', 'Очередь для всех одна.', 'Мда. Ну и сервис.'],
  ['Проснулся, а уже осень. Что у вас вкусного?', 'Всё. Особенно то, что горячее.', 'Уговорил, Винсент.', 'Всё написано на стене.', 'Неразговорчивый…'],
  ['Мрр. Вчера ты перепутал соус.', 'Простите, сегодня буду внимательнее.', 'Мрр. Прощаю.', 'У нас нет соусов.', 'Эй. Не дерзи мне.'],
  ['Последняя доставка на неделе. А у тебя?', 'И у меня. Удачи на дороге!', 'И тебе, Винсент!', 'Не отвлекайте.', 'Молчу, молчу.']
]
function regularTalk (done) {
  const r = REGULARS[G.day]
  talk(G.guest.name, r[0], [
    { t: r[1], reply: r[2], fn: () => { kind(); return tipRate(1.2) } },
    { t: r[3], reply: r[4], fn: () => tipRate(0.85) }
  ], done)
}

// ---------- случаи на улице: один за прогулку, можно пройти мимо ----------
const EVENTS = [
  {
    hint: 'E — посмотреть, кто мяукает',
    draw (x) {
      const y = FLOOR - 2
      rect(x - 22, y - 16, 44, 16, 0x7a5a36).setDepth(4)
      scene.add.ellipse(x, y - 20, 22, 18, 0x9a9aa6).setDepth(4)
      scene.add.circle(x + 6, y - 32, 9, 0x9a9aa6).setDepth(4)
      for (const d of [0, 11]) scene.add.triangle(x + d, y - 42, 0, 8, 4, 0, 8, 8, 0x9a9aa6).setDepth(4)
      for (const d of [3, 9]) rect(x + d, y - 34, 2, 2, 0x8fe070).setDepth(4)
    },
    open: (done) => talk('Котёнок', 'Мяу… (Сидит один в мокрой коробке.)', [
      { t: 'Отнести под навес к маме', reply: 'Мрр! (Мама-кошка уже искала его.)', fn: () => { kind(2); return mood(15) } },
      { t: 'Поискать, нет ли чего в коробке', reply: 'Мяу. (На дне лежали монеты.)', fn: () => coins(60) }
    ], done)
  },
  {
    hint: 'E — подойти к соседу',
    draw (x) { faceBeast(animal(x, 'raccoon', 'coat', FLOOR - 16).setDepth(4), -1) },
    open: (done) => talk('Сосед Енот', 'Винсент! Поможешь донести пакеты до крыльца?', [
      { t: 'Давай сюда.', reply: 'Выручил! Держи на кофе.', fn: () => { kind(2); return coins(80) } },
      { t: 'Извини, еле стою.', reply: 'Бывает. Отдыхай, сосед.', fn: () => mood(5) }
    ], done)
  },
  {
    hint: 'E — подойти к автомату',
    draw (x) {
      rect(x - 30, FLOOR - 130, 60, 130, 0x8a2a30).setDepth(4)
      rect(x - 23, FLOOR - 120, 34, 74, 0x9fe0f0).setDepth(4)
      for (let i = 0; i < 9; i++) rect(x - 19 + (i % 3) * 10, FLOOR - 112 + Math.floor(i / 3) * 24, 7, 14, [0xe8b23a, 0x6fd05a, 0xe0503a][i % 3]).setDepth(4)
      rect(x - 20, FLOOR - 32, 40, 12, 0x14100e).setDepth(4)
    },
    open: (done) => talk('Автомат', 'Банка застряла. Гудит и мигает.', [
      { t: 'Купить газировку (50 ₽)', reply: 'Дзынь! Выпали сразу две.', fn: () => { if (G.money < 50) return 'Не хватает денег'; return coins(-50) + ', ' + mood(20) } },
      { t: 'Стукнуть по боку', reply: 'Звяк! Высыпалась чья-то сдача.', fn: () => coins(40) }
    ], done)
  }
]
function streetEvent (toWork) {
  const e = EVENTS[(G.day * 2 + (toWork ? 0 : 1)) % EVENTS.length], x = 1150
  e.draw(x)
  const mark = label(x, FLOOR - 160, '!', '#ffcf80', 30).setDepth(9)
  scene.tweens.add({ targets: mark, y: mark.y - 8, duration: 500, yoyo: true, repeat: -1 })
  G.event = { x, text: e.hint, fn: () => e.open(() => mark.destroy()) }
}

// ---------- атмосфера ----------
function atmosphere (len, pic) {
  const air = G.air = { lamps: [], windows: [], t: 0, idle: 0, breath: 0, step: 0 }
  // окна зажигаются и гаснут (только на нарисованных домах)
  for (let x = 0, i = 0; !pic && x < len; x += 210, i++) {
    const top = 90 + (i * 47) % 100
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) {
      const wx = x + 24 + a * 58, wy = top + 20 + b * 52
      if (wy + 30 < FLOOR - 42 && (a + b + i) % 3 === 0) air.windows.push(rect(wx, wy, 28, 30, 0xf0b25a, 0))
    }
  }
  for (let x = 300; x < len; x += 420) {
    rect(x, 180, 6, 190, 0x44404a)
    const bulb = rect(x - 10, 172, 26, 10, 0xffd27a)
    const halo = scene.add.circle(x + 3, 185, 60, 0xffc060, 0.14)
    const cone = scene.add.triangle(x + 3, FLOOR - 80, 70, 0, 0, 210, 140, 210, 0xffc060, 0.07)
    const glare = []
    for (let k = 0; k < 9; k++) {
      const s = rect(x - 16 + (k % 3) * 5, FLOOR + 27 + k * 5, 32 - k * 2, 2, 0xffc060, 0.5 - k * 0.04)
      scene.tweens.add({ targets: s, x: s.x + 6, duration: 700 + k * 90, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
      glare.push(s)
    }
    air.lamps.push([bulb, halo, cone, ...glare])
  }
  // морось
  for (let i = 0; i < 110; i++) {
    const d = rect(0, 0, 1, 9, 0x9fb4d8, 0.35).setDepth(11).setScrollFactor(0)
    d.setPosition(Golem.rand(0, W), Golem.rand(-H, 0))
    scene.tweens.add({ targets: d, y: d.y + H + 40, x: d.x - 40, duration: Golem.rand(700, 1000), delay: Golem.rand(0, 900), repeat: -1 })
  }
}
function updateAir (dt, walking) {
  const air = G.air
  if (!air) return
  if ((air.t -= dt) <= 0) {
    air.t = Golem.rand(0.25, 0.9)
    const lamp = Golem.pick(air.lamps)
    scene.tweens.add({ targets: lamp, alpha: 0.2, duration: 60, yoyo: true, repeat: 1 })
    if (air.windows.length && Math.random() < 0.6) {
      const w = Golem.pick(air.windows)
      scene.tweens.add({ targets: w, fillAlpha: w.fillAlpha > 0.5 ? 0 : 0.95, duration: 500 })
    }
  }
  if (walking) {
    air.idle = 0
    if ((air.step -= dt) <= 0) { air.step = 0.3; Golem.sound.play('step_stone', { vol: 0.45 }) }
  } else if ((air.idle += dt) > 1.5 && (air.breath -= dt) <= 0) {
    // стоит без дела: долгий выдох дыма
    air.breath = 3
    for (let i = 0; i < 7; i++) {
      const p = scene.add.circle(G.x + G.side * (G.anim ? 30 : 36), FLOOR - (G.anim ? 122 : 90), 3, 0xd0d0d8, 0.5).setDepth(8)
      scene.tweens.add({ targets: p, x: p.x + G.side * (25 + i * 9), y: p.y - 20 - i * 6, scale: 4, alpha: 0, delay: i * 90, duration: 1300, onComplete: () => p.destroy() })
    }
  }
}
