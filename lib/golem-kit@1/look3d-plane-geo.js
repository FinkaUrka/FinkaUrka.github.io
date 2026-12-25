/*
 * look3d-plane-geo.js: кирпичики летающих машин look3d-plane.js: тело из сечений (фюзеляж, капот, гондола, фонарь),
 * крыло и киль из профиля NACA, сопло с лепестками и факелом форсажа (ромбы скачков), конус пара, краска на холсте
 * (камуфляж, разделка листов, заклёпки, лючки, копоть; карты рельефа, шероховатости и металла) и материалы по стилю.
 * Знаков, надписей и номеров на краске нет нарочно.
 *
 * THREE приходит параметром (как look3d-tank.js): файл грузится и в тестах на node без карты импортов.
 * Без document (node) краска без холста: цвет тот же, геометрия та же.
 */

export function rng(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const lerp = (a, b, t) => a + (b - a) * t

// ---------- формы ----------
export function nacaThickness(t) {
  const c = Math.max(0, Math.min(1, t))
  return 5 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1015 * c * c * c * c)
}

function geoOf(THREE, pos, uv, idx) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/**
 * Тело по сечениям вдоль z: [{ z, rx, ryTop, ryBot, yOff, chine, spine, bellyFlat, twinSplit }], нос в −z.
 * chine заостряет бока в кромку, spine поднимает гребень, bellyFlat уплощает низ, twinSplit делает два ствола двигателей.
 */
export function loftBody(THREE, st, seg = 32) {
  const pos = [], uv = [], idx = [], stride = seg + 1
  const z0 = st[0].z, z1 = st[st.length - 1].z
  for (const s of st) {
    const v = ((s.z - z0) / Math.max(0.01, z1 - z0)) * 2.2
    for (let j = 0; j <= seg; j++) {
      const u = j / seg, a = u * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a)
      const chine = s.chine || 0
      const sy = Math.sign(sa) * Math.pow(Math.abs(sa), 1 + chine * 0.85)
      const x = ca * s.rx
      let y = sy * (sa >= 0 ? s.ryTop : s.ryBot)
      if (sa < 0 && s.bellyFlat) y = lerp(y, Math.max(y, -s.ryBot * (1 - s.bellyFlat * 0.38)), s.bellyFlat)
      if (s.twinSplit > 0) {
        const valley = Math.exp(-(x * x) / (0.34 * s.rx * s.rx + 0.05))
        const barrel = Math.exp(-Math.pow(Math.abs(x) - s.rx * 0.52, 2) / (0.14 * s.rx * s.rx + 0.04))
        y *= 1 - s.twinSplit * 0.42 * valley + s.twinSplit * 0.14 * barrel
      }
      if (sa > 0.35 && s.spine) y += Math.pow(Math.max(0, sa - 0.35) / 0.65, 2.2) * s.spine
      pos.push(x, y + (s.yOff || 0), s.z)
      uv.push(u * 2, v)
    }
  }
  for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < seg; j++) {
    const a0 = i * stride + j, a1 = a0 + 1, b0 = a0 + stride, b1 = b0 + 1
    idx.push(a0, a1, b1, a0, b1, b0)
  }
  return geoOf(THREE, pos, uv, idx)
}

