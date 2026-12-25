/*
 * genre-crowd-view.js: вид движка «толпа» (genre-crowd.js) на look3d. Без логики: каждый кадр sync() ставит всё
 * по состоянию игры (genre-crowd-sim.js).
 *
 * run: дорога (основа местности по формам темы: мост над водой, край обрыва или дорога с окружением), стены
 *   ущелья и сужения, разделитель развилок, ворота-формулы (L.prop gate), пилы, провалы, молоты, завалы, ящики
 *   (L.prop barrel с числом), пушка, щит, командир; финал: армия, крепость или великан. Предметы строятся по мере
 *   приближения и убираются позади.
 * defend: поле в три полосы, баррикада с гарнизоном, пушка игрока и свои пушки, ворота в полосах, логово врага.
 * battle: поле, лагерь с флагами, своё войско в строю (line wedge square), полки врага блоками, великан, крепость.
 * Бойцы: L.crowd по снаряжению темы (своя форма и цвет стороны) или своя фигура из деталей (modelCrowd); сколько
 * рисовать, решает качество графики (L.quality): high 260, mid 160, low 90 своих.
 * labels(): числа над отрядами для экрана (genre-crowd-hud.js).
 */
import { figure } from './genre-topdown-hooks.js'
import { RUN, DEF, BAT, regionAt } from './genre-crowd-level.js'
import { LINE_COLS } from './genre-crowd-sim.js'
import { modelCrowd, rowOf, sawModel, hammerModel, pitModel, cannonModel, shieldModel, fortressModel, lairModel } from './genre-crowd-stage.js'

const CAP = { high: 260, mid: 160, low: 90 }
const FOE_CAP = { high: 170, mid: 110, low: 60 }
const SIZE = 1.15
// Окружение и стены по сеттингу: стена ущелья, сужение, разделитель развилки.
const SIDE = {
  medieval: ['rock', 'wall', 'pine'], fantasy: ['rock', 'wall', 'crystal'], nature: ['rock', 'rock', 'pine'], desert: ['mesa', 'rock', 'cactus'],
  modern: ['building', 'barrier', 'barrier'], cyberpunk: ['building', 'barrier', 'lamp'], retro: ['rock', 'barrier', 'palm'], space: ['crystal', 'wall', 'crystal'], underwater: ['coral', 'rock', 'coral'],
}

