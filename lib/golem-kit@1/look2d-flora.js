/*
 * look2d-flora.js: деревья, кусты, камни, постройки и машины 2D со спрайтов, снятых с 3D (задание 2d-trees, 01.12.2026).
 * Обычный скрипт, look2d.js ставит его сам рядом с собой (только Phaser 4, как look2d-sprites.js). Листы снимает
 * scripts/golem-sprites/bake.mjs (закрытая часть) в golem-sprites@1: flora-side.webp и flora-top.webp (деревья
 * сбоку и сверху в три четверти, по 4 кадра изгиба ветром, рельеф *_n.webp), town.webp (постройки 2D-стройки),
 * cars.webp (машины строго сверху, нос вправо). Деревья — свой генератор (ствол, ветви, листва пучками), камни тоже,
 * пальмы и дома — модели Kenney CC0, машины — golem-cars@1 (MIT).
 *
 *   await Golem.flora2d.ready({ flora: 'side' | 'top', town: true, cars: true })   листы (экран загрузки ждёт)
 *   Golem.flora2d.has('side' | 'top' | 'town' | 'cars')
 *   L.tree(x, y, { kind, size, v, still })   look2d берёт лист сам, когда он загружен (вид L.flora: opts.flora
 *                                            look2d, по умолчанию 'side'); нет листа — прежний рисунок, лист пришёл
 *                                            позже — деревья L.tree меняются сами
 *   L.tex('tree' | 'pine' | 'birch' | 'bush' | 'rock' | 'palm' | 'dead', o)       то же картинкой
 *   Golem.flora2d.origin(key)                 точка основания текстуры [ox, oy] (тень выходит за основание)
 *   Golem.flora2d.town(name) / car(kind)      кадр листа построек и машин для своих холстов (стройка 2D)
 *   Golem.flora2d.stylize(canvas, look, o)    обводка и цвет по стилю (мульт, аниме, минимал, реализм, неон)
 *
 * Стиль: мульт и аниме — обводка краской стиля, минимал светлее, реализм приглушён без обводки (как аэросъёмка),
 * пиксельные и ретро — сетка и палитра стиля. Листва перекрашивается в цвет листвы сеттинга (или o.color).
 * Выключатель: Golem.look2d(this, { flora: false }) или тема trees2d: false у движков — прежний вид.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.flora2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-flora ' + where, e) } catch (_) {} }
  const DIR = 'golem-sprites@1'
  const own = (() => { try { const s = doc && doc.currentScript && doc.currentScript.src; return s && /look2d-flora\.js/.test(s) ? s : '' } catch (_) { return '' } })()
  let base = own ? own.replace(/golem-kit@1\/look2d-flora\.js.*$/, DIR + '/') : 'lib/' + DIR + '/'
  const st = { man: null, manP: null, part: {}, wait: {}, origin: new Map(), pending: [], texs: [] }
  const loadImg = (src) => new Promise((ok) => { const im = new root.Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src })
  function manifest() {
    if (st.manP) return st.manP
    st.manP = (async () => {
      try {
        let r = await root.fetch(base + 'manifest.json')
        if (!r.ok && base !== 'lib/' + DIR + '/') { base = 'lib/' + DIR + '/'; r = await root.fetch(base + 'manifest.json') }
        st.man = r.ok ? await r.json() : null
      } catch (_) { st.man = null }
      return st.man
    })()
    return st.manP
  }
  // Рельеф нужен только свету (Phaser 4 на ПК): на телефоне и слабом устройстве не грузится.
  const wantNormal = () => !(G.isTouch || (G.quality && G.quality.tier === 'low') || (root.matchMedia && root.matchMedia('(pointer: coarse)').matches))
  const infoOf = (man, part) => (!man ? null : part === 'town' ? man.town : part === 'cars' ? man.cars : man.flora && man.flora[part])
  function load(part) {
    if (st.wait[part]) return st.wait[part]
    st.wait[part] = (async () => {
      const man = await manifest(), info = infoOf(man, part)
      if (!info) return false
      const [col, nor] = await Promise.all([loadImg(base + info.file), wantNormal() && info.normal ? loadImg(base + info.normal) : null])
      if (!col) return false
      st.part[part] = { col, nor, info }
      if (part === 'side' || part === 'top') upgrade(part)
      return true
    })().catch((e) => { warn('load ' + part, e); return false })
    return st.wait[part]
  }
  function ready(o) {
    o = o || {}
    const list = [o.flora, o.town && 'town', o.cars && 'cars'].filter(Boolean)
    if (!list.length) return Promise.resolve(false)
    const p = Promise.all(list.map(load)).then((r) => r.every(Boolean))
    return G.loading ? G.loading(p) : p
  }
  const has = (part) => !!st.part[part]

  // ---------- цвет и стиль ----------
  const rgbOf = (hex) => { const s = String(hex || '#000').replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  function hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2
    if (mx === mn) return [0, 0, l]
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn)
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
    return [h / 6, s, l]
  }
  function rgb(h, s, l) {
    if (!s) return [l * 255, l * 255, l * 255]
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q
    const f = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p }
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255]
  }
  // Листва (зелёные точки) в цвет leaf: тон и насыщенность от цвета, светлота своя (сдвиг к светлоте цвета вполовину).
  // rock: серое в цвет камня умножением.
  function tint(d, leaf, rock) {
    const L0 = leaf ? hsl(...rgbOf(leaf)) : null, R0 = rock ? rgbOf(rock) : null
    const base = 0.32 // светлота листвы съёмки
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) continue
      const r = d[i], g = d[i + 1], b = d[i + 2]
      if (L0 && g > r * 1.05 && g >= b) {
        const [, s, l] = hsl(r, g, b), o = rgb(L0[0], Math.min(1, s * 0.35 + L0[1] * 0.65), Math.max(0, Math.min(1, l * 1.15 + (L0[2] - base) * 0.8)))
        d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]
      } else if (R0 && Math.abs(r - g) < 24 && Math.abs(g - b) < 28) {
        d[i] = Math.min(255, (r * R0[0]) / 150); d[i + 1] = Math.min(255, (g * R0[1]) / 146); d[i + 2] = Math.min(255, (b * R0[2]) / 138)
      }
    }
  }
  // Стиль: обводка (мульт 2 точки, аниме 1) вокруг сплошного, без тени; минимал светлее, реализм приглушён, неон темнее.
  function stylize(c, look, o) {
    o = o || {}
    const s = (look && (look.style2d || look.style)) || 'toon', x = c.getContext('2d', { willReadFrequently: true })
    const W = c.width, H = c.height, img = x.getImageData(0, 0, W, H), d = img.data
    if (o.leaf || o.rock) tint(d, o.leaf, o.rock)
    if (s === 'minimal' || s === 'real' || s === 'neon') {
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue
        if (s === 'minimal') { d[i] += (255 - d[i]) * 0.14; d[i + 1] += (255 - d[i + 1]) * 0.14; d[i + 2] += (255 - d[i + 2]) * 0.14 }
        else if (s === 'neon') { d[i] *= 0.55; d[i + 1] *= 0.55; d[i + 2] *= 0.6 }
        else { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; d[i] += (l - d[i]) * 0.22; d[i + 1] += (l - d[i + 1]) * 0.22; d[i + 2] += (l - d[i + 2]) * 0.22 }
      }
    }
    const lw = o.outline === false ? 0 : s === 'toon' || s === 'clay' || s === 'lowpoly' ? (o.thin ? 1 : 2) : s === 'anime' ? 1 : 0
    if (lw) {
      const ink = rgbOf((look && look.palette && look.palette.ink) || '#1a1030'), N = W * H, solid = new Uint8Array(N)
      for (let i = 0; i < N; i++) solid[i] = d[i * 4 + 3] > 150 ? 1 : 0
      let edge = solid
      for (let k = 0; k < lw; k++) {
        const nx = new Uint8Array(N)
        for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const i = y * W + X; nx[i] = edge[i] || (X > 0 && edge[i - 1]) || (X < W - 1 && edge[i + 1]) || (y > 0 && edge[i - W]) || (y < H - 1 && edge[i + W]) ? 1 : 0 }
        edge = nx
      }
      for (let i = 0; i < N; i++) if (edge[i] && !solid[i]) { d[i * 4] = ink[0]; d[i * 4 + 1] = ink[1]; d[i * 4 + 2] = ink[2]; d[i * 4 + 3] = 255 }
    }
    x.putImageData(img, 0, 0)
    return c
  }
  const cnv = (w, h) => { const c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c }
  // Часть листа (sx, sy, sw, sh) в w x h: уменьшение ступенями по половине (у текстур Phaser нет мип-уровней).
  function cut(src, sx, sy, sw, sh, w, h) {
    let cur = src, cx = sx, cy = sy, cw = sw, ch = sh
    while (cw / 2 >= w * 1.4 && ch / 2 >= h * 1.4) {
      const c = cnv(cw / 2, ch / 2), x = c.getContext('2d')
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
      x.drawImage(cur, cx, cy, cw, ch, 0, 0, c.width, c.height)
      cur = c; cx = 0; cy = 0; cw = c.width; ch = c.height
    }
    const out = cnv(w, h), x = out.getContext('2d', { willReadFrequently: true })
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'
    x.drawImage(cur, cx, cy, cw, ch, 0, 0, out.width, out.height)
    return out
  }

  // ---------- деревья ----------
  // Размер по умолчанию и высота к ширине — как у рисунков look2d (KINDS), чтобы деревья встали в прежний рост.
  const DEF = { tree: [90, 120], pine: [80, 120], birch: [70, 120], bush: [64, 40], rock: [52, 36], palm: [80, 130], dead: [80, 120] }
  const LEAFY = { tree: 1, birch: 1, bush: 1, palm: 1, pine: 1 }
  const KINDS = Object.keys(DEF)
  const CALM = [1, 1, 2, 2, 1, 1, 0, 0], GUST = [2, 3, 3, 3, 2, 3, 3, 2]
  const mixHex = (a, b, t) => { const A = rgbOf(a), B = rgbOf(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('') }
  function itemOf(view, kind, v) {
    const P = st.part[view]
    if (!P) return null
    const items = P.info.items
    let n = 0
    while (items[kind + ':' + n]) n++
    if (!n) return null
    return { P, it: items[kind + ':' + ((Math.abs(v | 0)) % n)], vars: n }
  }
  // Текстура кадра f дерева: ключ и точка основания. o: size | w | h, color, v.
  function frameTex(L, view, kind, o, f) {
    const q = itemOf(view, kind, o.v)
    if (!q) return null
    const { P, it } = q, F = P.info.frame, lk = L.look, pix = lk.style2d === 'pixel', u = Math.max(1, L.unit || 1)
    const d = DEF[kind], H0 = o.h || (o.w || o.size || d[0]) * (d[1] / d[0]), H = Math.max(8, Math.round(H0 / 8) * 8) // шагом 8: деревья разного размера делят текстуры
    const fi = Math.min(it.frames - 1, f | 0)
    const key = 'golem:flora:' + view + ':' + (lk.style2d || lk.style) + ':' + lk.setting + ':' + u + ':' + kind + ':' + it.row + ':' + Math.round(H) + ':' + (o.color || '') + ':' + fi
    if (L.scene.textures.exists(key)) return key
    const k = H / Math.max(1, it.foot[1] - it.body[1]), bx = it.box, p = pix ? 0 : 2
    const sw = bx[2] - bx[0], sh = bx[3] - bx[1], w = Math.ceil(sw * k) + p * 2, h = Math.ceil(sh * k) + p * 2
    const sx = fi * F[0] + bx[0], sy = it.row * F[1] + bx[1]
    let c = cnv(w, h)
    c.getContext('2d', { willReadFrequently: true }).drawImage(cut(P.col, sx, sy, sw, sh, w - p * 2, h - p * 2), p, p)
    const leaf = LEAFY[kind] ? o.color || (kind === 'birch' ? mixHex(L.palette.leaf, '#d8e86a', 0.35) : kind === 'pine' ? mixHex(L.palette.leaf, '#1d3b2a', 0.25) : L.palette.leaf) : null
    const rock = kind === 'rock' ? o.color || L.palette.rock : null
    let ox = ((it.foot[0] - bx[0]) * k + p) / w, oy = ((it.foot[1] - bx[1]) * k + p) / h
    if (pix) {
      stylize(c, lk, { leaf, rock, outline: false })
      try { const art = G.look2d.pixelize(c, { width: Math.max(2, Math.round(w / u)), style: lk.style, setting: lk.setting }); c = cnv(art.width * u, art.height * u); const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(art, 0, 0, c.width, c.height) } catch (e) { warn('pixelize', e) }
    } else stylize(c, lk, { leaf, rock, thin: true })
    L.scene.textures.addCanvas(key, c)
    st.origin.set(key, [ox, oy])
    // Рельеф листа для света (Phaser 4 на ПК): тот же кусок, прозрачность цвета.
    if (P.nor && !pix && L.light && L.light.on) {
      try {
        const n = cnv(w, h), nx = n.getContext('2d', { willReadFrequently: true })
        nx.fillStyle = 'rgb(128,128,255)'; nx.fillRect(0, 0, w, h)
        nx.drawImage(cut(P.nor, sx, sy, sw, sh, w - p * 2, h - p * 2), p, p)
        const a = c.getContext('2d').getImageData(0, 0, w, h).data, img = nx.getImageData(0, 0, w, h), dd = img.data
        for (let i = 3; i < dd.length; i += 4) dd[i] = a[i]
        nx.putImageData(img, 0, 0)
        L.scene.textures.get(key).setDataSource(n)
      } catch (e) { warn('normal', e) }
    }
    if (L.retro && L.retro.limit) L.retro.limit(key)
    return key
  }
  const on = (L) => L && L.flora !== false && !!st.part[L.flora || 'side']
  // L.tex для деревьев: кадр без ветра (1: прямо). null — листа нет (прежний рисунок).
  function tex(L, kind, o) {
    if (!on(L) || !DEF[kind]) return null
    return frameTex(L, L.flora || 'side', kind, o || {}, 1)
  }
  const origin = (key) => st.origin.get(key) || [0.5, 1]
  // L.tree: картинка и запись ветра look2d { img, calm, gust, key, ph, windy, leafy, leaf }; null — листа нет.
  function tree(L, x, y, o) {
    const view = L.flora || 'side'
    if (L.flora === false || !DEF[o.kind]) return null
    if (!st.part[view]) { load(view); return null }
    const q = itemOf(view, o.kind, o.v)
    if (!q) return null
    // Без ветра (ретро, слабое устройство, дальний лес) — один кадр, прямо.
    if (o.still || q.it.frames < 2) {
      const k1 = frameTex(L, view, o.kind, o, 1)
      if (!k1) return null
      const org = origin(k1)
      return { img: L.scene.add.image(x, y, k1).setOrigin(org[0], org[1]), rec: null }
    }
    const keys = [0, 1, 2, 3].map((f) => frameTex(L, view, o.kind, o, f))
    if (keys.some((k) => !k)) return null
    const calm = CALM.map((i) => keys[Math.min(i, q.it.frames - 1)]), gust = GUST.map((i) => keys[Math.min(i, q.it.frames - 1)])
    const k0 = calm[0], img = L.scene.add.image(x, y, k0), org = origin(k0)
    img.setOrigin(org[0], org[1])
    return { img, rec: { img, calm, gust, key: k0, ph: Math.random() * 8, windy: false, leafy: !!LEAFY[o.kind] && o.kind !== 'pine', leaf: o.color || L.palette.leaf } }
  }
  // Лист пришёл после деревьев (свой код без ожидания): прежние деревья L.tree меняются на спрайты.
  function remember(L, rec, o) { if (st.pending.length < 400) st.pending.push({ L, rec, o }) }
  // L.tex('tree' | 'rock' ...) до листа (04.12: на стенде и в играх без ожидания деревья так и оставались рисунком):
  // запоминаем ключ рисунка, лист грузится, потом все картинки сцены с этим ключом получают кадр листа.
  function later(L, key, kind, o) {
    if (!L || L.flora === false || !DEF[kind] || st.texs.length > 400) return
    const view = L.flora || 'side'
    if (st.part[view]) return
    if (!st.texs.some((e) => e.L === L && e.key === key)) st.texs.push({ L, key, kind, o: Object.assign({}, o), view })
    load(view)
  }
  function swapTex(view) {
    const list = st.texs.filter((e) => e.view === view)
    st.texs = st.texs.filter((e) => e.view !== view)
    for (const e of list) {
      try {
        const sc = e.L.scene
        if (!sc || !sc.sys || !sc.children) continue
        const fk = frameTex(e.L, view, e.kind, e.o, 1)
        if (!fk) continue
        const org = origin(fk)
        for (const obj of sc.children.list) {
          if (!obj.texture || obj.texture.key !== e.key || !obj.setTexture) continue
          // Основание у земли (origin y 1, как у деревьев) — точка основания листа; иначе прежняя середина.
          const foot = obj.originY > 0.95
          obj.setTexture(fk)
          if (foot) obj.setOrigin(org[0], org[1])
        }
      } catch (er) { warn('swap', er) }
    }
  }
  function upgrade(view) {
    swapTex(view)
    const list = st.pending.splice(0)
    for (const e of list) {
      try {
        const img = e.rec.img
        if (!img || !img.scene || (e.L.flora || 'side') !== view) continue
        const q = itemOf(view, e.o.kind, e.o.v)
        if (!q) continue
        const keys = [0, 1, 2, 3].map((f) => frameTex(e.L, view, e.o.kind, e.o, f))
        e.rec.calm = CALM.map((i) => keys[Math.min(i, q.it.frames - 1)]); e.rec.gust = GUST.map((i) => keys[Math.min(i, q.it.frames - 1)])
        e.rec.key = e.rec.calm[0]; img.setTexture(e.rec.key)
        const org = origin(e.rec.key); img.setOrigin(org[0], org[1])
      } catch (er) { warn('upgrade', er) }
    }
  }

  // ---------- постройки и машины ----------
  // Кадр листа: { img, nor, sx, sy, sw, sh, it } (it: foot, fp, body, box из манифеста).
  function town(name) {
    const P = st.part.town, it = P && P.info.items[name]
    if (!it) return null
    const F = P.info.frame, b = it.box
    return { img: P.col, nor: P.nor, sx: it.col * F[0] + b[0], sy: b[1], sw: b[2] - b[0], sh: b[3] - b[1], it }
  }
  function car(kind) {
    const P = st.part.cars, it = P && P.info.items[kind]
    if (!it) return null
    const F = P.info.frame
    return { img: P.col, sx: it.col * F[0], sy: 0, sw: F[0], sh: F[1], it }
  }
  G.flora2d = { ready, load, has, tex, tree, remember, later, origin, town, car, stylize, cut, KINDS, _: st, get base() { return base } }
})(typeof window !== 'undefined' ? window : this)