/** Крыло (стабилизатор, наплыв) из профиля: сечения [{ x, y, zLead, chord, thick }] от корня к концу; side ±1. */
export function loftWing(THREE, secs, side = 1, cs = 12) {
  const loop = cs * 2, stride = loop + 1, pos = [], uv = [], idx = []
  secs.forEach((s, i) => {
    const us = i / Math.max(1, secs.length - 1)
    for (let j = 0; j <= loop; j++) {
      const up = j <= cs, t = up ? j / cs : 1 - (j - cs) / cs
      const tc = 0.5 * (1 - Math.cos(t * Math.PI))
      const half = nacaThickness(tc) * s.thick, camber = Math.sin(tc * Math.PI) * s.thick * 0.08
      pos.push(s.x * side, s.y + (up ? half + camber : -half * 0.78 + camber), s.zLead + tc * s.chord)
      uv.push(us * 1.35, tc * 1.15)
    }
  })
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < loop; j++) {
    const a0 = i * stride + j, a1 = a0 + 1, b0 = a0 + stride, b1 = b0 + 1
    if (side === 1) idx.push(a0, a1, b1, a0, b1, b0); else idx.push(a0, b1, a1, a0, b0, b1)
  }
  const tip = (secs.length - 1) * stride, ts = secs[secs.length - 1], c = pos.length / 3
  pos.push(ts.x * side, ts.y, ts.zLead + ts.chord * 0.5); uv.push(1, 0.5)
  for (let j = 0; j < loop; j++) { if (side === 1) idx.push(c, tip + j, tip + j + 1); else idx.push(c, tip + j + 1, tip + j) }
  return geoOf(THREE, pos, uv, idx)
}

/** Киль: сечения [{ y, zLead, chord, thick }] снизу вверх. */
export function loftFin(THREE, secs, cs = 10) {
  const loop = cs * 2, stride = loop + 1, pos = [], uv = [], idx = []
  secs.forEach((s, i) => {
    const vh = i / Math.max(1, secs.length - 1)
    for (let j = 0; j <= loop; j++) {
      const right = j <= cs, t = right ? j / cs : 1 - (j - cs) / cs
      const tc = 0.5 * (1 - Math.cos(t * Math.PI)), half = nacaThickness(tc) * s.thick
      pos.push(right ? half : -half, s.y, s.zLead + tc * s.chord)
      uv.push(right ? 1 - tc : tc, vh)
    }
  })
  for (let i = 0; i < secs.length - 1; i++) for (let j = 0; j < loop; j++) {
    const a0 = i * stride + j, a1 = a0 + 1, b0 = a0 + stride, b1 = b0 + 1
    idx.push(a0, b1, a1, a0, b0, b1)
  }
  const top = (secs.length - 1) * stride, ts = secs[secs.length - 1], c = pos.length / 3
  pos.push(0, ts.y, ts.zLead + ts.chord * 0.5); uv.push(0.5, 1)
  for (let j = 0; j < loop; j++) idx.push(c, top + j + 1, top + j)
  return geoOf(THREE, pos, uv, idx)
}

/** Перепонка или пластина из треугольников по точкам [[x, y, z], …] веером от первой точки (двусторонняя). */
export function fan(THREE, pts) {
  const pos = [], uv = [], idx = []
  for (const p of pts) { pos.push(p[0], p[1], p[2]); uv.push(p[0] * 0.1, p[2] * 0.1) }
  for (let i = 1; i < pts.length - 1; i++) idx.push(0, i, i + 1)
  return geoOf(THREE, pos, uv, idx)
}

// ---------- огонь и пар ----------
/** Факел форсажа: конус с ромбами скачков, яркость uIntensity, время uTime. */
export function burnerMaterial(THREE, inner, outer) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 }, uInner: { value: new THREE.Color(inner) }, uOuter: { value: new THREE.Color(outer) } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uIntensity; uniform vec3 uInner; uniform vec3 uOuter; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float t = vUv.y;
        float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.45);
        float flick = 0.9 + 0.1 * sin(uTime * 68.0 + t * 32.0);
        float wave = sin(t * 28.0 - uTime * 20.0) * 0.5 + 0.5;
        float dia = pow(max(0.0, wave), 4.0) * (1.0 - t * 0.85) * smoothstep(0.0, 0.14, t);
        float core = pow(max(0.0, 1.0 - t), 1.55);
        float hot = smoothstep(0.28, 0.0, t);
        vec3 col = mix(uOuter, uInner, clamp(core * 0.92 + dia * 0.72, 0.0, 1.0));
        col += vec3(1.0, 0.94, 0.88) * (hot * 1.15 + dia * 0.95);
        col *= (0.95 + uIntensity * 0.88) * flick;
        float a = clamp((core * 0.85 + dia * 0.45) * edge * uIntensity, 0.0, 1.0);
        gl_FragColor = vec4(col, a);
      }`,
  })
}

/** Конус пара на околозвуковой скорости. */
export function vaporMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vD;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vD = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; uniform float uIntensity; varying vec2 vUv; varying vec3 vN; varying vec3 vD;
      void main(){
        if (uIntensity < 0.01) discard;
        float band = smoothstep(0.02, 0.34, vUv.y) * smoothstep(0.98, 0.56, vUv.y);
        float rim = 1.0 - abs(dot(normalize(vN), normalize(vD)));
        float edge = pow(max(0.0001, rim), 0.72) * 0.65 + 0.35;
        float wisp = 0.78 + 0.22 * sin(vUv.x * 38.0 + uTime * 18.0) * sin(vUv.y * 14.0 - uTime * 24.0);
        gl_FragColor = vec4(mix(vec3(0.86, 0.93, 0.99), vec3(0.98, 0.99, 1.0), band), clamp(band * edge * wisp * uIntensity * 0.52, 0.0, 0.62));
      }`,
  })
}

