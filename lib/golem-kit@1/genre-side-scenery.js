/*
 * genre-side-scenery.js: задний план вида сбоку слоями параллакса (Дима 04.12.2026: «фон, облака и всё остальное
 * нарисовано стрёмными кружочками»). Вместо кругов с обводкой и треугольников look2d: объёмные кучевые облака из шума
 * со светом от солнца и плоским низом, дальние горы с гребнями, осыпями, снегом и дымкой, ближние холмы с травой и
 * рощами, опушка из деревьев листа flora-side (снятых с 3D). Цвета из палитры темы и сеттинга, свет сверху слева, как
 * у листов персонажей. В пиксельных и ретро-стилях те же слои через сетку и палитру стиля (Golem.look2d.pixelize).
 *
 *   const sc = makeScenery(scene, L, T, W, H)   // null: сеттинг без природы (город, космос, под водой) — слои look2d
 *   sc.update(camX, camY, dt)                    // каждый кадр; sc.destroy()
 *   sceneryFor(T) -> true | false                // будет ли свой задний план (движок выключает слои look2d)
 *
 * Каждый слой — холст ширины LW, по краям без шва (шум с периодом LW), две копии рядом. Холсты кешируются текстурами
 * Phaser по стилю, сеттингу и размеру: пересборка уровня их не рисует заново.
 */

const NATURE = { nature: 1, medieval: 1, fantasy: 1, desert: 1, hell: 1 }
export const sceneryFor = (T) => !!NATURE[T.setting] && T.scenery !== false

