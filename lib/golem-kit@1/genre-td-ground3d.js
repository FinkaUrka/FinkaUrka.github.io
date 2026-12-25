/*
 * genre-td-ground3d.js: земля 3D-вида «защиты башнями» (Дима 28.11.2026: «дизайн дороги тоже улучшить» — были
 * оранжевые квадраты и зелёные клетки сеткой). Дорога — сплошная лента по пути со скруглёнными поворотами
 * (genre-td-road.js), с бортом-бордюром по краю и узором по эпохе: old — утоптанная тропа с брусчаткой и колеями,
 * now — асфальт с разметкой, future — металлические плиты со светящимися кромками. Места под башни — аккуратные
 * площадки (каменные плиты, бетонные фундаменты, шестигранные платформы). Земля вокруг — трава, цветы и камешки
 * одним InstancedMesh на вид; деревья и камни Kenney (golem-td@1) одной склейкой, если модели пришли.
 *
 *   buildGround(L, T, M, CS, lib)   // { draws } — сколько вызовов отрисовки добавила земля
 */
import { roundPath, ribbon, scatter, distToPaths } from './genre-td-road.js'
import { mergeInto } from './look3d-city-lib.js'

const R = (s) => { let v = s % 2147483647 || 1; return () => ((v = (v * 16807) % 2147483647) / 2147483647) }

// ---------- узоры (canvas -> текстура) ----------
function tex(THREE, w, h, draw, rep = true) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping }
  t.anisotropy = 4
  return t
}
const hex = (c) => '#' + c.getHexString()
function noise(g, w, h, rnd, n, cols, size = 2) { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(rnd() * w, rnd() * h, size, size) } }

