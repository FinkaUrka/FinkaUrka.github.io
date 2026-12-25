/*
 * genre-side-view.js: вид движка genre-side.js на Phaser и look2d. Уровень клетками Phaser Tilemap кусками по 48
 * столбцов (рисуются только видимые клетки; раннер без конца достраивает куски впереди и убирает позади), параллакс
 * неба и слоёв look2d за камерой, волны низа пропасти, деревья и камни сеттинга, флаги, выход или финиш, пружины,
 * ускорители, барьеры; монеты, предметы, сердца, оружие на пути; платформы, враги, босс, пули, решётки запертой арены,
 * метки дождя босса. Герой с кадрами по состоянию, сжатие при прыжке и посадке (Kenney Starter Kit 3D Platformer),
 * мигание после удара. Камера ведёт героя с запасом по ходу, на арене стоит на ней. Отклик на каждое событие игры:
 * L.juice (juice2d), Golem.vfx, звук темы или набора. Телефон вертикально: уровень над кнопками, сверху небо.
 *
 *   const V = makeView(scene, L, T, eng)   V.build(lv, sim)  V.update(dt)  V.feel(events)  V.add(obj, at)
 */
import { TILE, SOLID, tileAt } from './genre-side-level.js'
import { makeChars, HERO_FRAMES } from './genre-side-art.js'
import { makeTiles, TI } from './genre-side-tiles.js'
import { foeDims } from './genre-side-foes.js'
import { makeScenery } from './genre-side-scenery.js'

const { E, G: GR, P, B, H, S: SPK, L: LQ, X } = TILE
const CH = 48
const TREES = { nature: ['tree', 'bush', 'tree', 'pine'], medieval: ['pine', 'pine', 'bush', 'tree'], fantasy: ['tree', 'birch', 'bush', 'tree'], desert: ['bush', 'bush', 'tree', 'bush'], underwater: ['bush', 'bush', 'bush', 'bush'], modern: ['tree', 'bush', 'tree', 'bush'], hell: ['dead', 'dead', 'dead', 'dead'] }
const SHOT = { pistol: 'pistol', rifle: 'rifle', shotgun: 'shotgun', laser: 'laser', blaster: 'laser', plasma: 'laser', launcher: 'shotgun', musket: 'musket', bow: 'bow', crossbow: 'bow', harpoon: 'bow', staff: 'laser' }

export function layoutOf(W, H, T, L) {
  const retro = !!L.look.retro, u = Math.max(1, L.unit || 1)
  let ts = retro ? 16 : H > W ? W / 10.5 : H / 12.5
  if (!retro) ts = Math.max(12, Math.floor(ts / u) * u)
  return { ts, portrait: H > W * 1.05 }
}

