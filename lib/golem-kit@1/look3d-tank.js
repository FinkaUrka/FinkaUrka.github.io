/*
 * look3d-tank.js: танк, собранный кодом (проба «техника кодом», Дима 28.11.2026). Приёмы — по мотивам Lumina Fighter
 * Jets (luminabench.com, с разрешения автора): форма из профилей, текстуры нарисованы на холсте (камуфляж, разделка
 * листов, заклёпки, грязь) с картами рельефа и шероховатости, подвижные части на шарнирах.
 *
 *   const tank = buildTank(THREE, { kind, camo: 'desert' | 'forest' | 'winter' | 'urban' | [основа, пятно, …], seed, shape, textures: true })
 *   scene.add(tank.root)                       // нос в -z, низ гусениц на y = 0
 *   tank.update(dt, { speed, turn, turretYaw, gunPitch })   // скорость м/с, поворот рад/с (гусеницы по разности)
 *   tank.fire()                                // откат ствола, вспышка, дым; вернёт мировую точку дула
 *   tank.setCamo('forest')                     // или свои цвета команды: ['#d9772b', '#b85f1f']
 *   tank.size                                  // { length, width, height, hullLength, deckY, turretY, muzzleY, muzzleZ, trackX }, м
 *
 * kind (07.12.2026): без него (или неизвестный) — прежний танк ровно как был, опубликованные игры его ждут.
 *   'light'     — короткий и низкий, литая башня-купол впереди, 5 больших катков без экранов, тонкая короткая пушка;
 *   'medium'    — сварная шестигранная башня с наклонными гранями, 6 катков, экраны до катков, корзина на корме башни;
 *   'heavy'     — длинный и высокий, коробчатая башня с клиньями-скулами, 7 малых катков, глухие экраны, толстая пушка;
 *   'destroyer' — без вращающейся башни: низкая рубка с длинной пушкой в шаровой маске; turretYaw зажат в ±0,2 рад
 *                 (tank.yawLimit), целиться поворотом корпуса.
 * seed с kind ещё и меняет пропорции (±8–12%) и мелочи: ящики, антенны, башенку, люк, запасные траки, навесную броню,
 * экраны сплошные или секциями. shape — точечные правки: { length, width, deck, glacis, wheels, wheelR, rollers, trackW,
 * skirts: 'none'|'half'|'full', turret: 'cast'|'weld'|'box'|'casemate', turretScale, turretZ, gunLength, gunCal,
 * brake: 'none'|'cyl'|'double'|'block'|'slotted', sleeves, evacuator, stowage: 'boxes'|'basket'|'drums'|'rack', cupola, … }.
 * Танк без kind shape не читает. Знаков, флагов и номеров нет нарочно: образцы выдуманные, не копии настоящих машин.
 *
 * Без document (тесты под node) textures: false — материалы без карт, геометрия та же.
 */

export const CAMO = {
  desert: ['#b59b6a', '#9a8152', '#6f5d3c', '#c9b48a'],
  forest: ['#55653a', '#3d4a29', '#2a3021', '#6e6343'],
  winter: ['#d9dcd6', '#b9beb8', '#7a807b', '#e9ebe6'],
  urban: ['#7d828a', '#5b6068', '#3d4148', '#9a9ea5'],
}

function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000 }
}

// ---------- текстуры на холсте ----------
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return c }

/** Камуфляж, разделка листов, заклёпки, грязь; плюс высота для рельефа и шероховатость. */
export function paintArmor(THREE, camo, seed) {
  // camo: ключ CAMO или свой список цветов [основа, пятна…]
  const N = 512, r = rng(seed), cols = Array.isArray(camo) && camo.length ? camo : CAMO[camo] || CAMO.desert
  const col = canvas(N), g = col.getContext('2d')
  const hgt = canvas(N), h = hgt.getContext('2d')
  const rgh = canvas(N), q = rgh.getContext('2d')
  g.fillStyle = cols[0]; g.fillRect(0, 0, N, N)
  // Пятна камуфляжа: сгустки кругов, рисуются с переносом через край (текстура повторяется).
  for (let k = 1; k < cols.length; k++) {
    for (let b = 0; b < 7; b++) {
      const cx = r() * N, cy = r() * N, rad = 26 + r() * 46
      g.fillStyle = cols[k]
      for (let p = 0; p < 9; p++) {
        const x = cx + (r() - 0.5) * rad * 2.2, y = cy + (r() - 0.5) * rad * 1.4, rr = rad * (0.45 + r() * 0.5)
        for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { g.beginPath(); g.ellipse(x + dx, y + dy, rr * 1.3, rr, r() * 3, 0, Math.PI * 2); g.fill() }
      }
    }
  }
  // Мелкий шум цвета.
  const img = g.getImageData(0, 0, N, N), d = img.data
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 16; d[i] += n; d[i + 1] += n; d[i + 2] += n }
  g.putImageData(img, 0, 0)
  // Высота: средний серый, швы листов — канавки, заклёпки — бугорки.
  h.fillStyle = '#808080'; h.fillRect(0, 0, N, N)
  q.fillStyle = '#a8a8a8'; q.fillRect(0, 0, N, N)
  const seams = []
  for (let y = 0; y < N; y += 128) seams.push([0, y + (r() * 20 | 0), N, y + (r() * 20 | 0)])
  for (let x = 0; x < N; x += 170) seams.push([x + (r() * 30 | 0), 0, x + (r() * 30 | 0), N])
  for (const [x1, y1, x2, y2] of seams) {
    g.strokeStyle = 'rgba(20,16,10,0.42)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke()
    g.strokeStyle = 'rgba(255,250,235,0.10)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x1 + 1, y1 + 2); g.lineTo(x2 + 1, y2 + 2); g.stroke()
    h.strokeStyle = '#3a3a3a'; h.lineWidth = 3; h.beginPath(); h.moveTo(x1, y1); h.lineTo(x2, y2); h.stroke()
    // Заклёпки вдоль шва.
    const len = Math.hypot(x2 - x1, y2 - y1), steps = Math.floor(len / 22)
    for (let s = 1; s < steps; s++) {
      const t = s / steps, x = x1 + (x2 - x1) * t + (y1 === y2 ? 0 : 6), y = y1 + (y2 - y1) * t + (y1 === y2 ? 6 : 0)
      g.fillStyle = 'rgba(30,26,18,0.35)'; g.beginPath(); g.arc(x + 0.6, y + 0.6, 2.2, 0, 7); g.fill()
      g.fillStyle = 'rgba(255,248,230,0.18)'; g.beginPath(); g.arc(x - 0.5, y - 0.5, 1.4, 0, 7); g.fill()
      h.fillStyle = '#c8c8c8'; h.beginPath(); h.arc(x, y, 2.4, 0, 7); h.fill()
    }
  }
  // Грязь и подтёки снизу вверх, потёртости краски (светлее и глаже).
  const dirt = g.createLinearGradient(0, N, 0, N * 0.55)
  dirt.addColorStop(0, 'rgba(70,52,30,0.55)'); dirt.addColorStop(1, 'rgba(70,52,30,0)')
  g.fillStyle = dirt; g.fillRect(0, N * 0.55, N, N * 0.45)
  q.fillStyle = 'rgba(230,230,230,0.6)'; q.fillRect(0, N * 0.7, N, N * 0.3)
  for (let k = 0; k < 60; k++) {
    const x = r() * N, y = r() * N * 0.9, l = 20 + r() * 70
    const st = g.createLinearGradient(x, y, x, y + l)
    st.addColorStop(0, 'rgba(40,30,18,0.28)'); st.addColorStop(1, 'rgba(40,30,18,0)')
    g.fillStyle = st; g.fillRect(x, y, 2 + r() * 3, l)
  }
  for (let k = 0; k < 90; k++) {
    const x = r() * N, y = r() * N, w = 3 + r() * 12, hh = 2 + r() * 6
    g.fillStyle = 'rgba(210,200,175,0.22)'; g.fillRect(x, y, w, hh)
    q.fillStyle = '#6a6a6a'; q.fillRect(x, y, w, hh)
  }
  const map = new THREE.CanvasTexture(col)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, normalMap: normalFromHeight(THREE, hgt, 2.2), roughnessMap: new THREE.CanvasTexture(rgh) }
}

/** Карта рельефа из карты высот (Собель), как у Lumina: рисуем высоту, считаем нормали. */
export function normalFromHeight(THREE, hc, strength) {
  const N = hc.width, src = hc.getContext('2d').getImageData(0, 0, N, N).data
  const out = canvas(N), o = out.getContext('2d'), img = o.createImageData(N, N), d = img.data
  const H = (x, y) => src[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength
    const len = Math.hypot(dx, dy, 1), i = (y * N + x) * 4
    d[i] = (-dx / len * 0.5 + 0.5) * 255; d[i + 1] = (dy / len * 0.5 + 0.5) * 255; d[i + 2] = (1 / len * 0.5 + 0.5) * 255; d[i + 3] = 255
  }
  o.putImageData(img, 0, 0)
  return new THREE.CanvasTexture(out)
}

