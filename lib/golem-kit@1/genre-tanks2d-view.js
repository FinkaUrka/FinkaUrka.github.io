/*
 * genre-tanks2d-view.js: вид движка «танки сверху» (genre-tanks2d.js) на Phaser и look2d. Арена клетками строго сверху,
 * стены с высотой (верх и южная грань, глубина по y: танк за стеной прячется), кирпич крошится по прочности, сталь с
 * вмятиной, вода L.water, кусты L.tree над танками (в кустах прячешься), штабы из листа построек L.house с флагом
 * L.tex('flag'), за краем арены постройки и деревья по сеттингу. Танк объёмный стопкой срезов (genre-tanks2d-art.js):
 * корпус и башня поворачиваются отдельно, гусеницы бегут, следы на земле, тень. Туман войны своим слоем: холст по
 * клеткам (видно, разведано, не видно), растянут со сглаживанием; враги в тумане не видны. Камера: арена целиком,
 * если влезает, иначе идёт за игроками. Отклик на события игры: L.juice (выстрел, попадание, взрыв, искры рикошета,
 * обломки стен, подбор), звук темы или набора, тряска.
 *
 *   const V = makeView(scene, L, T, eng)   V.build(sim)  V.update(dt)  V.feel(events)  V.add(obj, at)  V.cs
 */
import { makeArt } from './genre-tanks2d-art.js'
import { BRICK, STEEL, WATER, BUSH, HQ, SIZE } from './genre-tanks2d-map.js'

const PICK = { repair: '#5fdc6a', shield: '#59a8ff', rapid: '#ffd23d', power: '#ff6b3d', speed: '#c86bff' }
// За краем арены по сеттингу: постройки листа town и деревья вида сверху.
const OUTSIDE = {
  nature: { houses: ['cottage_a', 'cottage_c', 'hangar_a'], trees: ['tree', 'pine', 'bush', 'birch', 'rock'] },
  modern: { houses: ['hangar_a', 'hangar_c', 'water_tower', 'tank', 'house_b'], trees: ['tree', 'bush'] },
  desert: { houses: ['hangar_f', 'hangar_h', 'tank', 'water_tower'], trees: ['rock', 'palm', 'dead', 'bush'] },
  cyberpunk: { houses: ['house_skyscraper_a', 'hangar_c', 'tank'], trees: ['bush'] },
  retro: { houses: ['hangar_a', 'cottage_e', 'water_tower'], trees: ['tree', 'bush', 'rock'] },
  medieval: { houses: ['cottage_k', 'cottage_m', 'crypt'], trees: ['tree', 'pine', 'rock'] },
  fantasy: { houses: ['cottage_o', 'cottage_r', 'fountain'], trees: ['tree', 'birch', 'bush'] },
  space: { houses: ['hangar_h', 'tank', 'water_tower'], trees: ['rock'] },
  underwater: { houses: ['crypt', 'fountain'], trees: ['rock', 'bush'] },
}
const SNOWY = { snow: 1 }
function rng(seed) { let a = (seed >>> 0) % 2147483647 || 1; return () => { a = (a * 16807) % 2147483647; return a / 2147483647 } }

// Клетка в точках экрана: вся арена с полями, иначе не меньше 30 точек (камера идёт за игроками).
export function layoutOf(W, H, T) {
  const [w, h] = SIZE[T.arena.size] || SIZE.medium
  const fit = Math.floor(Math.min(W / (w + 1.4), (H * 0.9) / (h + 1.8)))
  const min = Math.max(18, Math.round(Math.min(W, H) / 24))
  const cs = Math.max(fit, min)
  return { cs, fits: cs === fit, portrait: H > W * 1.05 }
}

