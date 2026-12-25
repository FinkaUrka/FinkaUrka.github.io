/*
 * look3d-shatter.js: предмет бьётся на настоящие куски по месту удара (приём ConvexObjectBreaker из примера three
 * physics_ammo_break: выпуклая форма режется плоскостями через точку удара, у каждого куска своя внутренняя грань).
 * Куски летят от удара, отскакивают от уровня (L.solid.ball, look3d-collide.js) или от пола и тают; свежий скол
 * своим цветом (светлая древесина, тёмный металл, белая кромка стекла). Ammo не нужен.
 *
 *   const Sh = makeShatter(L, J)                  // L.juice.shatter зовёт его сам (look3d-juice.js)
 *   Sh.shatter(what, at, o) -> число кусков
 *     what: Object3D (берётся его коробка; o.shape 'cyl' — цилиндр по коробке) или описание
 *           { shape: 'box' | 'cyl' | 'pane', size: [w, h, d], at: [x, y, z] (середина низа), rot (вокруг y), color }
 *     at: точка удара (Vector3, [x, y, z]); без неё — середина предмета
 *     o: { dir (куда летел снаряд), kind: 'wood' | 'metal' | 'glass' | 'stone' | 'clay' | 'plastic', color, inner,
 *          power (0,5..2: сила разлёта), pieces (до скольких), hide (спрятать предмет, по умолчанию да), sound }
 *   Sh.warm(), Sh.update(dt), Sh.live (кусков в полёте), Sh.ready (аддон загружен)
 * Пределы: кусков от одного удара ПК 12, телефон 6; в полёте сразу ПК 48, телефон 16 (старые уходят первыми).
 * Без аддона (файла нет на сервере) и с ?gbreak=0 в адресе: обломки look3d-boom.js (J.debris), как раньше.
 */
import * as THREE from 'three'
import { styleMaterial } from './look3d-parts.js'

// Аддоны three: строки в import() постоянные, чтобы сборщик (Играть.html) их нашёл.
let modsP = null
export function loadBreaker() {
  return (modsP ??= import('three/addons/misc/ConvexObjectBreaker.js')
    .catch(() => import(new URL('../three@0.170.0/examples/jsm/misc/ConvexObjectBreaker.js', import.meta.url).href))
    .then((m) => (m && m.ConvexObjectBreaker ? m : null)).catch(() => null))
}
export const breakOn = () => !(typeof location !== 'undefined' && /[?&]gbreak=0\b/.test(location.search || ''))

export const SHATTER = { high: { per: 12, live: 48 }, mid: { per: 9, live: 32 }, low: { per: 6, live: 16 } }
// Материал: цвет скола (доля к белому, + светлее, − темнее), звук, упругость, разлёт, жизнь кусков, сколько резов.
export const KIND = {
  wood: { inner: 0.4, sound: 'hit_wood', bounce: 0.3, speed: 4.5, life: 3.2, cuts: [2, 1] },
  metal: { inner: -0.45, sound: 'hit_metal', bounce: 0.35, speed: 5.5, life: 3.2, cuts: [2, 1] },
  glass: { inner: 0.7, sound: 'glass', bounce: 0.25, speed: 3.6, life: 2.2, cuts: [3, 2], color: '#bfe3f2', opacity: 0.55 },
  stone: { inner: 0.25, sound: 'hit_stone', bounce: 0.2, speed: 3.8, life: 3.6, cuts: [2, 1] },
  clay: { inner: 0.3, sound: 'hit_stone', bounce: 0.2, speed: 4, life: 3, cuts: [2, 2] },
  plastic: { inner: 0.2, sound: 'hit_wood', bounce: 0.45, speed: 4.5, life: 3, cuts: [2, 1] },
}

