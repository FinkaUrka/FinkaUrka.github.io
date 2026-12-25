/*
 * genre-tanks2d-sim.js: игра движка «танки сверху» (genre-tanks2d.js) без DOM и Phaser: тесты и бот гоняют её на node.
 *
 * Мир в клетках арены (genre-tanks2d-map.js), x вправо, y вниз. Танк: корпус едет по направлению ввода (разворот на
 * месте, задний ход, если нажал назад), башня поворачивается отдельно: к мыши, а без мыши сама к врагу в секторе
 * впереди корпуса (так играют вдвоём на клавиатуре и с телефона). Снаряды бьют кирпич (у клетки прочность), сталь держит
 * обычный снаряд (бронебой ломает, рикошет по теме), снаряды гасят друг друга. Враги волнами из своих точек, ИИ с
 * укрытиями (genre-tanks2d-ai.js); штабы (оборона и штурм); подборы (ремонт, щит, скорострел, бронебой, турбо); жизни и
 * возрождение; дуэль один на один; туман войны: что видят свои (vis: 2 видно, 1 разведано). События шага { type, ... }:
 * shot hit kill wall ricochet clash pickup spawn wave waveClear boss hq hqDown respawn lifeLost won over.
 *
 *   const sim = createSim(T, stage, { seed })   sim.step(dt, [inp1, inp2])   inp: { mx, my, fire, aim }   sim.S  sim.snapshot()
 */
import { makeMap, rng, EMPTY, BRICK, STEEL, WATER, BUSH, HQ } from './genre-tanks2d-map.js'
import { stageGoal, kindName } from './genre-tanks2d-theme.js'
import { makeAI } from './genre-tanks2d-ai.js'

// Виды танков: прочность, скорость (клеток в секунду), перезарядка, урон, размер, очки.
export const KIND = {
  player: { hp: 5, speed: 2.8, turn: 3.8, reload: 0.6, dmg: 1, shell: 11, size: 1, score: 0 },
  light: { hp: 1, speed: 3, turn: 4, reload: 1.5, dmg: 1, shell: 7.5, size: 0.86, score: 100 },
  medium: { hp: 2, speed: 2.3, turn: 3.2, reload: 1.65, dmg: 1, shell: 7.5, size: 1, score: 200 },
  heavy: { hp: 4, speed: 1.6, turn: 2.4, reload: 2, dmg: 2, shell: 7, size: 1.12, score: 300 },
  boss: { hp: 10, speed: 1.35, turn: 2, reload: 1.6, dmg: 1, shell: 7.5, size: 1.3, score: 1000 },
}
const DIFF = { easy: { reload: 1.5, speed: 0.9, aim: 0.2, react: 1.1 }, normal: { reload: 1.15, speed: 1, aim: 0.2, react: 0.8 }, hard: { reload: 0.9, speed: 1.08, aim: 0.06, react: 0.4 } }
export const FX_TIME = { shield: 6, rapid: 10, power: 10, speed: 8 }
const R0 = 0.36
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d }
// Точка штаба 2 на 2, ближняя к (x, y): в неё целятся и до неё смотрят (клетки штаба сами закрывают обзор).
export const hqAim = (H, x, y) => ({ x: clamp(x, H.cx + 0.1, H.cx + 1.9), y: clamp(y, H.cy + 0.1, H.cy + 1.9) })
const turnTo = (a, b, step) => { const d = angDiff(b, a); return Math.abs(d) <= step ? b : a + Math.sign(d) * step }

