/*
 * genre-blocks-sim.js: игра движка «мир из блоков» (genre-blocks.js) без three и DOM: тот же код в браузере и в
 * тестах на node (tests/golemGenreBlocks.test.mjs).
 *
 *   const sim = createSim(T, { touch })   // T из normalizeTheme
 *   sim.reset(run, save?, { seed }?)      // новый мир (run сдвигает зерно; seed: зерно игрока) или мир из сохранения
 *   const events = sim.step(dt, inp)      // inp: ax ay (ход), dyaw dpitch, jump run down dig use (держат), slot,
 *                                         //   next (колесо), craft (номер среди доступных рецептов), fly (нажато)
 *   sim.S, sim.world, sim.snapshot() (для бота и Golem.test.state), sim.exportSave()
 *
 * Герой: коробка 0,6 x 1,8, глаза на 1,62; ходьба, бег, прыжок, плавание, полёт в творчестве; урон от падения и
 * лавы. Руки: луч взгляда до REACH блоков; ломание копит прогресс (скорость от кирки и твёрдости блока), кирка
 * нужного уровня для руд; установка в клетку у грани, куда смотрит герой; еда. Рюкзак 27 мест, первые 9 — панель
 * быстрого выбора; то, чем пользуются руками (блоки, инструменты, еда), ложится в панель, материалы в рюкзак.
 * Сутки: день, сумерки, ночь; ночью выходят жители (genre-blocks-mobs.js), на рассвете уходят. Сытость тает, от
 * неё лечение; голод не убивает, а держит здоровье у дна. Цели: genre-blocks-goal.js. Живой мир (тема
 * world.physics: сыпучие блоки, деревья, жидкости, бочонки): genre-blocks-phys.js. Станки (тема stations: верстак
 * и печь, рецепты с at): genre-blocks-stations.js.
 */
import { generate, rng } from './genre-blocks-gen.js'
import { makeWorld, rayBox } from './genre-blocks-world.js'
import { makeGoal } from './genre-blocks-goal.js'
import { makeMobs } from './genre-blocks-mobs.js'
import { makeNav } from './genre-blocks-nav.js'
import { makeDrops } from './genre-blocks-drops.js'
import { makePhys } from './genre-blocks-phys.js'
import { makeStations } from './genre-blocks-stations.js'
import { encodeEdits, decodeEdits, themeSig, SAVE_V } from './genre-blocks-save.js'
import { STACK, PICK_ROCK, PICK_OTHER, AXE_WOOD, HAND_DMG, GRAV, JUMP, HERO_W, HERO_H, EYE, REACH, REACH_FREE, HIT_REACH, SLOTS, HOT } from './genre-blocks-data.js'

export { rayBox, GRAV, JUMP, HERO_W, HERO_H, EYE, REACH, REACH_FREE, HIT_REACH, SLOTS, HOT }

const WALK = 4.3, RUN = 5.8, SWIM = 2.4, FLY = 9
export const FOCUS = ['night', 'last']
const r1 = (v) => Math.round(v * 10) / 10 + 0, r2 = (v) => Math.round(v * 100) / 100 + 0, r4 = (v) => Math.round(v * 10000) / 10000 + 0
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