/**
 * Сопло: круглое с 16 лепестками или прямоугольное плоское; внутри горячее кольцо, сзади два конуса факела.
 * Возвращает { g, plumes: [Mesh], glow: Material }. Ось сопла вдоль +z (назад), начало у среза корпуса.
 */
export function nozzle(THREE, shape, r, M, burner, lo) {
  const g = new THREE.Group(), add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m }
  const glow = new THREE.MeshBasicMaterial({ color: 0xff7a28, toneMapped: false })
  if (shape === 'rect') {
    add(new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, r * 1.12, 1.25), M.metal), 0, 0, 0.25)
    for (const vy of [-1, 1]) { const p = add(new THREE.Mesh(new THREE.BoxGeometry(r * 1.66, 0.12, 0.95), M.metal), 0, vy * r * 0.47, 0.98); p.rotation.x = vy * 0.14 }
    for (const vx of [-1, 1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.11, r * 0.97, 1.05), M.dark), vx * r * 0.88, 0, 0.85)
    add(new THREE.Mesh(new THREE.BoxGeometry(r * 1.38, r * 0.6, 0.18), glow), 0, 0, 0.72)
  } else {
    const seg = lo ? 12 : 24
    const collar = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.06, r * 1.12, 0.65, seg), M.metal), 0, 0, -0.05); collar.rotation.x = Math.PI / 2
    if (!lo) add(new THREE.Mesh(new THREE.TorusGeometry(r * 1.04, 0.045, 6, 24), M.dark), 0, 0, 0.24)
    const fl = lo ? 16 : 64
    const pg = new THREE.CylinderGeometry(r * 0.84, r * 1.03, 1.32, fl, lo ? 1 : 3, true)
    const pp = pg.attributes.position
    for (let i = 0; i < pp.count; i++) {
      const x = pp.getX(i), z = pp.getZ(i), y = pp.getY(i), a = Math.atan2(z, x), rr = Math.hypot(x, z) + (lo ? 0 : Math.cos(a * 16) * 0.042 * (0.55 + (y + 0.66) * 0.4))
      pp.setX(i, Math.cos(a) * rr); pp.setZ(i, Math.sin(a) * rr)
    }
    pg.computeVertexNormals(); pg.rotateX(Math.PI / 2)
    add(new THREE.Mesh(pg, M.metal), 0, 0, 0.78)
    const inner = add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.86, 1.15, seg, 1, true), M.duct), 0, 0, 0.72); inner.rotation.x = Math.PI / 2
    add(new THREE.Mesh(new THREE.TorusGeometry(r * 0.52, 0.055, 6, 18), glow), 0, 0, 0.38)
    const hub = add(new THREE.Mesh(new THREE.ConeGeometry(r * 0.28, 0.55, 10), M.dark), 0, 0, 0.45); hub.rotation.x = Math.PI / 2
  }
  const pr = shape === 'rect' ? r * 0.75 : r * 0.86, plumes = []
  const pg1 = new THREE.ConeGeometry(pr, 8.4, lo ? 10 : 24, lo ? 2 : 6, true); pg1.rotateX(Math.PI / 2); pg1.translate(0, 0, 5.25)
  const pg2 = new THREE.ConeGeometry(pr * 0.58, 5.4, lo ? 8 : 20, lo ? 2 : 4, true); pg2.rotateX(Math.PI / 2); pg2.translate(0, 0, 3.75)
  for (const pgx of [pg1, pg2]) { const m = new THREE.Mesh(pgx, burner); m.renderOrder = 3; m.frustumCulled = false; g.add(m); plumes.push(m) }
  return { g, plumes, glow }
}

