/*
 * genre-behind-battle-world.js: мир арены боя на технике (mode: 'battle') из готовых моделей Kenney (CC0):
 * golem-world@1 (деревья лиственные и хвойные, камни, брёвна, изгороди, каменные стенки, коттеджи, ангары,
 * контейнеры, бочки, ящики) и golem-city@1 (городские дома, дальние высотки). Каждая модель вписывается ровно в
 * коробку или круг своего препятствия арены (A.obstacles): столкновения и линия огня не меняются. Вокруг поля
 * ряд деревьев (в городе и на заводе ещё дальние дома), по краю изгородь, на горизонте холмы.
 * Модели склеиваются в несколько больших мешей (по четверти поля, кайма, холмы): вызовов отрисовки мало.
 * Модели не пришли (нет папки, файл без сервера, тесты на node): остаются прежние фигуры, холмы всё равно есть.
 *
 *   const world = dressArena(L, T, A, props, { low })   // props: объекты препятствий вида, по индексу A.obstacles
 *   world.ready  обещание: true, когда модели на месте
 *   world.pieces { [номер препятствия]: меш } разрушаемые укрытия (o.hp0) отдельными мешами: вид прячет сломанные
 */
import { loadWorldLib } from './look3d-world-lib.js'
import { mergeInto } from './look3d-city-lib.js'
import { styleMaterial } from './look3d-parts.js'
import { rng } from './look3d-base.js'

// Паки по виду арены: [паки мира, паки города].
const PACKS = {
  field: [['nature', 'yard', 'village'], []],
  town: [['nature', 'yard', 'camp'], ['houses', 'far']],
  desert: [['nature', 'camp', 'village'], []],
  canyon: [['nature', 'camp'], []],
  snow: [['nature', 'village', 'yard'], []],
  ruins: [['nature', 'yard', 'grave', 'camp'], []],
  industrial: [['camp', 'yard', 'nature'], ['far']],
}
const LEAFY = ['tree_oak', 'tree_round', 'tree_fat', 'tree_a', 'tree_thin']
const PINES = ['pine_tall', 'pine_round', 'pine_b']
// Деревья по виду арены (для препятствий «дерево» и для каймы).
const TREES = { field: LEAFY.concat(PINES.slice(0, 2)), town: ['tree_oak', 'tree_round', 'tree_a'], desert: ['tree_thin'], canyon: ['pine_round', 'tree_thin'], snow: PINES, ruins: ['pine_dark', 'trunk_dead', 'tree_thin', 'pine_crooked'], industrial: PINES.concat(['tree_thin']) }
const HOUSES = {
  town: ['c:house_a', 'c:house_b', 'c:house_c', 'c:house_d', 'c:house_e', 'c:house_h', 'c:house_i', 'c:house_k'],
  field: ['cottage_a', 'cottage_c', 'cottage_e', 'cottage_g', 'cottage_m', 'cottage_o'],
  snow: ['cottage_a', 'cottage_c', 'cottage_g', 'cottage_m'],
  desert: ['cottage_g', 'cottage_m', 'cottage_a'],
  industrial: ['hangar_a', 'hangar_c', 'hangar_f', 'hangar_h'],
  ruins: ['crypt', 'crypt_small'],
}
// Стенка укрытия: изгородь (hedge_large) растянутая по коробке лежала зелёной трубой, поэтому в поле и на снегу камень.
const WALL = { field: 'stone_wall', snow: 'stone_wall', town: 'stone_wall', desert: 'barrier', canyon: 'barrier', ruins: 'stone_wall', industrial: 'barrier' }
// Ящик укрытия: в поле и на снегу тюк сена, иначе большой ящик.
const CRATE = { field: 'hay_bundle', snow: 'hay_bundle' }
// Высота забора по краю (м).
const EDGE_H = { fence_wood: 1.8, stone_wall: 1.6, barrier: 1.2 }
const EDGE = { field: 'fence_wood', snow: 'fence_wood', town: 'fence_wood', ruins: 'stone_wall', industrial: 'barrier' }
const HILL = { field: '#6f8f4a', town: '#7a8f5a', desert: '#c9a56b', canyon: '#b07a4f', snow: '#e3eaf0', ruins: '#7c7a5a', industrial: '#7a8070' }
// Осенняя листва (линейные цвета): жёлтая, рыжая, красно-бурая, золотая.
const AUTUMN_LEAF = [[0.82, 0.5, 0.08], [0.78, 0.3, 0.06], [0.55, 0.16, 0.05], [0.88, 0.66, 0.12]]
// Камень по времени года (линейные цвета): основа и верх [r, g, b, с какой высоты, сколько]: мох, бурый налёт, снег.
const STONE = { summer: [0.2, 0.205, 0.2], autumn: [0.21, 0.185, 0.15], winter: [0.2, 0.21, 0.225] }
const STONE_TOP = { summer: [0.12, 0.17, 0.07, 0.62, 0.35], autumn: [0.2, 0.14, 0.06, 0.66, 0.25], winter: [0.82, 0.85, 0.9, 0.7, 0.8] }
export const STONE_TONES = STONE
const FAR = ['c:far_a', 'c:far_b', 'c:far_d', 'c:far_f', 'c:far_h', 'c:far_wide_a', 'c:far_wide_b']