// ---------- шум: значения на решётке с периодом по x (слой без шва) ----------
function hash(i, j, s) { let h = (i * 374761393 + j * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }
const fade = (t) => t * t * (3 - 2 * t)
function noise2(x, y, px, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = fade(x - xi), fy = fade(y - yi)
  const a = (i) => ((i % px) + px) % px
  const v00 = hash(a(xi), yi, s), v10 = hash(a(xi + 1), yi, s), v01 = hash(a(xi), yi + 1, s), v11 = hash(a(xi + 1), yi + 1, s)
  return (v00 + (v10 - v00) * fx) + ((v01 + (v11 - v01) * fx) - (v00 + (v10 - v00) * fx)) * fy
}
// fBm: x в долях слоя (0..1 — один период), f — частота (целое: период совпадает с краем слоя).
function fbm(x, y, f, oct, s) { let v = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { const k = f << o; v += a * noise2(x * k, y * k, k, s + o * 17); n += a; a *= 0.5 } return v / n }
function ridged(x, y, f, oct, s) { let v = 0, a = 0.5, n = 0; for (let o = 0; o < oct; o++) { const k = f << o; const r = 1 - Math.abs(noise2(x * k, y * k, k, s + o * 31) * 2 - 1); v += a * r * r; n += a; a *= 0.5 } return v / n }

// ---------- цвет ----------
const rgbOf = (hex) => { const s = String(hex || '#000').replace('#', ''), f = s.length === 3 ? s.replace(/(.)/g, '$1$1') : s, n = parseInt(f.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c }

// Цвета слоёв по сеттингу: горы, холмы, опушка, снег, облака; ночь и стиль меняют тон.
function colorsOf(P, setting) {
  const sky = rgbOf(P.sky), hor = rgbOf(P.horizon), rock = rgbOf(P.rock), ground = rgbOf(P.ground), leaf = rgbOf(P.leaf || P.scenery)
  const desert = setting === 'desert'
  // Hell: black ridges against a burning horizon, no snow, no grass; smoke instead of clouds (13.12).
  if (setting === 'hell') return { sky, hor, far: lerp3(rock, hor, 0.22), snow: null, hill: lerp3(rock, hor, 0.1), near: lerp3(rock, [14, 4, 8], 0.55), cloud: lerp3(hor, [60, 20, 20], 0.35), cloudShade: lerp3(sky, [20, 6, 8], 0.5), desert: false, hell: true }
  return {
    sky, hor,
    far: desert ? lerp3(rgbOf(P.scenery), hor, 0.35) : lerp3(lerp3(rock, [70, 92, 140], 0.35), hor, 0.25),
    snow: desert ? null : lerp3([250, 252, 255], sky, 0.12),
    hill: desert ? lerp3(ground, [214, 150, 96], 0.3) : lerp3(lerp3(ground, leaf, 0.35), hor, 0.32),
    near: desert ? lerp3(ground, [160, 100, 70], 0.25) : lerp3(leaf, ground, 0.25),
    cloud: [255, 255, 255], cloudShade: lerp3(lerp3(sky, [120, 130, 160], 0.5), hor, 0.2),
    desert,
  }
}

// ---------- облака ----------
// Кучевое облако: плотность из шума в огибающей (купол сверху, плоский низ), свет — разница плотности к солнцу.
function cloudsLayer(LW, H, C, rnd, night) {
  const S = 2, w = Math.ceil(LW / S), h = Math.ceil(H * 0.42 / S), c = canvas(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data
  const list = []
  const n = Math.max(5, Math.round(LW / 340))
  for (let i = 0; i < n; i++) list.push({ cx: (i + 0.15 + rnd() * 0.7) / n, cy: 0.35 + rnd() * 0.4, rx: (0.05 + rnd() * 0.05) * (1400 / LW), ry: 0.22 + rnd() * 0.18, s: i })
  const dens = new Float32Array(w * h)
  for (const cl of list) {
    const x0 = Math.floor((cl.cx - cl.rx * 1.3) * w), x1 = Math.ceil((cl.cx + cl.rx * 1.3) * w)
    for (let yy = 0; yy < h; yy++) {
      const v = yy / h
      for (let xx = x0; xx <= x1; xx++) {
        const X = ((xx % w) + w) % w, u = xx / w
        const ex = (u - cl.cx) / cl.rx, ey = (v - cl.cy) / cl.ry
        // Купол: сверху круглый, снизу срез (низ облака ровный).
        const env = ey > 0.25 ? 1 - (ex * ex + (ey - 0.25) * (ey - 0.25) * 16) : 1 - (ex * ex + (ey - 0.25) * (ey - 0.25) * 1.25)
        if (env <= -0.4) continue
        const nz = fbm(u * 3, v * 1.2 + cl.s, 8, 5, 101 + cl.s)
        const val = env * 0.9 + (nz - 0.5) * 1.3
        if (val > dens[yy * w + X]) dens[yy * w + X] = val
      }
    }
  }
  const lit = C.cloud, shade = C.cloudShade
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const i = yy * w + xx, v = dens[i]
    const a = smooth(0.02, 0.22, v)
    if (a <= 0) continue
    // Свет: к солнцу (сверху слева) плотность падает — край освещён; глубина облака темнее снизу.
    const up = dens[Math.max(0, yy - 3) * w + ((xx - 3 + w) % w)]
    const k = clamp(0.62 + (v - up) * 0.9 - (yy / h) * 0.25 + (1 - smooth(0.05, 0.5, v)) * 0.25, 0, 1)
    const col = lerp3(shade, lit, night ? k * 0.6 : k)
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = a * 255 * (night ? 0.7 : 0.96)
  }
  x.putImageData(img, 0, 0)
  const out = canvas(LW, H), ox = out.getContext('2d')
  ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high'
  ox.drawImage(c, 0, 0, w * S, h * S)
  return out
}

// ---------- горы ----------
function mountainsLayer(LW, H, C, seed) {
  const c = canvas(LW, H), x = c.getContext('2d'), img = x.createImageData(LW, H), d = img.data
  const top = new Float32Array(LW)
  const base = H * 0.66, amp = H * (C.desert ? 0.2 : 0.36)
  for (let i = 0; i < LW; i++) {
    const u = i / LW
    // Гребни: ridged шум, у пустыни плоские столовые горы (срез вершин).
    let r = ridged(u, 0.3, 3, 5, seed) * 0.75 + fbm(u, 0.7, 2, 3, seed + 5) * 0.35
    if (C.desert) r = Math.min(r, 0.62 + fbm(u, 0.1, 4, 2, seed + 9) * 0.1)
    top[i] = base - r * amp
  }
  const sunX = -0.6, haze = C.hor
  for (let i = 0; i < LW; i++) {
    const t0 = Math.floor(top[i]), slope = (top[(i + 1) % LW] - top[(i - 1 + LW) % LW]) * 0.5
    for (let y = Math.max(0, t0); y < H; y++) {
      const u = i / LW, depth = (y - top[i]) / amp
      // Грани склона: ridged шум, вытянутый по вертикали (осыпи и рёбра), свет по наклону к солнцу.
      const g = ridged(u, y / H * 0.9, 24, 3, seed + 13), g2 = ridged((i + 1) / LW, y / H * 0.9, 24, 3, seed + 13)
      const facet = (g2 - g) * 6
      let k = 0.78 + clamp(-slope * sunX * 0.35, -0.3, 0.3) + facet * 0.35 - depth * 0.18
      k = clamp(k, 0.45, 1.15)
      let col = mul3(C.far, k)
      // Снег на высоких вершинах с рваным краем.
      if (C.snow) { const line = base - amp * (0.62 + (fbm(u, 0.2, 16, 3, seed + 21) - 0.5) * 0.25); if (y < line && top[i] < line - 2) col = lerp3(col, mul3(C.snow, clamp(k + 0.1, 0.75, 1.05)), smooth(0, 6, line - y)) }
      // Дымка: ниже — ближе к цвету горизонта.
      col = lerp3(col, haze, 0.25 + smooth(base - amp * 0.4, H * 0.82, y) * 0.55)
      const a = y < t0 + 1 ? clamp(top[i] + 1 - y, 0, 1) : 1
      const p = (y * LW + i) * 4
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = a * 255
    }
  }
  x.putImageData(img, 0, 0)
  return c
}

// ---------- холмы и опушка ----------
function floraFrame(G, kind, rnd) {
  const F = G.flora2d && G.flora2d._ && G.flora2d._.part && G.flora2d._.part.side
  if (!F) return null
  const keys = Object.keys(F.info.items).filter((k) => k.split(':')[0] === kind)
  if (!keys.length) return null
  const it = F.info.items[keys[Math.floor(rnd() * keys.length)]], [fw, fh] = F.info.frame
  return { img: F.col, sx: 0, sy: it.row * fh, sw: fw, sh: fh, foot: it.foot }
}
// Дерево листа на холст: основание в (x, y), высота h; tint — дымка (доля цвета col поверх).
function drawTree(ctx, fr, x, y, h, col, tint) {
  const k = h / fr.sh, w = fr.sw * k
  const t = canvas(w + 2, h + 2), tx = t.getContext('2d')
  tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'high'
  tx.drawImage(fr.img, fr.sx, fr.sy, fr.sw, fr.sh, 0, 0, w, h)
  if (tint > 0) { tx.globalCompositeOperation = 'source-atop'; tx.globalAlpha = tint; tx.fillStyle = 'rgb(' + col.map(Math.round).join(',') + ')'; tx.fillRect(0, 0, w + 2, h + 2) }
  ctx.drawImage(t, x - fr.foot[0] * k, y - fr.foot[1] * k)
}
function hillsLayer(G, LW, H, C, seed, near, rnd, kinds) {
  const c = canvas(LW, H), x = c.getContext('2d'), img = x.createImageData(LW, H), d = img.data
  const top = new Float32Array(LW), base = H * (near ? 0.8 : 0.7), amp = H * (near ? 0.1 : 0.14), col0 = near ? C.near : C.hill
  for (let i = 0; i < LW; i++) top[i] = base - fbm(i / LW, 0.5, near ? 3 : 2, 4, seed) * amp * 2 + amp * 0.6
  for (let i = 0; i < LW; i++) {
    const slope = (top[(i + 1) % LW] - top[(i - 1 + LW) % LW]) * 0.5
    for (let y = Math.max(0, Math.floor(top[i])); y < H; y++) {
      const u = i / LW, depth = (y - top[i]) / H
      // Трава пятнами и свет по склону; низ темнее (тень от опушки).
      const sp = fbm(u, y / H, near ? 96 : 64, 3, seed + 7)
      let k = 0.92 + clamp(slope * 0.6, -0.15, 0.15) + (sp - 0.5) * 0.28 - depth * (near ? 1.4 : 0.9)
      let col = mul3(col0, clamp(k, 0.4, 1.15))
      if (!near) col = lerp3(col, C.hor, 0.18 + depth * 0.3)
      const a = clamp(y + 1 - top[i], 0, 1), p = (y * LW + i) * 4
      d[p] = col[0]; d[p + 1] = col[1]; d[p + 2] = col[2]; d[p + 3] = a * 255
    }
  }
  x.putImageData(img, 0, 0)
  // Рощи и опушка: деревья листа (снятые с 3D) по линии холма, дальние в дымке.
  if (kinds && kinds.length) {
    const n = Math.round(LW / (near ? 46 : 30)), trees = []
    for (let i = 0; i < n; i++) {
      // Кучками: плотность по шуму, в просветах пусто.
      const u = (i + rnd() * 0.8) / n
      if (fbm(u, 0.3, 4, 2, seed + 3) < (near ? 0.42 : 0.47)) continue
      trees.push({ u, kind: kinds[Math.floor(rnd() * kinds.length)], s: 0.65 + rnd() * 0.55 })
    }
    trees.sort((a, b) => a.s - b.s)
    for (const t of trees) {
      const fr = floraFrame(G, t.kind, rnd)
      if (!fr) continue
      const px = t.u * LW, h = H * (near ? 0.2 : 0.11) * t.s, py = top[Math.floor(px) % LW] + h * 0.06
      for (const o of [0, -LW, LW]) if (px + o > -h && px + o < LW + h) drawTree(x, fr, px + o, py, h, near ? C.near : C.hor, near ? 0.12 : 0.42)
    }
  }
  return c
}

// ---------- сборка ----------
export function makeScenery(scene, L, T, W, H) {
  const G = globalThis.Golem
  if (!sceneryFor(T) || !scene || !scene.add) return null
  const lk = L.look || {}, pix = lk.style2d === 'pixel' || !!lk.retro, u = Math.max(1, L.unit || 1)
  const P = L.palette, C = colorsOf(P, T.setting), night = !!lk.night
  const LW = Math.max(1024, Math.round(W * 1.6))
  let s = 7
  const rnd = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296 }
  const KIND = { nature: ['tree', 'pine', 'bush'], medieval: ['pine', 'pine', 'tree'], fantasy: ['tree', 'birch', 'tree'], desert: ['palm', 'bush', 'dead'], hell: ['dead'] }[T.setting]
  const defs = [
    { id: 'clouds', k: 0.05, drift: 6, make: () => cloudsLayer(LW, H, C, rnd, night), skip: lk.clouds === 0 || T.setting === 'desert' && false },
    { id: 'far', k: 0.12, make: () => mountainsLayer(LW, H, C, 3) },
    { id: 'hill', k: 0.24, make: () => hillsLayer(G, LW, H, C, 11, false, rnd, KIND) },
    { id: 'near', k: 0.4, make: () => hillsLayer(G, LW, H, C, 23, true, rnd, KIND) },
  ]
  const tag = 'side-scenery:' + T.style + ':' + T.setting + ':' + W + 'x' + H + ':' + (G.flora2d && G.flora2d.has && G.flora2d.has('side') ? 'f' : '-')
  const layers = []
  defs.forEach((def, n) => {
    if (def.skip) return
    const key = tag + ':' + def.id
    if (!scene.textures.exists(key)) {
      let c = def.make()
      if (pix && G.look2d && G.look2d.pixelize) {
        try {
          const sm = G.look2d.pixelize(c, { unit: u, width: Math.round(c.width / u), height: Math.round(c.height / u), style: T.style, setting: T.setting, dither: 0.2 })
          const big = canvas(sm.width * u, sm.height * u), bx = big.getContext('2d')
          bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, big.width, big.height); c = big
        } catch (_) {}
      }
      scene.textures.addCanvas(key, c)
      if (pix && L.retro && L.retro.limit) { try { L.retro.limit(key) } catch (_) {} }
    }
    const w = scene.textures.get(key).getSourceImage().width
    const imgs = [0, 1].map(() => scene.add.image(0, 0, key).setOrigin(0, 0).setScrollFactor(0).setDepth(-996 + n))
    layers.push({ imgs, k: def.k, drift: def.drift || 0, w })
  })
  let t = 0
  const snap = (v) => (pix ? Math.round(v / u) * u : v)
  return {
    layers,
    update(camX, camY, dt) {
      t += dt || 0
      for (const l of layers) {
        const sx = camX * l.k + t * l.drift, off = snap(((sx % l.w) + l.w) % l.w)
        const y = -snap(clamp(camY * l.k * 0.3, -H * 0.1, H * 0.1))
        l.imgs[0].x = -off; l.imgs[1].x = l.w - off
        l.imgs[0].y = l.imgs[1].y = y
      }
    },
    destroy() { for (const l of layers) for (const im of l.imgs) im.destroy() },
  }
}