/** Трак: тёмный металл с рёбрами. */
function paintTrack(THREE) {
  const N = 128, c = canvas(N), g = c.getContext('2d')
  g.fillStyle = '#3a3733'; g.fillRect(0, 0, N, N)
  for (let y = 0; y < N; y += 16) { g.fillStyle = '#26231f'; g.fillRect(0, y, N, 5); g.fillStyle = '#5a554d'; g.fillRect(0, y + 6, N, 2) }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

export function setRepeat(tex, k) { for (const t of [tex.map, tex.normalMap, tex.roughnessMap]) if (t) { t.wrapS = t.wrapT = 1000; t.repeat.set(k, k) } } // 1000 = RepeatWrapping

// ---------- геометрия ----------
/** Профиль сбоку (z вперёд-назад, y вверх), вытянутый по ширине: нос в -z. */
export function profileExtrude(THREE, pts, width, bevel) {
  const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: !!bevel, bevelThickness: bevel || 0, bevelSize: bevel || 0, bevelSegments: 2, steps: 1 })
  g.translate(0, 0, -width / 2)
  g.rotateY(-Math.PI / 2)
  g.computeVertexNormals()
  return g
}

/** Контур сверху (x вбок, f вперёд), вытянутый вверх: для башни. */
export function plateExtrude(THREE, pts, height, bevel) {
  const s = new THREE.Shape(pts.map(([x, f]) => new THREE.Vector2(x, f)))
  const g = new THREE.ExtrudeGeometry(s, { depth: height, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1 })
  g.rotateX(-Math.PI / 2)
  g.computeVertexNormals()
  return g
}

const cylX = (THREE, r, w, seg = 20) => { const g = new THREE.CylinderGeometry(r, r, w, seg); g.rotateZ(Math.PI / 2); return g }
const cylZ = (THREE, r1, r2, l, seg = 16) => { const g = new THREE.CylinderGeometry(r1, r2, l, seg); g.rotateX(Math.PI / 2); return g }

const box = (THREE, w, h, d) => new THREE.BoxGeometry(w, h, d)

/** Тело из нижнего и верхнего контуров [[x, z], …] (точек поровну) высотой h: башня и рубка с наклонными гранями. */
export function loftPrism(THREE, bot, top, h) {
  const n = bot.length, pos = [], uv = []
  const C = new THREE.Vector3(bot.reduce((a, p) => a + p[0], 0) / n, h / 2, bot.reduce((a, p) => a + p[1], 0) / n)
  const ab = new THREE.Vector3(), ac = new THREE.Vector3(), mid = new THREE.Vector3()
  const tri = (a, b, c, ua, ub, uc) => {
    // грань наружу: если нормаль смотрит к середине тела, меняем обход
    ab.subVectors(b, a); ac.subVectors(c, a); mid.copy(a).add(b).add(c).divideScalar(3).sub(C)
    const flip = ab.cross(ac).dot(mid) < 0
    for (const [p, u] of flip ? [[a, ua], [c, uc], [b, ub]] : [[a, ua], [b, ub], [c, uc]]) { pos.push(p.x, p.y, p.z); uv.push(u[0], u[1]) }
  }
  const B = bot.map(([x, z]) => new THREE.Vector3(x, 0, z)), T = top.map(([x, z]) => new THREE.Vector3(x, h, z))
  let run = 0
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, len = B[i].distanceTo(B[j])
    tri(B[i], B[j], T[j], [run, 0], [run + len, 0], [run + len, h])
    tri(B[i], T[j], T[i], [run, 0], [run + len, h], [run, h])
    run += len
  }
  for (let i = 1; i < n - 1; i++) tri(T[0], T[i], T[i + 1], [T[0].x, T[0].z], [T[i].x, T[i].z], [T[i + 1].x, T[i + 1].z])
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return g
}

/** Развёртка в метрах сверху (купол башни): пятна камуфляжа того же размера, что на листах. */
function uvMeters(THREE, g) {
  const p = g.attributes.position, a = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) { a[i * 2] = p.getX(i); a[i * 2 + 1] = p.getZ(i) + p.getY(i) * 0.5 }
  g.setAttribute('uv', new THREE.BufferAttribute(a, 2))
  return g
}

/** Замкнутый путь гусеницы вокруг катков, ленивца и ведущего колеса (точки в плоскости z-y). */
function trackLoop(THREE, P) {
  const pts = [], arc = (cz, cy, rad, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push(new THREE.Vector3(0, cy + Math.sin(a) * rad, cz + Math.cos(a) * rad)) } }
  // низ под катками (назад), ведущее колесо сзади, верх с провисом (вперёд), ленивец спереди
  for (const z of P.bottom) pts.push(new THREE.Vector3(0, P.bottomY, z))
  // Опорные точки на углах: без них сплайн проседает под землю у крайних катков.
  pts.push(new THREE.Vector3(0, 0.14, P.rear))
  arc(P.spr[0], P.spr[1], P.spr[2], -Math.PI / 2 - 0.35, Math.PI / 2, 8)
  for (const [z, y] of P.top) pts.push(new THREE.Vector3(0, y, z))
  arc(P.idl[0], P.idl[1], P.idl[2], Math.PI / 2, Math.PI * 1.5 + 0.45, 8)
  pts.push(new THREE.Vector3(0, 0.14, P.front))
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal')
}

/** Контур гусеницы прежнего танка — те же числа, что были зашиты в коде до 07.12. */
function classicLoop() {
  const bottom = []
  for (let z = -2.55; z <= 2.55; z += 0.85) bottom.push(z)
  return { bottom, bottomY: 0.075, rear: 2.8, front: -2.8, spr: [3.02, 0.78, 0.42], idl: [-3.08, 0.76, 0.4],
    top: [[2.3, 1.22], [1.6, 1.25], [0.8, 1.21], [0, 1.25], [-0.8, 1.21], [-1.6, 1.25], [-2.4, 1.23]] }
}

// ---------- виды танков ----------
export const TANK_KINDS = ['light', 'medium', 'heavy', 'destroyer']
const BASE = { yawLimit: 0.2, gunOffset: 0 }
const KIND = {
  light: { ...BASE, length: 5.7, width: 2.0, deck: 1.12, belly: 0.36, nose: 0.56, glacis: 1.3, wheels: 5, wheelR: 0.41, rollers: 0, trackW: 0.62, skirts: 'none',
    turret: 'cast', turretScale: 0.9, turretZ: -0.5, gunLength: 3.2, gunCal: 0.062, brake: 'cyl', sleeves: 0, evacuator: false, stowage: 'boxes', traverse: 1.25 },
  medium: { ...BASE, length: 6.6, width: 2.25, deck: 1.3, belly: 0.4, nose: 0.72, glacis: 1.0, wheels: 6, wheelR: 0.36, rollers: 3, trackW: 0.76, skirts: 'half',
    turret: 'weld', turretScale: 1, turretZ: -0.05, gunLength: 4.2, gunCal: 0.08, brake: 'double', sleeves: 2, evacuator: true, stowage: 'basket', traverse: 0.9 },
  heavy: { ...BASE, length: 7.6, width: 2.6, deck: 1.5, belly: 0.46, nose: 0.88, glacis: 0.72, wheels: 7, wheelR: 0.35, rollers: 4, trackW: 0.9, skirts: 'full',
    turret: 'box', turretScale: 1.12, turretZ: 0.25, gunLength: 5.0, gunCal: 0.1, brake: 'block', sleeves: 3, evacuator: true, stowage: 'drums', traverse: 0.65 },
  destroyer: { ...BASE, length: 7.1, width: 2.4, deck: 1.16, belly: 0.4, nose: 0.62, glacis: 1.5, wheels: 6, wheelR: 0.37, rollers: 2, trackW: 0.8, skirts: 'full',
    turret: 'casemate', turretScale: 1, turretZ: 0, gunLength: 5.4, gunCal: 0.09, brake: 'slotted', sleeves: 1, evacuator: false, stowage: 'rack', traverse: 0.6 },
}
const CHOICES = { turret: ['cast', 'weld', 'box', 'casemate'], brake: ['none', 'cyl', 'double', 'block', 'slotted'], skirts: ['none', 'half', 'full'], stowage: ['boxes', 'basket', 'drums', 'rack'] }
const LIMITS = { length: [3.5, 12], width: [1.4, 4], deck: [0.8, 2.2], belly: [0.2, 0.8], nose: [0.3, 2], glacis: [0.3, 3], wheels: [3, 9], wheelR: [0.2, 0.6], rollers: [0, 5],
  trackW: [0.4, 1.2], turretScale: [0.5, 1.8], turretZ: [-3, 3], gunLength: [1.5, 8], gunCal: [0.03, 0.2], sleeves: [0, 4], traverse: [0.1, 3], yawLimit: [0, 3.15],
  gunOffset: [-0.6, 0.6], antennas: [0, 3], fenderBoxes: [0, 4], wheelBolts: [3, 8] }