export function dressArena(L, T, A, props, o = {}) {
  const THREE = L.THREE, scene = L.scene, kind = A.kind || 'field', half = A.half
  const night = !!(L.look && L.look.night), DIM = night ? 0.62 : 1
  const season = o.season === 'autumn' || o.season === 'winter' ? o.season : 'summer'
  // Зимой к лиственным добавляются ели (в снегу они главные).
  const treesOf = () => (season === 'winter' && kind !== 'snow' ? (TREES[kind] || LEAFY).concat(PINES) : TREES[kind] || LEAFY)
  const r = rng((T.seed || 7) * 977 + 5)
  const pickOf = (list) => list[Math.floor(r() * list.length) % list.length]
  hills()
  const [wp, cp] = PACKS[kind] || PACKS.field
  let dead = false
  const pieces = {}
  // Деревья (o.fell) в общем меше куска: [номер препятствия] -> { mesh, v0, n, i0, ni, saved }. pluck(i) вынимает
  // дерево (его вершины в общем меше схлопываются) и даёт отдельный меш для падения; plant(i) ставит обратно.
  const trees = {}
  const ready = loadWorldLib(wp, cp).then((lib) => {
    if (!lib || dead) return false
    try { build(lib); return true } catch (e) { console.warn('[behind] модели арены: ' + (e && e.message)); return false }
  })
  // cancel(): мир заменён другим (время года), модели этого не ставить.
  function pluck(i) {
    const t = trees[i]
    if (!t || t.out) return null
    const g = t.mesh.geometry, sub = new THREE.BufferGeometry()
    for (const [name, at] of Object.entries(g.attributes)) sub.setAttribute(name, new THREE.BufferAttribute(at.array.slice(t.v0 * at.itemSize, (t.v0 + t.n) * at.itemSize), at.itemSize))
    const I = g.index.array, idx = new Uint32Array(t.ni)
    for (let k = 0; k < t.ni; k++) idx[k] = I[t.i0 + k] - t.v0
    sub.setIndex(new THREE.BufferAttribute(idx, 1))
    sub.computeBoundingSphere()
    const P = g.attributes.position, a = P.array
    t.saved = a.slice(t.v0 * 3, (t.v0 + t.n) * 3)
    for (let k = t.v0 * 3; k < (t.v0 + t.n) * 3; k += 3) { a[k] = t.base[0]; a[k + 1] = t.base[1]; a[k + 2] = t.base[2] }
    touch(P, t)
    t.out = true
    const m = new THREE.Mesh(sub, t.mesh.material)
    m.castShadow = t.mesh.castShadow; m.receiveShadow = true
    return m
  }
  function plant(i) {
    const t = trees[i]
    if (!t || !t.out) return false
    const P = t.mesh.geometry.attributes.position
    P.array.set(t.saved, t.v0 * 3)
    touch(P, t)
    t.out = false; t.saved = null
    return true
  }
  // На видеокарту только кусок одного дерева (если three умеет), иначе весь атрибут.
  function touch(P, t) {
    if (P.addUpdateRange) { P.clearUpdateRanges(); P.addUpdateRange(t.v0 * 3, t.n * 3) }
    P.needsUpdate = true
  }
  return { ready, pieces, trees, pluck, plant, cancel() { dead = true } }

  // ---------- модели в препятствия ----------
  function build(lib) {
    const mat = styleMaterial(L.look)
    const has = (n) => lib.has(n)
    // Мир кусками около 130 м (на средней карте 3×3): каждый кусок свой меш на материал, камера отсекает невидимые.
    const NS = Math.max(2, Math.round((half * 2) / 130)), parts = Array.from({ length: NS * NS }, () => []), rim = []
    const cellOf = (v) => Math.max(0, Math.min(NS - 1, Math.floor(((v + half) / (half * 2)) * NS)))
    const quarter = (x, z) => cellOf(x) + cellOf(z) * NS
    const dim = (i, slot, rgb) => { rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM }
    // Цвет вершин по времени года (y0, h: низ и высота модели в мире). Листва (зелёное) осенью жёлто-рыжая, зимой
    // в снегу сверху, а у голого дерева тёмные ветви; у всего остального зимой снег по верху (крыши, камни, стенки).
    const tint = (y0, h, bare, seed) => {
      if (season === 'summer') return dim
      const fall = AUTUMN_LEAF[Math.abs(seed) % AUTUMN_LEAF.length]
      return (i, slot, rgb, x, y) => {
        const up = h > 0 ? (y - y0) / h : 0
        const leaf = rgb[1] > rgb[0] * 1.08 && rgb[1] > rgb[2] * 1.05
        if (leaf && season === 'autumn') {
          const k = 0.55 + (rgb[0] + rgb[1] + rgb[2]) * 0.6
          rgb[0] = fall[0] * k; rgb[1] = fall[1] * k; rgb[2] = fall[2] * k
        } else if (leaf && bare) {
          const k = up > 0.82 ? 0.55 : 0
          rgb[0] = 0.13 + (0.9 - 0.13) * k; rgb[1] = 0.1 + (0.92 - 0.1) * k; rgb[2] = 0.08 + (0.96 - 0.08) * k
        } else if (season === 'winter') {
          const k = leaf ? 0.45 + 0.4 * up : up > 0.78 ? 0.7 : 0
          rgb[0] += (0.9 - rgb[0]) * k; rgb[1] += (0.92 - rgb[1]) * k; rgb[2] += (0.96 - rgb[2]) * k
        }
        rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM
      }
    }
    // Валуны: серый камень (родной цвет моделей персиковый, к лугу и снегу не идёт); летом мох сверху, осенью
    // серо-бурый, зимой снег на макушке. В пустыне и каньоне песчаник остаётся.
    const sandy = kind === 'desert' || kind === 'canyon'
    const stone = (y0, h, bare, seed) => {
      if (sandy) return tint(y0, h, false, seed)
      const base = STONE[season] || STONE.summer, top = STONE_TOP[season] || STONE_TOP.summer
      return (i, slot, rgb, x, y) => {
        const up = h > 0 ? (y - y0) / h : 0
        const k = 0.75 + (rgb[0] + rgb[1] + rgb[2]) * 0.25 + ((seed * 7 + i) % 5) * 0.03
        const m = up > top[3] ? top[4] : 0
        rgb[0] = base[0] * k + (top[0] - base[0] * k) * m; rgb[1] = base[1] * k + (top[1] - base[1] * k) * m; rgb[2] = base[2] * k + (top[2] - base[2] * k) * m
        rgb[0] *= DIM; rgb[1] *= DIM; rgb[2] *= DIM
      }
    }
    // Голые деревья вперемешку: зимой почти половина лиственных, осенью каждое седьмое.
    const bareOf = (name) => season !== 'summer' && !PINES.includes(name) && r() < (season === 'winter' ? 0.45 : season === 'autumn' ? 0.15 : 0)
    const M = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), C = new THREE.Matrix4(), O = new THREE.Matrix4()
    // Матрица модели name: центр низа коробки модели в (x, y, z), поворот rot, размеры по осям модели kx, ky, kz (м).
    function put(list, name, x, y, z, rot, kx, ky, kz, extra = 0, col = null) {
      const geo = lib.geo(name)
      if (!geo) return false
      const b = geo.boundingBox, sx = Math.max(1e-3, b.max.x - b.min.x), sy = Math.max(1e-3, b.max.y - b.min.y), sz = Math.max(1e-3, b.max.z - b.min.z)
      C.makeTranslation(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
      S.makeScale(kx / sx, ky / sy, kz / sz)
      R.makeRotationY(rot + extra)
      M.makeTranslation(x, y, z).multiply(R).multiply(S).multiply(C)
      list.push({ geo, m: M.clone(), color: col || (name.startsWith('rock') ? stone : tint)(y, ky, false, Math.round(x * 7 + z * 13)) })
      return true
    }
    const sizeOf = (name) => { const g = lib.geo(name); if (!g) return null; const b = g.boundingBox; return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] }
    // Коробка препятствия моделью: длинная сторона модели вдоль длинной стороны коробки.
    function boxFit(list, name, ob, y) {
      const s = sizeOf(name)
      if (!s) return false
      const turn = Math.abs(ob.hw - ob.hd) > 0.4 && (s[0] > s[2]) !== (ob.hw > ob.hd)
      return put(list, name, ob.x, y, ob.z, ob.rot || 0, (turn ? ob.hd : ob.hw) * 2, ob.h, (turn ? ob.hw : ob.hd) * 2, turn ? Math.PI / 2 : 0)
    }
    // Стенка рядом одинаковых кусков вдоль коробки.
    function tile(list, name, ob, y) {
      const s = sizeOf(name)
      if (!s) return false
      const along = s[0] >= s[2], seg = Math.max(0.8, along ? s[0] : s[2])
      const n = Math.max(1, Math.round((ob.hw * 2) / seg)), len = (ob.hw * 2) / n
      const c = Math.cos(ob.rot || 0), sn = Math.sin(ob.rot || 0)
      for (let i = 0; i < n; i++) {
        const lx = -ob.hw + len * (i + 0.5)
        const x = ob.x + lx * c, z = ob.z - lx * sn
        if (along) put(list, name, x, y, z, ob.rot || 0, len, ob.h, ob.hd * 2)
        else put(list, name, x, y, z, ob.rot || 0, ob.hd * 2, ob.h, len, Math.PI / 2)
      }
      return true
    }
    // Ближайшая по пропорциям модель списка (коробка hw x hd; поворот на 90° тоже годится).
    function bestBox(list, ob) {
      let best = null, bs = Infinity
      const want = Math.max(ob.hw, ob.hd) / Math.max(0.1, Math.min(ob.hw, ob.hd))
      for (const n of list) {
        const s = sizeOf(n)
        if (!s) continue
        const sc = Math.abs(Math.log((Math.max(s[0], s[2]) / Math.max(0.1, Math.min(s[0], s[2]))) / want)) + r() * 0.15
        if (sc < bs) { bs = sc; best = n }
      }
      return best
    }
    const done = new Set(), own = {}
    const fells = {}
    A.obstacles.forEach((ob, i) => {
      // Разрушаемое укрытие своим мешем (его прячут, когда сломано), дерево и остальное в общий меш куска.
      const sec = quarter(ob.x, ob.z), list = ob.hp0 && !ob.fell ? (own[i] = []) : parts[sec], y = A.heightAt(ob.x, ob.z) - 0.15, rot = (ob.id * 1.7) % 6.28
      const from = list.length
      let ok = false
      switch (ob.prop) {
        case 'tree': case 'pine': {
          const name = pickOf((ob.prop === 'pine' ? PINES : treesOf()).filter(has))
          const s = name && sizeOf(name)
          if (s) { const k = ob.h / s[1]; ok = put(list, name, ob.x, y, ob.z, rot, s[0] * k, ob.h, s[2] * k, 0, tint(y, ob.h, bareOf(name), ob.id)) }
          break
        }
        case 'rock': case 'mesa': {
          const name = ob.prop === 'mesa' || ob.h / (ob.r * 2) > 0.6 ? 'rock_tall' : 'rock_large'
          ok = has(name) && put(list, name, ob.x, y, ob.z, rot, ob.r * 2, ob.h, ob.r * 2)
          break
        }
        case 'rubble': {
          if (!has('rock_small')) break
          for (let k = 0; k < 3; k++) { const a = rot + k * 2.1; put(list, 'rock_small', ob.x + Math.cos(a) * ob.r * 0.45, y, ob.z + Math.sin(a) * ob.r * 0.45, a, ob.r * 0.9, ob.h * (0.6 + 0.2 * k), ob.r * 0.9) }
          ok = true
          break
        }
        case 'log': ok = has('log') && boxFit(list, 'log', ob, y); break
        case 'crate': {
          // Штабель: 2 на 2 в основании и два яруса, каждый ящик (или тюк) ~1,2 м, как в жизни рядом с танком.
          const name = CRATE[kind] || 'crate'
          const nm = has(name) ? name : has('crate_large') ? 'crate_large' : null
          if (!nm) break
          const c = Math.cos(ob.rot || 0), sn = Math.sin(ob.rot || 0), w = ob.hw, d = ob.hd, h = ob.h / 2
          for (let lv = 0; lv < 2; lv++) for (const [ix, iz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            if (lv && ((ob.id + ix + iz * 2) & 3) === 0) continue
            const lx = ix * w / 2, lz = iz * d / 2
            put(list, nm, ob.x + lx * c + lz * sn, y + lv * h, ob.z - lx * sn + lz * c, (ob.rot || 0) + ((ob.id + ix * 3 + iz) % 4) * 0.04, w * 0.96, h, d * 0.96)
          }
          ok = true
          break
        }
        case 'container': {
          const name = ob.id % 2 ? 'container_a' : 'container_b'
          if (!has(name)) break
          const two = ob.h > 3.5
          boxFit(list, name, { ...ob, h: two ? ob.h / 2 : ob.h }, y)
          if (two) boxFit(list, ob.id % 3 ? 'container_a' : 'container_b', { ...ob, h: ob.h / 2 }, y + ob.h / 2)
          ok = true
          break
        }
        case 'barrel': {
          if (!has('barrel')) break
          // Бочки ~1 м кучкой по кругу препятствия.
          const s = sizeOf('barrel'), k = ob.h / s[1]
          ;[[-0.45, 0.4], [0.45, 0.4], [-0.45, -0.4], [0.45, -0.4]].forEach(([dx, dz], j) => put(list, 'barrel', ob.x + dx * ob.r, y + 0.15, ob.z + dz * ob.r, rot + j * 0.7, s[0] * k, ob.h, s[2] * k))
          ok = true
          break
        }
        case 'wall': { const name = WALL[kind]; ok = has(name) && tile(list, name, ob, y); break }
        case 'building': case 'hangar': case 'ruin': {
          const name = bestBox((HOUSES[kind] || HOUSES.field).filter(has), ob)
          ok = !!name && boxFit(list, name, ob, y)
          break
        }
      }
      if (ok) done.add(i)
      if (ok && ob.fell && list.length > from) fells[i] = { sec, a: from, b: list.length, base: [ob.x, y, ob.z] }
    })
    rimDecor(rim, put, has, sizeOf, tint, bareOf)
    const secMesh = parts.map((list) => (list.length ? add(list, mat, true) : null))
    // Где в общем меше куска вершины и треугольники каждого дерева (склейка идёт по порядку списка).
    const offs = parts.map((list) => { const v = [0], ix = [0]; for (const it of list) { const n = it.geo.attributes.position.count; v.push(v[v.length - 1] + n); ix.push(ix[ix.length - 1] + (it.geo.index ? it.geo.index.count : n)) } return { v, ix } })
    for (const [i, f] of Object.entries(fells)) {
      const ofs = offs[f.sec], mesh = secMesh[f.sec]
      if (!mesh) continue
      trees[i] = { mesh, v0: ofs.v[f.a], n: ofs.v[f.b] - ofs.v[f.a], i0: ofs.ix[f.a], ni: ofs.ix[f.b] - ofs.ix[f.a], base: f.base, out: false, saved: null }
    }
    for (const i of Object.keys(own)) if (own[i].length) { const m = add(own[i], mat, true); m.visible = !A.obstacles[i].dead; pieces[i] = m }
    if (rim.length) add(rim, mat, false)
    // Прежние фигуры тех препятствий, что получили модель, уходят из сцены (материалы общие с набором: не трогаем).
    for (const i of done) { const p = props[i]; if (p && p.parent) p.parent.remove(p) }
  }
  function add(list, mat, cast) {
    const g = mergeInto(list), mesh = new THREE.Mesh(g, mat)
    mesh.castShadow = cast && !o.low; mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false; mesh.updateMatrix()
    mesh.name = cast ? 'battle-world' : 'battle-rim'
    scene.add(mesh)
    return mesh
  }

  // ---------- кайма: деревья (или камни) за краем поля, изгородь по краю, дальние дома ----------
  function rimDecor(list, put, has, sizeOf, tint, bareOf) {
    const trees = treesOf().filter(has)
    const rocks = kind === 'desert' || kind === 'canyon'
    const step = o.low ? 13 : 7.5
    const along = (d, fn, st = step) => {
      for (let side = 0; side < 4; side++) {
        for (let t = -d; t < d; t += st * (0.7 + r() * 0.6)) {
          const x = side === 0 ? t : side === 1 ? d : side === 2 ? -t : -d
          const z = side === 0 ? -d : side === 1 ? t : side === 2 ? d : -t
          fn(x, z)
        }
      }
    }
    for (const row of o.low ? [0] : [0, 1]) {
      along(half + 9 + row * 15, (x, z) => {
        const jx = x + (r() - 0.5) * 8, jz = z + (r() - 0.5) * 8, y = A.heightAt(jx, jz) - 0.2
        if (rocks) { const big = 3 + r() * 6; put(list, r() < 0.5 ? 'rock_tall' : 'rock_large', jx, y, jz, r() * 6.28, big * 1.6, big * (0.8 + r()), big * 1.6); return }
        const name = pickOf(trees)
        const s = name && sizeOf(name)
        if (!s) return
        // Деревья каймы 8..14 м (модели набора 5..8,5 м).
        const k = (8 + r() * 6) / s[1]
        put(list, name, jx, y, jz, r() * 6.28, s[0] * k, s[1] * k, s[2] * k, 0, tint(y, s[1] * k, bareOf(name), Math.round(jx + jz)))
      })
    }
    // Дальние дома в городе и на заводе.
    const far = FAR.filter(has)
    if (far.length) along(half + 46, (x, z) => { const name = pickOf(far), s = sizeOf(name); put(list, name, x, A.heightAt(x, z) - 0.5, z, Math.round(r() * 4) * Math.PI / 2, s[0], s[1] * (0.6 + r() * 0.5), s[2]) }, o.low ? 60 : 34)
    // Изгородь по краю поля (машину держит сама арена, это только вид).
    const edge = EDGE[kind]
    if (edge && has(edge)) {
      // Забор в рост: модель целиком (без растяжки) до EDGE_H, у набора он по колено танку.
      const s0 = sizeOf(edge), ek = Math.max(1, (EDGE_H[edge] || 1.8) / s0[1]), s = s0.map((v) => v * ek)
      const seg = Math.max(s[0], s[2]), turn = s[2] > s[0] ? Math.PI / 2 : 0, d = half + 1.6
      for (let side = 0; side < 4; side++) {
        for (let t = -d + seg / 2; t < d; t += seg) {
          const x = side % 2 === 0 ? t : side === 1 ? d : -d, z = side % 2 === 0 ? (side === 0 ? -d : d) : t
          const rot = side % 2 === 0 ? 0 : Math.PI / 2
          put(list, edge, x, A.heightAt(x, z) - 0.05, z, rot, s[0], s[1], s[2], turn)
        }
      }
    }
  }

  // ---------- холмы на горизонте ----------
  function hills() {
    const base = new THREE.Color(season === 'winter' ? HILL.snow : season === 'autumn' && ['field', 'town', 'ruins'].includes(kind) ? '#9b8650' : HILL[kind] || HILL.field), c = new THREE.Color()
    const proto = new THREE.SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2)
    const list = []
    const n = o.low ? 12 : 20
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.3, d = half * 1.25 + 40 + r() * 100
      const rad = 50 + r() * 70, h = (kind === 'canyon' ? 30 : kind === 'town' ? 14 : 18) + r() * 24
      const g = proto.clone()
      const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3)
      c.copy(base).multiplyScalar((0.8 + r() * 0.3) * DIM)
      for (let k = 0; k < cnt; k++) { const top = g.attributes.position.getY(k); const t = 0.85 + top * 0.25; col[k * 3] = c.r * t; col[k * 3 + 1] = c.g * t; col[k * 3 + 2] = c.b * t }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(cnt), 1))
      list.push({ geo: g, m: new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * d, -h * 0.25, Math.cos(a) * d), new THREE.Quaternion(), new THREE.Vector3(rad, h, rad * (0.7 + r() * 0.5))) })
    }
    // Дальняя земля кольцом от края арены до горизонта: туман теперь далеко (drawRange), без неё за краем земли
    // было бы видно пустоту. Чуть ниже земли арены, чтобы на стыке не мерцало.
    {
      const g = new THREE.RingGeometry(half + 40, 1400, 64, 2).rotateX(-Math.PI / 2)
      const cnt = g.attributes.position.count, col = new Float32Array(cnt * 3)
      c.copy(base).multiplyScalar(0.9 * DIM)
      for (let k = 0; k < cnt; k++) { col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      g.setAttribute('_slot', new THREE.BufferAttribute(new Uint8Array(cnt), 1))
      list.push({ geo: g, m: new THREE.Matrix4().makeTranslation(0, -0.6, 0) })
    }
    const mesh = new THREE.Mesh(mergeInto(list), new THREE.MeshLambertMaterial({ vertexColors: true }))
    mesh.matrixAutoUpdate = false; mesh.updateMatrix()
    mesh.name = 'battle-hills'
    scene.add(mesh)
    for (const it of list) it.geo.dispose()
    proto.dispose()
  }
}
