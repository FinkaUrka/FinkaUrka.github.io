/*
 * genre-shop2d-view.js: вид движка «мастерская, магазин, кухня» (genre-shop2d.js) на Phaser и look2d. Вид спереди, как в
 * кафе-играх на телефоне: сверху стена лавки (окно на улицу, вывеска, доска меню с ценами, полка с предметами набора
 * L.item), дверь; гости L.person входят, встают у прилавка лицом к нам (ноги за прилавком), над головой облачко заказа
 * (готовое, из каких деталей, полоска терпения); на прилавке подносы со сборкой; ниже кухня или мастерская: станции с
 * кольцом готовки (готово, подгорает, подгорело), ящики с горкой деталей, мусорка. Деталь летит дугой (кривая Безье,
 * поворот по касательной) и появляется на месте после приземления. Отклик L.juice, звук темы или набора, тряска.
 *
 *   const V = makeView(scene, L, T, eng)   V.build(sim)  V.update(dt)  V.feel(events)  V.add(obj, at)  V.onCmd(fn)
 */
import { drawPart, drawProduct, canvasOf, rr } from './genre-shop2d-art.js'
import { stationArt, crateArt, plateArt, trashArt, counterArt, wallArt, floorArt, windowArt, doorArt, boardArt, boardDark, shelfArt, shelfSheet, roomOf } from './genre-shop2d-room.js'
import { KEY_LABEL } from './genre-shop2d-bot.js'
import { money } from './genre-shop2d-theme.js'
import { PEOPLE } from './genre-shop2d-data.js'
import { recipeOf, WALK } from './genre-shop2d-sim.js'

const DECOR = { diner: ['bottle', 'bucket', 'bottle'], cafe: ['chalice', 'lantern', 'gift'], pizzeria: ['bottle', 'mushroom', 'bottle'], workshop: ['hammer', 'lantern', 'axe'], alchemy: ['bottle', 'chalice', 'mushroom'], florist: ['bucket', 'gift', 'lantern'] }
const hexN = (h) => parseInt(String(h).replace('#', '').replace(/^(.)(.)(.)$/, '$1$1$2$2$3$3'), 16) || 0
const TINTS = [0xffffff, 0xffe6d6, 0xe4eeff, 0xfff2cc, 0xeaffe4, 0xffe0f0]
const SOFT_TINTS = [0xffffff, 0xfff1ea, 0xeef3ff, 0xfff8e4, 0xf0fff0, 0xfff0f6]

// Раскладка по экрану: стена, прилавок, кухня; места гостей, подносы, станции, ящики, мусорка.
export function layoutOf(W, H, T, nPlates) {
  const portrait = H > W * 1.05
  const nSt = Math.max(1, T.kit.stations.length), nSrc = Math.max(1, T.kit.sources.length)
  const wallH = Math.round(H * (portrait ? 0.35 : 0.43)), counterH = Math.round(H * (portrait ? 0.085 : 0.12))
  const kTop = wallH + counterH, K = H - kTop
  const personH = Math.round(Math.min(H * (portrait ? 0.19 : 0.29), W * (portrait ? 0.34 : 0.2)))
  const spots = (portrait ? [0.2, 0.5, 0.8] : [0.31, 0.5, 0.69]).map((f) => Math.round(W * f))
  const door = { x: Math.round(W * (portrait ? 0.05 : 0.09)), w: Math.round(Math.min(W * 0.09, wallH * 0.32)), h: Math.round(wallH * 0.62) }
  const pl = [], pw = Math.round(Math.min(W * (portrait ? 0.22 : 0.14), (W * 0.84) / nPlates * 0.86, counterH * (portrait ? 2.6 : 2)))
  for (let i = 0; i < nPlates; i++) pl.push({ x: Math.round(W * (0.08 + (0.84 * (i + 0.5)) / nPlates)), y: Math.round(wallH + counterH * 0.2) })
  const sw = Math.round(Math.min(W * (portrait ? 0.3 : 0.19), (K * (portrait ? 0.36 : 0.5)) / 0.75, (W * 0.8) / nSt * 0.9))
  const stY = Math.round(kTop + K * (portrait ? 0.24 : 0.33))
  const sts = []
  for (let j = 0; j < nSt; j++) sts.push({ x: Math.round(W * (0.06 + (0.76 * (j + 0.5)) / nSt)), y: stY })
  const rows = portrait && nSrc > 4 ? 2 : 1, per = Math.ceil(nSrc / rows)
  const cw = Math.round(Math.min((W * 0.86) / per * 0.92, (K * (portrait ? 0.24 : 0.4)) / 0.9))
  const srcs = []
  for (let i = 0; i < nSrc; i++) { const r = Math.floor(i / per), n = r < rows - 1 ? per : nSrc - per * (rows - 1), k = i - r * per; srcs.push({ x: Math.round(W / 2 + (k - (n - 1) / 2) * cw * 1.06), y: Math.round(kTop + K * (rows === 1 ? 0.78 : r ? 0.86 : 0.62)) }) }
  const tw = Math.round(Math.min(sw * 0.45, W * 0.1))
  return { W, H, portrait, wallH, counterH, kTop, K, personH, spots, door, plates: pl, pw, sw, sts, cw, srcs, tw, trash: { x: Math.round(W * 0.93), y: Math.round(stY + sw * 0.375 - tw * 0.55) }, board: !portrait }
}