function seedNum(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) return Math.floor(Math.abs(seed) * 1000) >>> 0
  let h = 2166136261
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

/** Числа танка вида kind: основа вида, разброс по зерну, потом правки shape (проверенные и зажатые в пределы). */
export function tankSpec(kind, seed = 7, shape) {
  if (!KIND[kind]) return null
  const r = rng((Math.imul(seedNum(seed) + 1, 0x9e3779b1) ^ Math.imul(TANK_KINDS.indexOf(kind) + 1, 0x85ebca6b)) >>> 0)
  for (let i = 0; i < 6; i++) r()
  const j = (k) => 1 + (r() * 2 - 1) * k
  const S = { kind, ...KIND[kind] }
  S.length *= j(0.08); S.width *= j(0.06); S.deck *= j(0.05); S.nose *= j(0.06); S.glacis *= j(0.12)
  S.wheelR *= j(0.06); S.trackW *= j(0.05); S.turretScale *= j(0.1); S.turretZ += (r() * 2 - 1) * 0.18
  S.gunLength *= j(0.1); S.gunCal *= j(0.08)
  Object.assign(S, {
    cupola: r() < (kind === 'light' ? 0.5 : 0.85), hatch: r() < 0.7, antennas: r() < 0.45 ? 2 : 1, fenderBoxes: Math.floor(r() * 4),
    glacisTracks: r() < 0.45, applique: r() < 0.4, smoke: r() < 0.65, skirtPanels: r() < 0.5, mg: r() < 0.6,
    gunOffset: kind === 'destroyer' && r() < 0.4 ? 0.28 : 0, wheelBolts: 4 + Math.floor(r() * 3), extra: Math.floor(r() * 1e6),
  })
  if (shape && typeof shape === 'object') for (const [k, v] of Object.entries(shape)) {
    if (!(k in S) || k === 'kind' || k === 'extra' || typeof v !== typeof S[k]) continue
    if (typeof v === 'number' && !Number.isFinite(v)) continue
    if (typeof v === 'string' && !(CHOICES[k] || []).includes(v)) continue
    S[k] = v
  }
  for (const [k, [a, b]] of Object.entries(LIMITS)) S[k] = Math.min(b, Math.max(a, S[k]))
  for (const k of ['wheels', 'rollers', 'sleeves', 'antennas', 'fenderBoxes', 'wheelBolts']) S[k] = Math.round(S[k])
  S.nose = Math.min(S.nose, S.deck - 0.15); S.belly = Math.min(S.belly, S.nose - 0.1); S.glacis = Math.min(S.glacis, S.length * 0.3)
  return S
}

/** Раскладка ходовой из чисел вида: катки, ленивец, ведущее, ролики, контур гусеницы, высота палубы. */
function layout(S) {
  const hl = S.length / 2, n = S.wheels, tw = S.trackW
  const idlZ = -hl + 0.4, sprZ = hl - 0.4
  const z0 = idlZ + Math.max(0.6, S.wheelR + 0.3), z1 = sprZ - Math.max(0.57, S.wheelR + 0.28), step = (z1 - z0) / (n - 1)
  const R = Math.min(S.wheelR, step / 2 - 0.03), wheelY = R + 0.05, wheelTop = 2 * R + 0.05
  const topY = S.rollers ? Math.max(S.deck - 0.16, wheelTop + 0.28) : wheelTop + 0.045
  const deck = Math.max(S.deck, topY + 0.16)
  const idlR = Math.max(0.17, Math.min(0.32, R * 0.85, (topY - 0.35) / 2 - 0.06)), sprR = Math.max(0.17, Math.min(0.31, (topY - 0.3) / 2 - 0.09))
  // высокий корпус: ленивец и ведущее не задираем, верхняя ветвь к ним спускается
  const idlY = Math.min(topY - idlR - 0.06, 0.82), sprY = Math.min(topY - sprR - 0.07, 0.85)
  const wz = Array.from({ length: n }, (_, i) => z0 + step * i)
  const rz = S.rollers === 1 ? [(z0 + z1) / 2] : Array.from({ length: S.rollers }, (_, i) => z0 + 0.5 + (z1 - z0 - 1) * i / (S.rollers - 1))
  const rollerY = topY - 0.08, TX = S.width / 2 + tw / 2 + 0.03
  // верхняя ветвь: опоры (ролики или верх катков) и провис между ними, сзади вперёд
  const sup = (S.rollers ? rz.map((z) => [z, rollerY + 0.125]) : wz.map((z) => [z, wheelTop + 0.035]))
    .filter(([z]) => z > idlZ + 0.8 && z < sprZ - 0.85).sort((a, b) => b[0] - a[0])
  const ends = [[sprZ - 0.72, Math.min(topY - 0.01, sprY + sprR + 0.19)], ...sup, [idlZ + 0.68, Math.min(topY - 0.01, idlY + idlR + 0.16)]], top = [], sag = S.rollers ? 0.035 : 0.045
  ends.forEach((p, i) => { if (i) top.push([(ends[i - 1][0] + p[0]) / 2, Math.min(ends[i - 1][1], p[1]) - sag]); top.push(p) })
  const loop = { bottom: Array.from({ length: n + 1 }, (_, i) => z0 - 0.1 + (z1 - z0 + 0.2) * i / n), bottomY: 0.075, rear: z1 + 0.35, front: z0 - 0.35,
    spr: [sprZ, sprY, sprR + 0.09], idl: [idlZ, idlY, idlR + 0.06], top }
  // где башня может задеть ящики на полках
  const ts = S.turretScale, half = { cast: 0.9, weld: 1.08, box: 1.42, casemate: 9 }[S.turret] * ts
  const reach = { cast: 1.25, weld: 1.5, box: 2.05 }[S.turret] * ts
  const gz = -hl + S.glacis
  const busy = S.turret === 'casemate' ? [gz - 0.4, gz + 3.2 * ts + 0.3] : half > TX - tw * 0.35 ? [S.turretZ - reach - 0.3, S.turretZ + reach + 0.3] : [0, 0]
  return { hl, R, wheelY, wheelTop, topY, deck, idlR, sprR, idlY, sprY, idlZ, sprZ, wz, rz, rollerY, TX, loop, busy, gz }
}

