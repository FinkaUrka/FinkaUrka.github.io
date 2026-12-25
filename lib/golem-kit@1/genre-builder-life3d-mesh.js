/*
 * genre-builder-life3d-mesh.js: склейки жизни улиц 3D-стройки (genre-builder-life3d.js) по одному вызову отрисовки.
 * Замер 01.12 (телефон, ЦП ×4): кадр стройки почти весь в three, цена — число вызовов; поток машины набора
 * (look3d-cars.js carFleet) — 3 вызова на легковую и 6 на машину службы (кузов, отделка, колёса, короб мигалки,
 * красная и синяя лампы), люди — 2 (туловище и голова).
 *
 *   const P = peopleMesh(THREE, mat, cap)   P.set(i, matrix, shirt, skin)   P.done(n)        // люди: один вызов
 *   const C = carMesh(THREE, tpl, cap, o)   C.set(i, x, z, yaw, color, y, sc)   C.done(n, flash)   // машина: один вызов
 *
 * Машина: части шаблона (tpl.scene из loadCarType) склеены в одну геометрию. Кузов — своя карта модели (окна, полосы,
 * крест скорой) и краска цветом копии по маске краски, как paintPatch у look3d-cars.js (маска — канал r карты
 * шероховатости); отделка, шины, короб мигалки — цвет материала части в вершинах; лампы мигалки светятся по очереди
 * (uFlash); фары и стопы не берутся (как lamps: false у потока). Колёса неподвижны: сверху вращения не видно.
 */

// Вершины машины: краска копии только у кузова (aMask 1), лампы мигалки (2 красная, 3 синяя) ярче по очереди.
const CAR_VERT = `vColor = vec3(1.0);
#ifdef USE_COLOR
  vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  if (aMask > 0.5 && aMask < 1.5) vColor *= instanceColor.xyz;
#endif
  if (aMask > 1.5) vColor *= (aMask < 2.5) == (uFlash > 0.5) ? 7.0 : 0.35;
  vCarMask = aMask; vCarUv = aUv;`
// Пиксели кузова: карта модели плюс краска по маске (формула paintPatch), остальное — цвет вершины.
const CAR_FRAG = `if (vCarMask > 0.5 && vCarMask < 1.5) {
    vec3 tex = texture2D(uBody, vCarUv).rgb;
    float pk = texture2D(uMask, vCarUv).r;
    float pl = dot(vColor, vec3(0.299, 0.587, 0.114));
    float wc = mix(0.98, 0.84, smoothstep(0.6, 0.92, pl)) / 0.84;
    diffuseColor.rgb = max(tex + pk * (vColor * wc - 1.0), vec3(0.0));
  } else diffuseColor.rgb *= vColor;`
// Люди: голова (aMask 1) цветом кожи копии (iSkin), туловище цветом рубашки (instanceColor).
const MAN_VERT = `vColor = vec3(1.0);
#ifdef USE_INSTANCING_COLOR
  vColor = aMask > 0.5 ? iSkin : instanceColor.xyz;
#endif`

// Цвет копии в буфер, только если он другой: dirty — нужна выгрузка (цвета меняются реже, чем места).
function put3(arr, i, c) {
  const k = i * 3, r = Math.fround(c.r), g = Math.fround(c.g), b = Math.fround(c.b)
  if (arr[k] === r && arr[k + 1] === g && arr[k + 2] === b) return false
  arr[k] = r; arr[k + 1] = g; arr[k + 2] = b
  return true
}

function patch(mat, key, vert, frag, uniforms) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms)
    s.vertexShader = vert[0] + '\n' + s.vertexShader.replace('#include <color_vertex>', vert[1])
    if (frag) s.fragmentShader = frag[0] + '\n' + s.fragmentShader.replace('#include <map_fragment>', frag[1]).replace('#include <color_fragment>', '')
  }
  mat.customProgramCacheKey = () => key
  return mat
}

// Склейка частей в одну геометрию: позиции и нормали в мире шаблона, цвет вершины, маска, uv кузова. Матрица
// части — вручную в Float32: у моделей набора сжатые позиции (Int16, normalized), applyMatrix4 их обрезал бы до ±1.
function merge(THREE, items) {
  let n = 0
  const gs = items.map((it) => { const g = it.geo.index ? it.geo.toNonIndexed() : it.geo; n += g.attributes.position.count; return g })
  const v = new THREE.Vector3(), nm = new THREE.Matrix3()
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), msk = new Float32Array(n), uvs = new Float32Array(n * 2)
  let o = 0
  gs.forEach((g, k) => {
    const it = items[k], c = it.color, p = g.attributes.position, q = g.attributes.normal, u = it.uv ? g.attributes.uv : null
    nm.getNormalMatrix(it.m)
    for (let i = 0; i < p.count; i++, o++) {
      v.fromBufferAttribute(p, i).applyMatrix4(it.m); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z
      if (q) { v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); nor[o * 3] = v.x; nor[o * 3 + 1] = v.y; nor[o * 3 + 2] = v.z } else nor[o * 3 + 1] = 1
      col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b; msk[o] = it.mask
      if (u) { uvs[o * 2] = u.getX(i); uvs[o * 2 + 1] = u.getY(i) }
    }
    if (g !== it.geo) g.dispose()
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aMask', new THREE.BufferAttribute(msk, 1))
  g.setAttribute('aUv', new THREE.BufferAttribute(uvs, 2))
  return g
}