export function makeView(scene, L, T, eng) {
  const Ph = globalThis.Phaser
  const W = scene.scale.width, H = scene.scale.height
  const { cs, fits } = layoutOf(W, H, T)
  const J = L.juice, Pal = L.palette
  const A = makeArt(scene, L, T, cs)
  const cam = scene.cameras.main
  const night = T.time === 'night', dusk = T.time === 'dusk', retroLook = !!L.look.retro
  const X = T.texts
  const wx = (x) => x * cs, wy = (y) => y * cs
  let sim = null, M = null, built = []
  let cells = new Map(), tanks = new Map(), shells = new Map(), picks = new Map(), bushes = [], hqs = {}, addList = []
  let prints = [], printT = 0, clock = 0, fog = null, fogKey = '', fogCtx = null, fogTex = null, fogImg = null, fogSeen = ''
  const glows = new Map()

  // ---------- арена ----------
  function wallImg(cx, cy, key) { return scene.add.image(wx(cx), wy(cy) - A.WH, key).setOrigin(0, 0).setDepth(wy(cy + 1)) }
  function build(s) {
    sim = s; M = s.M
    for (const o of built) o.destroy()
    built = []
    for (const m of [cells, tanks, shells, picks]) { for (const v of m.values()) kill(v); m.clear() }
    for (const b of bushes) b.destroy()
    bushes = []; hqs = {}
    for (const p of prints) p.destroy()
    prints = []
    for (const g of glows.values()) g.destroy()
    glows.clear()
    // За краем арены земля look2d (bg: 'floor'), поверх постройки и деревья.
    const pad = 4, aw = M.w * cs, ah = M.h * cs
    // Ночь и сумерки: тёмный слой поверх мира (свет вокруг своих танков над ним).
    if (night || dusk) built.push(scene.add.rectangle(0, 0, W, H, night ? 0x0a0c26 : 0x3a1a3a, night ? 0.5 : 0.22).setOrigin(0, 0).setScrollFactor(0).setDepth(5800))
    built.push(scene.add.tileSprite(0, 0, aw, ah, A.ground).setOrigin(0, 0).setDepth(-990))
    // Рамка арены бетоном.
    for (let x = -1; x <= M.w; x++) { built.push(wallImg(x, -1, A.rim)); built.push(wallImg(x, M.h, A.rim)) }
    for (let y = 0; y < M.h; y++) { built.push(wallImg(-1, y, A.rim)); built.push(wallImg(M.w, y, A.rim)) }
    outside(pad)
    // Вода прямоугольниками (ряды одной ширины склеены), стены, кусты, штабы.
    const done = new Uint8Array(M.w * M.h)
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
      const v = M.at(x, y), i = y * M.w + x
      if (v === WATER && !done[i]) {
        let w = 0
        while (x + w < M.w && M.at(x + w, y) === WATER && !done[y * M.w + x + w]) w++
        let h = 1
        while (y + h < M.h && [...Array(w).keys()].every((k) => M.at(x + k, y + h) === WATER && !done[(y + h) * M.w + x + k])) h++
        for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) done[(y + b) * M.w + x + a] = 1
        built.push(L.water(wx(x), wy(y), w * cs, h * cs, { kind: 'pond', depth: -980 }))
      }
      if (v === BRICK || v === STEEL) cells.set(i, wallImg(x, y, v === BRICK ? A.brick(M.hp[i]) : A.steel(M.hp[i])))
      if (v === BUSH) {
        const b = retroLook ? scene.add.image(wx(x + 0.5), wy(y + 0.5), L.tex('bush', { size: Math.round(cs * 1.3) })) : L.tree(wx(x + 0.5), wy(y + 0.5), { kind: 'bush', size: Math.round(cs * 1.35) })
        b.setDepth(wy(y + 1) + cs * 0.6)
        b.cellX = x + 0.5; b.cellY = y + 0.5
        bushes.push(b)
      }
    }
    for (const side of ['me', 'foe']) {
      const Hq = sim.S.hq[side]
      if (!Hq) continue
      const name = side === 'me' ? 'hangar_c' : 'hangar_f'
      const im = scene.add.image(wx(Hq.cx + 1), wy(Hq.cy + 2) + cs * 0.1, L.house(name, { h: cs * 2.4 })).setOrigin(0.5, 1).setDepth(wy(Hq.cy + 2))
      if (im.displayWidth > cs * 2.3) im.setScale((cs * 2.3) / im.displayWidth)
      const flag = scene.add.image(wx(Hq.cx + 1.6), wy(Hq.cy + 0.4), L.tex('flag', { size: Math.round(cs * 0.9), color: side === 'me' ? T.tank.color : T.enemies.color })).setDepth(wy(Hq.cy + 2) + 1)
      const alarm = scene.add.image(wx(Hq.cx + 1), wy(Hq.cy + 1), A.alarm).setDepth(-900).setAlpha(0)
      hqs[side] = { im, flag, alarm, hp: Hq.hp }
      built.push(im, flag, alarm)
    }
    // Ночь: свет вокруг своих танков (тёмный кадр даёт look2d по времени суток).
    camSetup()
    fogBuild()
    for (const a of addList) place(a)
  }
  // With a fixed camera a house cut by the frame edge looks like a stray box: keep houses fully in view.
  function houseFits(x, y) {
    if (!fits) return true
    const aw = M.w * cs, ah = M.h * cs, sx = aw / 2 - W / 2, sy = ah / 2 - H / 2 + cs * 0.35
    const hw = cs * 1.1, top = cs * 2.4, bot = cs * 0.5
    return wx(x) - hw > sx && wx(x) + hw < sx + W && wy(y) - top > sy && wy(y) + bot < sy + H
  }
  function outside(pad) {
    const kit = OUTSIDE[T.setting] || OUTSIDE.nature, r = rng((T.seed || 7) * 131 + M.w * 7)
    const spots = []
    for (let i = 0; i < (eng.low ? 12 : 26); i++) {
      const side = Math.floor(r() * 4), along = r()
      const d = 2.3 + r() * (pad - 2.3)
      const x = side === 0 ? -d : side === 1 ? M.w + d : -pad + along * (M.w + pad * 2)
      const y = side === 2 ? -d : side === 3 ? M.h + d : -pad + along * (M.h + pad * 2)
      if (spots.some((s) => Math.hypot(s[0] - x, s[1] - y) < 2.2)) continue
      spots.push([x, y])
      const roll = r()
      if (kit.houses.length && roll < 0.3 && houseFits(x, y)) {
        const im = scene.add.image(wx(x), wy(y), L.house(kit.houses[Math.floor(r() * kit.houses.length)], { h: cs * 2.6 })).setOrigin(0.5, 0.85).setDepth(wy(y))
        built.push(im)
      } else {
        const kind = SNOWY[T.arena.ground] && r() < 0.6 ? 'pine' : kit.trees[Math.floor(r() * kit.trees.length)]
        const t = L.tree(wx(x), wy(y), { kind, size: Math.round(cs * (kind === 'bush' || kind === 'rock' ? 1.1 : 1.9 + r() * 0.6)) })
        t.setDepth(wy(y) + cs)
        built.push(t)
      }
    }
  }
  // Камера: арена целиком (по центру) или идёт за игроками в пределах арены с полями.
  function camSetup() {
    const aw = M.w * cs, ah = M.h * cs
    if (fits) { cam.setScroll(Math.round(aw / 2 - W / 2), Math.round(ah / 2 - H / 2 + cs * 0.35)); return }
    follow(1)
  }
  function follow(k) {
    const ps = sim.players.filter((p) => p.alive)
    const list = ps.length ? ps : sim.players
    const mx = list.reduce((a, p) => a + p.x, 0) / list.length, my = list.reduce((a, p) => a + p.y, 0) / list.length
    const aw = M.w * cs, ah = M.h * cs, m = cs * 1.4
    const tx = aw + m * 2 <= W ? aw / 2 - W / 2 : Math.max(-m, Math.min(aw + m - W, wx(mx) - W / 2))
    const ty = ah + m * 2 <= H ? ah / 2 - H / 2 : Math.max(-m * 1.6, Math.min(ah + m - H, wy(my) - H / 2))
    cam.setScroll(Math.round(cam.scrollX + (tx - cam.scrollX) * k), Math.round(cam.scrollY + (ty - cam.scrollY) * k))
  }

  // ---------- туман войны ----------
  function fogBuild() {
    if (fogImg) { fogImg.destroy(); fogImg = null }
    if (!T.fog.on) return
    fogKey = 'tanks2d:fog:' + M.w + 'x' + M.h + ':' + Math.random().toString(36).slice(2, 7)
    fogTex = scene.textures.createCanvas(fogKey, M.w + 2, M.h + 2)
    fogCtx = fogTex.context
    const pix = L.look.style2d === 'pixel'
    if (fogTex.setFilter && !pix) fogTex.setFilter(Ph.Textures.FilterMode.LINEAR)
    fogImg = scene.add.image(wx(-1), wy(-1) - A.WH * 0.5, fogKey).setOrigin(0, 0).setScale(cs).setDepth(6000)
    built.push(fogImg)
    fogSeen = ''
    fogDraw()
  }
  function fogDraw() {
    const v = sim.S.vis, sig = v.join('')
    if (sig === fogSeen) return
    fogSeen = sig
    const c = fogCtx, col = night ? '6,8,20' : '18,22,30'
    c.clearRect(0, 0, M.w + 2, M.h + 2)
    c.fillStyle = 'rgba(' + col + ',0.86)'; c.fillRect(0, 0, M.w + 2, M.h + 2)
    for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
      const s = v[y * M.w + x]
      c.clearRect(x + 1, y + 1, 1, 1)
      if (s === 2) continue
      c.fillStyle = 'rgba(' + col + ',' + (s === 1 ? 0.45 : 0.86) + ')'; c.fillRect(x + 1, y + 1, 1, 1)
    }
    fogTex.refresh()
  }

  // ---------- танки ----------
  function kill(v) { if (!v) return; if (v.parts) for (const p of v.parts) p.destroy(); if (v.extra) for (const e of v.extra) e.destroy(); if (v.destroy) v.destroy() }
  function tankObj(t) {
    let o = tanks.get(t.id)
    if (o) return o
    const kind = t.pid >= 0 ? 'player' : t.kind, mark = t.team === 0 ? 'star' : t.kind === 'boss' ? 'cross' : 'band'
    const K = A.tank(kind, t.color || T.enemies.color, mark)
    const shadow = scene.add.image(0, 0, A.shadow(Math.round(t.size * 10) / 10)).setAlpha(0.9)
    const parts = [scene.add.image(0, 0, K.tracks[0][0]), scene.add.image(0, 0, K.tracks[1][0]), ...K.hull.map((k) => scene.add.image(0, 0, k)), ...K.tur.map((k) => scene.add.image(0, 0, k))]
    o = { parts, shadow, K, nh: 2 + K.hull.length, extra: [shadow], dead: false, ph: 0 }
    if (t.pid >= 0 && (night || dusk) && L.glow) { const g = L.glow(0, 0, { color: '#fff2c8', r: Math.round(cs * 2.4), depth: 5900 }); g.setAlpha(night ? 0.55 : 0.3); o.extra.push(g); o.glow = g }
    if (J.pop && !eng.fast && sim.S.t > 0.5) J.pop(parts[parts.length - 1])
    tanks.set(t.id, o)
    return o
  }
  // A wall right below the tank lifts its top face over the tank: draw the tank above that wall (not inside a bush).
  function wallBelow(t) {
    const row = Math.floor(t.y), south = row + 1
    if (M.at(Math.floor(t.x), row) === BUSH) return false
    if (south >= M.h) return true
    for (let c = Math.floor(t.x - 0.45); c <= Math.floor(t.x + 0.45); c++) { const v = M.at(c, south); if (v === BRICK || v === STEEL) return true }
    return false
  }
  function drawTank(t, o) {
    const sx = wx(t.x), sy = wy(t.y), base = wallBelow(t) ? Math.max(sy + cs * 0.45, wy(Math.floor(t.y) + 2) + cs * 0.05) : sy + cs * 0.45
    const hidden = T.fog.on && t.team !== 0 && !sim.visible(t.x, t.y) && !(T.mode === 'duel' && t.pid >= 0)
    const ph = Math.floor(t.track * 3) & 1
    o.shadow.setPosition(sx + cs * 0.06, sy + cs * 0.1).setRotation(t.hull).setDepth(base - cs * 0.9).setVisible(!hidden)
    const blink = t.inv > 0 && Math.floor(clock * 14) % 2 === 0
    const flash = t.hitT > 0.12
    o.parts.forEach((p, i) => {
      if (i < 2 && ph !== o.ph) p.setTexture(o.K.tracks[i][ph])
      p.setPosition(sx, sy - i * A.dz).setRotation(i < o.nh ? t.hull : t.tur).setDepth(base + i * 0.01).setVisible(!hidden).setAlpha(blink ? 0.45 : 1)
      if (flash && !p.flashOn) { p.flashOn = true; if (p.setTintFill) p.setTintFill(0xffffff) }
      else if (!flash && p.flashOn) { p.flashOn = false; p.clearTint() }
    })
    o.ph = ph
    if (o.glow) o.glow.setPosition(sx, sy)
    // Щит: светлое кольцо.
    if (t.fx && t.fx.shield > 0) {
      if (!o.shield) { o.shield = scene.add.image(0, 0, A.ring('#59a8ff')).setBlendMode(Ph.BlendModes.ADD); o.extra.push(o.shield) }
      o.shield.setPosition(sx, sy - A.dz * 2).setScale(1.5 + Math.sin(clock * 8) * 0.08).setDepth(base + 0.5).setVisible(!hidden)
    } else if (o.shield) o.shield.setVisible(false)
    // След гусениц на земле, пока едет.
    if (t.moving && !hidden && !eng.low && (printT <= 0)) {
      for (const s of [-1, 1]) {
        const off = (s * (t.size * cs * 0.26)), px = sx - Math.sin(t.hull) * off - Math.cos(t.hull) * cs * 0.3, py = sy + Math.cos(t.hull) * off - Math.sin(t.hull) * cs * 0.3
        const k = prints.length > 220 ? prints.shift() : scene.add.image(0, 0, A.print).setDepth(-960)
        k.setPosition(px, py).setRotation(t.hull).setAlpha(0.7)
        prints.push(k)
      }
    }
  }
  function drawTanks() {
    const seen = new Set()
    for (const t of sim.S.tanks) {
      if (!t.alive) continue
      seen.add(t.id)
      drawTank(t, tankObj(t))
    }
    for (const [id, o] of tanks) if (!seen.has(id)) { kill(o); tanks.delete(id) }
  }
  // Bushes hide enemies, but the player's own tank shows through them.
  function bushFade(dt) {
    const mine = sim.S.tanks.filter((t) => t.alive && t.pid >= 0)
    const k = Math.min(1, dt * 8)
    for (const b of bushes) {
      const near = mine.some((t) => Math.abs(t.x - b.cellX) < 1.1 && Math.abs(t.y - b.cellY) < 1.1)
      const want = near ? 0.38 : 1
      if (Math.abs(b.alpha - want) > 0.01) b.setAlpha(b.alpha + (want - b.alpha) * k)
    }
  }
  function drawShells() {
    const seen = new Set()
    for (const s of sim.S.shells) {
      seen.add(s.id)
      let im = shells.get(s.id)
      if (!im) { im = scene.add.image(0, 0, A.shell(s.heavy)).setDepth(5500); shells.set(s.id, im) }
      const hidden = T.fog.on && s.team !== 0 && !sim.visible(s.x, s.y)
      im.setPosition(wx(s.x), wy(s.y) - A.dz * 4).setRotation(Math.atan2(s.vy, s.vx)).setVisible(!hidden)
    }
    for (const [id, im] of shells) if (!seen.has(id)) { im.destroy(); shells.delete(id) }
  }
  function pickKey(kind) {
    const sz = Math.round(cs * 0.72)
    if (kind === 'repair') return L.item('hammer', { size: sz, view: 'top' })
    if (kind === 'shield') return L.tex('gem', { size: sz, color: PICK.shield })
    if (kind === 'rapid') return L.tex('bullet', { size: sz })
    if (kind === 'power') return L.tex('star', { size: sz })
    return L.item('bottle', { size: sz, view: 'top' })
  }
  function drawPicks() {
    const seen = new Set()
    for (const p of sim.S.picks) {
      seen.add(p.id)
      let im = picks.get(p.id)
      if (!im) {
        im = scene.add.image(0, 0, pickKey(p.kind)).setDepth(wy(p.y + 0.5))
        im.extra = [scene.add.image(0, 0, A.ring(PICK[p.kind] || '#ffd23d')).setDepth(-950)]
        if (J.pop && !eng.fast) J.pop(im)
        picks.set(p.id, im)
      }
      const bob = Math.sin(clock * 4 + p.id) * cs * 0.06, blink = p.life < 4 && Math.floor(clock * 8) % 2
      im.setPosition(wx(p.x), wy(p.y) - cs * 0.15 + bob).setAlpha(blink ? 0.4 : 1)
      im.extra[0].setPosition(wx(p.x), wy(p.y)).setScale(1 + Math.sin(clock * 5 + p.id) * 0.12)
    }
    for (const [id, im] of picks) if (!seen.has(id)) { kill(im); picks.delete(id) }
  }

  // ---------- кадр ----------
  function update(dt) {
    if (!sim) return
    clock += dt
    printT -= dt
    drawTanks()
    bushFade(dt)
    if (printT <= 0) printT = 0.09
    for (const p of prints) if (p.alpha > 0) p.setAlpha(Math.max(0, p.alpha - dt * 0.05))
    drawShells()
    drawPicks()
    if (!fits) follow(Math.min(1, dt * 5))
    if (fogImg && (clock % 0.12) < dt) fogDraw()
    // Штаб под огнём: красный круг мигает.
    for (const side of ['me', 'foe']) {
      const h = hqs[side], Hq = sim.S.hq[side]
      if (!h || !Hq) continue
      if (Hq.hp < h.hp) { h.hit = 0.6; h.hp = Hq.hp }
      if (h.hit > 0) h.hit -= dt
      h.alarm.setAlpha(h.hit > 0 ? 0.5 + Math.sin(clock * 20) * 0.4 : 0)
      h.flag.setY(wy(Hq.cy + 0.4) + Math.sin(clock * 3) * cs * 0.03)
    }
    for (const a of addList) if (a.cur && a.cur.setPosition && a.follow) a.cur.setPosition(wx(a.at.x), wy(a.at.y))
  }

  // ---------- отклик ----------
  const sound = (k, n, o) => eng.sound(k, n, o)
  function spriteOf(id) { const o = tanks.get(id); return o ? o.parts[o.parts.length - 1] : null }
  function wallHit(e) {
    const i = e.cy * M.w + e.cx, im = cells.get(i), x = wx(e.cx + 0.5), y = wy(e.cy + 0.5) - A.WH * 0.5
    const colors = e.kind === 'brick' ? ['#b5523b', '#7a3a2a', '#8a6a50'] : ['#9aa3ad', '#6a7078']
    if (e.down) {
      if (im) { im.destroy(); cells.delete(i) }
      if (J.debris) J.debris(x, y, { count: e.kind === 'brick' ? 6 : 4, colors, speed: 220, size: 0.9 })
      if (J.puff) J.puff(x, y, -Math.PI / 2, { count: 4, size: 0.8, colors: ['#9a8a7a', '#c8b8a0'] })
      L.fx.shake(0.004, 120)
      sound('wall', 'crash', { vol: 0.55 })
    } else {
      if (im) { im.setTexture(e.kind === 'brick' ? A.brick(e.hp) : A.steel(e.hp)); if (J.squash) J.squash(im, 0.06) }
      if (e.kind === 'steel') { if (J.sparks) J.sparks(wx(e.x), wy(e.y), null, { count: 8, speed: 380 }); sound('wall', 'hit_metal', { vol: 0.45 }) }
      else { if (J.debris) J.debris(x, y, { count: 2, colors, speed: 140, size: 0.6 }); if (J.puff) J.puff(x, y, -Math.PI / 2, { count: 2, size: 0.5, colors: ['#b8a890', '#d8c8b0'] }); sound('wall', 'hit_stone', { vol: 0.4 }) }
    }
  }
  function feel(events) {
    if (!sim) return
    for (const e of events) {
      const x = e.x != null ? wx(e.x) : W / 2, y = e.y != null ? wy(e.y) : H / 2
      switch (e.type) {
        case 'shot': {
          const o = tanks.get(e.id)
          const top = o ? o.parts[o.parts.length - 2] : null
          if (J.tankShot && top && !eng.fast) J.tankShot(top, e.a, { muzzle: { x, y: y - A.dz * 6 }, size: e.heavy ? 0.9 : 0.6, barrel: top, knock: false, shell: false, sound: false })
          if (e.pid >= 0) L.fx.shake(0.002, 60)
          sound('shot', 'cannon', { vol: e.pid >= 0 ? 0.55 : 0.32 })
          break
        }
        case 'hit': {
          const sp = spriteOf(e.id)
          if (e.shield) { if (J.ring) J.ring(x, y, { color: PICK.shield, size: cs * 1.5 }); sound('hit', 'deny', { vol: 0.4 }); break }
          const tk = sim.S.tanks.find((k) => k.id === e.id)
          if (J.hit && sp) J.hit(sp, e.a, 0.6, { x, y, stain: 'dent', sound: false, color: (tk && tk.color) || T.enemies.color })
          if (e.pid >= 0) { if (J.hurt) J.hurt(0.6, { sound: false }); L.fx.shake(0.008, 160) }
          sound('hit', 'hit_metal', { vol: 0.6 })
          break
        }
        case 'kill': {
          const big = e.kind === 'boss' ? 1.8 : e.kind === 'heavy' ? 1.2 : 0.9
          if (J.explosion && !eng.fast) J.explosion(x, y, big * (cs / 48), { colors: ['#3a3d42', '#ffcc66', '#8a8a8a'], sound: false })
          else if (J.sparks) J.sparks(x, y, null, { count: 16, speed: 420 })
          L.fx.shake(e.kind === 'boss' ? 0.02 : 0.01, e.kind === 'boss' ? 420 : 240)
          if (e.team === 1 && e.pid < 0 && J.text) J.text(x, y - cs, '+' + (e.kind === 'boss' ? 1000 : e.kind === 'heavy' ? 300 : e.kind === 'medium' ? 200 : 100), { size: Math.round(cs * 0.5), color: Pal.gold })
          sound('explode', 'explode', { vol: e.kind === 'boss' ? 1 : 0.75 })
          break
        }
        case 'wall': wallHit(e); break
        case 'ricochet': if (J.sparks) J.sparks(x, y, e.a, { count: 10, speed: 520, cone: 0.5 }); sound('ricochet', 'hit_metal', { vol: 0.5, rate: 1.4 }); break
        case 'clash': if (J.sparks) J.sparks(x, y, null, { count: 12, speed: 420 }); if (J.ring) J.ring(x, y, { color: '#ffd23d', size: cs }); sound('hit', 'hit_metal', { vol: 0.4 }); break
        case 'pickup': {
          const txt = { repair: X.repairUp, shield: X.shieldUp, rapid: X.rapidUp, power: X.powerUp, speed: X.speedUp }[e.kind] || ''
          if (J.pickup) J.pickup(x, y, { text: txt, color: PICK[e.kind] || Pal.gold, sound: false })
          sound('pickup', e.kind === 'repair' ? 'heal' : 'powerup', { vol: 0.7 })
          break
        }
        case 'spawn': if (J.ring && !eng.fast) J.ring(x, y, { color: '#ff6b3d', size: cs * 1.4 }); if (J.puff) J.puff(x, y, -Math.PI / 2, { count: 3, colors: ['#ffffff', '#cccccc'] }); break
        case 'respawn': if (J.levelUp && !eng.fast) J.ring && J.ring(x, y, { color: '#ffffff', size: cs * 2 }); sound('respawn', 'powerup', { vol: 0.5 }); break
        case 'hq': if (e.side === 'me') { eng.toast(X.hqHit, 1); L.fx.shake(0.006, 140) } else if (J.debris) J.debris(x, y, { count: 6, colors: ['#8d8a82', '#ffcc66'], speed: 220 }); sound('base', 'hit_stone', { vol: 0.6 }); break
        case 'hqDown': {
          if (J.explosion && !eng.fast) J.explosion(x, y, 2.2 * (cs / 48), { sound: false })
          const h = hqs[e.side]
          if (h) { h.im.setTint(0x3a3a3a); h.flag.setVisible(false) }
          L.fx.shake(0.025, 600)
          sound('base', 'explode', { vol: 1 })
          break
        }
        case 'wave': if (sim.S.t > 0.5 || e.n > 1) { eng.banner((X.waveIn || '').replace('{n}', e.n), e.of ? e.n + '/' + e.of : '', false, 1.3); sound('wave', 'siren', { vol: 0.35 }) } break
        case 'waveClear': eng.banner(X.waveClear, '', false, 1.2); sound('wave', 'levelup', { vol: 0.6 }); break
        case 'boss': eng.banner(X.boss, '', true, 1.6); sound('boss', 'boss', { vol: 0.8 }); L.fx.shake(0.01, 300); break
        case 'lifeLost': if (e.left > 0) eng.toast((X.lifeLost || '').replace('{n}', e.left), 1.4); break
      }
    }
  }

  // ---------- свои объекты (game.add) ----------
  function place(a) {
    const o = typeof a.obj === 'function' ? a.make() : a.obj
    if (!o) return
    if (o.getContext && !o.setPosition) { const key = 'tanks2d:add:' + (a.id || (a.id = Math.random().toString(36).slice(2))); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, o); a.cur = scene.add.image(0, 0, key) } else a.cur = o
    if (a.cur.setPosition) a.cur.setPosition(wx(a.at.x != null ? a.at.x : M ? M.w / 2 : 0), wy(a.at.y != null ? a.at.y : M ? M.h / 2 : 0))
    if (a.cur.setDepth && a.cur.depth === 0) a.cur.setDepth(wy(a.at.y != null ? a.at.y : 0) + cs)
  }
  function add(obj, at) {
    const a = { obj, at: at || {}, make: () => obj(scene, { cs, L, wx, wy, cell: at || {} }) }
    addList.push(a)
    if (sim) place(a)
    return { obj: a.cur, destroy() { try { if (a.cur && a.cur.destroy) a.cur.destroy() } catch (_) {} addList = addList.filter((q) => q !== a) } }
  }

  return { build, update, feel, add, cs, fits, toScreen: (x, y) => ({ x: wx(x) - cam.scrollX, y: wy(y) - cam.scrollY }), toWorld: (sx, sy) => ({ x: (sx + cam.scrollX) / cs, y: (sy + cam.scrollY) / cs }) }
}
