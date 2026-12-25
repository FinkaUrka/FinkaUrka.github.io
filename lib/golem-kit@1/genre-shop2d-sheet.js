/*
 * genre-shop2d-sheet.js: картинки лавки со снятых 3D-моделей (задание fix-1204b, 04.12.2026) для движка «мастерская,
 * магазин, кухня» (genre-shop2d.js). Листы снимает scripts/golem-sprites/bake-shop.mjs (закрытая часть) в папку
 * golem-sprites@1 рядом с набором: shop-food.webp (детали поштучно, готовое слоями: бургер, пицца, кофе, робот, колба,
 * букет), shop-gear.webp (станции, ящики с горкой, подносы, мусорка), shop-room.webp (стена модулями, дверь, окно,
 * доска меню, полка с вещами), рельеф *_n.webp, описание shop.json.
 * Нет папки или листа (старый архив, Phaser 3): движок рисует прежними рисунками кодом (genre-shop2d-art.js).
 *
 *   await loadShopSheets()        листы и описание (экран загрузки ждёт); false, если их нет
 *   sheetHas(key)                 есть ли кадр: 'part:bun', 'burger:patty', 'st:grill', 'crate:crate:bun', 'tray:plate'
 *   sheetDraw(x, key, dx, dy, dw, dh)   кадр в холст (цвет); sheetDrawN: то же из рельефа
 *   sheetCanvas(key, w, h)        холст w x h с кадром (вписан по центру) и холст рельефа в поле _n
 *   kitKey(base, kind)            вариант по набору: 'cup' в бургерной: 'cup@burger' (бумажный стакан)
 *   family(name)                  { k, pitch, layers: { слой: { y0, h } } } слоёв готового
 *   station(look)                 { slots: [[[fx, fy]], ...] } места деталей на станции (доли кадра) для 1, 2, 3 мест
 */
const DIR = 'golem-sprites@1'
const st = { man: null, img: {}, nor: {}, wait: null, kind: 'burger' }
// Варианты по набору: какой набор каким вариантом рисуется.
const VARIANT = { 'cup@pizza': 'cup@burger', 'oven@pizza': 'oven@pizza' }

function baseUrl() {
  try { return new URL('../' + DIR + '/', import.meta.url).href } catch (_) { return 'lib/' + DIR + '/' }
}
const loadImg = (src) => new Promise((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src })
// Рельеф нужен только свету (Phaser 4 на ПК): на телефоне и слабом устройстве не грузится.
function wantNormal() {
  const G = globalThis.Golem
  return !(G && (G.isTouch || (G.quality && G.quality.tier === 'low'))) && !(globalThis.matchMedia && globalThis.matchMedia('(pointer: coarse)').matches)
}

export function loadShopSheets() {
  if (st.wait) return st.wait
  st.wait = (async () => {
    const base = baseUrl()
    try {
      const r = await fetch(base + 'shop.json')
      if (!r.ok) return false
      st.man = await r.json()
    } catch (_) { return false }
    const nor = wantNormal()
    await Promise.all(['food', 'gear', 'room'].map(async (s) => {
      const m = st.man[s]
      if (!m) return
      const [c, n] = await Promise.all([loadImg(base + m.file), nor && m.normal ? loadImg(base + m.normal) : null])
      if (c) { st.img[s] = c; st.nor[s] = n }
    }))
    return !!(st.img.food || st.img.gear || st.img.room)
  })().catch((e) => { console.warn('[shop2d] sheets', e); return false })
  return st.wait
}

export const setSheetKind = (k) => { st.kind = k || 'burger' }
function where(key) {
  if (!st.man) return null
  for (const s of ['food', 'gear', 'room']) { const m = st.man[s]; if (m && st.img[s] && m.items[key]) return { s, it: m.items[key] } }
  return null
}
export const sheetHas = (key) => !!where(key)
export function kitKey(prefix, base, kind) {
  const v = base + '@' + (kind || st.kind), k = VARIANT[v] || v
  return sheetHas(prefix + k) ? prefix + k : prefix + base
}
function drawFrom(src, x, key, dx, dy, dw, dh) {
  const w = where(key)
  if (!w) return false
  const im = src[w.s]
  if (!im) return false
  const [sx, sy, sw, sh] = w.it.r
  x.drawImage(im, sx, sy, sw, sh, dx, dy, dw == null ? sw : dw, dh == null ? sh : dh)
  return true
}
export const sheetDraw = (x, key, dx, dy, dw, dh) => drawFrom(st.img, x, key, dx, dy, dw, dh)
export const sheetDrawN = (x, key, dx, dy, dw, dh) => drawFrom(st.nor, x, key, dx, dy, dw, dh)
export const sheetFrame = (key) => { const w = where(key); return w ? w.it.r.slice() : null }
export const hasNormals = () => !!(st.nor.food || st.nor.gear || st.nor.room)