// ---------- краска ----------
export const CAMO_COLORS = {
  plain: ['#8d949c', '#7b828a', '#9fa6ae'],
  forest: ['#5a6b45', '#3e4a2e', '#2b3222'],
  desert: ['#c2a878', '#9c8358', '#7a6644'],
  sea: ['#5d7790', '#3f566c', '#8aa0b4'],
  snow: ['#e3e7eb', '#b8c2cc', '#8d99a6'],
  night: ['#2f343d', '#1d2128', '#454c5a'],
  stripes: ['#d7d2c6', '#2b2f36', '#b8b2a4'],
  splinter: ['#7d8a96', '#4e5a66', '#a9b3bc'],
}
function hexMul(hex, k) {
  const n = parseInt(hex.slice(1).length === 3 ? hex.slice(1).split('').map((c) => c + c).join('') : hex.slice(1), 16)
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)))
  return '#' + ((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')
}
/** Цвета окраски: основа и пятна (свой цвет: основа он, пятна темнее и светлее). */
export function paintColors(camo, color) {
  if (color) return [color, hexMul(color, 0.7), hexMul(color, 1.22)]
  return CAMO_COLORS[camo] || CAMO_COLORS.plain
}

const texCache = new Map()
/** Холсты краски: { map, bump, rough, metal }; общие на (camo, color, seed % 8, quality). Без document: null. */
export function skin(THREE, camo, color, seed, quality) {
  if (typeof document === 'undefined' || quality === 'low') return null
  const key = camo + '|' + (color || '') + '|' + (seed % 8) + '|' + quality
  if (texCache.has(key)) return texCache.get(key)
  const P = quality === 'high' ? 1024 : 512, S = 1024, r = rng(seed % 8 + 1)
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = P; const x = c.getContext('2d'); if (P !== S) x.scale(P / S, P / S); return [c, x] }
  const [ac, g] = mk(), [bc, b] = mk(), [rc, q] = mk(), [mc, m] = mk()
  const cols = paintColors(camo, color)
  g.fillStyle = cols[0]; g.fillRect(0, 0, S, S)
  b.fillStyle = '#808080'; b.fillRect(0, 0, S, S)
  q.fillStyle = '#6e6e6e'; q.fillRect(0, 0, S, S)
  m.fillStyle = 'rgb(58,58,58)'; m.fillRect(0, 0, S, S)
  // Камуфляж: пятна (лес, пустыня, море, снег), осколки (splinter), полосы, у гладких лёгкие тона.
  g.save()
  if (camo === 'stripes') {
    g.fillStyle = cols[1]
    for (let i = 0; i < 6; i++) { const y = r() * S, h = 26 + r() * 60; g.beginPath(); g.moveTo(-50, y); g.lineTo(S + 50, y + (r() - 0.5) * 300); g.lineTo(S + 50, y + h + (r() - 0.5) * 300); g.lineTo(-50, y + h); g.fill() }
  } else if (camo === 'splinter' || camo === 'night' || camo === 'plain') {
    for (let k = 1; k < cols.length; k++) {
      g.fillStyle = cols[k]; g.globalAlpha = camo === 'splinter' ? 0.8 : 0.4
      for (let i = 0; i < 6; i++) {
        const x = r() * S, y = r() * S, w = 200 + r() * 300, h = 160 + r() * 260
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + r() * 90); g.lineTo(x + w - r() * 120, y + h); g.lineTo(x + r() * 50, y + h - r() * 60); g.closePath(); g.fill()
      }
    }
  } else {
    for (let k = 1; k < cols.length; k++) {
      g.fillStyle = cols[k]; g.globalAlpha = 0.9
      for (let bI = 0; bI < 8; bI++) {
        const cx = r() * S, cy = r() * S, rad = 50 + r() * 90
        for (let p = 0; p < 8; p++) {
          const x = cx + (r() - 0.5) * rad * 2.2, y = cy + (r() - 0.5) * rad * 1.4, rr = rad * (0.45 + r() * 0.5), rot = r() * 3
          for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.ellipse(x + dx, y + dy, rr * 1.3, rr, rot, 0, Math.PI * 2); g.fill() }
        }
      }
    }
  }
  g.restore()
  // Разделка листов вразбежку, заклёпки по швам, тон и шероховатость по листам.
  const rows = 12, rowH = S / rows
  for (let rI = 0; rI < rows; rI++) {
    const y0 = Math.round(rI * rowH), ncol = 6 + ((rI * 5) % 4), cw = S / ncol, off = (rI % 2) * cw * 0.42
    for (let c = -1; c <= ncol; c++) {
      const x0 = Math.round(c * cw + off), pw = Math.round(cw), ph = Math.round(rowH)
      const h = ((rI * 73 + c * 139 + 17 + seed) & 31) - 15
      g.fillStyle = h > 0 ? `rgba(255,255,255,${h * 0.0028})` : `rgba(0,0,0,${-h * 0.0032})`; g.fillRect(x0 + 1, y0 + 1, pw - 2, ph - 2)
      const rv = 78 + ((rI * 29 + c * 53 + 11) % 58); q.fillStyle = `rgb(${rv},${rv},${rv})`; q.fillRect(x0 + 1, y0 + 1, pw - 2, ph - 2)
      const mv = (rI * 41 + c * 67) % 11 === 0 ? 148 : 54 + ((rI * 19 + c * 31) % 24); m.fillStyle = `rgb(${mv},${mv},${mv})`; m.fillRect(x0 + 2, y0 + 2, pw - 4, ph - 4)
      m.strokeStyle = 'rgb(198,198,198)'; m.lineWidth = 1.6; m.strokeRect(x0 + 1, y0 + 1, pw - 2, ph - 2)
      g.strokeStyle = 'rgba(12,16,22,0.34)'; g.lineWidth = 2; g.strokeRect(x0 + 0.5, y0 + 0.5, pw, ph)
      b.strokeStyle = '#363636'; b.lineWidth = 2; b.strokeRect(x0 + 0.5, y0 + 0.5, pw, ph)
      g.fillStyle = 'rgba(18,22,28,0.32)'; b.fillStyle = '#a4a4a4'; m.fillStyle = 'rgb(220,220,220)'
      for (let rx = x0 + 8; rx < x0 + pw - 6; rx += 14) for (const x of [g, b, m]) x.fillRect(rx, y0 + 4, 1.8, 1.8)
      for (let ry = y0 + 10; ry < y0 + ph - 6; ry += 14) for (const x of [g, b, m]) x.fillRect(x0 + 4, ry, 1.8, 1.8)
    }
  }
  // Лючки с потёками копоти и гидравлики по потоку.
  for (let i = 0; i < 30; i++) {
    const hx = ((i * 193 + 47 + seed * 31) % (S - 90)) + 28, hy = ((i * 271 + 83 + seed * 17) % (S - 90)) + 28, hw = 26 + (i % 4) * 14, hh = 20 + (i % 3) * 12
    g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(hx, hy, hw, hh)
    g.strokeStyle = 'rgba(14,18,24,0.5)'; g.lineWidth = 1.6; g.strokeRect(hx, hy, hw, hh)
    b.strokeStyle = '#383838'; b.strokeRect(hx, hy, hw, hh)
    m.fillStyle = i % 3 === 0 ? 'rgb(212,212,212)' : 'rgb(165,165,165)'; m.fillRect(hx, hy, hw, hh)
    const sl = 44 + (i % 5) * 18, gr = g.createLinearGradient(hx, hy + hh, hx, hy + hh + sl)
    gr.addColorStop(0, 'rgba(14,16,20,0.24)'); gr.addColorStop(1, 'rgba(14,16,20,0)')
    g.fillStyle = gr; g.fillRect(hx + 3, hy + hh, hw - 6, sl)
  }
  // Мелкий шум.
  const img = g.getImageData(0, 0, P, P), d = img.data
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n }
  g.putImageData(img, 0, 0)
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t }
  const out = { map: tex(ac, true), bump: tex(bc), rough: tex(rc), metal: tex(mc) }
  texCache.set(key, out)
  return out
}