// ---------- сборка ----------
export function buildTank(THREE, opts = {}) {
  const seed = opts.seed ?? 7, textures = opts.textures !== false && typeof document !== 'undefined'
  const S = KIND[opts.kind] ? tankSpec(opts.kind, seed, opts.shape) : null
  const root = new THREE.Group(), body = new THREE.Group()
  root.add(body)
  const baseColor = (camo) => Array.isArray(camo) && camo.length ? camo[0] : (CAMO[camo] || CAMO.desert)[0]

  const armor = new THREE.MeshStandardMaterial({ color: textures ? '#ffffff' : baseColor(opts.camo), roughness: 1, metalness: 0.32, envMapIntensity: 0.9 })
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2926', roughness: 0.78, metalness: 0.45 })
  const rubber = new THREE.MeshStandardMaterial({ color: '#1c1b1a', roughness: 0.95, metalness: 0 })
  const steel = new THREE.MeshStandardMaterial({ color: '#6c6a66', roughness: 0.45, metalness: 0.8 })
  const glass = new THREE.MeshStandardMaterial({ color: '#203040', roughness: 0.1, metalness: 0.6, emissive: '#0a1622' })
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffe9b0', emissiveIntensity: 0.6, roughness: 0.3 })
  const trackMat = new THREE.MeshStandardMaterial({ color: textures ? '#ffffff' : '#3a3733', roughness: 0.62, metalness: 0.55 })
  if (textures) trackMat.map = paintTrack(THREE)

  function setCamo(camo) {
    if (!textures) { armor.color.set(baseColor(camo)); return }
    for (const k of ['map', 'normalMap', 'roughnessMap']) if (armor[k]) armor[k].dispose()
    const tex = paintArmor(THREE, camo, seed)
    setRepeat(tex, 0.26)
    Object.assign(armor, tex); armor.normalScale = new THREE.Vector2(0.9, 0.9); armor.needsUpdate = true
  }
  setCamo(opts.camo || 'desert')

  const add = (parent, geo, mat, x = 0, y = 0, z = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m
  }
  const c = { THREE, add, body, armor, dark, rubber, steel, glass, lamp }
  const P = S ? buildKind(c, S, rng(S.extra + 1)) : buildClassic(c)
  const { turret, gun, barrel, muzzle, wheels, TRACKX } = P

  // Гусеницы: траки экземплярами бегут по контуру, у каждой стороны свой ход (поворот — разность).
  const loop = trackLoop(THREE, P.loopP), LEN = loop.getLength(), LINKS = P.links || Math.max(60, Math.round(LEN / 0.165))
  const linkGeo = new THREE.BoxGeometry(P.trackW, 0.07, LEN / LINKS * 0.86)
  const tracks = [-1, 1].map((s) => {
    const im = new THREE.InstancedMesh(linkGeo, trackMat, LINKS); im.castShadow = true; im.receiveShadow = true; body.add(im)
    const horn = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.1, LEN / LINKS * 0.5), steel, LINKS); body.add(horn)
    return { s, im, horn, off: 0 }
  })
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), Pt = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), T = new THREE.Vector3(), H = new THREE.Vector3()
  // Контур гусеницы таблицей (точка и касательная на TABN долей длины): каждый кадр только чтение из неё, а не
  // getPointAt по кривой на каждый трак (08.12.2026: 10 танков съедали 4 мс кадра на одних гусеницах).
  const TABN = 1024, TAB = new Float32Array((TABN + 1) * 4)
  for (let i = 0; i <= TABN; i++) { loop.getPointAt(i / TABN, Pt); loop.getTangentAt(i / TABN, T); TAB.set([Pt.y, Pt.z, T.y, T.z], i * 4) }
  function at(u) {
    const f = u * TABN, i = Math.min(TABN - 1, Math.floor(f)), k = f - i, a = i * 4, b = a + 4
    Pt.set(0, TAB[a] + (TAB[b] - TAB[a]) * k, TAB[a + 1] + (TAB[b + 1] - TAB[a + 1]) * k)
    T.set(0, TAB[a + 2] + (TAB[b + 2] - TAB[a + 2]) * k, TAB[a + 3] + (TAB[b + 3] - TAB[a + 3]) * k)
  }
  function layTrack(tr) {
    for (let i = 0; i < LINKS; i++) {
      const u = ((i / LINKS + tr.off) % 1 + 1) % 1
      at(u)
      E.set(Math.atan2(-T.y, T.z), 0, 0); Q.setFromEuler(E)
      Pt.x = tr.s * TRACKX
      tr.im.setMatrixAt(i, M.compose(Pt, Q, ONE))
      // Гребень трака смотрит внутрь контура.
      H.set(0, T.z, -T.y).multiplyScalar(-0.06).add(Pt)
      tr.horn.setMatrixAt(i, M.compose(H, Q, ONE))
    }
    tr.im.instanceMatrix.needsUpdate = true; tr.horn.instanceMatrix.needsUpdate = true
  }
  tracks.forEach(layTrack)
  body.remove(turret); body.add(turret)   // порядок детей как до 07.12: башня последней

  // Вспышка и дым (спрайты), пыль из-под гусениц: в координатах мира, группу fx кладёт в сцену вызывающий
  // (scene.add(tank.fx)), чтобы дым оставался на месте, а не ездил с танком.
  const fx = makeFx(THREE, textures)
  const size = measure(THREE, root, gun, muzzle, P)

  // ---------- движение ----------
  let recoil = 0, rock = 0, t = 0, yaw = 0, pitch = 0
  const MW = new THREE.Vector3(), lim = P.yawLimit, rate = P.rate
  // c.far: танк далеко от камеры (решает вызывающий): траки не бегут и пыли нет, остальное как обычно.
  function update(dt, c = {}) {
    t += dt
    const speed = c.speed || 0, turn = c.turn || 0
    // Скорость каждой гусеницы: при повороте внешняя быстрее. Стоит: траки не перекладываются.
    if (!c.far) for (const tr of tracks) {
      const v = speed + turn * tr.s * TRACKX
      if (Math.abs(v * dt) < 1e-5) continue
      // Нижняя ветвь стоит на земле, относительно корпуса бежит назад (+z) — это рост параметра контура.
      tr.off = (tr.off + v * dt / LEN) % 1
      layTrack(tr)
    }
    for (const w of wheels) { const v = speed + turn * w.s * TRACKX; w.g.rotation.x -= v * dt / w.r }
    // Башня и ствол плавно доворачиваются к заданным углам; у рубки (destroyer) наводка только в узком секторе.
    if (c.turretYaw !== undefined) {
      const goal = lim < Math.PI ? Math.max(-lim, Math.min(lim, wrap(c.turretYaw))) : c.turretYaw
      yaw += Math.max(-dt * rate, Math.min(dt * rate, wrap(goal - yaw)))
    }
    if (c.gunPitch !== undefined) pitch += (Math.max(P.pitch[0], Math.min(P.pitch[1], c.gunPitch)) - pitch) * Math.min(1, dt * 3)
    turret.rotation.y = yaw; gun.rotation.x = pitch
    // Откат ствола, раскачка корпуса после выстрела, лёгкая тряска на ходу.
    recoil = Math.max(0, recoil - dt * 1.6); barrel.position.z = Math.pow(recoil, 0.5) * P.recoil
    rock *= Math.pow(0.04, dt)
    body.rotation.x = rock * Math.cos(t * 9) * 0.035 + Math.sin(t * 7.3) * 0.004 * Math.min(1, Math.abs(speed) / 4)
    body.rotation.z = -turn * Math.min(1, Math.abs(speed) / 4) * 0.025
    body.position.y = Math.sin(t * 11) * 0.008 * Math.min(1, Math.abs(speed) / 4)
    fx.update(dt, root, c.far ? 0 : Math.abs(speed) + Math.abs(turn) * 2, TRACKX, P.rearZ)
  }
  function fire() {
    recoil = 1; rock = 1
    muzzle.getWorldPosition(MW)
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(muzzle.getWorldQuaternion(new THREE.Quaternion()))
    fx.flash(MW, dir, P.flash)
    return MW.clone()
  }
  return { root, fx: fx.group, body, turret, gun, update, fire, setCamo, parts: { tracks, wheels, loop },
    kind: S ? S.kind : 'classic', spec: S ? Object.freeze({ ...S }) : null, size, yawLimit: lim }
}

/** Размеры для камер и попаданий (без антенн), дуло при нулевых углах — в координатах танка. */
function measure(THREE, root, gun, muzzle, P) {
  root.updateMatrixWorld(true)
  const all = new THREE.Box3(), b = new THREE.Box3()
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noSize) return
    if (o.isInstancedMesh) { o.computeBoundingBox(); b.copy(o.boundingBox) } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.copy(o.geometry.boundingBox) }
    all.union(b.applyMatrix4(o.matrixWorld))
  })
  const m = muzzle.getWorldPosition(new THREE.Vector3()), g = gun.getWorldPosition(new THREE.Vector3()), r2 = (v) => Math.round(v * 100) / 100
  return Object.freeze({ length: r2(all.max.z - all.min.z), width: r2(all.max.x - all.min.x), height: r2(all.max.y), hullLength: r2(P.hullLength), deckY: r2(P.deck),
    turretY: r2(g.y), muzzleY: r2(m.y), muzzleZ: r2(m.z), trackX: r2(P.TRACKX) })
}