function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c }
// Уменьшение ступенями по половине: у холста нет мип-уровней, крупный кадр в мелкий без ряби.
function step(im, sx, sy, sw, sh, w, h) {
  let cur = im, cx = sx, cy = sy, cw = sw, ch = sh
  while (cw / 2 >= w * 1.3 && ch / 2 >= h * 1.3) {
    const c = canvasOf(cw / 2, ch / 2), x = c.getContext('2d')
    x.imageSmoothingQuality = 'high'
    x.drawImage(cur, cx, cy, cw, ch, 0, 0, c.width, c.height)
    cur = c; cx = 0; cy = 0; cw = c.width; ch = c.height
  }
  return [cur, cx, cy, cw, ch]
}
// Видимая часть кадра (без пустых полей вокруг): [x, y, w, h] в листе, один раз на кадр.
const boxes = {}
function boxOf(key, wh) {
  if (boxes[key]) return boxes[key]
  const [sx, sy, sw, sh] = wh.it.r, c = canvasOf(sw, sh), x = c.getContext('2d', { willReadFrequently: true })
  x.drawImage(st.img[wh.s], sx, sy, sw, sh, 0, 0, sw, sh)
  const d = x.getImageData(0, 0, sw, sh).data
  let x0 = sw, y0 = sh, x1 = -1, y1 = -1
  for (let y = 0; y < sh; y++) for (let i = 0; i < sw; i++) if (d[(y * sw + i) * 4 + 3] > 10) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (y < y0) y0 = y; if (y > y1) y1 = y }
  boxes[key] = x1 < 0 ? wh.it.r.slice() : [sx + x0, sy + y0, x1 - x0 + 1, y1 - y0 + 1]
  return boxes[key]
}
// Холст w x h с кадром key, вписанным по центру (align 'bottom': к низу; trim: без пустых полей кадра, крупнее);
// рельеф в c._n; c._at(fx, fy): доли кадра в доли холста (места деталей станции).
export function sheetCanvas(key, w, h, align, trim) {
  const wh = where(key)
  if (!wh) return null
  const fr = wh.it.r, [sx, sy, sw, sh] = trim ? boxOf(key, wh) : fr, k = Math.min(w / sw, h / sh), dw = sw * k, dh = sh * k
  const dx = (w - dw) / 2, dy = align === 'bottom' ? h - dh : (h - dh) / 2
  const out = (src) => {
    const im = src[wh.s]
    if (!im) return null
    const c = canvasOf(w, h), x = c.getContext('2d', { willReadFrequently: true })
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
    const [a, ax, ay, aw, ah] = step(im, sx, sy, sw, sh, dw, dh)
    x.drawImage(a, ax, ay, aw, ah, dx, dy, dw, dh)
    return c
  }
  const c = out(st.img)
  if (c) {
    c._n = out(st.nor)
    c._at = (fx, fy) => [(dx + (fr[0] + fx * fr[2] - sx) * k) / w, (dy + (fr[1] + fy * fr[3] - sy) * k) / h]
  }
  return c
}
// Холст по слоям (готовое): list: [{ key, dy (доли высоты кадра вверх), tint }]; кадры одного размера (семья).
export function layersCanvas(list, size) {
  const first = list.find((l) => where(l.key))
  if (!first) return null
  const [, , fw, fh] = where(first.key).it.r, k = size / Math.max(fw, fh)
  const make = (src) => {
    const c = canvasOf(size, size), x = c.getContext('2d', { willReadFrequently: true })
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
    for (const l of list) {
      const w = where(l.key)
      if (!w || !src[w.s]) continue
      const [sx, sy, sw, sh] = w.it.r, dw = sw * k, dh = sh * k, dx = (size - dw) / 2, dy = size - dh - (l.dy || 0) * dh
      const [a, ax, ay, aw, ah] = step(src[w.s], sx, sy, sw, sh, dw, dh)
      if (l.tint && src === st.img) {
        // Жидкость: серый кадр умножением в цвет смеси, прозрачность кадра.
        const t = canvasOf(dw, dh), tx = t.getContext('2d')
        tx.drawImage(a, ax, ay, aw, ah, 0, 0, t.width, t.height)
        tx.globalCompositeOperation = 'multiply'; tx.fillStyle = l.tint; tx.fillRect(0, 0, t.width, t.height)
        tx.globalCompositeOperation = 'destination-in'; tx.drawImage(a, ax, ay, aw, ah, 0, 0, t.width, t.height)
        x.drawImage(t, dx, dy, dw, dh)
      } else x.drawImage(a, ax, ay, aw, ah, dx, dy, dw, dh)
    }
    return c
  }
  const c = make(st.img)
  if (st.nor[where(first.key).s]) c._n = make(st.nor)
  return c
}
export const family = (name) => (st.man && st.man.food && st.man.food.families && st.man.food.families[name]) || null
// Комната вида лавки: { glass: [x0, y0, x1, y1] доли кадра окна, plank: доля высоты полки (верх доски) }.
export const roomMeta = (kind) => (st.man && st.man.room && st.man.room.rooms && st.man.room.rooms[kind]) || null
export const station = (look) => (st.man && st.man.gear && st.man.gear.stations && st.man.gear.stations[look]) || null