// ---------- материалы по стилю ----------
let ramp = null
function toonRamp(THREE) {
  if (ramp) return ramp
  ramp = new THREE.DataTexture(new Uint8Array([70, 170, 255]), 3, 1, THREE.RedFormat)
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter
  ramp.needsUpdate = true
  return ramp
}
/**
 * Набор материалов машины: hull (краска), dark (тёмные детали), metal (сопла, стойки), duct (воздухозаборник),
 * glass (фонарь), accent (цвет стороны), tire, light(color) (светящаяся точка). style: real | toon | lowpoly | …
 */
export function materials(THREE, o) {
  const style = o.style || 'real', flat = !['real', 'toon', 'anime', 'clay', 'neon'].includes(style)
  const cols = paintColors(o.camo, o.color)
  const tx = style === 'real' ? skin(THREE, o.camo, o.color, o.seed, o.quality) : null
  const list = []
  const keep = (m) => { list.push(m); return m }
  function solid(color, k = {}) {
    if (style === 'toon' || style === 'anime') return keep(new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(THREE) }))
    if (style === 'neon') return keep(new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, emissive: color, emissiveIntensity: k.glow ?? 0.18 }))
    if (style === 'clay') return keep(new THREE.MeshStandardMaterial({ color, roughness: 0.94, metalness: 0 }))
    if (flat) return keep(new THREE.MeshStandardMaterial({ color, roughness: k.rough ?? 0.7, metalness: Math.min(0.3, k.metal ?? 0.2), flatShading: true }))
    return keep(new THREE.MeshStandardMaterial({ color, roughness: k.rough ?? 0.5, metalness: k.metal ?? 0.4 }))
  }
  let hull
  if (tx) {
    hull = keep(new THREE.MeshStandardMaterial({ map: tx.map, bumpMap: tx.bump, bumpScale: 0.045, roughnessMap: tx.rough, roughness: 0.42, metalnessMap: tx.metal, metalness: 0.85, envMapIntensity: 1.3 }))
    hull.map.repeat.set(1, 1)
  } else hull = solid(cols[0], { rough: 0.45, metal: 0.45 })
  const accent = o.accent || cols[1]
  return {
    list, cols, flat,
    hull,
    hull2: solid(cols[1], { rough: 0.55, metal: 0.35 }),
    belly: solid(cols[2] || cols[0], { rough: 0.5, metal: 0.35 }),
    dark: solid('#2a3038', { rough: 0.5, metal: 0.6 }),
    metal: solid('#9aa0a8', { rough: 0.26, metal: 0.92 }),
    duct: keep(new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.92, metalness: 0.2, side: THREE.DoubleSide })),
    glass: keep(style === 'real'
      ? new THREE.MeshPhysicalMaterial({ color: 0x1a2a38, metalness: 0.2, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.74 })
      : new THREE.MeshStandardMaterial({ color: style === 'neon' ? '#38e0ff' : '#2a4a66', roughness: 0.15, metalness: 0.3, emissive: style === 'neon' ? '#38e0ff' : '#000000', emissiveIntensity: 0.4, flatShading: flat })),
    accent: solid(accent, { rough: 0.4, metal: 0.3, glow: 0.6 }),
    tire: solid('#16181d', { rough: 0.9, metal: 0 }),
    white: solid('#e8edf2', { rough: 0.3, metal: 0.25 }),
    light(color) { return keep(new THREE.MeshBasicMaterial({ color, toneMapped: false })) },
    solid,
  }
}