/** Прежний танк (без kind): числа как были до 07.12, менять нельзя — его ждут опубликованные игры. */
function buildClassic(c) {
  const { THREE, add, body, armor, dark, rubber, steel, glass, lamp } = c
  const W = 2.3, TRACKX = W / 2 + 0.46
  // Корпус: верхний лобовой лист под углом, нижний лобовой, корма; надгусеничные полки и экраны.
  add(body, profileExtrude(THREE, [[-3.45, 0.78], [-2.55, 1.36], [2.95, 1.42], [3.42, 1.12], [3.32, 0.56], [2.6, 0.42], [-2.75, 0.42]], W, 0.04), armor)
  for (const s of [-1, 1]) {
    add(body, new THREE.BoxGeometry(0.98, 0.07, 6.7), armor, s * TRACKX, 1.36, -0.05)
    // Боковой экран с наклоном нижней кромки и вырезом впереди.
    add(body, profileExtrude(THREE, [[-3.0, 1.36], [3.05, 1.36], [3.05, 0.86], [2.7, 0.8], [-2.55, 0.8], [-3.0, 0.98]], 0.06), armor, s * (TRACKX + 0.47), 0, 0)
    // Ящики на полке, фара, буксирный крюк.
    add(body, new THREE.BoxGeometry(0.5, 0.32, 1.1), armor, s * TRACKX, 1.56, 1.2)
    add(body, new THREE.BoxGeometry(0.5, 0.26, 0.8), armor, s * TRACKX, 1.53, -0.4)
    add(body, cylZ(THREE, 0.09, 0.11, 0.12), steel, s * (TRACKX - 0.2), 1.48, -3.0)
    add(body, cylZ(THREE, 0.07, 0.07, 0.03), lamp, s * (TRACKX - 0.2), 1.48, -3.07, false)
    add(body, new THREE.TorusGeometry(0.09, 0.025, 6, 12, Math.PI), steel, s * 0.6, 0.7, -3.42).rotation.set(0, 0, Math.PI / 2)
  }
  // Запасные траки на лобовом листе, решётки моторного отделения, бочки на корме, выхлоп.
  for (let i = 0; i < 4; i++) { const m = add(body, new THREE.BoxGeometry(0.42, 0.05, 0.16), dark, -0.66 + i * 0.44, 1.12, -2.98); m.rotation.x = -0.58 }
  for (let i = 0; i < 6; i++) add(body, new THREE.BoxGeometry(1.7, 0.03, 0.06), dark, 0, 1.445, 1.55 + i * 0.2)
  for (const s of [-1, 1]) { const m = add(body, cylX(THREE, 0.26, 1.0, 16), armor, s * 0.55, 1.4, 3.55); m.rotation.y = 0 }
  add(body, new THREE.BoxGeometry(0.9, 0.18, 0.08), dark, 0.7, 0.95, 3.38)

  // Ходовая: 6 катков, ленивец, ведущее колесо с зубьями, поддерживающие ролики.
  const wheels = [], ROAD_R = 0.37
  for (const s of [-1, 1]) {
    const x = s * TRACKX
    for (let i = 0; i < 6; i++) {
      const z = -2.45 + i * 0.98, w = new THREE.Group(); w.position.set(x, ROAD_R + 0.03, z); body.add(w)
      add(w, cylX(THREE, ROAD_R, 0.34, 22), rubber)
      add(w, cylX(THREE, ROAD_R * 0.8, 0.36, 22), armor)
      add(w, cylX(THREE, 0.1, 0.4, 10), steel)
      for (let b = 0; b < 6; b++) { const a = b / 6 * Math.PI * 2; add(w, cylX(THREE, 0.025, 0.4, 6), dark, 0, Math.sin(a) * 0.16, Math.cos(a) * 0.16, false) }
      wheels.push({ g: w, r: ROAD_R, s })
    }
    const idler = new THREE.Group(); idler.position.set(x, 0.76, -3.08); body.add(idler)
    add(idler, cylX(THREE, 0.34, 0.3, 20), armor); add(idler, cylX(THREE, 0.12, 0.36, 10), steel)
    wheels.push({ g: idler, r: 0.34, s })
    const spr = new THREE.Group(); spr.position.set(x, 0.78, 3.02); body.add(spr)
    add(spr, cylX(THREE, 0.33, 0.32, 20), dark); add(spr, cylX(THREE, 0.14, 0.38, 10), steel)
    for (let t = 0; t < 12; t++) { const a = t / 12 * Math.PI * 2, m = add(spr, new THREE.BoxGeometry(0.34, 0.1, 0.08), dark, 0, Math.sin(a) * 0.38, Math.cos(a) * 0.38, false); m.rotation.x = -a }
    wheels.push({ g: spr, r: 0.36, s })
    for (const z of [-1.6, 0, 1.6]) { const rl = new THREE.Group(); rl.position.set(x, 1.16, z); body.add(rl); add(rl, cylX(THREE, 0.1, 0.28, 12), steel); wheels.push({ g: rl, r: 0.1, s }) }
  }

  // Башня: сварная, с наклонными гранями; маска пушки, ствол с термокожухом, эжектором и дульным тормозом.
  const turret = new THREE.Group(); turret.position.set(0, 1.42, -0.15); body.add(turret)
  add(turret, plateExtrude(THREE, [[-0.5, 1.85], [0.5, 1.85], [1.22, 0.95], [1.34, -0.55], [1.02, -1.55], [-1.02, -1.55], [-1.34, -0.55], [-1.22, 0.95]], 0.6, 0.07), armor, 0, 0.02, 0)
  add(turret, plateExtrude(THREE, [[-0.85, 0.6], [0.85, 0.6], [0.95, -0.9], [-0.95, -0.9]], 0.12, 0.04), armor, 0, 0.66, 0.1)
  // корзина на корме башни
  for (const x of [-0.9, 0.9]) add(turret, new THREE.BoxGeometry(0.04, 0.3, 0.7), dark, x, 0.45, 1.85)
  add(turret, new THREE.BoxGeometry(1.84, 0.04, 0.7), dark, 0, 0.32, 1.85); add(turret, new THREE.BoxGeometry(1.84, 0.04, 0.04), dark, 0, 0.6, 2.18)
  add(turret, new THREE.BoxGeometry(1.4, 0.24, 0.5), armor, 0, 0.45, 1.8)
  // командирская башенка, люк, пулемёт, прицелы, антенна, дымовые гранатомёты
  add(turret, new THREE.CylinderGeometry(0.33, 0.36, 0.24, 18), armor, 0.48, 0.82, 0.35)
  add(turret, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 18), armor, 0.48, 0.97, 0.35)
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(turret, new THREE.BoxGeometry(0.09, 0.06, 0.04), glass, 0.48 + Math.sin(a) * 0.33, 0.84, 0.35 - Math.cos(a) * 0.33).rotation.y = a }
  add(turret, cylZ(THREE, 0.03, 0.03, 0.9), dark, 0.48, 1.08, -0.1); add(turret, new THREE.BoxGeometry(0.1, 0.12, 0.3), dark, 0.48, 1.03, 0.2)
  add(turret, new THREE.BoxGeometry(0.34, 0.3, 0.36), armor, -0.62, 0.78, -0.2); add(turret, new THREE.BoxGeometry(0.28, 0.2, 0.02), glass, -0.62, 0.8, -0.39)
  add(turret, new THREE.CylinderGeometry(0.012, 0.02, 2.2, 5), dark, -0.85, 1.75, 1.2).userData.noSize = true
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const m = add(turret, cylZ(THREE, 0.06, 0.06, 0.32, 10), dark, s * (1.15 - i * 0.12), 0.55 + i * 0.07, -0.85 + i * 0.05); m.rotation.y = s * 0.4 }
  // пушка на цапфах
  const gun = new THREE.Group(); gun.position.set(0, 0.36, -1.75); turret.add(gun)
  add(gun, new THREE.BoxGeometry(0.85, 0.48, 0.42), armor, 0, 0, -0.1)
  const barrel = new THREE.Group(); gun.add(barrel)
  add(barrel, cylZ(THREE, 0.085, 0.1, 4.4, 14), steel, 0, 0, -2.4)
  for (const z of [-0.9, -1.9, -2.9]) add(barrel, cylZ(THREE, 0.125, 0.125, 0.7, 14), armor, 0, 0, z)
  add(barrel, cylZ(THREE, 0.15, 0.15, 0.42, 14), armor, 0, 0, -2.35)
  add(barrel, cylZ(THREE, 0.12, 0.13, 0.32, 12), dark, 0, 0, -4.62)
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, -4.82); barrel.add(muzzle)
  return { turret, gun, barrel, muzzle, wheels, TRACKX, trackW: 0.86, links: 96, loopP: classicLoop(), recoil: 0.55, rate: 0.9, pitch: [-0.12, 0.3],
    yawLimit: Infinity, rearZ: 3.3, flash: 2.6, hullLength: 6.87, deck: 1.42 }
}

// ---------- танк вида kind ----------
function buildKind(c, S, r) {
  const Lo = layout(S)
  kindHull(c, S, Lo, r)
  const wheels = kindRunning(c, S, Lo)
  const T = kindTurret(c, S, Lo)
  const fixed = S.turret === 'casemate'
  return { ...T, wheels, TRACKX: Lo.TX, trackW: S.trackW, links: 0, loopP: Lo.loop, recoil: S.gunLength * 0.11, rate: S.traverse,
    pitch: fixed ? [-0.1, 0.22] : [-0.12, 0.3], yawLimit: fixed ? S.yawLimit : Infinity, rearZ: Lo.hl - 0.1,
    flash: 2.6 * Math.max(0.6, S.gunCal / 0.085), hullLength: S.length, deck: Lo.deck }
}

