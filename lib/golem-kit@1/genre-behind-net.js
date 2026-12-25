/*
 * genre-behind-net.js: сетевая гонка движка genre-behind.js (Дима 27.11.2026: в бесплатной игре «По сети» сразу
 * даёт меню с комнатами и сетевую игру, ссылку можно скинуть другу). Тема: online { max: 2..4 }, только гонка
 * (цели race и time; погоня одна на игрока). Комнаты, лобби, хозяин и обрыв: net.js набора (Golem.net), меню:
 * Golem.flow({ online }). Здесь сама гонка.
 *
 *   Каждый ведёт свою машину сам (своя физика движка) и шлёт положение и скорость (Golem.net.positions). Чужие
 *   машины набор сглаживает, здесь их сдвигаем вперёд по скорости на задержку показа и рисуем машиной набора
 *   цвета места n (как точка игрока в лобби), над машиной имя. Компьютерных соперников в сети нет: гоняются
 *   только люди, это проще и надёжнее (иначе хозяин считал бы соперников за всех и слал их снимками).
 *   Машины друг друга не толкают: с задержкой связи удар у каждого свой, выходили бы невидимые стенки.
 *   Заезд ведёт хозяин в общем состоянии комнаты: br { id, go (часы сервера, мс: зелёный свет), first (первый
 *   финиш), done, at (конец) } и таблица bt [{ id, n, name, t }] (t: время заезда, с; -1: сошёл). Отсчёт у всех
 *   по Golem.net.time() от go. Круги и финиш каждый считает себе и сообщает в своём положении (r: заезд,
 *   f: время финиша), хозяин сводит таблицу. Заезд кончен, когда доехали все в комнате или через 30 с после
 *   первого финиша (остальные сошли). «Играть снова»: просьба хозяину (bagain); новый заезд, когда прежний
 *   кончен, и с экрана итогов он забирает всех сам. Вошёл посреди заезда: едет с опозданием, время по часам
 *   сервера от общего старта. Хозяин ушёл: роль у следующего (net.js), состояние комнаты общее, новый хозяин
 *   ведёт по нему дальше; ждущие повторяют просьбу раз в 2 с, она дойдёт и до нового.
 *
 *   const NET = createNetRace(T, sim, Golem.net, { say, pull, dnf, restart, ended })
 *   NET.begin(online) -> опции sim.reset ({ alone, slot }) или undefined; NET.tick(dt) каждый кадр (и после
 *   финиша, пока игра в сети); NET.holding: стоять (ждём заезд или его отсчёт); NET.remotes() чужие машины;
 *   NET.dots() точки карты; NET.standings() итоги; NET.card(el) живая таблица на экране итогов; NET.stop()
 *   makeNetView(L, T, track) -> { sync(dt, remotes), clear() }: чужие машины и имена над ними (three).
 *
 * Логика (createNetRace) без three и DOM: тесты на заглушке Golem.net (tests/golemGenreBehind.test.mjs).
 */
import { ride } from './genre-behind-models.js'

// Цвета мест 0..3: как точки игроков в лобби net.js (Golem.net.lobby).
export const SEATS = ['#ffd23f', '#3ad1ff', '#ff6b9a', '#7cf27a']
export const seatColor = (n) => SEATS[(((n | 0) % SEATS.length) + SEATS.length) % SEATS.length]
// Сроки, мс: lead от нового заезда до зелёного (последние count идёт отсчёт), pull: за столько до зелёного
// экран итогов закрывается сам, show: итоги видны после конца заезда, grace: ждём отставших после первого
// финиша, again: повтор просьбы о новом заезде.
export const NET_MS = { lead: 4500, count: 3000, pull: 3500, show: 9000, grace: 30000, again: 2000 }

// Golem.flow({ online }): «Играть по сети» только у гонки с полем online и с net.js на странице.
export function onlineFlow(T, net) {
  const ok = T && T.mode === 'race' && T.online && net && typeof net.lobby === 'function' && typeof net.positions === 'function'
  return ok ? { max: T.online.max, min: 1 } : undefined
}

