/*
 * genre-builder-batch.js: готовые постройки 3D-стройки (genre-builder-view.js) пачками — один вызов отрисовки на
 * модель (InstancedMesh на геометрию и материал постройки, обводка своей пачкой с той же матрицей копий).
 * Замер 01.12 (телефон, ЦП ×4): кадр стройки почти весь в вызовах three, а город из одинаковых домов — по вызову
 * на дом (стартовый посёлок и жизнь улиц добавили их, город к набегу 15+ построек).
 *
 *   const B = makeBatch(THREE, scene)
 *   B.add(o)      // готовая постройка (Mesh из L.parts.mesh без своих детей, кроме обводки): в пачку, o.visible = false
 *   B.remove(o)   // снос, новая игра
 *   B.sync()      // каждый кадр: матрицы копий из o (масштаб «прыжка» J.pop, крен при пожаре видны как раньше)
 *
 * o остаётся в сцене невидимым (положение, масштаб, objOf для своего кода игры), рисует пачка. Тень пачки — как у
 * постройки (реализм на ступени mid снимает тень с подвижного, пачка повторяет флаг первой постройки).
 *
 *   const B = makeMultiBuild(MB)   // то же API, но разные модели одной пачкой (look3d-multibatch.js): вызов на
 *                                  // материал на весь город, а не на модель; вдали упрощённые; sync() не нужен.
 *                                  // Только с ?gmbbuild=1 (multiBuildOn): на телефоне кадр дольше, замер 03.12
 */
export function canBatch(o) {
  if (!o || !o.isMesh || !o.material) return false
  return o.children.every((c) => c.isMesh && c.userData.hull && !c.children.length)
}

export const multiBuildOn = () => { try { return /[?&]gmbbuild=1(&|$)/.test(String((globalThis.location && globalThis.location.search) || '')) } catch (_) { return false } }

export function makeMultiBuild(MB) {
  const set = new Set()
  return {
    add(o) {
      if (set.has(o) || !canBatch(o) || !MB.add(o)) return false
      for (const h of o.children) MB.add(h)
      set.add(o)
      return true
    },
    remove(o) {
      if (!set.delete(o)) return
      MB.remove(o)
      for (const h of o.children) MB.remove(h)
    },
    sync() {},
    get size() { return set.size },
  }
}

export function makeBatch(THREE, scene) {
  const groups = new Map(), where = new Map()
  const keyOf = (o) => { const h = o.children[0]; return o.geometry.uuid + '|' + (Array.isArray(o.material) ? o.material.map((m) => m.uuid).join(',') : o.material.uuid) + (h ? '|' + h.geometry.uuid + '|' + h.material.uuid : '') }
  function make(src, cap) {
    const im = new THREE.InstancedMesh(src.geometry, src.material, cap)
    im.frustumCulled = false; im.count = 0; im.castShadow = src.castShadow; im.receiveShadow = src.receiveShadow
    im.renderOrder = src.renderOrder
    scene.add(im)
    const h = src.children[0]
    let hull = null
    if (h) { hull = new THREE.InstancedMesh(h.geometry, h.material, cap); hull.instanceMatrix = im.instanceMatrix; hull.frustumCulled = false; hull.count = 0; hull.renderOrder = h.renderOrder; hull.userData.hull = true; scene.add(hull) }
    return { im, hull, cap }
  }
  function drop(g) { scene.remove(g.im); g.im.dispose(); if (g.hull) { scene.remove(g.hull); g.hull.dispose() } }
  const api = {
    add(o) {
      if (where.has(o) || !canBatch(o)) return false
      const k = keyOf(o)
      let g = groups.get(k)
      if (!g) { g = { list: [], ...make(o, 8) }; groups.set(k, g) }
      if (g.list.length >= g.cap) { const n = make(o, g.cap * 2); drop(g); Object.assign(g, n) }
      g.list.push(o); where.set(o, g)
      o.visible = false
      return true
    },
    remove(o) {
      const g = where.get(o)
      if (!g) return
      where.delete(o)
      g.list.splice(g.list.indexOf(o), 1)
      o.visible = true
    },
    sync() {
      for (const g of groups.values()) {
        const n = g.list.length
        g.im.count = n; g.im.visible = n > 0
        if (g.hull) { g.hull.count = n; g.hull.visible = n > 0 }
        if (!n) continue
        // В видеокарту только при изменении (стоящий город не грузит буфер каждый кадр).
        const a = g.im.instanceMatrix.array
        let dirty = n !== g.n
        for (let i = 0; i < n; i++) {
          const o = g.list[i], e = (o.updateMatrix(), o.matrix.elements)
          for (let j = 0, k = i * 16; j < 16; j++, k++) { const v = Math.fround(e[j]); if (a[k] !== v) { a[k] = v; dirty = true } }
        }
        g.n = n
        if (dirty) g.im.instanceMatrix.needsUpdate = true
        g.im.castShadow = g.list[0].castShadow
      }
    },
    get size() { return where.size },
  }
  return api
}