export function createSim(T, stage = 0, o = {}) {
  const seed = (o.seed || T.seed || 7) + (o.round || 0) * 17
  const R = rng(seed * 131 + stage * 977)
  const M = makeMap(T, { seed: seed + (o.round || 0) * 5, stage })
  const goal = stageGoal(T, stage), D = DIFF[T.difficulty] || DIFF.normal
  const duel = T.mode === 'duel'
  let uid = 1
  const S = {
    M, t: 0, tanks: [], shells: [], picks: [], over: false, won: false, why: '', winner: -1, score: 0, kills: 0, stage, goal,
    wave: 0, waves: goal.waves || 0, queue: [], spawnT: 1.5, waveT: 0, nextPick: 9 + R() * 6, vis: new Uint8Array(M.w * M.h), visT: 0,
    hq: { me: null, foe: null }, boss: null, spawned: 0,
  }
  const evs = []
  const ev = (e) => { evs.push(e) }
  for (const side of ['me', 'foe']) {
    const h = M.hq[side]
    // Свой штаб крепче на поздних этапах: к нему идёт больше врагов (баланс 04.12).
    if (h) { const max = side === 'me' ? 10 + stage * 4 : goal.hq; S.hq[side] = { side, x: h[0] + 1, y: h[1] + 1, cx: h[0], cy: h[1], hp: max, max, team: side === 'me' ? 0 : 1 } }
  }

  // ---------- танки ----------
  function makeTank(team, kind, x, y, extra) {
    const st = KIND[kind === 'rival' ? 'player' : kind] || KIND.medium
    const ai = team === 1 || (extra && extra.ai)
    const k = { reload: st.reload * (ai ? D.reload : 1), speed: st.speed * (ai ? D.speed : 1) }
    const t = {
      id: uid++, team, kind, pid: -1, name: kindName(kind, T.lang), color: T.enemies.color, x, y, hull: team === 0 ? -Math.PI / 2 : Math.PI / 2, tur: 0, v: 0,
      hp: st.hp, max: st.hp, cd: 0.6, alive: true, r: R0 * st.size, size: st.size, st, reload: k.reload, speed: k.speed, dmg: st.dmg, fx: { shield: 0, rapid: 0, power: 0, speed: 0 },
      inv: 0, track: 0, lives: 1, respawn: 0, lock: null, aimed: false, seenT: 0, flashT: 0, ai: null, hitT: 0, moving: false,
      ...extra,
    }
    if (duel && team === 1 && kind !== 'rival') t.hull = -Math.PI / 2
    t.tur = t.hull
    S.tanks.push(t)
    return t
  }
  const players = []
  function addPlayer(pid) {
    const tt = pid === 0 ? T.tank : T.tank2
    const sp = pid === 0 ? M.spawn.me[0] : duel ? M.spawn.foe[0] : M.spawn.me[1]
    const team = duel && pid === 1 ? 1 : 0
    const t = makeTank(team, 'player', sp[0] + 0.5, sp[1] + 0.5, { pid, name: tt.name, color: tt.color, lives: tt.lives, hp: tt.hp, max: tt.hp, speed: KIND.player.speed * tt.speed, reload: KIND.player.reload / tt.reload, home: sp })
    if (duel && pid === 1) t.hull = t.tur = Math.PI / 2
    players.push(t)
    return t
  }
  addPlayer(0)
  if (T.players === 2 && !o.solo) addPlayer(1)
  // Дуэль одному: соперник-бот цвета второго танка.
  if (duel && players.length < 2) {
    const sp = M.spawn.foe[0], tt = T.tank2
    const t = makeTank(1, 'rival', sp[0] + 0.5, sp[1] + 0.5, { name: tt.name, color: tt.color, hp: tt.hp, max: tt.hp, speed: KIND.player.speed * tt.speed * D.speed, reload: KIND.player.reload / tt.reload * D.reload, home: sp })
    t.hull = t.tur = Math.PI / 2
  }
  const ai = makeAI({ S, M, T, D, los, see, path, players, R, hqAim })

  // ---------- волны ----------
  function kindsFor(n) {
    const ks = T.enemies.kinds, out = []
    // Поздние этапы длиннее (волн больше), но волна не толще и тяжёлых не намного больше (баланс 04.12).
    const count = T.enemies.count + Math.floor(n * 0.5)
    for (let i = 0; i < count; i++) {
      const w = ks.map((k) => (k === 'light' ? 3 - Math.min(2, n * 0.4) : k === 'medium' ? 2 + n * 0.2 : 0.4 + n * 0.3 + stage * 0.15))
      let r = R() * w.reduce((a, b) => a + b, 0), k = 0
      while (k < ks.length - 1 && (r -= w[k]) > 0) k++
      out.push(ks[k])
    }
    const lastWave = n === S.waves - 1
    // Босс вместо одного обычного танка последней волны: волна с боссом не толще прочих (баланс 04.12).
    if (T.enemies.boss && lastWave && (stage === T.stages - 1 || stage % 2 === 1 || T.mode === 'assault')) { if (out.length > 2) out.pop(); out.push('boss') }
    return out
  }
  function startWave(n) { S.wave = n + 1; S.queue = kindsFor(n); S.spawnT = 1.2; ev({ type: 'wave', n: S.wave, of: S.waves }) }
  const maxAlive = () => Math.min(6, 2 + Math.floor(stage / 3) + Math.floor(S.wave / 3) + (T.players === 2 ? 1 : 0))
  const foes = () => S.tanks.filter((t) => t.alive && t.team === 1 && t.pid < 0 && t.kind !== 'rival')
  function spawnFoe(kind) {
    const pts = M.spawn.foe.slice().sort(() => R() - 0.5)
    for (const p of pts) {
      const x = p[0] + 0.5, y = p[1] + 0.5
      if (S.tanks.some((t) => t.alive && Math.hypot(t.x - x, t.y - y) < 1.1)) continue
      const t = makeTank(1, kind, x, y, { inv: 1 })
      // Сложнее с этапом: тяжёлые крепче (средние нет, баланс 04.12).
      if (stage > 0 && kind === 'heavy') { t.max += Math.floor(stage / 2); t.hp = t.max }
      if (kind === 'boss') { t.max = t.hp = KIND.boss.hp + stage * 2; S.boss = t; ev({ type: 'boss', id: t.id, x, y }) }
      S.spawned++
      ev({ type: 'spawn', id: t.id, kind, x, y })
      return t
    }
    return null
  }
  if (!duel) {
    if (T.mode === 'assault') { S.waves = 0; S.queue = kindsFor(0); ev({ type: 'wave', n: 1, of: 0 }) } else startWave(0)
  }

  // ---------- клетки и видимость ----------
  // Видно ли от a до b: стены (кирпич, сталь, штаб) закрывают; клетки самих концов не в счёт.
  function los(ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), n = Math.ceil(d / 0.2)
    const ca = Math.floor(ax) + Math.floor(ay) * 1000, cb = Math.floor(bx) + Math.floor(by) * 1000
    for (let i = 1; i < n; i++) {
      const x = ax + (dx * i) / n, y = ay + (dy * i) / n, cx = Math.floor(x), cy = Math.floor(y), c = cx + cy * 1000
      if (c === ca || c === cb) continue
      if (M.blocksSight(cx, cy)) return false
    }
    return true
  }
  // Видит ли танк цель: дальность, стены, кусты (в кустах видно только вплотную или после выстрела).
  function see(a, b, range = 9) {
    const d = Math.hypot(b.x - a.x, b.y - a.y)
    if (d > range) return false
    if (b.team !== undefined && b.alive !== undefined && M.at(Math.floor(b.x), Math.floor(b.y)) === BUSH && d > 1.8 && b.flashT <= 0) return false
    return los(a.x, a.y, b.x, b.y)
  }
  function updateVis() {
    const V = S.vis, rad = T.fog.radius
    for (let i = 0; i < V.length; i++) if (V[i] === 2) V[i] = 1
    const eyes = S.tanks.filter((t) => t.alive && t.pid >= 0).map((t) => [t.x, t.y])
    if (S.hq.me) eyes.push([S.hq.me.x, S.hq.me.y])
    for (const [ex, ey] of eyes) {
      const x0 = Math.max(0, Math.floor(ex - rad)), x1 = Math.min(M.w - 1, Math.floor(ex + rad)), y0 = Math.max(0, Math.floor(ey - rad)), y1 = Math.min(M.h - 1, Math.floor(ey + rad))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * M.w + x
        if (V[i] === 2 || Math.hypot(x + 0.5 - ex, y + 0.5 - ey) > rad + 0.3) continue
        if (los(ex, ey, x + 0.5, y + 0.5)) V[i] = 2
      }
    }
  }
  // Видна ли точка своим (туман): без тумана всё видно.
  const visible = (x, y) => !T.fog.on || S.vis[Math.floor(y) * M.w + Math.floor(x)] === 2

  // Путь по клеткам (Дейкстра): кирпич дороже (его надо пробить), сталь, вода и штаб закрыты. -> [[x, y], ...] от from.
  function path(from, to, o2 = {}) {
    const W = M.w, N = W * M.h, dist = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1)
    const s = from[1] * W + from[0], g = to[1] * W + to[0]
    if (s < 0 || s >= N || g < 0 || g >= N) return null
    const heap = [[0, s]]
    dist[s] = 0
    while (heap.length) {
      let bi = 0
      for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[bi][0]) bi = i
      const [d, c] = heap[bi]
      heap[bi] = heap[heap.length - 1]; heap.pop()
      if (d > dist[c]) continue
      if (c === g) break
      const x = c % W, y = (c / W) | 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy
        if (a < 0 || b < 0 || a >= W || b >= M.h) continue
        const i = b * W + a, v = M.cells[i]
        if (i !== g && (v === STEEL || v === WATER || v === HQ)) continue
        const nd = d + (v === BRICK ? (o2.brick || 4) : 1)
        if (nd < dist[i]) { dist[i] = nd; prev[i] = c; heap.push([nd, i]) }
      }
      if (heap.length > 600) heap.sort((p, q) => p[0] - q[0]).splice(300)
    }
    if (dist[g] >= 1e9) return null
    const out = []
    for (let c = g; c >= 0; c = prev[c]) { out.push([c % W, (c / W) | 0]); if (c === s) break }
    return out.reverse()
  }

  // ---------- движение ----------
  const box = (x, y, r) => { const x0 = Math.floor(x - r), x1 = Math.floor(x + r - 1e-6), y0 = Math.floor(y - r), y1 = Math.floor(y + r - 1e-6); for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) if (M.solid(a, b)) return true; return false }
  // how: 'screen' (игрок по умолчанию: стрелка вверх = ехать вверх экрана, корпус плавно разворачивается туда, назад
  // не сдаёт, поэтому кнопка всегда значит одно и то же), 'tank' (тема drive: 'tank': вверх-вниз = вперёд-назад по
  // корпусу, влево-вправо = поворот корпуса), 'ai' (враги и боты: к цели, разворот больше ~110° задним ходом).
  function drive(t, mx, my, dt, how = 'ai') {
    const m = Math.min(1, Math.hypot(mx, my)), boost = t.fx.speed > 0
    let vt = 0
    if (how === 'tank') {
      if (Math.abs(mx) > 0.15) t.hull += Math.sign(mx) * Math.min(1, Math.abs(mx)) * t.st.turn * 0.8 * (boost ? 1.25 : 1) * dt
      t.hull = angDiff(t.hull, 0)
      if (Math.abs(my) > 0.15) vt = -my * t.speed * (boost ? 1.45 : 1) * (my > 0 ? 0.6 : 1)
    } else if (m > 0.15) {
      const screen = how === 'screen'
      let want = Math.atan2(my, mx), d = angDiff(want, t.hull)
      const rev = !screen && Math.abs(d) > 1.95
      if (rev) { want += Math.PI; d = angDiff(want, t.hull) }
      t.hull = turnTo(t.hull, want, t.st.turn * (screen ? 1.8 : 1) * (boost ? 1.25 : 1) * dt)
      const ad = Math.abs(angDiff(want, t.hull))
      const go = screen ? (ad < 0.35 ? 1 : ad < 1.4 ? 1 - (ad - 0.35) / 1.05 : 0) : ad < 0.7 ? 1 - ad / 1.1 : 0
      vt = go * m * t.speed * (boost ? 1.45 : 1) * (rev ? -0.75 : 1)
    }
    t.v += clamp(vt - t.v, -10 * dt, 10 * dt)
    t.moving = Math.abs(t.v) > 0.2 || m > 0.15
    if (Math.abs(t.v) < 0.01) return
    const dx = Math.cos(t.hull) * t.v * dt, dy = Math.sin(t.hull) * t.v * dt
    t.track += t.v * dt
    // По осям; упёрся у угла прохода: подталкиваем к середине клетки (въезд в коридор шириной в клетку).
    if (dx) {
      if (!box(t.x + dx, t.y, t.r)) t.x += dx
      else { const cy = Math.floor(t.y) + 0.5, off = cy - t.y; if (Math.abs(off) < 0.42 && !box(t.x + dx, cy, t.r)) t.y += clamp(off, -Math.abs(dx) * 1.2, Math.abs(dx) * 1.2) }
    }
    if (dy) {
      if (!box(t.x, t.y + dy, t.r)) t.y += dy
      else { const cx = Math.floor(t.x) + 0.5, off = cx - t.x; if (Math.abs(off) < 0.42 && !box(cx, t.y + dy, t.r)) t.x += clamp(off, -Math.abs(dy) * 1.2, Math.abs(dy) * 1.2) }
    }
    // Танки расталкиваются.
    for (const o2 of S.tanks) {
      if (o2 === t || !o2.alive) continue
      const ex = t.x - o2.x, ey = t.y - o2.y, d = Math.hypot(ex, ey), need = t.r + o2.r
      if (d >= need || d < 1e-4) continue
      const p = (need - d) / 2, nx = (ex / d) * p, ny = (ey / d) * p
      if (!box(t.x + nx, t.y + ny, t.r)) { t.x += nx; t.y += ny }
      if (!box(o2.x - nx, o2.y - ny, o2.r)) { o2.x -= nx; o2.y -= ny }
    }
  }
  // Цель башни без мыши: враг (или его штаб) в секторе впереди корпуса, видимый своим.
  function assist(t) {
    let best = null, bs = 1e9
    const cone = 1.15
    for (const o2 of S.tanks) {
      if (!o2.alive || o2.team === t.team || o2.inv > 0.6) continue
      if (T.fog.on && !visible(o2.x, o2.y) && t.pid >= 0) continue
      const d = Math.hypot(o2.x - t.x, o2.y - t.y), a = Math.atan2(o2.y - t.y, o2.x - t.x), off = Math.abs(angDiff(a, t.hull))
      // Враг вплотную (сзади или сбоку): башня разворачивается к нему сама, иначе без мыши его не достать (баланс 04.12).
      const close = d < 2.6
      if (d > 9 || (off > cone && !close) || !see(t, o2)) continue
      const s = d + Math.min(off, cone) * 4
      if (s < bs) { bs = s; best = { id: o2.id, a, x: o2.x, y: o2.y } }
    }
    const H = t.team === 0 ? S.hq.foe : S.hq.me
    if (H && H.hp > 0) {
      const q = hqAim(H, t.x, t.y), d = Math.hypot(q.x - t.x, q.y - t.y), a = Math.atan2(q.y - t.y, q.x - t.x), off = Math.abs(angDiff(a, t.hull))
      if (d < 8 && off < cone && d + off * 4 + 1 < bs && los(t.x, t.y, q.x, q.y)) best = { id: 'hq', a, x: q.x, y: q.y }
    }
    return best
  }
  function fire(t) {
    if (t.cd > 0 || !t.alive) return false
    const mine = S.shells.filter((s) => s.owner === t.id).length
    if (mine >= (t.fx.rapid > 0 ? 2 : 1) + (t.kind === 'boss' ? 1 : 0)) return false
    t.cd = t.reload * (t.fx.rapid > 0 ? 0.5 : 1)
    const heavy = t.fx.power > 0 || t.kind === 'boss'
    const shoot = (a) => {
      const len = 0.62 * t.size, x = t.x + Math.cos(a) * len, y = t.y + Math.sin(a) * len, sp = t.st.shell * (heavy ? 0.95 : 1)
      S.shells.push({ id: uid++, x: t.x + Math.cos(a) * 0.2, y: t.y + Math.sin(a) * 0.2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, team: t.team, owner: t.id, dmg: t.dmg + (t.fx.power > 0 ? 1 : 0), heavy, bounces: T.ricochet ? 2 : 0, bounced: false, life: 3, mx: x, my: y })
      ev({ type: 'shot', id: t.id, x, y, a, heavy, pid: t.pid })
    }
    shoot(t.tur)
    if (t.kind === 'boss') shoot(t.tur + 0.12)
    t.flashT = 1
    return true
  }

  // ---------- снаряды ----------
  function hurt(t, dmg, s) {
    if (!t.alive || t.inv > 0) return
    if (t.fx.shield > 0) { ev({ type: 'hit', id: t.id, x: t.x, y: t.y, dmg: 0, shield: true, a: s ? Math.atan2(s.vy, s.vx) : 0 }); return }
    t.hp = Math.max(0, t.hp - dmg); t.hitT = 0.25
    if (t.pid >= 0 && !duel) t.inv = 0.7
    ev({ type: 'hit', id: t.id, x: t.x, y: t.y, dmg, a: s ? Math.atan2(s.vy, s.vx) : 0, pid: t.pid })
    if (t.hp <= 0) kill(t, s)
  }
  function kill(t, s) {
    t.alive = false
    const by = s ? S.tanks.find((k) => k.id === s.owner) : null
    ev({ type: 'kill', id: t.id, kind: t.kind, x: t.x, y: t.y, team: t.team, pid: t.pid, by: by ? by.pid : -1, size: t.size })
    if (t.team === 1 && t.pid < 0 && t.kind !== 'rival') {
      S.kills++; S.score += t.st.score + stage * 20
      if (by && by.pid >= 0) by.kills = (by.kills || 0) + 1
      if ((t.kind === 'heavy' || t.kind === 'boss') && R() < 0.6) dropPick(t.x, t.y)
      if (t === S.boss) S.boss = null
    }
    if (t.pid >= 0 && !duel) {
      t.lives--
      ev({ type: 'lifeLost', pid: t.pid, left: t.lives })
      if (t.lives > 0) t.respawn = 2.2
    }
  }
  function hitCell(s, cx, cy) {
    const v = M.at(cx, cy), i = cy * M.w + cx, inside = M.inside(cx, cy)
    if (v === BRICK) {
      M.hp[i] = Math.max(0, M.hp[i] - (s.heavy ? 3 : s.dmg))
      const down = M.hp[i] <= 0
      if (down) M.cells[i] = EMPTY
      ev({ type: 'wall', kind: 'brick', cx, cy, x: s.x, y: s.y, down, hp: M.hp[i] })
      return 'stop'
    }
    if (v === HQ) {
      const H = [S.hq.me, S.hq.foe].find((h) => h && cx >= h.cx && cx <= h.cx + 1 && cy >= h.cy && cy <= h.cy + 1)
      if (H && H.hp > 0 && s.team !== H.team) {
        H.hp = Math.max(0, H.hp - s.dmg)
        ev({ type: 'hq', side: H.side, hp: H.hp, max: H.max, x: s.x, y: s.y })
        if (H.hp <= 0) { for (let j = 0; j < 2; j++) for (let k = 0; k < 2; k++) M.cells[(H.cy + j) * M.w + H.cx + k] = EMPTY; ev({ type: 'hqDown', side: H.side, x: H.x, y: H.y }) }
      } else ev({ type: 'wall', kind: 'steel', cx, cy, x: s.x, y: s.y, down: false })
      return 'stop'
    }
    if (v === STEEL) {
      if (inside && s.heavy) {
        M.hp[i] = Math.max(0, M.hp[i] - 2)
        const down = M.hp[i] <= 0
        if (down) M.cells[i] = EMPTY
        ev({ type: 'wall', kind: 'steel', cx, cy, x: s.x, y: s.y, down, hp: M.hp[i] })
        return 'stop'
      }
      if (s.bounces > 0) return 'bounce'
      ev({ type: 'wall', kind: 'steel', cx, cy, x: s.x, y: s.y, down: false })
      return 'stop'
    }
    return 'pass'
  }
  function moveShells(dt) {
    for (const s of S.shells) {
      if (s.dead) continue
      s.life -= dt
      if (s.life <= 0) { s.dead = true; continue }
      const n = Math.max(1, Math.ceil((Math.hypot(s.vx, s.vy) * dt) / 0.15))
      for (let k = 0; k < n && !s.dead; k++) {
        const px = s.x, py = s.y
        s.x += (s.vx * dt) / n; s.y += (s.vy * dt) / n
        const cx = Math.floor(s.x), cy = Math.floor(s.y)
        if (cx !== Math.floor(px) || cy !== Math.floor(py) || M.blocksShot(cx, cy)) {
          const r = hitCell(s, cx, cy)
          if (r === 'stop') { s.dead = true; break }
          if (r === 'bounce') {
            // Отражение по оси, через которую вошли в клетку.
            const fx = Math.floor(px) !== cx && !M.blocksShot(Math.floor(px), cy), fy = Math.floor(py) !== cy && !M.blocksShot(cx, Math.floor(py))
            if (fx || !fy) s.vx = -s.vx
            if (fy || !fx) s.vy = -s.vy
            s.x = px; s.y = py; s.bounces--; s.bounced = true
            ev({ type: 'ricochet', x: px, y: py, a: Math.atan2(s.vy, s.vx) })
            continue
          }
        }
        for (const t of S.tanks) {
          if (!t.alive || (t.id === s.owner && !s.bounced)) continue
          if (t.team === s.team && t.id !== s.owner) continue
          if (Math.hypot(t.x - s.x, t.y - s.y) < t.r + 0.08) { s.dead = true; hurt(t, s.dmg, s); break }
        }
      }
    }
    // Встречные снаряды гасят друг друга.
    for (let i = 0; i < S.shells.length; i++) {
      const a = S.shells[i]
      if (a.dead) continue
      for (let j = i + 1; j < S.shells.length; j++) {
        const b = S.shells[j]
        if (b.dead || a.team === b.team) continue
        if (Math.hypot(a.x - b.x, a.y - b.y) < 0.28) { a.dead = b.dead = true; ev({ type: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); break }
      }
    }
    S.shells = S.shells.filter((s) => !s.dead)
  }

  // ---------- подборы ----------
  function dropPick(x, y, kind) {
    const ks = T.pickups
    if (!ks.length || S.picks.length >= 3) return
    kind = kind || ks[Math.floor(R() * ks.length)]
    // Ремонт чаще, когда свои побиты.
    if (ks.includes('repair') && players.some((p) => p.alive && p.hp <= p.max / 2) && R() < 0.5) kind = 'repair'
    S.picks.push({ id: uid++, kind, x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5, life: 16 })
  }
  function feedPicks(dt) {
    S.picks = S.picks.filter((p) => (p.life -= dt) > 0)
    if ((S.nextPick -= dt) > 0) return
    S.nextPick = 11 + R() * 7
    for (let k = 0; k < 20; k++) {
      const x = Math.floor(R() * M.w), y = Math.floor(R() * M.h), v = M.at(x, y)
      if (v !== EMPTY || S.tanks.some((t) => t.alive && Math.hypot(t.x - x - 0.5, t.y - y - 0.5) < 1.5)) continue
      if (!path([Math.floor(players[0].x), Math.floor(players[0].y)], [x, y], { brick: 50 })) continue
      dropPick(x, y); break
    }
  }
  function takePicks() {
    for (const p of S.picks) {
      if (p.taken) continue
      const t = S.tanks.find((k) => k.alive && k.pid >= 0 && Math.hypot(k.x - p.x, k.y - p.y) < k.r + 0.32)
      if (!t) continue
      p.taken = true
      if (p.kind === 'repair') t.hp = Math.min(t.max, t.hp + Math.max(2, Math.ceil(t.max / 2)))
      else t.fx[p.kind] = FX_TIME[p.kind]
      S.score += 50
      ev({ type: 'pickup', kind: p.kind, id: p.id, pid: t.pid, x: p.x, y: p.y })
    }
    S.picks = S.picks.filter((p) => !p.taken)
  }

  function end(won, why, winner) {
    if (S.over) return
    S.over = true; S.won = won; S.why = why; S.winner = winner === undefined ? -1 : winner
    ev({ type: won ? 'won' : 'over', why, winner: S.winner })
  }

  // ---------- шаг ----------
  function step(dt, inputs = []) {
    if (S.over) return evs.splice(0)
    S.t += dt
    if ((S.visT -= dt) <= 0) { S.visT = 0.12; updateVis() }
    for (const t of S.tanks) {
      if (!t.alive) {
        if (t.respawn > 0 && (t.respawn -= dt) <= 0) {
          const sp = M.spawn.me.find((p) => !S.tanks.some((k) => k.alive && Math.hypot(k.x - p[0] - 0.5, k.y - p[1] - 0.5) < 1)) || t.home
          Object.assign(t, { alive: true, hp: t.max, x: sp[0] + 0.5, y: sp[1] + 0.5, hull: -Math.PI / 2, tur: -Math.PI / 2, v: 0, inv: 2, cd: 0.4, fx: { shield: 0, rapid: 0, power: 0, speed: 0 } })
          ev({ type: 'respawn', pid: t.pid, id: t.id, x: t.x, y: t.y })
        }
        continue
      }
      t.cd = Math.max(0, t.cd - dt); t.inv = Math.max(0, t.inv - dt); t.flashT = Math.max(0, t.flashT - dt); t.hitT = Math.max(0, t.hitT - dt)
      for (const k in t.fx) if (t.fx[k] > 0) t.fx[k] = Math.max(0, t.fx[k] - dt)
      let inp
      const human = t.pid >= 0 && !t.botDrive
      if (human) inp = inputs[t.pid] || {}
      else inp = ai.think(t, dt)
      drive(t, inp.mx || 0, inp.my || 0, dt, human ? (T.drive === 'tank' ? 'tank' : 'screen') : 'ai')
      // Башня: к мыши, иначе сама к врагу впереди корпуса, иначе по корпусу.
      let aim = typeof inp.aim === 'number' && isFinite(inp.aim) ? inp.aim : null
      if (aim === null && t.pid >= 0) { const a = assist(t); t.lock = a ? a.id : null; aim = a ? a.a : t.hull }
      else if (t.pid >= 0) t.lock = null
      if (aim === null) aim = t.hull
      t.tur = turnTo(t.tur, aim, (t.pid >= 0 ? 5 : t.st.turn * 1.1) * dt)
      t.aimed = Math.abs(angDiff(aim, t.tur)) < 0.1
      if (inp.fire) fire(t)
    }
    moveShells(dt)
    takePicks()
    if (!duel) feedPicks(dt)
    // Волны.
    if (!duel) {
      const alive = foes()
      if (S.queue.length && alive.length < maxAlive() && (S.spawnT -= dt) <= 0) { if (spawnFoe(S.queue[0])) S.queue.shift(); S.spawnT = Math.max(1.2, 2.8 - stage * 0.15) }
      if (T.mode === 'assault') { if (!S.queue.length && alive.length < 2 && (S.refillT = (S.refillT || 5) - dt) <= 0) { S.refillT = 6; S.wave++; S.queue = kindsFor(Math.min(6, S.wave)).slice(0, 2 + Math.floor(S.wave / 2)) } }
      else if (!S.queue.length && !alive.length && S.wave > 0 && !S.waveT) {
        S.score += 300 + stage * 100
        ev({ type: 'waveClear', n: S.wave })
        for (const p of players) if (p.alive) p.hp = Math.min(p.max, p.hp + 2)
        if (S.wave >= S.waves) end(true, 'waves')
        else S.waveT = 2.6
      }
      if (S.waveT && (S.waveT -= dt) <= 0) { S.waveT = 0; startWave(S.wave) }
    }
    // Итог.
    if (S.hq.me && S.hq.me.hp <= 0) end(false, 'base')
    if (S.hq.foe && S.hq.foe.hp <= 0) { S.score += 2000 + stage * 500; end(true, 'hq') }
    if (duel) {
      const a = S.tanks.filter((t) => t.team === 0 && t.alive).length, b = S.tanks.filter((t) => t.team === 1 && t.alive).length
      if (!a || !b) end(!!a, !a && !b ? 'draw' : 'duel', !a && !b ? -1 : a ? 0 : 1)
    } else if (players.every((p) => !p.alive && p.lives <= 0)) end(false, 'dead')
    return evs.splice(0)
  }
  const flush = () => evs.splice(0)

  return {
    S, T, M, step, flush, end, los, see, path, visible, players, fire, spawnFoe, dropPick, hurt, kill, startWave, assist,
    updateVis,
    snapshot() {
      const foesLeft = foes().length + S.queue.length
      return {
        players: players.map((p) => ({ pid: p.pid, name: p.name, color: p.color, hp: p.hp, max: p.max, lives: p.lives, alive: p.alive, fx: { ...p.fx }, reload: p.cd > 0 ? p.cd / (p.reload * (p.fx.rapid > 0 ? 0.5 : 1)) : 0, kills: p.kills || 0 })),
        rival: duel ? S.tanks.filter((t) => t.team === 1).map((t) => ({ name: t.name, hp: t.hp, max: t.max, alive: t.alive }))[0] : null,
        wave: S.wave, waves: S.waves, left: foesLeft, score: S.score, kills: S.kills, t: S.t,
        hq: S.hq.me ? { hp: S.hq.me.hp, max: S.hq.me.max } : null, foeHq: S.hq.foe ? { hp: S.hq.foe.hp, max: S.hq.foe.max } : null,
        boss: S.boss && S.boss.alive ? { hp: S.boss.hp, max: S.boss.max } : null, won: S.won, lost: S.over && !S.won, why: S.why, winner: S.winner,
      }
    },
  }
}
