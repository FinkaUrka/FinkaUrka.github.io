/*
 * look3d-car.js: кирпичики кузницы из первой пробы «машины кодом» (Дима 28.11.2026): лофт по сечениям (F.loft) и колесо
 * (F.wheel). Сами машины кузницы теперь запечённые модели golem-cars@1 (look3d-cars.js, по мотивам slop-newyork).
 */

export const T = (tab, z) => { // линейная интерполяция таблицы [[z, v], ...]
  if (z <= tab[0][0]) return tab[0][1]
  for (let i = 1; i < tab.length; i++) if (z <= tab[i][0]) { const [z0, v0] = tab[i - 1], [z1, v1] = tab[i], k = (z - z0) / (z1 - z0); return v0 + (v1 - v0) * (k * k * (3 - 2 * k)) }
  return tab[tab.length - 1][1]
}

/**
 * Лофт: вдоль z сечения sec(z) → { cy, hh, hw, tumble }, кольцо из RING точек (суперэллипс, борта сужаются кверху).
 * mat(zc, sinT, cosT) → номер материала грани (группы). u = доля длины, v = доля обхода кольца.
 */
export function loft(THREE, z0, z1, NZ, RING, sec, mat, n = 4) {
  const pos = [], uv = [], ringAt = []
  for (let i = 0; i <= NZ; i++) {
    const z = z0 + (z1 - z0) * i / NZ, s = sec(z), base = pos.length / 3
    ringAt.push(base)
    for (let k = 0; k < RING; k++) {
      const th = k / RING * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th)
      const xe = Math.sign(c) * Math.pow(Math.abs(c), 2 / n), ye = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / n)
      const tum = 1 - (s.tumble || 0) * Math.max(0, ye)
      pos.push(xe * s.hw * tum, s.cy + ye * s.hh, z)
      uv.push((z - z0) / (z1 - z0), k / RING)
    }
  }
  const groups = new Map()
  for (let i = 0; i < NZ; i++) for (let k = 0; k < RING; k++) {
    const a = ringAt[i] + k, b = ringAt[i] + (k + 1) % RING, c = ringAt[i + 1] + k, d = ringAt[i + 1] + (k + 1) % RING
    const th = (k + 0.5) / RING * Math.PI * 2, zc = z0 + (z1 - z0) * (i + 0.5) / NZ
    const m = mat(zc, Math.sin(th), Math.cos(th))
    if (!groups.has(m)) groups.set(m, [])
    // Обход против часовой при взгляде снаружи: нормаль наружу (b−a вдоль кольца, c−a вдоль длины).
    groups.get(m).push(a, b, c, b, d, c)
  }
  // Торцы: веер к центру сечения.
  for (const [i, flip] of [[0, true], [NZ, false]]) {
    const ci = pos.length / 3, z = z0 + (z1 - z0) * i / NZ, s = sec(z)
    pos.push(0, s.cy, z); uv.push(i / NZ, 0.5)
    const m = mat(z, 0, 1)
    if (!groups.has(m)) groups.set(m, [])
    for (let k = 0; k < RING; k++) { const a = ringAt[i] + k, b = ringAt[i] + (k + 1) % RING; groups.get(m).push(...(flip ? [ci, b, a] : [ci, a, b])) }
  }
  const index = [], g = new THREE.BufferGeometry()
  for (const [m, list] of [...groups.entries()].sort((x, y) => x[0] - y[0])) { g.addGroup(index.length, list.length, m); index.push(...list) }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

/** Колесо: шина (тор по профилю), диск со спицами, тормозной диск, суппорт. Ось — X. */
export function wheel(THREE, R, w, sport, mats) {
  const g = new THREE.Group()
  const prof = []
  for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i / 12 * Math.PI; prof.push(new THREE.Vector2(R - 0.07 + Math.cos(a) * 0.07, Math.sin(a) * w * 0.5)) }
  prof.unshift(new THREE.Vector2(R * 0.66, -w * 0.46)); prof.push(new THREE.Vector2(R * 0.66, w * 0.46))
  const tire = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), mats.tire); tire.rotation.z = Math.PI / 2; g.add(tire)
  const spin = new THREE.Group(); g.add(spin)
  const dish = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.66, R * 0.66, 0.04, 28), mats.rimDark); dish.rotation.z = Math.PI / 2; dish.position.x = -w * 0.18; spin.add(dish)
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R * 0.66, 0.018, 8, 32), mats.rim); lip.rotation.y = Math.PI / 2; lip.position.x = w * 0.38; spin.add(lip)
  const n = sport ? 10 : 5
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, s = new THREE.Mesh(new THREE.BoxGeometry(0.035, sport ? 0.035 : 0.07, R * 0.58), mats.rim)
    s.position.set(w * 0.3, Math.sin(a) * R * 0.33, Math.cos(a) * R * 0.33); s.rotation.x = -a; spin.add(s)
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.12, R * 0.14, 0.06, 14), mats.rim); hub.rotation.z = Math.PI / 2; hub.position.x = w * 0.36; spin.add(hub)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.03, 24), mats.disc); disc.rotation.z = Math.PI / 2; g.add(disc)
  const cal = new THREE.Mesh(new THREE.BoxGeometry(0.07, R * 0.36, R * 0.26), sport ? mats.caliper : mats.rimDark); cal.position.set(0.02, R * 0.32, -R * 0.24); g.add(cal)
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
  return { g, spin, tire }
}
