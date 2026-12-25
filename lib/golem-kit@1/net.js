/*
 * golem-kit@1/net.js: сетевая игра для игр Golem (Golem.net).
 *
 * Обычный скрипт после golem-kit.js (как mech.js). Ставит Golem.net: связь с
 * нашим сервером комнат по WebSocket (/api/golem/net, server/utils/golemNet.ts),
 * комнаты по коду и «быструю игру», игроков, сообщения, общее состояние,
 * задержку, переподключение и лобби на экранах набора.
 *
 *   Golem.flow({ ..., online: { max: 4 }, start: (o) => reset(o.online) })   // в меню «Играть по сети»
 *   Golem.net.on('hit', (data, from) => {}); Golem.net.send('hit', { dmg: 2 })
 *
 * Ключ игры (подписанный токен) сайт кладёт в хвост адреса игры: #gnet=…; там же
 * адрес сервера комнат. Нет ключа (архив «Играть.html», проверка ботом): сеть
 * «недоступна»: лобби говорит «сетевая игра доступна на сайте», одиночная игра
 * работает как обычно, players отдаёт одного себя, isHost да.
 *
 * Шаблоны синхронизации:
 *   хозяин считает, остальные шлют ввод (файтинг, кооператив): Golem.net.inputs()
 *     и Golem.net.snapshots(); положение каждого (раннер, гонка): Golem.net.positions().
 *   Чужое показывается с задержкой около 100 мс и сглаживается (интерполяция).
 * Описание и шпаргалка: README.md рядом, раздел «Сеть: net.js».
 */