// Полотно дороги: u — поперёк (0..1), v — вдоль (один повтор на ширину дороги).
function roadTex(THREE, era, base, ground) {
  const B = new THREE.Color(base), rnd = R(11)
  const sh = (k) => hex(B.clone().multiplyScalar(k))
  return tex(THREE, 256, 256, (g, w, h) => {
    if (era === 'now') {
      g.fillStyle = '#5b5f66'; g.fillRect(0, 0, w, h)
      noise(g, w, h, rnd, 2600, ['#4e5259', '#686c73', '#53575e', '#72767c'], 2)
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(w * 0.07, 0, w * 0.025, h); g.fillRect(w * 0.905, 0, w * 0.025, h)
      g.fillStyle = '#e8c23a'; g.fillRect(w * 0.488, 0, w * 0.024, h * 0.55)
      g.strokeStyle = 'rgba(30,30,34,0.55)'; g.lineWidth = 1.5
      for (let i = 0; i < 4; i++) { g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 30; y += rnd() * 22; g.lineTo(x, y) } g.stroke() }
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w * 0.22, 0, w * 0.1, h); g.fillRect(w * 0.68, 0, w * 0.1, h)
    } else if (era === 'future') {
      g.fillStyle = '#2c3346'; g.fillRect(0, 0, w, h)
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const x0 = x * w / 2 + 4, y0 = y * h / 2 + 4
        const gr = g.createLinearGradient(x0, y0, x0 + w / 2, y0 + h / 2); gr.addColorStop(0, '#3e4762'); gr.addColorStop(1, '#2a3044')
        g.fillStyle = gr; g.fillRect(x0, y0, w / 2 - 8, h / 2 - 8)
        g.fillStyle = '#596482'; for (const [a, b] of [[8, 8], [w / 2 - 16, 8], [8, h / 2 - 16], [w / 2 - 16, h / 2 - 16]]) g.fillRect(x0 + a, y0 + b, 4, 4)
      }
      g.fillStyle = '#1a1f2c'; g.fillRect(w / 2 - 2, 0, 4, h); g.fillRect(0, h / 2 - 2, w, 4)
      g.fillStyle = 'rgba(120,240,255,0.55)'; g.fillRect(w * 0.47, h * 0.1, w * 0.06, h * 0.3)
    } else {
      // Утоптанная тропа: земля цвета дороги, брусчатка посередине, колеи, камешки.
      g.fillStyle = sh(0.92); g.fillRect(0, 0, w, h)
      noise(g, w, h, rnd, 2400, [sh(0.8), sh(1.05), sh(0.88), sh(1.12)], 3)
      const st = ['#b3a894', '#a39886', '#c0b6a2', '#988d7b', '#aea18a']
      for (let row = 0; row < 8; row++) {
        const y = row * h / 8, off = row % 2 ? 16 : 0
        for (let x = 0.16 * w + off - 16; x < 0.84 * w; x += 32) {
          if (x < 0.14 * w) continue
          const ww = 26 + rnd() * 4, hh = h / 8 - 5
          g.fillStyle = 'rgba(40,30,20,0.35)'; g.beginPath(); g.ellipse(x + ww / 2 + 1, y + hh / 2 + 3, ww / 2, hh / 2, 0, 0, Math.PI * 2); g.fill()
          g.fillStyle = st[Math.floor(rnd() * st.length)]; g.beginPath(); g.ellipse(x + ww / 2, y + hh / 2 + 2, ww / 2, hh / 2, 0, 0, Math.PI * 2); g.fill()
          g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.ellipse(x + ww / 2 - 3, y + hh / 2 - 1, ww / 3, hh / 4, 0, 0, Math.PI * 2); g.fill()
        }
      }
      g.fillStyle = 'rgba(70,45,25,0.28)'; g.fillRect(w * 0.27, 0, w * 0.07, h); g.fillRect(w * 0.66, 0, w * 0.07, h)
      for (let i = 0; i < 40; i++) { g.fillStyle = rnd() < 0.5 ? '#8a7f6e' : '#cfc3ad'; const x = rnd() < 0.5 ? rnd() * w * 0.15 : w * 0.85 + rnd() * w * 0.15; g.beginPath(); g.arc(x, rnd() * h, 2 + rnd() * 3, 0, Math.PI * 2); g.fill() }
    }
    // Края полотна темнее: глубина.
    const e1 = g.createLinearGradient(0, 0, w * 0.1, 0); e1.addColorStop(0, 'rgba(0,0,0,0.35)'); e1.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = e1; g.fillRect(0, 0, w * 0.1, h)
    const e2 = g.createLinearGradient(w, 0, w * 0.9, 0); e2.addColorStop(0, 'rgba(0,0,0,0.35)'); e2.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = e2; g.fillRect(w * 0.9, 0, w * 0.1, h)
    void ground
  })
}
// Бордюр: камни (old), бетонный борт (now), тёмный металл (future); u — вдоль.
function curbTex(THREE, era) {
  const rnd = R(5)
  return tex(THREE, 128, 32, (g, w, h) => {
    if (era === 'old') {
      g.fillStyle = '#6d6558'; g.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 32) { g.fillStyle = ['#9c9384', '#8f8676', '#a9a090', '#857c6d'][Math.floor(rnd() * 4)]; g.fillRect(x + 1.5, 1.5, 29, h - 3); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(x + 2, 2, 27, 4) }
    } else if (era === 'now') {
      g.fillStyle = '#b8bcc2'; g.fillRect(0, 0, w, h)
      for (let x = 0; x < w; x += 64) { g.fillStyle = '#8d9198'; g.fillRect(x, 0, 2, h) }
      noise(g, w, h, rnd, 300, ['#a7abb1', '#c8ccd1'], 2)
    } else {
      g.fillStyle = '#20263a'; g.fillRect(0, 0, w, h)
      g.fillStyle = '#4a5674'; g.fillRect(0, 2, w, 3)
    }
  })
}
// Площадка под башню (верх): каменные плиты 2x2, бетон с метками, шестигранная платформа.
function plotTex(THREE, era, accent) {
  const rnd = R(3)
  return tex(THREE, 128, 128, (g, w, h) => {
    if (era === 'old') {
      g.fillStyle = '#8f8778'; g.fillRect(0, 0, w, h)
      const cols = ['#c9c0ad', '#c0b6a2', '#cfc6b3', '#bab09c']
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        const x0 = 4 + x * 61, y0 = 4 + y * 61
        g.fillStyle = cols[(x + y * 2) % 4]; g.fillRect(x0, y0, 57, 57)
        g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(x0, y0, 57, 5); g.fillRect(x0, y0, 5, 57)
        g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(x0, y0 + 52, 57, 5); g.fillRect(x0 + 52, y0, 5, 57)
      }
      noise(g, w, h, rnd, 160, ['#7f8f5a', '#6f804c', '#8c8474'], 2)
    } else if (era === 'now') {
      g.fillStyle = '#9aa0a8'; g.fillRect(0, 0, w, h)
      noise(g, w, h, rnd, 700, ['#8e949c', '#a6acb4'], 2)
      g.strokeStyle = '#7b8189'; g.lineWidth = 3; g.strokeRect(6, 6, w - 12, h - 12)
      g.fillStyle = '#e0b030'
      for (const [x, y, sx, sy] of [[6, 6, 1, 1], [w - 6, 6, -1, 1], [6, h - 6, 1, -1], [w - 6, h - 6, -1, -1]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 22 * sx, y); g.lineTo(x, y + 22 * sy); g.fill() }
      g.fillStyle = '#5c626b'; for (const [x, y] of [[24, 24], [w - 28, 24], [24, h - 28], [w - 28, h - 28]]) g.fillRect(x, y, 4, 4)
    } else {
      g.fillStyle = '#1f2436'; g.fillRect(0, 0, w, h)
      g.save(); g.translate(w / 2, h / 2)
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(Math.cos(a) * 58, Math.sin(a) * 58) } g.closePath()
      g.fillStyle = '#333b55'; g.fill(); g.strokeStyle = accent; g.lineWidth = 3; g.stroke()
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; g.lineTo(Math.cos(a) * 30, Math.sin(a) * 30) } g.closePath()
      g.strokeStyle = 'rgba(160,190,255,0.35)'; g.lineWidth = 2; g.stroke(); g.restore()
    }
  }, false)
}