export function makeView(L, T, sim, M) {
  const THREE = L.THREE, P = L.palette
  const base = T.track.shapes.includes('bridge') ? 'bridge' : T.track.shapes.includes('cliff') ? 'cliff' : 'road'
  const side = SIDE[T.setting] || SIDE.nature
  const q = () => L.quality || 'high'
  // ---------- местность ----------
  if (T.mode === 'run') {
    L.road({ width: RUN.W + 0.8, lanes: 2, bridge: base === 'bridge', cliff: base === 'cliff' })
    if (base === 'road') L.scenery({ clear: RUN.W / 2 + 1.6 })
  } else if (T.mode === 'defend') {
    L.road({ width: DEF.HW * 2 + 1.6, lanes: 3 })
    L.scenery({ clear: DEF.HW + 2.2 })
  } else { L.road({ width: BAT.HW * 2 + 3, lanes: 1, kind: 'dirt' }); L.scenery({ clear: BAT.HW + 3 }) }

  // ---------- бойцы ----------
  // Своя фигура из деталей ростом ~1,8 (как в других движках) в толпе уменьшается до роста бойца L.crowd (~0,6).
  const crowdOf = (f, o) => (f.model ? modelCrowd(L, f.model, { ...o, color: f.color, size: SIZE * 0.36 }) : L.crowd({ count: 0, color: f.color, kind: f.crowd.kind, helmet: f.crowd.helmet, cape: f.crowd.cape, weapon: f.crowd.weapon, skin: f.crowd.skin, size: SIZE, max: 320, ...o }))
  const ours = crowdOf(T.squad, { face: 0, foe: false })
  const foes = {}
  // Враги и гарнизон без сглаживания: новая пачка встаёт сразу на место, а не летит от прежней.
  for (const [id, e] of Object.entries(T.enemies)) foes[id] = crowdOf(e, { face: Math.PI, foe: true, smooth: 0 })
  const garrison = T.mode === 'defend' ? crowdOf(T.squad, { face: 0, foe: false, smooth: 0 }) : null
  if (garrison) garrison.run(false)
  const models = [ours, garrison, ...Object.values(foes)].filter((c) => c && !c.isInstancedMesh && c.userData && c.userData.tick && !c.gear)
  const boss = figure(L, T.boss.look, T.boss.model, 'crowd')
  boss.scale.setScalar(T.boss.size); boss.visible = false; L.add(boss)
  const bar = M.bar3d(THREE, boss, { w: 1.3, y: (T.boss.model ? 2.4 : 2.1), always: true })
  const chief = figure(L, T.commander.look, T.commander.model, 'crowd')
  chief.scale.setScalar(1.25); chief.visible = false; L.add(chief)
  const anchor = new THREE.Object3D()
  L.scene.add(anchor)
  const CAM = T.mode === 'run' ? { offset: [0, 9, 9.8], look: [0, 0, -7], xFollow: 0.35 } : T.mode === 'defend' ? { offset: [0, 16, 17], look: [0, 0, -18], xFollow: 0.5 } : { offset: [0, 13, 13], look: [0, 0, -14], xFollow: 0.5 }
  L.follow(anchor, CAM)
  let snap = true

  // ---------- уровень ----------
  let level = [], built = new Map(), fort = null, cannon = null, guns = [], lv = null, giantDead = 0
  const keep = (o) => { if (!o.parent) L.add(o); level.push(o); return o }
  function clear() {
    for (const o of level) L.remove(o)
    for (const o of built.values()) if (o) L.remove(o)
    level = []; built = new Map(); fort = null; guns = []; giantDead = 0
    boss.visible = false; chief.visible = false
    boss.position.set(0, 0, -999); if (boss.play) boss.play('idle')
  }
  function build() {
    clear()
    lv = sim.lv
    const S = sim.S
    if (T.mode === 'run') buildRun()
    else if (T.mode === 'defend') buildDefend()
    else buildBattle()
    ours.count = 0
    for (const c of Object.values(foes)) c.count = 0
    // Новый уровень: камера и строй сразу на месте (без пролёта от конца прошлого уровня).
    anchor.position.set(0, 0, T.mode === 'battle' ? -BAT.HOME : 0)
    L.follow(anchor, CAM)
    snap = true
  }
  function buildRun() {
    const HW = RUN.W / 2, len = lv.len
    // Стены ущелья по всей длине, сужения (стенки внутрь), разделители развилок, флаги старта и финиша.
    if (lv.shape === 'canyon') {
      const list = []
      for (let d = -6; d < len + 30; d += 3.4) for (const s of [-1, 1]) list.push({ x: s * (HW + 1.6 + ((d * 7) % 3) * 0.3), z: -d, ry: d, s: 1.3 + ((d * 13) % 5) * 0.12 })
      keep(rowOf(L, side[0] === 'building' ? 'rock' : side[0], list, { seed: 3 }))
    }
    const narrow = [], fork = []
    for (const s of lv.segs) {
      if (s.kind === 'narrow') for (let d = s.d0; d <= s.d1; d += 1.6) for (const k of [-1, 1]) narrow.push({ x: k * (s.hw + (HW - s.hw) / 2 + 0.15), z: -d, sv: [Math.max(0.5, (HW - s.hw) / 2 + 0.6), 1, 0.5] })
      if (s.kind === 'fork') for (let d = s.d0; d <= s.d1; d += 1.5) fork.push({ x: 0, z: -d, ry: d * 1.3, s: 0.75 })
    }
    if (narrow.length) keep(rowOf(L, 'wall', narrow.map((p) => ({ ...p, sv: [p.sv[0] * 0.5, 0.55, 0.42] })), { opt: { w: 2, h: 2.4, d: 2 } }))
    if (fork.length) keep(rowOf(L, side[2] === 'lamp' ? 'barrier' : side[2], fork, { seed: 9 }))
    for (const s of [-1, 1]) { keep(L.prop('flag', { at: [s * (HW + 0.6), 0, -len + 2] })) }
    const F = lv.final
    if (F.kind === 'fortress') { fort = keep(fortressModel(L, T.era, T.fortress.color)); fort.position.set(0, 0, -F.d - 4); fort.userData.bar = M.bar3d(THREE, fort, { w: 3, y: 6.5, always: true }) }
    if (F.kind === 'stand') { const list = []; for (let x = -HW; x <= HW; x += 1.2) list.push({ x, z: -F.d - 1.2, ry: 0, s: 0.9 }); keep(rowOf(L, side[1] === 'wall' ? 'crate' : 'barrier', list)) }
    if (F.kind === 'giant') { boss.visible = true; boss.position.set(0, 0, -F.d); boss.rotation.y = Math.PI; bar.set(1) }
  }
  function buildDefend() {
    const HW = DEF.HW
    // Баррикада линии, логово врага, ворота в полосах, пушка игрока.
    const wall = []
    for (let x = -HW - 0.6; x <= HW + 0.6; x += 1.3) wall.push({ x, z: 0.9, ry: 0, s: 1 })
    keep(rowOf(L, side[1] === 'wall' ? 'crate' : side[1], wall))
    const lair = keep(lairModel(L, T.era)); lair.position.set(0, 0, -DEF.LEN - 6)
    if (lv.final && lv.final.kind === 'fortress') { fort = keep(fortressModel(L, T.era, T.fortress.color)); fort.position.set(0, 0, -DEF.LEN - 3); fort.userData.bar = M.bar3d(THREE, fort, { w: 3, y: 6.5, always: true }) }
    cannon = keep(cannonModel(L, T.squad.color))
  }
  function buildBattle() {
    const HW = BAT.HW
    for (const s of [-1, 1]) keep(L.prop('flag', { at: [s * (HW - 1), 0, 2.2] }))
    const fence = []
    for (let x = -HW; x <= HW; x += 1.5) fence.push({ x, z: 1.2, ry: 0, s: 0.9 })
    keep(rowOf(L, side[1] === 'wall' ? 'crate' : side[1], fence))
    const F = lv.final
    if (F.kind === 'fortress') { fort = keep(fortressModel(L, T.era, T.fortress.color)); fort.position.set(0, 0, -F.d - 3); fort.userData.bar = M.bar3d(THREE, fort, { w: 3, y: 6.5, always: true }) }
    if (F.kind === 'giant') { boss.position.set(0, 0, -F.d); boss.rotation.y = Math.PI }
  }

  // Предмет раннера по мере приближения (и ворота, что поставил свой код).
  const opText = (g) => M.gateText(g.op, g.v)
  const tone = (g) => (g.op === '+' || g.op === 'x' ? 'good' : 'bad')
  function makeItem(it) {
    const z = -it.d, HW = RUN.W / 2, grp = new THREE.Group()
    grp.position.z = z
    switch (it.kind) {
      case 'gate': for (const [g, x] of [[it.left, -HW / 2], [it.right, HW / 2]]) { const o = L.prop('gate', { text: opText(g), tone: tone(g), w: HW - 0.15, add: false }); o.position.x = x; grp.add(o) } break
      case 'single': { const o = L.prop('gate', { text: opText(it.g), tone: tone(it.g), w: it.w, add: false }); o.position.x = it.x; grp.add(o); break }
      case 'moving': { const o = L.prop('gate', { text: opText(it.g), tone: tone(it.g), w: 2.4, add: false }); grp.add(o); grp.userData.mover = o; break }
      case 'saw': { const o = sawModel(L, RUN.W - 0.4, T.setting); grp.add(o); grp.userData.saw = o.userData.blade; break }
      case 'pit': grp.add(pitModel(L, it.a, it.b, it.len, base)); break
      case 'hammer': { const o = hammerModel(L, it.a, it.b); grp.add(o); grp.userData.hammer = o; break }
      case 'wall': { const o = L.prop('wall', { w: it.b - it.a, h: 1.3, d: 0.7, color: P.rock, add: false }); o.position.x = (it.a + it.b) / 2; grp.add(o); break }
      case 'crate': { const o = L.prop('barrel', { text: Math.ceil(it.hp), item: it.drop.kind === 'weapon' ? 'gun' : 'heart', size: 1.35, add: false }); o.position.x = it.x; grp.add(o); grp.userData.crate = o; break }
      case 'cannon': { const o = cannonModel(L, '#c9a15e'); o.position.x = it.x; o.rotation.y = Math.PI; grp.add(o); break }
      case 'shield': { const o = shieldModel(L); o.position.x = it.x; grp.add(o); grp.userData.spin = o; break }
      case 'hero': chief.visible = true; chief.position.set(it.x, 0, z); chief.rotation.y = Math.PI; if (chief.play) chief.play('idle'); return null
      default: return null
    }
    L.add(grp)
    return grp
  }

  // ---------- кадр ----------
  const pts = [], fpts = {}
  for (const id of Object.keys(foes)) fpts[id] = []
  // Строй: подсолнух из M.formation (как у M.gates), сжатый в эллипс ax × bz той же площади; сверх cap: та же
  // площадь, бойцов реже. Точки в плоский список [x0, z0, x1, z1, ...].
  function sunflower(out, n, cx, cz, sp, ax, bz, cap) {
    const m = Math.min(n, cap), r = M.formationRadius(n, sp), rm = M.formationRadius(m, sp), k = rm > 0 ? r / rm : 1
    const kx = r > 0 ? ax / r : 1, kz = r > 0 ? bz / r : 1
    for (let i = 0; i < m; i++) { const rr = sp * 0.55 * Math.sqrt(i) * k, a = i * 2.39996323; out.push(cx + Math.cos(a) * rr * kx, cz + Math.sin(a) * rr * kz) }
  }
  // Блок строя: ряды по cols, середина блока в (cx, cz); front 1: первый ряд к −z (вперёд), −1: к +z.
  function block(out, n, cx, cz, sp, cols, cap, front) {
    const m = Math.min(n, cap), c = Math.max(1, Math.min(cols, m)), rows = Math.ceil(m / c), z0 = cz - front * (rows - 1) * sp / 2
    for (let i = 0; i < m; i++) { const r = Math.floor(i / c), col = i % c, w = r === rows - 1 ? m - r * c : c; out.push(cx + (col - (w - 1) / 2) * sp, z0 + front * r * sp) }
  }
  // Клин: острие впереди, середина клина в (cx, cz).
  function wedge(out, n, cx, cz, sp, cap) {
    const m = Math.min(n, cap), rows = Math.ceil((Math.sqrt(8 * m + 1) - 1) / 2), z0 = cz - (rows - 1) * sp * 0.85 / 2
    let i = 0
    for (let r = 0; i < m; r++) for (let c = 0; c <= r && i < m; c++, i++) out.push(cx + (c - r / 2) * sp, z0 + r * sp * 0.85)
  }
  const flat = (a) => a
  function put(crowd, list) { crowd.setAll(flat(list)) }

  function syncRun(dt, clock) {
    const S = sim.S, R = S.run, t = S.t
    const g = sim.shape(R)
    anchor.position.set(R.x, 0, -R.d)
    pts.length = 0
    sunflower(pts, R.n, R.x, -R.d, RUN.SP, g.ax, g.bz, CAP[q()])
    put(ours, pts)
    ours.run(R.n > 0 && !(S.phase === 'done'))
    // Предметы: строятся за 85 м, убираются позади.
    for (const it of S.items) {
      const dd = it.d - R.d
      let o = built.get(it.id)
      const gone = dd < -10 || (it.kind === 'gate' || it.kind === 'single' || it.kind === 'moving') && it.used && dd < -2 || (it.kind === 'cannon' || it.kind === 'shield') && it.got || it.kind === 'crate' && it.got || it.kind === 'enemies'
      if (o === undefined && !gone && dd < 85) { o = makeItem(it); built.set(it.id, o) }
      if (!o) continue
      if (gone) { L.remove(o); built.set(it.id, null); continue }
      const u = o.userData
      if (u.mover) u.mover.position.x = sim.sawX(it, t)
      if (u.saw) { u.saw.position.x = sim.sawX(it, t); u.saw.rotation.z -= dt * 14 }
      if (u.hammer) {
        const ph = ((t / it.period) + it.phase) % 1, up = ph < 0.8 ? Math.min(1, ph / 0.25) : 1 - (ph - 0.8) / 0.2
        u.hammer.userData.pivot.rotation.z = u.hammer.userData.dir * (-0.15 + 1.35 * Math.max(0, up)) * -1
      }
      if (u.crate && !it.dead) u.crate.setText(Math.ceil(it.hp))
      if (u.spin) u.spin.rotation.y += dt * 2
    }
    // Враги: пачки и армия финала, ближние первыми, в пределах числа фигур.
    for (const id in fpts) fpts[id].length = 0
    const left = {}
    for (const id in foes) left[id] = FOE_CAP[q()]
    const groups = S.items.filter((it) => it.kind === 'enemies' && it.count > 0 && it.d - R.d < 75)
    if (R.fin.kind === 'army' && R.fin.count > 0 && R.fin.d - R.d < 80) groups.push(R.fin)
    groups.sort((a, b) => a.d - b.d)
    for (const it of groups) {
      const id = foes[it.e] ? it.e : Object.keys(foes)[0], n = Math.min(it.count, left[id])
      if (n <= 0) continue
      left[id] -= n
      const reg = it.region ? (it.region[1] - it.region[0]) / 2 - 0.2 : RUN.W / 2 - 0.2, r = M.formationRadius(it.count, 0.5), ax = Math.min(r, reg)
      sunflower(fpts[id], it.count, it.x || 0, -it.d, 0.5, ax, r > ax ? r * r / ax : r, n)
    }
    for (const id in foes) { put(foes[id], fpts[id]); foes[id].run(true) }
    // Командир: ждёт на дороге, пропущенный уходит; подобранный бежит впереди отряда.
    const hi = S.items.find((it) => it.kind === 'hero')
    if (hi && !R.hero && hi.d - R.d < -6) chief.visible = false
    if (R.hero) { chief.visible = true; chief.position.x += (R.x - chief.position.x) * Math.min(1, dt * 8); chief.position.z += (-R.d - g.bz - 1 - chief.position.z) * Math.min(1, dt * 8); chief.rotation.y = 0; if (chief.play && !chief.userData.running) { chief.play('run'); chief.userData.running = true } }
    const F = R.fin
    if (F.kind === 'giant') {
      boss.position.z = -F.d; bar.set(F.hp / Math.max(1, F.max))
      if (F.dead && !giantDead) { giantDead = 1; if (boss.play) boss.play('die') }
      else if (!F.dead && boss.play && F.d - R.d < 9 && boss.userData.mode !== 'walk') { boss.userData.mode = 'walk'; boss.play('walk') }
    }
    if (fort && fort.userData.bar) fort.userData.bar.set(F.hp > 0 ? F.hp / Math.max(1, F.max) : 0)
    fortFall(dt, F.kind === 'fortress' && F.hp <= 0)
  }
  function syncDefend(dt) {
    const S = sim.S, D = S.def
    anchor.position.set(D.cx * 0.3, 0, 0)
    if (cannon) { cannon.position.x += (D.cx - cannon.position.x) * Math.min(1, dt * 14); cannon.position.z = 0.1 }
    while (guns.length < D.cannons.length) { const c = D.cannons[guns.length], o = keep(cannonModel(L, T.squad.color)); o.position.set(c.x, 0, 0.3); guns.push(o) }
    // Ворота в полосах (свои появляются по ходу).
    for (const g of D.gates) {
      if (built.has('g' + g.id)) continue
      const o = L.prop('gate', { text: opText(g.g), tone: tone(g.g), w: DEF.GATE_W, at: [g.x, 0, -g.d] })
      built.set('g' + g.id, o)
    }
    pts.length = 0
    const cap = CAP[q()]
    let left = cap
    for (const o of D.ours) { if (left <= 0) break; const n = Math.min(o.n, left); left -= n; block(pts, n, o.x, -o.d, 0.42, 4, n, 1) }
    put(ours, pts)
    pts.length = 0
    block(pts, Math.min(D.garrison, 48), 0, 1.9, 0.62, 16, 48, 1)
    put(garrison, pts)
    for (const id in fpts) fpts[id].length = 0
    const fl = {}
    for (const id in foes) fl[id] = FOE_CAP[q()]
    for (const f of D.foes) { const id = foes[f.e] ? f.e : Object.keys(foes)[0], n = Math.min(f.n, fl[id]); if (n <= 0) continue; fl[id] -= n; block(fpts[id], n, f.x, -f.d, 0.45, 4, n, -1) }
    for (const id in foes) put(foes[id], fpts[id])
    const G = D.giant
    if (G) {
      boss.visible = G.hp > 0 || giantDead < 2.5
      boss.position.set(G.x, 0, -G.d); boss.rotation.y = Math.PI; bar.set(G.hp / G.max)
      if (G.hp <= 0) { if (!giantDead && boss.play) boss.play('die'); giantDead += dt } else if (boss.play && boss.userData.mode !== 'walk') { boss.userData.mode = 'walk'; boss.play('walk') }
    }
    if (fort && fort.userData.bar && D.fort) fort.userData.bar.set(D.fort.hp / D.fort.max)
    fortFall(dt, !!(D.fort && D.fort.hp <= 0))
  }
  function syncBattle(dt) {
    const S = sim.S, A = S.bat
    anchor.position.set(A.x * 0.35, 0, -A.d)
    pts.length = 0
    const cap = CAP[q()]
    if (A.form === 'line') block(pts, A.n, A.x, -A.d, 0.62, LINE_COLS, cap, 1)
    else if (A.form === 'wedge') wedge(pts, A.n, A.x, -A.d, 0.62, cap)
    else block(pts, A.n, A.x, -A.d, 0.62, Math.ceil(Math.sqrt(Math.min(A.n, cap))), cap, 1)
    put(ours, pts)
    ours.run(A.charge || A.d > BAT.HOME + 0.3)
    for (const id in fpts) fpts[id].length = 0
    const fl = {}
    for (const id in foes) fl[id] = FOE_CAP[q()]
    for (const r of A.regs) { if (r.n <= 0) continue; const id = foes[r.e] ? r.e : Object.keys(foes)[0], n = Math.min(r.n, fl[id]); if (n <= 0) continue; fl[id] -= n; block(fpts[id], n, r.x, -r.d, 0.55, Math.ceil(Math.sqrt(n)), n, -1) }
    for (const id in foes) { put(foes[id], fpts[id]); foes[id].run(A.regs.some((r) => r.e === id && r.march && r.n > 0)) }
    const F = A.fin
    if (F && F.kind === 'giant') {
      boss.visible = !F.dead || giantDead < 2.5
      boss.position.set(F.x, 0, -F.d); boss.rotation.y = Math.PI; bar.set(F.hp / Math.max(1, F.max))
      if (F.dead) { if (!giantDead && boss.play) boss.play('die'); giantDead += dt } else if (boss.play && boss.userData.mode !== 'walk') { boss.userData.mode = 'walk'; boss.play('walk') }
    }
    if (fort && fort.userData.bar && F) fort.userData.bar.set(F.hp / Math.max(1, F.max))
    fortFall(dt, !!(F && F.kind === 'fortress' && F.hp <= 0))
  }
  // Крепость пала: дрожит и уходит в землю в клубах пыли за 2 с.
  function fortFall(dt, dead) {
    if (!fort || !dead) return
    const u = fort.userData, f = (u.fall = (u.fall || 0) + dt)
    if (f > 2.5) { fort.visible = false; return }
    fort.position.y = -Math.min(9, f * f * 2.2)
    fort.rotation.z = Math.sin(f * 37) * 0.025
    if ((u.dust = (u.dust || 0) - dt) <= 0) { u.dust = 0.18; L.fx.burst([fort.position.x + (Math.random() - 0.5) * 8, 0.6, fort.position.z + 1.5], { count: 8, color: '#b9a98f', speed: 2.5, up: 2, life: 0.9, gravity: 1, size: 0.9, grow: 0.8 }) }
  }
  function sync(dt, clock) {
    if (!sim.S || !sim.lv) return
    if (lv !== sim.lv) build()
    if (T.mode === 'run') syncRun(dt, clock)
    else if (T.mode === 'defend') syncDefend(dt)
    else syncBattle(dt)
    if (snap) { snap = false; if (ours.snap) ours.snap(); else if (ours.pack) { const p = squadAt(0); ours.pack(p[0], p[2], { snap: true }) } }
    for (const c of models) c.userData.tick(dt)
  }

  // Числа над отрядами: свой (крупно), враги, завалы и ящики (прочность).
  function labels() {
    const S = sim.S, out = []
    if (!S || !lv) return out
    if (T.mode === 'run') {
      const R = S.run, g = sim.shape(R)
      out.push({ x: R.x, y: 1.9, z: -R.d - g.bz * 0.6, text: R.n, kind: 'ours' })
      for (const it of S.items) {
        const dd = it.d - R.d
        if (dd < -1 || dd > 45) continue
        if (it.kind === 'enemies' && it.count > 0) out.push({ x: it.x, y: 2, z: -it.d, text: it.count, kind: 'foe' })
        if (it.kind === 'wall' && !it.dead) out.push({ x: (it.a + it.b) / 2, y: 1.9, z: -it.d, text: Math.ceil(it.hp), kind: 'hp' })
      }
      const F = R.fin
      if (F.kind === 'army' && F.count > 0 && F.d - R.d < 60) out.push({ x: F.x || 0, y: 2.4, z: -F.d, text: F.count, kind: 'foe' })
    } else if (T.mode === 'defend') {
      const D = S.def
      out.push({ x: 0, y: 2.6, z: 2.2, text: D.garrison, kind: 'ours' })
      // Числа у 8 ближних к линии пачек (каждое число: работа с DOM в каждом кадре).
      for (const f of D.foes.filter((x) => x.n >= 3 && x.d < DEF.LEN).sort((p, r) => p.d - r.d).slice(0, q() === 'low' ? 5 : 8)) out.push({ x: f.x, y: 1.8, z: -f.d, text: f.n, kind: 'foe', small: true })
    } else {
      const A = S.bat
      out.push({ x: A.x, y: 2.4, z: -A.d, text: A.n, kind: 'ours' })
      for (const r of A.regs) if (r.n > 0) out.push({ x: r.x, y: 2.2, z: -r.d, text: r.n, kind: 'foe' })
    }
    return out
  }
  // Точка мира для отклика: середина своего отряда, предмет по id.
  function squadAt(y = 1.4) {
    const S = sim.S
    if (!S) return [0, y, 0]
    if (T.mode === 'run') return [S.run.x, y, -S.run.d]
    if (T.mode === 'defend') return [S.def.cx, y, 0]
    return [S.bat.x, y, -S.bat.d]
  }
  const itemObj = (id) => built.get(id) || null
  return { build, sync, labels, squadAt, itemObj, ours, foes, garrison, boss, chief, anchor, get fort() { return fort }, get cannon() { return cannon }, clear }
}
