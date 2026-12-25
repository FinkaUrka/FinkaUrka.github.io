/*
 * genre-fight-gear.js: шлемы, шапки, маски и оружие бойцов файтинга в 3D. Часть моделей из набора (мечи, топоры,
 * луки, щиты), остальное строится кодом: катана, посох, шлемы, кабуто, корона, тюрбан, шляпы.
 * Головные уборы в метрах позы «руки в стороны»: макушка 1.81, глаза 1.69, лицо по +Z.
 *
 *   headgear(ctx, 'helm')            // ctx: { THREE, F: makeFabrics, c: цвета, put(bone, mesh), shell(spec, mat) }
 *   weaponOf(ctx, 'katana')          // { mesh, len, two, wide }: рукоять в нуле, клинок вверх по Y
 */
export const OUTFITS = ['gi', 'boxer', 'street', 'ninja', 'samurai', 'knight', 'viking', 'ranger', 'peasant', 'mage', 'monk', 'royal', 'sultan', 'pirate', 'soldier', 'cyber', 'robot', 'hero', 'beast']
export const HEADS = ['none', 'helm', 'horned', 'kabuto', 'ninja', 'hood', 'wizard', 'crown', 'turban', 'tricorne', 'cap', 'visor', 'mask', 'straw', 'headband', 'horns', 'soldier', 'robot', 'circlet', 'oni']
export const WEAPONS = ['none', 'sword', 'greatsword', 'sabre', 'katana', 'dagger', 'axe', 'battleaxe', 'hatchet', 'hammer', 'mace', 'spear', 'scythe', 'bow', 'staff', 'energy', 'bat', 'claws']
export const SHIELDS = ['none', 'shield', 'roundshield']
const MODEL = { sword: 'sword', greatsword: 'greatsword', sabre: 'broadsword', dagger: 'dagger', axe: 'axe', battleaxe: 'battleaxe', hatchet: 'hatchet', hammer: 'hammer', mace: 'mace', spear: 'spear', scythe: 'scythe', bow: 'bow', shield: 'shield', roundshield: 'roundshield' }
const TWO = { greatsword: 0.17, battleaxe: -0.3, hammer: -0.22, spear: -0.3, scythe: -0.3, staff: -0.34, katana: -0.11 }
const SCALE = { sword: 0.86, greatsword: 0.86, sabre: 0.92, axe: 0.92, battleaxe: 0.9, hammer: 0.9, mace: 0.95, spear: 0.84, scythe: 0.86, dagger: 1.1, bow: 1.05 }

