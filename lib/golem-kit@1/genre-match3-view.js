/*
 * genre-match3-view.js: вид движка genre-match3.js на Phaser и look2d. Поле (рамка по форме, клетки шахматкой,
 * желе под фишками, лёд и цепи поверх, ящики, стрелки выхода у уровней с предметами), фишки с особыми знаками и
 * шаги поля анимацией с откликом (L.juice, Golem.vfx, звук), карта уровней (дорога по пейзажу, узлы со звёздами и
 * замками, финиш, окружение сеттинга, герой шагает к следующему узлу). Поле и карта в одной сцене: телефон
 * вертикально (поле между панелью сверху и героем снизу), компьютер горизонтально (поле справа от панели).
 *
 *   const V = makeView(scene, L, T, eng)   // eng: sound(key, fallback, o), cheer(n), fast
 *   V.board(b) строит поле; await V.play(step) анимация шага; V.sync(view) сверка; V.map(levels, prog) карта
 *
 * Приёмы Kenney Starter Kit Match-3 (MIT, (c) 2026 Kenney): фишка под курсором крупнее и ярче, обмен и падение
 * с перелётом и сжатием при приземлении, звук приземления выше у верхних рядов, искры на каждой собранной фишке.
 */
import { makeArt } from './genre-match3-art.js'
import { RESERVE } from './genre-match3-hud.js'

const PROPS = {
  nature: ['tree', 'bush', 'pine', 'rock', 'bush'], medieval: ['pine', 'tree', 'rock', 'pine', 'flag'], fantasy: ['tree', 'bush', 'gem', 'star', 'tree'],
  cyberpunk: ['crate', 'gem', 'star', 'crate'], retro: ['star', 'gem', 'rock'], modern: ['tree', 'bush', 'tree', 'rock'],
  space: ['asteroid', 'star', 'gem', 'asteroid'], underwater: ['bush', 'rock', 'gem', 'bush'], desert: ['rock', 'bush', 'rock', 'coin'],
}
const TREES = new Set(['tree', 'pine', 'bush'])