;(function (root) {
  'use strict'
  const G = root && (root.Golem || (root.Golem = {}))
  if (!G || G.net) return
  const doc = root.document
  const noop = () => {}
  const warn = (where, e) => { try { root.console.warn('[golem-kit] net ' + where, e) } catch (_) {} }
  const safe = (where, fn, fallback) => function () {
    try { return fn.apply(this, arguments) } catch (e) {
      warn(where, e)
      return typeof fallback === 'function' ? fallback.apply(this, arguments) : fallback
    }
  }
  const now = () => (root.performance ? root.performance.now() : Date.now())
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const intIn = (v, a, b, def) => { const n = Math.floor(+v); return isFinite(n) && n > 0 ? clamp(n, a, b) : def }
  // Ошибка в обработчике игры: в консоль и в журнал бота (через window.onerror набора), сеть живёт дальше.
  const gameError = (e) => { try { root.console.error(e) } catch (_) {} ; setTimeout(() => { throw e }, 0) }

  // ---------- подписи ----------

  const T = {
    ru: { online: 'Играть по сети', title: 'Игра по сети', quick: 'Быстрая игра', create: 'Создать комнату', code: 'Войти по коду', enter: 'Войти', codeHint: 'Код комнаты', solo: 'Играть одному', back: 'Назад', connecting: 'Подключение…', searching: 'Ищем комнату…', offline: 'Сетевая игра доступна на сайте: откройте игру по ссылке оттуда. Одному можно играть и здесь.', down: 'Сервер сетевой игры не отвечает. Попробуйте ещё раз чуть позже.', retry: 'Повторить', room: 'Комната', players: 'Игроки', of: 'из', start: 'Начать', wait: 'Ждём хозяина', invite: 'Позовите друзей: код комнаты или ссылка', copy: 'Скопировать ссылку', copied: 'Ссылка скопирована', copyHand: 'Выделите ссылку и скопируйте', leave: 'Выйти из комнаты', you: 'вы', host: 'хозяин', player: 'Игрок', away: 'нет связи', not_found: 'Комнаты с таким кодом нет', full: 'Комната заполнена', rooms: 'Сейчас нельзя создать комнату, попробуйте позже', rate: 'Слишком часто, подождите немного', timeout: 'Сервер не ответил, попробуйте ещё раз', lost: 'Связь с комнатой потеряна', menu: 'В главное меню', need: 'Нужно игроков: ', ping: 'мс' }, // golem-ru-ok: словарь слов для игрока, рядом en и pt
    en: { online: 'Play online', title: 'Online game', quick: 'Quick match', create: 'Create room', code: 'Join by code', enter: 'Join', codeHint: 'Room code', solo: 'Play solo', back: 'Back', connecting: 'Connecting…', searching: 'Finding a room…', offline: 'Online play works on the website: open the game from its link there. You can still play solo here.', down: 'The game server is not responding. Please try again a bit later.', retry: 'Retry', room: 'Room', players: 'Players', of: 'of', start: 'Start', wait: 'Waiting for host', invite: 'Invite friends: room code or link', copy: 'Copy link', copied: 'Link copied', copyHand: 'Select the link and copy it', leave: 'Leave room', you: 'you', host: 'host', player: 'Player', away: 'offline', not_found: 'No room with this code', full: 'The room is full', rooms: 'Cannot create a room right now, try later', rate: 'Too fast, wait a moment', timeout: 'The server did not answer, try again', lost: 'Lost connection to the room', menu: 'Main menu', need: 'Players needed: ', ping: 'ms' },
    pt: { online: 'Jogar online', title: 'Jogo online', quick: 'Partida rápida', create: 'Criar sala', code: 'Entrar com código', enter: 'Entrar', codeHint: 'Código da sala', solo: 'Jogar sozinho', back: 'Voltar', connecting: 'Conectando…', searching: 'Procurando sala…', offline: 'O jogo online funciona no site: abra o jogo pelo link de lá. Sozinho dá para jogar aqui também.', down: 'O servidor do jogo não responde. Tente de novo daqui a pouco.', retry: 'Tentar de novo', room: 'Sala', players: 'Jogadores', of: 'de', start: 'Começar', wait: 'Aguardando anfitrião', invite: 'Chame amigos: código da sala ou link', copy: 'Copiar link', copied: 'Link copiado', copyHand: 'Selecione o link e copie', leave: 'Sair da sala', you: 'você', host: 'anfitrião', player: 'Jogador', away: 'sem conexão', not_found: 'Não há sala com esse código', full: 'A sala está cheia', rooms: 'Não dá para criar sala agora, tente depois', rate: 'Rápido demais, espere um pouco', timeout: 'O servidor não respondeu, tente de novo', lost: 'Conexão com a sala perdida', menu: 'Menu principal', need: 'Jogadores necessários: ', ping: 'ms' },
  }
  const lang = () => String((doc && doc.documentElement && doc.documentElement.lang) || 'ru').slice(0, 2).toLowerCase()
  const text = (k) => (T[lang()] || T.en)[k] || T.en[k] || String(k)
  const say = (code) => (T.en[code] ? text(code) : text('timeout'))

  // ---------- ключ игры ----------

  const CODE_RE = /[^A-Z0-9]/g
  const normCode = (s) => String(s || '').toUpperCase().replace(CODE_RE, '').slice(0, 8)
  function readCfg() {
    const c = { token: '', url: '', room: '' }
    try {
      const h = new URLSearchParams(String(root.location.hash || '').replace(/^#/, ''))
      c.token = h.get('gnet') || ''
      c.room = h.get('room') || new URLSearchParams(String(root.location.search || '')).get('room') || ''
    } catch (_) {}
    try {
      const o = root.__golemNet
      if (!c.token && o && typeof o.token === 'string') { c.token = o.token; c.url = String(o.url || '') }
    } catch (_) {}
    try {
      const m = !c.token && doc && doc.querySelector ? doc.querySelector('meta[name="golem-net"]') : null
      if (m) c.token = m.getAttribute('content') || ''
    } catch (_) {}
    // Адрес сервера внутри токена: данные открыты, подпись проверяет только сервер.
    if (c.token && !c.url) {
      try {
        const b = c.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
        c.url = String(JSON.parse(root.atob(b + '==='.slice((b.length + 3) % 4))).u || '')
      } catch (_) {}
    }
    if (!/^wss?:\/\//.test(c.url)) c.token = ''
    c.room = normCode(c.room)
    return c
  }
  const cfg = readCfg()
  // Ключ есть, браузер умеет WebSocket и сервер ключ не отверг.
  const usable = () => !!(cfg.token && root.WebSocket && !cfg.bad)

  // ---------- соединение ----------

  const RESERVED = ['connect', 'reconnect', 'offline', 'close', 'lost', 'room', 'join', 'leave', 'away', 'back', 'host', 'state', 'start', 'name', 'error']
  const N = {
    status: usable() ? 'off' : 'unavailable', // off connecting online reconnecting failed unavailable
    ws: null, id: '', secret: '', name: '', want: false, tries: 0, lostAt: 0, everOnline: false,
    room: null, hostId: '', list: [], byId: {}, state: {}, latency: 0, offset: 0, ping: 0,
    waitConnect: [], pend: null, waitScores: [], autoJoin: cfg.room,
  }
  const ls = {}
  function emit(type, a, b) {
    const list = ls[type]
    if (!list) return
    list.slice().forEach((fn) => { try { fn(a, b) } catch (e) { gameError(e) } })
  }
  function on(type, fn) {
    if (typeof fn !== 'function') return noop
    ;(ls[type] = ls[type] || []).push(fn)
    return () => off(type, fn)
  }
  function off(type, fn) { const l = ls[type]; const i = l ? l.indexOf(fn) : -1; if (i >= 0) l.splice(i, 1) }
  function raw(obj) {
    const ws = N.ws
    if (!ws || ws.readyState !== 1) return false
    try { ws.send(JSON.stringify(obj)); return true } catch (e) { warn('send', e); return false }
  }
  const fail = (code) => { const e = new Error(text(code) || code); e.code = code; return e }

  function connect(o) {
    if (o && o.name) N.name = String(o.name).slice(0, 16)
    if (!usable()) return Promise.reject(fail('unavailable'))
    if (N.status === 'online') return Promise.resolve(api)
    N.want = true
    const p = new Promise((res, rej) => N.waitConnect.push({ res, rej }))
    if (!N.ws) dial()
    return p
  }
  function dial() {
    N.status = N.everOnline ? 'reconnecting' : 'connecting'
    probe()
    let ws
    try { ws = new root.WebSocket(cfg.url) } catch (e) { warn('connect', e); return dropped(null, 0) }
    N.ws = ws
    ws.onopen = () => { if (N.ws === ws) raw({ t: 'hello', token: cfg.token, id: N.id || undefined, secret: N.secret || undefined, name: N.name || undefined }) }
    ws.onmessage = (e) => { if (N.ws === ws) got(e.data) }
    ws.onclose = (e) => dropped(ws, e ? e.code : 0)
    ws.onerror = noop
  }
  let pingTimer = 0
  function pinging(on) {
    if (pingTimer) clearInterval(pingTimer)
    pingTimer = on ? setInterval(() => raw({ t: 'ping', c: now() }), 2000) : 0
    if (on) raw({ t: 'ping', c: now() })
  }
  // Связь оборвалась: пробуем снова с тем же id (место в комнате сервер держит 20 с).
  function dropped(ws, code) {
    if (ws && N.ws !== ws) return
    N.ws = null
    pinging(false)
    const fatal = code === 4001 || code === 4003 || code === 4008
    if (N.want && !fatal) {
      if (!N.lostAt) { N.lostAt = now(); if (N.status === 'online') emit('offline') }
      // Первое подключение ждём 3 с, потерянное 18 с: сервер держит место 20 с.
      if (now() - N.lostAt < (N.everOnline ? 18000 : 3000)) {
        N.status = N.everOnline ? 'reconnecting' : 'connecting'
        const wait = Math.min(3000, 300 * Math.pow(2, N.tries++))
        setTimeout(() => { if (N.want && !N.ws) dial() }, wait)
        probe()
        return
      }
    }
    giveUp(code === 4001 ? 'unavailable' : 'failed', code === 4001 ? 'unavailable' : 'down')
    emit('close', code)
  }
  function giveUp(status, why) {
    N.want = false
    N.status = status
    N.id = N.secret = ''
    N.lostAt = 0
    N.tries = 0
    const had = !!N.room
    clearRoom()
    const e = fail(why)
    N.waitConnect.splice(0).forEach((w) => w.rej(e))
    if (N.pend) { N.pend.rej(e); N.pend = null }
    N.waitScores.splice(0).forEach((w) => w.rej(e))
    if (had) emit('lost')
    probe()
  }

  function got(data) {
    let m
    try { m = JSON.parse(data) } catch (_) { return }
    if (!m || typeof m.t !== 'string') return
    switch (m.t) {
      case 'welcome': return welcome(m)
      case 'room': return setRoom(m)
      case 'join': { const p = add(m.p); emit('join', p); return probe() }
      case 'leave': { const p = N.byId[m.id]; if (!p) return; remove(m.id); emit('leave', p); return probe() }
      case 'away': case 'back': { const p = N.byId[m.id]; if (p) { p.away = m.t === 'away'; emit(m.t, p) } return }
      case 'host': N.hostId = m.id; marks(); return emit('host', N.byId[m.id] || null)
      case 'state': merge(N.state, m.p); return emit('state', m.p, N.byId[m.f] || null)
      case 'start': if (N.room) N.room.started = true; return emit('start', N.byId[m.f] || null)
      case 'name': { const p = N.byId[m.id]; if (p) { p.name = label(m.name, p.n); emit('name', p) } return }
      case 'msg': return emit(m.y, m.d, N.byId[m.f] || { id: m.f })
      case 'pong': return pong(m)
      case 'scores': { const w = N.waitScores.shift(); if (w) w.res({ list: m.list || [], rank: m.rank || 0 }); return }
      case 'error': return error(m.c)
    }
  }
  function welcome(m) {
    const back = N.everOnline
    const lostRoom = !m.resumed && N.room
    N.id = m.id; N.secret = m.secret
    N.status = 'online'; N.everOnline = true; N.tries = 0; N.lostAt = 0
    if (typeof m.now === 'number') N.offset = m.now - Date.now()
    pinging(true)
    // Сервер нас не помнит (перезапуск или прошло больше 20 с): комнаты больше нет.
    if (lostRoom) { clearRoom(); emit('lost') }
    N.waitConnect.splice(0).forEach((w) => w.res(api))
    emit(back ? 'reconnect' : 'connect')
    probe()
  }
  function error(code) {
    if (code === 'token') { cfg.bad = true; giveUp('unavailable', 'unavailable'); return }
    if (N.pend && /^(not_found|full|rooms|rate|bad)$/.test(code)) { N.pend.rej(fail(code)); N.pend = null }
    else if ((code === 'rate' || code === 'bad') && N.waitScores.length) N.waitScores.shift().rej(fail(code))
    emit('error', code)
  }
  function pong(m) {
    const rtt = Math.max(0, now() - (+m.c || 0))
    if (rtt > 30000) return
    N.latency = N.latency ? Math.round(N.latency * 0.7 + rtt * 0.3) : Math.round(rtt)
    // Часы сервера: его время в момент ответа плюс полпути.
    if (typeof m.s === 'number') N.offset = N.offset * 0.8 + (m.s + rtt / 2 - Date.now()) * 0.2
    probe()
  }

  // ---------- комната и игроки ----------

  const label = (name, n) => String(name || '') || text('player') + ' ' + ((n | 0) + 1)
  function add(p) {
    const x = { id: p.id, n: p.n | 0, name: label(p.name, p.n), away: !!p.away, me: p.id === N.id, host: false }
    if (N.byId[x.id]) remove(x.id)
    N.byId[x.id] = x
    N.list.push(x)
    N.list.sort((a, b) => a.n - b.n)
    marks()
    return x
  }
  function remove(id) {
    const p = N.byId[id]
    if (!p) return
    delete N.byId[id]
    const i = N.list.indexOf(p)
    if (i >= 0) N.list.splice(i, 1)
  }
  function marks() { N.list.forEach((p) => { p.host = p.id === N.hostId; p.me = p.id === N.id }) }
  function setRoom(m) {
    // Та же комната, а хозяин другой: роль сменилась, пока не было связи. Вернувшемуся сервер шлёт только снимок, без host.
    const moved = !!N.room && N.room.code === m.code && N.hostId !== m.host
    N.room = { code: m.code, max: m.max, pub: !!m.pub, started: !!m.started }
    N.hostId = m.host
    N.list = []; N.byId = {}
    ;(m.players || []).forEach(add)
    N.state = {}
    merge(N.state, m.state || {})
    if (N.pend) { N.pend.res(N.room); N.pend = null }
    // host раньше room: по room помощник снимков чистит запас, а новому хозяину в host нужен world.latest().
    if (moved) emit('host', N.byId[m.host] || null)
    // Обработчик host мог выйти из комнаты (leave): тогда room не шлём.
    if (N.room) emit('room', N.room)
    probe()
  }
  function clearRoom() { N.room = null; N.hostId = ''; N.list = []; N.byId = {} }
  const BAD = { __proto__: 1, constructor: 1, prototype: 1 }
  function merge(dst, patch) {
    if (!patch || typeof patch !== 'object') return
    Object.keys(patch).forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(BAD, k)) return
      if (patch[k] === null) delete dst[k]
      else dst[k] = patch[k]
    })
  }

  // Запрос комнаты (quick, create, join): ответ room или error, ждём 8 с.
  function ask(msg) {
    return connect().then(() => new Promise((res, rej) => {
      if (N.pend) N.pend.rej(fail('timeout'))
      const pend = { res, rej }
      N.pend = pend
      setTimeout(() => { if (N.pend === pend) { N.pend = null; rej(fail('timeout')) } }, 8000)
      if (!raw(msg)) { N.pend = null; rej(fail('down')) }
    }))
  }
  function leave() {
    if (N.room) raw({ t: 'leave' })
    clearRoom()
    probe()
  }
  // Хозяин свернул вкладку: браузер останавливает её кадры, и мир замер бы у всех. Хозяйство уходит другому.
  try {
    doc.addEventListener('visibilitychange', () => {
      if (doc.visibilityState === 'hidden' && N.room && isHost() && N.list.some((p) => !p.me && !p.away)) raw({ t: 'yield' })
    })
  } catch (_) {}

  // Одиночная игра: тот же код, что в сети. Один игрок «я», он и хозяин.
  const SOLO = { id: 'solo', n: 0, name: '', away: false, me: true, host: true }
  const meNow = () => (N.room ? N.byId[N.id] || null : SOLO)
  const isHost = () => !N.room || N.hostId === N.id

  function send(type, data, to) {
    if (!N.room) return false
    if (RESERVED.indexOf(type) >= 0) { warn('send', new Error('the name «' + type + '» is taken by a Golem.net event')); return false }
    const m = { t: 'msg', y: String(type), d: data === undefined ? null : data }
    if (to !== undefined && to !== null) m.to = typeof to === 'object' ? to.id : to
    return raw(m)
  }
  function setState(patch) {
    if (!patch || typeof patch !== 'object') return false
    if (!isHost()) { warn('setState', new Error('only the room host can change the shared state (Golem.net.isHost)')); return false }
    merge(N.state, patch)
    if (N.room) raw({ t: 'state', p: patch })
    return true
  }
  function start() {
    if (!N.room || !isHost()) return false
    N.room.started = true
    return raw({ t: 'start' })
  }

  // Рекорды игры на сервере (видят все, кто играет в эту игру; сервер держит их в памяти).
  function askScores(msg) {
    return connect().then(() => new Promise((res, rej) => {
      const w = { res, rej }
      N.waitScores.push(w)
      const drop = (code) => { const i = N.waitScores.indexOf(w); if (i >= 0) { N.waitScores.splice(i, 1); rej(fail(code)) } }
      setTimeout(() => drop('timeout'), 8000)
      if (!raw(msg)) drop('down')
    }))
  }
  // score(v, { board, lower, name }) → { list: [{ name, v }], rank } (rank 0: не в десятке).
  const score = (v, o) => askScores({ t: 'score', v: +v, b: (o && o.board) || undefined, lower: (o && o.lower === true) || undefined, name: (o && o.name) || undefined })
  const scores = (board) => askScores({ t: 'scores', b: board || undefined }).then((r) => r.list)

  function invite() {
    if (!cfg.token || !N.room) return ''
    try {
      const href = String(root.location.href).split('#')[0]
      return href + '#gnet=' + cfg.token + '&room=' + N.room.code
    } catch (_) { return '' }
  }

  // Журнал для бота и отладки: __golemProbe.net.
  function probe() {
    try {
      const P = root.__golemProbe
      if (P) P.net = { status: N.status, room: N.room ? N.room.code : null, players: N.list.length, host: isHost(), latency: N.latency }
    } catch (_) {}
  }

  // ---------- синхронизация ----------

  // Числа с двумя знаками: снимок короче в 2–3 раза, глазу не видно.
  function pack(v, depth) {
    if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : 0
    if (!v || typeof v !== 'object' || depth > 5) return v
    if (Array.isArray(v)) return v.map((x) => pack(x, depth + 1))
    const o = {}
    Object.keys(v).forEach((k) => { if (typeof v[k] !== 'function' && v[k] !== undefined) o[k] = pack(v[k], depth + 1) })
    return o
  }
  // Сглаживаются координаты и углы (и свои ключи из smooth); прочие числа (очки, волна, жизни,
  // таймеры) берутся из последнего снимка: «волна 1.5» никому не нужна.
  const SMOOTH = /^(x|y|z|pos|p|at|vx|vy|vz)$/
  const ANGLE = /^(a|ang|angle|rot|rot[XYZ]|yaw|pitch|heading|dir)$/
  function mixAngle(a, b, k) { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * k }
  // Плавно между двумя снимками: числа по прямой (углы по короткой дуге), списки объектов с id по id.
  function mix(a, b, k, key, depth, extra) {
    if (typeof b === 'number') {
      if (typeof a !== 'number' || !key) return b
      if (ANGLE.test(key)) return mixAngle(a, b, k)
      return SMOOTH.test(key) || (extra && extra.indexOf(key) >= 0) ? a + (b - a) * k : b
    }
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || depth > 5) return b
    if (Array.isArray(b)) {
      if (!Array.isArray(a)) return b
      if (b.length && b[0] && typeof b[0] === 'object' && b[0].id != null) {
        const was = {}
        a.forEach((x) => { if (x && x.id != null) was[x.id] = x })
        return b.map((x) => (x && was[x.id] ? mix(was[x.id], x, k, '', depth + 1, extra) : x))
      }
      return a.length === b.length ? b.map((x, i) => mix(a[i], x, k, key, depth + 1, extra)) : b
    }
    const o = {}
    Object.keys(b).forEach((kk) => { o[kk] = kk in a ? mix(a[kk], b[kk], k, kk, depth + 1, extra) : b[kk] })
    return o
  }
  // Буфер снимков по времени прихода; показываем момент «сейчас минус задержка».
  function buffer(base, extra) {
    const list = []
    let gap = 0
    return {
      add(s) {
        const t = now()
        if (list.length) gap = gap ? gap * 0.8 + (t - list[list.length - 1].t) * 0.2 : t - list[list.length - 1].t
        list.push({ t, s })
        while (list.length > 2 && list[1].t < t - 1500) list.shift()
      },
      at() {
        if (!list.length) return null
        const t = now() - Math.max(base, gap * 1.6 + 16)
        if (t <= list[0].t) return list[0].s
        for (let i = list.length - 1; i > 0; i--) {
          const A = list[i - 1], B = list[i]
          if (t >= A.t) return t >= B.t ? B.s : mix(A.s, B.s, (t - A.t) / Math.max(1, B.t - A.t), '', 0, extra)
        }
        return list[list.length - 1].s
      },
      last: () => (list.length ? list[list.length - 1].s : null),
      clear: () => { list.length = 0; gap = 0 },
      get size() { return list.length },
    }
  }
  // Каждый кадр набора: общий цикл для помощников синхронизации.
  const frames = []
  let frameLoop = null
  function everyFrame(fn) {
    frames.push(fn)
    if (!frameLoop && G.loop) frameLoop = G.loop(() => frames.slice().forEach((f) => { try { f() } catch (e) { gameError(e) } }))
  }
  on('leave', (p) => { helpers.forEach((h) => h.forget && h.forget(p.id)) })
  const helpers = []

  // Хозяин считает: каждый шлёт хозяину свой Golem.input (оси и действия), хозяин читает inputs.of(id).
  function inputs(o) {
    o = o || {}
    const acts = [].concat(o.actions || ['left', 'right', 'up', 'down', 'jump', 'fire', 'action'])
    const every = 1000 / clamp(+o.rate || 20, 5, 30)
    const all = {}
    let pressed = 0, last = 0, sent = ''
    const blank = () => ({ x: 0, y: 0, d: 0, p: 0, t: 0 })
    function sample() {
      const a = G.input.axis()
      let d = 0, p = 0
      acts.forEach((k, i) => { if (G.input.down(k)) d |= 1 << i; if (G.input.pressed(k)) p |= 1 << i })
      return { x: Math.round(a.x * 100) / 100, y: Math.round(a.y * 100) / 100, d, p }
    }
    everyFrame(() => {
      const s = sample()
      const id = N.room ? N.id : 'solo'
      if (isHost()) {
        const g = all[id] || (all[id] = blank())
        g.x = s.x; g.y = s.y; g.d = s.d; g.p |= s.p; g.t = now()
        return
      }
      pressed |= s.p
      const t = now(), key = s.x + ',' + s.y + ',' + s.d
      // Нажатие уходит сразу, движение не чаще rate, без перемен раз в 250 мс.
      if (pressed || (key !== sent && t - last >= every) || t - last >= 250) {
        if (send('_in', { x: s.x, y: s.y, d: s.d, p: pressed }, N.hostId)) { pressed = 0; last = t; sent = key }
      }
    })
    on('_in', (d, from) => {
      if (!isHost() || !from || !d) return
      const g = all[from.id] || (all[from.id] = blank())
      g.x = clamp(+d.x || 0, -1, 1); g.y = clamp(+d.y || 0, -1, 1); g.d = d.d | 0; g.p |= d.p | 0; g.t = now()
    })
    const h = {
      // of(id): { x, y, down(action), pressed(action) }; pressed срабатывает один раз.
      of(id) {
        const g = all[id && typeof id === 'object' ? id.id : id || (N.room ? N.id : 'solo')] || blank()
        const stale = g.t && now() - g.t > 1000 // игрок замолчал: стоит на месте
        const bit = (a) => { const i = acts.indexOf(a); return i < 0 ? 0 : 1 << i }
        return {
          x: stale ? 0 : g.x, y: stale ? 0 : g.y,
          down: (a) => !stale && !!(g.d & bit(a)),
          pressed: (a) => { const b = bit(a); if (!(g.p & b)) return false; g.p &= ~b; return true },
        }
      },
      forget(id) { delete all[id] },
    }
    helpers.push(h)
    return h
  }

  // Хозяин шлёт мир снимками (push), остальные видят его сглаженным (get), с задержкой около 100 мс.
  function snapshots(o) {
    o = o || {}
    const every = 1000 / clamp(+o.rate || 15, 2, 30)
    const buf = buffer(+o.delay || 100, o.smooth)
    let mine = null, last = 0
    // Только от хозяина комнаты: сервер отправителя не проверяет, а вернувшийся после обрыва прежний хозяин до снимка комнаты ещё шлёт свой мир.
    on('_snap', (d, from) => { if (!isHost() && from && from.id === N.hostId) buf.add(d) })
    on('room', () => buf.clear())
    const h = {
      push(world) {
        mine = world
        const t = now()
        if (!N.room || !isHost() || t - last < every) return
        last = t
        send('_snap', pack(world, 0))
      },
      // Хозяину и в одиночной игре свой мир, остальным сглаженный чужой (null, пока снимков нет).
      // Новый хозяин (прежний ушёл), пока не прислал свой мир, видит последний полученный: его берёт за основу.
      get: () => (isHost() ? mine || buf.last() : buf.at()),
      latest: () => (isHost() ? mine || buf.last() : buf.last()),
      get count() { return buf.size },
    }
    helpers.push(h)
    return h
  }

  // Каждый шлёт своё положение (send каждый кадр, уходит rate раз в секунду), чужие сглажены.
  function positions(o) {
    o = o || {}
    const every = 1000 / clamp(+o.rate || 15, 2, 30), base = +o.delay || 100
    const bufs = {}
    let last = 0
    on('_pos', (d, from) => { if (from && from.id) (bufs[from.id] = bufs[from.id] || buffer(base, o.smooth)).add(d) })
    on('room', () => { Object.keys(bufs).forEach((k) => delete bufs[k]) })
    const h = {
      send(me) {
        const t = now()
        if (!N.room || t - last < every) return
        last = t
        send('_pos', pack(me, 0))
      },
      get: (id) => { const b = bufs[id && typeof id === 'object' ? id.id : id]; return b ? b.at() : null },
      // all(): [{ id, n, name, ...ваши поля }] всех, кроме себя, от кого уже что-то пришло.
      all: () => N.list.filter((p) => !p.me && bufs[p.id] && bufs[p.id].size).map((p) => Object.assign({ id: p.id, n: p.n, name: p.name, away: p.away }, bufs[p.id].at())),
      forget(id) { delete bufs[id] },
    }
    helpers.push(h)
    return h
  }

  // ---------- лобби на экранах набора ----------

  // Экран набора, который не закрывается щелчком по карточке: главная кнопка даёт 'main',
  // щелчок мимо и Enter undefined. ui.close(why) закрывает его из сети с ответом why.
  // view: окно, куда лобби рисует шаги вместо экранов набора (lobby({ view }) из главного меню golem-title.js:
  // «По сети» открывается в самом меню). Те же show(o) и close(), что у Golem.screens.
  let ui = null, view = null
  function screen(o, build) {
    let forced
    const host = view || G.screens
    const me = { close: (why) => { forced = why; host.close() }, update: noop }
    ui = me
    return host.show(Object.assign({}, o, {
      content: (card, ctl) => {
        card.addEventListener('click', (e) => e.stopPropagation())
        ctl.button.addEventListener('click', () => ctl.go('main'))
        if (build) build(card, ctl, me)
      },
    })).then((v) => { if (ui === me) ui = null; return forced !== undefined ? forced : v })
  }
  const LOBBY_CSS = '.golem-net-list{margin:16px auto 0;max-width:300px;display:grid;gap:6px;text-align:left;font-size:16px}.golem-net-list div{padding:8px 12px;border-radius:12px;background:rgba(255,255,255,.08);display:flex;gap:8px;align-items:center}.golem-net-list i{width:12px;height:12px;border-radius:50%;flex:none}.golem-net-list span{opacity:.6;font-size:13px;margin-left:auto}.golem-net-field{display:block;width:100%;max-width:300px;margin:14px auto 0;min-height:52px;padding:0 14px;border-radius:14px;border:2px solid rgba(255,255,255,.3);background:rgba(0,0,0,.3);color:inherit;font:800 26px/1 ui-monospace,Menlo,monospace;letter-spacing:.3em;text-align:center;text-transform:uppercase;box-sizing:border-box}.golem-net-link{font:13px/1.3 system-ui,sans-serif;letter-spacing:0;text-transform:none;min-height:40px}.golem-net-note{margin-top:10px;font-size:14px;opacity:.75;min-height:1em}.golem-net-wait{opacity:.6}'
  let cssDone = false
  function css() {
    if (cssDone || !doc || !doc.createElement) return
    cssDone = true
    const s = doc.createElement('style')
    s.textContent = LOBBY_CSS
    ;(doc.head || doc.documentElement).appendChild(s)
  }
  const COLORS = ['#ffd23f', '#3ad1ff', '#ff6b9a', '#7cf27a', '#c38bff', '#ff9a3d', '#5ff3d0', '#ffffff']
  function elem(tag, cls, parent, txt) {
    const e = doc.createElement(tag)
    if (cls) e.className = cls
    if (txt != null) e.textContent = txt
    if (parent) parent.appendChild(e)
    return e
  }
  function copyLink(field, note) {
    const link = invite()
    const done = () => { note.textContent = text('copied') }
    const hand = () => { try { field.focus(); field.select() } catch (_) {} ; note.textContent = text('copyHand') }
    try {
      if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(link).then(done, () => { try { field.select(); if (doc.execCommand('copy')) done(); else hand() } catch (_) { hand() } })
        return
      }
      field.select()
      if (doc.execCommand('copy')) done(); else hand()
    } catch (_) { hand() }
  }

  // lobby({ max, min }) → 'online' (матч начался, все в комнате) | 'solo' | 'back'.
  const lobbySteps = safe('lobby', async function (opts) {
    const o = opts || {}
    const max = intIn(o.max, 2, 16, 4), min = intIn(o.min, 1, max, 1)
    css()
    let note = ''
    for (;;) {
      if (!usable()) {
        const v = await screen({ title: text('title'), subtitle: text('offline'), button: text('solo'), buttons: [{ text: text('back'), value: 'back' }] })
        return v === 'back' ? 'back' : 'solo'
      }
      if (N.status !== 'online') {
        connect().then(() => { if (ui) ui.close('ok') }, () => { if (ui) ui.close('fail') })
        const v = N.status === 'online' ? 'ok' : await screen({ title: text('title'), subtitle: text('connecting'), button: text('back') })
        if (v === 'fail' || N.status === 'unavailable' || N.status === 'failed') {
          if (!usable()) continue
          const w = await screen({ title: text('title'), subtitle: text('down'), button: text('retry'), buttons: [{ text: text('solo'), value: 'solo' }, { text: text('back'), value: 'back' }] })
          if (w === 'solo' || w === 'back') return w
          N.status = 'off'
          continue
        }
        if (v !== 'ok' && N.status !== 'online') { disconnect(); return 'back' }
      }
      if (!N.room) {
        let pick = 'main'
        if (N.autoJoin) pick = 'invite'
        else pick = await screen({ title: text('title'), subtitle: note, button: text('quick'), buttons: [{ text: text('create'), value: 'create' }, { text: text('code'), value: 'code' }, { text: text('solo'), value: 'solo' }, { text: text('back'), value: 'back' }] })
        note = ''
        if (pick === 'solo' || pick === 'back') { leave(); return pick }
        let code = ''
        if (pick === 'invite') { code = N.autoJoin; N.autoJoin = '' }
        if (pick === 'code') {
          let field = null
          const v = await screen({ title: text('code'), button: text('enter'), buttons: [{ text: text('back'), value: 'back' }] }, (card) => {
            field = elem('input', 'golem-net-field', null)
            card.insertBefore(field, card.querySelector ? card.querySelector('.golem-btn') : null)
            field.setAttribute('maxlength', '8'); field.setAttribute('autocapitalize', 'characters'); field.setAttribute('autocomplete', 'off')
            field.setAttribute('spellcheck', 'false'); field.setAttribute('placeholder', text('codeHint')); field.setAttribute('aria-label', text('codeHint'))
            setTimeout(() => { try { field.focus() } catch (_) {} }, 50)
          })
          if (v === 'back') continue
          code = normCode(field && field.value)
          if (!code) continue
        }
        const req = code ? { t: 'join', code } : pick === 'create' ? { t: 'create', max } : { t: 'quick', max }
        let answered = false
        const asked = ask(req).then(() => { answered = true; if (ui) ui.close('ok') }, (e) => { answered = true; note = say(e.code); if (ui) ui.close('err') })
        const v = answered ? 'ok' : await screen({ title: text('title'), subtitle: text('searching'), button: text('back') })
        // Передумали: комнату, если она всё же придёт, сразу покидаем.
        if (v !== 'ok' && v !== 'err') { asked.then(() => { if (N.room) leave() }); continue }
        if (!N.room) continue
      }
      const r = await roomScreen(max, min, o.auto !== false)
      if (r === 'start') return 'online'
      if (r === 'leave') { leave(); continue }
      if (r === 'lost') { note = text('lost'); continue }
    }
  }, () => Promise.resolve('solo'))
  // Сбой внутри лобби не оставляет меню без экрана: игрок возвращается в главное меню.
  const lobby = (opts) => {
    const v = opts && opts.view
    view = v && typeof v.show === 'function' && typeof v.close === 'function' ? v : null
    const done = (r) => { view = null; return r }
    return lobbySteps(opts).then(done, (e) => { warn('lobby', e); return done('back') })
  }

  function roomScreen(max, min, auto) {
    return new Promise((done) => {
      const offs = []
      const finish = (v) => { offs.forEach((f) => f()); done(v) }
      const open = () => screen({ title: text('room') + ' ' + (N.room ? N.room.code : ''), subtitle: ' ', button: ' ', buttons: [{ text: text('leave'), value: 'leave' }] }, build).then((v) => {
        if (v === 'start' || v === 'lost' || v === 'leave') return finish(v)
        if (v === 'main' && isHost() && N.list.length >= min) { start(); return finish('start') }
        if (!N.room) return finish('lost')
        open()
      })
      function build(card, ctl, me) {
        const sub = card.querySelector ? card.querySelector('.golem-sub') : null
        const list = elem('div', 'golem-net-list', null)
        card.insertBefore(list, ctl.button)
        const box = elem('div', '', card)
        elem('div', 'golem-net-note', box, text('invite'))
        const field = elem('input', 'golem-net-field golem-net-link', box)
        field.readOnly = true
        field.value = invite()
        const copy = elem('button', 'golem-btn golem-btn2', box, text('copy'))
        copy.type = 'button'
        const note = elem('div', 'golem-net-note', box, '')
        copy.addEventListener('click', (e) => { e.stopPropagation(); copyLink(field, note) })
        field.addEventListener('focus', () => { try { field.select() } catch (_) {} })
        me.update = () => {
          const n = N.list.length
          if (sub) sub.textContent = text('players') + ': ' + n + ' ' + text('of') + ' ' + max + (N.latency ? ' · ' + N.latency + ' ' + text('ping') : '')
          list.textContent = ''
          N.list.forEach((p) => {
            const row = elem('div', '', list)
            elem('i', '', row).style.background = COLORS[p.n % COLORS.length]
            elem('b', '', row, p.name)
            const tags = [p.me ? text('you') : '', p.host ? text('host') : '', p.away ? text('away') : ''].filter(Boolean).join(', ')
            if (tags) elem('span', '', row, tags)
          })
          const ready = n >= min
          ctl.button.textContent = isHost() ? (ready ? text('start') : text('need') + min) : text('wait')
          ctl.button.className = 'golem-btn' + (isHost() && ready ? '' : ' golem-net-wait')
          // Комната полна: хозяин начинает сам.
          if (auto && isHost() && n >= max && N.room && !N.room.started) { start(); setTimeout(() => me.close('start'), 0) }
        }
        me.update()
      }
      ;['join', 'leave', 'away', 'back', 'host', 'name', 'room'].forEach((t) => offs.push(on(t, () => { if (ui && ui.update) ui.update() })))
      offs.push(on('start', () => { if (ui) ui.close('start') }))
      offs.push(on('lost', () => { if (ui) ui.close('lost') }))
      if (N.room && N.room.started && !isHost()) return finish('start') // вошли посреди игры
      open()
    })
  }

  function disconnect() {
    N.want = false
    leave()
    const ws = N.ws
    N.ws = null
    pinging(false)
    if (ws) try { ws.close(1000) } catch (_) {}
    N.status = usable() ? 'off' : 'unavailable'
    N.everOnline = false
    N.lostAt = 0
    N.tries = 0
    const e = fail('down')
    N.waitConnect.splice(0).forEach((w) => w.rej(e))
    if (N.pend) { N.pend.rej(e); N.pend = null }
    N.id = N.secret = ''
    probe()
  }

  // ---------- API ----------

  const api = {
    connect: safe('connect', connect, () => Promise.reject(fail('unavailable'))),
    quick: safe('quick', (o) => ask({ t: 'quick', max: intIn(o && o.max, 2, 16, 4) }), () => Promise.reject(fail('bad'))),
    create: safe('create', (o) => ask({ t: 'create', max: intIn(o && o.max, 2, 16, 4), pub: !!(o && o.public) }), () => Promise.reject(fail('bad'))),
    join: safe('join', (code) => ask({ t: 'join', code: normCode(code) }), () => Promise.reject(fail('bad'))),
    leave: safe('leave', leave),
    disconnect: safe('disconnect', disconnect),
    start: safe('start', start, false),
    send: safe('send', send, false),
    on: safe('on', on, () => noop),
    off: safe('off', off),
    setState: safe('setState', setState, false),
    lobby,
    inputs: safe('inputs', inputs),
    snapshots: safe('snapshots', snapshots),
    positions: safe('positions', positions),
    score: safe('score', score, () => Promise.reject(fail('bad'))),
    scores: safe('scores', scores, () => Promise.reject(fail('bad'))),
    // Время сервера, мс Unix: общий таймер раунда у всех игроков.
    time: () => Date.now() + Math.round(N.offset),
    text,
    get available() { return usable() },
    get status() { return N.status },
    get online() { return !!N.room },
    get room() { return N.room ? N.room.code : null },
    get started() { return !!(N.room && N.room.started) },
    get players() { return N.room ? N.list : [SOLO] },
    get me() { return meNow() },
    get id() { return N.room ? N.id : 'solo' },
    get isHost() { return isHost() },
    get hostId() { return N.room ? N.hostId : 'solo' },
    get state() { return N.state },
    get latency() { return N.latency },
    get invite() { return invite() },
  }
  SOLO.name = label('', 0)
  G.net = api
  probe()
})(typeof window !== 'undefined' ? window : this)