export function headgear(ctx, kind) {
  const { THREE: T, F, c } = ctx, V = (x, y) => new T.Vector2(x, y), head = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); ctx.put('Head', o); return o }
  // Тело вращения вокруг головы: профиль [радиус, высота], вытянуто к лицу.
  const turn = (pts, m, sz = 1.2, from = 0, len = 6.2832) => { const o = head(new T.LatheGeometry(pts.map((p) => V(p[0], p[1])), 40, from, len), m, 0, 0, -0.018); o.scale.set(1, 1, sz); return o }
  const tube = (pts, r, m, tip) => {
    const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 18, r, 10), P = g.attributes.position, C = pts.map((p) => new T.Vector3(...p)), v = new T.Vector3(), q = new T.Vector3(), curve = new T.CatmullRomCurve3(C)
    if (tip) for (let i = 0; i < P.count; i++) { const u = Math.floor(i / 11) / 18; curve.getPointAt(u, q); v.fromBufferAttribute(P, i).sub(q).multiplyScalar(1 - u * 0.94).add(q); P.setXYZ(i, v.x, v.y, v.z) }
    g.computeVertexNormals()
    return head(g, m)
  }
  const metal = F.mat('plate', c.metal), gold = F.mat('plate', '#e0b040', { roughness: 0.3 }), acc = F.mat('cloth', c.accent), dark = F.mat('flat', '#0b0b10', { roughness: 0.9 }), bone = F.mat('flat', '#e9dfc8', { roughness: 0.5 })
  const band = (y, h, m, r = 0.101) => turn([[r, y], [r + 0.006, y + h / 2], [r, y + h]], m)
  switch (kind) {
    case 'helm': {
      turn([[0.001, 1.865], [0.05, 1.85], [0.09, 1.805], [0.108, 1.74], [0.112, 1.66], [0.106, 1.58], [0.088, 1.535], [0.094, 1.528]], metal)
      const slit = head(new T.BoxGeometry(0.15, 0.011, 0.05), dark, 0, 1.692, 0.1); slit.rotation.x = 0.04
      head(new T.BoxGeometry(0.016, 0.26, 0.016), gold, 0, 1.68, 0.117).rotation.x = -0.02
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) head(new T.BoxGeometry(0.006, 0.032, 0.02), dark, s * (0.03 + i * 0.014), 1.61, 0.107 - i * 0.008)
      tube([[0, 1.86, 0.03], [0, 1.95, -0.02], [0, 1.95, -0.12], [0, 1.84, -0.2], [0, 1.7, -0.22]], 0.034, acc, true)
      break
    }
    case 'horned': {
      turn([[0.001, 1.85], [0.05, 1.838], [0.088, 1.8], [0.103, 1.75], [0.106, 1.715]], metal); band(1.706, 0.028, F.mat('leather', c.leather), 0.104)
      head(new T.BoxGeometry(0.02, 0.085, 0.014), metal, 0, 1.69, 0.112)
      for (const s of [-1, 1]) tube([[s * 0.09, 1.765, -0.01], [s * 0.155, 1.79, 0], [s * 0.185, 1.86, 0.02], [s * 0.165, 1.935, 0.05]], 0.026, bone, true)
      break
    }
    case 'kabuto': {
      const lac = F.mat('scales', c.main)
      turn([[0.001, 1.86], [0.05, 1.848], [0.092, 1.808], [0.112, 1.75], [0.116, 1.725]], metal)
      turn([[0.112, 1.735], [0.145, 1.69], [0.178, 1.625], [0.172, 1.618]], lac, 1.1, 0.95, 4.38)
      const peak = head(new T.CylinderGeometry(0.112, 0.15, 0.012, 24, 1, false, -0.9, 1.8), metal, 0, 1.728, 0.0); peak.scale.z = 1.15
      for (const s of [-1, 1]) tube([[s * 0.008, 1.765, 0.118], [s * 0.06, 1.82, 0.125], [s * 0.105, 1.9, 0.115], [s * 0.115, 1.98, 0.1]], 0.012, gold, true)
      head(new T.SphereGeometry(0.02, 12, 8), gold, 0, 1.772, 0.122)
      ctx.shell({ id: 'menpo', trunk: [1.555, 1.662], keep: (x, y, z) => z - 0.02, thick: 0.014, smooth: 3 }, F.mat('plate', c.dark))
      break
    }
    case 'ninja': ctx.shell({ id: 'nhood', trunk: [1.49, 1.95], face: [1.662, 1.712, 0.072], thick: 0.013, smooth: 5 }, F.mat('cloth', c.main)); band(1.728, 0.03, acc, 0.1); head(new T.BoxGeometry(0.075, 0.028, 0.006), metal, 0, 1.745, 0.108); ctx.tail('Head', [0.02, 1.74, -0.125], 0.4, 0.018, acc); break
    case 'hood': ctx.pack('ranger_hood', c.main); break
    case 'wizard': {
      const m = F.mat('cloth', c.main)
      turn([[0.095, 1.742], [0.17, 1.735], [0.245, 1.722], [0.235, 1.738], [0.12, 1.765], [0.098, 1.78], [0.075, 1.87], [0.048, 1.97], [0.022, 2.06], [0.001, 2.1]], m, 1.05); band(1.76, 0.035, acc, 0.104); head(new T.BoxGeometry(0.04, 0.036, 0.01), gold, 0, 1.778, 0.112)
      break
    }
    case 'crown': {
      turn([[0.094, 1.745], [0.1, 1.745], [0.102, 1.79], [0.096, 1.79]], gold)
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, s = head(new T.ConeGeometry(0.018, i % 2 ? 0.045 : 0.07, 6), gold, Math.sin(a) * 0.099, 1.79 + (i % 2 ? 0.018 : 0.03), Math.cos(a) * 0.117 - 0.018); s.rotation.set(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12); if (!(i % 2)) head(new T.SphereGeometry(0.009, 8, 6), F.mat('flat', c.accent, { roughness: 0.15 }), Math.sin(a) * 0.103, 1.768, Math.cos(a) * 0.123 - 0.018) }
      break
    }
    case 'turban': {
      const m = F.mat('cloth', c.accent), n = F.mat('cloth', c.main)
      for (let i = 0; i < 5; i++) { const t = head(new T.TorusGeometry(0.094 - i * 0.012, 0.03, 12, 32), i % 2 ? n : m, 0, 1.755 + i * 0.026, -0.018); t.rotation.set(Math.PI / 2 + (i % 2 ? 0.16 : -0.12), 0, 0); t.scale.y = 1.14 }
      head(new T.SphereGeometry(0.05, 16, 10), m, 0, 1.87, -0.02); head(new T.OctahedronGeometry(0.022), F.mat('flat', '#3be0c0', { roughness: 0.1 }), 0, 1.795, 0.128)
      break
    }
    case 'tricorne': {
      const m = F.mat('leather', c.dark), g = new T.LatheGeometry([V(0.001, 1.868), V(0.07, 1.855), V(0.096, 1.79), V(0.1, 1.755), V(0.16, 1.755), V(0.205, 1.765)], 48), P = g.attributes.position
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z); if (r > 0.11) { const k = (r - 0.1) / 0.1, f = Math.max(0, -Math.cos(a * 3)); P.setY(i, P.getY(i) + f * k * 0.09); P.setX(i, x * (1 - f * k * 0.3)); P.setZ(i, z * (1 - f * k * 0.3)) } }
      g.computeVertexNormals(); head(g, m, 0, 0, -0.018); band(1.762, 0.02, gold, 0.101)
      break
    }
    case 'cap': { const m = F.mat('cloth', c.accent); turn([[0.001, 1.845], [0.05, 1.836], [0.088, 1.8], [0.102, 1.745], [0.1, 1.73]], m); const b = head(new T.CylinderGeometry(0.1, 0.1, 0.008, 24, 1, false, -0.95, 1.9), m, 0, 1.742, 0.05); b.scale.z = 1.35; b.rotation.x = 0.16; break }
    case 'visor': { const g = F.mat('glow', c.accent); turn([[0.1, 1.672], [0.107, 1.69], [0.1, 1.712]], g, 1.17, -1.15, 2.3); for (const s of [-1, 1]) head(new T.CylinderGeometry(0.028, 0.028, 0.02, 16), F.mat('plate', c.dark), s * 0.093, 1.685, -0.015).rotation.z = Math.PI / 2; break }
    case 'mask': ctx.shell({ id: 'mask', trunk: [1.655, 1.725], keep: (x, y, z) => Math.max(0.018 - Math.hypot((Math.abs(x) - 0.033) * 0.7, (y - 1.688) * 1.2), -1) > 0 ? -0.01 : z - 0.02, thick: 0.006, smooth: 1, rim: 0.004 }, acc); break
    case 'straw': { const m = F.mat('cloth', '#d9b26a'); turn([[0.001, 1.9], [0.1, 1.84], [0.22, 1.755], [0.275, 1.71], [0.27, 1.705], [0.1, 1.82]], m, 1.0); break }
    case 'headband': band(1.722, 0.034, acc, 0.099); ctx.tail('Head', [0.02, 1.735, -0.125], 0.34, 0.016, acc); ctx.tail('Head', [-0.02, 1.735, -0.125], 0.28, 0.016, acc); break
    case 'horns': for (const s of [-1, 1]) tube([[s * 0.055, 1.78, 0.04], [s * 0.1, 1.85, 0.03], [s * 0.13, 1.91, -0.03], [s * 0.11, 1.97, -0.09]], 0.022, F.mat('flat', '#2a2024', { roughness: 0.4 }), true); break
    case 'soldier': turn([[0.001, 1.855], [0.06, 1.842], [0.104, 1.8], [0.12, 1.74], [0.123, 1.7], [0.116, 1.698]], F.mat('leather', c.main)); band(1.71, 0.018, F.mat('leather', c.dark), 0.122); break
    case 'robot': {
      turn([[0.001, 1.85], [0.07, 1.842], [0.1, 1.8], [0.108, 1.72], [0.1, 1.62], [0.075, 1.55], [0.06, 1.53]], F.mat('plate', c.main, { roughness: 0.3 })); turn([[0.102, 1.665], [0.114, 1.685], [0.102, 1.71]], F.mat('glow', c.accent), 1.17, -1.05, 2.1)
      for (const s of [-1, 1]) { head(new T.CylinderGeometry(0.034, 0.034, 0.03, 18), F.mat('plate', c.dark), s * 0.108, 1.69, -0.015).rotation.z = Math.PI / 2; head(new T.CylinderGeometry(0.004, 0.006, 0.16, 6), metal, s * 0.12, 1.77, -0.03) }
      break
    }
    case 'circlet': band(1.738, 0.014, gold, 0.0985); head(new T.OctahedronGeometry(0.016), F.mat('flat', c.accent, { roughness: 0.1 }), 0, 1.745, 0.107); break
    case 'oni': {
      ctx.shell({ id: 'oni', trunk: [1.565, 1.74], keep: (x, y, z) => Math.min(z - 0.01, Math.hypot((Math.abs(x) - 0.032) * 0.8, (y - 1.69) * 1.6) - 0.014), thick: 0.016, smooth: 2 }, F.mat('flat', c.accent, { roughness: 0.35 }))
      for (const s of [-1, 1]) { tube([[s * 0.04, 1.735, 0.095], [s * 0.055, 1.79, 0.115], [s * 0.05, 1.84, 0.12]], 0.013, bone, true); const f = head(new T.ConeGeometry(0.008, 0.035, 6), bone, s * 0.022, 1.61, 0.112); if (s) f.rotation.x = 0.2 }
      break
    }
  }
}
// Что закрывает причёску: под шлемом волос не видно.
export const COVERS_HAIR = { helm: 1, kabuto: 1, ninja: 1, hood: 1, turban: 1, robot: 1, soldier: 1, horned: 1, wizard: 1, tricorne: 1, cap: 1, straw: 1 }
export const COVERS_FACE = { helm: 1, robot: 1 }