/** Люди: туловище и голова одной геометрией, рубашка — цвет копии, кожа — свой атрибут копии. */
export function peopleMesh(THREE, mat, cap) {
  const body = new THREE.CapsuleGeometry(0.17, 0.42, 3, 8).translate(0, 0.38, 0), head = new THREE.SphereGeometry(0.15, 10, 8).translate(0, 0.86, 0)
  const white = new THREE.Color('#ffffff'), I = new THREE.Matrix4()
  const g = merge(THREE, [{ geo: body, m: I, color: white, mask: 0 }, { geo: head, m: I, color: white, mask: 1 }])
  body.dispose(); head.dispose()
  g.deleteAttribute('color'); g.deleteAttribute('aUv')
  const skin = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3)
  g.setAttribute('iSkin', skin)
  patch(mat, 'gb-life-people', ['attribute float aMask;\nattribute vec3 iSkin;', MAN_VERT], null, {})
  const im = new THREE.InstancedMesh(g, mat, cap)
  im.frustumCulled = false; im.count = 0; im.visible = false
  for (let i = 0; i < cap; i++) im.setColorAt(i, white)
  let dc = false, ds = false
  return {
    mesh: im,
    set(i, m, shirt, sk) { im.setMatrixAt(i, m); if (put3(im.instanceColor.array, i, shirt)) dc = true; if (put3(skin.array, i, sk)) ds = true },
    done(n) {
      im.count = n; im.visible = n > 0
      if (!n) return
      im.instanceMatrix.needsUpdate = true
      if (dc) im.instanceColor.needsUpdate = true
      if (ds) skin.needsUpdate = true
      dc = ds = false
    },
  }
}

/** Машина набора одним вызовом на тип: tpl из loadCarType; o.shadows. null, если у модели нет кузова с картой. */
export function carMesh(THREE, tpl, cap, o = {}) {
  tpl.scene.updateMatrixWorld(true)
  const items = []
  let bodyMap = null, paintMask = null
  tpl.scene.traverse((n) => {
    if (!n.isMesh || !n.geometry || Array.isArray(n.material)) return
    const name = n.material.name || ''
    if (/^lamp_(head|brake|turn)/.test(name)) return
    const mask = name === 'paint' ? 1 : name === 'lamp_bar_red' ? 2 : name === 'lamp_bar_blue' ? 3 : 0
    // Части с картой (шины, табличка такси) цветом по виду сверху, без карты — цветом материала.
    const color = mask === 1 ? new THREE.Color('#ffffff') : name === 'wheel' ? new THREE.Color('#2b2b2e') : name === 'lamp_sign' ? new THREE.Color('#ffd23f') : n.material.color ? n.material.color.clone() : new THREE.Color('#888888')
    if (mask === 1) { bodyMap = n.material.map; paintMask = n.material.roughnessMap }
    items.push({ geo: n.geometry, m: n.matrixWorld, color, mask, uv: mask === 1 && !!n.geometry.attributes.uv })
  })
  if (!items.length || !bodyMap || !paintMask) return null
  const g = merge(THREE, items)
  const uFlash = { value: 0 }
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }), 'gb-life-car',
    ['attribute float aMask;\nattribute vec2 aUv;\nuniform float uFlash;\nvarying float vCarMask;\nvarying vec2 vCarUv;', CAR_VERT],
    ['uniform sampler2D uBody;\nuniform sampler2D uMask;\nvarying float vCarMask;\nvarying vec2 vCarUv;', CAR_FRAG],
    { uFlash, uBody: { value: bodyMap }, uMask: { value: paintMask } })
  const im = new THREE.InstancedMesh(g, mat, cap)
  im.name = 'life_' + tpl.kind
  im.frustumCulled = false; im.castShadow = !!o.shadows; im.count = 0; im.visible = false
  const paint = new THREE.Color(tpl.info && tpl.info.paint ? tpl.info.paint : '#ffffff')
  for (let i = 0; i < cap; i++) im.setColorAt(i, paint)
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color()
  let dc = false
  return {
    mesh: im, cap, used: 0,
    set(i, x, z, yaw, color, y = 0, sc = 1) {
      im.setMatrixAt(i, M.compose(v.set(x, y, z), q.setFromAxisAngle(up, yaw), s.setScalar(sc)))
      if (put3(im.instanceColor.array, i, color ? (color.isColor ? color : col.set(color)) : paint)) dc = true
    },
    done(n, flash) {
      uFlash.value = flash ? 1 : 0
      const was = im.count
      im.count = n; im.visible = n > 0
      if (!n && !was) return
      im.instanceMatrix.needsUpdate = true
      if (dc) im.instanceColor.needsUpdate = true
      dc = false
    },
  }
}