export function makeView(scene, L, T, eng) {
  const Ph = globalThis.Phaser, G = globalThis.Golem
  const W = scene.scale.width, H = scene.scale.height, wide = W > H * 1.15
  const P = L.palette, J = L.juice, ADD = Ph.BlendModes.ADD
  const hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  const pix = !!L.look.retro || L.look.style2d === 'pixel', u = L.unit || 1
  const tcol = (c) => (c >= 0 && T.tiles[c] ? T.tiles[c].color : P.gold)
  let b = null, lay = null, art = null, root = null, tiles = null, fxl = null, cur = null, selG = null, hintTw = []
  const spr = new Map(), over = { ice: [], chain: [], crate: [], jelly: [] }
  let mapRoot = null, mapAt = null, nodes = [], hero = null, bob = 0
  const txt = (x, y, s, size, color) => scene.add.text(x, y, String(s), L.textStyle ? L.textStyle({ size, color }) : { fontFamily: L.look.font, fontSize: size + 'px', color: color || '#fff' }).setOrigin(0.5)
  // Ожидания анимаций: сцену перезапустили (поворот телефона), все ждущие отпускаются сразу.
  const pend = new Set()
  const hold = (fn) => new Promise((r) => { const done = () => { if (pend.delete(done)) r() }; pend.add(done); fn(done) })
  const wait = (ms) => (eng.fast || ms <= 0 ? Promise.resolve() : hold((done) => scene.time.delayedCall(ms, done)))
  scene.events.once('shutdown', () => { for (const d of [...pend]) d() })
  // «Играть.html» собирает только эффекты, названные в файлах игры: остальные молча пропускаем.
  const packed = (id) => { const r = globalThis.__golemPixelfx; return !(r || globalThis.__golemPixelfxReady) || !!(r && r.fx && r.fx[id]) }
  const vfx = (id, x, y, o) => { if (eng.fast || !G.vfx || !G.vfx.play || !packed(id)) return; try { G.vfx.play(id, Object.assign({ scene, x, y, palette: 'style', scale: Math.max(1, lay ? lay.cs / 40 : 1) }, o)) } catch (_) {} }

  // ---------- раскладка ----------
  function layout(w, h) {
    let x0, x1, y0, y1
    if (wide) { x0 = W * (RESERVE.wide.left + 0.02); x1 = W * 0.985; y0 = H * 0.05; y1 = H * 0.95 } else { x0 = W * 0.03; x1 = W * 0.97; y0 = H * (RESERVE.tall.top + 0.015); y1 = H * (1 - RESERVE.tall.bottom - 0.01) }
    let cs = Math.floor(Math.min((x1 - x0) / w, (y1 - y0) / h))
    if (pix) cs = Math.max(u, Math.floor(cs / u) * u)
    return { cs, w, h, ox: Math.round((x0 + x1 - cs * w) / 2), oy: Math.round((y0 + y1 - cs * h) / 2) }
  }
  const at = (i) => ({ x: lay.ox + ((i % lay.w) + 0.5) * lay.cs, y: lay.oy + (Math.floor(i / lay.w) + 0.5) * lay.cs })
  const atXY = (x, y) => ({ x: lay.ox + (x + 0.5) * lay.cs, y: lay.oy + (y + 0.5) * lay.cs })

  // ---------- поле ----------
  function clear() {
    // Всплывающие числа и надписи отклика прошлого экрана не переходят на новый.
    for (const o of [...scene.children.list]) if (o.type === 'Text' && o.depth >= 900) o.destroy()
    for (const s of spr.values()) s.destroy()
    spr.clear()
    for (const k in over) over[k] = []
    hintTw.forEach((t) => t.remove()); hintTw = []
    if (root) { root.destroy(true); root = null }
    if (mapRoot) { mapRoot.destroy(true); mapRoot = null; hero = null; nodes = [] }
  }
  function fit(img, k) { img.setScale((lay.cs * k) / Math.max(img.width, img.height)); return img }
  function tileSprite(t, x, y) {
    const c = scene.add.container(x, y)
    const base = scene.add.image(0, 0, t.item ? art.item() : t.s === 'color' ? art.special('color') : art.tile(t.c))
    fit(base, t.item ? 0.82 : 0.84)
    c.add(base)
    c.base = base; c.t = { ...t }
    if (t.s && t.s !== 'color') { const o = fit(scene.add.image(0, 0, art.special(t.s)), 0.9); c.add(o); c.ov = o; if (t.s === 'bomb' && !eng.fast) c.pulse = scene.tweens.add({ targets: o, scale: o.scale * 1.12, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.inOut' }) }
    if (t.s === 'color' && !eng.fast) c.pulse = scene.tweens.add({ targets: base, angle: 360, duration: 4000, repeat: -1 })
    tiles.add(c)
    spr.set(t.id, c)
    return c
  }
  function kill(id) { const s = spr.get(id); if (!s) return; if (s.pulse) s.pulse.remove(); spr.delete(id); s.destroy() }
  function setOver(kind, i, n, key) {
    const old = over[kind][i]
    if (!n) { if (old) { old.destroy(); over[kind][i] = null } return }
    if (old && old.n === n) return
    if (old) old.destroy()
    const p = at(i), img = fit(scene.add.image(p.x, p.y, key(n)), kind === 'jelly' || kind === 'ice' ? 1 : kind === 'crate' ? 0.92 : 0.98)
    img.n = n
    ;(kind === 'jelly' ? root.under : root.top).add(img)
    over[kind][i] = img
  }
  // Сверка вида с полем: фишки на своих местах, препятствия по слоям.
  function sync(v) {
    if (!b || !root) return
    const seen = new Set()
    v.forEach((c, i) => {
      if (!c) return
      setOver('jelly', i, c.jelly, art.jelly); setOver('ice', i, c.ice, art.ice); setOver('chain', i, c.chain, () => art.chain()); setOver('crate', i, c.crate, art.crate)
      if (!c.t) return
      seen.add(c.t.id)
      const p = at(i)
      let s = spr.get(c.t.id)
      if (s && (s.t.s !== c.t.s || s.t.c !== c.t.c)) { kill(c.t.id); s = null }
      if (!s) s = tileSprite(c.t, p.x, p.y)
      s.x = p.x; s.y = p.y; s.setScale(1); s.alpha = 1; s.angle = 0; s.i = i
    })
    for (const id of [...spr.keys()]) if (!seen.has(id)) kill(id)
  }
  function board(nb) {
    clear()
    b = nb; lay = layout(b.w, b.h); art = makeArt(scene, L, T, lay.cs)
    const cs = lay.cs, pad = Math.max(3, Math.round(cs * 0.12)), r = pix ? 0 : Math.round(cs * 0.22)
    root = scene.add.container(0, 0).setDepth(10)
    const g = scene.add.graphics()
    const on = b.cells.map((c) => c.on)
    const frame = L.look.night ? hex(P.accent) : hex(P.ink)
    on.forEach((o, i) => { if (!o) return; const p = at(i); g.fillStyle(frame, L.look.night ? 0.5 : 0.55).fillRoundedRect(p.x - cs / 2 - pad, p.y - cs / 2 - pad, cs + pad * 2, cs + pad * 2, r) })
    on.forEach((o, i) => { if (!o) return; const p = at(i); g.fillStyle(L.look.night ? 0x0a0820 : hex(G.looks.mix(P.sky, P.ink, 0.55)), 0.62).fillRoundedRect(p.x - cs / 2 - pad * 0.4, p.y - cs / 2 - pad * 0.4, cs + pad * 0.8, cs + pad * 0.8, r * 0.7) })
    root.add(g)
    on.forEach((o, i) => { if (!o) return; const p = at(i); root.add(fit(scene.add.image(p.x, p.y, art.cell(((i % b.w) + Math.floor(i / b.w)) % 2)), 1)) })
    // Стрелки выхода под нижними клетками, если надо спускать предметы.
    if (b.level.goals.some((q) => q.kind === 'drop')) {
      const ga = scene.add.graphics()
      for (const i of b.exits()) { const p = at(i), y = p.y + cs / 2 + pad * 0.3; ga.fillStyle(hex(P.gold), 0.95).fillTriangle(p.x - cs * 0.16, y, p.x + cs * 0.16, y, p.x, y + cs * 0.18) }
      root.add(ga)
    }
    root.under = scene.add.container(0, 0); root.add(root.under)
    tiles = scene.add.container(0, 0); root.add(tiles)
    const mk = scene.make.graphics({ add: false })
    mk.fillStyle(0xffffff, 1)
    on.forEach((o, i) => { if (o) { const p = at(i); mk.fillRect(p.x - cs / 2 - 1, p.y - cs / 2 - 1, cs + 2, cs + 2) } })
    tiles.setMask(mk.createGeometryMask())
    root.top = scene.add.container(0, 0); root.add(root.top)
    selG = scene.add.graphics(); root.add(selG)
    fxl = scene.add.container(0, 0).setDepth(20)
    cur = null
    sync(b.view())
  }

  // Рамка курсора клавиш и выбранная фишка.
  function marks(cursor, sel) {
    if (!selG) return
    selG.clear()
    const cs = lay.cs
    if (sel != null && sel >= 0) { const p = at(sel); selG.lineStyle(Math.max(3, cs * 0.07), 0xffffff, 1).strokeRoundedRect(p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, cs - 4, pix ? 0 : cs * 0.18) }
    if (cursor != null && cursor >= 0) { const p = at(cursor); selG.lineStyle(Math.max(2, cs * 0.05), hex(P.gold), 1).strokeRoundedRect(p.x - cs / 2 + 4, p.y - cs / 2 + 4, cs - 8, cs - 8, pix ? 0 : cs * 0.16) }
    for (const s of spr.values()) { const want = s.i === sel ? 1.12 : s.hover ? 1.08 : 1; if (Math.abs(s.scale - want) > 0.01 && !s.busy) s.setScale(s.scale + (want - s.scale) * 0.35) }
  }
  function hover(i) { for (const s of spr.values()) s.hover = s.i === i }
  // Подсказка при простое: две фишки качаются.
  function hint(m) {
    hintTw.forEach((t) => t.remove()); hintTw = []
    if (!m) return
    for (const i of m) for (const s of spr.values()) if (s.i === i) hintTw.push(scene.tweens.add({ targets: s, angle: { from: -9, to: 9 }, duration: 160, yoyo: true, repeat: 5, onComplete: () => { s.angle = 0 } }))
  }
  const cellAt = (x, y) => {
    if (!lay || !b) return -1
    const cx = Math.floor((x - lay.ox) / lay.cs), cy = Math.floor((y - lay.oy) / lay.cs)
    if (cx < 0 || cy < 0 || cx >= lay.w || cy >= lay.h) return -1
    const i = cy * lay.w + cx
    return b.cells[i].on ? i : -1
  }

  // ---------- шаги ----------
  async function swapA(st) {
    const [sa, sb] = st.ids.map((id) => spr.get(id)), pa = at(st.a), pb = at(st.b)
    const go = (s, p, d) => s && scene.tweens.add({ targets: s, x: p.x, y: p.y, duration: d, ease: 'Back.out' })
    eng.sound('swap', 'tap', { vol: 0.5, pitch: 0.9 + Math.random() * 0.3 })
    go(sa, pb, 170); go(sb, pa, 170)
    await wait(175)
    if (st.back) { eng.sound('bad', 'deny', { vol: 0.5 }); go(sa, pa, 170); go(sb, pb, 170); await wait(180) }
  }
  function beam(x, y, vertical, color) {
    const bw = lay.cs * lay.w, bh = lay.cs * lay.h
    const r = vertical ? scene.add.rectangle(x, lay.oy + bh / 2, lay.cs * 0.55, bh + lay.cs, hex(color || '#ffffff')) : scene.add.rectangle(lay.ox + bw / 2, y, bw + lay.cs, lay.cs * 0.55, hex(color || '#ffffff'))
    r.setBlendMode(ADD).setDepth(30)
    scene.tweens.add({ targets: r, scaleX: vertical ? 0.1 : 1, scaleY: vertical ? 1 : 0.1, alpha: 0, duration: 340, ease: 'Quad.out', onComplete: () => r.destroy() })
  }
  function zap(from, list, color) {
    const g = scene.add.graphics().setDepth(31).setBlendMode(ADD), p0 = at(from)
    for (const i of list.slice(0, 40)) {
      const p = at(i)
      g.lineStyle(Math.max(2, lay.cs * 0.06), hex(color), 0.95).beginPath().moveTo(p0.x, p0.y)
      for (let k = 1; k < 4; k++) g.lineTo(p0.x + ((p.x - p0.x) * k) / 4 + (Math.random() - 0.5) * lay.cs * 0.4, p0.y + ((p.y - p0.y) * k) / 4 + (Math.random() - 0.5) * lay.cs * 0.4)
      g.lineTo(p.x, p.y).strokePath()
    }
    scene.tweens.add({ targets: g, alpha: 0, duration: 380, onComplete: () => g.destroy() })
  }
  function fire(f) {
    const p = at(f.i), cs = lay.cs
    if (f.s === 'row' || f.s === 'col') { beam(p.x, p.y, f.s === 'col', P.gold); J.sparks && J.sparks(p.x, p.y, null, { count: 10, speed: cs * 8 }); eng.sound('line', 'laser', { vol: 0.6 }) }
    if (f.s === 'cross' || f.s === 'cross3') { for (const d of f.s === 'cross3' ? [-1, 0, 1] : [0]) { beam(p.x + d * cs, p.y, true, P.gold); beam(p.x, p.y + d * cs, false, P.gold) } L.fx.shake(0.008, 200); eng.sound('line', 'laser', { vol: 0.8, pitch: 0.8 }) }
    if (f.s === 'bomb' || f.s === 'bomb2') { const k = f.s === 'bomb2' ? 2.2 : 1.2; J.ring(p.x, p.y, { color: P.gold, size: cs * 3.4 * k }); J.burst(p.x, p.y, { kind: 'spark', colors: ['#ffffff', P.gold, P.danger], count: 22 }); L.fx.shake(0.006 * k, 220); vfx('explosions/cartoon-pow', p.x, p.y); eng.sound('bomb', 'explode', { vol: 0.7 }) }
    if (f.s === 'color') { zap(f.i, f.cells || [], f.c >= 0 ? tcol(f.c) : '#ffffff'); J.ring(p.x, p.y, { color: '#ffffff', size: cs * 4 }); J.hitstop && J.hitstop(60); vfx('arcane/mana-burst', p.x, p.y); eng.sound('color', 'magic', { vol: 0.8 }) }
    if (f.s === 'color2') { J.tint && J.tint('#ffffff', 0.7, 500, false); L.fx.shake(0.014, 380); vfx('arcane/mana-burst', p.x, p.y); eng.sound('color', 'magic', { vol: 1 }); eng.sound('bomb', 'explode', { vol: 0.8 }) }
  }
  async function clearA(st) {
    const cs = lay.cs
    st.fired.forEach(fire)
    let n = 0
    for (const r of st.removed) {
      const s = spr.get(r.id)
      if (!s) continue
      spr.delete(r.id)
      if (s.pulse) s.pulse.remove()
      const p = { x: s.x, y: s.y }
      if (r.to >= 0) { const q = at(r.to); scene.tweens.add({ targets: s, x: q.x, y: q.y, scale: 0.55, alpha: 0.3, duration: 130, ease: 'Quad.in', onComplete: () => s.destroy() }) } else {
        scene.tweens.add({ targets: s, scale: 1.28, duration: 70, yoyo: false, onComplete: () => scene.tweens.add({ targets: s, scale: 0, alpha: 0, duration: 130, ease: 'Back.in', onComplete: () => s.destroy() }) })
      }
      if (n++ < 18) J.burst(p.x, p.y, { kind: n % 3 ? 'spark' : 'star', colors: [tcol(r.c), '#ffffff'], count: r.how === 'blast' ? 4 : 6 })
    }
    for (const h of st.hits) {
      const p = at(h.i)
      if (h.what === 'ice') { J.burst(p.x, p.y, { kind: 'spark', colors: ['#ffffff', '#bfeaff'], count: 10 }); if (!h.left) vfx('ice/ice-shatter', p.x, p.y); eng.sound('ice', 'hit_stone', { vol: 0.5, pitch: 1.4 }) }
      if (h.what === 'crate') { J.debris ? J.debris(p.x, p.y, { count: 6, colors: [T.crate === 'rock' ? P.rock : T.crate === 'metal' ? '#9aa3b2' : P.wood, '#ffffff'], size: 0.6, speed: cs * 4 }) : J.burst(p.x, p.y, { colors: [P.wood], count: 8 }); L.fx.shake(0.003, 90); eng.sound('crate', T.crate === 'rock' ? 'hit_stone' : T.crate === 'metal' ? 'hit_metal' : 'hit_wood', { vol: 0.6 }) }
      if (h.what === 'chain') { J.burst(p.x, p.y, { kind: 'spark', colors: ['#e8ecf2', P.gold], count: 8 }); eng.sound('chain', 'hit_metal', { vol: 0.5 }) }
      if (h.what === 'jelly') { J.burst(p.x, p.y, { kind: 'dot', colors: [T.jelly, '#ffffff'], count: 6 }); eng.sound('jelly', 'splash', { vol: 0.35 }) }
    }
    const groups = st.groups.length
    if (groups) eng.sound('match', 'pop', { vol: 0.7, pitch: 1 + Math.min(8, st.chain - 1) * 0.1 })
    st.pts.slice(0, 4).forEach((q) => { const p = atXY(q.x, q.y); J.text(p.x, p.y, '+' + q.n, { size: Math.round(cs * 0.5), color: q.n >= 100 ? P.gold : '#ffffff', rise: cs * 0.9 }) })
    if (st.chain >= 2 && st.pts[0]) { const p = atXY(st.pts[0].x, st.pts[0].y); J.combo(st.chain, p.x, p.y - cs * 0.6); eng.cheer(st.chain) }
    await wait(st.made.length ? 140 : 0)
    for (const m of st.made) {
      const p = at(m.i), s = tileSprite({ id: m.id, c: m.c, s: m.s, item: false }, p.x, p.y)
      s.i = m.i; s.setScale(0)
      scene.tweens.add({ targets: s, scale: 1, duration: 260, ease: 'Back.out' })
      J.ring(p.x, p.y, { color: m.s === 'color' ? '#ffffff' : tcol(m.c), size: cs * 2 }); L.fx.flash && L.fx.flash(s.base)
      eng.sound('combo', 'powerup', { vol: 0.6 })
    }
    await wait(st.fired.length ? 300 : 230)
  }
  function fallA(st) {
    return hold((done) => {
      const cs = lay.cs
      let left = st.moves.length, lands = 0
      if (!left || eng.fast) { done(); return }
      for (const m of st.moves) {
        let s = spr.get(m.id)
        const p0 = atXY(m.path[0][0], m.path[0][1])
        if (!s) s = tileSprite({ id: m.id, c: m.c, s: m.s, item: m.item }, p0.x, p0.y)
        s.busy = true
        const tw = []
        for (let k = 1; k < m.path.length; k++) {
          const [x, y] = m.path[k], [px, py] = m.path[k - 1], q = atXY(x, y), d = Math.hypot(x - px, y - py)
          // Одна высота падения: все падают с одним ускорением (время по корню из пути), стопка не слипается.
          const one = m.path.length === 2
          tw.push({ x: q.x, y: q.y, duration: Math.round(one ? 105 * Math.sqrt(d) : 40 + d * 60), ease: one ? 'Quad.in' : 'Linear', delay: k === 1 ? m.path[0][2] * 70 : 0 })
        }
        const fin = () => {
          s.busy = false
          const [lx, ly] = m.path[m.path.length - 1]
          s.i = ly * lay.w + lx
          scene.tweens.add({ targets: s, scaleY: { from: 0.78, to: 1 }, scaleX: { from: 1.15, to: 1 }, duration: 220, ease: 'Back.out' })
          if (lands++ < 4) eng.sound('land', 'step_stone', { vol: 0.12, pitch: 1.2 - ly * 0.05 })
          if (--left <= 0) done()
        }
        if (!tw.length) { fin(); continue }
        scene.tweens.chain({ targets: s, tweens: tw, onComplete: fin })
      }
      scene.time.delayedCall(4000, () => { if (left > 0) { left = 0; done() } })
    })
  }
  async function collectA(st) {
    for (const it of st.items) {
      const s = spr.get(it.id), p = at(it.i)
      spr.delete(it.id)
      J.pickup ? J.pickup(p.x, p.y, { color: P.gold }) : J.burst(p.x, p.y, { kind: 'star', colors: [P.gold] })
      vfx('pickups/collect-burst', p.x, p.y)
      if (s) scene.tweens.add({ targets: s, y: p.y + lay.cs * 1.2, scale: 1.4, alpha: 0, duration: 380, ease: 'Quad.in', onComplete: () => s.destroy() })
    }
    eng.sound('drop', 'gem', { vol: 0.8 })
    eng.cheer(3)
    await wait(360)
  }
  async function convertA(st) {
    zap(st.at, st.list.map((l) => l.i), '#ffffff')
    eng.sound('color', 'magic', { vol: 0.8 })
    await wait(160)
    sync(st.after)
    for (const l of st.list) { const s = spr.get(l.id); if (s) { L.fx.flash && L.fx.flash(s.base); scene.tweens.add({ targets: s, scale: { from: 1.4, to: 1 }, duration: 220, ease: 'Back.out' }) } }
    await wait(260)
  }
  async function shuffleA(st) {
    for (const m of st.moves) { const s = spr.get(m.id), p = at(m.to); if (s) { s.i = m.to; scene.tweens.add({ targets: s, x: p.x, y: p.y, angle: { from: 0, to: 360 }, duration: 520, ease: 'Cubic.inOut' }) } }
    eng.sound('shuffle', 'swing', { vol: 0.7 })
    await wait(560)
  }
  async function bonusA(st) {
    sync(st.after)
    let k = 0
    for (const l of st.list) { const s = spr.get(l.id); if (!s) continue; const d = k++ * 70; scene.time.delayedCall(d, () => { if (s.scene) { L.fx.flash && L.fx.flash(s.base); J.ring(s.x, s.y, { color: P.gold, size: lay.cs * 1.6 }); eng.sound('star', 'score', { vol: 0.5, step: k }) } }) }
    await wait(250 + k * 70)
  }
  const PLAY = { swap: swapA, clear: clearA, fall: fallA, collect: collectA, convert: convertA, shuffle: shuffleA, bonus: bonusA }
  async function play(st) {
    if (!b || !root) return
    if (!eng.fast && PLAY[st.kind]) { try { await PLAY[st.kind](st) } catch (e) { console.warn('[match3] view ' + st.kind, e) } }
    if (st.after) sync(st.after)
  }
  // Победа: дождь звёзд над полем.
  function cheerBoard() {
    if (!lay) return
    const cx = lay.ox + (lay.cs * lay.w) / 2, cy = lay.oy + (lay.cs * lay.h) / 2
    J.levelUp ? J.levelUp(cx, cy, { text: T.texts.cleared }) : L.fx.confetti(cx, cy)
    vfx('ui/confetti', cx, cy - lay.cs * 2)
  }

  // ---------- карта ----------
  // Дорога: синусоида снизу вверх (телефон) или слева направо (компьютер); узлы уровней и финиш на ней.
  function roadAt(t) {
    if (wide) { const x0 = W * 0.07, x1 = W * 0.93, ym = H * 0.53, a = H * 0.25; return { x: x0 + t * (x1 - x0), y: ym + Math.sin(t * Math.PI * 2.3 + 0.7) * a } }
    const y0 = H * (RESERVE.map.top + 0.06), y1 = H * (1 - RESERVE.map.bottom - 0.05), xm = W * 0.5, a = W * 0.3
    return { x: xm + Math.sin(t * Math.PI * 2.6 + 0.4) * a, y: y1 - t * (y1 - y0) }
  }
  const tOf = (i, n) => (i / n) * 0.94
  function map(levels, prog, o) {
    clear()
    o = o || {}
    b = null; lay = null
    const n = levels.length, min = Math.min(W, H), R = Math.round(min * 0.052)
    mapRoot = scene.add.container(0, 0).setDepth(5)
    // Окружение по сеттингу, в стороне от дороги.
    const pts = []
    for (let k = 0; k <= 160; k++) pts.push(roadAt(k / 160))
    let seed = T.seed * 31 + 7
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const kinds = PROPS[T.setting] || PROPS.nature, props = []
    for (let k = 0; k < 90 && props.length < (wide ? 16 : 12); k++) {
      const x = W * (0.04 + rnd() * 0.92), y = H * (wide ? 0.12 + rnd() * 0.84 : RESERVE.map.top + 0.02 + rnd() * (0.86 - RESERVE.map.top))
      if (pts.some((q) => Math.hypot(q.x - x, q.y - y) < R * 2.2) || props.some((q) => Math.hypot(q.x - x, q.y - y) < R * 2.4)) continue
      props.push({ x, y })
    }
    props.sort((a, q) => a.y - q.y).forEach((q, k) => {
      const kind = kinds[k % kinds.length], sz = Math.round(min * (TREES.has(kind) ? 0.12 + rnd() * 0.05 : 0.06))
      try {
        // Ретро и слабое устройство: деревья без качания (у каждого кадра ветра своя текстура, правила look-retro.js читают её пиксели).
        if (TREES.has(kind) && L.tree && !L.look.retro && !eng.low) { const t = L.tree(q.x, q.y + sz * 0.45, { kind, size: sz }); mapRoot.add(t.img || t) } else mapRoot.add(scene.add.image(q.x, q.y, L.tex(kind, { size: sz })))
      } catch (_) {}
    })
    // Дорога: кромка, полотно, пунктир.
    const g = scene.add.graphics()
    const road = T.map.road ? hex(T.map.road) : hex(L.look.night ? G.looks.mix(P.accent, '#000000', 0.55) : P.path)
    g.lineStyle(R * 1.25, hex(P.ink), L.look.night ? 0.6 : 0.5).strokePoints(pts, false)
    g.lineStyle(R * 0.95, road, 1).strokePoints(pts, false)
    for (let k = 0; k < pts.length - 1; k += 4) g.lineStyle(Math.max(2, R * 0.12), 0xffffff, 0.5).lineBetween(pts[k].x, pts[k].y, pts[k + 1].x, pts[k + 1].y)
    mapRoot.add(g)
    // Финиш.
    const f = roadAt(1)
    mapRoot.add(scene.add.image(f.x, f.y - R * 1.2, L.tex('flag', { size: R * 2.2 })))
    const fl = txt(f.x, f.y + R * 0.9, T.map.finish, Math.round(R * 0.62), P.gold)
    fl.x = Math.max(fl.width / 2 + 6, Math.min(W - fl.width / 2 - 6, fl.x))
    mapRoot.add(fl)
    nodes = levels.map((lv, i) => {
      const p = roadAt(tOf(i, n)), done = i < prog.at, open = i <= prog.at, now = i === prog.at
      const c = scene.add.container(p.x, p.y)
      const gg = scene.add.graphics()
      gg.fillStyle(hex(P.ink), 0.6).fillCircle(0, R * 0.12, R * 1.08)
      gg.fillStyle(done ? hex(P.accent) : now ? 0xffffff : 0x8a8f9e, 1).fillCircle(0, 0, R)
      gg.lineStyle(Math.max(2, R * 0.12), hex(now ? P.gold : P.ink), 1).strokeCircle(0, 0, R)
      c.add(gg)
      c.add(txt(0, 0, open ? i + 1 : '🔒', Math.round(R * (open ? 0.95 : 0.8)), done ? '#ffffff' : now ? P.ink : '#e8e8ee'))
      const stars = prog.stars[i] || 0
      if (stars) c.add(txt(0, R * 1.45, '★'.repeat(stars) + '☆'.repeat(3 - stars), Math.round(R * 0.62), P.gold))
      if (now && !eng.fast) scene.tweens.add({ targets: c, scale: 1.12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.inOut' })
      mapRoot.add(c)
      return { x: p.x, y: p.y, r: R * 1.3, open }
    })
    const hi = Math.min(o.from != null ? o.from : prog.at, n - 1)
    mapAt = prog.at >= n ? 1 : tOf(hi, n)
    const hp = roadAt(mapAt)
    hero = scene.add.image(hp.x, hp.y - R * 1.6, art0().hero(Math.round(R * 2.2))).setDepth(8)
    mapRoot.add(hero)
  }
  // Картинки без поля (карта): герой.
  let art1 = null
  const art0 = () => art1 || (art1 = makeArt(scene, L, T, 64))
  // Герой идёт по дороге от узла к узлу (или к финишу).
  function walk(to, n) {
    return hold((done) => {
      if (!hero || eng.fast) { done(); return }
      const R = Math.round(Math.min(W, H) * 0.052), t0 = mapAt, t1 = to >= n ? 1 : tOf(to, n), o = { t: t0 }
      let step = 0
      scene.tweens.add({
        targets: o, t: t1, duration: 1100 + Math.abs(t1 - t0) * 2000, ease: 'Sine.inOut',
        onUpdate: () => {
          const p = roadAt(o.t), k = Math.floor((o.t - t0) / Math.max(0.001, t1 - t0) * 8)
          hero.x = p.x; hero.y = p.y - R * 1.6 - Math.abs(Math.sin((o.t - t0) * 60)) * R * 0.35
          hero.flipX = roadAt(o.t + 0.01).x < p.x
          if (k > step) { step = k; eng.step(); L.fx.dust && L.fx.dust(p.x, p.y) }
        },
        onComplete: () => { mapAt = t1; done() },
      })
    })
  }
  const nodeAt = (x, y) => nodes.findIndex((q) => q.open && Math.hypot(q.x - x, q.y - y) < q.r)
  function update(dt) {
    if (hero && !eng.fast) { bob += dt; hero.setScale(1 + Math.sin(bob * 3) * 0.03, 1 - Math.sin(bob * 3) * 0.03) }
  }

  return {
    get layout() { return lay }, get wide() { return wide }, W, H,
    board, sync, play, marks, hover, hint, cellAt, at, map, walk, nodeAt, cheerBoard, update, clear,
    nodePos: (i) => nodes[i] || null,
  }
}