/** Корпус: профиль сбоку, полки над гусеницами, экраны, фары, крюки, решётки, укладка на корме, мелочи по зерну. */
function kindHull(c, S, Lo, r) {
  const { THREE, add, body, armor, dark, steel, lamp } = c
  const hl = Lo.hl, D = Lo.deck, W = S.width, TX = Lo.TX, tw = S.trackW, gz = Lo.gz, a = Math.atan2(D - S.nose, S.glacis)
  add(body, profileExtrude(THREE, [[-hl, S.nose], [gz, D], [hl - 0.45, D + 0.03], [hl, D - 0.26], [hl - 0.06, S.belly + 0.18], [hl - 0.7, S.belly], [-hl + 0.75, S.belly]], W, 0.04), armor)
  const fl = S.length * 0.96, ff = 0.03 - fl / 2
  const yt = D - 0.06, yb = S.skirts === 'full' ? Lo.R + 0.1 : Lo.wheelTop + 0.04, zf = -hl + 0.3, zr = hl - 0.25
  const nP = Math.max(3, Math.round((zr - zf) / 1.15)), pl = (zr - zf) / nP, panel = box(THREE, 0.06, yt - yb, pl - 0.05)
  for (const s of [-1, 1]) {
    add(body, box(THREE, tw + 0.12, 0.06, fl), armor, s * TX, D - 0.06, 0.03)
    add(body, box(THREE, tw + 0.12, 0.05, 0.45), armor, s * TX, D - 0.15, ff - 0.2).rotation.x = -0.45
    add(body, cylZ(THREE, 0.08, 0.1, 0.12), steel, s * (TX - tw * 0.22), D + 0.06, ff + 0.3)
    add(body, cylZ(THREE, 0.065, 0.065, 0.03), lamp, s * (TX - tw * 0.22), D + 0.06, ff + 0.23, false)
    add(body, new THREE.TorusGeometry(0.09, 0.025, 6, 12, Math.PI), steel, s * W * 0.28, S.nose - 0.08, -hl - 0.03).rotation.set(0, 0, Math.PI / 2)
    // Экраны: сплошной лист с подрезом впереди или секции (по зерну); у лёгкого катки открыты.
    const x = s * (TX + tw / 2 + 0.04)
    if (S.skirts !== 'none' && S.skirtPanels) for (let i = 0; i < nP; i++) add(body, panel, armor, x, (yt + yb) / 2, zf + pl * (i + 0.5))
    else if (S.skirts !== 'none') add(body, profileExtrude(THREE, [[zf, yt], [zr, yt], [zr, yb + 0.06], [zr - 0.3, yb], [zf + 0.45, yb], [zf, yb + 0.2]], 0.06), armor, x, 0, 0)
  }
  // Ящики на полках — там, где их не заденет башня.
  const spots = []
  for (let z = -hl + 0.9; z < hl - 0.6; z += 0.95) if (z < Lo.busy[0] || z > Lo.busy[1]) for (const s of [-1, 1]) spots.push([s, z])
  for (let i = 0; i < S.fenderBoxes && spots.length; i++) {
    const [s, z] = spots.splice(Math.floor(r() * spots.length), 1)[0], h = 0.22 + r() * 0.14
    add(body, box(THREE, tw * 0.55, h, 0.55 + r() * 0.35), armor, s * TX, D - 0.03 + h / 2, z)
  }
  // Лобовой лист: запасные траки и навесная плита (по зерну).
  const nY = Math.cos(a), nZ = -Math.sin(a), onG = (t, off) => [-hl + S.glacis * t + nZ * off, S.nose + (D - S.nose) * t + nY * off]
  if (S.glacisTracks) {
    const n = Math.max(2, Math.floor(W * 0.75 / 0.44)), [z, y] = onG(0.3, 0.035)
    for (let i = 0; i < n; i++) add(body, box(THREE, 0.42, 0.05, 0.16), dark, (i - (n - 1) / 2) * 0.44, y, z).rotation.x = -a
  }
  if (S.applique) {
    const gl = Math.hypot(S.glacis, D - S.nose), [z, y] = onG(S.glacisTracks ? 0.75 : 0.55, 0.045)
    add(body, box(THREE, W * 0.82, 0.07, gl * (S.glacisTracks ? 0.3 : 0.5)), armor, 0, y, z).rotation.x = -a
  }
  // Решётки моторного отделения и выхлоп на корме.
  for (let i = 0; i < 5; i++) add(body, box(THREE, W * 0.66, 0.03, 0.06), dark, 0, D + 0.045, hl - 1.5 + i * 0.2)
  add(body, box(THREE, W * 0.36, 0.16, 0.08), dark, W * 0.22, D - 0.45, hl + 0.02)
  // Укладка на корме: ящики, бочки или рама с брезентом (корзина башни — в kindTurret).
  if (S.stowage === 'boxes') {
    add(body, box(THREE, W * 0.7, 0.32, 0.5), armor, 0, D + 0.19, hl - 0.38)
    for (const s of [-1, 1]) add(body, box(THREE, 0.5, 0.3, 0.2), armor, s * W * 0.28, D - 0.28, hl + 0.08)
  } else if (S.stowage === 'drums') {
    for (const s of [-1, 1]) add(body, cylX(THREE, 0.24, W * 0.38, 16), armor, s * W * 0.24, D - 0.04, hl + 0.16)
  } else if (S.stowage === 'rack') {
    const z0 = Math.max(Lo.busy[1] - 0.1, hl - 1.6), len = hl - 0.15 - z0
    for (const s of [-1, 1]) add(body, box(THREE, 0.04, 0.24, len), dark, s * W * 0.42, D + 0.15, z0 + len / 2)
    add(body, box(THREE, W * 0.84, 0.04, 0.04), dark, 0, D + 0.26, hl - 0.15)
    add(body, cylX(THREE, 0.15, W * 0.72, 12), dark, 0, D + 0.2, hl - 0.4)
    add(body, box(THREE, 0.55, 0.3, 0.45), armor, -W * 0.18, D + 0.18, z0 + 0.35)
  }
}

/** Ходовая: катки, ленивец, ведущее колесо с зубьями, ролики; общие геометрии на все колёса танка. */
function kindRunning(c, S, Lo) {
  const { THREE, add, body, armor, dark, rubber, steel } = c, R = Lo.R, ww = S.trackW * 0.42, wheels = []
  const gTire = cylX(THREE, R, ww, 22), gDisc = cylX(THREE, R * 0.78, ww + 0.02, 22), gHub = cylX(THREE, R * 0.24, ww + 0.06, 10), gBolt = cylX(THREE, 0.025, ww + 0.06, 6)
  const gIdl = cylX(THREE, Lo.idlR, ww * 0.9, 20), gIdlHub = cylX(THREE, Lo.idlR * 0.36, ww + 0.04, 10)
  const gSpr = cylX(THREE, Lo.sprR, ww * 0.95, 20), gSprHub = cylX(THREE, Lo.sprR * 0.42, ww + 0.08, 10), gTooth = box(THREE, ww, 0.09, 0.08), gRol = cylX(THREE, 0.1, ww * 0.8, 12)
  for (const s of [-1, 1]) {
    const x = s * Lo.TX
    for (const z of Lo.wz) {
      const w = new THREE.Group(); w.position.set(x, Lo.wheelY, z); body.add(w)
      add(w, gTire, rubber); add(w, gDisc, armor); add(w, gHub, steel)
      for (let b = 0; b < S.wheelBolts; b++) { const q = b / S.wheelBolts * Math.PI * 2; add(w, gBolt, dark, 0, Math.sin(q) * R * 0.45, Math.cos(q) * R * 0.45, false) }
      wheels.push({ g: w, r: R, s })
    }
    const idler = new THREE.Group(); idler.position.set(x, Lo.idlY, Lo.idlZ); body.add(idler)
    add(idler, gIdl, armor); add(idler, gIdlHub, steel)
    wheels.push({ g: idler, r: Lo.idlR, s })
    const spr = new THREE.Group(); spr.position.set(x, Lo.sprY, Lo.sprZ); body.add(spr)
    add(spr, gSpr, dark); add(spr, gSprHub, steel)
    for (let t = 0; t < 10; t++) { const q = t / 10 * Math.PI * 2; add(spr, gTooth, dark, 0, Math.sin(q) * (Lo.sprR + 0.04), Math.cos(q) * (Lo.sprR + 0.04), false).rotation.x = -q }
    wheels.push({ g: spr, r: Lo.sprR + 0.03, s })
    for (const z of Lo.rz) { const rl = new THREE.Group(); rl.position.set(x, Lo.rollerY, z); body.add(rl); add(rl, gRol, steel); wheels.push({ g: rl, r: 0.1, s }) }
  }
  return wheels
}

