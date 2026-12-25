/*
 * genre-builder-decal2d.js: плоское на земле 2D-стройки (genre-builder-view2d.js) одной картинкой: дворы под
 * постройками и дороги (задание builder-2d-perf, 01.12.2026). Каждая картинка на сцене Phaser — предмет списка: обход,
 * место в пачке и пересортировка каждый кадр; у города их 30-40. Здесь непрозрачные рисуются в одну RenderTexture и
 * перерисовываются только при стройке, сносе и смене дорог; вид тот же (порядок слоёв: двор, дорога). Полупрозрачное
 * (тени построек, дорога в стройке) отдельными картинками, как было: прозрачность в RenderTexture складывается иначе
 * (тень бледнеет). rt: false (свет Phaser 4 на ПК: рельеф у каждой картинки свой), нет RenderTexture (Canvas 2D бота),
 * сбой — всё отдельными картинками с прежней глубиной.
 *
 *   const D = makeDecals(scene, { x, y, w, h, depth, nearest, rt })
 *   D.put(id, { key, x, y, w, h | s, alpha, ox, oy, layer, depth, soft })   D.drop(id)   D.flush() в конце кадра
 *   layer: 0 двор, 1 дорога (порядок в картинке); depth — глубина отдельной картинки; soft: всегда отдельно
 */
export function makeDecals(scene, o) {
  const recs = new Map(), Ph = globalThis.Phaser
  let rt = null, dirty = false, n = 0
  try {
    const rd = scene.sys.game.renderer
    if (o.rt !== false && rd && rd.type === Ph.WEBGL && scene.add.renderTexture) {
      rt = scene.add.renderTexture(o.x, o.y, Math.ceil(o.w), Math.ceil(o.h)).setOrigin(0, 0).setDepth(o.depth)
      if (o.nearest) { try { rt.texture.setFilter(Ph.Textures.FilterMode.NEAREST) } catch (_) {} }
      // Видеокарта потеряла содержимое (телефон свернул вкладку): нарисовать заново.
      if (rd.on) { const re = () => { dirty = true }; rd.on('restorewebgl', re); scene.events.once('shutdown', () => rd.off && rd.off('restorewebgl', re)) }
    }
  } catch (e) { console.warn('[builder] decal2d', e); rt = null }

  const inRt = (r) => !!rt && !r.soft && r.alpha === 1
  function image(r) {
    const img = scene.add.image(r.x, r.y, r.key).setOrigin(r.ox, r.oy).setDepth(r.depth)
    if (r.w) img.setDisplaySize(r.w, r.h); else img.setScale(r.s)
    if (r.alpha !== 1) img.setAlpha(r.alpha)
    return img
  }
  function redraw() {
    dirty = false
    try {
      rt.clear()
      const list = [...recs.values()].filter((r) => !r.img).sort((a, b) => a.layer - b.layer || a.n - b.n)
      for (const r of list) {
        const f = scene.textures.getFrame(r.key)
        if (!f) continue
        const sx = r.w ? r.w / f.width : r.s, sy = r.w ? r.h / f.height : r.s
        rt.stamp(r.key, undefined, r.x - o.x, r.y - o.y, { originX: r.ox, originY: r.oy, scaleX: sx, scaleY: sy })
      }
      if (rt.render) rt.render() // Phaser 4: команды копятся до render(); в 3.90 рисуются сразу
    } catch (e) {
      // Сбой RenderTexture: дальше всё отдельными картинками.
      console.warn('[builder] decal2d redraw', e)
      try { rt.destroy() } catch (_) {}
      rt = null
      for (const r of recs.values()) if (!r.img) r.img = image(r)
    }
  }
  const same = (a, b) => a.key === b.key && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h && a.s === b.s && a.alpha === b.alpha && a.soft === b.soft
  return {
    get rt() { return rt },
    put(id, r) {
      const old = recs.get(id)
      const rec = { key: r.key, x: r.x, y: r.y, w: r.w || 0, h: r.h || 0, s: r.s || 1, alpha: r.alpha === undefined ? 1 : r.alpha, ox: r.ox || 0, oy: r.oy || 0, layer: r.layer || 0, depth: r.depth || 0, soft: !!r.soft, n: old ? old.n : ++n, img: null }
      if (old && same(old, rec)) return
      if (old) { if (old.img) old.img.destroy(); else dirty = true }
      recs.set(id, rec)
      if (inRt(rec)) dirty = true; else rec.img = image(rec)
    },
    drop(id) {
      const old = recs.get(id)
      if (!old) return
      if (old.img) old.img.destroy(); else dirty = true
      recs.delete(id)
    },
    flush() { if (dirty && rt) redraw() },
    destroy() { for (const r of recs.values()) if (r.img) r.img.destroy(); recs.clear(); if (rt) rt.destroy(); rt = null },
    get size() { return recs.size },
  }
}