export function makeView(scene, L, T, eng) {
  const Ph = globalThis.Phaser, G = globalThis.Golem
  const W = scene.scale.width, Hh = scene.scale.height
  const { ts, portrait } = layoutOf(W, Hh, T, L)
  const Pal = L.palette, J = L.juice, hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  // Крутится только круглая монета; свой вид монет темы (coin) только покачивается.
  const spin = !T.coin || (T.coin.kind === 'coin' && !T.coin.px)
  const A = makeChars(scene, L, T, ts), K = makeTiles(scene, L, T, ts)
  // Задний план слоями (облака, горы, холмы, опушка) вместо кругов и треугольников look2d; null — слои look2d.
  const scenery = makeScenery(scene, L, T, W, Hh)
  const cam = scene.cameras.main
  let lv = null, sim = null, chunks = new Map(), foes = new Map(), plats = [], bullets = [], hero = null, boss = null, gates = [], warns = [], addList = []
  let camX = 0, camY = 0, sq = [1, 1], under = null
  const packed = (id) => { const r = globalThis.__golemPixelfx; return !(r || globalThis.__golemPixelfxReady) || !!(r && r.fx && r.fx[id]) }
  const vfx = (id, x, y, o) => { if (eng.fast || !G.vfx || !G.vfx.play || !packed(id)) return; try { G.vfx.play(id, Object.assign({ scene, x, y, palette: 'style', scale: Math.max(1, Math.round(ts / 56)) }, o)) } catch (_) {} }
  const wx = (x) => x * ts, wy = (y) => y * ts

  // ---------- клетки ----------
  const ground = (t) => SOLID[t] && t !== X
  // Вид сбоку для L.juice: куски и гильзы падают на верх твёрдой клетки под точкой, следов на плитках нет.
  if (J && J.side) J.side({ ground: (x, y) => { if (!lv) return null; const c = Math.floor(x / ts); for (let r = Math.max(0, Math.floor(y / ts)); r < lv.h; r++) if (SOLID[tileAt(lv, c, r)]) return r * ts; return null } })
  function tileIndex(c, r) {
    const t = tileAt(lv, c, r)
    if (t === E) return -1
    if (t === GR) {
      const up = tileAt(lv, c, r - 1)
      if (!ground(up)) { const l = ground(tileAt(lv, c - 1, r)) || c <= 0, rr = ground(tileAt(lv, c + 1, r)) || c >= lv.w - 1; return l && rr ? TI.top : !l && !rr ? TI.topLR : !l ? TI.topL : TI.topR }
      if (r + 1 < lv.h && !ground(tileAt(lv, c, r + 1)) && tileAt(lv, c, r + 1) !== LQ) return TI.under
      // Глубина под верхом: земля темнеет вниз (genre-side-tiles.js, TI.mid, deep, core).
      let dp = 1; while (dp < 4 && ground(tileAt(lv, c, r - dp - 1))) dp++
      return dp >= 4 ? TI.core : dp === 3 ? TI.deep : dp === 2 ? TI.mid : (c * 7 + r * 3) % 5 === 0 ? TI.body2 : TI.body
    }
    if (t === P) { const l = tileAt(lv, c - 1, r) === P, rr = tileAt(lv, c + 1, r) === P; return l && rr ? TI.plat : !l && !rr ? TI.platLR : !l ? TI.platL : TI.platR }
    if (t === B) return TI.brick
    if (t === H) return TI.ladder
    if (t === SPK) return TI.spikes
    if (t === X) return TI.crate
    if (t === LQ) return tileAt(lv, c, r - 1) === LQ ? TI.liq : TI.liqTop
    return -1
  }
  function makeChunk(ci) {
    const c0 = ci * CH, c1 = Math.min(lv.w, c0 + CH), objs = []
    if (c1 <= c0) return null
    const data = []
    for (let r = 0; r < lv.h; r++) { const row = []; for (let c = c0; c < c1; c++) row.push(tileAt(lv, c, r) === B && sim.S.broken[c * lv.h + r] ? -1 : tileIndex(c, r)); data.push(row) }
    const map = scene.make.tilemap({ data, tileWidth: ts, tileHeight: ts })
    const set = map.addTilesetImage('side', K.set, ts, ts, 1, 2)
    const layer = map.createLayer(0, set, c0 * ts, 0).setDepth(0)
    objs.push(layer)
    // Волны на поверхности низа пропасти.
    if (lv.hazard !== 'pit' && lv.hazard !== 'spikes') {
      for (let c = c0; c < c1; c++) {
        if (tileAt(lv, c, lv.h - 2) !== LQ || tileAt(lv, c - 1, lv.h - 2) === LQ && c > c0) continue
        let n = 0
        while (c + n < c1 && tileAt(lv, c + n, lv.h - 2) === LQ) n++
        const w = scene.add.tileSprite(c * ts, (lv.h - 2) * ts - ts * 0.15, n * ts, ts * 0.5, K.wave()).setOrigin(0, 0).setDepth(6)
        w.liquid = true; objs.push(w)
        if (lv.hazard === 'lava' && !eng.low && !L.look.retro && L.look.style2d !== 'pixel') objs.push(L.glow ? L.glow(c * ts + (n * ts) / 2, (lv.h - 1.5) * ts, { color: '#ff7a1a', r: n * ts * 0.6 }) : null)
      }
    }
    // Окружение сеттинга, флаги, выход, пружины, ускорители, барьеры, предметы.
    const kinds = TREES[T.setting]
    for (const d of lv.decor) if (d.x >= c0 && d.x < c1) {
      if (kinds && !eng.low) objs.push(L.tree(wx(d.x), wy(d.y), { kind: kinds[d.k % kinds.length], size: Math.round(ts * (d.k % 2 ? 2.2 : 2.8)) }).setDepth(-5))
      else objs.push(L.sprite(wx(d.x), wy(d.y), d.k % 2 ? 'rock' : 'crate', { size: ts * 0.9 }).setOrigin(0.5, 1).setDepth(-5))
    }
    const at = (o) => o.x >= c0 && o.x < c1
    const items = []
    lv.checks.forEach((o, i) => { if (at(o)) { const f = scene.add.image(wx(o.x), wy(o.y), K.flag()).setOrigin(0.5, 1).setDepth(4); f.check = i; if (i > sim.S.checkI) f.setTint(0x8a8f9a); items.push(f); objs.push(f) } })
    if (lv.exit && at(lv.exit)) objs.push(scene.add.image(wx(lv.exit.x), wy(lv.exit.y), T.mode === 'run' ? K.finish() : K.exit()).setOrigin(0.5, 1).setDepth(3))
    for (const s of lv.springs) if (at(s)) { const im = scene.add.image(wx(s.x), wy(s.y), K.spring()).setOrigin(0.5, 1).setDepth(8); im.spring = s; items.push(im); objs.push(im) }
    for (const s of lv.boosts) if (at(s)) objs.push(scene.add.image(wx(s.x), wy(s.y), K.boost()).setOrigin(0.5, 1).setDepth(8))
    for (const z of lv.hazards) if (at(z)) objs.push(scene.add.image(wx(z.x + z.w / 2), wy(z.y + z.h), z.kind === 'bar' ? K.bar() : K.hurdle()).setOrigin(0.5, 1).setDepth(9).setDisplaySize(ts * (z.kind === 'bar' ? 0.9 : 0.9), ts * z.h))
    const pick = (list, key, tag, k) => list.forEach((o, i) => { if (at(o) && !sim.S.taken[tag][i]) { const im = scene.add.image(wx(o.x), wy(o.y), typeof key === 'function' ? key(o) : key).setDepth(10); im.tag = tag; im.i = i; im.ph = i * 0.7; items.push(im); objs.push(im) } })
    pick(lv.coins, K.coin(), 'c'); pick(lv.items, K.item(), 'i'); pick(lv.hearts, K.heart(), 'h')
    pick(lv.guns, (o) => A.hero.gunKey(T.weapons[o.k].type), 'g')
    return { ci, c0, c1, objs, layer, items }
  }
  function dropChunk(ch) { for (const o of ch.objs) if (o && o.destroy) o.destroy() }
  function chunksFor() {
    const a = Math.max(0, Math.floor(camX / ts / CH) - 1), b = Math.floor((camX + W) / ts / CH) + 1
    for (let ci = a; ci <= b; ci++) if (!chunks.has(ci) && ci * CH < lv.w) { const c = makeChunk(ci); if (c) chunks.set(ci, c) }
    for (const [ci, c] of chunks) if (ci < a - 1 || ci > b + 1 || (lv.endless && c.c1 < lv.w && c.c1 - c.c0 < CH)) { dropChunk(c); chunks.delete(ci) }
  }

  // ---------- сборка ----------
  function build(level, s) {
    for (const c of chunks.values()) dropChunk(c)
    chunks = new Map()
    for (const f of foes.values()) f.destroy()
    foes = new Map()
    for (const o of [...plats, ...bullets, ...gates, ...warns]) o.destroy()
    plats = []; bullets = []; gates = []; warns = []
    if (hero) hero.destroy()
    if (boss) { boss.destroy(); boss = null }
    if (under) { if (under.cave) under.cave.destroy(); under.destroy() }
    lv = level; sim = s
    const bodyC = G.looks.shade(G.looks.mix(Pal.path, Pal.rock, 0.4), -0.5)
    under = scene.add.rectangle(0, lv.h * ts, Math.max(W, lv.w * ts) * 4, Hh * 2, hex(bodyC)).setOrigin(0, 0).setDepth(-8)
    // Пещеры: тёмная каменная стена за клетками вместо неба.
    if (lv.ceil) { const cave = scene.add.rectangle(-W, -ts * 8, lv.w * ts + W * 2, (lv.h + 8) * ts, hex(G.looks.mix(bodyC, '#0b0a14', 0.55)), T.setting === 'hell' ? 0.2 : 0.86).setOrigin(0, 0).setDepth(-7); under.cave = cave }
    hero = scene.add.sprite(0, 0, A.hero.key, 0).setOrigin(0.5, A.hero.ay).setDepth(30)
    // Живое лицо (look2d-face.js): глаза на кадре моргают и смотрят на ближайшего врага; ?gface=0 без него.
    if (L.face) L.face(hero, { role: 'hero', sway: false })
    // Рисунки врагов и босса заранее: без рывка, когда первый выходит на экран.
    T.enemies.forEach((f, k) => A.foe(k))
    if (lv.boss) A.boss()
    lv.plats.forEach((p) => plats.push(scene.add.image(0, 0, K.platform(p.w, p.kind === 'fall')).setOrigin(0, 0).setDepth(12)))
    camX = Math.max(0, wx(s.S.hero.x) - W * 0.38); camY = camTarget(); cam.setScroll(camX, camY)
    chunksFor()
    for (const a of addList) place(a)
  }

  // ---------- кадр ----------
  // По высоте уровень прижат к низу экрана (телефон вертикально: над кнопками), вверх камера идёт за высоким прыжком.
  function camTarget() {
    const levelH = lv.h * ts, pad = portrait ? Hh * 0.22 : ts * 0.4, base = levelH + pad - Hh
    return Math.max(-ts * 6, Math.min(base, wy(sim.S.hero.y - 3.2) - ts * 0.5))
  }
  function heroFrame(Hs, t) {
    const F = HERO_FRAMES
    if (Hs.climb) return F.climb[Math.floor(Hs.y * 2.5) % 2]
    if (Hs.atkT > 0) return F.attack[Hs.atkT > 0.08 ? 0 : 1]
    if (Hs.hurtT > 1.05) return F.hurt[0]
    if (Hs.slideT > 0) return F.slide[0]
    if (Hs.duck) return F.crouch[0]
    if (!Hs.ground) return Hs.vy < 0 ? F.jump[0] : F.fall[0]
    if (Math.abs(Hs.vx) > 0.6) return F.run[Math.floor(Hs.x * 1.3) % 4]
    return F.idle[Math.floor(t * 2) % 2]
  }
  let clock = 0
  function update(dt) {
    if (!lv || !sim) return
    clock += dt
    const S = sim.S, Hs = S.hero
    // Камера: впереди по ходу больше места, на арене стоит на ней.
    let tx = wx(Hs.x) - W * (Hs.face > 0 ? 0.38 : 0.62)
    let lo = 0, hi = Math.max(0, lv.w * ts - W)
    if (S.lock) { const a = (S.lock.l + 1) * ts, b = S.lock.r * ts; if (b - a <= W) { lo = hi = (a + b) / 2 - W / 2 } else { lo = Math.max(lo, a - ts * 0.5); hi = Math.min(hi, b - W + ts * 0.5) } }
    if (lv.endless) hi = Infinity
    tx = Math.max(lo, Math.min(hi, tx))
    camX += (tx - camX) * Math.min(1, dt * (T.mode === 'run' ? 12 : 5))
    camY += (camTarget() - camY) * Math.min(1, dt * 4)
    cam.setScroll(Math.round(camX), Math.round(camY))
    if (scenery) scenery.update(camX, camY, dt)
    chunksFor()
    // Герой.
    hero.setVisible(Hs.dead <= 0)
    hero.setFrame(heroFrame(Hs, clock)).setFlipX(Hs.face < 0)
    sq[0] += (1 - sq[0]) * Math.min(1, dt * 10); sq[1] += (1 - sq[1]) * Math.min(1, dt * 10)
    hero.setPosition(wx(Hs.x), wy(Hs.y)).setScale(sq[0], sq[1])
    hero.setAlpha(Hs.hurtT > 0 && Math.floor(clock * 14) % 2 ? 0.35 : 1)
    // Предметы видимых кусков: взятые прячутся, монеты крутятся.
    for (const ch of chunks.values()) {
      for (const it of ch.items) {
        if (it.tag) { if (S.taken[it.tag][it.i]) { it.setVisible(false); continue } it.y = wy((it.tag === 'c' ? lv.coins : it.tag === 'i' ? lv.items : it.tag === 'h' ? lv.hearts : lv.guns)[it.i].y) + Math.sin(clock * 3 + it.ph) * ts * 0.06; if (it.tag === 'c' && spin) it.scaleX = Math.abs(Math.cos(clock * 3 + it.ph)) * 0.8 + 0.2 }
        else if (it.check != null && it.check <= S.checkI && it.tintTopLeft !== 0xffffff) it.clearTint()
      }
      for (const o of ch.objs) if (o && o.liquid) o.tilePositionX += dt * ts * 0.6
    }
    // Платформы.
    lv.plats.forEach((p, i) => { const [x, y] = sim.platAt(i, S.t), st = S.plats[i], shake = st && st.touch && !st.fall ? (Math.random() - 0.5) * ts * 0.06 : 0; plats[i].setPosition(wx(x) + shake, wy(y)).setVisible(!st || st.dy < lv.h + 3) })
    // Враги.
    const seen = new Set()
    S.foes.forEach((f, i) => {
      if (!f || (!f.alive && f.dead > 0.05) || Math.abs(f.x - Hs.x) > W / ts + 6) return
      seen.add(i)
      let sp = foes.get(i)
      if (!sp) { const a = A.foe(f.k); sp = scene.add.sprite(0, 0, a.key, 0).setOrigin(0.5, a.ay).setDepth(20); const [hw, hh] = foeDims(T.enemies[f.k], T.mode === 'gun'); sp.setScale(Math.max(hh * ts * 1.15 / a.fh, (hw * 2 * ts) / (a.fw * 0.9))); sp.base = sp.scaleX; foes.set(i, sp); if (L.face) L.face(sp, { role: 'enemy', sway: false }); if (f.spawned && J.pop) J.pop(sp) }
      sp.setPosition(wx(f.x), wy(f.y)).setFlipX(f.face > 0)
      sp.setFrame(Math.floor((f.kind === 'flyer' ? clock * 6 : f.x * 2.2) + i) % 2)
      if (f.st === 'wind') sp.setTint(0xff8080); else if (f.hurtT > 0) sp.setTintFill(0xffffff); else sp.clearTint()
    })
    for (const [i, sp] of foes) if (!seen.has(i)) { sp.destroy(); foes.delete(i) }
    // Босс.
    const Bs = S.boss
    if (Bs && Bs.alive) {
      if (!boss) { const a = A.boss(); boss = scene.add.sprite(0, 0, a.key, 0).setOrigin(0.5, a.ay).setDepth(22); boss.setScale((Bs.hh * ts * 1.12) / a.fh); boss.base = boss.scaleX; if (L.face) L.face(boss, { role: 'enemy', sway: false }) }
      boss.setPosition(wx(Bs.x), wy(Bs.y)).setFlipX(Bs.face > 0).setFrame(Math.floor(clock * (Bs.move === 'charge' ? 10 : 3)) % 2)
      if (Bs.move === 'stun') boss.setTint(0xb0b0ff); else if (Bs.move === 'charge-wind') boss.setTint(Math.floor(clock * 12) % 2 ? 0xff6060 : 0xffffff); else if (Bs.hurtT > 0 && T.mode !== 'gun') boss.setTintFill(0xffffff); else boss.clearTint()
      boss.angle = Bs.move === 'stun' ? Math.sin(clock * 10) * 4 : 0
    } else if (boss && !(Bs && !Bs.alive && boss.alpha > 0.05)) { boss.destroy(); boss = null }
    // Пули.
    while (bullets.length < S.bullets.length) bullets.push(scene.add.image(0, 0, K.bullet(false, T.weapons[0] && T.weapons[0].type)).setDepth(40))
    bullets.forEach((im, i) => {
      const b = S.bullets[i]
      if (!b) { im.setVisible(false); return }
      const key = b.foe ? K.bullet(true) : K.bullet(false, T.weapons[S.hero.gun] && T.weapons[S.hero.gun].type)
      if (im.texture.key !== key) im.setTexture(key)
      im.setVisible(true).setPosition(wx(b.x), wy(b.y)).setRotation(Math.atan2(b.vy, b.vx))
    })
    // Решётки запертой арены.
    if (S.lock && !gates.length) for (const c of [S.lock.l, S.lock.r]) { const g = scene.add.image(wx(c), -ts * 2, K.gate(lv.h + 2)).setOrigin(0, 0).setDepth(25); g.y = -ts * (lv.h + 4); scene.tweens.add({ targets: g, y: -ts * 2, duration: eng.fast ? 0 : 380, ease: 'Bounce.out' }); gates.push(g) }
    if (!S.lock && gates.length) { for (const g of gates) { scene.tweens.add({ targets: g, y: -ts * (lv.h + 4), duration: 300, onComplete: () => g.destroy() }) } gates = [] }
    for (const w of warns) w.alpha = 0.4 + 0.4 * Math.sin(clock * 20)
  }

  // ---------- отклик ----------
  const sound = (k, n, o) => eng.sound(k, n, o)
  const foeSprite = (x, y) => { let best = null, bd = 1e9; for (const sp of foes.values()) { const d = Math.abs(sp.x - wx(x)) + Math.abs(sp.y - wy(y)) * 0.3; if (d < bd) { bd = d; best = sp } } return bd < ts * 2.5 ? best : null }
  // Ретро (8, 16, 32 бит): искр и пыли втрое меньше — крупные точки сетки не застилают героя (04.12).
  const burst = (x, y, o) => J.burst(x, y, L.look.retro ? Object.assign({}, o, { count: Math.max(1, Math.round(((o && o.count) || 14) / 3)) }) : o)
  // Подбор в ретро: кольцо и надпись без луча и вспышки звёзд (на крупной сетке они закрывали героя).
  const pickup = (x, y, o) => { if (!L.look.retro) return J.pickup(x, y, o); J.ring(x, y, { color: o.color, size: ts * 1.6 }); burst(x, y, { kind: 'star', colors: [o.color, '#ffffff'], count: 6 }); if (o.text) J.text(x, y - ts * 0.4, o.text, { color: o.color, size: 22 }) }
  function feel(events) {
    if (!lv) return
    for (const e of events) {
      const x = e.x != null ? wx(e.x) : hero.x, y = e.y != null ? wy(e.y) : hero.y
      switch (e.type) {
        case 'jump': sq = [0.72, 1.3]; burst(x, y, { kind: 'dot', colors: ['#ffffff', Pal.path], count: e.double ? 10 : 6 }); if (e.double) J.ring(x, y - ts * 0.5, { color: '#ffffff', size: ts * 1.6 }); sound('jump', 'jump', { vol: 0.5, pitch: e.double ? 1.3 : 1 }); break
        case 'land': sq = [1.25, 0.78]; burst(x, y, { kind: 'dot', colors: ['#ffffff', Pal.path], count: 5 }); sound('land', 'land', { vol: 0.35 }); break
        case 'coin': burst(x, y, { kind: 'star', colors: [Pal.gold, '#ffffff'], count: 5 }); sound('coin', 'coin', { vol: 0.45 }); break
        case 'item': pickup(x, y, { text: e.need ? e.n + '/' + e.need : '+1', color: Pal.gold, sound: false }); if (!L.look.retro) vfx('pickups/collect-burst', x, y); sound('item', 'gem', { vol: 0.8 }); eng.say(e.need && e.need - e.n === 3 ? '+3' : ''); break
        case 'heart': pickup(x, y, { text: '❤', color: Pal.danger, sound: false }); sound('item', 'heal', { vol: 0.8 }); break
        case 'weapon': J.levelUp && J.levelUp(x, y, { text: e.name }); eng.banner(e.name, '', false, 1.4); sound('item', 'powerup'); break
        case 'stomp': { const sp = e.boss ? boss : foeSprite(e.x, e.y + 0.5); if (sp) J.squash ? J.squash(sp, 0.5) : null; burst(x, y, { kind: 'star', colors: ['#ffffff', Pal.gold], count: 8 }); J.hitstop && J.hitstop(45); sound('stomp', 'pop', { vol: 0.8 }); break }
        case 'kill': { const sp = foeSprite(e.x, e.y + 0.4); if (sp) { foes.forEach((v, k) => { if (v === sp) foes.delete(k) }); J.kill(sp, {}) } vfx('spawn/poof', x, y); J.text(x, y - ts * 0.6, '+100', { size: Math.round(ts * 0.45), color: Pal.gold }); sound('kill', 'kill', { vol: 0.6 }); break }
        case 'hit': { const sp = foeSprite(e.x, e.y + 0.4); if (sp && J.flash) J.flash(sp, 70); if (T.mode === 'gun' && J.damage && sp) J.damage(sp, Math.round(e.dmg), { kind: 'hit' }); sound('hit', T.mode === 'gun' ? 'hit_flesh' : 'hit', { vol: 0.35 }); break }
        case 'attack': vfx('melee/sword-slash', x + e.face * ts * 0.8, y - ts * 0.7, { flip: e.face < 0 }); burst(x + e.face * ts, y - ts * 0.7, { kind: 'spark', colors: ['#ffffff'], count: 4 }); sound('attack', 'swing', { vol: 0.6 }); break
        case 'shoot': if (J.muzzle) J.muzzle(x, y, e.ang); else burst(x, y, { kind: 'spark', colors: ['#fff6c0', Pal.gold], count: 4 }); sound('shoot', ({ pistol: 'pistol', rifle: 'rifle', shotgun: 'shotgun', laser: 'laser', musket: 'musket', bow: 'bow' })[SHOT[e.gun]] || 'shoot', { vol: 0.45 }); break
        case 'impact': burst(x, y, { kind: 'spark', colors: e.foe ? [Pal.danger, '#ffffff'] : ['#fff6c0', '#ffffff'], count: 3 }); break
        case 'blast': J.explosion ? J.explosion(x, y, Math.max(0.6, Math.min(2, (ts * e.r) / 60))) : burst(x, y, { count: 16 }); sound('explode', 'explode', { vol: 0.6 }); break
        case 'reload': if (e.time >= 0.8) eng.toast(T.texts.reload, 0.6); sound('step', 'reload', { vol: e.time >= 0.8 ? 0.4 : 0.2 }); break
        case 'enemyShot': sound('enemyShot', e.boss ? 'laser' : 'shoot', { vol: 0.3, pitch: 0.8 }); break
        case 'hurt': J.hurt(1, { sound: false }); if (J.flash) J.flash(hero, 120); L.fx.shake(0.01, 200); sound('hurt', 'hurt', { vol: 0.8 }); break
        case 'fall': burst(x, wy(lv.h - 1.6), { kind: 'dot', colors: lv.hazard === 'lava' ? ['#ffb347', '#ff5a1f'] : lv.hazard === 'acid' ? ['#c8ff8a', '#5fdc3a'] : ['#ffffff', '#9fd4ff'], count: 18 }); L.fx.shake(0.012, 250); eng.toast('−1 ❤'.replace('−', '-'), 1); sound('fall', lv.hazard === 'lava' ? 'explode' : lv.hazard === 'water' ? 'splash' : 'loss', { vol: 0.7 }); break
        case 'respawn': J.beam && J.beam(x, y, { color: Pal.accent }); vfx('spawn/respawn-beam', x, y - ts * 0.7); sq = [0.6, 1.4]; break
        case 'checkpoint': J.ring(x, y - ts, { color: Pal.accent, size: ts * 3 }); L.fx.confetti && L.fx.confetti(x, y - ts * 1.5); eng.banner(T.texts.checkpoint, '', false, 1.3); sound('checkpoint', 'levelup', { vol: 0.7 }); break
        case 'brick': { if (J.debris) J.debris(x, y, { count: 7, colors: [Pal.wood, '#d9773a'], speed: ts * 4 }); else burst(x, y, { count: 8 }); const ch = chunks.get(Math.floor(e.x / CH)); if (ch) ch.layer.putTileAt(-1, Math.floor(e.x) - ch.c0, Math.floor(e.y)); sound('brick', 'hit_stone', { vol: 0.6 }); L.fx.shake(0.004, 80); break }
        case 'bump': sound('land', 'hit_stone', { vol: 0.3 }); break
        case 'spring': { for (const ch of chunks.values()) for (const it of ch.items) if (it.spring && Math.abs(it.spring.x - e.x) < 0.5) scene.tweens.add({ targets: it, scaleY: { from: 0.4, to: 1 }, duration: 260, ease: 'Back.out' }); sq = [0.6, 1.45]; sound('spring', 'bounce', { vol: 0.7 }); break }
        case 'boost': J.ring(x, y, { color: Pal.accent, size: ts * 2 }); sound('dash', 'boost', { vol: 0.6 }); break
        case 'dash': for (let k = 1; k <= 3; k++) { const g = scene.add.sprite(hero.x - e.face * k * ts * 0.4, hero.y, hero.texture.key, hero.frame.name).setOrigin(0.5, A.hero.ay).setFlipX(hero.flipX).setAlpha(0.45 - k * 0.1).setTint(hex(Pal.accent)).setDepth(29); scene.tweens.add({ targets: g, alpha: 0, duration: 260, onComplete: () => g.destroy() }) } sound('dash', 'dash', { vol: 0.6 }); break
        case 'slide': burst(x, y, { kind: 'dot', colors: ['#ffffff', Pal.path], count: 6 }); sound('slide', 'swing', { vol: 0.4, pitch: 0.7 }); break
        case 'platShake': sound('step', 'click', { vol: 0.3 }); break
        case 'platFall': sound('step', 'debris', { vol: 0.3 }); break
        case 'hop': if (Math.abs(e.x - sim.S.hero.x) < 10) sound('step', 'bounce', { vol: 0.15, pitch: 1.3 }); break
        case 'charge': if (Math.abs(e.x - sim.S.hero.x) < 10) sound('step', 'roar', { vol: 0.3 }); break
        case 'bossStart': eng.banner(T.texts.boss, e.name || '', true, 1.8); L.fx.shake(0.012, 400); sound('boss', 'boss', { vol: 0.9 }); eng.bossStart(); break
        case 'bossMove': if (e.move === 'summon' || e.move === 'rain') vfx('arcane/mana-burst', x, y - ts * 2); break
        case 'bossStun': L.fx.shake(0.014, 300); burst(x, y - ts * 2.2, { kind: 'star', colors: [Pal.gold, '#ffffff'], count: 8 }); sound('land', 'hit_metal', { vol: 0.8 }); break
        case 'quake': L.fx.shake(0.02, 350); if (J.shockwave) J.shockwave(x, y, { size: ts * 7 }); burst(x, y, { kind: 'dot', colors: [Pal.path, '#ffffff'], count: 16 }); sound('land', 'explode', { vol: 0.6 }); break
        case 'bossHit': if (boss) { if (J.hit) J.hit(boss, 0, 1, T.mode === 'gun' ? { damage: Math.round(e.dmg) } : {}); else J.flash(boss, 90) } if (e.by !== 'shot') { J.hitstop && J.hitstop(70); L.fx.shake(0.01, 160) } sound('bossHit', 'hit_metal', { vol: 0.7 }); break
        case 'bossDown': if (J.explosion) J.explosion(x, y, Math.min(2.4, ts / 26)); vfx('explosions/big-explosion', x, y); J.slowmo && J.slowmo(0.35, 0.9); if (boss) scene.tweens.add({ targets: boss, alpha: 0, angle: 25, duration: 900 }); eng.banner(T.texts.bossDown, '', false, 2); sound('explode', 'explode', { vol: 1 }); break
        case 'spawn': vfx('spawn/spawn-portal', x, y); break
        case 'summon': J.ring(x, y - ts, { color: Pal.danger, size: ts * 4 }); break
        case 'rainWarn': for (const rx of e.xs) { const w = scene.add.rectangle(wx(rx), wy(e.y) - ts * 0.08, ts * 0.9, ts * 0.16, hex(Pal.danger)).setDepth(7); warns.push(w); scene.time.delayedCall(900, () => { w.destroy(); warns = warns.filter((q) => q !== w) }) } break
        case 'waveStart': case 'wave': eng.banner(T.texts.wave.replace('{n}', e.n), '', true, 1.3); eng.waves(true); break
        case 'waveClear': eng.banner(T.texts.clear, '➜', false, 1.6); eng.waves(false); sound('checkpoint', 'levelup', { vol: 0.6 }); break
        case 'medal': eng.banner(T.texts.medal.replace('{n}', e.n), '', false, 1.8); sound('checkpoint', 'fanfare', { vol: 0.7 }); break
        case 'need': eng.toast(T.texts.need.replace('{n}', e.n), 1.6); sound('step', 'deny', { vol: 0.5 }); break
      }
    }
  }

  // ---------- свои объекты (game.add) ----------
  function place(a) {
    const o = typeof a.obj === 'function' ? a.make() : a.obj
    if (!o) return
    if (o.getContext && !o.setPosition) { const key = 'side:add:' + (a.id || (a.id = Math.random().toString(36).slice(2))); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, o); a.cur = scene.add.image(0, 0, key).setOrigin(0.5, 1) } else a.cur = o
    if (a.cur.setPosition) a.cur.setPosition(wx(a.at.x != null ? a.at.x : 0), wy(a.at.y != null ? a.at.y : 0))
    if (a.cur.setDepth && a.cur.depth === 0) a.cur.setDepth(15)
  }
  function add(obj, at) {
    const a = { obj, at: at || {}, make: () => obj(scene, { ts, L, wx, wy }) }
    addList.push(a)
    place(a)
    return { obj: a.cur, destroy() { try { if (a.cur && a.cur.destroy) a.cur.destroy() } catch (_) {} addList = addList.filter((q) => q !== a) } }
  }

  return { build, update, feel, add, ts, portrait, get hero() { return hero }, toScreen: (x, y) => ({ x: wx(x) - cam.scrollX, y: wy(y) - cam.scrollY }) }
}