/** Башня (или рубка), маска, пушка и крыша. Возвращает подвижные части. */
function kindTurret(c, S, Lo) {
  const { THREE, add, body, dark } = c, ts = S.turretScale
  const turret = new THREE.Group(), gun = new THREE.Group()
  let R
  if (S.turret === 'casemate') R = casemateShell(c, S, Lo, turret, gun)
  else {
    turret.position.set(0, Lo.deck + 0.05, S.turretZ); body.add(turret)
    const ring = { cast: 0.78, weld: 0.95, box: 1.15 }[S.turret] * ts
    add(body, new THREE.CylinderGeometry(ring, ring + 0.05, 0.1, 24), dark, 0, Lo.deck + 0.03, S.turretZ)
    R = (S.turret === 'cast' ? castShell : S.turret === 'box' ? boxShell : weldShell)(c, ts, turret, gun)
  }
  const { barrel, muzzle } = kindGun(c, S, gun)
  roofKit(c, S, R)
  return { turret, gun, barrel, muzzle }
}

/** Сварная шестигранная башня с наклонными гранями и коробчатой маской. */
function weldShell(c, ts, turret, gun) {
  const { THREE, add, armor } = c, h = 0.58 * ts
  const o = [[-0.55, -1.45], [0.55, -1.45], [1.05, -0.7], [1.08, 0.85], [0.82, 1.3], [-0.82, 1.3], [-1.08, 0.85], [-1.05, -0.7]]
  add(turret, loftPrism(THREE, o.map(([x, z]) => [x * ts, z * ts]), o.map(([x, z]) => [x * ts * 0.8, (z * 0.86 + 0.05) * ts]), h), armor)
  gun.position.set(0, h * 0.5, -1.38 * ts); turret.add(gun)
  add(gun, box(THREE, 0.62 * ts, 0.4 * ts, 0.5), armor, 0, 0, -0.1)
  return { parent: turret, base: 0, y: () => h, h, cup: [0.42 * ts, 0.3 * ts], hatch: [-0.42 * ts, 0.4 * ts], sight: [-0.45 * ts, -0.55 * ts],
    ant: [[-0.6 * ts, 0.85 * ts], [0.6 * ts, 0.85 * ts]], rearZ: 1.3 * ts, halfW: 1.08 * ts, smoke: [0.98 * ts, h * 0.55, -0.75 * ts],
    side: [0.97 * ts, 0.05 * ts, Math.atan2(0.22 * ts, h)] }
}

/** Литая низкая башня-купол с круглой маской. */
function castShell(c, ts, turret, gun) {
  const { THREE, add, armor } = c, rx = 0.9 * ts, ry = 0.5 * ts, rz = 1.12 * ts, zc = 0.1 * ts
  const dome = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2); dome.scale(rx, ry, rz); dome.translate(0, 0.08, zc)
  add(turret, uvMeters(THREE, dome), armor)
  const base = new THREE.CylinderGeometry(1, 1.03, 0.1, 24); base.scale(rx, 1, rz); base.translate(0, 0.05, zc)
  add(turret, uvMeters(THREE, base), armor)
  const y = (x, z) => 0.08 + ry * Math.sqrt(Math.max(0, 1 - (x / rx) ** 2 - ((z - zc) / rz) ** 2))
  gun.position.set(0, 0.08 + ry * 0.4, zc - rz * 0.86); turret.add(gun)
  add(gun, cylX(THREE, 0.2 * ts, 0.6 * ts, 18), armor, 0, 0, -0.05)
  add(gun, cylZ(THREE, 0.12 * ts, 0.15 * ts, 0.35, 14), armor, 0, 0, -0.22)
  return { parent: turret, base: 0, y, h: 0.08 + ry, cup: [0.35 * rx, zc + 0.25 * rz], hatch: [-0.38 * rx, zc + 0.3 * rz], sight: [-0.42 * rx, zc - 0.4 * rz],
    ant: [[-0.5 * rx, zc + 0.7 * rz], [0.5 * rx, zc + 0.7 * rz]], rearZ: zc + rz * 0.9, halfW: rx, smoke: [rx * 0.86, 0.08 + ry * 0.45, zc - 0.45 * rz], side: null }
}

/** Высокая коробчатая башня с длинной кормовой нишей и клиньями-скулами по бокам широкой маски. */
function boxShell(c, ts, turret, gun) {
  const { THREE, add, armor } = c, h = 0.72 * ts
  const o = [[-0.95, -1.55], [0.95, -1.55], [1.38, -1.05], [1.42, 1.0], [1.2, 1.95], [-1.2, 1.95], [-1.42, 1.0], [-1.38, -1.05]]
  add(turret, loftPrism(THREE, o.map(([x, z]) => [x * ts, z * ts]), o.map(([x, z]) => [x * ts * 0.93, z * ts * 0.97]), h), armor)
  const cb = [[0.32, -1.5], [1.36, -1.0], [1.36, -1.25], [0.45, -2.05]], ct = [[0.34, -1.5], [1.3, -1.02], [1.3, -1.22], [0.47, -1.8]]
  for (const s of [-1, 1]) add(turret, loftPrism(THREE, cb.map(([x, z]) => [s * x * ts, z * ts]), ct.map(([x, z]) => [s * x * ts, z * ts]), h * 0.9), armor, 0, 0.02, 0)
  gun.position.set(0, h * 0.48, -1.5 * ts); turret.add(gun)
  add(gun, box(THREE, 0.58 * ts, 0.5 * ts, 0.6), armor, 0, 0, -0.12)
  return { parent: turret, base: 0, y: () => h, h, cup: [0.6 * ts, 0.6 * ts], hatch: [-0.55 * ts, 0.7 * ts], sight: [-0.7 * ts, -0.8 * ts],
    ant: [[-0.85 * ts, 1.55 * ts], [0.85 * ts, 1.55 * ts]], rearZ: 1.95 * ts, halfW: 1.42 * ts, smoke: [1.3 * ts, h * 0.62, -0.55 * ts],
    side: [1.37 * ts, 0.1 * ts, Math.atan2(0.1 * ts, h)] }
}

/** Рубка ПТ-САУ на корпусе (не вращается) и шаровая маска с пушкой: наводится только она, в узком секторе. */
function casemateShell(c, S, Lo, turret, gun) {
  const { THREE, add, body, armor } = c, ts = S.turretScale, W = S.width
  const hc = 0.85 * ts, y0 = Lo.deck - 0.02, z0 = Lo.gz - 0.05, z1 = z0 + 3.2 * ts, slope = 0.95 * ts, wb = W / 2 + S.trackW * 0.8, wt = wb - 0.32
  const bot = [[-wb + 0.25, z0], [wb - 0.25, z0], [wb, z0 + 0.4], [wb, z1], [-wb, z1], [-wb, z0 + 0.4]]
  const top = [[-wt + 0.2, z0 + slope], [wt - 0.2, z0 + slope], [wt, z0 + slope + 0.25], [wt, z1 - 0.3], [-wt, z1 - 0.3], [-wt, z0 + slope + 0.25]]
  add(body, loftPrism(THREE, bot, top, hc), armor, 0, y0, 0)
  const k = 0.42
  turret.position.set(S.gunOffset, y0 + hc * k, z0 + slope * k - 0.04); body.add(turret)
  turret.add(gun)
  add(turret, new THREE.SphereGeometry(0.36 * ts, 18, 12), armor)
  add(gun, cylZ(THREE, 0.16, 0.2, 0.45, 14), armor, 0, 0, -0.32)
  return { parent: body, base: y0, y: () => y0 + hc, h: hc, cup: [wt * 0.5, z1 - 0.9], hatch: [-wt * 0.5, z1 - 0.95], sight: [-wt * 0.55, z0 + slope + 0.4],
    ant: [[-wt * 0.8, z1 - 0.5], [wt * 0.8, z1 - 0.5]], rearZ: z1, halfW: wt, smoke: [wt - 0.12, y0 + hc + 0.08, z0 + slope + 0.3],
    side: [(wb + wt) / 2, (z0 + z1) / 2 + 0.3, Math.atan2(wb - wt, hc)], fixed: true }
}