const r2 = (v) => Math.round(v * 100) / 100
const isRound = (b) => !!b && typeof b === 'object' && b.id > 0 && typeof b.go === 'number'
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const name16 = (s) => String(s || '').slice(0, 16)
// Итоги: доехавшие по времени, потом едущие по пройденному, потом сошедшие.
const ORDER = { fin: 0, race: 1, out: 2 }
const byPlace = (a, b) => ORDER[a.state] - ORDER[b.state] || (a.state === 'fin' ? a.t - b.t : a.state === 'race' ? (b.p || 0) - (a.p || 0) : 0)
const sortTable = (bt) => bt.sort((a, b) => (a.t > 0) !== (b.t > 0) ? (a.t > 0 ? -1 : 1) : a.t > 0 ? a.t - b.t : 0)
// Время в таблице до сотых: в близком финише десятые у двоих одинаковые.
export const clockText = (s) => { s = Math.round(Math.max(0, s) * 100) / 100; const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(2) }

export function createNetRace(T, sim, net, o = {}) {
  const X = T.texts
  const ghosts = net.positions({ rate: 15, smooth: ['sp', 'st'] })
  // mode: off | wait (ждём заезд) | count (заезд выбран, отсчёт) | race | done (доехал или сошёл)
  let live = false, mode = 'off', cur = 0, last = 0, lastF = 0, go = 0, myF = 0, want = false, againT = 0, sayT = 0, out = false, room = null
  let list = [], box = null, boxT = 0, boxKey = ''
  const now = () => net.time()
  const st = () => net.state || {}
  const round = () => (isRound(st().br) ? st().br : null)
  const table = () => { const t = st().bt; return round() && Array.isArray(t) ? t : [] }
  const me = () => net.me || { id: net.id, n: 0, name: '' }
  const seat = () => Math.max(0, me().n | 0)
  const joinable = (b) => !!b && !b.done && b.id > last

  // Просьба о новом заезде: хозяин заводит его, когда прежний кончен (или его нет).
  net.on('bagain', (d, from) => {
    if (!live || !net.isHost) return
    const b = round(), l = d && typeof d.last === 'number' ? d.last : 0
    if (!b || b.done || b.id <= l) want = true
  })

  // Чужие машины моего заезда, сдвинутые вперёд по скорости на задержку показа (набор показывает их ~100 мс назад).
  function remotes() {
    if (!live || !cur) return []
    const lead = Math.min(0.3, 0.12 + (+net.latency || 0) / 2000), outList = []
    for (const g of ghosts.all() || []) {
      if (!g || g.r !== cur || typeof g.x !== 'number' || typeof g.z !== 'number') continue
      const sp = +g.sp || 0
      outList.push({ id: g.id, n: g.n | 0, name: name16(g.name), color: seatColor(g.n), x: g.x + (+g.vx || 0) * lead, y: +g.y || 0, z: g.z + (+g.vz || 0) * lead, yaw: +g.yaw || 0, sp, st: +g.st || 0, p: (+g.p || 0) + sp * lead, f: +g.f || 0, lap: g.lap | 0, b: !!g.b, d: !!g.d, air: !!g.a, away: !!g.away })
    }
    return outList
  }
  // Соперники-люди: из таблицы хозяина (доехали, сошли) и из положений (едут).
  function others() {
    const m = new Map(), b = round()
    if (b && b.id === cur) for (const e of table()) if (e && e.id !== net.id) m.set(e.id, { f: +e.t || 0, p: Infinity })
    for (const g of list) { const w = m.get(g.id); m.set(g.id, { f: w && w.f ? w.f : g.f, p: g.p }) }
    return m
  }
  // Место среди людей (sim.setField): доехавшие раньше впереди, остальные по пройденному пути.
  const field = {
    rank(pl) {
      if (pl.finished && !myF && go) myF = Math.max(0.01, (now() - go) / 1000)
      let ahead = 0
      for (const w of others().values()) {
        if (w.f > 0) { if (!(myF > 0) || w.f < myF) ahead++ }
        else if (!w.f && !pl.finished && w.p > pl.p) ahead++
      }
      return ahead + 1
    },
    count: () => 1 + others().size,
  }

  function begin(on) {
    live = !!on && !!net.online
    myF = 0; go = 0; out = false; againT = 0; sayT = 0; list = []; box = null; boxKey = ''
    if (!live) { mode = 'off'; cur = 0; sim.setField(null); return undefined }
    // Другая комната: номера заездов в ней с начала.
    if (net.room !== room) { room = net.room; last = 0; lastF = 0 }
    mode = 'wait'; cur = 0
    sim.setField(field)
    return { alone: true, slot: seat() }
  }
  function stop() { live = false; mode = 'off'; cur = 0; list = []; box = null; sim.setField(null) }
  const holding = () => live && (mode === 'wait' || (mode === 'count' && go - now() > NET_MS.count))

  // Хозяин: сводит финиши в таблицу, кончает заезд, заводит новый по просьбе.
  function host(b, t) {
    if (b && !b.done) {
      const bt = table().map((e) => ({ ...e })), ids = new Set(bt.map((e) => e.id))
      let add = 0
      const put = (p, f) => { if (!p || !p.id || ids.has(p.id) || !f) return; ids.add(p.id); bt.push({ id: p.id, n: p.n | 0, name: name16(p.name), t: f > 0 ? r2(f) : -1 }); add++ }
      if (cur === b.id && myF) put(me(), myF)
      // Свой итог игрок шлёт и в следующем заезде (pr, pf): хозяин, отставший по связи, его не потеряет.
      for (const g of ghosts.all() || []) { if (g && g.r === b.id && g.f) put(g, +g.f); else if (g && g.pr === b.id && g.pf) put(g, +g.pf) }
      const players = net.players || [], first = b.first || (add ? t : 0)
      const all = players.length > 0 && players.every((p) => ids.has(p.id))
      if (all || (first && t > first + NET_MS.grace)) {
        for (const p of players) put(p, -1)
        net.setState({ br: { ...b, first, done: true, at: t }, bt: sortTable(bt) })
        return
      }
      if (add) net.setState({ br: { ...b, first }, bt: sortTable(bt) })
      return
    }
    if (want && net.isHost) {
      const go1 = Math.max(t + NET_MS.lead, b && b.at ? b.at + NET_MS.show : 0)
      net.setState({ br: { id: (b ? b.id : 0) + 1, go: Math.ceil(go1), first: 0, done: false, at: 0 }, bt: [] })
      want = false
    }
  }

  function tick(dt) {
    if (!live) return
    if (!net.online) { stop(); return }
    const t = now()
    if (net.isHost) host(round(), t)
    const b = round()
    if (mode === 'wait') {
      if (joinable(b)) { cur = b.id; go = b.go; mode = 'count' }
      else if (net.isHost) want = true
      else if ((againT -= dt) <= 0) { againT = NET_MS.again / 1000; net.send('bagain', { last }, net.hostId) }
    } else if (mode === 'count' || mode === 'race') {
      // Мой заезд сменился новым (не видел его конца): сразу в новый.
      if (b && b.id > cur) { if (o.restart) o.restart(); return }
      // Хозяин кончил заезд, а я не доехал: сошёл.
      if (b && b.id === cur && b.done && !myF) { out = true; myF = -1; if (o.dnf) o.dnf() }
    }
    const S = sim.S
    if (mode === 'count') {
      if (S.phase !== 'count') mode = 'race'
      // Отсчёт по часам сервера: время игры так, чтобы «вперёд» пришлось на go у всех.
      else { const rem = (go - t) / 1000; if (rem <= NET_MS.count / 1000) S.t = clamp(3 - rem - dt, 0, 3) }
    }
    if ((mode === 'count' || mode === 'race') && S.over) {
      const pl = S.cars[0]
      if (!myF) myF = pl.finished || S.won ? Math.max(0.01, (t - go) / 1000) : -1
      mode = 'done'; last = cur; lastF = myF
    }
    // Фотофиниш: в миг финиша чужой финиш мог ещё не дойти. Место (и исход у цели «прийти N-м») по таблице хозяина,
    // экран итогов (через 1,5 с после финиша) берёт исправленное.
    if (mode === 'done' && myF > 0 && b && b.id === cur) {
      const i = table().filter((e) => e && e.t > 0).findIndex((e) => e.id === net.id)
      if (i >= 0 && S.place !== i + 1) {
        // Награда за исход и место как в конце заезда (genre-behind-race.js, end): старая уходит, новая приходит.
        const prize = (won, place) => (won ? 500 + Math.max(0, 4 - place) * 150 : 0), was = prize(S.won, S.place)
        S.place = i + 1
        if (T.goal.type === 'race') { S.won = S.place <= T.goal.place; S.lost = !S.won }
        S.score = Math.max(0, S.score - was + prize(S.won, S.place))
      }
    }
    // Новый заезд у всех: экран итогов закрывается сам перед его отсчётом.
    if (mode === 'done' && joinable(b) && t >= b.go - NET_MS.pull && o.pull) o.pull()
    list = remotes()
    if (holding() && (sayT -= dt) <= 0) { sayT = 1; if (o.say) o.say(X.netWait, '👥 ' + (net.players || []).length) }
    const pl = S.cars[0]
    ghosts.send({ r: mode === 'wait' ? 0 : cur, x: pl.x, y: pl.y, z: pl.z, vx: pl.vx, vz: pl.vz, yaw: pl.yaw, sp: pl.speed, st: pl.steerOut || 0, p: pl.p, lap: S.lap || 0, f: myF > 0 ? r2(myF) : myF, pr: last, pf: lastF > 0 ? r2(lastF) : lastF, b: pl.boostT > 0 ? 1 : 0, d: pl.drift ? 1 : 0, a: pl.air ? 1 : 0 })
    if (box && (boxT -= dt) <= 0) { boxT = 0.25; drawCard() }
  }

  // Итоги заезда: таблица хозяина, я и едущие по положениям.
  function standings() {
    const b = round(), rows = [], seen = new Set()
    if (!cur) return rows
    if (b && b.id === cur) for (const e of table()) { if (!e || seen.has(e.id)) continue; seen.add(e.id); rows.push({ id: e.id, n: e.n | 0, name: name16(e.name), t: +e.t || 0, me: e.id === net.id, state: e.t > 0 ? 'fin' : 'out' }) }
    if (!seen.has(net.id)) { seen.add(net.id); rows.push({ id: net.id, n: seat(), name: name16(me().name), t: myF, me: true, state: myF > 0 ? 'fin' : myF < 0 ? 'out' : 'race', p: sim.S.cars[0].p }) }
    for (const g of list) if (!seen.has(g.id)) { seen.add(g.id); rows.push({ id: g.id, n: g.n, name: g.name, t: g.f, me: false, state: g.f > 0 ? 'fin' : g.f < 0 ? 'out' : 'race', p: g.p }) }
    return rows.sort(byPlace)
  }

  // Живая таблица на экране итогов (content экрана набора), обновляется 4 раза в секунду.
  function card(el) {
    if (typeof document === 'undefined' || !el || !el.insertBefore) return
    const d = document.createElement('div')
    d.style.cssText = 'margin:14px auto 4px;max-width:320px;display:grid;gap:5px;text-align:left;font-size:15px'
    el.insertBefore(d, el.querySelector ? el.querySelector('.golem-btn') : null)
    box = d; boxT = 0; boxKey = ''
    drawCard()
  }
  function drawCard() {
    if (!box || typeof document === 'undefined') return
    if (!box.isConnected) { box = null; return }
    const rows = standings(), you = net.text ? net.text('you') : 'you'
    const key = JSON.stringify(rows.map((r) => [r.id, r.state, r.t, r.name]))
    if (key === boxKey) return
    boxKey = key
    box.textContent = ''
    const head = document.createElement('div')
    head.textContent = X.netResults
    head.style.cssText = 'text-align:center;opacity:.75;font-size:14px'
    box.appendChild(head)
    rows.forEach((r, i) => {
      const row = document.createElement('div')
      // Серая подложка видна и на светлой, и на тёмной карточке стиля.
      row.style.cssText = 'display:flex;gap:8px;align-items:center;padding:6px 10px;border-radius:10px;background:rgba(128,128,128,' + (r.me ? '.24' : '.1') + ')' + (r.me ? ';font-weight:700' : '')
      const dot = document.createElement('i')
      dot.style.cssText = 'width:12px;height:12px;border-radius:50%;flex:none;background:' + seatColor(r.n)
      const pos = document.createElement('b')
      pos.textContent = r.state === 'fin' ? i + 1 + '.' : ''
      pos.style.minWidth = '1.6em'
      const nm = document.createElement('span')
      nm.textContent = r.name + (r.me ? ' (' + you + ')' : '')
      nm.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap'
      const tm = document.createElement('span')
      tm.textContent = r.state === 'fin' ? clockText(r.t) : r.state === 'race' ? X.netRacing : X.netOut
      tm.style.cssText = 'opacity:.85;font-variant-numeric:tabular-nums'
      row.append(dot, pos, nm, tm)
      box.appendChild(row)
    })
  }

  return {
    begin, stop, tick, standings, card, remotes: () => list, field,
    dots: () => list.map((g) => ({ x: g.x, z: g.z, color: g.color })),
    probe: () => ({ mode, round: cur, go, host: !!net.isHost, place: sim.S.place, racers: field.count(), f: myF, seat: seat(), table: standings().map((r) => [r.name, r.state, r.t]) }),
    get live() { return live }, get time() { return myF }, get holding() { return holding() }, get mode() { return mode }, get round() { return cur }, get out() { return out }, get seat() { return seat() },
  }
}