// Красное лезвие двуручника из набора: в сталь, чтобы подходило любому бойцу.
const steels = new Map()
function steel(g) {
  if (steels.has(g)) return steels.get(g)
  const n = g.clone(), c = n.attributes.color
  for (let i = 0; i < c.count; i++) if (c.getX(i) > c.getZ(i) * 1.6) { const v = c.getX(i) > 0.65 ? 0.8 : 0.66; c.setXYZW(i, v, v * 1.02, v * 1.06, 1) }
  steels.set(g, n)
  return n
}

export function weaponOf(ctx, kind) {
  const { THREE: T, F, c, people } = ctx, g = new T.Group(), add = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o }
  if (!kind || kind === 'none') return null
  const metal = F.mat('plate', '#dfe5ee', { roughness: 0.22, metalness: 0.85 }), gold = F.mat('plate', '#d8a838', { roughness: 0.35 }), wrap = F.mat('leather', c.dark)
  let len = 0.9
  if (kind === 'katana') {
    const s = new T.Shape(); s.moveTo(-0.016, 0.02); s.quadraticCurveTo(-0.012, 0.45, 0.03, 0.82); s.lineTo(0.05, 0.86); s.quadraticCurveTo(0.018, 0.45, 0.016, 0.02)
    add(new T.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1, curveSegments: 14 }), metal, 0, 0.06, -0.003)
    add(new T.CylinderGeometry(0.045, 0.045, 0.01, 20), gold, 0, 0.075, 0); add(new T.CylinderGeometry(0.0155, 0.0165, 0.25, 10), wrap, 0, -0.05, 0)
    for (let i = 0; i < 6; i++) { const d = add(new T.TorusGeometry(0.017, 0.0035, 5, 12), F.mat('cloth', c.accent), 0, 0.045 - i * 0.037, 0); d.rotation.x = 1.57 + (i % 2 ? 0.3 : -0.3) }
    len = 0.92
  } else if (kind === 'staff') {
    add(new T.CylinderGeometry(0.014, 0.018, 1.7, 10), F.mat('leather', '#6b4526'), 0, 0.2, 0)
    const orb = add(new T.IcosahedronGeometry(0.062, 2), F.mat('glow', c.accent), 0, 1.13, 0); orb.userData.glow = true
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832, t = add(new T.TorusGeometry(0.085, 0.009, 6, 18, 3.4), gold, 0, 1.11, 0); t.rotation.set(0, a, -0.15) }
    for (const y of [1.02, 0.95, -0.2]) add(new T.CylinderGeometry(0.022, 0.022, 0.02, 12), gold, 0, y, 0)
    len = 1.2
  } else if (kind === 'energy') {
    add(new T.CylinderGeometry(0.019, 0.021, 0.24, 14), F.mat('plate', '#3a3f48'), 0, -0.02, 0)
    const b = add(new T.CapsuleGeometry(0.017, 0.82, 4, 10), F.mat('flat', '#ffffff', { emissive: c.accent, emissiveIntensity: 1.6, roughness: 1 }), 0, 0.53, 0); b.userData.glow = true
    const halo = add(new T.CapsuleGeometry(0.036, 0.82, 4, 12), new T.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false }), 0, 0.53, 0); halo.userData.glow = true
    len = 0.96
  } else if (kind === 'bat') {
    add(new T.LatheGeometry([[0.001, -0.14], [0.022, -0.135], [0.016, -0.11], [0.015, 0.15], [0.033, 0.45], [0.036, 0.62], [0.02, 0.66], [0.001, 0.665]].map((p) => new T.Vector2(p[0], p[1])), 16), F.mat('leather', '#a8713c'))
    len = 0.66
  } else if (kind === 'claws') {
    for (let i = -1; i <= 1; i++) { const s = new T.Shape(); s.moveTo(-0.01, 0); s.quadraticCurveTo(0.02, 0.16, -0.015, 0.32); s.quadraticCurveTo(-0.02, 0.14, -0.022, 0); add(new T.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), metal, 0.01, 0.06, i * 0.028) }
    add(new T.BoxGeometry(0.03, 0.03, 0.09), F.mat('leather', c.dark), 0, 0.06, 0)
    len = 0.38
  } else {
    const list = people.geo('w_' + MODEL[kind])
    if (!list.length) return null
    const m = F.vertex()
    for (const e of list) add(kind === 'greatsword' ? steel(e.geo) : e.geo, m)
    list[0].geo.computeBoundingBox()
    len = list[0].geo.boundingBox.max.y
  }
  const k = SCALE[kind] || 1
  g.scale.setScalar(k)
  g.traverse((o) => { if (o.isMesh) o.castShadow = true })
  return { mesh: g, kind, len: len * k, two: TWO[kind] === undefined ? null : TWO[kind] * k, bow: kind === 'bow', round: kind === 'staff' || kind === 'energy' || kind === 'bat' }
}
