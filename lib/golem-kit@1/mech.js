/*
 * golem-kit@1/mech.js: механики-кирпичики жанров Роблокса для игр Golem.
 *
 * Обычный скрипт (как look2d.js), подключается после golem-kit.js и ставит
 * Golem.mech. Обычный, а не ES-модуль: одинаково подходит 2D-игре на Phaser
 * (обычные скрипты) и 3D-игре на three.js (модуль читает window.Golem.mech),
 * не требует заголовка CORS для модулей и грузится в тестах через vm.
 *
 * Логика не знает про рендер: позиции: числа { x, y, z } (в 2D z нет, y вниз
 * как на экране), игра сама ставит спрайты и меши по ним. Где без рендера
 * нельзя (полоска здоровья, темнота, окно магазина), есть маленькие помощники
 * для Phaser/canvas и для three (THREE передаёт игра).
 *
 * Каждая механика отдаёт state(): простые значения для Golem.test.state, и у
 * больших (obby, gates) есть autoplay(bot): бот играет тем же вводом, что
 * человек. Числа по умолчанию взяты из документации Роблокса (Humanoid:
 * скорость 16, прыжок 7.2 stud при росте около 5 stud, гравитация 196.2) и
 * из разборов жанров: docs/golem-roblox.md.
 *
 * Баланс: числа игры в таблице js/balance.js (M.balance(BAL, level)), числа
 * механик по формулам (M.balance.curve, M.balance.hp, M.gates.numbers),
 * state().balance: метрики для отчёта бота (docs/golem-plan.md, «Баланс: сделано»).
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  // blocks.js мог встать раньше и уже положить свои детали в Golem.mech: дополняем тот же объект.
  if (G.mech && G.mech.gates) return
  const M = G.mech || {}
  const doc = root.document
  const mem = {}
  const store = {
    get: (k, f) => (G.store ? G.store.get(k, f) : k in mem ? mem[k] : f),
    set: (k, v) => (G.store ? G.store.set(k, v) : (mem[k] = v)),
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const lerp = (a, b, t) => a + (b - a) * t
  const r2 = (v) => Math.round(v * 100) / 100
  const lang = () => String((doc && doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2).toLowerCase()
  const T = {
    ru: { shop: 'Магазин', close: 'Закрыть', max: 'макс.', lvl: 'ур.', records: 'Ваши рекорды', local: 'Хранятся на этом устройстве', none: 'Пока пусто', daily: 'Ежедневная награда', day: 'День', take: 'Забрать', later: 'Завтра будет новая', pistol: 'Пистолет', rifle: 'Автомат', shotgun: 'Дробовик', minigun: 'Пулемёт', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      flintlock: 'Пистоль', musket: 'Мушкет', blunderbuss: 'Мушкетон', volley: 'Картечница', bow: 'Лук', crossbow: 'Арбалет', staff: 'Магический посох', firestaff: 'Огненный посох', // golem-ru-ok: словарь слов для игрока, рядом en и pt
      blaster: 'Бластер', laserrifle: 'Лазерная винтовка', plasma: 'Плазмомёт', pulse: 'Лазерный пулемёт', harpoon: 'Гарпун', speargun: 'Подводное ружьё', trident: 'Трезубец', harpooncannon: 'Гарпунная пушка' }, // golem-ru-ok: словарь слов для игрока, рядом en и pt
    en: { shop: 'Shop', close: 'Close', max: 'max', lvl: 'lv.', records: 'Your records', local: 'Saved on this device', none: 'Nothing yet', daily: 'Daily reward', day: 'Day', take: 'Claim', later: 'Come back tomorrow', pistol: 'Pistol', rifle: 'Rifle', shotgun: 'Shotgun', minigun: 'Minigun',
      flintlock: 'Flintlock', musket: 'Musket', blunderbuss: 'Blunderbuss', volley: 'Volley gun', bow: 'Bow', crossbow: 'Crossbow', staff: 'Magic staff', firestaff: 'Fire staff',
      blaster: 'Blaster', laserrifle: 'Laser rifle', plasma: 'Plasma gun', pulse: 'Laser minigun', harpoon: 'Harpoon', speargun: 'Speargun', trident: 'Trident', harpooncannon: 'Harpoon cannon' },
    pt: { shop: 'Loja', close: 'Fechar', max: 'máx.', lvl: 'nv.', records: 'Seus recordes', local: 'Salvos neste aparelho', none: 'Nada ainda', daily: 'Prêmio diário', day: 'Dia', take: 'Pegar', later: 'Volte amanhã', pistol: 'Pistola', rifle: 'Fuzil', shotgun: 'Escopeta', minigun: 'Metralhadora',
      flintlock: 'Garrucha', musket: 'Mosquete', blunderbuss: 'Bacamarte', volley: 'Arma de salva', bow: 'Arco', crossbow: 'Besta', staff: 'Cajado mágico', firestaff: 'Cajado de fogo',
      blaster: 'Blaster', laserrifle: 'Fuzil laser', plasma: 'Arma de plasma', pulse: 'Metralhadora laser', harpoon: 'Arpão', speargun: 'Arbalete', trident: 'Tridente', harpooncannon: 'Canhão de arpão' },
  }
  const word = (k) => (T[lang()] || T.en)[k]
  // Подписчики событий: on('die', fn); emit зовёт их без падения игры.
  function events(obj) {
    const ls = {}
    obj.on = (name, fn) => { (ls[name] = ls[name] || []).push(fn); return obj }
    return (name, a, b) => { (ls[name] || []).forEach((fn) => { try { fn(a, b) } catch (e) { if (root.console) root.console.error(e) } }) }
  }
  const P3 = (p) => (Array.isArray(p) ? { x: +p[0] || 0, y: +p[1] || 0, z: +p[2] || 0 } : { x: +p.x || 0, y: +p.y || 0, z: +p.z || 0 })
  // Случайность с зерном: уровни и волны одинаковые при каждом запуске (и в тестах).
  function rng(seed) {
    let s = (seed >>> 0) || 1
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  }
  M.rng = rng

  // ---------- общее: цены, числа, кошелёк ----------

  // Цена уровня level: base * growth^level (рост 1.07–1.15 у idle-игр, 1.5 у прокачки симуляторов).
  M.price = (base, growth, level) => Math.round(base * Math.pow(growth || 1.15, level || 0))
  // 1234 → 1.2K, 5600000 → 5.6M: короткие числа для симуляторов.
  M.fmt = (n) => {
    n = +n || 0
    const a = Math.abs(n), u = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi']
    if (a < 1000) return String(Math.floor(n) === n ? n : Math.floor(n))
    const i = Math.min(u.length - 1, Math.floor(Math.log10(a) / 3))
    const v = n / Math.pow(1000, i)
    return (v >= 100 ? Math.floor(v) : Math.floor(v * 10) / 10) + u[i]
  }
  // 65.25 → '1:05.2'
  M.clock = (sec) => {
    if (sec == null || !isFinite(sec)) return '-'
    const s = Math.max(0, sec), m = Math.floor(s / 60), r = s - m * 60
    return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1)
  }

  // ---------- баланс: таблица по уровням, формулы, метрики для бота ----------

  // Все числа баланса игры лежат в js/balance.js одной таблицей: window.BAL = [{ строка уровня 1 },
  // { уровня 2 }, ...] или { общее, levels: [...] }. M.balance(BAL, level) → строка уровня (дальше
  // последней — последняя) поверх общего. Механики набора берут её опциями: M.gates({ level, ...row }).
  const median = (list) => {
    if (!list.length) return null
    const a = list.slice().sort((x, y) => x - y), m = a.length >> 1
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
  }
  const pick = (v, level) => (Array.isArray(v) ? v[clamp((level || 1) - 1, 0, v.length - 1)] : v)
  M.balance = (table, level) => {
    if (!table || typeof table !== 'object') return {}
    const rows = Array.isArray(table) ? table : table.levels
    const row = Object.assign({}, Array.isArray(rows) && rows.length ? pick(rows, level) : null)
    if (Array.isArray(table)) return row
    const base = Object.assign({}, table)
    delete base.levels
    return Object.assign(base, row)
  }
  // Ровная кривая сложности: first на первом уровне, дальше в k раз за уровень (по умолчанию 1.15), не выше max.
  M.balance.curve = (level, first, k, max) => {
    const v = (+first || 0) * Math.pow(k == null ? 1.15 : +k, Math.max(0, (level || 1) - 1))
    return max == null ? v : Math.min(+max, v)
  }
  // Здоровье, которое урон dps в секунду снимает за seconds секунд: враг не «с одного выстрела»,
  // босс живёт столько, сколько задумано (8–12 с), при любом числе стрелков.
  M.balance.hp = (dps, seconds) => Math.max(1, Math.round((+dps || 0) * (+seconds || 0)))
  M.balance.at = pick
  M.balance.median = median
  // Метрики баланса для отчёта бота: Golem.test.state(() => ({ ..., balance: bm.state() })).
  // update(dt, squad) каждый кадр; hit(e) первое попадание; kill(e, left) смерть (left > 0: в толпе
  // ещё есть, следующий считается от этой смерти); boss(e) кто босс; death(n) погиб игрок или n бойцов;
  // end(won) конец уровня. state() → { levelTime, bossTtk, enemyTtk (медиана), squadPeak, squadEnd,
  // growth (пик / старт), deaths, win }, только известное.
  M.balance.meter = () => {
    let t = 0, start = null, peak = 0, last = null, deaths = 0, win = null, done = false
    let bossObj = null, bossT0 = null, bossTtk = null
    const lives = [], since = new Map()
    const bm = {
      update(dt, squad) {
        if (done) return bm
        t += Math.max(0, +dt || 0)
        if (squad != null && isFinite(squad)) { if (start == null) start = +squad; peak = Math.max(peak, +squad); last = +squad }
        return bm
      },
      hit(e) {
        if (done) return bm
        if (!since.has(e)) since.set(e, t)
        if (e === bossObj && bossT0 == null) bossT0 = t
        return bm
      },
      kill(e, left) {
        if (done) return bm
        const t0 = since.has(e) ? since.get(e) : t
        if (e != null && e === bossObj) bossTtk = t - (bossT0 == null ? t0 : bossT0)
        else { lives.push(t - t0); if (lives.length > 400) lives.shift() }
        if (left > 0) since.set(e, t); else since.delete(e)
        return bm
      },
      boss(e) { if (e !== bossObj) { bossObj = e; bossT0 = null } return bm },
      death(n) { if (!done) deaths += n == null ? 1 : Math.max(0, +n || 0); return bm },
      end(won) { if (!done) { win = !!won; done = true } return bm },
      time: () => t,
      state() {
        const out = { levelTime: r2(t) }
        if (bossTtk != null) out.bossTtk = r2(bossTtk)
        else if (bossObj && bossObj.max > 0 && bossT0 != null) out.bossLeft = r2(clamp(bossObj.hp / bossObj.max, 0, 1))
        if (lives.length) out.enemyTtk = r2(median(lives))
        if (start != null) Object.assign(out, { squadPeak: peak, squadEnd: last, growth: r2(peak / Math.max(1, start)) })
        out.deaths = deaths
        if (win != null) out.win = win
        return out
      },
    }
    return bm
  }

  // wallet('coins', 0): монеты; ключ null: без сохранения. on(fn) зовётся при каждом изменении.
  M.wallet = (key, start) => {
    const k = key === undefined ? 'coins' : key
    const w = { value: k ? +store.get(k, start || 0) || 0 : start || 0 }
    const emit = events(w)
    const save = () => { if (k) store.set(k, w.value); emit('change', w.value) }
    w.add = (n) => { w.value = Math.max(0, w.value + (+n || 0)); save(); return w.value }
    w.can = (n) => w.value >= n
    w.spend = (n) => { if (!(n >= 0) || w.value < n) return false; w.value -= n; save(); return true }
    w.set = (v) => { w.value = Math.max(0, +v || 0); save(); return w.value }
    const on = w.on
    w.on = (fn, b) => (typeof fn === 'function' ? on('change', fn) : on(fn, b))
    return w
  }

  // ---------- окно в стиле набора: магазин, рекорды, награда ----------

  let cssDone = false
  function css() {
    if (cssDone || !doc) return
    cssDone = true
    const s = doc.createElement('style')
    s.textContent = '.golem-mlist{margin-top:14px;display:grid;gap:8px;text-align:left}' +
      '.golem-mrow{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:14px;background:rgba(127,127,127,.14)}' +
      '.golem-mrow i{font-style:normal;font-size:26px;width:34px;text-align:center}.golem-mrow div{flex:1;min-width:0;line-height:1.25}' +
      '.golem-mrow small{display:block;opacity:.7;font-size:13px}' +
      '.golem-card .golem-mbuy{margin:0;min-width:0;min-height:44px;padding:0 14px;font-size:16px}' +
      '.golem-mbuy:disabled{opacity:.45;cursor:default}.golem-mday{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:14px}' +
      '.golem-mday span{min-width:44px;padding:6px 4px;border-radius:10px;background:rgba(127,127,127,.16);font-size:13px}.golem-mday span.on{outline:3px solid currentColor}' +
      '.golem-mdark{position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:5}'
    ;(doc.head || doc.documentElement).appendChild(s)
  }
  function tag(t, cls, parent, text) {
    const e = doc.createElement(t)
    if (cls) e.className = cls
    if (text != null) e.textContent = text
    if (parent) parent.appendChild(e)
    return e
  }
  // Экран набора со своим содержимым (Golem.screens.show + content). без набора сразу resolve.
  function panel(o, fill) {
    if (!G.screens || !doc) return Promise.resolve()
    css()
    return G.screens.show(Object.assign({ button: word('close') }, o, { content: (card, api) => fill(card, api) }))
  }

  // shop({ wallet, key, items: [{ id, name, icon, base, growth, max, info(level) }] }): уровни прокачки
  // с ростом цены. open() показывает окно; купить можно и из кода: buy(id).
  M.shop = (o) => {
    o = o || {}
    const wallet = o.wallet || M.wallet(null, 0)
    const key = o.key === undefined ? 'shop' : o.key
    const levels = Object.assign({}, key ? store.get(key, {}) : {})
    const items = (o.items || []).map((it) => Object.assign({ base: 10, growth: 1.5, max: 0 }, it))
    const find = (id) => items.find((it) => it.id === id)
    const s = { wallet, items }
    const emit = events(s)
    s.level = (id) => levels[id] || 0
    s.maxed = (id) => { const it = find(id); return !!it && it.max > 0 && s.level(id) >= it.max }
    s.price = (id) => { const it = find(id); return it && !s.maxed(id) ? M.price(it.base, it.growth, s.level(id)) : Infinity }
    s.buy = (id) => {
      const p = s.price(id)
      if (!isFinite(p) || !wallet.spend(p)) return false
      levels[id] = s.level(id) + 1
      if (key) store.set(key, levels)
      emit('buy', find(id), levels[id])
      if (G.sound) G.sound.play('powerup')
      return true
    }
    s.reset = () => { Object.keys(levels).forEach((k) => delete levels[k]); if (key) store.set(key, levels) }
    s.state = () => ({ coins: wallet.value, items: items.map((it) => ({ id: it.id, level: s.level(it.id), price: isFinite(s.price(it.id)) ? s.price(it.id) : null, can: wallet.value >= s.price(it.id) })) })
    // Окно: строка на товар, кнопка с ценой; бот жмёт её через M.tapEl(bot, '[data-buy="id"]').
    s.open = (opts) => panel(Object.assign({ title: word('shop') }, opts), (card, api) => {
      const list = tag('div', 'golem-mlist')
      card.insertBefore(list, api.button)
      const coins = tag('div', 'golem-sub', null)
      card.insertBefore(coins, list)
      const rows = items.map((it) => {
        const row = tag('div', 'golem-mrow', list)
        tag('i', '', row, it.icon || '★')
        const txt = tag('div', '', row)
        const b = tag('button', 'golem-btn golem-mbuy', row)
        b.type = 'button'
        b.setAttribute && b.setAttribute('data-buy', it.id)
        b.addEventListener('click', (e) => { e.stopPropagation(); s.buy(it.id); draw() })
        return { it, txt, b }
      })
      function draw() {
        coins.textContent = '🪙 ' + M.fmt(wallet.value)
        rows.forEach(({ it, txt, b }) => {
          const lv = s.level(it.id), p = s.price(it.id)
          txt.textContent = ''
          tag('b', '', txt, it.name || it.id)
          tag('small', '', txt, (it.info ? it.info(lv) + ' · ' : '') + word('lvl') + ' ' + lv + (it.max ? '/' + it.max : ''))
          b.textContent = isFinite(p) ? '🪙 ' + M.fmt(p) : word('max')
          b.disabled = !isFinite(p) || wallet.value < p
        })
      }
      draw()
    })
    return s
  }

  // records('best', { lower: true, max: 10 }): таблица рекордов на этом устройстве (сети нет).
  // lower: меньше лучше (время забега). add(value, label) → место 1.. или 0, если не попал.
  M.records = (key, o) => {
    o = o || {}
    const k = (key || 'records') + ':top', max = o.max || 10
    let list = (store.get(k, []) || []).filter((r) => r && isFinite(r.v))
    const better = (a, b) => (o.lower ? a < b : a > b)
    const rec = {
      list: () => list.map((r) => Object.assign({}, r)),
      best: () => (list.length ? list[0].v : null),
      add(v, label) {
        if (!isFinite(v)) return 0
        const at = Date.now()
        list = list.concat({ v, label: label || '', at }).sort((a, b) => (better(a.v, b.v) ? -1 : better(b.v, a.v) ? 1 : a.at - b.at)).slice(0, max)
        store.set(k, list)
        const i = list.findIndex((r) => r.at === at && r.v === v)
        return i + 1
      },
      clear() { list = []; store.set(k, list) },
      show: (opts) => panel(Object.assign({ title: word('records'), text: word('local') }, opts), (card, api) => {
        const box = tag('div', 'golem-mlist')
        card.insertBefore(box, api.button)
        const fmt = (opts && opts.format) || (o.lower ? M.clock : M.fmt)
        if (!list.length) tag('div', 'golem-mrow', box, word('none'))
        list.forEach((r, i) => { const row = tag('div', 'golem-mrow', box); tag('i', '', row, i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)); tag('div', '', row, r.label || ''); tag('b', '', row, fmt(r.v)) })
      }),
    }
    return rec
  }

  // daily('daily', { rewards: [10, 20, ...] }): награда раз в сутки по местной дате, серия дней.
  // Пропуск дня обнуляет серию. now для тестов (Date или число мс).
  const dayNo = (now) => { const d = now == null ? new Date() : new Date(now); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) }
  M.daily = (key, o) => {
    o = o || {}
    const k = key || 'daily', rewards = o.rewards || [10, 20, 30, 50, 75, 100, 200]
    const read = () => store.get(k, { last: null, streak: 0 }) || { last: null, streak: 0 }
    const d = {
      check(now) {
        const s = read(), today = dayNo(now)
        const ready = s.last == null || today > s.last
        const streak = !ready ? s.streak : s.last === today - 1 ? s.streak + 1 : 1
        return { ready, day: ((streak - 1) % rewards.length) + 1, streak, amount: ready ? rewards[(streak - 1) % rewards.length] : 0 }
      },
      claim(now) {
        const c = d.check(now)
        if (!c.ready) return 0
        store.set(k, { last: dayNo(now), streak: c.streak })
        if (o.wallet) o.wallet.add(c.amount)
        return c.amount
      },
      show(opts) {
        const c = d.check()
        return panel(Object.assign({ title: word('daily'), text: c.ready ? '+' + c.amount + ' 🪙' : word('later'), button: c.ready ? word('take') : word('close') }, opts), (card, api) => {
          const row = tag('div', 'golem-mday')
          card.insertBefore(row, api.button)
          rewards.forEach((r, i) => tag('span', i + 1 === c.day ? 'on' : '', row, word('day') + ' ' + (i + 1) + '\n' + r))
        }).then((v) => (c.ready ? d.claim() : 0))
      },
    }
    return d
  }

  // ---------- помощники рендера ----------

  // Полоска здоровья: Phaser Graphics или CanvasRenderingContext2D. ratio 0..1, цвет от зелёного к красному.
  M.hpColor = (r) => (r > 0.6 ? '#4cd964' : r > 0.3 ? '#ffcc00' : '#ff3b30')
  M.bar = (g, x, y, w, h, ratio, color) => {
    const r = clamp(+ratio || 0, 0, 1), c = color || M.hpColor(r)
    if (typeof g.fillStyle === 'function') {
      const n = (hex) => parseInt(hex.slice(1), 16)
      g.fillStyle(0x000000, 0.55).fillRect(x - 1, y - 1, w + 2, h + 2)
      g.fillStyle(n(c), 1).fillRect(x, y, w * r, h)
    } else {
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x - 1, y - 1, w + 2, h + 2)
      g.fillStyle = c; g.fillRect(x, y, w * r, h)
    }
  }
  // Полоска над 3D-объектом: два спрайта, всегда лицом к камере. set(ratio).
  // Оба на оси объекта, левый край сдвигом центра спрайта (в экранных осях): полоска над серединой
  // и у повёрнутого объекта (босс лицом к игроку, rotation.y = π), а не сбоку от него.
  M.bar3d = (THREE, parent, o) => {
    o = o || {}
    const w = o.w || 1, h = o.h || 0.12, y = o.y == null ? 2 : o.y
    const mk = (col, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: col, transparent: true, opacity: op, depthTest: false, toneMapped: false })); s.center.set(0.5, 0.5); s.renderOrder = 20; s.position.set(0, y, 0); s.scale.set(w, h, 1); parent.add(s); return s }
    const back = mk('#000000', 0.55), front = mk('#4cd964', 1)
    return { back, front, set(r) { r = clamp(+r || 0, 0, 1); const k = Math.max(0.0001, r); front.scale.x = w * k; front.center.x = 0.5 / k; front.material.color.set(M.hpColor(r)); back.visible = front.visible = r > 0 && (r < 1 || !!o.always) } }
  }
  // Точка мира Phaser → пиксели окна (для M.dark и подписей поверх игры).
  M.screenOf = (scene, x, y) => {
    const cam = scene.cameras.main, cv = scene.game.canvas.getBoundingClientRect(), k = cv.width / scene.scale.width
    return { x: cv.left + (x - cam.scrollX) * cam.zoom * k, y: cv.top + (y - cam.scrollY) * cam.zoom * k }
  }
  // Строй толпы: смещения { x, z } для n бойцов. circle: подсолнух (плотный круг), column: колонна.
  M.formation = (n, spacing, mode, max) => {
    const s = spacing || 0.4, out = [], cnt = Math.min(Math.max(0, n | 0), max || 300)
    if (mode === 'column') {
      const cols = Math.max(1, Math.min(6, Math.ceil(Math.sqrt(cnt / 3))))
      for (let i = 0; i < cnt; i++) out.push({ x: ((i % cols) - (cols - 1) / 2) * s, z: Math.floor(i / cols) * s })
    } else for (let i = 0; i < cnt; i++) { const r = s * 0.55 * Math.sqrt(i), a = i * 2.39996323; out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r }) }
    return out
  }
  M.formationRadius = (n, spacing) => (spacing || 0.4) * 0.55 * Math.sqrt(Math.max(0, n - 1)) + (spacing || 0.4) * 0.5

  // ---------- бот: ввод как у игрока ----------

  // steer(bot, dx, dy): держать стрелки по направлению (dy вниз, в 3D это +z); 0, 0 отпустить.
  const held = new WeakMap()
  M.steer = (bot, dx, dy) => {
    const want = new Set()
    const len = Math.hypot(dx, dy) || 1
    if (dx / len > 0.38) want.add('right'); else if (dx / len < -0.38) want.add('left')
    if (dy / len > 0.38) want.add('down'); else if (dy / len < -0.38) want.add('up')
    const now = held.get(bot) || new Set()
    now.forEach((a) => { if (!want.has(a)) bot.hold(a, false) })
    want.forEach((a) => { if (!now.has(a)) bot.hold(a, true) })
    held.set(bot, want)
  }
  // tapEl(bot, el | 'селектор'): нажать DOM-кнопку (магазин, меню) как пальцем.
  M.tapEl = (bot, el) => {
    const e = typeof el === 'string' ? doc.querySelector(el) : el
    if (!e || !e.getBoundingClientRect) return bot.wait(50)
    const r = e.getBoundingClientRect()
    return bot.tap(r.left + r.width / 2, r.top + r.height / 2)
  }
  const waitUntil = async (bot, fn, ms) => { for (let t = 0; t < ms && !fn(); t += 50) await bot.wait(50) }
  M.waitUntil = waitUntil

  // ---------- полоса препятствий (obby) ----------

  // obby({ dim: 3 | 2, height, speed, jump, gravity, key, spawn, fall }): персонаж и части полосы.
  // Части: коробки по центру { x, y, z, w, h, d } (в 2D без z и d, y вниз) и свойства:
  //   move: [dx, dy, dz], period: 3   туда-обратно, везёт стоящего
  //   spin: 1.2 (рад/с)                крутится вокруг вертикали (в 3D на ней можно стоять)
  //   vanish: { after: 0.6, off: 2 }   исчезает после касания и возвращается; blink: [2, 1] по часам
  //   bounce: 4                        батут: подбрасывает на эту высоту
  //   belt: [vx, vz]                   конвейер: везёт стоящего
  //   kill: true                       лава и шипы: касание возвращает на чекпоинт (не твёрдая)
  //   check: 3                         чекпоинт этапа 3; finish: true финиш
  // Числа по умолчанию из Humanoid Роблокса, пересчитанные на рост height: бег 3.2 роста/с,
  // прыжок 1.44 роста, гравитация 39 ростов/с² (около 0.54 с в воздухе, дальность 1.7 роста).
  M.obby = (o) => {
    o = o || {}
    const d2 = o.dim === 2 || o.dim === '2d'
    const up = d2 ? -1 : 1
    const H = o.height || (d2 ? 48 : 1.6), R = (o.width || H * 0.5) / 2
    const speed = o.speed || H * 3.2, jumpH = o.jump || H * 1.44, g = o.gravity || H * 39.2
    const vjump = Math.sqrt(2 * g * jumpH)
    const key = o.key === undefined ? 'obby' : o.key
    const ob = { parts: [], route: [], H, R, speed, jumpH, gravity: g, d2 }
    const emit = events(ob)
    const pl = ob.player = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: null, groundY: 0, onGround: false, yaw: 0, facing: 0 }
    let t = 0, hv = 0, coyote = 0, buf = 0, spawn = null, low = Infinity, placed = false, maxCheck = 0, hasFinish = false
    const st = { stage: 0, stages: 0, deaths: 0, time: 0, best: key ? store.get(key + ':best', null) : null, finished: false, running: false }
    ob.st = st

    const topOf = (p) => up * p.y + p.h / 2 // верх части в «высоте» (ось вверх)
    ob.add = (def) => {
      const p = Object.assign({ x: 0, y: 0, z: 0, w: 2, h: d2 ? 16 : 0.5, d: 2, angle: 0, on: true, alpha: 1 }, def)
      p.bx = p.x; p.by = p.y; p.bz = p.z; p.a0 = p.angle; p.dx = p.dy = p.dz = p.da = 0; p.touchT = 0; p.gone = 0
      p.solid = !p.kill
      if (p.check != null) maxCheck = Math.max(maxCheck, p.check)
      if (p.finish) hasFinish = true
      st.stages = maxCheck + (hasFinish ? 1 : 0)
      p.id = ob.parts.length
      ob.parts.push(p)
      if (p.solid && p.route !== false) ob.route.push(p)
      low = Math.min(low, up * p.y - p.h / 2 - Math.abs(p.move ? p.move[1] || 0 : 0))
      p.top = up * topOf(p)
      return p
    }
    ob.spawnAt = () => {
      if (spawn) return spawn
      if (o.spawn) return P3(o.spawn)
      const p = ob.route[0]
      return p ? { x: p.x, y: up * topOf(p), z: d2 ? 0 : p.z } : { x: 0, y: 0, z: 0 }
    }
    function place(s) { placed = true; pl.x = s.x; pl.y = s.y; pl.z = s.z; pl.vx = pl.vz = 0; hv = 0; pl.ground = null; pl.onGround = false; pl.groundY = s.y }
    ob.reset = () => {
      t = 0; spawn = null; ob.lastRoute = null
      Object.assign(st, { stage: 0, deaths: 0, time: 0, finished: false, running: false })
      ob.parts.forEach((p) => { p.x = p.bx; p.y = p.by; p.z = p.bz; p.angle = p.a0; p.on = true; p.alpha = 1; p.touchT = 0; p.gone = 0 })
      place(ob.spawnAt())
      return ob
    }
    ob.die = () => {
      st.deaths++
      emit('die', pl)
      place(ob.spawnAt())
    }

    // Пересечение по горизонтали: игрок (радиус R) и часть с поворотом angle (3D, вокруг вертикали).
    function local(p) {
      const dx = pl.x - p.x, dz = d2 ? 0 : pl.z - p.z
      if (!p.angle || d2) return [dx, dz]
      const c = Math.cos(-p.angle), s = Math.sin(-p.angle)
      return [dx * c - dz * s, dx * s + dz * c]
    }
    const overlapXZ = (p, m) => { const [lx, lz] = local(p); return Math.abs(lx) < p.w / 2 + m && (d2 || Math.abs(lz) < p.d / 2 + m) }
    function kinematics(dt) {
      t += dt
      for (const p of ob.parts) {
        const ox = p.x, oy = p.y, oz = p.z, oa = p.angle
        if (p.move) {
          const k = 0.5 - 0.5 * Math.cos(((t + (p.phase || 0)) * Math.PI * 2) / (p.period || 3))
          p.x = p.bx + (p.move[0] || 0) * k; p.y = p.by + (p.move[1] || 0) * k; p.z = p.bz + (p.move[2] || 0) * k
        }
        if (p.spin) p.angle = p.a0 + p.spin * t
        p.dx = p.x - ox; p.dy = p.y - oy; p.dz = p.z - oz; p.da = p.angle - oa
        if (p.blink) { const c = p.blink[0] + p.blink[1]; p.on = ((t + (p.phase || 0)) % c) < p.blink[0] }
        if (p.vanish) {
          const v = p.vanish === true ? {} : p.vanish
          if (p.gone > 0) { p.gone -= dt; if (p.gone <= 0) { p.on = true; p.touchT = 0 } } else if (p.touchT > 0) {
            p.touchT += dt
            if (p.touchT > (v.after || 0.6)) { p.on = false; p.gone = v.off || 2; p.touchT = 0 }
          }
        }
        p.alpha = !p.on ? 0.12 : p.touchT > 0 ? (Math.floor(p.touchT * 12) % 2 ? 0.45 : 1) : 1
        p.top = up * topOf(p)
      }
    }
    // update(dt, { x, y, jump, yaw }): без второго аргумента ввод из Golem.input (стрелки, джойстик, прыжок).
    ob.update = (dt, inp) => {
      dt = Math.min(0.05, Math.max(0, dt || 0))
      if (st.finished) { kinematics(dt); return st }
      if (!placed) place(ob.spawnAt())
      st.running = true
      st.time += dt
      kinematics(dt)
      const a = inp && inp.x != null ? inp : G.input ? G.input.axis() : { x: 0, y: 0 }
      const jumpNow = inp && inp.jump != null ? !!inp.jump : !!(G.input && G.input.pressed('jump'))
      const yaw = (inp && inp.yaw) || o.yaw || 0
      pl.yaw = yaw
      // Едем вместе с опорой.
      // Опора везёт: сдвиг платформы, поворот, конвейер. Вбок через столкновения (стена держит).
      const gp = pl.ground
      let cx = 0, cz = 0
      if (gp) {
        cx = gp.dx; cz = gp.dz; pl.y += gp.dy
        if (gp.da && !d2) { const c = Math.cos(gp.da), s = Math.sin(gp.da), dx = pl.x - gp.x, dz = pl.z - gp.z; cx += gp.x + dx * c + dz * s - pl.x; cz += gp.z - dx * s + dz * c - pl.z; pl.facing += gp.da }
        if (gp.belt) { cx += (gp.belt[0] || 0) * dt; if (!d2) cz += (gp.belt[1] || 0) * dt }
      }
      // Ход: мгновенно на земле, мягче в воздухе.
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const wx = d2 ? a.x : a.x * c + a.y * s, wz = d2 ? 0 : -a.x * s + a.y * c
      const k = Math.min(1, (pl.onGround ? 20 : 7) * dt)
      pl.vx += (wx * speed - pl.vx) * k
      pl.vz += (wz * speed - pl.vz) * k
      if (Math.abs(wx) + Math.abs(wz) > 0.1) pl.facing = Math.atan2(-wx, -wz)
      // Прыжок с запасом: нажать чуть раньше приземления или чуть позже края тоже можно.
      buf = jumpNow ? 0.12 : Math.max(0, buf - dt)
      coyote = pl.onGround ? 0.1 : Math.max(0, coyote - dt)
      if (buf > 0 && coyote > 0) { hv = vjump; buf = coyote = 0; pl.ground = null; pl.onGround = false; emit('jump', pl) }
      hv = Math.max(hv - g * dt, -vjump * 2.5)
      moveAxis('x', pl.vx * dt + cx)
      if (!d2) moveAxis('z', pl.vz * dt + cz)
      vertical(dt)
      pl.vy = up * hv
      triggers(dt)
      return st
    }
    function moveAxis(ax, delta) {
      if (!delta) return
      pl[ax] += delta
      const feet = up * pl.y
      for (const p of ob.parts) {
        if (!p.solid || !p.on || (p.angle && !d2)) continue
        const top = topOf(p), bot = top - p.h
        if (feet >= top - 1e-4 || feet + H <= bot) continue
        if (!overlapXZ(p, R)) continue
        if (top - feet <= H * 0.2 && pl.onGround) { pl.y = up * top; continue } // ступенька
        const half = (ax === 'x' ? p.w : p.d) / 2 + R
        pl[ax] = delta > 0 ? p[ax] - half : p[ax] + half
        if (ax === 'x') pl.vx = 0; else pl.vz = 0
      }
    }
    function vertical(dt) {
      const before = up * pl.y
      let feet = before + hv * dt
      let land = null
      for (const p of ob.parts) {
        if (!p.solid || !p.on) continue
        const top = topOf(p), bot = top - p.h
        if (hv <= 0) {
          if (before >= top - Math.max(0.05 * H, Math.abs(p.dy) + 1e-4) - 1e-4 && feet <= top && overlapXZ(p, R * 0.6) && (!land || top > topOf(land))) land = p
        } else if (before + H <= bot + 1e-4 && feet + H > bot && overlapXZ(p, R * 0.8)) { feet = bot - H; hv = 0 }
      }
      const was = pl.onGround
      if (land) {
        feet = topOf(land)
        const ri = ob.route.indexOf(land)
        if (ri >= 0) ob.lastRoute = ri // и батут: с него бот целится дальше
        if (!was) emit('land', land)
        if (land.bounce) { hv = Math.sqrt(2 * g * land.bounce); pl.ground = null; pl.onGround = false; emit('bounce', land) } else { hv = 0; pl.ground = land; pl.onGround = true; pl.groundY = up * feet }
      } else { pl.ground = null; pl.onGround = false }
      pl.y = up * feet
    }
    function triggers() {
      const gp = pl.ground
      if (gp && gp.vanish && gp.touchT === 0 && gp.gone <= 0) gp.touchT = 1e-4
      if (gp && gp.check != null && gp.check > st.stage) {
        st.stage = gp.check
        spawn = { x: gp.x, y: gp.top, z: d2 ? 0 : gp.z }
        emit('check', gp)
      }
      if (gp && gp.finish && !st.finished) {
        st.finished = true; st.running = false; st.time = r2(st.time)
        st.stage = st.stages
        const best = st.best == null || st.time < st.best
        if (best) { st.best = r2(st.time); if (key) store.set(key + ':best', st.best) }
        emit('finish', { time: st.time, best })
        return
      }
      const feet = up * pl.y
      for (const p of ob.parts) {
        if (!p.kill || !p.on) continue
        const top = topOf(p)
        if (feet < top && feet + H > top - p.h && overlapXZ(p, R * 0.8)) return ob.die()
      }
      if (feet < (o.fall != null ? o.fall : low - H * 4)) ob.die()
    }
    // Следующая часть маршрута (части в порядке добавления, без убивающих).
    ob.next = () => ob.route[(ob.lastRoute == null ? -1 : ob.lastRoute) + 1] || null
    ob.state = () => {
      const n = ob.next()
      return {
        stage: st.stage, stages: st.stages, deaths: st.deaths, time: r2(st.time), best: st.best, finished: st.finished,
        won: st.finished, balance: { levelTime: r2(st.time), deaths: st.deaths, win: st.finished }, x: r2(pl.x), y: r2(pl.y), z: r2(pl.z), onGround: pl.onGround,
        next: n ? { x: r2(n.x), y: r2(n.top), z: r2(n.z), on: n.on, moving: !!(n.move || n.spin) } : null,
      }
    }
    // Где будет часть через tau секунд (движущаяся по move).
    ob.future = (p, tau) => {
      if (!p.move) return { x: p.x, z: p.z }
      const k = 0.5 - 0.5 * Math.cos(((t + tau + (p.phase || 0)) * Math.PI * 2) / (p.period || 3))
      return { x: p.bx + (p.move[0] || 0) * k, z: p.bz + (p.move[2] || 0) * k }
    }
    // Бот: идёт к следующей части маршрута (к тому месту, где она будет), прыгает у края,
    // ждёт подъезжающую или мигающую платформу.
    ob.autoplay = async (bot, opts) => {
      const limit = (opts && opts.timeoutMs) || Infinity // конец прохождения задаёт runAutoplay
      const air = 2 * Math.sqrt((2 * jumpH) / g), reach = speed * air * 0.8
      for (let ms = 0; ms < limit && !st.finished; ms += 40) {
        const n = ob.next(), gp = pl.ground
        if (!n) { M.steer(bot, 0, 0); await bot.wait(40); continue }
        const now = Math.hypot(n.x - pl.x, d2 ? 0 : n.z - pl.z)
        const f = ob.future(n, Math.min(1.5, now / speed + air * 0.5))
        const dx = f.x - pl.x, dz = d2 ? 0 : f.z - pl.z
        const dist = Math.hypot(dx, dz) || 1e-6
        const ux = dx / dist, uz = dz / dist
        const rise = topOf(n) - up * pl.y
        // Сколько идти до края опоры и какой зазор до цели (с учётом её размера вдоль пути).
        const along = (w, d, ax, az) => Math.min(ax ? w / 2 / Math.abs(ax) : Infinity, d2 || !az ? Infinity : d / 2 / Math.abs(az))
        let edge = 0
        if (gp) {
          const lx = pl.x - gp.x, lz = d2 ? 0 : pl.z - gp.z
          const ex = ux ? ((Math.sign(ux) * gp.w) / 2 - lx) / ux : Infinity
          const ez = !d2 && uz ? ((Math.sign(uz) * gp.d) / 2 - lz) / uz : Infinity
          edge = Math.max(0, Math.min(ex, ez))
        }
        const gap = gp ? Math.max(0, dist - edge - along(n.w, n.d, ux, uz)) : 0
        // Платформа отъехала или погасла: ждём на месте.
        if (gp && gp !== n && ((gap > reach && n.move) || !n.on)) { M.steer(bot, 0, 0); await bot.wait(40); continue }
        const yaw = pl.yaw, c = Math.cos(yaw), s = Math.sin(yaw)
        M.steer(bot, d2 ? dx : dx * c - dz * s, d2 ? 0 : dx * s + dz * c)
        if (gp && gp !== n && ((edge < R * 1.6 && (gap > R * 0.5 || rise > H * 0.2)) || (rise > H * 0.2 && gap < R * 2 && edge < R * 3))) { await bot.press('jump', 120); continue }
        // Лава или шипы прямо по пути на той же высоте: перепрыгнуть.
        if (gp) {
          const ax = pl.x + ux * R * 3, az = pl.z + uz * R * 3, feet = up * pl.y
          const hot = ob.parts.some((p) => p.kill && p.on && Math.abs(topOf(p) - feet) < H * 0.6 && Math.abs(ax - p.x) < p.w / 2 + R && (d2 || Math.abs(az - p.z) < p.d / 2 + R))
          if (hot) { await bot.press('jump', 120); continue }
        }
        await bot.wait(40)
      }
      M.steer(bot, 0, 0)
      return st.finished ? 'win' : undefined
    }
    return ob
  }

  // ---------- симулятор: собрать → продать → прокачать → перерождение ----------

  // sim({ wallet, bag: 50, rebirth: { base: 1000, growth: 3, step: 1 }, shop }): мешок с ёмкостью
  // (Bee Swarm, Mining Simulator), продажа в монеты, автосбор, перерождение даёт множитель.
  M.sim = (o) => {
    o = o || {}
    const wallet = o.wallet || M.wallet(null, 0)
    const rb = Object.assign({ base: 1000, growth: 3, step: 1 }, o.rebirth)
    const key = o.key === undefined ? 'sim' : o.key
    const saved = key ? store.get(key, {}) : {}
    const s = { wallet, bag: 0, cap: o.bag || 0, auto: 0, rebirths: saved.rebirths || 0, boost: 1, total: saved.total || 0 }
    const emit = events(s)
    Object.defineProperty(s, 'mult', { get: () => (1 + s.rebirths * rb.step) * s.boost })
    const gain = (n) => {
      let v = (+n || 0) * s.mult
      if (s.cap) { v = Math.min(v, s.cap - s.bag); s.bag += v } else wallet.add(v)
      s.total += v
      return v
    }
    s.click = (n) => gain(n == null ? 1 : n)
    s.collect = (n) => gain(n == null ? 1 : n)
    s.full = () => !!s.cap && s.bag >= s.cap
    s.sell = (rate) => { const v = Math.floor(s.bag * (rate || 1)); s.bag = 0; if (v) { wallet.add(v); emit('sell', v) } return v }
    let acc = 0
    s.update = (dt) => { acc += s.auto * dt; if (acc >= 1) { const n = Math.floor(acc); acc -= n; gain(n) } }
    s.rebirthCost = () => M.price(rb.base, rb.growth, s.rebirths)
    s.canRebirth = () => wallet.value >= s.rebirthCost()
    // Перерождение: монеты, мешок и прокачка магазина обнуляются, множитель растёт на step.
    s.rebirth = () => {
      if (!s.canRebirth()) return false
      s.rebirths++
      wallet.set(0); s.bag = 0
      if (o.shop) o.shop.reset()
      if (key) store.set(key, { rebirths: s.rebirths, total: s.total })
      emit('rebirth', s.rebirths)
      return true
    }
    s.state = () => ({ coins: Math.floor(wallet.value), bag: Math.floor(s.bag), cap: s.cap, full: s.full(), mult: s.mult, rebirths: s.rebirths, rebirthCost: s.rebirthCost(), canRebirth: s.canRebirth(), auto: s.auto })
    return s
  }

  // ---------- тайкун: генераторы, кнопки покупки, сборщик ----------

  // tycoon({ wallet, key, items: [{ id, price, needs: 'id' | ['id'], income, every, name }] }):
  // кнопка видна, когда куплено всё из needs. Генераторы (income > 0) каждые every секунд кладут
  // income в банк сборщика; collect() переносит банк в кошелёк (игрок встаёт на сборщик).
  M.tycoon = (o) => {
    o = o || {}
    const wallet = o.wallet || M.wallet(null, 0)
    const key = o.key === undefined ? 'tycoon' : o.key
    const items = (o.items || []).map((it) => Object.assign({ price: 0, income: 0, every: 1 }, it, { needs: [].concat(it.needs || []) }))
    const owned = new Set(key ? store.get(key, []) : [])
    const ty = { wallet, items, bank: 0, mult: o.mult || 1, auto: !!o.auto }
    const emit = events(ty)
    const timers = {}
    const save = () => { if (key) store.set(key, Array.from(owned)) }
    ty.owned = (id) => owned.has(id)
    ty.available = () => items.filter((it) => !owned.has(it.id) && it.needs.every((n) => owned.has(n)))
    ty.buy = (id) => {
      const it = items.find((x) => x.id === id)
      if (!it || owned.has(id) || !it.needs.every((n) => owned.has(n)) || !wallet.spend(it.price)) return false
      owned.add(id); save()
      emit('buy', it)
      return true
    }
    ty.income = () => items.reduce((s, it) => s + (owned.has(it.id) ? it.income / it.every : 0), 0) * ty.mult
    ty.update = (dt) => {
      for (const it of items) {
        if (!it.income || !owned.has(it.id)) continue
        timers[it.id] = (timers[it.id] || 0) + dt
        while (timers[it.id] >= it.every) {
          timers[it.id] -= it.every
          const v = it.income * ty.mult
          if (ty.auto) wallet.add(v); else ty.bank += v
          emit('drop', it, v)
        }
      }
    }
    ty.collect = () => { const v = Math.floor(ty.bank); ty.bank -= v; if (v) { wallet.add(v); emit('collect', v) } return v }
    ty.done = () => items.every((it) => owned.has(it.id))
    ty.reset = () => { owned.clear(); save(); ty.bank = 0 }
    ty.state = () => {
      const av = ty.available().sort((a, b) => a.price - b.price)
      return { coins: Math.floor(wallet.value), bank: Math.floor(ty.bank), owned: owned.size, total: items.length, income: r2(ty.income()), next: av[0] ? { id: av[0].id, price: av[0].price, can: wallet.value >= av[0].price } : null, done: ty.done(), won: ty.done() }
    }
    return ty
  }

  // ---------- tower defense ----------

  // path([[x, y], ...] или [{ x, y, z }]): длина, точка на расстоянии d, расстояние от точки до пути.
  M.path = (points) => {
    const pts = points.map(P3), segs = []
    let len = 0
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); segs.push({ a, b, l, at: len }); len += l }
    return {
      points: pts, length: len,
      at(d) {
        d = clamp(d, 0, len)
        const s = segs.find((x) => d <= x.at + x.l) || segs[segs.length - 1]
        const k = s.l ? (d - s.at) / s.l : 0
        return { x: lerp(s.a.x, s.b.x, k), y: lerp(s.a.y, s.b.y, k), z: lerp(s.a.z, s.b.z, k), angle: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x), seg: segs.indexOf(s) }
      },
      dist(x, y, z) {
        let best = Infinity
        for (const s of segs) {
          const vx = s.b.x - s.a.x, vy = s.b.y - s.a.y, vz = s.b.z - s.a.z, l2 = vx * vx + vy * vy + vz * vz || 1
          const k = clamp(((x - s.a.x) * vx + (y - s.a.y) * vy + ((z || 0) - s.a.z) * vz) / l2, 0, 1)
          best = Math.min(best, Math.hypot(x - s.a.x - vx * k, y - s.a.y - vy * k, (z || 0) - s.a.z - vz * k))
        }
        return best
      },
    }
  }
  // Волна n (с 1): число врагов растёт на add, здоровье в hpGrow раз; быстрые с 3-й волны, толстые
  // с 4-й, босс каждую boss-ю волну. at: секунда появления от начала волны. Награда растёт корнем
  // из роста здоровья: раньше была одна на все волны, и к 10-й враг в 3.5 раза толще платил столько же.
  M.wave = (n, o) => {
    o = Object.assign({ count: 6, add: 2, hp: 20, hpGrow: 1.15, speed: 1, gap: 0.8, boss: 5, reward: 4 }, o)
    const hp = Math.round(o.hp * Math.pow(o.hpGrow, n - 1)), list = []
    const count = o.count + o.add * (n - 1), reward = Math.max(1, Math.round(o.reward * Math.pow(o.hpGrow, (n - 1) / 2)))
    for (let i = 0; i < count; i++) {
      let kind = 'basic', h = hp, sp = o.speed, rw = reward
      if (n >= 3 && i % 3 === 2) { kind = 'fast'; h = Math.round(hp * 0.6); sp = o.speed * 1.6 }
      else if (n >= 4 && i % 4 === 3) { kind = 'tank'; h = Math.round(hp * 2.5); sp = o.speed * 0.7; rw = reward * 2 }
      list.push({ kind, hp: h, speed: r2(sp), reward: rw, at: r2(i * o.gap) })
    }
    if (o.boss && n % o.boss === 0) list.push({ kind: 'boss', hp: hp * 12, speed: r2(o.speed * 0.6), reward: reward * 15, at: r2(count * o.gap + 1) })
    return list
  }
  // Выбор цели башни: first (дальше всех ушёл по пути, классика TD), last, near, strong, weak.
  M.target = (tw, enemies, mode) => {
    let best = null, bv = 0
    for (const e of enemies) {
      if (e.hp <= 0) continue
      const dist = Math.hypot(e.x - tw.x, e.y - tw.y, (e.z || 0) - (tw.z || 0))
      if (dist > tw.range) continue
      const v = mode === 'last' ? -e.d : mode === 'near' ? -dist : mode === 'strong' ? e.hp : mode === 'weak' ? -e.hp : e.d
      if (!best || v > bv) { best = e; bv = v }
    }
    return best
  }
  // td({ path, wallet, lives: 20, waves: 10, wave: {…для M.wave}, pause: 6, towers: { arrow: { cost,
  // range, damage, rate, target, splash } }, width }): волны, башни, улучшения, утечки.
  M.td = (o) => {
    o = o || {}
    const path = typeof o.path.dist === 'function' ? o.path : M.path(o.path)
    const wallet = o.wallet || M.wallet(null, o.coins == null ? 100 : o.coins)
    const types = o.towers || { basic: { cost: 50, range: 3, damage: 10, rate: 1 } }
    const td = { path, wallet, enemies: [], towers: [], wave: 0, waves: o.waves || 10, lives: o.lives == null ? 20 : o.lives, won: false, lost: false, next: o.first == null ? 3 : o.first, width: o.width || 1 }
    const emit = events(td)
    let queue = [], wt = 0, ids = 0
    const bm = M.balance.meter() // метрики баланса: TTK врага и босса, утечки (deaths), время
    td.canPlace = (x, y, z) => path.dist(x, y, z) >= td.width && td.towers.every((t) => Math.hypot(t.x - x, t.y - y, (t.z || 0) - (z || 0)) >= td.width * 1.2)
    td.place = (type, x, y, z) => {
      const ty = types[type]
      if (!ty || td.lost || !td.canPlace(x, y, z) || !wallet.spend(ty.cost)) return null
      const tw = Object.assign({ target: 'first', splash: 0 }, ty, { id: ++ids, type, x, y, z: z || 0, level: 1, cd: 0, spent: ty.cost, aim: null })
      td.towers.push(tw)
      emit('place', tw)
      return tw
    }
    // Улучшение: цена 0.6 × стоимость × 1.5^(уровень-1); урон ×1.4, дальность ×1.08, темп ×1.12; до 5 уровня.
    td.upCost = (tw) => (tw.level >= (o.maxLevel || 5) ? Infinity : Math.round(types[tw.type].cost * 0.6 * Math.pow(1.5, tw.level - 1)))
    td.upgrade = (tw) => {
      const c = td.upCost(tw)
      if (!isFinite(c) || !wallet.spend(c)) return false
      tw.level++; tw.spent += c; tw.damage = r2(tw.damage * 1.4); tw.range = r2(tw.range * 1.08); tw.rate = r2(tw.rate * 1.12)
      emit('upgrade', tw)
      return true
    }
    td.sell = (tw) => { const i = td.towers.indexOf(tw); if (i < 0) return 0; td.towers.splice(i, 1); const v = Math.floor(tw.spent * 0.7); wallet.add(v); return v }
    td.start = () => { if (queue.length || td.enemies.length || td.won || td.lost || td.wave >= td.waves) return false; td.wave++; queue = M.wave(td.wave, o.wave); wt = 0; td.next = 0; emit('wave', td.wave); return true }
    td.update = (dt) => {
      if (td.won || td.lost) return
      bm.update(dt)
      if (!queue.length && !td.enemies.length) {
        if (td.wave >= td.waves) { td.won = true; bm.end(true); emit('win'); return }
        td.next = Math.max(0, td.next - dt)
        if (td.next <= 0 && o.auto !== false) td.start()
      }
      wt += dt
      while (queue.length && queue[0].at <= wt) {
        const e = Object.assign({}, queue.shift(), { id: ++ids, d: 0 })
        e.max = e.hp
        Object.assign(e, path.at(0))
        if (e.kind === 'boss') bm.boss(e)
        td.enemies.push(e)
        emit('spawn', e)
      }
      for (const e of td.enemies) {
        e.d += e.speed * dt
        Object.assign(e, path.at(e.d))
        if (e.d >= path.length) { e.hp = 0; e.leaked = true; const k = e.kind === 'boss' ? 5 : 1; td.lives = Math.max(0, td.lives - k); bm.death(k); emit('leak', e) }
      }
      for (const tw of td.towers) {
        tw.cd -= dt
        const tg = M.target(tw, td.enemies, tw.target)
        tw.aim = tg
        if (tg) tw.angle = Math.atan2(tg.y - tw.y, tg.x - tw.x)
        if (!tg || tw.cd > 0) continue
        tw.cd = 1 / tw.rate
        const hit = tw.splash ? td.enemies.filter((e) => e.hp > 0 && Math.hypot(e.x - tg.x, e.y - tg.y, e.z - tg.z) <= tw.splash) : [tg]
        emit('shot', tw, tg)
        for (const e of hit) {
          bm.hit(e)
          e.hp -= tw.damage
          if (e.hp <= 0 && !e.dead) { e.dead = true; tw.kills = (tw.kills || 0) + 1; wallet.add(e.reward); bm.kill(e); emit('kill', e, tw) }
        }
      }
      td.enemies = td.enemies.filter((e) => e.hp > 0)
      if (td.lives <= 0) { td.lost = true; bm.end(false); emit('lose') }
      if (!queue.length && !td.enemies.length && td.wave > 0 && td.next <= 0 && td.wave < td.waves) td.next = o.pause == null ? 6 : o.pause
    }
    td.state = () => ({ wave: td.wave, waves: td.waves, lives: td.lives, coins: Math.floor(wallet.value), enemies: td.enemies.length, towers: td.towers.length, next: r2(td.next), won: td.won, lost: td.lost, lead: td.enemies.reduce((m, e) => Math.max(m, e.d), 0) / (path.length || 1), balance: bm.state() })
    return td
  }

  // ---------- хоррор: фонарик, преследователь, поиск предметов, напряжение ----------

  // flashlight({ battery: 90, recharge: 0, low: 0.2 }): заряд в секундах, мерцает на низком заряде.
  M.flashlight = (o) => {
    o = Object.assign({ battery: 90, recharge: 0, low: 0.2 }, o)
    const f = { on: true, level: 1, power: 1 }
    f.toggle = (v) => { f.on = v == null ? !f.on : !!v; if (G.sound) G.sound.play('click'); return f.on }
    f.add = (sec) => { f.level = clamp(f.level + sec / o.battery, 0, 1) }
    f.update = (dt) => {
      if (f.on) f.level = Math.max(0, f.level - dt / o.battery); else f.level = Math.min(1, f.level + (o.recharge * dt) / o.battery)
      const flick = f.level < o.low ? (Math.random() < 0.12 ? 0.15 : 0.6 + 0.4 * (f.level / o.low)) : 1
      f.power = f.on && f.level > 0 ? flick : 0
      return f.power
    }
    return f
  }
  // hunt([[x, y, z], ...], radius): «найди N предметов». update(x, y, z) → взятый предмет или null.
  M.hunt = (points, radius) => {
    const h = { items: points.map((p) => Object.assign(P3(p), { got: false })), got: 0, radius: radius || 1 }
    h.total = h.items.length
    h.update = (x, y, z) => {
      for (const it of h.items) if (!it.got && Math.hypot(it.x - x, it.y - y, it.z - (z || 0)) <= h.radius) { it.got = true; h.got++; return it }
      return null
    }
    h.nearest = (x, y, z) => { let b = null, bd = Infinity; for (const it of h.items) { if (it.got) continue; const d = Math.hypot(it.x - x, it.y - y, it.z - (z || 0)); if (d < bd) { b = it; bd = d } } return b ? { x: b.x, y: b.y, z: b.z, dist: r2(bd) } : null }
    Object.defineProperty(h, 'left', { get: () => h.total - h.got })
    Object.defineProperty(h, 'done', { get: () => h.got >= h.total })
    return h
  }
  // chaser({ x, y, z, speed: 2.2, run: 4.2, sight: 8, lose: 4, catch: 0.9, path: [...], dim }):
  // бродит по точкам, видит игрока ближе sight (или seen из игры) и гонится, потеряв, ищет в
  // последнем месте lose секунд. Скорость погони чуть ниже бега игрока: убежать можно.
  M.chaser = (o) => {
    o = Object.assign({ speed: 2.2, run: 4.2, sight: 8, lose: 4, catch: 0.9 }, o)
    const d2 = o.dim === 2 || o.dim === '2d'
    const c = Object.assign(P3(o), { mode: 'wander', caught: false, angle: 0 })
    const route = (o.path || []).map(P3)
    let wp = 0, lost = 0, last = null
    const emit = events(c)
    const dist = (a) => Math.hypot(a.x - c.x, d2 ? a.y - c.y : a.z - c.z)
    function go(p, v, dt) {
      const dx = p.x - c.x, dd = d2 ? p.y - c.y : p.z - c.z, l = Math.hypot(dx, dd)
      if (l < 1e-6) return true
      const k = Math.min(1, (v * dt) / l)
      c.x += dx * k; if (d2) c.y += dd * k; else c.z += dd * k
      c.angle = Math.atan2(dx, dd)
      return l <= v * dt + 0.05
    }
    c.update = (dt, p, seen) => {
      const pp = P3(p), d = dist(pp)
      const sees = seen == null ? d <= o.sight : !!seen && d <= o.sight * 1.5
      if (sees) { if (c.mode !== 'chase') emit('spot', pp); c.mode = 'chase'; last = pp; lost = 0 }
      else if (c.mode === 'chase') { c.mode = 'search'; lost = 0 }
      if (c.mode === 'chase') go(pp, o.run, dt)
      else if (c.mode === 'search') { lost += dt; if ((last && go(last, o.speed * 1.3, dt) && lost > 1) || lost > o.lose) c.mode = 'wander' }
      else if (route.length && go(route[wp], o.speed, dt)) wp = (wp + 1) % route.length
      c.dist = r2(dist(pp))
      if (!c.caught && c.dist <= o.catch) { c.caught = true; emit('catch') }
      return c.mode
    }
    c.state = () => ({ mode: c.mode, x: r2(c.x), y: r2(c.y), z: r2(c.z), dist: c.dist, caught: c.caught })
    return c
  }
  // Напряжение 0..1 по расстоянию до угрозы: 1 ближе near, 0 дальше far.
  M.tension = (dist, near, far) => clamp(1 - (dist - (near || 3)) / ((far || 15) - (near || 3)), 0, 1)
  // heart(dt, tension): стук сердца через Golem.sound, чаще и громче с напряжением. Звать каждый кадр.
  let beat = 0
  M.heart = (dt, k) => {
    k = clamp(+k || 0, 0, 1)
    if (k < 0.05 || !G.sound) return
    beat -= dt
    if (beat > 0) return
    beat = lerp(1.15, 0.38, k)
    const vol = 0.18 + 0.32 * k
    G.sound.tone({ freq: 62, dur: 0.11, type: 'sine', vol, slide: -20 })
    G.sound.tone({ freq: 52, dur: 0.13, type: 'sine', vol: vol * 0.8, slide: -16, delay: 0.17 })
  }
  // Резкий звук при появлении преследователя.
  M.sting = () => { if (G.sound) { G.sound.tone({ freq: 220, dur: 0.6, type: 'sawtooth', vol: 0.18, slide: -150 }); G.sound.tone({ type: 'noise', freq: 900, dur: 0.35, vol: 0.12 }) } }
  // dark({ alpha: 0.94, color }): темнота поверх 2D-игры с дырами света. draw([{ x, y, r }]): пиксели
  // окна (M.screenOf для Phaser, view.x + gx * view.scale для canvas). Экраны и HUD остаются видны.
  M.dark = (o) => {
    o = Object.assign({ alpha: 0.94, color: '0,0,0' }, o)
    css()
    const cv = tag('canvas', 'golem-mdark', doc.body)
    const ctx = cv.getContext('2d')
    const api = {
      canvas: cv,
      draw(lights) {
        const w = root.innerWidth, h = root.innerHeight
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h }
        ctx.globalCompositeOperation = 'source-over'
        ctx.clearRect(0, 0, w, h)
        ctx.fillStyle = 'rgba(' + o.color + ',' + o.alpha + ')'
        ctx.fillRect(0, 0, w, h)
        ctx.globalCompositeOperation = 'destination-out'
        for (const l of lights || []) {
          if (!l || !(l.r > 0)) continue
          const gr = ctx.createRadialGradient(l.x, l.y, l.r * 0.15, l.x, l.y, l.r)
          gr.addColorStop(0, 'rgba(0,0,0,' + (l.power == null ? 1 : l.power) + ')'); gr.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = gr
          ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2); ctx.fill()
        }
      },
      remove() { cv.remove() },
    }
    return api
  }
  // dark3d(THREE, L | { scene, camera }, { fog: 0.09, color: '#05060a', angle, distance }): густой
  // тёмный туман, приглушённый свет look3d и фонарик-прожектор у камеры. set(power) от M.flashlight.
  M.dark3d = (THREE, L, o) => {
    o = Object.assign({ fog: 0.09, color: '#05060a', angle: 0.5, distance: 22, intensity: 40 }, o)
    const scene = L.scene, camera = L.camera
    scene.fog = new THREE.FogExp2(o.color, o.fog)
    scene.background = new THREE.Color(o.color)
    if (L.hemi) L.hemi.intensity *= 0.12
    if (L.sun) L.sun.intensity *= 0.05
    const beam = new THREE.SpotLight('#fff3d6', o.intensity, o.distance, o.angle, 0.45, 1.6)
    beam.position.set(0.25, -0.2, 0)
    beam.target.position.set(0, 0, -5)
    camera.add(beam, beam.target)
    if (!camera.parent) scene.add(camera)
    return { light: beam, set(power) { beam.intensity = o.intensity * clamp(power == null ? 1 : power, 0, 1.2) } }
  }

  // ---------- раннер с воротами и толпой (Puzzle Survive, Top Lords) ----------

  // Ворота-формулы: + − × ÷. ÷ не убивает всех: из одного остаётся один.
  M.gate = (n, op, v) => {
    n = Math.max(0, n | 0); v = +v || 0
    if (op === '+') return n + v
    if (op === '-') return Math.max(0, n - v)
    if (op === 'x' || op === '*') return n * v
    if (op === '/') return n > 0 ? Math.max(1, Math.floor(n / (v || 1))) : 0
    return n
  }
  M.gateText = (op, v) => ({ '+': '+', '-': '−', x: '×', '*': '×', '/': '÷' })[op] + v
  // Ворота под ожидаемый отряд n («от численности в этом месте»): хорошие дают около n·step
  // (×2 и ×3, когда близко, иначе +k), плохие отнимают 30–50% или ÷2 (от 6 бойцов).
  function goodGate(n, step) {
    const want = n * step
    for (const m of [2, 3]) if (Math.abs(n * m - want) <= Math.max(0.5, want * 0.12)) return { op: 'x', v: m }
    return { op: '+', v: Math.max(1, Math.round(want - n)) }
  }
  function badGate(n, rnd) {
    if (n >= 6 && rnd() < 0.3) return { op: '/', v: 2 }
    return { op: '-', v: Math.max(1, Math.round(n * (0.3 + rnd() * 0.2))) }
  }
  // Пара: чаще хорошие и плохие, иногда двое хороших разной силы; сторона случайная.
  function pairOf(good, rnd, n, step) {
    const pair = rnd() < 0.3 ? [good, goodGate(n, 1 + (step - 1) * 0.5)] : [good, badGate(n, rnd)]
    return rnd() < 0.5 ? pair : [pair[1], pair[0]]
  }
  // gatePair(level, rnd, n): с n (ожидаемый отряд у ворот) числа от него, шаг роста 1.6–2 по уровню;
  // без n: прежние небольшие числа (+3…, ×2–3).
  M.gatePair = (level, rnd, n) => {
    rnd = rnd || Math.random
    const L = Math.max(1, level || 1), ri = (a, b) => a + Math.floor(rnd() * (b - a + 1))
    if (n > 0) { const step = Math.min(2, 1.5 + 0.1 * L); return pairOf(goodGate(n, step), rnd, n, step) }
    const good = () => (rnd() < 0.4 ? { op: 'x', v: ri(2, 3) } : { op: '+', v: ri(3, 6 + L * 2) })
    const bad = () => (rnd() < 0.3 ? { op: '/', v: 2 } : { op: '-', v: ri(2, 4 + L * 2) })
    const pair = rnd() < 0.3 ? [good(), good()] : [good(), bad()]
    return rnd() < 0.5 ? pair : [pair[1], pair[0]]
  }
  // Столкновение толп один к одному: за dt гибнет до ceil(rate·dt) с каждой стороны.
  M.clash = (a, b, dt, rate) => { const k = Math.min(a, b, Math.max(1, Math.ceil((rate || 30) * dt))); return [a - k, b - k] }
  // Пушка-спаунер: rate выстрелов в секунду, каждый даёт mult бойцов. update(dt) → сколько вышло.
  M.cannon = (o) => {
    o = Object.assign({ rate: 4, mult: 1 }, o)
    let acc = 0
    const c = { rate: o.rate, mult: o.mult, shots: 0 }
    c.update = (dt) => { acc += c.rate * dt; const n = Math.floor(acc); acc -= n; c.shots += n; return n * c.mult }
    return c
  }
  // name: ключ (state, бот), shot: вид выстрела для L.juice.shot (look3d, juice2d). Урон бойца
  // в секунду rate·dmg: пистолет 2.5, автомат ×1.3, дробовик ×1.6, пулемёт ×2 (было до ×4.5:
  // одно оружие ломало баланс уровня).
  const WEAPONS = [
    { name: 'pistol', icon: '🔫', rate: 2.5, dmg: 1, shot: 'pistol' },
    { name: 'rifle', icon: '🔫', rate: 4, dmg: 0.8, shot: 'rifle' },
    { name: 'shotgun', icon: '💥', rate: 3, dmg: 1.35, shot: 'shotgun' },
    { name: 'minigun', icon: '⚙️', rate: 8, dmg: 0.62, shot: 'rifle' },
  ]
  M.weapons = WEAPONS
  // Оружие эпохи сеттинга: те же ступени WEAPONS (урон, ключ в state, бот), свои названия, значки и
  // выстрелы [ключ названия, значок, вид L.juice.shot]. Сеттинг: опция M.gates({ setting }), иначе вид
  // игры (Golem.looks.last: тему ставят look3d и look2d), иначе современное оружие, как раньше.
  const ERA = { medieval: 'musket', fantasy: 'bow', cyberpunk: 'laser', retro: 'laser', space: 'laser', underwater: 'harpoon' }
  const ARMS = {
    musket: [['flintlock', '🔫', 'musket'], ['musket', '🔫', 'musket'], ['blunderbuss', '💥', 'blunderbuss'], ['volley', '🧨', 'musket']],
    bow: [['bow', '🏹', 'bow'], ['crossbow', '🏹', 'bow'], ['staff', '🪄', 'laser'], ['firestaff', '🔥', 'laser']],
    laser: [['blaster', '🔫', 'laser'], ['laserrifle', '⚡', 'laser'], ['plasma', '💥', 'laser'], ['pulse', '⚙️', 'laser']],
    harpoon: [['harpoon', '🔱', 'bow'], ['speargun', '🔱', 'bow'], ['trident', '🔱', 'bow'], ['harpooncannon', '⚓', 'bow']],
  }
  const lastSetting = () => (G.looks && G.looks.last && G.looks.last.setting) || ''
  const eraArms = (setting) => ARMS[ERA[setting || lastSetting()]] || null
  // Ступень оружия w (номер) в эпохе сеттинга: { name, icon, rate, dmg, shot, title }.
  const armOf = (w, setting) => {
    const i = WEAPONS[w] ? w : 0, a = eraArms(setting), e = a && a[i]
    return Object.assign({ title: M.weaponName(i, setting) }, WEAPONS[i], e ? { icon: e[1], shot: e[2] } : null)
  }
  // Название оружия на языке страницы (<html lang>): weaponName('rifle') или номер ступени; setting
  // (или вид игры) даёт оружие эпохи: weaponName(1, 'medieval') 'Мушкет'. Своё имя: weaponName('musket').
  M.weaponName = (w, setting) => {
    const i = typeof w === 'number' ? (WEAPONS[w] ? w : 0) : WEAPONS.findIndex((x) => x.name === w)
    const a = eraArms(setting), k = i < 0 ? String(w) : a ? a[i][0] : WEAPONS[i].name
    return word(k) || k
  }
  // Сколько бойцов стреляют: до 10 все, дальше прибавка корнем (толпа из 100 не в 10 раз сильнее 10).
  const shooters = (n) => (n <= 10 ? Math.max(0, n) : 10 + 2 * Math.sqrt(n - 10))
  const squadDps = (n, w) => WEAPONS[w].rate * WEAPONS[w].dmg * shooters(n)
  const BOSS_SPEED = 1.4, FOE_SPEED = 2.2
  // Бочка с бойцами даёт DROP ожидаемого отряда.
  const DROP = 0.3
  // Числа уровня раннера по формулам. Любое можно задать строкой js/balance.js (число или список по
  // уровням): units отряд на старте; growth во сколько раз вырастет к пику при лучших воротах;
  // length; bossTime, enemyTime, barrelTime: сколько секунд под огнём ожидаемого отряда живут босс,
  // один враг толпы и бочка; bite: какую долю отряда съедает толпа врагов в рукопашной; bossEdge:
  // при какой доле плана (бойцами и уроном) отряд ещё выживает у босса; speed.
  // Уровни 1→5: бойцов 4→8, рост ×3.5→×5.5, босс 8→12 с, враг 0.4→0.6 с, bite 0.13→0.25, bossEdge 0.4→0.6.
  // Сырые числа поверх формул: bossHp, bossKill (бойцов в секунду), enemyHp, barrelHp.
  const gatesNumbers = (level, o) => {
    const L = Math.max(1, level | 0), C = M.balance.curve
    const v = (k, def) => { const x = pick(o && o[k], L); return x == null || !isFinite(x) ? def : +x }
    return {
      units: Math.max(1, Math.round(v('units', C(L, 4, 1.2)))),
      growth: Math.max(1, v('growth', Math.min(6, 3 + 0.5 * L))),
      length: Math.max(40, v('length', 110 + 20 * (L - 1))),
      bossTime: Math.max(1, v('bossTime', Math.min(12, 7 + L))),
      enemyTime: Math.max(0.05, v('enemyTime', Math.min(0.7, 0.35 + 0.05 * L))),
      barrelTime: Math.max(0.1, v('barrelTime', 1)),
      bite: clamp(v('bite', Math.min(0.25, 0.1 + 0.03 * L)), 0, 0.9),
      bossEdge: clamp(v('bossEdge', Math.min(0.6, 0.35 + 0.05 * L)), 0.1, 1),
      speed: Math.max(1, v('speed', 7)),
    }
  }
  // gates({ level, width: 6, length, seed, ...строка таблицы }): уровень раннера. Отряд бежит по
  // -z, update(dt, steer -1..1) сдвигает его вбок. На пути пары ворот, бочки с прочностью (сбитая
  // бочка роняет оружие или бойцов), толпы врагов навстречу (гибнут 1:1), в конце босс.
  // События: gate(g, d) shot(target) kill(enemies) break(barrel) crash(barrel, n) drop(drop, barrel)
  // clash(enemies) boss(boss) за 30 до босса, hurt(n) win lose. weapon(): оружие с названием title,
  // по эпохе setting (опция или вид игры): в средневековье «Пистоль, Мушкет...» и выстрел 'musket'.
  // numbers: числа уровня, plan: ожидаемый отряд у босса; state().balance: метрики для бота.
  M.gates = (o) => {
    o = Object.assign({ level: 1, width: 6, spacing: 0.42, range: 16, seed: 7 }, o)
    const run = { level: o.level, items: [], width: o.width }
    const emit = events(run)
    const sq = run.squad = { x: 0, z: 0, count: 0, weapon: 0, dmgAcc: 0 }
    let fireT = 0, won = false, lost = false, clash = null, t = 0, bossSeen = false, bm = M.balance.meter()
    const raw = (k) => { const x = pick(o[k], run.level); return x == null || !isFinite(x) ? null : +x }
    function build() {
      const rnd = rng(o.seed * 101 + run.level * 7)
      const B = run.numbers = gatesNumbers(run.level, o)
      const len = B.length, slots = []
      // Первые ворота в 24 м (около 3.5 с бега): игрок успевает осмотреться, бот сервера — начать.
      for (let z = -24, i = 0; z > -len + 14; z -= 14 + rnd() * 4, i++) {
        const kind = i % 3 === 0 ? 'gates' : i % 3 === 1 ? (rnd() < 0.55 ? 'barrel' : 'enemies') : rnd() < 0.5 ? 'enemies' : 'barrel'
        slots.push({ kind, z, weapon: rnd() < 0.5 })
      }
      // Проход по плану с шагом ворот step: c бойцов и оружие w, если брать лучшие ворота и сбивать
      // бочки; с rnd ещё и раскладывает предметы уровня.
      const walk = (step, rnd) => {
        let c = B.units, w = 0, peak = c
        const items = []
        for (const s of slots) {
          const dps = squadDps(c, w)
          if (s.kind === 'gates') {
            const good = goodGate(c, step)
            if (rnd) { const [l, r] = pairOf(good, rnd, c, step); items.push({ kind: 'gates', z: s.z, left: l, right: r, used: false }) }
            c = M.gate(c, good.op, good.v)
          } else if (s.kind === 'barrel') {
            const drop = s.weapon && w < WEAPONS.length - 1 ? { kind: 'weapon' } : { kind: 'units', n: Math.max(2, Math.round(c * DROP)) }
            if (rnd) {
              const x = (rnd() < 0.5 ? -1 : 1) * o.width * 0.25, hp = raw('barrelHp') || M.balance.hp(dps, B.barrelTime * (0.85 + rnd() * 0.3))
              items.push({ kind: 'barrel', z: s.z, x, w: 1.4, hp, max: hp, drop, dead: false, got: false })
            }
            if (drop.kind === 'weapon') w++; else c += drop.n
          } else {
            // Толпа: сколько ляжет под огнём до встречи (замер: на 0.75 меньше, чем время / TTK) + сколько дойдёт и разменяется 1:1 (bite).
            const hp = raw('enemyHp') || Math.max(1, r2(dps * B.enemyTime))
            const under = Math.max(0, o.range - M.formationRadius(c, o.spacing) - 0.6) / (B.speed + FOE_SPEED)
            const bite = Math.max(1, Math.round(c * B.bite)), n = Math.max(0, Math.round(under * dps / hp - 0.75)) + bite
            if (rnd) items.push({ kind: 'enemies', z: s.z, x: 0, count: n, max: n, speed: FOE_SPEED, hp, acc: 0 })
            c = Math.max(1, c - bite)
          }
          peak = Math.max(peak, c)
        }
        return { c, w, peak, items }
      }
      // Шаг хороших ворот подбираем так, чтобы пик отряда по плану был ближе всего к units × growth
      // (перебором: из-за округления и ×2/×3 пик растёт с шагом скачками).
      let step = 1.1, miss = Infinity
      for (let k = 1.1; k <= 4; k += 0.02) { const d = Math.abs(Math.log(walk(k).peak / (B.units * B.growth))); if (d < miss - 1e-9) { miss = d; step = k } }
      const plan = walk(step, rnd), c = plan.c, w = plan.w
      run.items = plan.items
      // Босс: здоровье = урон ожидаемого отряда × bossTime. Удар: отряд на долю E от плана (бойцами
      // и уроном) бьёт босса bossTime / E секунд, из них approach без потерь (отряд подходит на 7, босс
      // идёт навстречу), и теряет за это время все свои c·E бойцов: kill = c·E² / (bossTime − E·approach).
      const D = squadDps(c, w)
      const approach = Math.max(0, o.range - 7) / B.speed + Math.max(0, 7 - M.formationRadius(c, o.spacing) - 1.2) / BOSS_SPEED
      const E = B.bossEdge, kill = raw('bossKill') || r2(c * E * E / Math.max(1, B.bossTime - E * approach))
      const bhp = raw('bossHp') || M.balance.hp(D, B.bossTime)
      run.boss = { kind: 'boss', z: -len, x: 0, hp: bhp, max: bhp, kill, speed: BOSS_SPEED, acc: 0 }
      run.items.push(run.boss)
      run.length = len
      run.plan = { squad: c, peak: plan.peak, weapon: WEAPONS[w].name, dps: r2(D), step: r2(step) }
    }
    run.reset = (level) => {
      if (level) run.level = level
      won = lost = false; clash = null; fireT = 0; t = 0; bossSeen = false
      build()
      Object.assign(sq, { x: 0, z: 0, count: run.numbers.units, weapon: 0, dmgAcc: 0 })
      bm = M.balance.meter().boss(run.boss)
      return run
    }
    run.nextLevel = () => run.reset(run.level + 1)
    run.radius = () => M.formationRadius(sq.count, o.spacing)
    run.dps = () => squadDps(sq.count, sq.weapon)
    run.weapon = () => armOf(sq.weapon, o.setting)
    // Цель стрельбы: ближайшее живое впереди в своей полосе в пределах range.
    function aim() {
      const rr = run.radius()
      let best = null
      for (const it of run.items) {
        const dz = sq.z - it.z
        if (dz < -0.5 || dz > o.range) continue
        if (it.kind === 'barrel' && (it.dead || Math.abs(it.x - sq.x) > it.w / 2 + rr)) continue
        if (it.kind === 'enemies' && it.count <= 0) continue
        if (it.kind === 'boss' && it.hp <= 0) continue
        if (it.kind === 'gates') continue
        if (!best || it.z > best.z) best = it
      }
      return best
    }
    function damage(it, v) {
      if (it.kind === 'barrel') { it.hp = Math.max(0, it.hp - v); if (it.hp <= 0 && !it.dead) { it.dead = true; emit('break', it) } return }
      bm.hit(it)
      if (it.kind === 'enemies') { it.acc += v; while (it.acc >= it.hp && it.count > 0) { it.acc -= it.hp; it.count--; bm.kill(it, it.count); emit('kill', it) } }
      else if (it.kind === 'boss') { it.hp = Math.max(0, it.hp - v); if (it.hp <= 0 && !won) { won = true; bm.kill(it).end(true); emit('win', run) } }
    }
    run.update = (dt, steer) => {
      if (won || lost) return run.state()
      t += dt
      const speed = run.numbers.speed
      const half = o.width / 2 - Math.min(run.radius(), o.width / 2 - 0.4)
      sq.x = clamp(sq.x + clamp(+steer || 0, -1, 1) * speed * 0.9 * dt, -half, half)
      const boss = run.boss
      const nearBoss = boss.hp > 0 && sq.z - boss.z < 7
      if (!bossSeen && boss.hp > 0 && sq.z - boss.z < 30) { bossSeen = true; emit('boss', boss) }
      if (!clash && !nearBoss) sq.z -= speed * dt
      // Стрельба: урон сразу, события выстрела не чаще 10 в секунду (для пуль и вспышек).
      const tg = aim()
      if (tg) {
        damage(tg, run.dps() * dt)
        fireT -= dt
        if (fireT <= 0) { fireT = 1 / Math.min(10, WEAPONS[sq.weapon].rate * Math.min(3, sq.count)); emit('shot', tg) }
      }
      for (const it of run.items) {
        if (it.kind === 'gates' && !it.used && sq.z <= it.z) {
          it.used = true
          const g = sq.x < 0 ? it.left : it.right, before = sq.count
          sq.count = M.gate(sq.count, g.op, g.v)
          it.picked = sq.x < 0 ? 'left' : 'right'
          emit('gate', g, sq.count - before)
        } else if (it.kind === 'barrel' && sq.z <= it.z + 0.6 && sq.z >= it.z - 0.6 && Math.abs(it.x - sq.x) < it.w / 2 + run.radius() * 0.7) {
          if (!it.dead) {
            // Врезались в целую бочку: теряем до трети отряда, тем больше, чем она целее.
            const lose = Math.min(sq.count, Math.max(1, Math.ceil(sq.count * 0.3 * it.hp / it.max)))
            sq.count -= lose; it.dead = true; it.got = true; bm.death(lose); emit('crash', it, lose)
          } else if (!it.got) {
            it.got = true
            if (it.drop.kind === 'weapon') sq.weapon = Math.min(WEAPONS.length - 1, sq.weapon + 1); else sq.count += it.drop.n
            emit('drop', it.drop, it)
          }
        } else if (it.kind === 'enemies' && it.count > 0) {
          if (sq.z - it.z < 30) it.z += it.speed * dt
          if (it.z >= sq.z - run.radius() - 0.6) {
            if (!clash) emit('clash', it)
            clash = it
            const [a, b] = M.clash(sq.count, it.count, dt, 25 + 0.5 * Math.min(sq.count, it.count))
            bm.death(sq.count - a)
            sq.count = a; it.count = b
            if (b <= 0) clash = null
          }
        } else if (it.kind === 'boss' && it.hp > 0 && nearBoss) {
          it.z = Math.min(sq.z - run.radius() - 0.8, it.z + it.speed * dt)
          if (sq.z - it.z < run.radius() + 1.2) { it.acc += it.kill * dt; const k = Math.min(sq.count, Math.floor(it.acc)); if (k) { it.acc -= k; sq.count -= k; bm.death(k); emit('hurt', k) } }
        }
      }
      if (clash && clash.count <= 0) clash = null
      bm.update(dt, sq.count)
      if (sq.count <= 0 && !won) { lost = true; bm.end(false); emit('lose', run) }
      return run.state()
    }
    // Позиции бойцов для рисования (не больше max): строй вокруг отряда.
    run.units = (max) => M.formation(sq.count, o.spacing, 'circle', max || 150).map((p) => ({ x: sq.x + p.x, z: sq.z + p.z }))
    run.state = () => {
      const g = run.items.find((it) => it.kind === 'gates' && !it.used)
      const tg = aim()
      const gv = g && { left: M.gate(sq.count, g.left.op, g.left.v), right: M.gate(sq.count, g.right.op, g.right.v) }
      return {
        level: run.level, count: sq.count, weapon: WEAPONS[sq.weapon].name, z: r2(sq.z), x: r2(sq.x), progress: r2(clamp(-sq.z / run.length, 0, 1)),
        gates: g ? { dz: r2(sq.z - g.z), left: M.gateText(g.left.op, g.left.v), right: M.gateText(g.right.op, g.right.v), best: gv.left >= gv.right ? 'left' : 'right' } : null,
        target: tg ? { kind: tg.kind, dz: r2(sq.z - tg.z), x: r2(tg.x || 0), hp: r2(tg.hp != null && tg.kind !== 'enemies' ? tg.hp : tg.count) } : null,
        boss: run.boss ? { hp: r2(run.boss.hp), max: run.boss.max, dz: r2(sq.z - run.boss.z) } : null,
        clash: !!clash, won, lost, balance: bm.state(),
      }
    }
    // Бот: к лучшим воротам; от бочки, которую не успеть сбить, в сторону; к выпавшему оружию.
    // bot.skill 0..1 (сервер проходит «сильно» 1 и «средне» 0.5): ниже — позже видит ворота, чаще
    // путает похожие ворота, берёт только лёгкие бочки и не всегда обходит целые. Ошибки с зерном.
    run.autoplay = async (bot, opts) => {
      const limit = (opts && opts.timeoutMs) || Infinity // конец прохождения задаёт runAutoplay
      const skill = clamp(bot && bot.skill != null && isFinite(bot.skill) ? +bot.skill : 1, 0, 1)
      const rr = rng(o.seed * 31 + run.level * 13 + Math.round(skill * 100)), slip = new Map()
      const miss = (it, p) => { if (!slip.has(it)) slip.set(it, rr() < p); return slip.get(it) }
      const W4 = o.width / 4
      for (let ms = 0; ms < limit; ms += 50) {
        const s = run.state()
        if (s.won || s.lost) break
        let want = 0
        if (s.gates && s.gates.dz < 6 + 20 * skill) {
          // Ошибается тем чаще, чем ближе ворота по итогу: +3 и +5 путает, +2 и −2 почти нет.
          const g = run.items.find((it) => it.kind === 'gates' && !it.used)
          const a = M.gate(sq.count, g.left.op, g.left.v), b = M.gate(sq.count, g.right.op, g.right.v)
          const side = miss(g, (1 - skill) * 0.5 * Math.min(a, b) / Math.max(1, a, b)) ? (s.gates.best === 'left' ? 'right' : 'left') : s.gates.best
          want = side === 'left' ? -W4 : W4
        }
        const b = run.items.find((it) => it.kind === 'barrel' && !it.got && it.z < sq.z && sq.z - it.z < 14)
        if (b && (!s.gates || s.gates.dz > sq.z - b.z) && !miss(b, (1 - skill) * 0.6)) {
          const need = b.hp / Math.max(0.1, run.dps()), arrive = (sq.z - b.z) / run.numbers.speed
          want = b.dead || need < arrive * 0.8 * (0.4 + 0.6 * skill) ? b.x : -Math.sign(b.x || 1) * W4
        }
        const dx = want - sq.x
        if (Math.abs(dx) > 0.25) { bot.hold(dx < 0 ? 'left' : 'right', true); bot.hold(dx < 0 ? 'right' : 'left', false) } else { bot.hold('left', false); bot.hold('right', false) }
        await bot.wait(50)
      }
      bot.hold('left', false); bot.hold('right', false)
      const s = run.state()
      return s.won ? 'win' : s.lost ? 'lose' : undefined
    }
    return run.reset()
  }
  M.gates.numbers = gatesNumbers

  // ---------- файтинг (как Street Fighter): два бойца, вид сбоку ----------

  // Единицы: рост бойца 100, x по арене вправо, y высота над полом (вверх). Шаг 1/60 с, время в кадрах.
  // Ввод шага у игрока одно число-маска FB: по сети шлётся оно (M.fighter.pack), fight.step(a, b) детерминирован.
  const FB = { left: 1, right: 2, up: 4, down: 8, lp: 16, lk: 32, hp: 64, hk: 128, sp: 256, super: 512, block: 1024 }
  const FKEYS = Object.keys(FB)
  const FBTN = 1008 // кнопки ударов: lp lk hp hk sp super
  const FBUF = 8 // столько кадров нажатие ждёт, пока боец освободится (буфер ввода)
  const FG = 0.45, FJUMP = 9.6, FJX = 3, FWALK = 2.2, FBACK = 1.7, FHALF = 18
  // Приёмы. startup active recovery: кадры замаха, удара и восстановления; dmg из 1000 здоровья; stun, bstun:
  // кадры хитстана и блокстана; push: отбрасывание; box: хитбокс [вперёд от ног, высота низа, ширина, высота]
  // бойца, смотрящего вправо (в прыжке от его высоты); level: mid, low (блок только присев), over (только стоя);
  // down: сбивает с ног ('last' последний удар серии); launch: подбрасывает в воздухе; inv: [с, по] неуязвим;
  // vx, vy: рывок; every: серия, удар каждые N кадров; motion: движение и кнопка (236P: ↓↘→ и рука, K нога);
  // chain: в какие приёмы можно отменить по попаданию (без него лёгкие в тяжёлые и всё в спецприёмы и супер).
  const FMOVES = {
    lp: { anim: 'punch', kind: 'light', startup: 4, active: 2, recovery: 7, dmg: 35, stun: 13, bstun: 9, push: 4, box: [20, 62, 38, 14] },
    lk: { anim: 'kick', kind: 'light', startup: 5, active: 3, recovery: 9, dmg: 45, stun: 14, bstun: 10, push: 4.5, box: [20, 34, 44, 18] },
    hp: { anim: 'heavy', kind: 'heavy', startup: 7, active: 3, recovery: 15, dmg: 95, stun: 19, bstun: 13, push: 6, box: [22, 58, 50, 20] },
    hk: { anim: 'kick', kind: 'heavy', startup: 9, active: 4, recovery: 18, dmg: 110, stun: 20, bstun: 14, push: 7.5, box: [20, 46, 58, 22] },
    clp: { anim: 'punch', pose: 'crouch', kind: 'light', startup: 4, active: 2, recovery: 7, dmg: 30, stun: 12, bstun: 8, push: 4, box: [20, 34, 36, 14] },
    clk: { anim: 'kick', pose: 'crouch', kind: 'light', startup: 5, active: 3, recovery: 9, dmg: 40, stun: 13, bstun: 9, push: 4, box: [18, 0, 50, 16], level: 'low' },
    chp: { anim: 'heavy', pose: 'crouch', kind: 'heavy', startup: 6, active: 4, recovery: 16, dmg: 90, stun: 19, bstun: 12, push: 5, box: [8, 46, 34, 64], launch: 8 },
    chk: { anim: 'kick', pose: 'crouch', kind: 'heavy', startup: 8, active: 4, recovery: 22, dmg: 100, stun: 20, bstun: 13, push: 6, box: [16, 0, 66, 16], level: 'low', down: true },
    jlp: { anim: 'punch', pose: 'air', kind: 'light', startup: 4, active: 8, recovery: 4, dmg: 55, stun: 15, bstun: 10, push: 3, box: [14, 14, 36, 20], level: 'over' },
    jlk: { anim: 'kick', pose: 'air', kind: 'light', startup: 4, active: 10, recovery: 4, dmg: 60, stun: 16, bstun: 10, push: 3, box: [10, -10, 42, 26], level: 'over' },
    jhp: { anim: 'heavy', pose: 'air', kind: 'heavy', startup: 6, active: 6, recovery: 6, dmg: 100, stun: 20, bstun: 12, push: 4, box: [14, 4, 44, 26], level: 'over' },
    jhk: { anim: 'kick', pose: 'air', kind: 'heavy', startup: 7, active: 6, recovery: 6, dmg: 110, stun: 20, bstun: 12, push: 4, box: [8, -14, 54, 28], level: 'over' },
    wave: { anim: 'special', kind: 'special', motion: '236P', startup: 12, active: 1, recovery: 28, dmg: 85, proj: { speed: 5.5, dmg: 85, stun: 18, bstun: 14, push: 5, w: 28, h: 24, y: 50 } },
    rise: { anim: 'special', kind: 'special', motion: '623P', startup: 3, active: 12, recovery: 22, dmg: 130, stun: 30, bstun: 16, push: 3, box: [4, 40, 34, 70], inv: [0, 8], vy: 11, vx: 1.5, down: true },
    rush: { anim: 'special', kind: 'special', motion: '214K', startup: 8, active: 16, recovery: 16, dmg: 110, stun: 22, bstun: 14, push: 7, box: [8, 36, 48, 30], vx: 6.5 },
    super: { anim: 'special', kind: 'super', motion: '236236P', startup: 6, active: 30, recovery: 26, every: 6, dmg: 65, stun: 24, bstun: 12, push: 2.5, box: [6, 20, 56, 70], vx: 4, inv: [0, 12], cost: 100, down: 'last' },
  }
  const FHURT = { stand: [-18, 0, 36, 96], crouch: [-20, 0, 40, 60], air: [-17, 6, 34, 80], fall: [-34, 4, 60, 34] }
  const FSTOP = { light: 7, heavy: 11, special: 12, super: 5 } // стоп-кадр при попадании, кадры
  // ИИ: react задержка реакции (кадры), block доля блоков, aggr напор, special спецприёмы, combo цепочки,
  // anti сбивает прыжок, jump прыжки, think кадров между решениями.
  const FAI = {
    easy: { react: 26, block: 0.15, aggr: 0.35, special: 0.06, combo: 0.05, anti: 0, jump: 0.03, think: 26 },
    normal: { react: 15, block: 0.5, aggr: 0.5, special: 0.25, combo: 0.4, anti: 0.35, jump: 0.07, think: 16 },
    hard: { react: 8, block: 0.85, aggr: 0.6, special: 0.4, combo: 0.8, anti: 0.75, jump: 0.08, think: 9 },
  }
  // Клавиши: один игрок (против ИИ) и двое на одной клавиатуре (второй с суффиксом 2: left2, lp2...).
  const FSOLO = { left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'], lp: 'KeyJ', lk: 'KeyK', hp: 'KeyU', hk: 'KeyI', sp: 'KeyL', super: 'KeyO', block: ['ShiftLeft', 'ShiftRight'] }
  const FDUO = {
    left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lp: 'KeyF', lk: 'KeyG', hp: 'KeyR', hk: 'KeyT', sp: 'KeyH', super: 'KeyY', block: 'ShiftLeft',
    left2: 'ArrowLeft', right2: 'ArrowRight', up2: 'ArrowUp', down2: 'ArrowDown', lp2: ['Numpad1', 'Comma'], lk2: ['Numpad2', 'Period'], hp2: ['Numpad4', 'KeyL'], hk2: ['Numpad5', 'Semicolon'], sp2: ['Numpad3', 'Slash'], super2: ['Numpad6', 'Quote'], block2: 'ShiftRight',
  }
  const fTotal = (a) => a.startup + a.active + a.recovery
  const fReach = (a) => (a.box ? a.box[0] + a.box[2] : 0) + (a.vx || 0) * a.active
  const fOver = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
  // Направление как на цифровой клавиатуре относительно лица бойца: 5 нейтраль, 6 вперёд, 4 назад, 2 вниз, 3 вниз-вперёд.
  const fDir = (v, face) => 5 + ((v & FB.right ? 1 : 0) - (v & FB.left ? 1 : 0)) * face + 3 * ((v & FB.up ? 1 : 0) - (v & FB.down ? 1 : 0))
  const fBits = (d, face) => { const x = (((d - 1) % 3) - 1) * face; return (d >= 7 ? FB.up : d <= 3 ? FB.down : 0) | (x > 0 ? FB.right : x < 0 ? FB.left : 0) }
  const fStrong = (p) => (p & FB.hk ? 'hk' : p & FB.hp ? 'hp' : p & FB.lk ? 'lk' : p & FB.lp ? 'lp' : '')
  const fDirOk = (d, w) => d === w || (w === 6 && d === 9) || (w === 4 && d === 7)
  // Движение seq закончено к кадру k истории H (последнее направление не раньше 4 кадров до нажатия), всё за win кадров.
  function fMotion(H, k, seq, win) {
    let i = k, j = seq.length - 1
    while (i >= 0 && H[i][0] === 5 && k - i < 4) i--
    if (i < 0 || !fDirOk(H[i][0], seq[j])) return false
    for (j--, i--; j >= 0 && i >= 0 && k - i <= win; i--) if (fDirOk(H[i][0], seq[j])) j--
    return j < 0
  }

  // fighter({ fighters: [{ name, hp, speed, power, moves }], ai, rounds, time, width, gap, seed, keys }): бой.
  // ai: 'easy' | 'normal' | 'hard' за второго, null двое на одной клавиатуре, ['hard', 'easy'] оба ИИ.
  // moves бойца правят таблицу FMOVES ({ hp: { dmg: 100 }, wave: null } убирает волну).
  M.fighter = (o) => {
    o = Object.assign({ width: 640, gap: 420, rounds: 2, time: 60, seed: 1, ai: 'normal' }, o)
    const ais = Array.isArray(o.ai) ? [o.ai[0] || null, o.ai[1] || null] : [null, o.ai || null]
    const duo = !ais[0] && !ais[1]
    const MV = [0, 1].map((i) => {
      const own = ((o.fighters || [])[i] || {}).moves || {}, t = {}
      for (const n of Object.keys(FMOVES).concat(Object.keys(own))) if (own[n] !== null && (FMOVES[n] || own[n])) t[n] = Object.assign({}, FMOVES[n], own[n])
      return t
    })
    // Спецприёмы по движениям: длинные раньше, «дракон» (623) раньше волны (236).
    const SPEC = MV.map((t) => Object.keys(t).filter((n) => t[n].motion).map((n) => [n, t[n].motion.slice(0, -1).split('').map(Number), t[n].motion.slice(-1)])
      .sort((a, b) => b[1].length - a[1].length || (b[1][0] === 6) - (a[1][0] === 6)))
    const m = { p: [], shots: [], phase: 'intro', round: 1, timer: o.time, winner: -1, frame: 0, stop: 0, slow: 0, pt: 0, tf: 0, seed: (o.seed >>> 0) || 1, sid: 0, width: o.width, rounds: o.rounds, left: 24, right: o.width - 24 }
    const emit = events(m)
    const rnd = () => { m.seed = (m.seed + 0x6d2b79f5) >>> 0; let t = m.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
    for (let i = 0; i < 2; i++) {
      const d = Object.assign({ name: 'P' + (i + 1), hp: 1000, speed: 1, power: 1 }, (o.fighters || [])[i])
      m.p.push({ i, name: d.name, maxHp: d.hp, speed: d.speed, power: d.power, hp: d.hp, meter: 0, wins: 0, mid: 0, ai: ais[i] ? { lvl: ais[i] } : null })
    }
    if (o.keys !== false && G.input && G.input.bind) G.input.bind(duo ? FDUO : FSOLO)
    const box = (f, b) => ({ x: f.face > 0 ? f.x + b[0] : f.x - b[0] - b[2], y: f.y + b[1], w: b[2], h: b[3] })
    const sbox = (s) => ({ x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h })
    const mv = (f) => (f.st === 'attack' && f.move ? MV[f.i][f.move.n] : null)

    function place(f) {
      Object.assign(f, {
        x: m.width / 2 + (f.i ? 110 : -110), y: 0, vx: 0, vy: 0, pv: 0, px: 0, face: f.i ? -1 : 1, hp: f.maxHp, st: 'stand', anim: 'idle', pose: 'stand', walk: 0, at: 0, ak: '',
        move: null, stun: 0, timer: 0, inv: 0, guard: null, low: false, combo: 0, juggle: 0, airUsed: false, held: 0, dir: 5, hist: [],
      })
      if (f.ai) Object.assign(f.ai, { q: [], seen: [], next: 0, hold: 5, blk: '', on: false, low: false, air: false })
    }
    function newRound() {
      Object.assign(m, { shots: [], phase: 'intro', pt: 0, tf: 0, timer: o.time, stop: 0, slow: 0, winner: -1 })
      m.p.forEach(place)
    }
    m.reset = () => {
      Object.assign(m, { round: 1, frame: 0, sid: 0, seed: (o.seed >>> 0) || 1 })
      m.p.forEach((f) => { f.wins = 0; f.meter = 0; f.mid = 0 })
      newRound()
      return m
    }

    // ----- ввод -----
    // В стоп-кадре время буфера стоит: новый кадр истории только на нажатие, направление правит последний.
    function record(f, v, frozen) {
      const press = v & ~f.held & FBTN, last = f.hist[f.hist.length - 1]
      f.held = v; f.dir = fDir(v, f.face)
      if (frozen && last && !press) { if (!last[1]) last[0] = f.dir; return }
      f.hist.push([f.dir, press])
      if (f.hist.length > 40) f.hist.shift()
    }
    const has = (f, n) => { const a = MV[f.i][n]; return !!a && (!a.cost || f.meter >= a.cost) && (!a.proj || !m.shots.some((s) => s.owner === f.i)) }
    // Какой приём даёт нажатие p в кадре k истории: супер, спецприём по движению или кнопкой sp, обычный удар.
    function choose(f, p, k, air) {
      const d = f.hist[k][0]
      if (air) { const b = fStrong(p); return b && !f.airUsed && has(f, 'j' + b) ? 'j' + b : null }
      if (p & FB.super) return has(f, 'super') ? 'super' : null
      const P = p & (FB.lp | FB.hp), K = p & (FB.lk | FB.hk)
      for (const [n, seq, btn] of SPEC[f.i]) if ((btn === 'K' ? K : btn === 'P' ? P : P | K) && has(f, n) && fMotion(f.hist, k, seq, seq.length > 3 ? 34 : 16)) return n
      // Кнопка «спец» для телефона: просто волна, вперёд рывок, вниз апперкот.
      if (p & FB.sp) { for (const n of d <= 3 ? ['rise', 'rush', 'wave'] : d === 6 || d === 9 ? ['rush', 'wave', 'rise'] : ['wave', 'rush', 'rise']) if (has(f, n)) return n; return null }
      const b = fStrong(p)
      if (!b) return null
      return d <= 3 && has(f, 'c' + b) ? 'c' + b : has(f, b) ? b : null
    }
    // Отмена приёма в следующий (комбо): только после попадания или блока, до конца окна.
    function chain(f, cur, n) {
      const a = MV[f.i][cur.n], b = MV[f.i][n]
      if (!cur.hit || cur.t > a.startup + a.active + Math.min(a.recovery, 10)) return false
      if (a.chain) return a.chain.split(' ').indexOf(n) >= 0
      if (a.pose === 'air' || b.pose === 'air') return false
      if (b.kind === 'super') return a.kind !== 'super'
      if (b.kind === 'special') return a.kind === 'light' || a.kind === 'heavy'
      return a.kind === 'light' && (b.kind === 'light' || b.kind === 'heavy')
    }
    function pick(f, cur) {
      const H = f.hist, air = f.st === 'air' || (cur && MV[f.i][cur.n].pose === 'air')
      for (let k = H.length - 1; k >= 0 && k >= H.length - FBUF; k--) {
        if (!H[k][1]) continue
        const n = choose(f, H[k][1], k, air)
        if (!n || (cur && !chain(f, cur, n))) continue
        for (let j = 0; j <= k; j++) H[j][1] = 0
        return n
      }
      return null
    }
    // Удар соперника рядом (замах или удар) или летящий снаряд: уровень, который надо держать.
    function threat(f) {
      const foe = m.p[1 - f.i], a = mv(foe)
      if (a && foe.move.t < a.startup + a.active && Math.abs(foe.x - f.x) < fReach(a) + 40) return a.level || 'mid'
      for (const s of m.shots) if (s.owner !== f.i && (f.x - s.x) * s.vx > 0 && Math.abs(f.x - s.x) < 220) return 'mid'
      return null
    }

    // ----- шаг бойца -----
    function start(f, n) {
      const a = MV[f.i][n]
      f.st = 'attack'; f.mid++; f.move = { n, t: 0, s: a.startup, a: a.active, r: a.recovery, hit: false, blk: false, tk: -1 }; f.guard = null
      if (a.pose === 'air') f.airUsed = true
      else if (f.y <= 0) f.vx = 0
      if (a.cost) f.meter -= a.cost
      if (a.kind === 'special') f.meter = Math.min(100, f.meter + 3)
      emit('attack', f, { name: n, kind: a.kind })
      if (a.kind === 'super') { m.stop = 30; emit('super', f) }
    }
    function think(f) {
      if (m.phase !== 'fight') { if (f.st === 'stand' || f.st === 'crouch') { f.st = 'stand'; f.vx = 0; f.guard = null } return }
      const cur = f.st === 'attack' ? f.move : null
      if (f.st === 'stand' || f.st === 'crouch' || (f.st === 'air' && !f.airUsed) || (cur && cur.hit)) { const n = pick(f, cur); if (n) return start(f, n) }
      if (f.st !== 'stand' && f.st !== 'crouch') return
      const d = f.dir, blk = !!(f.held & FB.block), th = threat(f)
      if (d >= 7 && !blk) {
        f.st = 'air'; f.vy = FJUMP; f.vx = (d === 9 ? 1 : d === 7 ? -1 : 0) * FJX * f.speed * f.face; f.airUsed = false; f.guard = null
        emit('jump', f)
      } else if (d <= 3) { f.st = 'crouch'; f.vx = 0; f.guard = (th && d === 1) || blk ? 'low' : null }
      else { f.st = 'stand'; f.guard = (th && d === 4) || blk ? 'high' : null; f.vx = f.guard ? 0 : (d === 6 ? FWALK : d === 4 ? -FBACK : 0) * f.speed * f.face }
    }
    function end(f) { f.move = null; f.vx = 0; f.st = f.dir <= 3 ? 'crouch' : 'stand' }
    function land(f) {
      if (f.st === 'air') { f.st = 'stand'; f.vx = 0; emit('land', f) }
      else if (f.st === 'attack') { const a = mv(f); f.vx = 0; if (a.pose === 'air' || f.move.t >= fTotal(a)) { end(f); emit('land', f) } }
      else if (f.st === 'fall') { f.vx = 0; f.st = 'down'; f.timer = 34; emit('down', f) }
      else if (f.st === 'ko') { f.vx = 0; emit('down', f) }
    }
    function body(f) {
      const a = mv(f)
      if (a) {
        const t = f.move.t, on = t >= a.startup && t < a.startup + a.active
        if (a.vx != null) f.vx = on ? a.vx * f.face : f.y > 0 ? f.vx : 0
        if (a.vy && t === a.startup) f.vy = a.vy
        if (a.proj && t === a.startup) shoot(f, a.proj)
      }
      if (f.y > 0 || f.vy > 0) {
        f.vy -= FG; f.y += f.vy
        if (f.y <= 0) { f.y = 0; f.vy = 0; land(f) }
      }
      f.x += f.vx + f.pv
      f.pv = Math.abs(f.pv) < 0.05 ? 0 : f.pv * 0.8
    }
    // Стены арены, не дальше ширины экрана (gap) и тела не проходят друг сквозь друга (кроме прыжка над головой).
    function bodies() {
      const [a, b] = m.p, wall = (f) => { f.x = clamp(f.x, m.left, m.right) }
      wall(a); wall(b)
      const dx = b.x - a.x
      if (Math.abs(dx) > o.gap) {
        const s = dx > 0 ? 1 : -1
        if ((a.px - a.x) * s >= (b.x - b.px) * s) a.x = b.x - s * o.gap; else b.x = a.x + s * o.gap
      }
      const over = FHALF * 2 - Math.abs(b.x - a.x)
      if (over > 0 && Math.abs(a.y - b.y) < 70) {
        const s = b.x !== a.x ? (b.x > a.x ? 1 : -1) : a.face
        a.x -= (s * over) / 2; b.x += (s * over) / 2
        if (a.x < m.left || a.x > m.right) { wall(a); b.x = a.x + s * FHALF * 2 } else if (b.x < m.left || b.x > m.right) { wall(b); a.x = b.x - s * FHALF * 2 }
      }
    }
    function faceFoe(f) {
      const foe = m.p[1 - f.i]
      if (f.y <= 0 && (f.st === 'stand' || f.st === 'crouch' || f.st === 'getup') && Math.abs(foe.x - f.x) > 1) f.face = foe.x > f.x ? 1 : -1
    }
    function tick(f) {
      f.at++
      if (f.inv > 0) f.inv--
      if (f.st === 'attack') {
        const a = mv(f)
        if (++f.move.t >= fTotal(a)) { if (f.y <= 0) end(f); else if (a.pose === 'air') { f.st = 'air'; f.move = null } }
      } else if (f.st === 'hit' || f.st === 'block') { if (--f.stun <= 0) f.st = f.low && m.phase === 'fight' ? 'crouch' : 'stand' }
      else if (f.st === 'down') { if (--f.timer <= 0) { f.st = 'getup'; f.timer = 16 } }
      else if (f.st === 'getup') { if (--f.timer <= 0) { f.st = 'stand'; f.juggle = 0; f.inv = 4 } }
    }
    const ANIM = { air: 'jump', hit: 'hit', block: 'block', fall: 'ko', down: 'ko', ko: 'ko', getup: 'crouch', win: 'win' }
    // anim, pose и at (кадров с начала): по ним look2d выбирает кадр спрайта.
    function animate(f) {
      const a = mv(f)
      const low = f.st === 'crouch' || f.st === 'getup' || ((f.st === 'hit' || f.st === 'block') && f.low)
      f.pose = a ? a.pose || 'stand' : f.y > 0 && f.st !== 'fall' && f.st !== 'ko' ? 'air' : low ? 'crouch' : 'stand'
      f.walk = f.st === 'stand' && f.vx ? Math.sign(f.vx * f.face) : 0
      f.anim = a ? a.anim : f.st === 'stand' ? (f.guard ? 'block' : f.walk ? 'walk' : 'idle') : f.st === 'crouch' ? (f.guard ? 'block' : 'crouch') : ANIM[f.st] || 'idle'
      const key = f.anim + f.pose + (a ? f.mid : '')
      if (key !== f.ak) { f.ak = key; f.at = 0 }
    }

    // ----- удары -----
    function hurt(f) {
      const a = mv(f)
      if (f.inv > 0 || f.st === 'down' || f.st === 'getup' || f.st === 'ko' || (f.st === 'fall' && f.juggle > 1) || (a && a.inv && f.move.t >= a.inv[0] && f.move.t <= a.inv[1])) return []
      const pose = f.st === 'fall' ? 'fall' : f.y > 0 ? 'air' : f.st === 'crouch' || (a && a.pose === 'crouch') || ((f.st === 'hit' || f.st === 'block') && f.low) ? 'crouch' : 'stand'
      const out = [box(f, FHURT[pose])]
      // Вытянутая рука или нога тоже уязвима: промах наказуем.
      if (a && a.box && f.move.t >= a.startup - 1 && f.move.t < a.startup + a.active + (a.recovery >> 1)) out.push(box(f, [a.box[0], a.box[1] + 2, Math.max(4, a.box[2] - 8), Math.max(4, a.box[3] - 4)]))
      return out
    }
    function strike(f) {
      const a = mv(f)
      if (!a || !a.box) return null
      const t = f.move.t - a.startup
      if (t < 0 || t >= a.active) return null
      const tk = a.every ? Math.floor(t / a.every) : 0
      return { box: box(f, a.box), tk, last: !a.every || tk >= Math.ceil(a.active / a.every) - 1, n: f.move.n }
    }
    function blocks(D, level) {
      if (D.y > 0 || !(D.st === 'stand' || D.st === 'crouch' || D.st === 'block')) return false
      const d = D.dir, blk = D.held & FB.block
      if (D.st !== 'block' && !blk && d !== 4 && d !== 1) return false
      const low = d >= 1 && d <= 3 ? true : d === 4 || d === 7 || blk ? false : D.low
      if ((level === 'low' && !low) || (level === 'over' && low)) return false
      D.low = low
      return true
    }
    function push(A, D, amount, dir, near) {
      D.pv = dir * amount
      // Соперник в углу: отлетает тот, кто бьёт.
      if (near && D.y <= 0 && (dir > 0 ? D.x >= m.right - 1 : D.x <= m.left + 1)) A.pv = -dir * amount * 0.9
    }
    function down(D, dir, ko, launch) {
      D.st = ko ? 'ko' : 'fall'; D.move = null; D.guard = null; D.juggle++
      D.vy = launch && D.y > 0 ? launch : D.y > 0 ? 5 : ko ? 6.5 : 6
      D.vx = dir * (ko ? 2.8 : 2.4)
    }
    function connect(A, D, a, h, hb, shot) {
      const dir = shot ? (shot.vx > 0 ? 1 : -1) : A.face
      const info = {
        by: A, to: D, move: h.n, kind: a.kind, dmg: 0, combo: 0, blocked: false, counter: false, ko: false, shot: !!shot,
        x: r2((Math.max(h.box.x, hb.x) + Math.min(h.box.x + h.box.w, hb.x + hb.w)) / 2), y: r2((Math.max(h.box.y, hb.y) + Math.min(h.box.y + h.box.h, hb.y + hb.h)) / 2),
      }
      if (!shot && A.move) A.move.hit = true
      if (blocks(D, a.level || 'mid')) {
        if (!shot && A.move) A.move.blk = true
        const chip = a.kind === 'special' || a.kind === 'super' ? Math.round(a.dmg * A.power * 0.25) : 0
        D.hp = Math.max(0, D.hp - chip); D.st = 'block'; D.stun = a.bstun; D.vx = 0; D.guard = null; D.move = null
        push(A, D, a.push * 0.9, dir, !shot)
        A.meter = Math.min(100, A.meter + a.dmg * 0.04); D.meter = Math.min(100, D.meter + a.dmg * 0.02)
        info.dmg = chip; info.blocked = true
        if (D.hp <= 0) { info.ko = true; down(D, dir, true) }
        m.stop = Math.max(m.stop, D.hp <= 0 ? 30 : 5)
        return emit('block', info)
      }
      const n = (A.combo = D.st === 'hit' || D.st === 'fall' ? A.combo + 1 : 1)
      const da = mv(D)
      info.counter = !!(da && D.move.t < da.startup)
      const dmg = Math.max(1, Math.round(a.dmg * A.power * (n > 2 ? Math.max(0.4, 1 - 0.12 * (n - 2)) : 1) * (a.every && h.last ? 1.6 : 1) * (info.counter ? 1.2 : 1)))
      const wasLow = D.st === 'crouch' || (da && da.pose === 'crouch') || ((D.st === 'hit' || D.st === 'block') && D.low)
      D.hp = Math.max(0, D.hp - dmg)
      A.meter = Math.min(100, A.meter + dmg * 0.1); D.meter = Math.min(100, D.meter + dmg * 0.06)
      Object.assign(info, { dmg, combo: n, ko: D.hp <= 0 })
      D.move = null; D.guard = null
      if (D.hp <= 0 || (a.down === 'last' ? h.last : a.down) || D.y > 0) down(D, dir, D.hp <= 0, a.launch)
      else { D.st = 'hit'; D.stun = a.stun + (info.counter ? 4 : 0); D.vx = 0; D.low = wasLow; push(A, D, a.push, dir, !shot) }
      m.stop = Math.max(m.stop, D.hp <= 0 ? 30 : a.stop || (a.kind === 'super' && h.last ? 16 : FSTOP[a.kind] || 8))
      emit('hit', info)
      if (n > 1) emit('combo', A, n)
    }
    function hits() {
      const got = []
      for (const f of m.p) {
        const h = strike(f)
        if (!h || f.move.tk === h.tk) continue
        const hb = hurt(m.p[1 - f.i]).find((b) => fOver(h.box, b))
        if (hb) got.push([f, h, hb, mv(f)])
      }
      // Обмен ударами: оба попадания засчитываются.
      for (const [f, h, hb, a] of got) { if (f.move) f.move.tk = h.tk; connect(f, m.p[1 - f.i], a, h, hb, null) }
    }
    function shoot(f, pr) {
      const s = { id: ++m.sid, owner: f.i, move: f.move.n, x: f.x + f.face * 34, y: pr.y || 50, vx: (pr.speed || 5) * f.face, w: pr.w || 28, h: pr.h || 24, life: pr.life || 150, dmg: pr.dmg || 60, stun: pr.stun || 18, bstun: pr.bstun || 14, push: pr.push || 5, kind: 'special', stop: 9 }
      m.shots.push(s)
      emit('shot', f, s)
    }
    function shots() {
      const S = m.shots
      for (const s of S) { s.x += s.vx; s.life-- }
      for (const s of S) for (const q of S) if (s.owner < q.owner && s.life > 0 && q.life > 0 && fOver(sbox(s), sbox(q))) { s.life = q.life = 0; emit('clash', { x: r2((s.x + q.x) / 2), y: s.y }) }
      for (const s of S) {
        if (s.life <= 0) continue
        const D = m.p[1 - s.owner], b = sbox(s), hb = hurt(D).find((x) => fOver(b, x))
        if (hb) { s.life = 0; connect(m.p[s.owner], D, s, { box: b, tk: 0, last: true, n: s.move }, hb, s) }
      }
      m.shots = S.filter((s) => s.life > 0 && s.x > -40 && s.x < m.width + 40)
    }

    // ----- раунды -----
    function endRound(w, by) {
      Object.assign(m, { phase: by, pt: 0, winner: w, slow: by === 'ko' ? 36 : 0 })
      if (w >= 0) m.p[w].wins++
      if (by === 'ko') emit('ko', m.p[w >= 0 ? 1 - w : 0], w >= 0 ? m.p[w] : null)
      else emit('timeup', w >= 0 ? m.p[w] : null)
    }
    function timeUp() {
      const [a, b] = m.p, ra = a.hp / a.maxHp, rb = b.hp / b.maxHp, w = ra > rb ? 0 : rb > ra ? 1 : -1
      const l = w >= 0 && m.p[1 - w]
      if (l && l.y <= 0 && l.st !== 'attack') { l.st = 'ko'; l.move = null; l.vx = 0 }
      endRound(w, 'time')
    }
    function phase() {
      if (m.phase === 'intro') {
        if (m.pt === 0) emit('round', m.round)
        if (++m.pt >= 50) { m.phase = 'fight'; m.pt = 0; emit('fight', m.round) }
      } else if (m.phase === 'fight') {
        if (o.time && ++m.tf >= 60) { m.tf = 0; if (--m.timer <= 0) timeUp() }
      } else if (m.phase === 'ko' || m.phase === 'time') {
        const w = m.p[m.winner]
        if (++m.pt > 40 && w && (w.st === 'stand' || w.st === 'crouch')) { w.st = 'win'; w.vx = 0 }
        if (m.pt >= 100) {
          const [a, b] = m.p
          if (Math.max(a.wins, b.wins) >= m.rounds || m.round >= m.rounds * 2 + 1) {
            Object.assign(m, { phase: 'over', pt: 0, winner: a.wins > b.wins ? 0 : b.wins > a.wins ? 1 : -1 })
            emit('over', m.winner >= 0 ? m.p[m.winner] : null)
          } else { m.round++; newRound() }
        }
      }
    }

    // ----- ИИ: ввод как у игрока, видит соперника с задержкой реакции -----
    function aiInput(f) {
      const A = f.ai, L = FAI[A.lvl] || FAI.normal, foe = m.p[1 - f.i], t = MV[f.i]
      A.seen.push([foe.st, foe.move ? foe.move.n : '', foe.move ? foe.move.t : 0, foe.x, foe.y, foe.mid])
      while (A.seen.length > L.react) A.seen.shift()
      if (m.phase !== 'fight') { A.q = []; A.hold = 5; return 0 }
      const rel = (d, b) => fBits(d, f.face) | (b || 0), dist = Math.abs(foe.x - f.x), v = A.seen[0]
      // Блок: на каждый удар или снаряд решает раз, держать ли (block), и угадает ли подсечку.
      const th = threat(f)
      if (th) {
        const s = m.shots.find((q) => q.owner !== f.i), id = foe.st === 'attack' ? 'm' + foe.mid : 's' + (s ? s.id : 0)
        if (A.blk !== id) { A.blk = id; A.on = rnd() < L.block; A.low = th === 'low' && rnd() < 0.3 + L.block * 0.7 }
        if (A.on) { A.q = []; return rel(A.low ? 1 : 4) }
      }
      // Прыжок соперника (как видел react кадров назад): сбить апперкотом или сильной рукой присев.
      const up = v[4] > 30
      if (up && !A.air && dist < 150) { A.air = true; if (rnd() < L.anti) A.q = t.rise ? [[6, 0, 1], [2, 0, 1], [3, FB.hp, 1]] : [[2, FB.hp, 1]] } else if (!up) A.air = false
      if (A.q.length) { const s = A.q[0]; if (--s[2] <= 0) A.q.shift(); return rel(s[0], s[1]) }
      if ((f.st !== 'stand' && f.st !== 'crouch') || m.frame < A.next) return rel(A.hold)
      A.next = m.frame + L.think + Math.floor(rnd() * L.think)
      A.hold = 5
      const r = rnd(), wave = has(f, 'wave') && t.wave.proj
      const qcf = () => [[2, 0, 2], [3, 0, 2], [6, FB.lp, 1]]
      if (has(f, 'super') && dist < 110 && r < L.special * 2) A.q = [[5, FB.super, 1]]
      else if (dist > 160) {
        if (wave && r < L.special) A.q = qcf()
        else if (r < L.special + L.jump) A.q = [[9, 0, 4]]
        else A.hold = r < L.special + L.jump + L.aggr ? 6 : rnd() < 0.3 ? 4 : 5
      } else if (dist > 72) {
        if (r < L.aggr) A.hold = 6
        else if (r < L.aggr + L.special * 0.5 && t.rush) A.q = [[2, 0, 2], [1, 0, 2], [4, FB.lk, 1]]
        else if (r < L.aggr + L.special * 0.5 + 0.12) A.q = [[5, FB.hk, 1]]
        else A.hold = rnd() < 0.4 ? 4 : 5
      } else if (r < L.aggr + 0.2) {
        A.q = rnd() < L.combo ? [[5, FB.lp, 1], [5, 0, 7], [5, FB.lp, 1], [5, 0, 7], [5, FB.hp, 1], [5, 0, 9]].concat(wave ? qcf() : [[5, FB.sp, 1]])
          : [[rnd() < 0.3 ? 2 : 5, [FB.lp, FB.lk, FB.hp, FB.hk][Math.floor(rnd() * 4)], 1]]
      } else A.hold = rnd() < 0.5 ? 4 : 5
      return rel(A.hold)
    }

    // step(a, b): один кадр (1/60 с) с вводом обоих игроков; null за бойца с ИИ. Одинаковый ввод даёт одинаковый бой.
    m.step = (a, b) => {
      m.frame++
      const stopped = m.stop > 0
      m.p.forEach((f, i) => { let v = i ? b : a; if (v == null) v = f.ai ? (stopped ? f.held : aiInput(f)) : 0; record(f, v | 0, stopped) })
      if (stopped) { m.stop--; return m }
      if (m.slow > 0) m.slow--
      m.p.forEach((f) => { f.px = f.x })
      phase()
      m.p.forEach(think)
      m.p.forEach(body)
      bodies()
      m.p.forEach(faceFoe)
      if (m.phase === 'fight') {
        hits(); shots()
        const dead = m.p.filter((f) => f.hp <= 0)
        if (dead.length) endRound(dead.length > 1 ? -1 : 1 - dead[0].i, 'ko')
      } else m.shots = []
      m.p.forEach((f) => { const foe = m.p[1 - f.i]; if (foe.st !== 'hit' && foe.st !== 'fall') f.combo = 0 })
      m.p.forEach(tick)
      m.p.forEach(animate)
      return m
    }
    // read(i): маска ввода игрока i из Golem.input (у второго в игре вдвоём клавиши left2, lp2...).
    m.read = (i) => {
      const I = G.input
      if (!I) return 0
      const s = i && duo ? '2' : ''
      let v = 0
      for (const k of FKEYS) if (I.down(k + s) || I.pressed(k + s)) v |= FB[k]
      if (!s && I.down('jump')) v |= FB.up
      return v
    }
    // update([dt, a, b]): шаги по 1/60 с, ввод из Golem.input и ИИ; после нокаута замедление. Без dt время
    // меряется по часам (delta Phaser при низкой частоте кадров сглажена и отстаёт). Медленный кадр (до 0.25 с)
    // догоняется шагами: бой идёт в реальном времени и при 5 кадрах в секунду.
    let acc = 0, last = 0
    m.update = (dt, a, b) => {
      if (dt == null) { const now = root.performance ? root.performance.now() : Date.now(); dt = last ? (now - last) / 1000 : 0; last = now }
      acc += Math.min(0.25, Math.max(0, +dt || 0)) * (m.slow > 0 ? 0.4 : 1)
      for (let n = 0; acc >= 1 / 60 && n < 15; n++) {
        acc -= 1 / 60
        m.step(a !== undefined ? a : m.p[0].ai ? null : m.read(0), b !== undefined ? b : m.p[1].ai ? null : m.read(1))
      }
      if (acc >= 1 / 60) acc = 0
      return m.state()
    }
    // boxes(f): хёртбоксы, хитбокс этого кадра и тело (для отладки и своих проверок).
    m.boxes = (f) => { const s = strike(f); return { hurt: hurt(f), hit: s ? [s.box] : [], push: box(f, [-FHALF, 0, FHALF * 2, f.st === 'crouch' ? 60 : 90]) } }
    m.shotBox = sbox
    m.moves = (i) => MV[i]
    m.state = () => {
      const one = (f) => ({ hp: f.hp, st: f.st, anim: f.anim, x: r2(f.x), y: r2(f.y), meter: Math.floor(f.meter), wins: f.wins, combo: f.combo })
      const [a, b] = m.p
      // Исход ясен с решающего нокаута, экран победы позже. balance: время боя, проигранные раунды.
      const won = a.wins >= m.rounds || (m.phase === 'over' && m.winner === 0), lost = b.wins >= m.rounds || (m.phase === 'over' && m.winner !== 0)
      return {
        phase: m.phase, round: m.round, timer: m.timer, dist: r2(Math.abs(b.x - a.x)), p1: one(a), p2: one(b), won, lost,
        balance: Object.assign({ levelTime: r2(m.frame / 60), deaths: b.wins }, won || lost ? { win: won } : {}),
      }
    }
    // Снимок и откат для сети: только данные, бойцы те же объекты.
    const DATA = ['phase', 'round', 'timer', 'winner', 'frame', 'stop', 'slow', 'pt', 'tf', 'seed', 'sid']
    m.snapshot = () => { const s = { p: m.p, shots: m.shots }; DATA.forEach((k) => { s[k] = m[k] }); return JSON.parse(JSON.stringify(s)) }
    m.restore = (s) => {
      const c = JSON.parse(JSON.stringify(s))
      DATA.forEach((k) => { m[k] = c[k] })
      m.shots = c.shots
      m.p.forEach((f, i) => Object.assign(f, c.p[i]))
      return m
    }
    // Бот за первого: подходит, блокирует замах и снаряд (присев от подсечки), бьёт цепочку (рука или подсечка, сильная нога, рывок или супер).
    m.autoplay = async (bot, opts) => {
      const limit = (opts && opts.timeoutMs) || Infinity, me = m.p[0], foe = m.p[1], held = new Set(), CH = ['lp', 'hk', 'sp']
      const hold = (list) => {
        held.forEach((k) => { if (list.indexOf(k) < 0) { bot.hold(k, false); held.delete(k) } })
        list.forEach((k) => { if (!held.has(k)) { bot.hold(k, true); held.add(k) } })
      }
      let t = 0, step = 0, done = -1, tries = 0
      const wait = async (ms) => { await bot.wait(ms); t += ms }
      // Спец с удержанием вперёд: рывок (у бойца без рывка волна); dirs: что держать при нажатии.
      const tap = async (k, dirs) => { hold(dirs || (k === 'sp' ? [me.face > 0 ? 'right' : 'left'] : [])); await bot.press(k, 50); t += 50; hold([]) }
      const decided = () => m.phase === 'over' || Math.max(me.wins, foe.wins) >= m.rounds
      while (t < limit && !decided()) {
        if (m.phase !== 'fight') { hold([]); step = 0; await wait(40); continue }
        const fw = me.face > 0 ? 'right' : 'left', bk = me.face > 0 ? 'left' : 'right'
        if (me.st === 'attack') {
          hold([])
          // Цепочку продолжает только попадание; заблокированную бросает и готовится к блоку.
          if (me.move.hit && !me.move.blk && done !== me.mid && step < CH.length) { done = me.mid; await tap(step === 2 && has(me, 'super') ? 'super' : CH[step]); step++ } else await wait(16)
          continue
        }
        step = 0
        if (me.st !== 'stand' && me.st !== 'crouch') { hold([]); await wait(16); continue }
        const th = threat(me)
        if (th) { hold(th === 'low' ? [bk, 'down'] : [bk]); await wait(16); continue }
        if (Math.abs(foe.x - me.x) > 64 || foe.st === 'down' || foe.st === 'getup') { hold([fw]); await wait(16); continue }
        hold([])
        // Начало цепочки по очереди верхом и подсечкой: блок стоя или присев не держит всё.
        step = 1; done = -1
        await (tries++ % 2 ? tap('lk', ['down']) : tap('lp'))
      }
      hold([])
      return decided() ? (me.wins > foe.wins ? 'win' : 'lose') : undefined
    }
    return m.reset()
  }
  M.fighter.pack = (o) => FKEYS.reduce((v, k) => (o && o[k] ? v | FB[k] : v), 0)
  M.fighter.unpack = (v) => { const o = {}; FKEYS.forEach((k) => { o[k] = !!(v & FB[k]) }); return o }
  M.fighter.bits = FB
  M.fighter.moves = FMOVES
  // Кнопки телефона: Golem.touch({ joystick: 'left', buttons: M.fighter.buttons }); вверх прыжок, вниз присед, назад блок.
  M.fighter.buttons = [['lp', '👊'], ['lk', '🦶'], ['hp', '💥'], ['hk', '🦵'], ['sp', '✨'], ['super', '⚡']].map(([action, label]) => ({ action, label, size: 64 }))

  G.mech = M
})(typeof window !== 'undefined' ? window : this)