export function makeView(scene, L, T, eng) {
  const W = scene.scale.width, H = scene.scale.height
  const J = L.juice, lk = L.look, X = T.texts, kind = T.kit.look, R = roomOf(kind, T.shop)
  const hints = !!eng.hints
  // Мелкий экран ретро-стилей (16 бит: 224 строки): надписи не мельче 8 пикселей, иначе их не прочесть.
  const small = H < 400
  let sim = null, Y = null, built = [], addList = [], onCmd = () => {}, clock = 0
  const custs = new Map(), flights = [], stV = [], srcV = [], plV = []
  let trashV = null, selG = null, dusk = false
  const tx = (o) => (L.textStyle ? L.textStyle(o) : { fontFamily: lk.font || 'sans-serif', fontSize: (o.size || 20) + 'px', color: o.color || '#ffffff', stroke: '#222', strokeThickness: 4 })
  const st = lk.style + '-' + lk.setting
  // Холст с листа несёт рельеф в _n (genre-shop2d-sheet.js): свет look2d берёт его вместо самодельного.
  function tex(key, make) { const k = 'shop2d:' + st + ':' + key; if (!scene.textures.exists(k)) { const c = make(); scene.textures.addCanvas(k, c); if (c && c._n) { try { scene.textures.get(k).setDataSource(c._n) } catch (_) {} } } return k }
  const partTex = (p, s) => tex('p:' + p + ':' + s, () => drawPart(p, s, lk))
  const prodTex = (parts, s) => tex('d:' + parts.join('+') + ':' + s, () => drawProduct(parts, s, lk))
  const img = (x, y, key, depth) => { const o = scene.add.image(x, y, key).setDepth(depth); built.push(o); return o }
  const sound = (k, n, o) => eng.sound(k, n, o)

  // ---------- лавка ----------
  function room() {
    img(0, 0, tex('wall:' + kind + ':' + W + 'x' + Y.wallH, () => wallArt(kind, W, Y.wallH, lk, T.shop)), 0).setOrigin(0, 0)
    img(0, Y.kTop, tex('floor:' + kind + ':' + W + 'x' + Y.K, () => floorArt(kind, W, Y.K, lk, T.shop)), 0).setOrigin(0, 0)
    const time = T.time
    // Окно с улицей.
    const ww = Math.round(W * (Y.portrait ? 0.42 : 0.24)), wh = Math.round(Y.wallH * (Y.portrait ? 0.36 : 0.44))
    const wx = Math.round(W * 0.5), wy = Math.round(Y.wallH * (Y.portrait ? 0.34 : 0.38))
    img(wx, wy, tex('win:' + kind + ':' + time + ':' + ww + 'x' + wh, () => windowArt(kind, ww, wh, lk, time)), 2)
    // Дверь у левого края, над ней вывеска с именем лавки.
    img(Y.door.x, Y.wallH, tex('door:' + kind + ':' + Y.door.w + 'x' + Y.door.h, () => doorArt(kind, Y.door.w, Y.door.h, lk, T.shop)), 2).setOrigin(0.5, 1)
    if (!Y.portrait) {
      // Вывеска по ширине имени (не шире трети стены): надпись не сжимается в нечитаемую.
      const sh = Math.round(Y.wallH * (small ? 0.15 : 0.12)), name = (T.shop.name || T.title).slice(0, 28)
      const t = scene.add.text(0, 0, name, tx({ size: Math.max(small ? 9 : 0, Math.round(sh * 0.5)), color: '#ffffff' })).setOrigin(0.5).setDepth(4)
      const sw = Math.round(Math.min(W * 0.3, Math.max(W * 0.16, t.width + sh * 0.8)))
      const sx = Math.max(sw / 2 + 6, Y.door.x), sy = Math.round(Y.wallH - Y.door.h - sh * 0.9)
      img(sx, sy, tex('sign:' + kind + ':' + sw + 'x' + sh, () => { const c = canvasOf(sw, sh), x = c.getContext('2d'); rr(x, 0, 0, sw, sh, sh * 0.25); x.fillStyle = R.front; x.fill(); rr(x, 4, 4, sw - 8, sh - 8, sh * 0.2); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; x.stroke(); return c }), 3)
      t.setPosition(sx, sy)
      if (t.width > sw * 0.9) t.setScale((sw * 0.9) / t.width)
      built.push(t)
    }
    // Полка с предметами набора (на телефоне стоя места нет).
    if (!Y.portrait) shelf()
    if (Y.board) menuBoard()
    // Прилавок во всю ширину: гости за ним.
    img(0, Y.wallH, tex('counter:' + kind + ':' + W + 'x' + Y.counterH, () => counterArt(kind, W, Y.counterH, lk, T.shop)), 200).setOrigin(0, 0)
    // Тень прилавка на пол кухни.
    built.push(scene.add.rectangle(0, Y.kTop, W, Math.max(6, Y.K * 0.05), 0x000000, 0.18).setOrigin(0, 0).setDepth(1))
  }
  function shelf() {
    const shw = Math.round(W * 0.12), shx = Math.round(W * 0.2), shy = Math.round(Y.wallH * 0.5)
    // Полка с листа: вещи набора сняты вместе с ней, доска на прежней высоте.
    const sk = tex('shelf3d:' + kind + ':' + shw, () => shelfSheet(kind, Math.round(shw * 1.25), lk) || canvasOf(2, 2))
    const sf = scene.textures.get(sk).getSourceImage()
    if (sf && sf.width > 2) { img(shx, shy, sk, 2).setOrigin(0.5, sf._oy || 0.6); return }
    img(shx, shy, tex('shelf:' + kind + ':' + shw, () => shelfArt(kind, shw, lk)), 2).setOrigin(0.5, 0)
    const items = DECOR[kind] || DECOR.diner, isz = Math.round(shw * 0.3)
    if (L.item) items.forEach((n, i) => { const o = scene.add.image(shx + (i - (items.length - 1) / 2) * shw * 0.3, shy + shw * 0.06, L.item(n, { size: isz, view: 'side' })).setOrigin(0.5, 1).setDepth(3); built.push(o) })
  }
  function menuBoard() {
    const bw = Math.round(W * 0.15), bh = Math.round(Y.wallH * 0.78), bx = Math.round(W * 0.895), by = Math.round(Y.wallH * 0.08)
    img(bx, by, tex('board:' + kind + ':' + bw + 'x' + bh, () => boardArt(kind, bw, bh, lk)), 2).setOrigin(0.5, 0)
    const list = T.recipes.slice(0, 8), rh = (bh * 0.86) / Math.max(4, list.length), dark = boardDark(kind)
    list.forEach((r, i) => {
      const y = by + bh * 0.08 + rh * (i + 0.5), s = Math.round(rh * 0.92)
      img(bx - bw * 0.22, y, prodTex(r.parts, s), 3)
      const t = scene.add.text(bx + bw * 0.16, y, money(T, r.price * (eng.K || 1)), { fontFamily: lk.font || 'sans-serif', fontSize: Math.max(small ? 8 : 0, Math.round(rh * 0.42)) + 'px', fontStyle: String(lk.weight || 800), color: dark ? '#fff6d8' : '#3a2a20' }).setOrigin(0.5).setDepth(3)
      built.push(t)
    })
  }

  // ---------- станции, ящики, подносы, мусорка ----------
  function keyHint(x, y, label, depth) {
    if (!hints) return null
    const t = scene.add.text(x, y, label, { fontFamily: 'sans-serif', fontSize: (small ? 8 : Math.max(11, Math.round(Y.H * 0.022))) + 'px', fontStyle: 'bold', color: '#ffffff', backgroundColor: 'rgba(20,16,30,0.72)', padding: small ? { x: 2, y: 0 } : { x: 5, y: 2 } }).setOrigin(0.5).setDepth(depth)
    built.push(t)
    return t
  }
  function clickable(o, cmd) {
    o.setInteractive({ useHandCursor: true })
    o.on('pointerdown', () => onCmd(cmd))
    o.on('pointerover', () => { if (o.baseScale == null) o.baseScale = o.scaleX; o.setScale(o.baseScale * 1.04) })
    o.on('pointerout', () => { if (o.baseScale != null) o.setScale(o.baseScale) })
  }
  function stations() {
    const S = sim.S
    S.stations.forEach((s, j) => {
      const p = Y.sts[j], A = stationArt(s.look, Y.sw, s.slots.length, lk)
      const key = tex('st:' + s.look + ':' + Y.sw + ':' + s.slots.length, () => A.canvas)
      const im = img(p.x, p.y, key, 300)
      if (A.oy) im.setOrigin(0.5, A.oy)
      // Свечение печи поверх листа: мягкий тёплый свет, дышит.
      if (A.glow) {
        const gk = tex('glow', () => { const c = canvasOf(128, 128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,200,90,1)'); g.addColorStop(0.35, 'rgba(255,140,40,.55)'); g.addColorStop(1, 'rgba(255,90,20,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return c })
        const gl = img(p.x + (A.glow.x - 0.5) * Y.sw, p.y + (A.glow.y - 0.5) * Y.sw * 0.75, gk, 301).setBlendMode(1).setAlpha(0.7)
        gl.setDisplaySize(A.glow.r * 2.6, A.glow.r * 1.7)
        const tw = scene.tweens.add({ targets: gl, alpha: 0.95, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
        gl.once('destroy', () => tw.remove())
      }
      clickable(im, { kind: 'st', i: j })
      const ps = Math.round(Y.sw * 0.26)
      const slots = A.slots.map((q) => {
        const x = p.x + (q.x - 0.5) * Y.sw, y = p.y + (q.y - 0.5) * Y.sw * 0.75
        const it = scene.add.image(x, y - ps * 0.25, partTex(s.out, ps)).setDepth(301).setVisible(false)
        const ring = scene.add.graphics().setDepth(302)
        built.push(it, ring)
        return { x, y: y - ps * 0.25, it, ring, ps, lag: 0, smoke: 0, last: 'idle' }
      })
      keyHint(p.x - Y.sw * 0.42, p.y - Y.sw * 0.3, KEY_LABEL.t[j], 303)
      stV[j] = { im, slots, x: p.x, y: p.y }
    })
    S.sources.forEach((part, i) => {
      const p = Y.srcs[i], key = tex('crate:' + R.crate + ':' + part + ':' + Y.cw, () => crateArt(R.crate, part, Y.cw, lk))
      const im = img(p.x, p.y, key, 300 + i * 0.01)
      clickable(im, { kind: 'src', i })
      keyHint(p.x - Y.cw * 0.38, p.y + Y.cw * 0.3, KEY_LABEL.s[i], 304)
      srcV[i] = { im, x: p.x, y: p.y - Y.cw * 0.2, part }
    })
    const tk = tex('trash:' + Y.tw, () => trashArt(Y.tw, lk))
    const tim = img(Y.trash.x, Y.trash.y, tk, 300)
    clickable(tim, { kind: 'trash' })
    keyHint(Y.trash.x + Y.tw * 0.45, Y.trash.y - Y.tw * 0.5, KEY_LABEL.trash, 303)
    trashV = { im: tim, x: Y.trash.x, y: Y.trash.y - Y.tw * 0.3 }
    S.plates.forEach((_, i) => {
      const p = Y.plates[i], im = img(p.x, p.y, tex('plate:' + T.kit.plate + ':' + Y.pw, () => plateArt(T.kit.plate, Y.pw, lk)), 210)
      clickable(im, { kind: 'plate', i })
      const ds = Math.round(Y.pw * 0.66)
      const prod = scene.add.image(p.x, p.y + Y.pw * 0.08, '__DEFAULT').setOrigin(0.5, 1).setDepth(212).setVisible(false)
      prod.setInteractive({ useHandCursor: true }); prod.on('pointerdown', () => onCmd({ kind: 'plate', i }))
      built.push(prod)
      const badge = scene.add.text(p.x + Y.pw * 0.38, p.y - Y.pw * 0.32, '✓', tx({ size: Math.round(Y.pw * 0.2), color: '#69ff7e' })).setOrigin(0.5).setDepth(214).setVisible(false)
      built.push(badge)
      keyHint(p.x - Y.pw * 0.42, p.y + Y.pw * 0.18, KEY_LABEL.p[i], 215)
      plV[i] = { im, prod, ds, badge, x: p.x, y: p.y, sig: '', lag: 0, key: null }
    })
    selG = scene.add.graphics().setDepth(209)
    built.push(selG)
  }

  // ---------- гости ----------
  const feetY = () => Y.wallH + Y.personH * 0.3
  const sidesOf = (who) => (PEOPLE.includes(who) ? { stand: 'front', walk: 'side', back: ['side', true], views: ['front', 'side'] } : { stand: 's', walk: 'e', back: ['w', false], views: ['s', 'e'] })
  function custObj(c) {
    let o = custs.get(c.id)
    if (o) return o
    // Гостю нужны только лицом к нам и боком (влево зеркалом): лист меньше, кадр крупнее и чётче (look2d-props.js).
    // Обычные люди: прямо и сбоку почти без наклона (лицо видно над прилавком), листы набора: сверху в три четверти.
    const v = sidesOf(c.who)
    const p = L.person(Y.door.x, feetY(), c.who, { h: Y.personH, view: v.walk, anim: 'walk', views: v.views })
    p.setDepth(100 + c.spot * 0.1)
    // Лист рисуется не крупнее 224 точек (люди кодом; листы моделей 128): на большом экране дотягиваем масштабом.
    if (p.ready) p.ready.then((ok) => {
      const S2 = globalThis.Golem && globalThis.Golem.sprites2d
      if (!ok || !p.scene || !S2 || !S2.fill || !p.frame) return
      const real = p.frame.height * S2.fill(c.who)
      if (real > 0 && real < Y.personH * 0.95) p.setScale(Y.personH / real)
    }).catch(() => {})
    // Оттенок разнообразит только листы набора (ниндзя, орк); обычные люди и так разные.
    // Не люди: оттенок всегда; человек тем же листом, что уже стоит в очереди: лёгкий сдвиг цвета.
    if (p.setTint && c.tint && (!PEOPLE.includes(c.who) || c.dup)) p.setTint(PEOPLE.includes(c.who) ? SOFT_TINTS[c.tint % SOFT_TINTS.length] : TINTS[c.tint % TINTS.length])
    p.setInteractive({ useHandCursor: true })
    p.on('pointerdown', () => onCmd({ kind: 'cust', i: c.spot }))
    o = { p, state: 'in', bub: null, x: Y.door.x }
    custs.set(c.id, o)
    return o
  }
  function killCust(o) { try { if (o.bub) o.bub.list.forEach((b) => b.destroy()); o.p.destroy() } catch (_) {} }
  // Облачко заказа: готовое (и гарнир), детали рецепта, полоска терпения.
  function bubble(c, o) {
    const s = Math.round(Y.personH * (Y.portrait ? 0.46 : 0.4)), n = c.items.length, bw = Math.round(s * n + s * 0.3), bh = Math.round(s * 1.42)
    const key = tex('bub:' + bw + 'x' + bh, () => {
      const cv = canvasOf(bw, bh + s * 0.2), x = cv.getContext('2d')
      x.fillStyle = 'rgba(0,0,0,.18)'; rr(x, 3, 5, bw - 6, bh - 6, s * 0.22); x.fill()
      rr(x, 2, 2, bw - 6, bh - 6, s * 0.22); x.fillStyle = '#ffffff'; x.fill(); x.strokeStyle = 'rgba(40,30,50,.85)'; x.lineWidth = 3; x.stroke()
      x.beginPath(); x.moveTo(bw * 0.42, bh - 6); x.lineTo(bw * 0.5, bh + s * 0.16); x.lineTo(bw * 0.58, bh - 6); x.closePath(); x.fillStyle = '#ffffff'; x.fill(); x.stroke()
      x.fillStyle = '#ffffff'; x.fillRect(bw * 0.42 + 2, bh - 9, bw * 0.16 - 4, 5)
      return cv
    })
    const list = [], x0 = o.x, y0 = feetY() - Y.personH * 1.02 - bh - s * 0.2
    const bg = scene.add.image(x0, y0, key).setOrigin(0.5, 0).setDepth(400); list.push(bg)
    const items = c.items.map((r, k) => {
      const cx = x0 - bw / 2 + s * 0.15 + s * (k + 0.5), rec = T.recipes[r], ps = Math.round(Math.min(s * 0.3, (s * 1.02) / rec.parts.length))
      const im = scene.add.image(cx, y0 + s * 0.06, prodTex(rec.parts, Math.round(s * 0.86))).setOrigin(0.5, 0).setDepth(401); list.push(im)
      if (k > 0) im.setScale(0.82)
      if (rec.parts.length > 1) rec.parts.forEach((pt, q) => { const m = scene.add.image(cx + (q - (rec.parts.length - 1) / 2) * ps, y0 + s * 1.03, partTex(pt, Math.max(24, ps))).setDisplaySize(ps, ps).setDepth(401); list.push(m) })
      const tick = scene.add.text(cx + s * 0.3, y0 + s * 0.2, '✓', tx({ size: Math.round(s * 0.4), color: '#3fdf6a' })).setOrigin(0.5).setDepth(403).setVisible(false); list.push(tick)
      return { im, tick }
    })
    const barW = bw - s * 0.5, barY = y0 + bh - s * 0.18
    const back = scene.add.rectangle(x0 - barW / 2, barY, barW, Math.max(5, s * 0.08), 0x2a2030, 0.8).setOrigin(0, 0.5).setDepth(401); list.push(back)
    const bar = scene.add.rectangle(x0 - barW / 2, barY, barW, Math.max(5, s * 0.08), 0x5fdc6a, 1).setOrigin(0, 0.5).setDepth(402); list.push(bar)
    if (J.pop && !eng.fast) J.pop(bg, { quiet: true, dust: false, dissolve: false })
    return { list, items, bar, barW, y0, x0, bg }
  }
  function syncCusts() {
    const seen = new Set(), S = sim.S
    for (const c of S.custs) {
      seen.add(c.id)
      const o = custObj(c), sx = Y.spots[c.spot]
      let x = sx
      if (c.state === 'in') x = Y.door.x + (sx - Y.door.x) * Math.min(1, 1 - c.walk / WALK)
      else if (c.state === 'out') x = sx + (Y.door.x - sx) * Math.min(1, 1 - c.walk / WALK)
      o.x = x
      o.p.setPosition(x, feetY())
      if (o.state !== c.state) {
        const v = sidesOf(c.who)
        if (c.state === 'wait') { o.p.face(v.stand).act('idle'); if (!o.bub) o.bub = bubble(c, o) }
        if (c.state === 'out') {
          o.p.face(v.back[0], v.back[1]).act('walk')
          if (o.bub) { for (const b of o.bub.list) b.destroy(); o.bub = null }
          if (c.happy) { if (o.p.hop) o.p.hop() } else o.p.setTint(0xffb0a0)
        }
        o.state = c.state
      }
      if (o.bub && c.state === 'wait') {
        const k = Math.max(0, c.pat / c.max), b = o.bub
        b.bar.width = Math.max(1, b.barW * k)
        b.bar.fillColor = k > 0.5 ? 0x5fdc6a : k > 0.3 ? 0xffc93c : 0xff4a3a
        const jit = k <= 0.3 ? Math.sin(clock * 40) * Math.max(1, Y.personH * 0.012) : 0
        for (const e of b.list) e.x = e.getData('x0') == null ? (e.setData('x0', e.x), e.x) : e.getData('x0') + jit
        b.items.forEach((it, i) => { it.tick.setVisible(!!c.done[i]); it.im.setAlpha(c.done[i] ? 0.45 : 1) })
      }
    }
    for (const [id, o] of custs) if (!seen.has(id)) { killCust(o); custs.delete(id) }
  }

  // ---------- станции и подносы по состоянию ----------
  function syncStations() {
    sim.S.stations.forEach((s, j) => {
      const v = stV[j]
      if (!v) return
      s.slots.forEach((q, k) => {
        const u = v.slots[k]
        if (!u) return
        const show = q.state !== 'idle' && !u.lag
        if (q.state !== u.last) { if (q.part) u.it.setTexture(partTex(q.part, u.ps)); u.last = q.state }
        u.it.setVisible(show)
        u.ring.clear()
        if (!show) return
        const r = u.ps * 0.58
        if (q.state === 'cook') {
          const k2 = Math.min(1, q.t / s.time)
          u.it.setAlpha(0.55 + k2 * 0.45).setScale(0.8 + k2 * 0.2).setY(u.y)
          u.ring.lineStyle(Math.max(3, r * 0.14), 0x1a1426, 0.55).strokeCircle(u.x, u.y, r)
          u.ring.lineStyle(Math.max(3, r * 0.12), 0xffffff, 1).beginPath().arc(u.x, u.y, r, -Math.PI / 2, -Math.PI / 2 + k2 * Math.PI * 2).strokePath()
        } else if (q.state === 'ready') {
          u.it.setAlpha(1).setScale(1).setY(u.y + Math.sin(clock * 6 + k) * u.ps * 0.04)
          const warn = s.burn > 0 && q.t > s.burn * 0.45
          if (warn) {
            const f = Math.min(1, q.t / s.burn)
            u.ring.lineStyle(Math.max(3, r * 0.14), 0xff4a3a, 0.5 + 0.5 * Math.abs(Math.sin(clock * (6 + f * 10)))).beginPath().arc(u.x, u.y, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2).strokePath()
            if ((u.smoke -= 1 / 60) <= 0 && J.puff && !eng.fast && !eng.low) { u.smoke = 0.35; J.puff(u.x, u.y - r * 0.6, -Math.PI / 2, { count: 1, size: 0.4, colors: ['#8a8a8a', '#cfcfcf'] }) }
          } else u.ring.lineStyle(Math.max(3, r * 0.14), 0x5fdc6a, 0.9).strokeCircle(u.x, u.y, r)
        } else if (q.state === 'burnt') {
          u.it.setAlpha(1).setScale(1).setY(u.y)
          if ((u.smoke -= 1 / 60) <= 0 && J.puff && !eng.fast && !eng.low) { u.smoke = 0.25; J.puff(u.x, u.y - r * 0.5, -Math.PI / 2, { count: 2, size: 0.6, colors: ['#3a3a3a', '#6a6a6a'] }) }
        }
      })
    })
  }
  function waitingFor(pi) {
    const r = recipeOf(T.recipes, sim.S.plates[pi].parts)
    return r >= 0 && sim.S.custs.some((c) => c.state === 'wait' && c.items.some((it, k) => it === r && !c.done[k]))
  }
  function syncPlates() {
    const S = sim.S
    S.plates.forEach((p, i) => {
      const v = plV[i]
      if (!v) return
      const parts = p.parts.slice(0, Math.max(0, p.parts.length - v.lag)), sig = parts.join('+')
      if (sig !== v.sig) {
        v.sig = sig
        if (parts.length) { v.key = prodTex(parts, v.ds); v.prod.setTexture(v.key).setVisible(true) } else v.prod.setVisible(false)
      }
      const ok = parts.length && !v.lag && waitingFor(i)
      v.badge.setVisible(!!ok)
      if (ok) v.badge.setScale(1 + Math.sin(clock * 8) * 0.1)
    })
    const v = plV[S.sel]
    selG.clear()
    if (v) {
      const a = 0.55 + 0.35 * Math.sin(clock * 5)
      selG.lineStyle(Math.max(3, Y.pw * 0.035), hexN(R.accent), a).strokeEllipse(v.x, v.y + Y.pw * 0.04, Y.pw * 1.02, Y.pw * 0.44)
    }
  }

  // ---------- полёт дугой ----------
  function posOf(at) {
    if (!at) return { x: W / 2, y: H / 2 }
    if (at.kind === 'src') { const v = srcV[at.i]; return v ? { x: v.x, y: v.y } : { x: W / 2, y: H } }
    if (at.kind === 'st') { const v = stV[at.i]; if (!v) return { x: W / 2, y: H * 0.7 }; const u = at.slot != null ? v.slots[at.slot] : null; return u ? { x: u.x, y: u.y } : { x: v.x, y: v.y } }
    if (at.kind === 'plate') { const v = plV[at.i]; return v ? { x: v.x, y: v.y - Y.pw * 0.12 } : { x: W / 2, y: Y.wallH } }
    if (at.kind === 'cust') { const c = sim.S.custs.find((q) => q.spot === at.i); const o = c && custs.get(c.id); return { x: o ? o.x : Y.spots[at.i] || W / 2, y: feetY() - Y.personH * 0.6 } }
    if (at.kind === 'trash') return { x: trashV.x, y: trashV.y }
    return { x: W / 2, y: H / 2 }
  }
  function fly(key, from, to, size, done) {
    const im = scene.add.image(from.x, from.y, key).setDepth(700)
    if (size) im.setDisplaySize(size, size)
    const d = Math.hypot(to.x - from.x, to.y - from.y), lift = Math.max(Y.H * 0.06, d * 0.38)
    const c = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift }
    flights.push({ im, a: from, b: to, c, t: 0, dur: Math.min(0.5, 0.22 + d / (Y.H * 4)), spin: (to.x >= from.x ? 1 : -1) * (0.6 + Math.random() * 0.6), done, s0: im.scaleX })
  }
  function flyStep(dt) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]
      f.t = Math.min(1, f.t + dt / f.dur)
      const t = f.t, u = 1 - t
      const x = u * u * f.a.x + 2 * u * t * f.c.x + t * t * f.b.x, y = u * u * f.a.y + 2 * u * t * f.c.y + t * t * f.b.y
      const dx = 2 * u * (f.c.x - f.a.x) + 2 * t * (f.b.x - f.c.x), dy = 2 * u * (f.c.y - f.a.y) + 2 * t * (f.b.y - f.c.y)
      f.im.setPosition(x, y).setRotation(Math.atan2(dy, dx) * 0.25 + f.spin * Math.sin(t * Math.PI) * 0.9).setScale(f.s0 * (1 + Math.sin(t * Math.PI) * 0.22))
      if (t >= 1) { f.im.destroy(); flights.splice(i, 1); try { if (f.done) f.done() } catch (e) { console.error('[shop2d] fly', e) } }
    }
  }
  function land(at) {
    if (!at) return
    if (at.kind === 'plate') { const v = plV[at.i]; if (v) { v.lag = Math.max(0, v.lag - 1); if (J.squash && !eng.fast) J.squash(v.im, 0.16) } }
    if (at.kind === 'st') { const v = stV[at.i]; const u = v && v.slots[at.slot]; if (u) { u.lag = 0; if (J.squash && !eng.fast) J.squash(v.im, 0.06); if (J.puff && !eng.fast && !eng.low) J.puff(u.x, u.y - u.ps * 0.3, -Math.PI / 2, { count: 2, size: 0.5, colors: ['#ffffff', '#e6e6e6'] }) } }
  }

  // ---------- отклик ----------
  function nope(at) {
    const o = at && (at.kind === 'src' ? srcV[at.i] : at.kind === 'st' ? stV[at.i] : at.kind === 'plate' ? plV[at.i] : null)
    if (o && o.im && !eng.fast) { if (J.flash) J.flash(o.im, 120, '#ff5a5a'); const x0 = o.im.x; scene.tweens.add({ targets: o.im, x: x0 + Y.H * 0.008, duration: 40, yoyo: true, repeat: 2, onComplete: () => o.im.setX(x0) }) }
    sound('nope', 'deny', { vol: 0.4 })
  }
  function feel(events) {
    if (!sim) return
    for (const e of events) {
      switch (e.type) {
        case 'add': {
          const from = posOf(e.from), to = posOf(e.to)
          const size = e.to.kind === 'plate' ? Math.round(Y.pw * 0.4) : Math.round(Y.sw * 0.26)
          if (e.to.kind === 'plate' && plV[e.to.i]) plV[e.to.i].lag++
          if (e.to.kind === 'st' && stV[e.to.i] && stV[e.to.i].slots[e.to.slot]) stV[e.to.i].slots[e.to.slot].lag = 1
          fly(partTex(e.part, size), from, to, size, () => land(e.to))
          if (e.from.kind === 'src' && srcV[e.from.i] && J.squash && !eng.fast) J.squash(srcV[e.from.i].im, 0.08)
          sound('add', 'pop', { vol: 0.35 })
          break
        }
        case 'serve': {
          const v = plV[e.plate], to = posOf({ kind: 'cust', i: e.spot })
          if (v && v.key) { const k = v.key; v.sig = ''; fly(k, { x: v.x, y: v.y - Y.pw * 0.2 }, to, Math.round(Y.pw * 0.5), () => { if (J.ring && !eng.fast) J.ring(to.x, to.y, { color: '#ffffff', size: Y.personH * 0.6 }) }) }
          sound('serve', 'swing', { vol: 0.4 })
          break
        }
        case 'pay': {
          const p = posOf({ kind: 'cust', i: e.spot })
          if (!eng.fast) {
            // Мелкий экран ретро: свои надпись и искры по размеру экрана (у J.gain размеры в пикселях большого экрана).
            if (small && J.text) { J.text(p.x, p.y - Y.personH * 0.3, '+' + money(T, e.money), { size: Math.max(10, Math.round(Y.H * 0.07)), color: '#69ff7e' }); if (J.burst && !eng.fast) J.burst(p.x, p.y - Y.personH * 0.3, { kind: 'star', colors: ['#69ff7e', '#ffffff'], count: 8 }) }
            else if (J.gain) J.gain(p.x, p.y - Y.personH * 0.3, e.money, { text: '+' + money(T, e.money), sound: false })
            if (e.perfect && J.text) J.text(p.x, p.y - Y.personH * 0.65, X.perfect, { size: Math.round(Y.H * 0.035), color: '#ffe45c' })
            if (e.combo >= 3 && J.combo) J.combo(e.combo, p.x + Y.personH * 0.4, p.y - Y.personH * 0.1, { text: 'x' + e.combo, sound: false })
          }
          sound('pay', 'coin', { vol: 0.6 })
          break
        }
        case 'order': sound('bell', 'tap', { vol: 0.35 }); break
        case 'hurry': break
        case 'angry': {
          const p = posOf({ kind: 'cust', i: e.spot })
          const c = sim.S.custs.find((q) => q.id === e.id), o = c && custs.get(c.id)
          if (o && o.p.act) o.p.act('hurt')
          if (!eng.fast) { if (J.burst) J.burst(p.x, p.y - Y.personH * 0.3, { kind: 'smoke', colors: ['#ff5a3a', '#3a2a2a'], count: 10 }); L.fx.shake(0.006, 180); eng.toast(X.angry, 1.3) }
          sound('angry', 'loss', { vol: 0.5 })
          break
        }
        case 'ready': { const u = stV[e.st] && stV[e.st].slots[e.slot]; if (u && J.ring && !eng.fast) J.ring(u.x, u.y, { color: '#5fdc6a', size: u.ps * 1.6 }); sound('ready', 'gem', { vol: 0.3 }); break }
        case 'burnt': { const u = stV[e.st] && stV[e.st].slots[e.slot]; if (u && !eng.fast) { if (J.puff) J.puff(u.x, u.y, -Math.PI / 2, { count: 6, size: 1, colors: ['#2a2a2a', '#6a6a6a'] }); eng.toast(X.burnt, 1) } sound('burnt', 'deny', { vol: 0.5 }); break }
        case 'trash': {
          const from = posOf(e.from), to = posOf({ kind: 'trash' })
          const key = e.parts ? (plV[e.from.i] && plV[e.from.i].key) : e.part ? partTex(e.part, Math.round(Y.sw * 0.26)) : null
          if (e.from.kind === 'plate' && plV[e.from.i]) plV[e.from.i].sig = ''
          if (key) fly(key, from, to, Math.round(Y.pw * 0.4), () => { if (J.squash && !eng.fast && trashV) J.squash(trashV.im, 0.2); if (J.burst && !eng.fast) J.burst(to.x, to.y, { kind: 'smoke', colors: ['#9a9a9a', '#d0d0d0'], count: 5 }) })
          sound('trash', 'crash', { vol: 0.25 })
          break
        }
        case 'nope': nope(e.at); if (!eng.fast && e.why === 'busy') eng.toast(X.busy, 0.9); if (!eng.fast && e.why === 'nobody') eng.toast(X.nope, 1); break
        case 'select': sound('add', 'click', { vol: 0.25 }); break
        case 'last': eng.banner(X.last, '', false, 1.2); break
        case 'lifeLost': if (e.left > 0) eng.toast((X.lifeLost || '').replace('{n}', e.left), 1.4); break
      }
    }
  }

  // ---------- кадр ----------
  function update(dt) {
    if (!sim) return
    clock += dt
    syncCusts()
    syncStations()
    syncPlates()
    flyStep(dt)
    // К концу дня темнеет (если день дневной).
    if (T.time === 'day' && T.mode === 'days' && L.post && L.post.daytime && !dusk && sim.S.planned && sim.S.spawned >= sim.S.planned * 0.75) { dusk = true; if (!eng.fast) L.post.daytime('dusk', { ms: 6000 }) }
  }

  function build(s) {
    sim = s
    for (const o of built) { try { o.destroy() } catch (_) {} }
    built = []
    for (const o of custs.values()) killCust(o)
    custs.clear()
    for (const f of flights) f.im.destroy()
    flights.length = 0
    stV.length = 0; srcV.length = 0; plV.length = 0
    Y = layoutOf(W, H, T, s.S.plates.length)
    eng.K = s.K
    room()
    stations()
    if (dusk && L.post && L.post.daytime) L.post.daytime(T.time === 'evening' ? 'dusk' : T.time === 'night' ? 'night' : 'day', { ms: 600 })
    dusk = false
    for (const a of addList) place(a)
  }

  // ---------- свои объекты (game.add) ----------
  function place(a) {
    const o = typeof a.obj === 'function' ? a.make() : a.obj
    if (!o) return
    if (o.getContext && !o.setPosition) { const key = 'shop2d:add:' + (a.id || (a.id = Math.random().toString(36).slice(2))); if (!scene.textures.exists(key)) scene.textures.addCanvas(key, o); a.cur = scene.add.image(0, 0, key) } else a.cur = o
    if (a.cur.setPosition) a.cur.setPosition(W * (a.at.x != null ? a.at.x : 0.5), H * (a.at.y != null ? a.at.y : 0.5))
    if (a.cur.setDepth && a.cur.depth === 0) a.cur.setDepth(650)
  }
  function add(obj, at) {
    const a = { obj, at: at || {}, make: () => obj(scene, { L, W, H, at: at || {} }) }
    addList.push(a)
    if (sim) place(a)
    return { obj: a.cur, destroy() { try { if (a.cur && a.cur.destroy) a.cur.destroy() } catch (_) {} addList = addList.filter((q) => q !== a) } }
  }

  return {
    build, update, feel, add, posOf,
    onCmd(fn) { onCmd = typeof fn === 'function' ? fn : () => {} },
    get layout() { return Y },
    // Где на экране (доли) ящик, станция, поднос, гость: для проверки касанием.
    screenOf(at) { const p = posOf(at); return { x: p.x / W, y: p.y / H } },
  }
}
