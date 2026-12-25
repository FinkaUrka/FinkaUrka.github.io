/*
 * golem-title.js: главное меню игр Golem — отдельный экран до игры (не карточка паузы).
 * Ставит golem-kit.js рядом с собой (как audio.js): в игре его не подключают и своё меню не пишут.
 * Golem.flow строит меню сам; движки жанров передают в flow mainMenu (Golem.title.of(theme, {...})).
 *
 * theme.menu (агент или тема движка): { layout, title, tagline, accent } или false (прежняя карточка).
 *   layout: 'side' | 'poster' | 'cards' | 'arcade' | 'gothic'; без него по стилю и сеттингу (pick).
 * Golem.flow({ ..., mainMenu: { ...theme.menu, levels, unit, pick, best, scene, quality } }):
 *   levels(): [{ name, stars 0..3, best, locked, cur }] — кнопка «Уровни» (unit 'chapter': «Главы») и карточки;
 *   pick(i): до старта с выбранного уровня; best(): рекорд вместо сохранённого набором;
 *   scene: живой фон ({ start, stop }, fn(dt, t), Golem.title.orbit(L));
 *     по умолчанию холст игры медленно плывёт (drift), false без движения; quality: false прячет «Графику».
 * Экран: крупное название, подзаголовок, «Играть» (первая .golem-btn: её жмёт бот, Enter и пробел тоже),
 * «Уровни», «По сети» (net.js), «Настройки» (ползунки звука и музыки, качество графики, экранные кнопки),
 * «Как играть» (controls), рекорд и последний результат. Стрелки двигают выбор, Esc закрывает окно.
 * Вид: golem-title-look.js, фон: golem-title-scene.js.
 *
 * Лобби (Дима 07.12): раскладка 'lobby', когда mainMenu даёт sides, options или roster (поля проверяет lobbyOf):
 *   sides: [{ id, name, color, emblem: star|circle|shield|wing|bolt|diamond|cross }] 2..4 вкладки сторон;
 *   options: [{ key, label, values: [{ id, label }], value }] до 6 плиток (щелчок листает, одно значение — надпись);
 *   roster: [{ id, name, cls, side?, stats: { ключ: число }, locked?, color?, icon? }] до 40 (current: id выбранного), карусель и панель
 *     полос (statsLabels, statsMax, statsUnits по ключу), rosterLabel заголовок, button подпись главной кнопки;
 *   choose({ side, roster, item, options }) перед стартом (и перед «По сети»); выбор помнится в Golem.store '_lobby'.
 * 'hangar' = лобби + модель на круге: preview(item, sideId) -> THREE.Object3D и scene: Golem.title.hangar(L, {...})
 * (golem-title-scene.js). Без этих полей меню прежнее. Golem.title.word(k): подписи лобби на языке игры.
 * thumb(item, sideId) -> THREE.Object3D (необязательно): значок карточки состава вместо preview (ствол без бойца).
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.title) return
  const doc = root.document
  const LAYOUTS = ['side', 'poster', 'cards', 'arcade', 'gothic']
  const RETRO = { '8bit': 1, '16bit': 1, '32bit': 1, pixel: 1 }
  const STORE = '_title'
  const TIERS = ['low', 'mid', 'high']
  const now = () => (root.performance ? root.performance.now() : Date.now())
  const warn = (where, e) => { try { console.warn('[golem-kit] title ' + where, e) } catch (_) {} }
  const safe = (where, fn, fb) => function () { try { return fn.apply(this, arguments) } catch (e) { warn(where, e); return typeof fb === 'function' ? fb.apply(this, arguments) : fb } }
  const word = (k) => { try { return (G.screens && G.screens.word && G.screens.word(k)) || k } catch (_) { return k } }
  const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '')
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null)
  const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
  const part = (k) => G[k] || null
  const LOBBY = ['lobby', 'hangar']
  const EMBLEMS = ['star', 'circle', 'shield', 'wing', 'bolt', 'diamond', 'cross']
  const LOBBY_STORE = '_lobby'
  const KEY = /^[\w-]{1,24}$/
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
  const hex = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim() : null)
  const idOf = (v) => (typeof v === 'number' && isFinite(v) ? String(v) : str(v, 32))

  // Подписи лобби тремя языками; язык тот же, что у слов набора (Golem.screens.word: lang игры или <html lang>).
  const LW = {
    play: { ru: 'Играть', en: 'Play', pt: 'Jogar' },
    battle: { ru: 'Бой', en: 'Battle', pt: 'Batalha' }, side: { ru: 'Сторона', en: 'Side', pt: 'Lado' },
    season: { ru: 'Сезон', en: 'Season', pt: 'Estação' }, random: { ru: 'Случайно', en: 'Random', pt: 'Aleatório' },
    summer: { ru: 'Лето', en: 'Summer', pt: 'Verão' }, autumn: { ru: 'Осень', en: 'Autumn', pt: 'Outono' }, winter: { ru: 'Зима', en: 'Winter', pt: 'Inverno' }, spring: { ru: 'Весна', en: 'Spring', pt: 'Primavera' },
    mode: { ru: 'Режим', en: 'Mode', pt: 'Modo' }, map: { ru: 'Карта', en: 'Map', pt: 'Mapa' },
    weather: { ru: 'Погода', en: 'Weather', pt: 'Clima' }, clear: { ru: 'Ясно', en: 'Clear', pt: 'Limpo' }, overcast: { ru: 'Пасмурно', en: 'Overcast', pt: 'Nublado' },
    fog: { ru: 'Туман', en: 'Fog', pt: 'Neblina' }, snow: { ru: 'Снег', en: 'Snow', pt: 'Neve' }, rain: { ru: 'Дождь', en: 'Rain', pt: 'Chuva' },
    difficulty: { ru: 'Сложность', en: 'Difficulty', pt: 'Dificuldade' }, easy: { ru: 'Легко', en: 'Easy', pt: 'Fácil' }, normal: { ru: 'Обычно', en: 'Normal', pt: 'Normal' }, hard: { ru: 'Сложно', en: 'Hard', pt: 'Difícil' },
    time: { ru: 'Время суток', en: 'Time of day', pt: 'Hora do dia' }, day: { ru: 'День', en: 'Day', pt: 'Dia' }, night: { ru: 'Ночь', en: 'Night', pt: 'Noite' }, dawn: { ru: 'Рассвет', en: 'Dawn', pt: 'Amanhecer' }, dusk: { ru: 'Закат', en: 'Dusk', pt: 'Entardecer' },
    vehicle: { ru: 'Выбор техники', en: 'Choose vehicle', pt: 'Escolha o veículo' }, plane: { ru: 'Выбор самолёта', en: 'Choose aircraft', pt: 'Escolha a aeronave' },
    car: { ru: 'Выбор машины', en: 'Choose car', pt: 'Escolha o carro' }, klass: { ru: 'Выбор класса', en: 'Choose class', pt: 'Escolha a classe' }, hero: { ru: 'Выбор героя', en: 'Choose hero', pt: 'Escolha o herói' },
    toBattle: { ru: 'В бой!', en: 'To battle!', pt: 'Para a batalha!' }, toRace: { ru: 'На старт!', en: 'To the start!', pt: 'Para a largada!' }, toSky: { ru: 'На взлёт!', en: 'Take off!', pt: 'Decolar!' },
    armor: { ru: 'Броня', en: 'Armor', pt: 'Blindagem' }, hp: { ru: 'Прочность', en: 'Durability', pt: 'Resistência' }, health: { ru: 'Здоровье', en: 'Health', pt: 'Vida' },
    speed: { ru: 'Скорость', en: 'Speed', pt: 'Velocidade' }, damage: { ru: 'Урон', en: 'Damage', pt: 'Dano' }, pen: { ru: 'Пробитие', en: 'Penetration', pt: 'Penetração' },
    rate: { ru: 'Скорострельность', en: 'Fire rate', pt: 'Cadência' }, view: { ru: 'Обзор', en: 'View range', pt: 'Visão' }, accel: { ru: 'Разгон', en: 'Acceleration', pt: 'Aceleração' },
    handling: { ru: 'Управление', en: 'Handling', pt: 'Controle' }, range: { ru: 'Дальность', en: 'Range', pt: 'Alcance' }, ammo: { ru: 'Патроны', en: 'Ammo', pt: 'Munição' },
    scout: { ru: 'Разведка', en: 'Scout', pt: 'Batedor' }, allround: { ru: 'Универсал', en: 'All-rounder', pt: 'Versátil' }, breach: { ru: 'Прорыв', en: 'Breakthrough', pt: 'Ruptura' }, ambush: { ru: 'Засада', en: 'Ambush', pt: 'Emboscada' },
    full: { ru: 'Во весь экран', en: 'Full screen', pt: 'Tela cheia' }, prev: { ru: 'Предыдущий', en: 'Previous', pt: 'Anterior' }, next: { ru: 'Следующий', en: 'Next', pt: 'Próximo' },
    turn: { ru: 'Потяни, чтобы повернуть', en: 'Drag to turn', pt: 'Arraste para girar' },
  }
  function lang() {
    const p = word('play')
    return ['ru', 'en', 'pt'].find((l) => LW.play[l] === p) || 'en'
  }
  // Слово лобби (или набора, если такого нет): движки берут отсюда подписи плиток и полос.
  const lword = (k) => (LW[k] ? LW[k][lang()] : word(k))

  // ---------- данные ----------

  // theme.menu от агента: проверка на входе, лишнее и кривое отбрасываем.
  function clean(m) {
    if (m === false) return false
    const o = m && typeof m === 'object' ? m : {}
    const out = {}
    if (LAYOUTS.indexOf(o.layout) >= 0 || LOBBY.indexOf(o.layout) >= 0) out.layout = o.layout
    const t = str(o.title, 60)
    if (t) out.title = t
    const g = str(o.tagline, 140)
    if (g) out.tagline = g
    if (typeof o.accent === 'string' && HEX.test(o.accent.trim())) out.accent = o.accent.trim()
    return out
  }
  // Раскладка по стилю и сеттингу: ретро — аркада, реализм и средневековье без мультяшности — готика,
  // уровни от трёх — карточки, ночь, неон, город, пустыня, космос — колонка слева, прочее — афиша.
  // Лобби от движка (m._lobby после prepare) важнее раскладки агента; 'lobby' от агента убирает модель на круге.
  function pick(look, m, levels) {
    const lb = m && m._lobby
    if (lb) return lb.hangar && m.layout !== 'lobby' ? 'hangar' : 'lobby'
    if (m && LAYOUTS.indexOf(m.layout) >= 0) return m.layout
    const lk = look || {}, st = lk.style, set = lk.setting
    if (RETRO[st] || lk.retro) return 'arcade'
    if (lk.ui === 'grim' || st === 'real' || (set === 'medieval' && (st === 'lowpoly' || lk.night))) return 'gothic'
    if (levels >= 3) return 'cards'
    if (lk.ui === 'glow' || lk.night || set === 'modern' || set === 'desert' || set === 'space') return 'side'
    return 'poster'
  }
  // Лобби из mainMenu движка: стороны (2..4), плитки (до 6, значений до 12), состав (до 40, полос до 8).
  // Кривое и повторы по id отбрасываем; ничего не осталось — null (меню прежнее).
  function sidesOf(raw) {
    const out = []
    for (const s of Array.isArray(raw) ? raw.slice(0, 12) : []) {
      if (!isObj(s)) continue
      const id = idOf(s.id), name = str(s.name, 40)
      if (!id || !name || out.some((x) => x.id === id)) continue
      out.push({ id, name, color: hex(s.color), emblem: EMBLEMS.indexOf(s.emblem) >= 0 ? s.emblem : null })
      if (out.length === 4) break
    }
    return out.length >= 2 ? out : []
  }
  function optionsOf(raw) {
    const out = []
    for (const op of Array.isArray(raw) ? raw.slice(0, 16) : []) {
      if (!isObj(op)) continue
      const key = idOf(op.key), label = str(op.label, 30)
      if (!KEY.test(key) || !label || out.some((x) => x.key === key)) continue
      const values = []
      for (const v of Array.isArray(op.values) ? op.values.slice(0, 32) : []) {
        const o = isObj(v) ? v : { id: v, label: v }
        const id = idOf(o.id), lb = typeof o.label === 'number' && isFinite(o.label) ? String(o.label) : str(o.label, 30)
        if (id && lb && !values.some((x) => x.id === id)) values.push({ id, label: lb })
        if (values.length === 12) break
      }
      if (!values.length) continue
      const cur = idOf(op.value)
      const entry = { key, label, values, value: values.some((x) => x.id === cur) ? cur : values[0].id }
      // read(): надпись плитки берётся заново при каждом показе меню (уровень игрока после боя).
      if (typeof op.read === 'function' && values.length === 1) entry.read = op.read
      out.push(entry)
      if (out.length === 6) break
    }
    return out
  }
  function statsOf(raw) {
    const out = {}
    let n = 0
    if (isObj(raw)) for (const k of Object.keys(raw)) { if (n < 8 && KEY.test(k) && num(raw[k]) != null) { out[k] = raw[k]; n++ } }
    return out
  }
  function rosterOf(raw, sides) {
    const out = []
    for (const r of Array.isArray(raw) ? raw.slice(0, 60) : []) {
      if (!isObj(r)) continue
      const id = idOf(r.id), name = str(r.name, 30)
      if (!id || !name || out.some((x) => x.id === id)) continue
      const side = idOf(r.side)
      out.push({ id, name, cls: str(r.cls, 24), side: sides.some((s) => s.id === side) ? side : null, stats: statsOf(r.stats), locked: r.locked === true, color: hex(r.color), icon: str(r.icon, 4) })
      if (out.length === 40) break
    }
    return out
  }
  function dict(raw, test) {
    const out = {}
    if (isObj(raw)) for (const k of Object.keys(raw).slice(0, 16)) { const v = test(raw[k]); if (KEY.test(k) && v != null && v !== '') out[k] = v }
    return out
  }
  function lobbyOf(m) {
    if (!isObj(m)) return null
    const sides = sidesOf(m.sides), options = optionsOf(m.options), roster = rosterOf(m.roster, sides)
    if (!sides.length && !options.length && !roster.length) return null
    const side = sides.some((s) => s.id === idOf(m.side)) ? idOf(m.side) : sides.length ? sides[0].id : null
    const pre = roster.some((r) => r.id === idOf(m.current) && !r.locked) ? idOf(m.current) : null
    return {
      sides, side, options, roster, pick: pre,
      labels: dict(m.statsLabels, (v) => str(v, 24)), max: dict(m.statsMax, (v) => (num(v) > 0 ? v : null)), units: dict(m.statsUnits, (v) => str(v, 8)),
      rosterLabel: str(m.rosterLabel, 30), button: str(m.button, 24),
      preview: typeof m.preview === 'function' ? m.preview : null, choose: typeof m.choose === 'function' ? m.choose : null,
      thumb: typeof m.thumb === 'function' ? m.thumb : null,
      hangar: typeof m.preview === 'function' && !!m.scene && typeof m.scene.show === 'function',
    }
  }
  // Выбор лобби: сохранённый в Golem.store, если он ещё подходит к этому лобби, иначе с движка.
  function lobbyState(lb) {
    const v = G.store ? G.store.get(LOBBY_STORE, null) : null
    const s = isObj(v) ? v : {}
    const side = lb.sides.some((x) => x.id === s.side) ? s.side : lb.side
    const ok = (r) => r && !r.locked && (!r.side || r.side === side)
    const roster = (ok(lb.roster.find((r) => r.id === s.roster)) && s.roster) || lb.pick || ((lb.roster.find(ok) || lb.roster[0] || {}).id) || null
    const options = {}
    lb.options.forEach((op) => { const w = isObj(s.options) ? s.options[op.key] : null; options[op.key] = op.values.some((x) => x.id === w) ? w : op.value })
    return { side, roster, options }
  }
  function lobbySave(st) {
    if (G.store) G.store.set(LOBBY_STORE, { side: st.side, roster: st.roster, options: Object.assign({}, st.options) })
  }

  // Для движков: mainMenu из theme.menu (как дал агент) и того, что знает движок; theme.menu false — false.
  function of(menu, extra) {
    const m = clean(menu)
    if (m === false) return false
    return Object.assign({}, extra || {}, m)
  }
  function levelsOf(m) {
    if (!m || typeof m.levels !== 'function') return []
    let list = []
    try { list = m.levels() } catch (e) { warn('levels', e) }
    return Array.isArray(list) ? list.slice(0, 60).map((x, i) => {
      const v = x && typeof x === 'object' ? x : {}
      return { i, name: str(v.name, 40), stars: num(v.stars) == null ? null : Math.max(0, Math.min(3, Math.round(v.stars))), best: num(v.best), locked: !!v.locked, cur: !!v.cur }
    }) : []
  }
  function saved() {
    const v = G.store ? G.store.get(STORE, null) : null
    return v && typeof v === 'object' ? v : {}
  }
  // Итог игры (Golem.flow.over/win): последний результат и рекорд для главного экрана.
  function note(kind, so) {
    const s = num(so && so.score)
    if (s == null || !G.store) return
    const v = saved()
    const best = Math.max(num(v.best) || 0, num(so.best) || 0, s)
    G.store.set(STORE, { best, last: { kind: kind === 'win' ? 'win' : 'over', score: s } })
  }
  function stats(m) {
    const v = saved()
    let best = num(v.best)
    if (m && typeof m.best === 'function') { try { const b = num(m.best()); if (b != null) best = b } catch (e) { warn('best', e) } }
    const last = v.last && num(v.last.score) != null ? v.last : null
    return { best: best || null, last }
  }

  // ---------- вид ----------

  function installCss(look, lay, accent) {
    const TL = part('_titleLook')
    if (!TL || !doc || !doc.head) return
    let s = doc.getElementById('golem-title-css')
    if (!s) { s = doc.createElement('style'); s.id = 'golem-title-css'; doc.head.appendChild(s) }
    const css = TL.css(look, lay, accent)
    if (s.textContent !== css) s.textContent = css
  }
  function el(tag, cls, parent, text) {
    const e = doc.createElement(tag)
    if (cls) e.className = cls
    if (text != null) e.textContent = text
    if (parent) parent.appendChild(e)
    return e
  }
  // A long word of the title shrinks to the width of its box and is never cut in the middle (13.12).
  function fitName(h) {
    const fit = () => {
      if (!h.isConnected) return root.removeEventListener('resize', fit)
      h.style.fontSize = ''; h.style.overflowWrap = 'normal'
      const box = h.parentNode.clientWidth || h.clientWidth
      let px = parseFloat(root.getComputedStyle(h).fontSize) || 0
      for (let i = 0; i < 24 && px > 20 && Math.max(h.scrollWidth, wordWidth(h, px)) > box + 1; i++) { px *= 0.94; h.style.fontSize = px.toFixed(1) + 'px' }
      h.style.overflowWrap = ''
    }
    try { root.requestAnimationFrame(fit); root.addEventListener('resize', fit); if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(fit) } catch (e) { warn('name', e) }
    return h
  }
  // The widest word of the title in pixels (a flex child grows with its text, so scrollWidth alone is not enough).
  function wordWidth(h) {
    const s = doc.createElement('span'), words = h.textContent.split(/\s+/)
    let w = 0
    s.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap'; h.appendChild(s)
    for (const t of words) { s.textContent = t; w = Math.max(w, s.offsetWidth) }
    s.remove()
    return w
  }
  function ico(parent, name) {
    const TL = part('_titleLook')
    if (!TL || !TL.icons[name]) return
    const i = el('span', 'gt-ico', parent)
    i.innerHTML = TL.icons[name]
  }
  const lookNow = (m) => (m && m.look) || (G.looks && G.looks.last) || null

  // Звуки набора: наведение тихо, нажатие, открыть и закрыть окно.
  let hoverAt = 0
  function sfx(name, vol) {
    try {
      const S = G.sound
      if (!S || !S.play) return
      const n = S.has && !S.has(name) ? 'click' : name
      S.play(n, { vol: vol == null ? 0.6 : vol })
    } catch (e) { warn('sound', e) }
  }
  function hover() { const t = now(); if (t - hoverAt > 70) { hoverAt = t; sfx('tap', 0.3) } }

  // ---------- экран ----------

  // build(box, o, api): строит меню в экране набора (.golem-screen.golem-start). o: опции экрана start
  // (title, subtitle, controls, button) и o.main от Golem.flow; api.go(value) закрывает экран как игрок.
  function build(box, o, api) {
    const m = o.main || {}
    const look = lookNow(m)
    const levels = levelsOf(m)
    const lay = pick(look, m, levels.length)
    installCss(look, lay, m.accent)
    box.classList.add('gt', 'gt-' + lay)
    box.setAttribute('data-layout', lay)
    // Игра с лобби или ангаром: пауза и итог в том же виде, что меню (screenSkin в golem-title-look.js).
    if (LOBBY.indexOf(lay) >= 0 && doc.body && doc.body.classList) doc.body.classList.add('gt-skin-lobby')
    el('div', 'gt-shade', box)
    const btn = (parent, cls, text, gt, icon, fn) => {
      const b = el('button', cls, parent)
      b.type = 'button'
      b.setAttribute('data-gt', gt)
      if (icon) ico(b, icon)
      el('span', '', b, text)
      b.addEventListener('click', safe('click', (e) => { e.stopPropagation(); fn(b) }))
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover() })
      return b
    }
    // Лобби и ангар (golem-title.js, низ файла): колонка слева, «Играть» справа сверху, значки в углу.
    const SC = part('_titleScene')
    const lobbyOn = LOBBY.indexOf(lay) >= 0 && m._lobby
    // Ангар и фон: у лобби без круга вместо ангара фон игры (fallback сцены ангара: облёт камеры).
    const src = lobbyOn && lay === 'lobby' && m.scene && m.scene.hangar ? m.scene.fallback : m.scene
    const scene = SC ? SC.backdrop(src) : null
    let play, more, lob = null, go = null
    const startGame = (v) => { if (lob) lob.commit(); api.go(v) }
    if (lobbyOn) {
      lob = lobby(box, m, o, lay === 'hangar' ? scene : null, btn)
      go = lob.go
      more = lob.icons
      play = btn(go, 'golem-btn gt-play', m._lobby.button || o.button || word('play'), 'play', null, () => { sfx('click', 0.7); startGame() })
    } else {
      const main = el('div', 'gt-main', box)
      const head = el('div', 'gt-head', main)
      fitName(el('h1', 'gt-name', head, m.title || o.title || ''))
      const tag = m.tagline || o.subtitle
      if (tag) el('div', 'gt-tag', head, tag)
      const st = stats(m)
      if (st.best || st.last) {
        const row = el('div', 'gt-stats', main)
        const stat = (label, v, extra) => { const s = el('div', 'gt-stat', row); el('b', '', s, String(v)); el('span', '', s, label + (extra ? ' · ' + extra : '')) }
        if (st.best) stat(word('best'), st.best)
        if (st.last) stat(word('last'), st.last.score, word(st.last.kind === 'win' ? 'resWin' : 'resLose'))
      }
      el('div', 'gt-press', main, word('press'))
      const nav = el('div', 'gt-nav', main)
      // Главная кнопка первая .golem-btn экрана: её жмёт бот проверки; Enter и пробел тоже она.
      play = btn(nav, 'golem-btn gt-play', o.button || word('play'), 'play', null, () => { sfx('click', 0.7); api.go() })
      more = el('div', 'gt-more', nav)
    }
    let panel = null, opener = null
    const panels = {}
    const small = lob ? 'gt-btn gt-ibtn' : 'gt-btn'
    if (levels.length) btn(more, small, word(m.unit === 'chapter' ? 'chapters' : 'levels'), 'levels', 'levels', (b) => open('levels', b))
    // «По сети»: шаги сети (net.js) окном прямо в меню, меню не закрывается. m.online функцией даёт Golem.flow;
    // прежний флажок true закрывает меню с ответом 'net'.
    if (m.online) btn(go || more, 'gt-btn', word('online'), 'net', 'online', (b) => { sfx('open'); if (typeof m.online === 'function') openNet(b); else startGame('net') })
    btn(more, small, word('settings'), 'settings', 'settings', (b) => open('settings', b))
    if (lob && fsCan()) btn(more, small, lword('full'), 'full', 'full', fsFlip)
    const controls = [].concat(o.controls || []).filter(Boolean)
    if (controls.length) btn(more, small, word('howto'), 'help', 'help', (b) => open('help', b))
    if (lay === 'cards' && levels.length) cards(el('div', 'gt-strip', box), levels, m, api)
    if (lob) more.querySelectorAll('.gt-ibtn').forEach((b) => { const t = b.querySelector('span:last-child'); if (t) { b.setAttribute('aria-label', t.textContent); b.setAttribute('title', t.textContent) } })

    function open(name, from) {
      const p = panels[name] || (panels[name] = makePanel(name))
      if (!p) return
      sfx('open')
      opener = from || null
      panel = p
      p.hidden = false
      box.classList.add('gt-panel-on')
      // Выбор на первом деле окна (текущий уровень, ползунок), не на «Назад».
      const first = ['.gt-card.gt-cur:not([disabled])', '.gt-card:not([disabled])', 'input', '.gt-btn'].reduce((f, q) => f || p.querySelector(q), null)
      focus(first)
    }
    let netView = null
    function openNet(from) {
      if (netView) return
      const p = panels.net || (panels.net = makeNetPanel())
      opener = from || null
      panel = p
      p.hidden = false
      box.classList.add('gt-panel-on')
      netView = netViewOf(p, btn, focus)
      let res
      try { res = Promise.resolve(m.online({ view: netView })) } catch (e) { res = Promise.reject(e) }
      res.catch((e) => { warn('online', e); return 'back' }).then((r) => {
        netView = null
        if (!state.open) return
        if (r === 'online') return startGame({ net: 'online' })
        if (r === 'solo') return startGame()
        close()
      })
    }
    function makeNetPanel() {
      const p = el('div', 'gt-panel gt-netp', box)
      p.setAttribute('data-p', 'net')
      p.hidden = true
      p.addEventListener('click', (e) => e.stopPropagation())
      return p
    }
    function close() {
      if (!panel) return
      // Окно сети закрывает сама сеть: «Назад» отдаётся шагу, шаг решает, куда дальше.
      if (netView && panel === panels.net) { netView.back(); return }
      sfx('back')
      panel.hidden = true
      panel = null
      box.classList.remove('gt-panel-on')
      focus(opener || play)
    }
    function makePanel(name) {
      const p = el('div', 'gt-panel', box)
      p.setAttribute('data-p', name)
      p.hidden = true
      p.addEventListener('click', (e) => e.stopPropagation())
      const ph = el('div', 'gt-ph', p)
      el('h2', '', ph, word(name === 'levels' ? (m.unit === 'chapter' ? 'chapters' : 'levels') : name === 'help' ? 'howto' : 'settings'))
      btn(ph, 'gt-btn', word('back'), 'back', 'back', close)
      if (name === 'levels') cards(el('div', 'gt-grid', p), levels, m, api)
      else if (name === 'help') { const h = el('div', 'gt-help', p); controls.forEach((c) => el('div', '', h, c)) } else settings(p, m)
      return p
    }

    // Стрелки: выбор по кнопкам открытого окна (или главного экрана); влево и вправо на ползунке меняют его.
    function focus(b) {
      if (!b) return
      box.querySelectorAll('.gt-f').forEach((x) => x.classList.remove('gt-f'))
      try { b.focus({ preventScroll: true }) } catch (_) { try { b.focus() } catch (_) {} }
      if (b.tagName === 'BUTTON') b.classList.add('gt-f')
    }
    function items() {
      const scope = panel || box
      return Array.prototype.filter.call(scope.querySelectorAll('button, input[type=range]'), (b) => !b.disabled && b.offsetParent !== null && (panel || !b.closest('.gt-panel')))
    }
    function move(d) {
      const list = items()
      if (!list.length) return
      const i = list.indexOf(doc.activeElement)
      focus(list[i < 0 ? 0 : (i + d + list.length) % list.length])
      hover()
    }
    let musicAsked = false
    const wake = () => { if (!musicAsked && typeof m.music === 'function') { musicAsked = true; try { m.music() } catch (e) { warn('music', e) } } }
    box.addEventListener('pointerdown', wake)
    function key(e) {
      if (e.type !== 'keydown') return false
      wake()
      const k = e.key, a = doc.activeElement
      const range = a && a.tagName === 'INPUT' && box.contains(a)
      if (range && (k === 'ArrowLeft' || k === 'ArrowRight')) { a.value = String(+a.value + (k === 'ArrowLeft' ? -10 : 10)); a.dispatchEvent(new root.Event('input')); return true }
      if (k === 'ArrowUp' || k === 'ArrowLeft') { move(-1); return true }
      if (k === 'ArrowDown' || k === 'ArrowRight') { move(1); return true }
      if (k === 'Escape' || k === 'Backspace') { if (panel) { close(); return true } return false }
      if (k === 'Enter' || k === ' ' || e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') {
        if (e.repeat) return true
        if (a && a.tagName === 'BUTTON' && box.contains(a) && !a.disabled) { a.click(); return true }
        if (!panel) play.click()
        return true
      }
      return false
    }
    const keyAll = (e) => { if (lob && !panel && e.type === 'keydown') { wake(); if (lob.key(e)) return true } return key(e) }
    // Пробел на кнопке отпускает щелчок при keyup: нажатие уже обработано в keydown.
    const up = (e) => { if ((e.key === ' ' || e.key === 'Enter') && box.contains(e.target)) e.preventDefault() }
    root.addEventListener('keyup', up, true)

    if (scene) { try { scene.start() } catch (e) { warn('scene', e) } }
    // Начальный выбор на «Играть» без рамки фокуса: рамку показывает первая стрелка.
    try { play.focus({ preventScroll: true }) } catch (_) {}
    state.open = true
    state.layout = lay
    return {
      key: keyAll,
      layout: lay,
      close() {
        state.open = false
        root.removeEventListener('keyup', up, true)
        if (lob) lob.close()
        if (scene) { try { scene.stop() } catch (e) { warn('scene', e) } }
      },
    }
  }

  // Окно сети в меню: Golem.net.lobby({ view }) рисует сюда шаги вместо экранов набора. show(o) как
  // Golem.screens.show: заголовок, подпись (.golem-sub), главная кнопка (.golem-btn), кнопки o.buttons,
  // o.content(card, { button, go }); Promise с ответом шага. «Назад» в шапке отдаёт шагу его «назад».
  function netViewOf(p, btn, focus) {
    let cur = null
    const backWord = G.net && G.net.text ? G.net.text('back') : word('back')
    const backOf = (o) => {
      const list = [].concat(o.buttons || []).filter(Boolean)
      if (list.some((b) => b.value === 'back')) return 'back'
      if (o.button === backWord) return 'main'
      if (list.some((b) => b.value === 'leave')) return 'leave'
      return 'back'
    }
    return {
      show(o) {
        return new Promise((resolve) => {
          if (cur) cur.done(undefined)
          const me = {}
          const finish = (v) => { if (cur !== me) return; cur = null; resolve(v) }
          me.done = finish
          me.back = backOf(o)
          cur = me
          p.textContent = ''
          const ph = el('div', 'gt-ph', p)
          el('h2', '', ph, o.title || '')
          btn(ph, 'gt-btn', word('back'), 'back', 'back', () => { sfx('back'); finish(me.back) })
          const card = el('div', 'gt-net', p)
          el('div', 'golem-sub', card, String(o.subtitle || '').trim())
          const main = el('button', 'golem-btn', card, o.button || '')
          main.type = 'button'
          main.hidden = !String(o.button || '').length || (me.back === 'main' && o.button === backWord)
          ;[].concat(o.buttons || []).filter((b) => b && b.value !== 'back').forEach((b) => {
            btn(card, 'gt-btn', b.text, 'net-' + b.value, null, () => { sfx('click', 0.5); finish(b.value) })
          })
          if (typeof o.content === 'function') o.content(card, { button: main, go: finish })
          focus(p.querySelector('input:not([readonly])') || (main.hidden ? null : main) || p.querySelector('.gt-net .gt-btn'))
        })
      },
      close() { if (cur) cur.done(undefined) },
      back() { if (cur) { sfx('back'); cur.done(cur.back) } },
    }
  }

  // ---------- лобби и ангар ----------

  // Полный экран значком в углу лобби: только страница сама по себе (в кадре сайта его включает страница).
  function fsCan() {
    try { const de = doc.documentElement; return root.self === root.top && !!(doc.fullscreenEnabled && de.requestFullscreen) } catch (_) { return false }
  }
  function fsFlip() {
    try {
      if (doc.fullscreenElement) doc.exitFullscreen()
      else { const p = doc.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}) }
    } catch (e) { warn('fullscreen', e) }
  }
  const press = (b, fn) => {
    b.addEventListener('click', safe('lobby', (e) => { e.stopPropagation(); fn(b) }))
    b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover() })
  }
  const clear = (n) => { while (n.children.length) n.children[0].remove() }

  // Колонка слева: название, вкладки сторон, плитки боя, карусель выбора и полосы выбранного. Справа сверху
  // значки и место под «Играть» (go); stage: пустое место под моделью ангара (тянуть пальцем или мышью).
  function lobby(box, m, o, scene, btn) {
    const lb = m._lobby, TL = part('_titleLook')
    const sel = lobbyState(lb)
    const stage = el('div', 'gt-stage', box)
    const col = el('div', 'gt-lob', box)
    const right = el('div', 'gt-right', box)
    const icons = el('div', 'gt-icons', right)
    const go = el('div', 'gt-go', right)
    const head = el('div', 'gt-head', col)
    fitName(el('h1', 'gt-name', head, m.title || o.title || ''))
    const tag = m.tagline || o.subtitle
    if (tag) el('div', 'gt-tag', head, tag)
    const sideOf = (id) => lb.sides.find((s) => s.id === id) || null
    const mark = (b) => { box.querySelectorAll('.gt-f').forEach((x) => x.classList.remove('gt-f')); try { b.focus({ preventScroll: true }) } catch (_) {} b.classList.add('gt-f') }

    // Стороны: две-четыре большие вкладки со знаком и названием.
    const tabs = []
    if (lb.sides.length) {
      const row = el('div', 'gt-sides', col)
      lb.sides.forEach((s) => {
        const b = el('button', 'gt-sidebtn', row)
        b.type = 'button'
        b.setAttribute('data-gt', 'side-' + s.id)
        const em = el('span', 'gt-emb', b)
        em.innerHTML = TL && TL.emblems ? TL.emblems[s.emblem || 'circle'] : ''
        if (s.color) { em.style.color = s.color; b.style.borderColor = s.color }
        el('span', '', b, s.name)
        press(b, () => setSide(s.id))
        tabs.push([s.id, b])
      })
    }
    // Плитки боя: подпись и значение; щелчок листает дальше, одно значение — просто надпись.
    const tiles = {}
    if (lb.options.length) {
      const sec = el('div', 'gt-sec', col)
      el('h3', '', sec, lword('battle'))
      const grid = el('div', 'gt-opts', sec)
      lb.options.forEach((op) => {
        const b = el(op.values.length > 1 ? 'button' : 'div', 'gt-opt' + (op.values.length > 1 ? '' : ' gt-fixed'), grid)
        if (op.values.length > 1) { b.type = 'button'; press(b, () => cycle(op, 1)) }
        b.setAttribute('data-gt', 'opt-' + op.key)
        el('small', '', b, op.label)
        tiles[op.key] = { b, v: el('b', '', b, ''), op }
        drawOpt(op)
      })
    }
    function drawOpt(op) {
      const t = tiles[op.key], v = op.values.find((x) => x.id === sel.options[op.key]) || op.values[0]
      let live = ''
      if (op.read) { try { live = str(op.read(), 30) } catch (_) { live = '' } }
      t.v.textContent = live || v.label
      t.b.setAttribute('aria-label', op.label + ': ' + (live || v.label))
    }
    function cycle(op, d) {
      if (op.values.length < 2) return
      const i = op.values.findIndex((x) => x.id === sel.options[op.key])
      sel.options[op.key] = op.values[(i + d + op.values.length) % op.values.length].id
      drawOpt(op)
      sfx('tap', 0.5)
    }

    // Карусель: стрелки, полоса карточек (листается пальцем), счётчик «5 / 16»; ниже полосы выбранного.
    let rail = null, count = null, statbox = null
    if (lb.roster.length) {
      const sec = el('div', 'gt-sec gt-ros', col)
      const h = el('h3', '', sec, lb.rosterLabel || lword(lb.hangar ? 'vehicle' : 'klass'))
      count = el('span', 'gt-count', h)
      const car = el('div', 'gt-car', sec)
      btn(car, 'gt-arrow', lword('prev'), 'prev', 'back', () => step(-1))
      rail = el('div', 'gt-rail', car)
      btn(car, 'gt-arrow', lword('next'), 'next', 'next', () => step(1))
      statbox = el('div', 'gt-statbox', col)
    }
    // Под полосами подсказка управления (на ПК, где колонка высокая; на телефоне прячется).
    const keys = [].concat(o.controls || []).filter((c) => typeof c === 'string' && c).slice(0, 4)
    if (keys.length) { const kb = el('div', 'gt-keys', col); keys.forEach((c) => el('div', '', kb, c)) }
    const list = () => { const l = lb.roster.filter((r) => !r.side || r.side === sel.side); return l.length ? l : lb.roster }
    const keyOf = (r) => r.id + '|' + (sel.side || '')
    const make = (r, side) => () => lb.preview(r, side)
    function drawRoster() {
      if (!rail) return
      clear(rail)
      const side = sideOf(sel.side)
      list().forEach((r) => {
        const c = el('button', 'gt-rcard', rail)
        c.type = 'button'
        c.setAttribute('data-gt', 'pick-' + r.id)
        c.setAttribute('aria-label', r.name + (r.cls ? ', ' + r.cls : '') + (r.locked ? ', ' + word('locked') : ''))
        const slot = el('span', 'gt-thumb', c)
        const chip = el('span', 'gt-chip', slot, r.icon || r.name.slice(0, 1).toUpperCase())
        chip.style.background = r.color || (side && side.color) || ''
        if (scene && lb.preview && scene.thumb) scene.thumb(lb.thumb ? 't|' + keyOf(r) : keyOf(r), lb.thumb ? () => lb.thumb(r, sel.side) : make(r, sel.side), (cv) => { if (cv && slot.parentNode) { clear(slot); slot.appendChild(cv) } })
        el('b', '', c, r.name)
        if (r.cls) el('small', '', c, r.cls)
        if (r.locked) { c.disabled = true; ico(c, 'lock') } else press(c, () => { select(r.id); sfx('tap', 0.5) })
      })
      drawSel()
    }
    function drawSel() {
      const l = list()
      let r = l.find((x) => x.id === sel.roster && !x.locked)
      if (!r) { r = l.find((x) => !x.locked) || l[0]; sel.roster = r ? r.id : null }
      if (!r) return
      rail.querySelectorAll('.gt-rcard').forEach((c) => {
        const on = c.getAttribute('data-gt') === 'pick-' + r.id
        c.classList.toggle('gt-on', on)
        if (on && c.scrollIntoView) { try { c.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }) } catch (_) {} }
      })
      count.textContent = (l.indexOf(r) + 1) + ' / ' + l.length
      drawStats(r)
      if (scene && lb.preview && scene.show) scene.show(keyOf(r), make(r, sel.side))
    }
    function drawStats(r) {
      clear(statbox)
      const top = el('div', 'gt-shead', statbox)
      el('b', 'gt-sname', top, r.name)
      if (r.cls) el('span', 'gt-badge', top, r.cls)
      const keys = Object.keys(lb.labels).filter((k) => k in r.stats).concat(Object.keys(r.stats).filter((k) => !(k in lb.labels)))
      keys.forEach((k) => {
        const v = r.stats[k]
        const max = lb.max[k] || Math.max.apply(null, lb.roster.map((x) => x.stats[k] || 0)) * 1.1 || 1
        const row = el('div', 'gt-bar', statbox)
        row.setAttribute('data-k', k)
        el('span', '', row, lb.labels[k] || lword(k))
        el('em', '', el('i', '', row)).style.width = Math.round(Math.max(0, Math.min(1, v / max)) * 100) + '%'
        el('b', '', row, (Math.abs(v) < 10 && v % 1 ? v.toFixed(1) : String(Math.round(v))) + (lb.units[k] ? ' ' + lb.units[k] : ''))
      })
    }
    function select(id) { sel.roster = id; drawSel() }
    function step(d) {
      const l = list().filter((r) => !r.locked)
      if (!l.length) return
      const i = l.findIndex((r) => r.id === sel.roster)
      select(l[(i + d + l.length) % l.length].id)
      sfx('tap', 0.5)
    }
    function setSide(id) {
      if (!sideOf(id)) return
      sel.side = id
      tabs.forEach(([sid, b]) => { b.classList.toggle('gt-on', sid === id); b.setAttribute('aria-pressed', sid === id ? 'true' : 'false') })
      drawRoster()
    }
    if (tabs.length) setSide(sel.side)
    else drawRoster()

    // Модель ангара поворачивается пальцем или мышью по пустому месту.
    if (scene && scene.turn) {
      let px = null
      stage.classList.add('gt-drag')
      el('div', 'gt-hint', stage, lword('turn'))
      stage.addEventListener('pointerdown', (e) => { px = e.clientX; if (scene.hold) scene.hold(true); try { stage.setPointerCapture(e.pointerId) } catch (_) {} })
      stage.addEventListener('pointermove', (e) => { if (px == null) return; scene.turn(e.clientX - px); px = e.clientX })
      const end = () => { if (px == null) return; px = null; if (scene.hold) scene.hold(false) }
      stage.addEventListener('pointerup', end)
      stage.addEventListener('pointercancel', end)
    }
    if (scene && scene.frame) scene.frame(stage)

    // Влево и вправо: на карусели листают выбор, на плитке значение, на вкладке сторону.
    function key(e) {
      const a = doc.activeElement, d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!d || !a || !box.contains(a) || !a.classList) return false
      if (a.classList.contains('gt-rcard') || a.classList.contains('gt-arrow')) {
        step(d)
        const c = rail.querySelector('.gt-rcard.gt-on')
        if (c && a.classList.contains('gt-rcard')) mark(c)
        return true
      }
      const t = Object.keys(tiles).map((k) => tiles[k]).find((x) => x.b === a)
      if (t) { cycle(t.op, d); return true }
      const i = tabs.findIndex((x) => x[1] === a)
      if (i >= 0) { const n = tabs[(i + d + tabs.length) % tabs.length]; setSide(n[0]); mark(n[1]); sfx('tap', 0.5); return true }
      return false
    }
    function commit() {
      const item = lb.roster.find((r) => r.id === sel.roster) || null
      lobbySave(sel)
      if (!lb.choose) return
      try { lb.choose({ side: sel.side, roster: sel.roster, item: item ? JSON.parse(JSON.stringify(item)) : null, options: Object.assign({}, sel.options) }) } catch (e) { warn('choose', e) }
    }
    return { go, icons, key, commit, state: sel, close() { if (scene && scene.frame) scene.frame(null) } }
  }

  // Карточки уровней: номер или имя, звёзды, рекорд; закрытые с замком. Нажатие — старт с этого уровня.
  function cards(wrap, levels, m, api) {
    levels.forEach((lv) => {
      const c = el('button', 'gt-card' + (lv.cur ? ' gt-cur' : ''), wrap)
      c.type = 'button'
      c.setAttribute('data-gt', 'level' + lv.i)
      const label = word(m.unit === 'chapter' ? 'chapter' : 'level') + ' ' + (lv.i + 1)
      c.setAttribute('aria-label', label + (lv.name ? ': ' + lv.name : '') + (lv.locked ? ', ' + word('locked') : ''))
      if (lv.locked) { c.disabled = true; el('b', '', c, String(lv.i + 1)); ico(c, 'lock'); return }
      el('b', '', c, String(lv.i + 1))
      el('small', '', c, lv.name || label)
      if (lv.stars != null) el('span', 'gt-stars', c, '★★★'.slice(0, lv.stars) + '☆☆☆'.slice(0, 3 - lv.stars))
      else if (lv.best) el('small', '', c, word('best') + ' ' + lv.best)
      c.addEventListener('click', safe('level', (e) => { e.stopPropagation(); sfx('click', 0.7); api.go({ level: lv.i }) }))
      c.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hover() })
    })
  }

  // Настройки: громкость звуков и музыки (Golem.sound.volume, сам помнит в Golem.store), качество графики
  // (Golem.quality, выбор помнится в Golem.store '_tier'), строка экранных кнопок и полного экрана от flow.
  function settings(p, m) {
    const S = G.sound
    const vol = S && typeof S.volume === 'function' ? S.volume : null
    const slider = (label, key) => {
      const row = el('label', 'gt-row', p)
      el('span', '', row, label)
      const r = el('input', '', row)
      r.type = 'range'; r.min = '0'; r.max = '100'; r.step = '5'
      r.setAttribute('data-gt', key)
      const out = el('output', '', row)
      const get = () => Math.round((S.muted ? 0 : vol()[key]) * 100)
      const draw = () => { r.value = String(get()); out.textContent = r.value }
      draw()
      let tapAt = 0
      r.addEventListener('input', safe('volume', () => {
        const v = Math.max(0, Math.min(100, +r.value || 0)) / 100
        if (S.muted && v > 0) S.mute(false)
        const o = {}
        o[key] = v
        vol(o)
        out.textContent = String(Math.round(v * 100))
        if (key === 'sfx' && now() - tapAt > 120) { tapAt = now(); sfx('tap', 0.8) }
        if (key === 'music' && v > 0 && typeof m.music === 'function') m.music()
      }))
      r.addEventListener('click', (e) => e.stopPropagation())
    }
    if (vol) {
      slider(word('sound'), 'sfx')
      if (m.hasMusic !== false) slider(word('music'), 'music')
    } else if (typeof m.toggles === 'function') m.toggles(p)
    const Q = G.quality
    if (m.quality !== false && Q && typeof Q.set === 'function') {
      const row = el('div', 'gt-row', p)
      el('span', '', row, word('quality'))
      const seg = el('div', 'gt-seg', row)
      const bs = TIERS.map((t) => {
        const b = el('button', 'gt-btn', seg, word('q' + t))
        b.type = 'button'
        b.setAttribute('data-gt', 'q-' + t)
        b.addEventListener('click', safe('quality', (e) => {
          e.stopPropagation()
          Q.set(t)
          if (G.store) G.store.set('_tier', t)
          sfx('click', 0.6)
          bs.forEach((x, i) => x.classList.toggle('gt-sel', TIERS[i] === Q.tier))
        }))
        return b
      })
      bs.forEach((x, i) => x.classList.toggle('gt-sel', TIERS[i] === Q.tier))
    }
    if (typeof m.extras === 'function') {
      const row = el('div', 'golem-togs', p)
      try { m.extras(row, p) } catch (e) { warn('extras', e) }
      if (!row.children.length) row.remove()
    }
  }

  // Образец меню для цветов экрана загрузки (menuSample в golem-kit.js): плашка цвета полос меню,
  // название и «Играть» как на экране. Меню ещё не построено: раскладка по виду игры.
  function sample(box) {
    const look = lookNow(prepared)
    const lay = pick(look, prepared, levelsOf(prepared).length)
    installCss(look, lay, prepared && prepared.accent)
    box.classList.add('gt', 'gt-' + lay)
    const card = el('div', 'gt-paper', box)
    const TL = part('_titleLook')
    if (TL) card.style.background = TL.colors(look, prepared && prepared.accent).paper
    return { card, title: el('div', 'gt-name', box), btn: el('button', 'golem-btn gt-play', box) }
  }

  // Golem.flow зовёт при запуске: mainMenu игры (или true), false — прежняя карточка. Сохранённое качество.
  let prepared = null, disabled = false
  function prepare(mm) {
    disabled = mm === false
    if (disabled) { prepared = null; return null }
    prepared = Object.assign({}, mm && typeof mm === 'object' ? mm : {})
    const c = clean(prepared)
    ;['layout', 'title', 'tagline', 'accent'].forEach((k) => { delete prepared[k]; if (c[k]) prepared[k] = c[k] })
    // Лобби (стороны, плитки, состав) от движка: проверено здесь, раскладку выбирает pick.
    prepared._lobby = lobbyOf(prepared)
    try {
      const t = G.store && G.store.get('_tier', null)
      if (TIERS.indexOf(t) >= 0 && G.quality && G.quality.set && G.quality.tier !== t) G.quality.set(t)
    } catch (e) { warn('tier', e) }
    return prepared
  }

  const state = { open: false, layout: null }
  const SC = () => part('_titleScene') || {}
  G.title = {
    layouts: LAYOUTS,
    pick: safe('title.pick', pick, 'poster'),
    clean: safe('title.clean', clean, () => ({})),
    of: safe('title.of', of, () => ({})),
    prepare: safe('title.prepare', prepare, null),
    build: safe('title.build', build, null),
    sample: safe('title.sample', sample, null),
    note: safe('title.note', note),
    stats: safe('title.stats', stats, () => ({ best: null, last: null })),
    lobbyLayouts: LOBBY,
    emblems: EMBLEMS,
    lobby: safe('title.lobby', lobbyOf, null),
    // Подпись лобби на языке игры (season, summer, mode, toBattle, armor, speed, ...), иначе слово набора.
    word: safe('title.word', lword, ''),
    // Выбор лобби прошлого раза (Golem.store '_lobby') или null.
    get choice() { const v = G.store ? G.store.get(LOBBY_STORE, null) : null; return isObj(v) ? v : null },
    // Фоны для движков (golem-title-scene.js).
    orbit: (L, o) => (SC().orbit ? SC().orbit(L, o) : null),
    // Ангар для движков с техникой: модель на круге (Golem.title.hangar(L, { lib })), см. golem-title-scene.js.
    hangar: (L, o) => (SC().hangar ? SC().hangar(L, o) : null),
    drift: (o) => (SC().drift ? SC().drift(o) : null),
    get open() { return state.open },
    get layout() { return state.layout },
    // Игра выбрала прежнюю карточку (mainMenu: false): экран загрузки берёт цвета с неё.
    get off() { return disabled },
  }
})(typeof window !== 'undefined' ? window : globalThis)