export function createSim(T, opt = {}) {
  const BL = T.reg.blocks, IT = T.reg.items, creative = T.mode === 'creative', bal = T.balance
  const idOf = Object.create(null)
  BL.forEach((b, i) => { if (b) idOf[b.key] = i })
  const find = T.goals.find((g) => g.type === 'find')
  const ev = []
  const emit = (type, data) => { ev.push({ type, ...data }) }
  let S = null, world = null, gen = null, R = rng(1), needT = 0, digT = 0, usePrev = false
  const sim = { T, emit, idOf, creative }
  const goal = makeGoal(T, sim), mobs = makeMobs(T, sim), nav = makeNav(T, sim), drops = makeDrops(T, sim, opt), phys = makePhys(T, sim), stations = makeStations(T, sim)
  // Выпавшие предметы (тема drops: true, не в творчестве): тело вместо записи в рюкзак.
  const bodies = T.drops && !creative
  const usable = (k) => idOf[k] !== undefined || (IT[k] && IT[k].kind !== 'material')
  const stackOf = (k) => (IT[k] && (IT[k].kind === 'pick' || IT[k].kind === 'sword' || IT[k].kind === 'axe') ? 1 : STACK)

  // ---------- рюкзак ----------
  function count(k) { let n = 0; for (const s of S.slots) if (s && s.k === k) n += s.n; return n }
  // Сколько влезет: в начатые стопки и пустые места.
  function room(k) { let n = 0; const st = stackOf(k); for (const s of S.slots) n += !s ? st : s.k === k ? st - s.n : 0; return n }
  function give(k, n = 1) {
    if (creative) { if (!S.slots.some((s) => s && s.k === k)) { const i = S.slots.findIndex((s, j) => !s && j < HOT); if (i >= 0) S.slots[i] = { k, n: 1 } } return n }
    let left = n
    const st = stackOf(k)
    for (const s of S.slots) if (left > 0 && s && s.k === k && s.n < st) { const a = Math.min(left, st - s.n); s.n += a; left -= a }
    // Чем работают руками — в панель, материалы — в рюкзак; нет места там, идёт куда есть.
    const order = []
    for (let i = 0; i < SLOTS; i++) order.push(usable(k) ? i : (i + HOT) % SLOTS)
    for (const i of order) { if (left <= 0) break; if (!S.slots[i]) { const a = Math.min(left, st); S.slots[i] = { k, n: a }; left -= a } }
    if (left > 0) emit('full', { key: k })
    return n - left
  }
  function take(k, n = 1) {
    if (creative) return true
    if (count(k) < n) return false
    for (let i = SLOTS - 1; i >= 0 && n > 0; i--) { const s = S.slots[i]; if (s && s.k === k) { const a = Math.min(n, s.n); s.n -= a; n -= a; if (!s.n) S.slots[i] = null } }
    return true
  }
  function swap(a, b) { if (a === b || a < 0 || b < 0 || a >= SLOTS || b >= SLOTS) return false; const t = S.slots[a]; S.slots[a] = S.slots[b]; S.slots[b] = t; return true }
  // Творчество: блок палитры в выбранное место панели.
  function pick(k) { if (!creative || idOf[k] === undefined || !BL[idOf[k]].build) return false; S.slots[S.hot] = { k, n: 1 }; return true }
  const can = (r) => Object.entries(r.in).every(([k, n]) => count(k) >= n)
  // Рецепт со станком (at) собирается только рядом с ним; печь не отдаёт итог сразу, а ставит работу.
  const craftable = () => (creative ? [] : T.recipes.filter((r) => can(r) && stations.usable(r)))
  function craft(r) {
    if (!r || creative || !can(r) || !stations.usable(r)) return false
    if (stations.on && r.at === 'furnace') return stations.start(r)
    if (room(r.out) < r.n) { emit('full', { key: r.out }); return false }
    for (const [k, n] of Object.entries(r.in)) take(k, n)
    give(r.out, r.n)
    S.stats.crafted++
    emit('craft', { key: r.out, n: r.n })
    goal.got(r.out, r.n)
    return true
  }
  // Блоки, поставленные игроком и стоящие сейчас: всего или одного вида.
  function built(k) { return k ? S.builtBy[k] || 0 : S.builtAll }
  function mark(i, k) { unmark(i); S.placed.set(i, k); S.builtAll++; S.builtBy[k] = (S.builtBy[k] || 0) + 1 }
  function unmark(i) { const k = S.placed.get(i); if (k === undefined) return; S.placed.delete(i); S.builtAll--; S.builtBy[k]-- }

  // ---------- мир ----------
  function newWorld(run, seed) {
    gen = generate({ seed: seed + run * 7919, size: T.world.size, biomes: T.world.biomes, hills: T.world.hills, water: T.world.water, trees: T.world.trees, ores: T.world.ores, caves: T.world.caves, relics: find ? find.count : 0, gravel: T.world.physics, houses: T.world.houses, own: BL.map((b, id) => (b && b.own && b.ore > 0 ? { id, key: b.key, per: b.ore } : null)).filter(Boolean) })
    world = makeWorld(gen, BL, { dark: T.world.dark })
    R = rng(seed * 31 + run * 17 + 5)
  }
  // Зерно игрока (окно нового мира, genre-blocks-menu.js): целое 1..999999; иначе 0 (зерно темы).
  const seedOf = (v) => (Number.isInteger(v) && v >= 1 && v <= 999999 ? v : 0)
  function reset(run = 0, save = null, o = {}) {
    ev.length = 0
    const own = seedOf(o && o.seed) || (save && saveFits(save) ? seedOf(save.seed) : 0)
    newWorld(run, own || T.seed)
    const sp = gen.spawn, t0 = T.time.start === 'night' ? T.time.day + 1 : T.time.start === 'dusk' ? T.time.day * 0.87 : T.time.day * 0.08
    S = {
      t: 0, run, seed: own, clock: creative ? (T.time.start === 'night' ? T.time.day + 1 : T.time.day * 0.4) : t0, day: 1, nights: 0, phase: 'day', free: false, won: false, lost: false, why: '', score: 0,
      hero: { x: sp[0], y: sp[1], z: sp[2], vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.1, ground: false, water: false, lava: false, hp: T.hero.hp, max: T.hero.hp, food: 20, fly: false, run: false, hurtT: 0, sp: 0 },
      slots: new Array(SLOTS).fill(null), hot: 0, dig: { x: 0, y: -1, z: 0, p: 0, cd: 0, old: null }, aim: null, aimMob: null, swing: 0, useT: 0,
      mobs: [], found: [], relics: gen.relics.map((p) => p.slice()), goal: { i: 0, got: 0 }, stats: { broken: 0, placed: 0, kills: 0, crafted: 0 },
      placed: new Map(), builtAll: 0, builtBy: {}, over: false, hungerT: 0, healT: 0, lavaT: 0, edgeT: 0, drops: drops.list, falling: phys.falling, fuses: phys.fuses,
    }
    sim.S = S; sim.world = world; sim.gen = gen
    // На старте герой смотрит туда, где дальше видно (не в склон).
    let far = -1
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, h = world.ray(sp[0], sp[1] + EYE, sp[2], -Math.sin(a), 0, -Math.cos(a), 40), d = h ? h.dist : 40; if (d > far) { far = d; S.hero.yaw = a } }
    if (creative) T.hot.forEach((k, i) => { S.slots[i] = { k, n: 1 } })
    else for (const s of T.start) give(s.item, s.n)
    S.phase = phaseOf()
    mobs.reset()
    drops.clear()
    phys.reset()
    stations.reset()
    usePrev = false
    if (save && !load(save)) save = null
    goal.begin()
    if (save && save.goal) S.goal.got = save.goal[1] | 0
    nav.reset()
    ev.length = 0
    return !!save
  }

  // ---------- сохранение ----------
  function exportSave() {
    // Живой мир перед записью приходит в покой: в сохранении нет ни падающих блоков, ни текущей воды.
    phys.settle()
    // Печи доплавляют сразу: работ в сохранении нет, итог лежит в рюкзаке.
    stations.finish()
    const H = S.hero, e = encodeEdits(world.edits)
    S.over = e.over
    return {
      v: SAVE_V, sig: themeSig(T), run: S.run, h: [r2(H.x), r2(H.y), r2(H.z), r2(H.yaw), r2(H.pitch), Math.round(H.hp), r1(H.food), H.fly ? 1 : 0],
      inv: S.slots.map((s) => (s ? [s.k, s.n] : 0)), hot: S.hot, clock: r1(S.clock), day: S.day, nights: S.nights, goal: [S.goal.i, S.goal.got], found: S.found.slice(), free: S.free ? 1 : 0,
      stats: [S.stats.broken, S.stats.placed, S.stats.kills, S.stats.crafted], score: S.score, parts: e.parts, over: e.over ? 1 : 0, ...(S.seed ? { seed: S.seed } : {}),
    }
  }
  const saveFits = (d) => !!d && typeof d === 'object' && d.v === SAVE_V && d.sig === themeSig(T) && Array.isArray(d.h) && Array.isArray(d.inv)
  function load(d) {
    if (!saveFits(d)) return false
    try {
      const list = decodeEdits(d.parts).filter(([i, id]) => i >= 0 && i < world.data.length && (id === 0 || BL[id]))
      world.apply(list)
      // Сыпучий блок в живом мире мог лечь сам (осыпь, воронка): в счёт стройки он после загрузки не идёт.
      for (const [i, id] of list) if (id && BL[id].build && !BL[id].liquid && !(phys.on && BL[id].loose)) mark(i, BL[id].key)
      const H = S.hero, h = d.h.map(Number)
      if (h.slice(0, 3).every(isFinite) && world.inside(Math.floor(h[0]), Math.floor(h[1]), Math.floor(h[2])) && world.free(h[0] - HERO_W, h[1], h[2] - HERO_W, h[0] + HERO_W, h[1] + HERO_H, h[2] + HERO_W)) { H.x = h[0]; H.y = h[1]; H.z = h[2] }
      H.yaw = h[3] || 0; H.pitch = clamp(h[4] || 0, -1.5, 1.5); H.hp = clamp(h[5] || H.max, 1, H.max); H.food = clamp(isFinite(h[6]) ? h[6] : 20, 0, 20); H.fly = creative && !!h[7]
      S.slots = new Array(SLOTS).fill(null)
      d.inv.slice(0, SLOTS).forEach((s, i) => { if (Array.isArray(s) && (idOf[s[0]] !== undefined || IT[s[0]]) && s[1] > 0) S.slots[i] = { k: s[0], n: clamp(s[1] | 0, 1, STACK) } })
      S.hot = clamp(d.hot | 0, 0, HOT - 1)
      if (!creative) { S.clock = clamp(+d.clock || 0, 0, T.time.day + T.time.night - 0.01); S.day = Math.max(1, d.day | 0); S.nights = Math.max(0, d.nights | 0) }
      S.goal.i = clamp((d.goal && d.goal[0]) | 0, 0, T.goals.length)
      S.free = !!d.free || (T.goals.length > 0 && S.goal.i >= T.goals.length)
      S.found = (Array.isArray(d.found) ? d.found : []).filter((n) => Number.isInteger(n) && n >= 0 && n < S.relics.length)
      if (Array.isArray(d.stats)) [S.stats.broken, S.stats.placed, S.stats.kills, S.stats.crafted] = d.stats.map((n) => n | 0)
      S.score = d.score | 0
      S.phase = phaseOf()
      return true
    } catch (_) { return false }
  }

  // ---------- сутки ----------
  function phaseOf() { const d = T.time.day; return S.clock < d * 0.86 ? 'day' : S.clock < d ? 'dusk' : 'night' }
  // Сколько дневного света: 1 днём, 0 ночью, плавно на рассвете и в сумерках.
  function daylight() {
    const d = T.time.day, u = S.clock / d
    if (u >= 1) { const left = d + T.time.night - S.clock; return left < 6 ? (1 - left / 6) * 0.35 : 0 }
    return u < 0.05 ? 0.35 + (u / 0.05) * 0.65 : u > 0.86 ? 1 - (u - 0.86) / 0.14 : 1
  }
  function stepClock(dt) {
    if (creative) return
    S.clock += dt
    const P = T.time.day + T.time.night
    if (S.clock >= P) { S.clock -= P; S.day++ }
    const ph = phaseOf()
    if (ph === S.phase) return
    const was = S.phase
    S.phase = ph
    if (ph === 'dusk') emit('dusk', { n: S.day })
    else if (ph === 'night') emit('night', { n: S.day })
    else if (was === 'night') { if (!S.lost) { S.nights++; S.score += 50; goal.dawn() } emit('dawn', { n: S.nights, day: S.day }) }
  }

  // ---------- герой ----------
  const eye = () => S.hero.y + EYE
  function lookDir(out = [0, 0, 0]) { const H = S.hero, c = Math.cos(H.pitch); out[0] = -Math.sin(H.yaw) * c; out[1] = Math.sin(H.pitch); out[2] = -Math.cos(H.yaw) * c; return out }
  function hurt(dmg, x, z, why) {
    const H = S.hero
    if (creative || S.lost || S.won || !(dmg > 0)) return false
    // После удара жителя полсекунды без нового: толпа не съедает здоровье разом. Падение, лава и голод бьют всегда.
    const foe = why !== 'fall' && why !== 'lava' && why !== 'hunger'
    if (foe && H.hurtT > 0) return false
    H.hp -= dmg; if (foe) H.hurtT = 0.55
    emit('hurt', { dmg, x: x === undefined ? H.x : x, z: z === undefined ? H.z : z, hp: Math.max(0, H.hp), why: why || '' })
    if (H.hp <= 0) { H.hp = 0; S.lost = true; S.why = why || 'dead'; goal.died(); emit('lost', { why: S.why }) }
    return true
  }
  function respawn() {
    const H = S.hero, sp = gen.spawn, y = world.standNear(Math.floor(sp[0]), Math.floor(sp[2]), Math.floor(sp[1]), 12, 12)
    Object.assign(H, { x: sp[0], y: y < 0 ? sp[1] : y, z: sp[2], vx: 0, vy: 0, vz: 0, hp: H.max, food: Math.max(H.food, 12), hurtT: 0, fly: false })
    S.lost = false; S.why = ''
    mobs.clear()
    goal.begin()
  }
  const dvec = [0, 0, 0]
  function stepHero(dt, inp) {
    const H = S.hero, grav = GRAV * T.world.gravity
    H.yaw += inp.dyaw || 0
    H.pitch = clamp(H.pitch + (inp.dpitch || 0), -1.55, 1.55)
    if (inp.slot !== undefined && inp.slot >= 0 && inp.slot < HOT) S.hot = inp.slot | 0
    if (inp.next) S.hot = (S.hot + (inp.next > 0 ? 1 : -1) + HOT) % HOT
    if (inp.craft !== undefined) craft(craftable()[inp.craft])
    if (inp.fly && creative) { H.fly = !H.fly; H.vy = 0; emit('fly', { on: H.fly }) }
    // Вода и лава: по клеткам ног и пояса.
    const fx = Math.floor(H.x), fz = Math.floor(H.z), l0 = world.liquid(fx, Math.floor(H.y + 0.2), fz), l1 = world.liquid(fx, Math.floor(H.y + 1), fz)
    const wasWater = H.water
    H.water = !!(l0 || l1); H.lava = !!((l0 && BL[l0].key === 'lava') || (l1 && BL[l1].key === 'lava'))
    if (H.water && !wasWater && H.vy < -3) emit('splash', { x: H.x, y: H.y, z: H.z })
    const ax = inp.ax || 0, ay = inp.ay || 0, len = Math.hypot(ax, ay), k = len > 1 ? 1 / len : 1
    const sn = Math.sin(H.yaw), cs = Math.cos(H.yaw)
    // Вперёд (-sin, -cos), вправо (cos, -sin); ay вниз положительный, как на экране.
    const wx = (cs * ax + sn * ay) * k, wz = (-sn * ax + cs * ay) * k
    H.run = !!inp.run && len > 0.2 && (creative || H.food > 4)
    const speed = H.fly ? FLY * (inp.run ? 1.8 : 1) : H.water ? SWIM : H.run ? RUN : WALK
    const acc = H.fly ? 10 : H.ground ? 14 : H.water ? 6 : 3.2, t = Math.min(1, acc * dt)
    H.vx += (wx * speed - H.vx) * t; H.vz += (wz * speed - H.vz) * t
    if (H.fly) H.vy += (((inp.jump ? 1 : 0) - (inp.down ? 1 : 0)) * FLY * 0.8 - H.vy) * Math.min(1, 10 * dt)
    // В воде тянет вниз слабо; прыжок гребёт вверх с запасом, чтобы выбраться на берег в блок высотой.
    else if (H.water) { H.vy += (-grav * 0.22 - H.vy * 2.2) * dt; if (inp.jump) H.vy = Math.min(4.7, H.vy + 26 * dt) }
    else { H.vy -= grav * dt; if (H.vy < -42) H.vy = -42; if (inp.jump && H.ground) { H.vy = JUMP; H.ground = false; emit('jump', {}) } }
    const vy0 = H.vy, was = H.ground
    const res = world.move(H, HERO_W, HERO_H, dt)
    H.ground = res.ground
    // Автопрыжок на ступень в блок (телефон и бот по желанию): упёрся, а над препятствием свободно.
    if ((opt.touch || inp.auto) && res.wall && H.ground && len > 0.3 && !H.fly && !H.water) {
      const ahx = Math.floor(H.x + wx * 0.7), ahz = Math.floor(H.z + wz * 0.7), fy = Math.floor(H.y + 0.01)
      if (world.solid(ahx, fy, ahz) && !world.solid(ahx, fy + 1, ahz) && !world.solid(ahx, fy + 2, ahz) && !world.solid(fx, fy + 2, fz)) { H.vy = JUMP; H.ground = false }
    }
    if (H.ground && !was && !H.fly) {
      const h = (vy0 * vy0) / (2 * grav), dmg = Math.floor(h - 3.2)
      if (!H.water) { emit('land', { v: -vy0, h: r1(h) }); if (dmg > 0) hurt(dmg, H.x, H.z, 'fall') }
    }
    // Край мира: стена из ничего, надпись не чаще раза в 3 с.
    if (res.wall && (H.x < 0.6 || H.z < 0.6 || H.x > world.W - 0.6 || H.z > world.D - 0.6) && S.t - S.edgeT > 3) { S.edgeT = S.t; emit('edge', {}) }
    if (H.y < -6) { const y = world.standNear(Math.floor(H.x), Math.floor(H.z), 30, 16, 40); H.y = y < 0 ? gen.spawn[1] : y; H.vy = 0 }
    H.sp = Math.hypot(H.vx, H.vz)
  }
  // Сытость, лечение, лава.
  function stepBody(dt) {
    const H = S.hero
    if (H.hurtT > 0) H.hurtT -= dt
    if (creative) return
    if (H.lava && (S.lavaT -= dt) <= 0) { S.lavaT = 0.5; hurt(2, H.x, H.z, 'lava') }
    H.food = Math.max(0, H.food - dt * bal.hunger * (H.run ? 2.2 : 1) / 26)
    if (H.food <= 0) { if ((S.hungerT += dt) >= 4) { S.hungerT = 0; if (H.hp > 2) hurt(1, H.x, H.z, 'hunger'); emit('hungry', {}) } }
    else if (H.food >= 14 && H.hp < H.max) { if ((S.healT += dt) >= 3.5) { S.healT = 0; H.hp = Math.min(H.max, H.hp + 1); H.food = Math.max(0, H.food - 0.3) } }
  }

  // ---------- руки ----------
  const tierOf = (k) => (k && IT[k] && IT[k].kind === 'pick' ? IT[k].tier : 0)
  const dmgOf = (k) => (k && IT[k] && IT[k].dmg ? IT[k].dmg : HAND_DMG)
  // Сколько секунд ломать блок тем, что в руке (Infinity: не сломать). Топор ускоряет только дерево.
  function breakTime(id, k) {
    const b = BL[id]
    if (!b || b.hard < 0) return Infinity
    const tier = tierOf(k)
    if (b.tier > tier) return Infinity
    if (creative) return 0
    const axe = k && IT[k] && IT[k].kind === 'axe' && b.mat === 'wood' ? IT[k].tier : 0
    return b.hard / ((axe ? AXE_WOOD[axe] : (b.mat === 'rock' || b.mat === 'metal' ? PICK_ROCK : PICK_OTHER)[tier]) * bal.mining)
  }
  // why: hero (руками), fall (растение без опоры), boom (взрыв), fell (ствол упавшего дерева; own: срубил герой),
  // decay (опавшая листва и то, что само осыпалось в живом мире).
  function breakBlock(x, y, z, why = 'hero', own = false) {
    const id = world.get(x, y, z), b = BL[id]
    if (!id || !b || b.hard < 0 || b.liquid) return false
    const i = world.idx(x, y, z), trunk = phys.on && phys.trunk(id) && !S.placed.has(i)
    world.set(x, y, z, 0)
    unmark(i)
    if (b.station) stations.changed()
    // Живой мир: вода приходит по шагам, соседи клетки просыпаются (песок сыплется, дерево падает).
    if (phys.on) { phys.wet(x, y, z); phys.touch(x, y, z) } else world.flood(x, y, z)
    let drop = b.drop === undefined ? b.key : b.drop
    if (b.mat === 'leaf' && b.see === 1 && why === 'hero') { const r = R(); drop = r < 0.1 ? 'apple' : r < 0.22 ? 'stick' : '' }
    else if (b.mat === 'leaf' && b.see === 1 && why === 'decay') { const r = phys.rnd(); drop = r < 0.06 ? 'apple' : r < 0.14 ? 'stick' : '' }
    // A falling house or slab with no free falling body breaks apart into chips: nothing drops.
    else if (why === 'crumble') drop = ''
    if (b.key === 'relic') { const n = S.relics.findIndex((p) => p[0] === x && p[1] === y && p[2] === z); if (n >= 0 && !S.found.includes(n)) { S.found.push(n); S.score += 100; emit('relic', { n: S.found.length, of: S.relics.length, x, y, z }) } }
    // С drops добыча выпадает телом (подбор и счёт цели в genre-blocks-drops.js), иначе сразу в рюкзак.
    const body = bodies && why !== 'boom' && drop ? drops.spawn(drop, 1, x + 0.5, y + 0.5, z + 0.5, { own: why === 'hero' || why === 'fall' || (why === 'fell' && own) }) : null
    const got = !bodies && why !== 'boom' && drop && !creative ? give(drop, 1) : 0
    if (why === 'hero') S.stats.broken++
    // Взрыв в живом мире ломает до двух сотен клеток разом: вид получает их списком в событии explode.
    if (!(phys.on && why === 'boom')) emit('break', { x, y, z, key: b.key, mat: b.mat, see: b.see, drop: got || body ? drop : '', why })
    if (got) { emit('pickup', { key: drop, n: 1, x: x + 0.5, y: y + 0.5, z: z + 0.5 }); goal.got(drop, 1) }
    // Растение без опоры падает следом.
    const up = BL[world.get(x, y + 1, z)]
    if (up && up.see === 3) breakBlock(x, y + 1, z, why === 'boom' ? 'boom' : 'fall')
    if (trunk) phys.cut(x, y, z, why === 'hero' || (why === 'fell' && own))
    return true
  }
  function placeBlock(x, y, z, k) {
    const id = idOf[k], b = BL[id]
    if (id === undefined || !b || !world.inside(x, y, z) || y < 1 || y >= world.H - 1) return false
    const was = world.get(x, y, z), wb = BL[was]
    if (was && !(wb.liquid || wb.see === 3)) return false
    const H = S.hero
    if (b.solid && x + 1 > H.x - HERO_W && x < H.x + HERO_W && y + 1 > H.y && y < H.y + HERO_H && z + 1 > H.z - HERO_W && z < H.z + HERO_W) return false
    if (b.solid && mobs.inCell(x, y, z)) return false
    // Растение ставится только на опору.
    if (b.see === 3 && !world.solid(x, y - 1, z)) return false
    world.set(x, y, z, id)
    if (b.build) mark(world.idx(x, y, z), k)
    if (b.station) stations.changed()
    S.stats.placed++
    emit('place', { x, y, z, key: k, mat: b.mat })
    phys.touch(x, y, z)
    return true
  }
  function stepHands(dt, inp) {
    const H = S.hero, held = S.slots[S.hot], k = held ? held.k : ''
    lookDir(dvec)
    const ex = H.x, ey = eye(), ez = H.z, reach = creative ? REACH_FREE : REACH
    S.aim = world.ray(ex, ey, ez, dvec[0], dvec[1], dvec[2], reach)
    S.aimMob = mobs.under(ex, ey, ez, dvec, Math.min(HIT_REACH, S.aim ? S.aim.dist : HIT_REACH))
    if (S.swing > 0) S.swing -= dt
    if (S.useT > 0) S.useT -= dt
    if (S.dig.cd > 0) S.dig.cd -= dt
    const a = S.aim, D = S.dig
    // Свежее нажатие «использовать»: бочонок поджигает только оно (удержание после установки не поджигает).
    const fresh = !!inp.use && !usePrev
    usePrev = !!inp.use
    if (inp.dig && S.aimMob) {
      D.p = 0
      if (S.swing <= 0) { S.swing = 0.42; emit('swing', { hit: true }); mobs.damage(S.aimMob, dmgOf(k), dvec[0], dvec[2]) }
    } else if (inp.dig && a) {
      // Прицел соскочил на соседний блок и вернулся за 0,4 с (дрогнула рука, палец): прогресс прежнего блока цел.
      if (a.x !== D.x || a.y !== D.y || a.z !== D.z) {
        const back = D.old && D.old.x === a.x && D.old.y === a.y && D.old.z === a.z && S.t - D.old.t < 0.4 ? D.old.p : 0
        D.old = D.y >= 0 && D.p > 0 ? { x: D.x, y: D.y, z: D.z, p: D.p, t: S.t } : D.old
        D.x = a.x; D.y = a.y; D.z = a.z; D.p = back
      }
      const time = breakTime(a.id, k)
      if (time === Infinity) { D.p = 0; if (BL[a.id].hard >= 0 && S.t - needT > 1.5) { needT = S.t; emit('needTool', { key: BL[a.id].key, tier: BL[a.id].tier }) } }
      else if (creative) { if (D.cd <= 0) { D.cd = 0.2; S.swing = 0.2; breakBlock(a.x, a.y, a.z) } }
      else {
        D.p += time <= 0 ? 1 : dt / time
        if (S.t - digT > 0.24) { digT = S.t; emit('dig', { x: a.x, y: a.y, z: a.z, nx: a.nx, ny: a.ny, nz: a.nz, key: BL[a.id].key, mat: BL[a.id].mat, see: BL[a.id].see, p: Math.min(1, D.p) }) }
        if (D.p >= 1) { D.p = 0; D.y = -1; breakBlock(a.x, a.y, a.z) }
      }
    } else { D.p = 0; if (inp.dig && S.swing <= 0) { S.swing = 0.35; emit('swing', { hit: false }) } }
    if (!inp.use || S.useT > 0) return
    const it = IT[k]
    if (it && it.kind === 'food') {
      if (H.food >= 20 && H.hp >= H.max) return
      H.food = Math.min(20, H.food + it.food); H.hp = Math.min(H.max, H.hp + 1)
      take(k, 1); S.useT = 0.6
      emit('eat', { key: k, food: r1(H.food) })
      return
    }
    if (!a) return
    if (BL[a.id].key === 'relic') { S.useT = 0.3; breakBlock(a.x, a.y, a.z); return }
    // Бочонок пороха (живой мир): «использовать» по нему поджигает фитиль; блок к нему так не ставится.
    if (phys.on && BL[a.id].boom) { if (fresh && phys.light(a.x, a.y, a.z)) { S.useT = 0.3; S.swing = 0.2 } return }
    // Станок: «использовать» по нему открывает его рецепты (окно рюкзака в режиме станка); блок к нему так не ставится.
    if (stations.on && BL[a.id].station) { if (fresh) { S.useT = 0.3; emit('station', { kind: BL[a.id].station, x: a.x, y: a.y, z: a.z }) } return }
    if (idOf[k] === undefined) return
    const plant = BL[a.id].see === 3
    if (placeBlock(plant ? a.x : a.x + a.nx, plant ? a.y : a.y + a.ny, plant ? a.z : a.z + a.nz, k)) { S.useT = 0.22; S.swing = 0.2; take(k, 1) }
  }

  function step(dt, inp = {}) {
    ev.length = 0
    dt = Math.min(0.05, Math.max(0, dt || 0))
    if (!dt) return ev
    S.t += dt
    if (!S.lost) { stepHero(dt, inp); if (!S.won) stepHands(dt, inp) }
    drops.step(dt)
    phys.step(dt)
    stations.step(dt)
    stepClock(dt)
    mobs.step(dt)
    if (!S.lost) { stepBody(dt); goal.check() }
    return ev
  }

  // Состояние для бота и Golem.test.state: числа, строки, списки; bot — подсказка проходчику (genre-blocks-nav.js).
  function snapshot() {
    const H = S.hero, inv = {}, P = T.time.day + T.time.night, st = stations.snap()
    for (const s of S.slots) if (s) inv[s.k] = (inv[s.k] || 0) + s.n
    const a = S.aim
    return {
      t: r1(S.t), mode: T.mode, x: r2(H.x), y: r2(H.y), z: r2(H.z), yaw: r4(H.yaw), pitch: r4(H.pitch), hp: Math.round(H.hp), max: H.max, food: r1(H.food), ground: H.ground, water: H.water, fly: H.fly,
      won: S.won, lost: S.lost, why: S.why, free: S.free, day: S.day, nights: S.nights, phase: S.phase, clock: r1(S.clock), left: r1(S.phase === 'night' ? P - S.clock : T.time.day - S.clock), light: r2(daylight()),
      hot: S.hot, held: S.slots[S.hot] ? S.slots[S.hot].k : '', slots: S.slots.slice(0, HOT).map((s) => (s ? s.k : '')), inv, craftable: craftable().map((r) => r.out),
      goal: goal.snap(), aim: a ? { x: a.x, y: a.y, z: a.z, key: BL[a.id].key, d: r2(a.dist) } : null, aimMob: S.aimMob ? S.aimMob.id : 0, dig: r2(S.dig.p),
      mobs: mobs.near(10), drops: drops.list.length, drop: drops.near(), falling: phys.falling.length, fuses: phys.fuses.length, station: { bench: st.bench, furnace: st.furnace }, jobs: st.jobs, broken: S.stats.broken, placed: S.stats.placed, kills: S.stats.kills, built: S.builtAll, score: S.score, edits: world.edits.size, relics: S.relics.length - S.found.length,
      bot: nav.hint(),
    }
  }
  // Точки проверки: night — сумерки с мечом и досками в руках; last — последний шаг цели с припасами.
  function focus(name) {
    if (!FOCUS.includes(name) || creative) return false
    reset(S ? S.run : 0)
    for (const [k, n] of [['sword_stone', 1], ['pick_stone', 1], ['planks', 32], ['apple', 4], ['dirt', 16]]) give(k, n)
    if (name === 'last' && T.goals.length) {
      S.goal.i = T.goals.length - 1
      goal.begin()
      const g = T.goals[S.goal.i]
      if (g.type === 'survive') { S.goal.got = g.nights - 1; S.clock = T.time.day * 0.9; S.day = g.nights }
    } else S.clock = T.time.day * 0.95
    S.phase = phaseOf()
    ev.length = 0
    return true
  }

  Object.assign(sim, {
    step, reset, snapshot, focus, exportSave, saveFits, respawn, hurt, give, take, count, room, swap, pick, craft, craftable, can, built, breakBlock, placeBlock, breakTime, daylight, lookDir, eye,
    goal, mobs, nav, drops, phys, stations, mark, unmark, bodies, usable, focusNames: creative ? [] : FOCUS,
    // Свободная игра после победы: цели сняты, мир тот же.
    setFree() { S.free = true; S.won = false },
    // Для своего кода (genre-blocks-extend.js): победа, поражение, время суток.
    win() { if (S.won || S.lost) return false; S.won = true; emit('won', {}); return true },
    lose(why) { if (S.won || S.lost) return false; S.hero.hp = 0; S.lost = true; S.why = why || 'extra'; goal.died(); emit('lost', { why: S.why }); return true },
    setTime(name) { if (creative || !['day', 'dusk', 'night'].includes(name)) return false; S.clock = name === 'night' ? T.time.day - 0.05 : name === 'dusk' ? T.time.day * 0.86 - 0.05 : T.time.day + T.time.night - 0.05; return true },
    get events() { return ev }, get rnd() { return R },
  })
  reset(opt.run || 0, opt.save || null)
  return sim
}
