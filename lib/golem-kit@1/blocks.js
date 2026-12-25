/*
 * golem-kit@1/blocks.js: строительные блоки из отлаженных игр витрины (24.11.2026).
 *
 * Обычный скрипт после golem-kit.js, с mech.js или без него и в любом порядке с ним: кладёт в
 * Golem.mech (M) четыре детали.
 *   M.ally(o)   напарник под управлением игры: идёт за игроком и бьёт вместе с ним, а не за него
 *               (Neon Knuckles, железная-клетка/игра/js/partner.js, правка 24.11 про босса);
 *   M.waves(o)  волны по часам боя, у каждой свой босс (когда выходит, прочность, размер), последняя
 *               держится до гибели босса, потом эвакуация (Last Beacon, плацдарм/игра/js/logic/waves.js);
 *   M.guns(o)   оружие со своей перезарядкой: обойма, время, по патрону, отмена, смена ствола, сама при
 *               пустой обойме (Last Beacon guns.js, Xeno Purge weapons.js);
 *   M.anim(o)   кадры листа спрайтов: скорость, петля или один раз, события на кадре, отражение
 *               (Dockside Duel sprite-map.js, Neon Knuckles anim.js и sheets.js).
 * Это не механика жанра, а детали с настройками: что с ними делать, решает игра человека. Логика без
 * рендера и без случайности (один ввод даёт один итог: годится и для сети), у каждой state() для
 * Golem.test.state. 2D: x и y (y глубина или вниз), 3D: x и z. Звук шагов и перезарядки: foley.js.
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  const M = G.mech || (G.mech = {})
  if (M.guns && M.guns.v) return

  const num = (v, d) => (typeof v === 'number' && !isNaN(v) ? v : d)
  const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  // Свойства с геттерами переносятся как есть (Object.assign скопировал бы их значения на этот миг).
  const extend = (t, s) => Object.defineProperties(t, Object.getOwnPropertyDescriptors(s))
  // Подписчики событий: obj.on(name, fn), obj.off(name, fn); ошибка подписчика не роняет игру.
  function events(obj) {
    const ls = {}
    obj.on = (name, fn) => { (ls[name] = ls[name] || []).push(fn); return obj }
    obj.off = (name, fn) => { ls[name] = (ls[name] || []).filter((f) => f !== fn); return obj }
    return (name, a, b) => {
      const list = ls[name]
      if (list) for (const fn of list.slice()) { try { fn(a, b) } catch (e) { if (root.console) root.console.error(e) } }
    }
  }

  // ---------- M.ally: напарник под управлением игры ----------

  // Правила (из партии Neon Knuckles, напарник.md П1-П7 и правка 24.11):
  // - цели нет: идёт за игроком (lag позади по его взгляду, aside вбок по глубине), ближе stop стоит;
  // - не цель: лежит или летит, дальше leash от игрока, «цель игрока» (в его захвате или перед ним
  //   ближе mine на его линии): напарник помогает, а не отбирает;
  // - порядок: тот, кто держит игрока (сразу), враг за спиной игрока ближе back, ближний к напарнику;
  //   взятую цель держит keep секунд, пока она годится;
  // - босс: привязка leash и «цель игрока» на него не действуют (его бьют вдвоём; без этой правки
  //   напарник у босса только ходил рядом), но пока есть свободная мелочь, босс не цель;
  // - замах и удар босса (swinging) напарник пережидает, в возврате бьёт; под угрозой (danger) уходит
  //   по глубине туда, где больше места;
  // - куда идти, решает раз в think секунд, кнопку жмёт раз в press секунд (не быстрее человека).
  M.ally = (o) => {
    o = o || {}
    const P = {
      lag: num(o.lag, 30), aside: num(o.aside, 12), stop: num(o.stop, 6), leash: num(o.leash, 90), mine: num(o.mine, 40),
      line: num(o.line, 6), back: num(o.back, 60), keep: num(o.keep, 1), think: Math.max(0.001, num(o.think, 0.05)),
      press: Math.max(0.001, num(o.press, 0.13)), reach: num(o.reach, 22), room: num(o.room, 10), zCost: num(o.zCost, 1),
      dmg: num(o.dmg, 0.75), finish: !!o.finish,
    }
    const range = Array.isArray(o.depth) ? o.depth : null
    const D = o.axis ? (p) => num(p[o.axis], 0) : (p) => (typeof p.z === 'number' ? p.z : num(p.y, 0))
    const key = (e) => (e == null ? null : e.id != null ? e.id : e.u != null ? e.u : e)
    const same = (a, b) => a != null && b != null && (a === b || key(a) === key(b))
    // Свои правила игры поверх полей врага: isBoss(e), canHit(e), grabs(e, lead), swinging(e), danger(e, me), owns(e, lead).
    const alive = (e) => !(e.dead || e.out || (typeof e.hp === 'number' && e.hp <= 0))
    const isBoss = o.isBoss || ((e) => !!e.boss)
    const canHit = o.canHit || ((e) => !(e.down || e.held || e.hidden))
    const grabs = o.grabs || ((e, lead) => e.holds != null && same(e.holds, lead))
    const swinging = o.swinging || ((e) => !!e.busy)
    const danger = o.danger || ((e, me) => !!e.threat && Math.abs(D(e) - D(me)) <= P.line * 2 + P.room)
    const owns = o.owns || ((e, lead) => {
      if (same(lead.target, e) || same(lead.hold, e)) return true
      if (typeof lead.face !== 'number') return false
      const d = (e.x - lead.x) * lead.face
      return d > 0 && d <= P.mine && Math.abs(D(e) - D(lead)) <= P.line
    })
    const free = (e) => alive(e) && canHit(e)
    const far = (e, lead) => Math.hypot(e.x - lead.x, D(e) - D(lead))
    const minion = (e, lead) => !isBoss(e) && free(e) && far(e, lead) <= P.leash && !owns(e, lead)
    const fits = (e, lead, foes) => (isBoss(e) ? free(e) && !foes.some((q) => minion(q, lead)) : minion(e, lead))
    const cost = (a, e) => Math.abs(e.x - a.x) + Math.abs(D(e) - D(a)) * P.zCost
    const nearest = (list, a) => list.reduce((b, e) => (!b || cost(a, e) < cost(a, b) ? e : b), null)

    const S = { t: 0, thinkT: 0, pressT: 0, tkey: null, since: 0, pad: null, n: 0, mode: 'idle', side: true }
    const api = {}
    const emit = events(api)
    const idle = (mode) => ({ x: 0, y: 0, attack: false, special: false, n: 0, face: 0, target: null, mode })
    const quiet = (p) => Object.assign({}, p, { attack: false, special: false })

    // Вид сбоку (beat 'em up: x вдоль улицы, глубина z или y, взгляд face ±1) или сверху (3D, вид сверху):
    // view: 'side' | 'top', по умолчанию сбоку, если у игрока или напарника есть числовой face.
    const sideOf = (me, lead) => (o.view ? o.view === 'side' : typeof lead.face === 'number' || typeof me.face === 'number')
    function pick(me, lead, foes) {
      const grab = foes.find((e) => alive(e) && grabs(e, lead))
      if (grab) return grab
      const cur = S.tkey != null ? foes.find((e) => key(e) === S.tkey) : null
      if (cur && fits(cur, lead, foes) && S.t - S.since < P.keep) return cur
      const ok = foes.filter((e) => fits(e, lead, foes))
      const back = typeof lead.face === 'number' ? ok.filter((e) => (e.x - lead.x) * lead.face < 0 && Math.abs(e.x - lead.x) < P.back) : []
      return nearest(back, lead) || nearest(ok, me)
    }
    // Точка за игроком: сбоку позади по взгляду (lag) и вбок по глубине (aside, не влезает в depth: в другую
    // сторону); сверху на расстоянии lag от игрока со своей стороны.
    function follow(me, lead) {
      let tx, tz
      if (o.spot) { const s = o.spot(lead, me); tx = s.x; tz = typeof s.z === 'number' ? s.z : num(s.y, 0) }
      else if (S.side) {
        const f = typeof lead.face === 'number' ? lead.face : 0
        tz = D(lead) + P.aside
        if (range && tz > range[1]) tz = D(lead) - P.aside
        tx = lead.x - P.lag * f
      } else {
        const dx = me.x - lead.x, dz = D(me) - D(lead), d = Math.hypot(dx, dz) || 1
        tx = lead.x + (dx / d) * P.lag; tz = D(lead) + (dz / d) * P.lag
      }
      return steer(me, tx, tz, P.stop, 'follow')
    }
    function steer(me, tx, tz, stop, mode) {
      const p = idle(mode), dx = tx - me.x, dz = tz - D(me)
      if (Math.hypot(dx, dz) < stop) return p
      if (!S.side) {
        const d = Math.hypot(dx, dz) || 1
        p.x = dx / d; p.y = dz / d
      } else { p.x = Math.abs(dx) > 2 ? sign(dx) : 0; p.y = Math.abs(dz) > 2 ? sign(dz) : 0 }
      return p
    }
    // Уход от угрозы по глубине: туда, где до края поля больше места.
    function dodge(me, e) {
      const p = idle('dodge')
      const up = D(me) >= D(e) ? 1 : -1
      if (range) { const room = up > 0 ? range[1] - D(me) : D(me) - range[0]; p.y = up * (room >= P.room ? 1 : -1) }
      else p.y = up
      if (!S.side) { const d = Math.hypot(me.x - e.x, D(me) - D(e)) || 1; p.x = (me.x - e.x) / d; p.y = (D(me) - D(e)) / d }
      return p
    }
    function fight(me, t) {
      let p, near
      if (!S.side) {
        const dx = me.x - t.x, dz = D(me) - D(t), d = Math.hypot(dx, dz) || 1
        near = d <= P.reach + 4
        p = near ? idle('fight') : steer(me, t.x + (dx / d) * P.reach, D(t) + (dz / d) * P.reach, 2, 'fight')
      } else {
        const from = me.x <= t.x ? -1 : 1
        near = Math.abs(t.x - me.x) <= P.reach + 6 && Math.abs(D(t) - D(me)) <= P.line
        p = near ? idle('fight') : steer(me, t.x + from * P.reach, D(t), 2, 'fight')
      }
      p.mode = 'fight'
      p.face = sign(t.x - me.x) || 1
      p.attack = near && !(isBoss(t) && swinging(t))
      return p
    }
    function decide(me, lead, foes) {
      if (me.held) return Object.assign(idle('escape'), { special: true })
      const threat = foes.find((e) => alive(e) && isBoss(e) && danger(e, me)) || foes.find((e) => alive(e) && !isBoss(e) && e.threat && danger(e, me))
      if (threat) return dodge(me, threat)
      const t = pick(me, lead, foes)
      const was = S.tkey
      if (!t) { S.tkey = null; return follow(me, lead) }
      if (key(t) !== was) { S.tkey = key(t); S.since = S.t; S.n = 0; emit('target', t) }
      const p = fight(me, t)
      if (grabs(t, lead)) p.mode = 'rescue'
      p.target = t
      return p
    }
    return extend(api, {
      // pad: { x, y } как Golem.input.axis() (в 2D сбоку знаки, в 3D направление), attack (нажать удар в этом
      // кадре), special (вырваться из захвата), n (удар по этой цели подряд: игра сама решает, когда ногой),
      // face, target, mode: follow | fight | rescue | dodge | escape | idle.
      update(dt, w) {
        w = w || {}
        dt = Math.max(0, num(dt, 0))
        S.t += dt; S.thinkT -= dt; S.pressT -= dt
        const me = w.me, lead = w.lead, foes = (w.foes || []).filter(Boolean)
        if (!me || !lead || !alive(me)) { S.pad = idle('idle'); S.mode = 'idle'; S.tkey = null; return S.pad }
        S.side = sideOf(me, lead)
        const press = S.pressT <= 0, think = S.thinkT <= 0
        if (!press && !think && S.pad) return S.pad
        while (S.thinkT <= 0) S.thinkT += P.think
        if (press) while (S.pressT <= 0) S.pressT += P.press
        const p = decide(me, lead, foes)
        S.mode = p.mode
        S.pad = quiet(p)
        if (!press) return S.pad
        if (p.attack) { S.n++; p.n = S.n; emit('attack', p.target, S.n) }
        return p
      },
      // Урон напарника: ×dmg; босса не добивает (его здоровье от напарника не ниже 1), finish: true добивает.
      damage(n, foe) {
        let d = num(n, 0) * P.dmg
        if (!P.finish && foe && isBoss(foe) && typeof foe.hp === 'number') d = Math.min(d, Math.max(0, foe.hp - 1))
        return d
      },
      reset() { S.t = S.thinkT = S.pressT = 0; S.tkey = null; S.pad = null; S.n = 0; S.mode = 'idle' },
      get mode() { return S.mode },
      get target() { return S.tkey },
      opts: P,
      state: () => ({ mode: S.mode, target: S.tkey != null && typeof S.tkey !== 'object' ? S.tkey : S.tkey ? 1 : null, hits: S.n }),
    })
  }

  // ---------- M.waves: волны по часам боя, у каждой свой босс ----------

  // wave: { name, groups: [[секунда, вид, сколько, откуда], ...] или [{ at, kind, n, from }],
  //   boss: { at, hp, size, kind }, drop: секунда снабжения, hold: true (держится до гибели босса),
  //   loop: повтор групп волны hold, evac: true (после гибели босса финала эвакуация) }.
  // Правила Last Beacon: босс выходит точно по часам боя своей волны (ранний выход групп на него не
  // действует); волна не кончается, пока её босс не вышел или жив; волна hold повторяет группы раз в loop
  // секунд до гибели босса, раньше срока группы в ней не выходят, пока босс падает, новых нет; гибель
  // босса волны hold кончает уровень: эвакуация (evac) или сразу итог через clearWait.
  M.waves = (o) => {
    o = o || {}
    const P = {
      first: num(o.first, 2), rest: num(o.rest, 6), early: num(o.early, 2), max: num(o.max, 30), count: num(o.count, 1),
      bossHp: num(o.bossHp, 1), clearWait: num(o.clearWait, 2.5), restDrop: o.restDrop == null ? -1 : num(o.restDrop, -1),
    }
    const caps = o.caps || {}
    const ev = Object.assign({ land: 4, wait: 3, sweep: 0.3, from: 1 }, o.evac && typeof o.evac === 'object' ? o.evac : {})
    const group = (g) => (Array.isArray(g) ? { at: num(g[0], 0), kind: g[1], n: num(g[2], 1), from: g[3] } : { at: num(g.at, 0), kind: g.kind, n: num(g.n, num(g.count, 1)), from: g.from })
    const list = (o.waves || []).map((w, i) => {
      const groups = (w.groups || []).map(group)
      const times = [...new Set(groups.map((g) => g.at))].sort((a, b) => a - b)
      const boss = w.boss ? { at: num(w.boss.at, 0), hp: num(w.boss.hp, 1), size: num(w.boss.size, 1), kind: w.boss.kind || 'boss' } : null
      const last = times.length ? times[times.length - 1] : 0
      return { i, name: w.name || '', groups, times, boss, drop: w.drop == null ? -1 : num(w.drop, -1), hold: !!w.hold, loop: Math.max(1, num(w.loop, last + 10)), evac: !!w.evac }
    })
    // boss: 0 ещё не вышел, 1 в бою, 2 падает, 3 нет (погиб или у волны его нет).
    const S = { phase: 'wait', i: -1, t: P.first, g: 0, clear: 0, queue: [], boss: 3, bt: 0, hush: 0, dropped: true, loops: 0, landed: false, sweepAt: 0, won: false, spawned: 0, gk: 0 }
    const api = {}
    const emit = events(api)
    const wave = () => list[S.i] || null

    function startWave(i) {
      const w = list[i]
      Object.assign(S, { i, phase: 'wave', t: 0, g: 0, clear: 0, bt: 0, hush: 0, loops: 0, dropped: w.drop < 0, boss: w.boss ? 0 : 3 })
      emit('wave', { i, n: list.length, name: w.name, boss: !!w.boss, hold: w.hold, evac: w.evac })
    }
    function startRest() { Object.assign(S, { phase: 'rest', t: P.rest, dropped: P.restDrop < 0 }); emit('rest', { i: S.i, next: S.i + 1, time: P.rest }) }
    function win() { S.phase = 'done'; S.won = true; emit('win', { waves: list.length }) }
    function finishLevel() {
      S.queue = []
      if (wave() && wave().evac && o.evac !== false) { Object.assign(S, { phase: 'evac', t: 0, landed: false, sweepAt: ev.from }); emit('evac', { land: ev.land, wait: ev.wait }) }
      else { S.phase = 'clear'; S.t = 0; emit('clear', { i: S.i }) }
    }
    function endWave() {
      emit('waveDone', { i: S.i, n: list.length })
      if (S.i + 1 >= list.length) finishLevel()
      else startRest()
    }
    function spawnGroup(w, t) {
      const kinds = []
      for (const g of w.groups) {
        if (g.at !== t) continue
        const total = Math.max(1, Math.ceil(g.n * P.count))
        for (let k = 0; k < total; k++) {
          const from = Array.isArray(g.from) ? g.from[(k + S.gk) % g.from.length] : g.from
          S.queue.push({ kind: g.kind, from, k, wave: S.i, at: t })
        }
        kinds.push(g.kind)
      }
      S.gk++
      emit('group', { i: S.i, at: t, kinds })
    }
    // Очередь выходит, пока живых меньше max и вид не упёрся в свой предел caps; остальные ждут.
    function drain(alive) {
      if (!S.queue.length) return
      const by = alive && typeof alive === 'object' ? Object.assign({}, alive) : {}
      let n = typeof alive === 'number' ? alive : Object.keys(by).reduce((s, k) => s + num(by[k], 0), 0)
      const wait = []
      for (const q of S.queue) {
        const cap = caps[q.kind]
        if (n >= P.max || (cap != null && num(by[q.kind], 0) >= cap)) { wait.push(q); continue }
        n++; by[q.kind] = num(by[q.kind], 0) + 1; S.spawned++
        emit('spawn', q)
      }
      S.queue = wait
    }
    // Живых всего: число или { вид: сколько }.
    const sumAlive = (alive) => (typeof alive === 'number' ? alive : alive && typeof alive === 'object' ? Object.keys(alive).reduce((s, k) => s + num(alive[k], 0), 0) : 0)
    function stepWave(dt, alive) {
      const w = wave(), total = sumAlive(alive)
      S.bt += dt
      if (w.boss && S.boss === 0 && S.bt >= w.boss.at) {
        S.boss = 1
        emit('boss', { i: S.i, kind: w.boss.kind, hp: w.boss.hp * P.bossHp, size: w.boss.size, at: w.boss.at })
      }
      S.t += dt
      S.hush = Math.max(0, S.hush - dt)
      const empty = total <= 0 && !S.queue.length
      S.clear = empty ? S.clear + dt : 0
      if (w.hold && S.g >= w.times.length && S.t >= w.loop) { S.t -= w.loop; S.g = 0; S.loops++; S.dropped = w.drop < 0 }
      const early = !w.hold
      if (S.g < w.times.length && !(w.hold && S.boss === 2) && S.hush <= 0 && (S.t >= w.times[S.g] || (early && S.g > 0 && S.clear >= P.early))) {
        if (S.t < w.times[S.g]) S.t = w.times[S.g]
        spawnGroup(w, w.times[S.g])
        S.g++; S.clear = 0
      }
      drain(alive)
      if (!S.dropped && S.t >= w.drop) { S.dropped = true; emit('drop', { i: S.i, at: w.drop }) }
      if (w.hold) return
      if (S.g >= w.times.length && empty && S.clear > 0.5 && S.boss === 3) endWave()
    }
    function stepEvac(dt, alive) {
      S.t += dt
      const total = sumAlive(alive)
      // Поле к посадке чистое: «лучи» с from раз в sweep секунд, каждый снимает долю оставшихся.
      if (ev.sweep && total > 0 && S.t >= S.sweepAt && S.t < ev.land) {
        const beams = Math.max(1, Math.floor((ev.land - S.t) / ev.sweep) + 1)
        emit('sweep', { share: 1 / beams, n: Math.ceil(total / beams) })
        S.sweepAt = S.t + ev.sweep
      }
      if (!S.landed && S.t >= ev.land) { S.landed = true; emit('land', {}) }
      if (S.t >= ev.land + ev.wait) win()
    }
    extend(api, {
      // alive: сколько рядовых врагов живо (без босса), число или { вид: сколько } для caps.
      update(dt, alive) {
        dt = Math.max(0, num(dt, 0))
        if (S.phase === 'done' || !list.length) return api.state()
        if (S.phase === 'evac') { stepEvac(dt, alive); return api.state() }
        if (S.phase === 'clear') { S.t += dt; if (S.t >= P.clearWait) win(); return api.state() }
        if (S.phase === 'wait' || S.phase === 'rest') {
          S.t -= dt
          if (S.phase === 'rest' && !S.dropped && S.t <= P.rest - P.restDrop) { S.dropped = true; emit('drop', { i: S.i, rest: true }) }
          if (S.t > 0) return api.state()
          startWave(S.i + 1)
        }
        stepWave(dt, alive)
        return api.state()
      },
      // Босс начал падать (новых групп волны hold нет) и погиб (волна может кончиться, у hold кончается уровень).
      bossFall() { if (S.boss === 1) { S.boss = 2; const w = wave(); if (w && w.hold) S.queue = [] } },
      bossDead() {
        if (S.phase !== 'wave' || S.boss === 3 || S.boss === 0) return
        S.boss = 3
        emit('bossDead', { i: S.i })
        if (wave().hold) finishLevel()
      },
      // Пауза новых групп на sec секунд (смена фазы босса).
      hush(sec) { S.hush = Math.max(S.hush, num(sec, 0)) },
      reset() { Object.assign(S, { phase: 'wait', i: -1, t: P.first, g: 0, clear: 0, queue: [], boss: 3, bt: 0, hush: 0, dropped: true, loops: 0, landed: false, won: false, spawned: 0, gk: 0 }) },
      get phase() { return S.phase },
      get wave() { return S.i },
      get won() { return S.won },
      get waiting() { return S.queue.length },
      list,
      state() {
        const w = wave()
        const next = S.phase === 'wave' && w && S.g < w.times.length ? Math.max(0, w.times[S.g] - S.t) : S.phase === 'rest' || S.phase === 'wait' ? Math.max(0, S.t) : 0
        return {
          // t: часы групп (ранний выход их двигает), clock: часы боя волны (по ним выходит босс).
          phase: S.phase, wave: S.i + 1, waves: list.length, t: Math.round(S.t * 100) / 100, clock: Math.round(S.bt * 100) / 100, next: Math.round(next * 100) / 100,
          boss: ['wait', 'alive', 'falling', 'none'][S.boss], bossAt: w && w.boss ? w.boss.at : null, queue: S.queue.length,
          loops: S.loops, spawned: S.spawned, won: S.won,
        }
      },
    })
    return api
  }

  // ---------- M.guns: оружие со своей перезарядкой ----------

  // guns: { имя: { mag, reserve (Infinity: без счёта), max (предел запаса), rate (выстрелов в секунду) или
  //   every (секунд между ними), reload (секунды на полную обойму), each (по патрону: секунд на каждый),
  //   auto (true: очередь, пока зажато; false: выстрел на нажатие), cut (огонь прерывает перезарядку:
  //   у each по умолчанию да), have (false: ещё не выдано), sound } }.
  // Темп по часам: остаток шага переносится, средний темп точный при любой частоте кадров, простой не копит
  // выстрелы. Пустая обойма перезаряжается сама; патронов нет совсем: в руки идёт ствол с патронами.
  M.guns = (o) => {
    o = o || {}
    const defs = {}
    const names = Object.keys(o.guns || {})
    for (const k of names) {
      const d = o.guns[k] || {}
      const mag = Math.max(1, Math.round(num(d.mag, 1)))
      defs[k] = Object.assign({}, d, {
        name: k, mag, reserve: d.reserve === undefined ? Infinity : num(d.reserve, 0), max: d.max === undefined ? Infinity : num(d.max, Infinity),
        rate: d.rate ? num(d.rate, 5) : d.every ? 1 / num(d.every, 0.2) : 5, reload: Math.max(0, num(d.reload, 1.5)), each: Math.max(0, num(d.each, 0)),
        auto: d.auto !== false, cut: d.cut === undefined ? !!d.each : !!d.cut,
      })
    }
    const S = { cur: null, ammo: {}, have: {}, cool: 0, reload: 0, rTotal: 0, rLeft: 0, eachT: 0, swap: 0, dry: 0, prev: false, shots: 0 }
    for (const k of names) { S.ammo[k] = { mag: num(o.guns[k].loaded, defs[k].mag), res: defs[k].reserve }; S.have[k] = o.guns[k].have !== false }
    S.cur = names.includes(o.start) && S.have[o.start] ? o.start : names.find((k) => S.have[k]) || names[0] || null
    const swapTime = num(o.swap, 0.35), autoReload = o.auto !== false, fallback = o.fallback !== false
    const api = {}
    const emit = events(api)
    const ammoOf = (k) => S.ammo[k]
    const usable = (k) => S.have[k] && (S.ammo[k].mag > 0 || S.ammo[k].res > 0)
    // Длина перезарядки: у ствола по патрону (each) она растёт с числом патронов n; полная обойма это reload.
    const timeOf = (d, n) => (d.each ? Math.max(0, d.reload - d.each * d.mag) + d.each * n : d.reload)
    function start(why) {
      const k = S.cur, d = defs[k], a = k && ammoOf(k)
      if (!a || S.reload > 0 || S.swap > 0 || a.mag >= d.mag || a.res <= 0) return false
      const n = Math.min(d.mag - a.mag, a.res)
      S.rTotal = S.reload = timeOf(d, n); S.rLeft = n
      S.eachT = d.each ? Math.max(0, d.reload - d.each * d.mag) + d.each : 0
      emit('reload', { name: k, time: S.rTotal, n, had: a.mag, why: why || 'key', sound: d.sound })
      // reload: 0 (и each: 0): обойма полна сразу, иначе пустая обойма звала бы перезарядку каждый кадр.
      if (S.reload <= 0) { if (d.each) take(a, n); S.reload = 1; finish() }
      return true
    }
    function take(a, n) { const t = Math.min(n, a.res); a.mag += t; if (a.res !== Infinity) a.res -= t; return t }
    function finish() {
      const k = S.cur, d = defs[k], a = ammoOf(k)
      if (!d.each) take(a, d.mag - a.mag)
      S.reload = 0; S.rLeft = 0
      emit('reloaded', { name: k, mag: a.mag })
    }
    function cancel(why) {
      if (S.reload <= 0) return false
      const k = S.cur
      S.reload = 0; S.rLeft = 0
      emit('cancel', { name: k, why: why || 'cancel', mag: ammoOf(k).mag })
      return true
    }
    function select(k, auto) {
      if (!defs[k] || !S.have[k] || k === S.cur) return false
      cancel('swap')
      S.cur = k; S.swap = swapTime; S.cool = Math.max(0, S.cool)
      emit('swap', { name: k, auto: !!auto })
      return true
    }
    function cycle(dir) {
      const n = names.length
      const i0 = names.indexOf(S.cur)
      for (let s = 1; s < n; s++) { const k = names[(i0 + dir * s + n * s) % n]; if (usable(k)) return select(k) }
      emit('empty', { name: S.cur, why: 'none' })
      return false
    }
    // Патронов у ствола нет совсем: сначала ствол с бесконечным запасом, иначе любой с патронами.
    function spare() {
      const ok = names.filter((k) => k !== S.cur && usable(k))
      return ok.find((k) => ammoOf(k).res === Infinity) || ok[0] || null
    }
    extend(api, {
      // inp: { fire (зажат), reload (нажат), next (1 или −1), slot (номер или имя) }. Возвращает выстрелы этого кадра.
      update(dt, inp) {
        inp = inp || {}
        dt = Math.max(0, num(dt, 0))
        const fireNow = !!inp.fire, edge = fireNow && !S.prev
        S.prev = fireNow
        S.cool = Math.max(-dt, S.cool - dt)
        S.dry = Math.max(0, S.dry - dt)
        if (!S.cur) return 0
        if (inp.slot != null) select(typeof inp.slot === 'number' ? names[inp.slot] : inp.slot)
        else if (inp.next) cycle(sign(inp.next))
        let d = defs[S.cur], a = ammoOf(S.cur)
        if (S.swap > 0) { S.swap -= dt; if (S.swap > 0) return 0; S.swap = 0 }
        if (S.reload > 0) {
          if (fireNow && a.mag > 0 && d.cut) cancel('fire')
          else {
            S.reload -= dt
            if (d.each) {
              S.eachT -= dt
              while (S.eachT <= 1e-9 && S.rLeft > 0) {
                take(a, 1); S.rLeft--
                emit('shell', { name: S.cur, mag: a.mag, left: S.rLeft })
                S.eachT += d.each
              }
              if (S.rLeft <= 0 || a.res <= 0) finish()
            } else if (S.reload <= 1e-9) finish()
            if (S.reload > 0) return 0
          }
        }
        if (inp.reload) start('key')
        if (S.reload > 0) return 0
        if (a.mag <= 0) {
          if (autoReload && start('auto')) return 0
          if (a.res <= 0 && fallback) {
            const k = spare()
            if (k && select(k, true)) return 0
          }
          if (fireNow && S.dry <= 0) { S.dry = 0.4; emit('empty', { name: S.cur, why: 'dry' }) }
          return 0
        }
        let shots = 0
        const want = d.auto ? fireNow : edge
        if (want) {
          while (S.cool <= 1e-9 && a.mag > 0 && (d.auto || shots === 0)) {
            a.mag--; S.cool += 1 / d.rate; shots++; S.shots++
            emit('shot', { name: S.cur, mag: a.mag, n: S.shots })
          }
        }
        if (a.mag <= 0 && a.res > 0 && autoReload) start('auto')
        return shots
      },
      reload: () => start('key'),
      cancel: () => cancel('cancel'),
      select: (k) => select(typeof k === 'number' ? names[k] : k),
      next: (dir) => cycle(sign(num(dir, 1)) || 1),
      // Патроны в запас (подбор): сколько взяли с учётом max.
      add(k, n) {
        const d = defs[k], a = d && ammoOf(k)
        if (!a || a.res === Infinity) return 0
        const got = Math.max(0, Math.min(num(n, 0), d.max - a.res - a.mag))
        a.res += got
        return got
      },
      // Выдать ствол: новый сразу в руки с полной обоймой и своим запасом, уже выданный даёт патроны.
      give(k) {
        const d = defs[k]
        if (!d) return 0
        // Уже выдан: патроны в запас; у бесконечного запаса подбор просто наполняет обойму.
        if (S.have[k] && ammoOf(k).res === Infinity) { const a = ammoOf(k), got = d.mag - a.mag; a.mag = d.mag; return got }
        if (S.have[k]) return api.add(k, d.mag + d.reserve)
        S.have[k] = true; S.ammo[k] = { mag: d.mag, res: d.reserve }
        select(k, true)
        return d.mag
      },
      get cur() { return S.cur },
      get def() { return defs[S.cur] || null },
      get mag() { return S.cur ? ammoOf(S.cur).mag : 0 },
      get reserve() { return S.cur ? ammoOf(S.cur).res : 0 },
      // Доля перезарядки 0..1 или −1, если её нет.
      get reloading() { return S.reload > 0 && S.rTotal > 0 ? clamp(1 - S.reload / S.rTotal, 0, 1) : -1 },
      // Сколько перезарядки осталось 0..1 (0: её нет): прямо в Golem.touch set(action, { cooldown }).
      get cooldown() { return S.reload > 0 && S.rTotal > 0 ? clamp(S.reload / S.rTotal, 0, 1) : 0 },
      get swapping() { return S.swap > 0 },
      get ready() { return !!S.cur && S.swap <= 0 && S.reload <= 0 && S.cool <= 1e-9 && ammoOf(S.cur).mag > 0 },
      get list() { return names.filter((k) => S.have[k]) },
      ammo: (k) => (S.ammo[k] ? { mag: S.ammo[k].mag, reserve: S.ammo[k].res } : null),
      time: (k, n) => (defs[k] ? timeOf(defs[k], num(n, defs[k].mag)) : 0),
      defs,
      state: () => {
        const a = S.cur ? ammoOf(S.cur) : { mag: 0, res: 0 }
        return { gun: S.cur, mag: a.mag, reserve: a.res === Infinity ? -1 : a.res, reloading: Math.round(api.reloading * 100) / 100, swapping: S.swap > 0, shots: S.shots }
      },
    })
    return api
  }
  M.guns.v = 1

  // ---------- M.anim: кадры листа спрайтов ----------

  // Лист сеткой: frameW, frameH, cols (rows для 3D), у действия row (и col) или start; полосы (strips: true или
  // описание набора без сетки): у действия своя картинка strip (по умолчанию имя действия), кадры слева направо.
  // Действие: frames (число или список номеров, номер можно повторить: [1, 1, 2]), fps или time (вся длина) или
  // durs (секунды каждого кадра), once (или loop: false: стоит на последнем кадре), then (следующее после
  // конца), on: { номер в списке: 'событие' } (и hit: k как в описании L.fighter: событие 'hit' на кадре k).
  // anchor: [x, y] точка ног в кадре: draw ставит её в (x, y); facing: −1, если кадры смотрят влево.
  M.anim = (o) => {
    o = o || {}
    const fw = Math.max(1, num(o.frameW, num(o.w, 32))), fh = Math.max(1, num(o.frameH, num(o.h, 32)))
    const anchor = Array.isArray(o.anchor) ? o.anchor : [fw / 2, fh]
    const facing = o.facing === 'left' || o.facing === -1 ? -1 : 1
    const src = o.actions || {}
    const grid = !o.strips && (num(o.cols, 1) > 1 || !!o.sheet || Object.keys(src).some((k) => src[k] && (src[k].row != null || src[k].start != null || src[k].col != null)))
    const cols = Math.max(1, num(o.cols, 1)), rows = Math.max(1, num(o.rows, 1))
    const acts = {}
    for (const k of Object.keys(src)) {
      const a = src[k] || {}
      const base = a.start != null ? num(a.start, 0) : a.row != null ? num(a.row, 0) * cols + num(a.col, 0) : 0
      const frames = Array.isArray(a.frames) ? a.frames.map((f) => num(f, 0)) : Array.from({ length: Math.max(1, num(a.frames, 1)) }, (_, i) => base + i)
      const n = frames.length
      const per = a.time ? num(a.time, 1) / n : 1 / Math.max(0.001, num(a.fps, num(o.fps, 10)))
      const durs = Array.isArray(a.durs) ? frames.map((_, i) => Math.max(0.001, num(a.durs[i], per))) : frames.map(() => per)
      const on = Object.assign({}, a.on || {})
      if (a.hit != null && on[a.hit] == null) on[a.hit] = 'hit'
      acts[k] = { name: k, frames, durs, once: !!a.once || a.loop === false, then: a.then || null, on, strip: a.strip || k, flip: !!a.flip }
    }
    const first = o.start && acts[o.start] ? o.start : Object.keys(acts)[0] || null
    const S = { name: first, i: 0, t: 0, done: false, speed: 1, face: 1 }
    const api = {}
    const emit = events(api)
    const act = () => acts[S.name]
    function enter(i) {
      const a = act()
      S.i = i
      emit('frame', a.name, i)
      if (a.on[i] != null) emit(a.on[i], a.name, i)
    }
    function play(name, opt) {
      opt = opt || {}
      if (!acts[name]) return api
      if (opt.speed != null) S.speed = Math.max(0, num(opt.speed, 1))
      // То же действие не начинается заново (зов каждый кадр по состоянию героя), restart: true начинает.
      if (name === S.name && !opt.restart) return api
      S.name = name; S.t = 0; S.done = false
      enter(0)
      return api
    }
    function update(dt) {
      const a = act()
      if (!a || S.done) return api
      S.t += Math.max(0, num(dt, 0)) * S.speed
      let guard = 0
      while (S.t >= a.durs[S.i] && guard++ < 256) {
        S.t -= a.durs[S.i]
        if (S.i + 1 < a.frames.length) { enter(S.i + 1); continue }
        if (a.once) {
          S.done = true; S.t = 0
          emit('end', a.name)
          if (a.then && acts[a.then] && act() === a) play(a.then, { restart: true })
          break
        }
        emit('loop', a.name)
        enter(0)
      }
      return api
    }
    // Кадр по доле действия 0..1 без времени (замах, удар, возврат от механики; сеть: одна доля, один кадр).
    function seek(name, u) {
      if (!acts[name]) return api
      const a = acts[name], n = a.frames.length
      S.name = name; S.t = 0; S.done = false
      S.i = Math.min(n - 1, Math.max(0, Math.floor(num(u, 0) * n)))
      return api
    }
    let scratch = null
    function cell(img, sx, sy, white) {
      if (!white) return [img, sx, sy]
      const doc = root.document
      if (!doc) return [img, sx, sy]
      scratch = scratch || doc.createElement('canvas')
      if (scratch.width !== fw || scratch.height !== fh) { scratch.width = fw; scratch.height = fh }
      const c = scratch.getContext('2d')
      c.globalCompositeOperation = 'copy'
      c.drawImage(img, sx, sy, fw, fh, 0, 0, fw, fh)
      c.globalCompositeOperation = 'source-in'
      c.fillStyle = typeof white === 'string' ? white : '#ffffff'
      c.fillRect(0, 0, fw, fh)
      c.globalCompositeOperation = 'source-over'
      return [scratch, 0, 0]
    }
    extend(api, {
      play, update, seek,
      // Холст 2D: точка ног в (x, y), face −1 отражает на месте (без второй картинки), scale, white (вспышка
      // цветом), alpha. img: картинка листа или { полоса: картинка }.
      draw(ctx, img, x, y, opt) {
        opt = opt || {}
        const r = api.rect
        const pic = img && !img.width && !img.naturalWidth && typeof img === 'object' ? img[r.strip] : img
        if (!ctx || !pic) return false
        const s = num(opt.scale, 1)
        const face = opt.face != null ? opt.face : S.face
        const flip = face * facing * (act() && act().flip ? -1 : 1) < 0
        const [p, sx, sy] = cell(pic, r.sx, r.sy, opt.white)
        ctx.save()
        if (opt.alpha != null) ctx.globalAlpha *= num(opt.alpha, 1)
        if (opt.smooth === false) ctx.imageSmoothingEnabled = false
        ctx.translate(Math.round(x), Math.round(y))
        if (flip) ctx.scale(-1, 1)
        ctx.drawImage(p, sx, sy, fw, fh, -anchor[0] * s, -anchor[1] * s, fw * s, fh * s)
        ctx.restore()
        return true
      },
      set face(v) { S.face = v < 0 ? -1 : 1 },
      get face() { return S.face },
      get name() { return S.name },
      get index() { return S.i },
      get count() { return act() ? act().frames.length : 0 },
      get done() { return S.done },
      get frame() { return act() ? act().frames[S.i] : 0 },
      get strip() { return act() ? act().strip : null },
      get flip() { return S.face * facing * (act() && act().flip ? -1 : 1) < 0 },
      // Прямоугольник кадра в картинке: drawImage(img, sx, sy, sw, sh, ...), у полос и strip.
      get rect() {
        const f = api.frame
        return grid ? { sx: (f % cols) * fw, sy: Math.floor(f / cols) * fh, sw: fw, sh: fh, strip: null } : { sx: f * fw, sy: 0, sw: fw, sh: fh, strip: api.strip }
      },
      // three.js: tex.repeat.set(uv.w, uv.h); tex.offset.set(uv.u, uv.v) (отражение: w меньше нуля). У полос
      // cols это число кадров полосы.
      get uv() {
        const f = api.frame
        const c = grid ? cols : Math.max(1, num(o.stripCols, act() ? Math.max.apply(null, act().frames) + 1 : 1))
        const r = grid ? rows : 1
        const col = grid ? f % cols : f, row = grid ? Math.floor(f / cols) : 0
        const w = 1 / c, h = 1 / r
        const u = col * w, v = 1 - (row + 1) * h
        return api.flip ? { u: u + w, v, w: -w, h } : { u, v, w, h }
      },
      // Phaser: setOrigin(...a.origin).
      get origin() { return [anchor[0] / fw, anchor[1] / fh] },
      get speed() { return S.speed },
      set speed(v) { S.speed = Math.max(0, num(v, 1)) },
      has: (name) => !!acts[name],
      actions: acts,
      size: { w: fw, h: fh, anchor },
      state: () => ({ action: S.name, frame: api.frame, index: S.i, done: S.done, flip: api.flip }),
    })
    if (first) enter(0)
    return api
  }
  // Номер в списке кадров действия на время t (чистая функция, без состояния): { frames, fps, once }.
  M.anim.at = (a, t) => {
    const n = Array.isArray(a.frames) ? a.frames.length : Math.max(1, num(a.frames, 1))
    const per = a.time ? num(a.time, 1) / n : 1 / Math.max(0.001, num(a.fps, 10))
    const k = Math.floor(Math.max(0, num(t, 0)) / per + 1e-9)
    return a.once || a.loop === false ? Math.min(n - 1, k) : k % n
  }
})(typeof window !== 'undefined' ? window : this)
