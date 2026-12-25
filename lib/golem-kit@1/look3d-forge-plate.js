/*
 * look3d-forge-plate.js: броня панелями для кузницы (F.plating, Last Beacon 01.12.2026). Карта высот рисуется на холсте:
 * плиты разного размера с фасками, тёмные швы между ними, заклёпки, решётки и накладки. На модель она ложится
 * трипланаром (без uv) в координатах самой геометрии: у экземпляров InstancedMesh и у подвижных частей узор едет
 * вместе с деталью. Швы темнят цвет, плиты получают рельеф; детали со свечением (атрибут glow стиля) не трогаются.
 *
 *   const F = forge(L)
 *   const mat = F.plating(L.parts.material, { scale: 1.6, k: 1, seam: 0.45 })   // scale: повторов узора на метр
 *   new THREE.InstancedMesh(geo, mat, 16)                                          // цвет из вершин, как у стиля
 *
 * Без document (тесты под node) карту не нарисовать: вернётся сам base, если не передан свой o.texture.
 */

function rnd(seed) {
  let s = (seed >>> 0) || 1
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000 }
}

/** Карта высот брони N × N (повторяется без шва): 0.12 шов, 0.35 фаска, 0.55–0.7 плита, 0.9 заклёпка. */
export function plateTexture(THREE, seed = 3, N = 256) {
  const c = document.createElement('canvas')
  c.width = c.height = N
  const g = c.getContext('2d'), r = rnd(seed)
  const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`
  g.fillStyle = grey(150); g.fillRect(0, 0, N, N)
  const leaves = []
  // Плиты: прямоугольник делится вдоль длинной стороны, пока не станет мельче четверти (иногда восьмой) узора.
  const split = (x, y, w, h, d) => {
    const min = N / (r() < 0.3 ? 8 : 4)
    if (d > 5 || (w <= min * 1.4 && h <= min * 1.4)) { leaves.push([x, y, w, h]); return }
    const along = w > h || (w === h && r() < 0.5), k = 0.3 + r() * 0.4
    if (along) { const a = Math.round(w * k); split(x, y, a, h, d + 1); split(x + a, y, w - a, h, d + 1) } else { const a = Math.round(h * k); split(x, y, w, a, d + 1); split(x, y + a, w, h - a, d + 1) }
  }
  split(0, 0, N, N, 0)
  const bev = Math.max(2, N / 96)
  for (const [x, y, w, h] of leaves) {
    const v = 140 + r() * 36
    // Фаска: ступени от шва к плите.
    for (let i = 0; i < bev; i++) { g.fillStyle = grey(90 + ((v - 90) * (i + 1)) / bev); g.fillRect(x + i, y + i, w - 2 * i, h - 2 * i) }
    const kind = r(), ix = x + bev + 3, iy = y + bev + 3, iw = w - 2 * bev - 6, ih = h - 2 * bev - 6
    if (iw < 8 || ih < 8) continue
    if (kind < 0.22) {
      // Решётка: ряд тёмных прорезей поперёк длинной стороны.
      const n = Math.max(3, Math.floor((iw > ih ? iw : ih) / 7)), long = iw > ih
      for (let k = 0; k < n; k++) {
        g.fillStyle = grey(45)
        if (long) g.fillRect(ix + (k * iw) / n + 1, iy + ih * 0.2, Math.max(1, iw / n - 3), ih * 0.6)
        else g.fillRect(ix + iw * 0.2, iy + (k * ih) / n + 1, iw * 0.6, Math.max(1, ih / n - 3))
      }
    } else if (kind < 0.5) {
      // Накладка: плита выше основной с тёмным контуром.
      g.fillStyle = grey(70); g.fillRect(ix - 1, iy - 1, iw + 2, ih + 2)
      g.fillStyle = grey(Math.min(215, v + 30)); g.fillRect(ix, iy, iw, ih)
    } else if (kind < 0.62 && iw > 18 && ih > 18) {
      // Круглый лючок.
      const rr = Math.min(iw, ih) * 0.32
      g.fillStyle = grey(60); g.beginPath(); g.arc(ix + iw / 2, iy + ih / 2, rr + 1.5, 0, 7); g.fill()
      g.fillStyle = grey(v + 18); g.beginPath(); g.arc(ix + iw / 2, iy + ih / 2, rr, 0, 7); g.fill()
    }
    // Заклёпки по углам у части плит.
    if (r() < 0.6) {
      g.fillStyle = grey(235)
      for (const [px, py] of [[x + bev + 2.5, y + bev + 2.5], [x + w - bev - 2.5, y + bev + 2.5], [x + bev + 2.5, y + h - bev - 2.5], [x + w - bev - 2.5, y + h - bev - 2.5]]) { g.beginPath(); g.arc(px, py, Math.max(1.2, N / 200), 0, 7); g.fill() }
    }
  }
  // Швы по краям плит (по краю узора половиной ширины: при повторе шов целый).
  g.strokeStyle = grey(30); g.lineWidth = Math.max(2, N / 128)
  for (const [x, y, w, h] of leaves) g.strokeRect(x, y, w, h)
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * Копия материала base (обычно L.parts.material: цвет из вершин и свечение стиля) с бронёй панелями.
 * o: scale повторов узора на метр (1.6 для роботов, 0.35 для кораблей), k сила рельефа, seam насколько темнее шов
 * (0..1), seed узор, size сторона холста, texture своя карта высот.
 */
export function platingMaterial(THREE, base, o = {}) {
  const tex = o.texture || (typeof document !== 'undefined' ? plateTexture(THREE, o.seed ?? 3, o.size ?? 256) : null)
  if (!tex || !base || !base.isMaterial) return base
  const m = base.clone(), prev = base.onBeforeCompile, glow = !!(base.userData && base.userData.look)
  const scale = (o.scale ?? 1.6).toFixed(3)
  m.onBeforeCompile = (sh, r) => {
    if (prev) prev.call(m, sh, r)
    sh.uniforms.uPlate = { value: tex }
    sh.uniforms.uPlateK = { value: (o.k ?? 1) * 6 }
    sh.uniforms.uSeam = { value: o.seam ?? 0.45 }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlP;\nvarying vec3 vPlN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlP = transformed * ' + scale + ';\nvPlN = objectNormal;')
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>', 'uniform sampler2D uPlate; uniform float uPlateK; uniform float uSeam; varying vec3 vPlP; varying vec3 vPlN;',
        'vec3 plateBump(vec3 p, vec3 n, vec2 d, float f) {',
        '  vec3 sx = normalize(dFdx(p)), sy = normalize(dFdy(p)), r1 = cross(sy, n), r2 = cross(n, sx);',
        '  float det = dot(sx, r1) * f;',
        '  return normalize(abs(det) * n - sign(det) * (d.x * r1 + d.y * r2));',
        '}',
      ].join('\n'))
      .replace('#include <normal_fragment_begin>', [
        '#include <normal_fragment_begin>',
        '{ vec3 w = pow(abs(normalize(vPlN)), vec3(4.0)); w /= w.x + w.y + w.z;',
        '  float h = texture2D(uPlate, vPlP.yz).r * w.x + texture2D(uPlate, vPlP.xz).r * w.y + texture2D(uPlate, vPlP.xy).r * w.z;',
        '  float keep = ' + (glow ? 'vGlow' : '0.0') + ';',
        '  normal = normalize(mix(plateBump(-vViewPosition, normal, vec2(dFdx(h), dFdy(h)) * uPlateK, faceDirection), normal, keep));',
        '  float tone = mix(1.0 - uSeam, 1.0, smoothstep(0.14, 0.5, h)) * (0.92 + 0.16 * h);',
        '  diffuseColor.rgb *= mix(tone, 1.0, keep); }',
      ].join('\n'))
  }
  const baseKey = base.customProgramCacheKey ? base.customProgramCacheKey() : ''
  m.customProgramCacheKey = () => 'golem-plate-' + m.type + '-' + scale + (glow ? '-g-' : '-') + baseKey
  m.userData = { ...m.userData, look: base.userData && base.userData.look, plating: { scale: +scale, texture: tex } }
  return m
}