/** Пушка: ствол, термокожухи, эжектор, дульный тормоз выбранного вида; точка дула. */
function kindGun(c, S, gun) {
  const { THREE, add, armor, dark, steel } = c, k = S.gunCal, L = S.gunLength, z0 = -0.2
  const barrel = new THREE.Group(); gun.add(barrel)
  add(barrel, cylZ(THREE, k * 0.92, k * 1.12, L, 14), steel, 0, 0, z0 - L / 2)
  const sleeve = cylZ(THREE, k * 1.42, k * 1.42, L * 0.12, 14)
  for (let i = 0; i < S.sleeves; i++) add(barrel, sleeve, armor, 0, 0, z0 - L * [0.12, 0.27, 0.6, 0.76][i])
  if (S.evacuator) add(barrel, cylZ(THREE, k * 1.55, k * 1.75, L * 0.1, 14), armor, 0, 0, z0 - L * 0.42)
  const tip = z0 - L
  let out = 0
  if (S.brake === 'none') add(barrel, cylZ(THREE, k * 1.18, k * 1.18, 0.12, 12), dark, 0, 0, tip + 0.06)
  else if (S.brake === 'cyl') { add(barrel, cylZ(THREE, k * 1.45, k * 1.55, 0.36, 12), dark, 0, 0, tip - 0.16); out = 0.34 }
  else if (S.brake === 'double') {
    add(barrel, cylZ(THREE, k * 1.2, k * 1.2, 0.5, 12), dark, 0, 0, tip - 0.2)
    for (const d of [0.06, 0.36]) add(barrel, box(THREE, k * 4, k * 2.4, 0.09), dark, 0, 0, tip - d)
    out = 0.45
  } else if (S.brake === 'block') {
    add(barrel, box(THREE, k * 3.3, k * 2.5, 0.52), dark, 0, 0, tip - 0.22)
    for (let i = 0; i < 3; i++) add(barrel, box(THREE, k * 3.6, k * 0.35, 0.05), steel, 0, 0, tip - 0.08 - i * 0.14)
    out = 0.48
  } else {
    add(barrel, cylZ(THREE, k * 1.35, k * 1.35, 0.55, 12), dark, 0, 0, tip - 0.24)
    for (let i = 0; i < 3; i++) add(barrel, cylZ(THREE, k * 1.55, k * 1.55, 0.04, 12), steel, 0, 0, tip - 0.08 - i * 0.16)
    out = 0.52
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, tip - out); barrel.add(muzzle)
  return { barrel, muzzle }
}

/** Крыша: командирская башенка с пулемётом, люк, прицел, антенны, дымовые гранатомёты, корзина, навесные плиты. */
function roofKit(c, S, R) {
  const { THREE, add, armor, dark, glass, steel } = c, p = R.parent
  const at = ([x, z], dy = 0) => [x, R.y(x, z) + dy, z]
  if (S.cupola) {
    const [x, y, z] = at(R.cup, -0.03)
    add(p, new THREE.CylinderGeometry(0.3, 0.33, 0.22, 16), armor, x, y + 0.11, z)
    add(p, new THREE.CylinderGeometry(0.27, 0.27, 0.05, 16), armor, x, y + 0.245, z)
    for (let i = 0; i < 4; i++) { const q = i / 4 * Math.PI * 2 + 0.4; add(p, box(THREE, 0.09, 0.06, 0.04), glass, x + Math.sin(q) * 0.3, y + 0.14, z - Math.cos(q) * 0.3).rotation.y = q }
    if (S.mg) { add(p, cylZ(THREE, 0.028, 0.028, 0.85), dark, x, y + 0.36, z - 0.45); add(p, box(THREE, 0.1, 0.12, 0.3), dark, x, y + 0.33, z - 0.12) }
  }
  if (S.hatch) { const [x, y, z] = at(R.hatch, -0.01); add(p, new THREE.CylinderGeometry(0.27, 0.27, 0.05, 14), armor, x, y + 0.02, z) }
  {
    const [x, y, z] = at(R.sight, -0.03)
    add(p, box(THREE, 0.3, 0.26, 0.34), armor, x, y + 0.13, z); add(p, box(THREE, 0.24, 0.18, 0.02), glass, x, y + 0.15, z - 0.175)
  }
  for (let i = 0; i < S.antennas; i++) {
    const [x, y, z] = at(R.ant[i % 2]), l = 2.0 + i * 0.4
    add(p, new THREE.CylinderGeometry(0.05, 0.06, 0.08, 8), steel, x, y + 0.03, z)
    add(p, new THREE.CylinderGeometry(0.012, 0.02, l, 5), dark, x, y + l / 2, z).userData.noSize = true
  }
  if (S.smoke) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    add(p, cylZ(THREE, 0.055, 0.055, 0.3, 10), dark, s * (R.smoke[0] - i * 0.1), R.smoke[1] + i * 0.07, R.smoke[2] + i * 0.05).rotation.y = s * 0.4
  }
  if (S.stowage === 'basket' && !R.fixed) {
    const z = R.rearZ + 0.28, w = R.halfW * 0.85, y = R.h * 0.5
    for (const s of [-1, 1]) add(p, box(THREE, 0.04, 0.3, 0.62), dark, s * w, y + 0.1, z)
    add(p, box(THREE, 2 * w, 0.04, 0.62), dark, 0, y - 0.05, z); add(p, box(THREE, 2 * w, 0.04, 0.04), dark, 0, y + 0.25, z + 0.3)
    add(p, box(THREE, 1.5 * w, 0.24, 0.48), armor, 0, y + 0.08, z - 0.02)
  }
  if (S.applique && R.side) {
    const [sx, sz, tilt] = R.side
    for (const s of [-1, 1]) add(p, box(THREE, 0.06, R.h * 0.6, 1.0 * S.turretScale), armor, s * (sx + 0.04), R.base + R.h * 0.45, sz).rotation.z = s * tilt
  }
}

function wrap(a) { return Math.atan2(Math.sin(a), Math.cos(a)) }

// ---------- вспышка, дым, пыль ----------
function makeFx(THREE, textures) {
  const group = new THREE.Group()
  const soft = textures ? (() => {
    const c = canvas(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t
  })() : null
  const sprite = (color, blending, opacity) => {
    const m = new THREE.SpriteMaterial({ map: soft, color, transparent: true, opacity, depthWrite: false, blending })
    const s = new THREE.Sprite(m); s.visible = false; group.add(s); return s
  }
  const flashS = sprite('#ffd27a', THREE.AdditiveBlending, 1)
  const light = new THREE.PointLight('#ffb35a', 0, 18, 2); group.add(light)
  const puffs = Array.from({ length: 22 }, () => ({ s: sprite('#cfc6b6', THREE.NormalBlending, 0.6), life: 0, v: new THREE.Vector3(), max: 1 }))
  const dust = Array.from({ length: 30 }, () => ({ s: sprite('#b8a07a', THREE.NormalBlending, 0.45), life: 0, v: new THREE.Vector3(), max: 1 }))
  let flashT = 0, dustAcc = 0, pi = 0, di = 0
  const local = new THREE.Vector3(), vel = new THREE.Vector3(), rq = new THREE.Quaternion()
  function emit(list, idx, pos, v, life, size) {
    const p = list[idx % list.length]
    p.s.position.copy(pos); p.v.copy(v); p.life = p.max = life; p.s.scale.setScalar(size); p.s.visible = true; p.size = size
  }
  // Всё в координатах мира (группа лежит в сцене без поворота).
  function flash(pos, dir, size = 2.6) {
    flashS.position.copy(pos); flashS.scale.setScalar(size); flashS.visible = true; flashT = 0.09
    light.position.copy(pos); light.intensity = 60
    for (let i = 0; i < 9; i++) {
      vel.copy(dir).multiplyScalar(4 + Math.random() * 5).add(local.set((Math.random() - 0.5) * 2, Math.random() * 1.2, (Math.random() - 0.5) * 2))
      emit(puffs, pi++, pos, vel, 1.2 + Math.random() * 0.9, 0.7 * size / 2.6)
    }
  }
  function update(dt, root, move, TRACKX, rearZ = 3.3) {
    if (flashT > 0) { flashT -= dt; if (flashT <= 0) { flashS.visible = false; light.intensity = 0 } else light.intensity *= 0.6 }
    // Пыль из-под кормы гусениц на ходу: точка и скорость из координат танка в мир.
    dustAcc += dt * Math.min(1, move / 3) * 14
    root.getWorldQuaternion(rq)
    while (dustAcc > 1) {
      dustAcc -= 1
      for (const s of [-1, 1]) {
        const at = root.localToWorld(local.set(s * TRACKX + (Math.random() - 0.5) * 0.4, 0.15, rearZ)).clone()
        vel.set((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.6, 0.8 + Math.random()).applyQuaternion(rq)
        emit(dust, di++, at, vel, 1.4 + Math.random(), 0.6)
      }
    }
    for (const list of [puffs, dust]) for (const p of list) {
      if (p.life <= 0) continue
      p.life -= dt
      if (p.life <= 0) { p.s.visible = false; continue }
      const k = 1 - p.life / p.max
      p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.pow(0.35, dt)); p.v.y += dt * 0.3
      p.s.scale.setScalar(p.size * (1 + k * 3.2)); p.s.material.opacity = (list === puffs ? 0.55 : 0.4) * (1 - k)
    }
  }
  return { group, flash, update }
}