// ---------- лента дороги: верх и боковины (бордюр виден в косом виде) ----------
function slab(THREE, rib, y, depth, uvAcross) {
  const pos = [], uv = [], idx = []
  const n = rib.length
  // Верх.
  for (const p of rib) { pos.push(p.lx, y, p.ly, p.rx, y, p.ry); uv.push(uvAcross ? 0 : p.d, uvAcross ? p.d : 0, uvAcross ? 1 : p.d, uvAcross ? p.d : 1) }
  for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) }
  // Боковины: от верха вниз на depth.
  for (const side of [0, 1]) {
    const o = pos.length / 3
    for (const p of rib) { const x = side ? p.rx : p.lx, z = side ? p.ry : p.ly; pos.push(x, y, z, x, y - depth, z); uv.push(p.d, 0, p.d, 0.3) }
    for (let i = 0; i < n - 1; i++) { const a = o + i * 2; if (side) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
function merge(THREE, list) {
  let nv = 0, ni = 0
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni)
  let vo = 0, io = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3); nrm.set(g.attributes.normal.array, vo * 3); uv.set(g.attributes.uv.array, vo * 2)
    const I = g.index.array
    for (let k = 0; k < I.length; k++) idx[io + k] = vo + I[k]
    vo += g.attributes.position.count; io += I.length
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}

const GRASSY = { nature: 1, medieval: 1, fantasy: 1, modern: 0.6, desert: 0.15, underwater: 0, space: 0, cyberpunk: 0.2, retro: 0.3 }
const FLOWERS = { nature: ['#ffffff', '#ffd84a', '#ff7aa8', '#b48cff'], medieval: ['#ffffff', '#ffd84a', '#ff6a5a'], fantasy: ['#ff7af0', '#7af0ff', '#ffe07a'], modern: ['#ffffff', '#ffd84a'] }