export function makeShatter(L, J) {
  const T = L.THREE || THREE, G = globalThis.Golem
  const tier = SHATTER[L.quality] || SHATTER.high
  const mix = (G && G.looks && G.looks.mix) || ((a, b, k) => '#' + new T.Color(a).lerp(new T.Color(b), k).getHexString())
  const low = L.quality === 'low'
  let B = null, mods = null
  const start = () => (breakOn() ? loadBreaker().then((m) => { mods = m; if (m) B = new m.ConvexObjectBreaker(0.05, 0.0001) }) : Promise.resolve())
  const loading = start()
  const live = []
  const mats = {}
  function matOf(kind) {
    if (mats[kind]) return mats[kind]
    const K = KIND[kind] || KIND.wood
    let m
    if (kind === 'glass') m = new T.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: K.opacity, depthWrite: false, side: T.DoubleSide })
    else m = styleMaterial(L.look || {}, null)
    return (mats[kind] = m)
  }
  const v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), box3 = new T.Box3(), q = new T.Quaternion(), ax = new T.Vector3()
  const vec = (a, out) => (a && a.isVector3 ? out.copy(a) : Array.isArray(a) ? out.set(+a[0] || 0, +a[1] || 0, +a[2] || 0) : a && a.isObject3D ? a.getWorldPosition(out) : null)
  const SND = () => (G && G.sound) || null

  // Описание формы: размеры, середина низа, поворот, цвет.
  function describe(what, o) {
    if (what && what.isObject3D) {
      // Коробка предмета по осям мира (бочки, ящики, витрины стоят ровно).
      what.updateWorldMatrix(true, true)
      box3.setFromObject(what)
      const size = box3.getSize(v1), c = box3.getCenter(v2)
      let color = o.color
      if (!color) what.traverse((m) => { if (!color && m.isMesh && m.material && m.material.color && !m.userData.hull) color = '#' + m.material.color.getHexString() })
      return { shape: o.shape || 'box', size: [size.x, size.y, size.z], at: [c.x, box3.min.y, c.z], color: color || '#9a6438' }
    }
    return what || {}
  }
  // Форма в мировых координатах (поворот запечён: резчик не любит повёрнутые и растянутые предметы).
  function geometryOf(d) {
    const [w, h, dd] = d.size || [0.6, 0.6, 0.6]
    let g
    if (d.shape === 'cyl') g = new T.CylinderGeometry(Math.max(w, dd) / 2, Math.max(w, dd) / 2, h, low ? 8 : 10, 1)
    else if (d.shape === 'pane') g = new T.BoxGeometry(w, h, Math.max(0.02, dd || 0.03))
    else g = new T.BoxGeometry(w, h, dd)
    if (d.rot) g.rotateY(d.rot)
    g = g.toNonIndexed()
    g.computeVertexNormals()
    return g
  }
  // Цвета граней куска: наружные (лежат в плоскости граней предмета) цветом предмета, внутренние сколом.
  function paint(piece, planes, outer, inner, center) {
    const g = piece.geometry, p = g.attributes.position, n = p.count
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i += 3) {
      v1.fromBufferAttribute(p, i); v2.fromBufferAttribute(p, i + 1); v3.fromBufferAttribute(p, i + 2)
      const cx = (v1.x + v2.x + v3.x) / 3 + piece.position.x - center.x, cy = (v1.y + v2.y + v3.y) / 3 + piece.position.y - center.y, cz = (v1.z + v2.z + v3.z) / 3 + piece.position.z - center.z
      v2.sub(v1); v3.fromBufferAttribute(p, i + 2).sub(v1); v1.crossVectors(v2, v3).normalize()
      let out = false
      for (const pl of planes) if (v1.dot(pl.n) > 0.995 && Math.abs(pl.n.x * cx + pl.n.y * cy + pl.n.z * cz - pl.d) < 0.02) { out = true; break }
      const col = out ? outer : inner
      for (let k = 0; k < 3; k++) { c[(i + k) * 3] = col.r; c[(i + k) * 3 + 1] = col.g; c[(i + k) * 3 + 2] = col.b }
    }
    g.setAttribute('color', new T.BufferAttribute(c, 3))
  }
  // Плоскости граней исходной формы (в осях с началом в середине предмета).
  function planesOf(g) {
    const p = g.attributes.position, out = []
    for (let i = 0; i < p.count; i += 3) {
      v1.fromBufferAttribute(p, i); v2.fromBufferAttribute(p, i + 1).sub(v1); v3.fromBufferAttribute(p, i + 2).sub(v1)
      const n = new T.Vector3().crossVectors(v2, v3)
      if (n.lengthSq() < 1e-12) continue
      n.normalize()
      const d = n.dot(v1)
      if (!out.some((o) => o.n.dot(n) > 0.999 && Math.abs(o.d - d) < 1e-3)) out.push({ n, d })
    }
    return out
  }

  function shatter(what, at, o = {}) {
    const kind = KIND[o.kind] ? o.kind : 'wood', K = KIND[kind]
    const d = describe(what, o)
    const color = o.color || d.color || K.color || '#9a6438'
    const hide = () => { if (what && what.isObject3D && o.hide !== false) what.visible = false }
    if (!B) {
      // Нет резчика (аддон не пришёл или выключен): прежние обломки.
      hide()
      if (J && J.debris) J.debris(at || d.at, { count: 6, colors: [color, mix(color, '#000000', 0.35)], size: Math.min(0.3, ((d.size || [0.5])[0]) * 0.35), kind: kind === 'wood' ? 'plank' : 'rock', dir: o.dir })
      return 0
    }
    const size = d.size || [0.6, 0.6, 0.6]
    const base = vec(d.at || [0, 0, 0], new T.Vector3()), center = base.clone().setY(base.y + size[1] / 2)
    const hit = vec(at, new T.Vector3()) || center.clone()
    const dir = vec(o.dir, new T.Vector3()) || hit.clone().sub(center)
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1)
    dir.normalize()
    hide()
    const per = Math.min(o.pieces || tier.per, tier.per)
    let n = 0
    // Стеклянная витрина (коробка из стекла): стенки тонкими листами, лист у удара мелко, прочие крупнее.
    if (kind === 'glass' && d.shape !== 'pane' && d.shape !== 'cyl' && Math.min(size[0], size[1], size[2]) > 0.12) {
      const th = 0.03, [w, h, dd] = size, cx = center.x, cy = center.y, cz = center.z
      const panes = [[[w, h, th], [cx, cy, cz + dd / 2]], [[w, h, th], [cx, cy, cz - dd / 2]], [[th, h, dd], [cx + w / 2, cy, cz]], [[th, h, dd], [cx - w / 2, cy, cz]], [[w, th, dd], [cx, cy + h / 2, cz]]]
      // Ближний к удару лист бьётся первым.
      panes.sort((a, b) => v1.set(...a[1]).distanceToSquared(hit) - v2.set(...b[1]).distanceToSquared(hit))
      panes.forEach(([sz, c], i) => {
        const pd = { shape: 'box', size: sz, at: [c[0], c[1] - sz[1] / 2, c[2]] }
        n += one(pd, i ? v3.set(...c) : hit, dir, kind, K, o, color, i ? Math.max(2, Math.round(per / 4)) : per, i ? [1, 1] : null)
      })
    } else n = one(d, hit, dir, kind, K, o, color, per, null)
    // Лишние сверх предела в полёте: самые старые уходят сразу.
    while (live.length > tier.live) dispose(live.shift())
    sound(kind, hit, o)
    if (kind === 'glass' && L.fx && L.fx.burst) L.fx.burst(hit, { colors: ['#ffffff', K.color], count: low ? 6 : 12, speed: 4.5, life: 0.4, size: 0.12, shape: 'spark' })
    else if (L.fx && L.fx.dust) L.fx.dust([hit.x, hit.y, hit.z])
    return n
  }
  // Одна выпуклая форма d: разрез по месту удара at0 (снаряд летит по dir), куски в полёт. -> сколько кусков.
  function one(d, at0, dir, kind, K, o, color, per, cuts0) {
    const geo = geometryOf(d), size = d.size || [0.6, 0.6, 0.6]
    const base = vec(d.at || [0, 0, 0], new T.Vector3()), center = base.clone().setY(base.y + size[1] / 2)
    const mesh = new T.Mesh(geo, matOf(kind))
    mesh.position.copy(center)
    mesh.updateMatrix()
    // Точка удара внутри предмета (чуть под поверхностью), нормаль — откуда пришёл удар.
    const hit = at0.clone().lerp(center, 0.15)
    // Удар ровно в середину: плоскость первого реза через точку, середину и ось удара вырождается; сдвиг вбок.
    v3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5)
    v3.addScaledVector(dir, -v3.dot(dir))
    if (v3.lengthSq() < 1e-6) v3.set(dir.z, 0, -dir.x)
    hit.addScaledVector(v3.normalize(), Math.min(size[0], size[1], size[2] || size[0]) * 0.12)
    B.prepareBreakableObject(mesh, 1, v1.set(0, 0, 0), v2.set(0, 0, 0), true)
    // Телефон: на один случайный рез меньше (кусков всё равно не больше per).
    const cuts = cuts0 || o.cuts || K.cuts, R = low ? [cuts[0], Math.max(0, cuts[1] - 1)] : cuts
    let pieces = []
    try { pieces = B.subdivideByImpact(mesh, hit, dir.clone().negate(), R[0], R[1]) } catch (e) { pieces = [] }
    geo.dispose()
    if (!pieces.length) return 0
    // Самые крупные идут куском, мелочь сверх предела пропадает (её прячут пыль и искры).
    const rad = (m) => { m.geometry.computeBoundingSphere(); return m.geometry.boundingSphere.radius }
    pieces.sort((a, b) => rad(b) - rad(a))
    for (const m of pieces.splice(per)) m.geometry.dispose()
    // Плоскости граней формы (geometryOf строит её с началом в середине тела, как center).
    const g0 = geometryOf(d), planes = planesOf(g0)
    g0.dispose()
    const outer = new T.Color(color), inner = new T.Color(kind === 'glass' ? '#ffffff' : K.inner >= 0 ? mix(color, '#ffffff', K.inner) : mix(color, '#000000', -K.inner))
    if (o.inner) inner.set(o.inner)
    const power = Math.max(0.3, Math.min(2.5, o.power || 1))
    for (const m of pieces) {
      paint(m, planes, outer, inner, center)
      m.material = matOf(kind)
      m.castShadow = !low && kind !== 'glass'
      L.scene.add(m)
      const r = Math.max(0.03, m.geometry.boundingSphere.radius * 0.55)
      // Скорость: от точки удара наружу, по ходу снаряда и вверх; мелкие летят дальше.
      const away = v1.copy(m.position).sub(hit)
      if (away.lengthSq() < 1e-6) away.set(Math.random() - 0.5, 0.3, Math.random() - 0.5)
      away.normalize()
      const k = K.speed * power * (0.6 + Math.random() * 0.6) * Math.min(1.6, 0.25 / r + 0.6)
      const v = new T.Vector3().copy(away).multiplyScalar(k).addScaledVector(dir, k * 0.45)
      v.y += (1.5 + Math.random() * 2.2) * power
      const w = new T.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(14 / Math.max(0.4, r * 4))
      live.push({ m, v, w, r, t: 0, life: K.life * (0.8 + Math.random() * 0.4), rest: false, bounce: K.bounce, hits: 0, kind })
    }
    return pieces.length
  }
  function sound(kind, at, o) {
    const S = SND()
    if (!S || o.sound === false) return
    if (kind === 'glass') { S.play('hit_metal', { vol: 0.35, pitch: 14 }); S.play('casing', { vol: 0.6, delay: 0.05 }); S.play('casing', { vol: 0.45, delay: 0.16, pitch: 5 }) } else { S.play(KIND[kind].sound, { vol: 0.6 }); S.play('debris', { vol: 0.45, delay: 0.08 }) }
  }
  const SP = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: false }
  function step(it, dt) {
    const p = it.m.position
    if (!it.rest) {
      if (L.solid && L.solid.ready) {
        SP.x = p.x; SP.y = p.y; SP.z = p.z; SP.vx = it.v.x; SP.vy = it.v.y; SP.vz = it.v.z
        const hit = L.solid.ball(SP, dt, { r: it.r, bounce: it.bounce, fric: 0.45, grav: 20 })
        p.set(SP.x, SP.y, SP.z); it.v.set(SP.vx, SP.vy, SP.vz)
        if (hit > 1.5) { it.w.multiplyScalar(0.6); it.hits++ }
        if (SP.ground && it.v.lengthSq() < 0.5) { it.rest = true; it.v.set(0, 0, 0); it.w.set(0, 0, 0) }
      } else {
        it.v.y -= 20 * dt
        p.addScaledVector(it.v, dt)
        const floor = L.heightAt ? L.heightAt(p.x, p.z) || 0 : 0
        if (p.y - it.r < floor) {
          p.y = floor + it.r
          if (it.v.y < -1.5) { it.v.y *= -it.bounce; it.v.x *= 0.6; it.v.z *= 0.6; it.w.multiplyScalar(0.55); it.hits++ } else { it.rest = true; it.v.set(0, 0, 0); it.w.set(0, 0, 0) }
        }
      }
      const wl = it.w.length()
      if (wl > 1e-3) { q.setFromAxisAngle(ax.copy(it.w).divideScalar(wl), wl * dt); it.m.quaternion.premultiply(q) }
    }
    // Тает к концу жизни (уменьшается).
    const left = it.life - it.t
    if (left < 0.5) it.m.scale.setScalar(Math.max(0.001, left / 0.5))
  }
  function dispose(it) { if (!it) return; if (it.m.parent) it.m.parent.remove(it.m); it.m.geometry.dispose() }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const it = live[i]
      it.t += dt
      if (it.t >= it.life) { dispose(it); live.splice(i, 1); continue }
      step(it, dt)
    }
  }
  // Прогрев: аддон и материалы до первого удара (шейдер собирается при загрузке, а не посреди боя).
  function warm() {
    for (const k of Object.keys(KIND)) matOf(k)
    return loading
  }
  function clear() { while (live.length) dispose(live.pop()) }
  return {
    shatter, update, warm, clear, loading,
    get ready() { return !!B }, get live() { return live.length }, get tier() { return tier },
  }
}
