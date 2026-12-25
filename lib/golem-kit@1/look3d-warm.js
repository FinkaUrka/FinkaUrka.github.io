/*
 * look3d-warm.js: прогрев сцены look3d при загрузке (Дима 01.12.2026 вечером: реализм-город «местами жёстко подвисает»).
 *
 *   L.warm(extra)   // look3d.js ставит L.warm = makeWarm(L, renderer, scene, camera)
 *
 * Пулы выстрелов, взрывов, следов и обломков (L.juice.warm) сразу в сцене; шейдеры всего, что в сцене (и спрятанного),
 * собираются сейчас, а не при первом появлении посреди игры (первый обломок стоил до 0,4 с, табличка такси 0,3 с).
 * Мало собрать программы (renderer.compile): ANGLE (Windows) и мобильные драйверы доделывают шейдер при первой
 * отрисовке, текстуры и буферы уходят в видеокарту тогда же. Поэтому ещё кадр в крошечную цель со всем, что спрятано,
 * пустые пулы по одному экземпляру, без отсечения. extra: предметы вне сцены (запас машин, людей) — на время прогрева
 * в сцене. Движок зовёт при сборке уровня, на старте боя и после прихода моделей; повтор дешёвый.
 */
import * as THREE from 'three'

export function makeWarm(L, renderer, scene, camera) {
  let rt = null
  return (extra) => {
    try { if (L.juice && L.juice.warm) L.juice.warm() } catch (e) { try { console.warn('[golem-kit] warm', e) } catch (_) {} }
    const g = new THREE.Group()
    if (extra) for (const o of extra) if (o && o.isObject3D && !o.parent) g.add(o)
    scene.add(g)
    const back = []
    const flip = (o, k, v) => { back.push([o, k, o[k]]); o[k] = v }
    try {
      renderer.compile(scene, camera)
      scene.traverse((n) => {
        if (!n.visible) flip(n, 'visible', true)
        if ((n.isMesh || n.isPoints || n.isLine || n.isSprite) && n.frustumCulled) flip(n, 'frustumCulled', false)
        if (n.isInstancedMesh && n.count === 0) flip(n, 'count', 1)
        if (n.geometry && n.geometry.instanceCount === 0) flip(n.geometry, 'instanceCount', 1)
      })
      // Цель как у кадра (look3d-post.js mainTarget, у экрана то же): RGBA8, sRGB, «как экран» (isXRRenderTarget: тон и
      // цвет в шейдере как при выводе на экран) — иначе соберутся другие программы, не те, что нужны кадру.
      if (!rt) { rt = new THREE.WebGLRenderTarget(8, 8, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace }); rt.texture.internalFormat = 'RGBA8'; rt.isXRRenderTarget = true }
      const prev = renderer.getRenderTarget()
      renderer.setRenderTarget(rt)
      renderer.render(scene, camera)
      renderer.setRenderTarget(prev)
    } catch (e) { try { console.warn('[golem-kit] warm', e) } catch (_) {} }
    for (let i = back.length - 1; i >= 0; i--) back[i][0][back[i][1]] = back[i][2]
    scene.remove(g)
    for (const o of g.children.slice()) g.remove(o)
    // Тень (на mid она обновляется только по флагу): следующий кадр перерисует её без спрятанного.
    renderer.shadowMap.needsUpdate = true
    return L
  }
}