export function buildGround(L, T, M, CS, lib) {
  const THREE = L.THREE, P = L.palette, scene = L.scene, W = M.W, H = M.H, era = T.era
  const wx = (x) => (x - W / 2) * CS, wz = (y) => (y - H / 2) * CS
  const groundC = new THREE.Color(T.map.ground || P.ground)
  const roadBase = T.map.road || (era === 'old' ? '#c9a06a' : P.path || '#888888')
  let draws = 0
  // Дорога: полотно и бордюр — две приподнятые полосы по краям (видны кромкой и боковиной в косом виде).
  // Пути чуть разной высоты: на развилках без мерцания.
  const strip = (line, a, b, d0) => { const A = ribbon(line, a), B = ribbon(line, b); return A.map((p, i) => ({ lx: p.lx, ly: p.ly, rx: B[i].lx, ry: B[i].ly, d: p.d / d0 })) }
  const stripR = (line, a, b, d0) => { const A = ribbon(line, a), B = ribbon(line, b); return A.map((p, i) => ({ lx: B[i].rx, ly: B[i].ry, rx: p.rx, ry: p.ry, d: p.d / d0 })) }
  const tops = [], curbs = [], glow = []
  const lines = M.paths.map((p) => roundPath(p.pts, 0.5, 7).map(([x, y]) => [wx(x), wz(y)]))
  const cw = era === 'now' ? [0.5, 0.42] : era === 'old' ? [0.52, 0.41] : [0.5, 0.43]
  lines.forEach((line, i) => {
    const dy = i * 0.004
    tops.push(slab(THREE, ribbon(line, CS * 0.43).map((q) => ({ ...q, d: q.d / (CS * 0.86) })), 0.07 + dy, 0.07, true))
    const ch = (era === 'now' ? 0.13 : era === 'old' ? 0.12 : 0.1) + dy
    curbs.push(slab(THREE, strip(line, CS * cw[0], CS * cw[1], CS * 0.5), ch, ch, false), slab(THREE, stripR(line, CS * cw[0], CS * cw[1], CS * 0.5), ch, ch, false))
    if (era === 'future') glow.push(slab(THREE, strip(line, CS * 0.415, CS * 0.395, 1), 0.11 + dy, 0.02, false), slab(THREE, stripR(line, CS * 0.415, CS * 0.395, 1), 0.11 + dy, 0.02, false))
  })
  const roadMat = new THREE.MeshLambertMaterial({ map: roadTex(THREE, era, roadBase, groundC) })
  const curbMat = new THREE.MeshLambertMaterial({ map: curbTex(THREE, era) })
  const curb = new THREE.Mesh(merge(THREE, curbs), curbMat), top = new THREE.Mesh(merge(THREE, tops), roadMat)
  curb.receiveShadow = top.receiveShadow = true
  curb.castShadow = era !== 'future'
  scene.add(curb, top); draws += 2
  // Свечение кромок дороги в будущем: тонкие полосы без света.
  if (glow.length) { scene.add(new THREE.Mesh(merge(THREE, glow), new THREE.MeshBasicMaterial({ color: P.accent || '#5ff3ff', toneMapped: false }))); draws++ }

  // Площадки под башни: плита с узором сверху, края темнее; цвет чуть гуляет.
  const plots = []
  for (let k = 0; k < W * H; k++) if (M.cell[k] === 2) plots.push(k)
  if (plots.length) {
    const geo = era === 'future' ? new THREE.CylinderGeometry(0.5, 0.54, 1, 6) : new THREE.BoxGeometry(1, 1, 1)
    if (era === 'future') geo.rotateY(Math.PI / 6)
    const top2 = plotTex(THREE, era, P.accent || '#5ff3ff')
    const side = new THREE.MeshLambertMaterial({ color: era === 'old' ? '#9a9180' : era === 'now' ? '#7f858d' : '#262c40' })
    const topM = new THREE.MeshLambertMaterial({ map: top2 })
    const mats = era === 'future' ? [side, topM, side] : [side, side, topM, side, side, side]
    const m = new THREE.InstancedMesh(geo, mats, plots.length), d = new THREE.Object3D(), c = new THREE.Color(), rnd = R(5)
    plots.forEach((k, i) => {
      d.position.set(wx(k % W + 0.5), 0.07, wz(Math.floor(k / W) + 0.5))
      d.rotation.set(0, era === 'old' ? Math.floor(rnd() * 4) * Math.PI / 2 : 0, 0)
      d.scale.set(CS * 0.76, 0.12, CS * 0.76); d.updateMatrix(); m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.setScalar(0.9 + rnd() * 0.14))
    })
    m.receiveShadow = true
    scene.add(m); draws += 2
  }

  // Трава, цветы, камешки: по одному InstancedMesh, на свободной земле карты и чуть за краем.
  const grassy = GRASSY[T.setting] == null ? 0.5 : GRASSY[T.setting]
  const lowQ = L.quality === 'low'
  // Трава травинками look3d (look3d-toon-grass.js, мультяшные стили): маска карты — не на дороге, не на площадках и
  // не на клетках, занятых картой (1, 4); тогда прежние пучки-конусы не нужны.
  if (L.grass) {
    L.grass.fit({ scale: CS * 0.8, size: Math.max(W, H) * CS * 1.5, center: [0, 0] })
    L.grass.mask((x, z) => {
      const gx = x / CS + W / 2, gy = z / CS + H / 2
      if (gx < 0 || gy < 0 || gx >= W || gy >= H) return distToPaths(M.paths, gx, gy) > 0.7
      const c = M.cell[Math.floor(gx) + Math.floor(gy) * W]
      return c !== 1 && c !== 4 && c !== 2 && distToPaths(M.paths, gx, gy) > 0.66
    })
  }
  const tufts = grassy > 0 && !L.grass ? scatter(M, Math.round((lowQ ? 160 : 380) * grassy), 21) : []
  if (tufts.length) {
    const blade = new THREE.ConeGeometry(0.05, 0.42, 3); blade.translate(0, 0.21, 0)
    const parts = []
    for (const [ax, az, tilt] of [[0, 0, 0], [0.07, 0.03, 0.35], [-0.06, 0.04, -0.3], [0.02, -0.07, 0.25]]) { const g = blade.clone(); g.rotateZ(tilt); g.rotateX(tilt * 0.6); g.translate(ax, 0, az); parts.push(g) }
    const tuftG = mergeSimple(THREE, parts)
    const m = new THREE.InstancedMesh(tuftG, new THREE.MeshLambertMaterial({ color: '#ffffff' }), tufts.length), d = new THREE.Object3D(), c = new THREE.Color()
    tufts.forEach((p, i) => {
      d.position.set(wx(p.x), 0, wz(p.y)); d.rotation.set(0, p.v * 6.28, 0); d.scale.setScalar(CS * (0.5 + p.v * 0.5)); d.updateMatrix(); m.setMatrixAt(i, d.matrix)
      m.setColorAt(i, c.copy(groundC).multiplyScalar(0.75 + p.v * 0.35).lerp(new THREE.Color('#9acb4a'), 0.15))
    })
    scene.add(m); draws++
  }
  const flowerCols = FLOWERS[T.setting]
  const flowers = flowerCols ? scatter(M, lowQ ? 40 : 90, 33) : []
  if (flowers.length) {
    const fg = new THREE.IcosahedronGeometry(0.06, 0); fg.translate(0, 0.22, 0)
    const m = new THREE.InstancedMesh(fg, new THREE.MeshLambertMaterial({ color: '#ffffff' }), flowers.length), d = new THREE.Object3D(), c = new THREE.Color()
    flowers.forEach((p, i) => { d.position.set(wx(p.x), 0, wz(p.y)); d.rotation.set(0, 0, 0); d.scale.setScalar(CS * (0.6 + p.v * 0.5)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(flowerCols[Math.floor(p.v * 97) % flowerCols.length])) })
    scene.add(m); draws++
  }
  const pebbles = scatter(M, lowQ ? 50 : 110, 44, null, 0.5)
  if (pebbles.length) {
    const pg = new THREE.IcosahedronGeometry(0.1, 0); pg.scale(1, 0.55, 1)
    const m = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: '#ffffff' }), pebbles.length), d = new THREE.Object3D(), c = new THREE.Color()
    const stone = era === 'future' ? '#5a6078' : T.setting === 'desert' ? '#c49a6a' : '#9a958a'
    pebbles.forEach((p, i) => { d.position.set(wx(p.x), 0.02, wz(p.y)); d.rotation.set(p.v * 3, p.v * 9, 0); d.scale.setScalar(CS * (0.4 + p.v * 0.8)); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.set(stone).multiplyScalar(0.8 + p.v * 0.35)) })
    scene.add(m); draws++
  }

  // Деревья и камни Kenney на клетках украшений: одна склейка (old, пустыня, космос). Иначе — прежние предметы сеттинга.
  const kitKinds = era === 'old' ? (T.setting === 'fantasy' ? ['tree_large', 'crystal', 'tree', 'rocks'] : ['tree_large', 'tree', 'tree_large', 'rocks', 'rocks_large'])
    : T.setting === 'desert' ? ['rocks_large', 'rocks', 'dirt'] : T.setting === 'space' ? ['crystal_large', 'rocks_large', 'crystal'] : null
  let kitDecor = false
  if (lib && kitKinds && kitKinds.every((n) => lib.has(n))) {
    const list = [], mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), v = new THREE.Vector3()
    const leaf = new THREE.Color(T.setting === 'fantasy' ? '#5fae6a' : '#4f9a3c'), trunk = new THREE.Color('#7a5434')
    const place = (name, x, y, k, rot) => {
      e.set(0, rot, 0); q.setFromEuler(e); s.setScalar(k); v.set(x, 0, y)
      mm.compose(v, q, s)
      list.push({ geo: lib.geo(name), m: mm.clone(), color: (i, slot, rgb) => {
        // Листва набора бирюзовая: в зелень сеттинга; кора теплее.
        const mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2])
        if (rgb[1] >= rgb[0] && mx - mn > 0.08 && /tree/.test(name)) { const l = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; rgb[0] = leaf.r * l * 2.4; rgb[1] = leaf.g * l * 2.4; rgb[2] = leaf.b * l * 2.4 } else if (rgb[0] > rgb[2] * 1.4 && /tree/.test(name)) { rgb[0] = trunk.r; rgb[1] = trunk.g; rgb[2] = trunk.b }
      } })
    }
    M.decor.forEach((d0) => {
      const name = kitKinds[Math.floor(d0.v * 97) % kitKinds.length], big = /large/.test(name)
      place(name, wx(d0.x + 0.5), wz(d0.y + 0.5), CS * (big ? 1.5 : 1.9) * (0.85 + d0.v * 0.35), d0.v * 6.28)
      // Вторая мелочь рядом на части клеток: лес гуще.
      if (d0.v > 0.55 && /tree/.test(name)) place('tree', wx(d0.x + 0.15 + d0.v * 0.2), wz(d0.y + 0.8), CS * 1.5, d0.v * 3)
    })
    if (list.length) {
      const mesh = new THREE.Mesh(mergeInto(list), new THREE.MeshLambertMaterial({ vertexColors: true }))
      mesh.castShadow = true; mesh.receiveShadow = true
      scene.add(mesh); draws++; kitDecor = true
    }
  }
  return { draws, kitDecor }
}

function mergeSimple(THREE, list) {
  let nv = 0, ni = 0
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), idx = new Uint32Array(ni)
  let vo = 0, io = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, vo * 3); nrm.set(g.attributes.normal.array, vo * 3)
    const n = g.attributes.position.count
    if (g.index) { const I = g.index.array; for (let k = 0; k < I.length; k++) idx[io + k] = vo + I[k]; io += I.length } else { for (let k = 0; k < n; k++) idx[io + k] = vo + k; io += n }
    vo += n
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
  out.setIndex(new THREE.BufferAttribute(idx, 1))
  return out
}