// ---------- вид: чужие машины ----------

// Имя над машиной: подложка, точка цвета места, текст. Видно сквозь холмы, чтобы найти друга на трассе.
function nameTag(L, name, color) {
  const THREE = L.THREE, cv = document.createElement('canvas')
  cv.width = 256; cv.height = 64
  const x = cv.getContext('2d'), font = (L.look && L.look.font) || 'system-ui, sans-serif'
  x.font = '700 32px ' + font
  const w = Math.min(248, x.measureText(name).width + 56), x0 = (256 - w) / 2
  x.fillStyle = 'rgba(10,12,22,.66)'
  x.beginPath()
  if (x.roundRect) x.roundRect(x0, 8, w, 48, 22); else x.rect(x0, 8, w, 48)
  x.fill()
  x.fillStyle = color
  x.beginPath(); x.arc(x0 + 24, 32, 10, 0, 7); x.fill()
  x.fillStyle = '#ffffff'; x.textBaseline = 'middle'
  x.fillText(name, x0 + 42, 33, w - 52)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, toneMapped: false }))
  s.scale.set(3.4, 0.85, 1)
  s.renderOrder = 20
  L.scene.add(s)
  return s
}

export function makeNetView(L, T, track) {
  const cars = new Map(), boat = T.track.surface === 'water'
  const look = (n) => ({ kind: T.vehicle.kind, color: seatColor(n), stripes: true, driver: T.vehicle.driver, model: T.vehicle.model, driverModel: T.vehicle.driverModel })
  const drop = (c) => { L.remove(c.o); L.remove(c.tag); if (c.tag.material.map) c.tag.material.map.dispose(); c.tag.material.dispose() }
  function sync(dt, list) {
    const seen = new Set()
    for (const g of list || []) {
      let c = cars.get(g.id)
      if (c && c.n !== g.n) { drop(c); cars.delete(g.id); c = null }
      if (!c) { c = { o: ride(L, look(g.n)), tag: nameTag(L, g.name, seatColor(g.n)), n: g.n, name: g.name, b: false }; cars.set(g.id, c) }
      if (c.name !== g.name) { L.remove(c.tag); c.tag.material.map.dispose(); c.tag.material.dispose(); c.tag = nameTag(L, g.name, seatColor(g.n)); c.name = g.name }
      seen.add(g.id)
      const o = c.o
      o.visible = true; c.tag.visible = true
      o.position.set(g.x, boat ? 0.05 : g.y, g.z)
      o.rotation.y = g.yaw
      const s = track.wrapS(g.p), q = track.at(s), slope = (track.heightAt(s + 1) - track.heightAt(s - 1)) / 2
      const along = -Math.sin(g.yaw) * q.tx - Math.cos(g.yaw) * q.tz, pitch = g.air ? 0 : Math.atan(slope * along)
      o.rotation.x += (pitch - o.rotation.x) * Math.min(1, dt * 10)
      if (o.userData.tick2) o.userData.tick2(dt, g.sp, g.st)
      c.tag.position.set(g.x, o.position.y + 3.1, g.z)
      c.tag.material.opacity = g.away ? 0.45 : 1
      if (g.b && !c.b && L.fx && L.fx.boost) L.fx.boost(o, 1.1, { sound: false })
      c.b = g.b
    }
    for (const [id, c] of cars) if (!seen.has(id) && c.o.visible) { c.o.visible = false; c.tag.visible = false }
  }
  function clear() { for (const c of cars.values()) drop(c); cars.clear() }
  return { sync, clear, cars }
}
