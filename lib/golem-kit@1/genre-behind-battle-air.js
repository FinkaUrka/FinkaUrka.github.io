/*
 * genre-behind-battle-air.js: небо и листопад боя на технике по времени года (поверх genre-behind-sky.js, другие
 * жанры не меняются).
 *
 *   const sky = skyLook(G, T)
 *   const light = seasonSky(G, T, sky.light)   // до look3d: правит палитру сеттинга (sky.restore() вернёт её)
 *   const w = T.weather === 'leaves' ? makeLeaves(L) : makeWeather(L, T)
 *   w.update(dt, at)
 *
 * Снег: пасмурно, небо серо-белое, солнце без диска и слабое, свет от неба ровнее, туман белее (дистанции тумана
 * ставит вид боя, drawRange). Осень: небо теплее и мутнее. Лето и прочая погода: как было.
 * Листопад: плоские вытянутые листья (рыжие, жёлтые, красно-бурые) кувыркаются и медленно падают; одна сетка
 * экземпляров, один вызов отрисовки.
 */
// Пасмурное небо в снег и тёплая дымка осени: [небо, горизонт, солнце, доля].
const OVERCAST = { sky: '#c8ccd1', horizon: '#e8eaec', sun: '#f2f0ec', k: 0.94 }
const HAZE = { sky: '#c9c2ae', horizon: '#f0d6ae', k: 0.3 }
// Листья (sRGB): рыжий, жёлтый, красно-бурый, охра, бурый.
export const LEAF_COLORS = ['#d9782a', '#e6b437', '#a8401f', '#c98f2e', '#8a4a22']

// Пасмурно ли в этом бою: идёт снег (или метель зимой).
export function overcastOf(T) {
  return !!T && (T.weather === 'snow' || (T.seasonNow === 'winter' && (T.weather === 'storm' || T.weather === 'fog')))
}

// Цвета неба по времени года; mix(a, b, k) смешивает два цвета. Без палитры возвращает null.
export function seasonTones(T, S, mix) {
  if (!S || !mix) return null
  if (overcastOf(T)) return { sky: mix(S.sky, OVERCAST.sky, OVERCAST.k), horizon: mix(S.horizon, OVERCAST.horizon, OVERCAST.k), sun: OVERCAST.sun }
  if (T.seasonNow === 'autumn' && T.time !== 'night') return { sky: mix(S.sky, HAZE.sky, HAZE.k), horizon: mix(S.horizon, HAZE.horizon, HAZE.k) }
  return null
}

// Свет по времени года поверх света погоды: новый объект, исходный не меняется.
export function seasonLight(T, light) {
  if (overcastOf(T)) return { ...light, sunK: 0.42, hemiK: 1.3, cool: 0.18, warm: 0, sunDisc: false, clouds: false, haze: 1.5 }
  if (T.seasonNow === 'autumn' && T.time !== 'night') return { ...light, warm: Math.max(light.warm || 0, 0.28), sunK: (light.sunK || 1) * 0.9, haze: 1.35 }
  return light
}

// До look3d: палитра сеттинга на время сборки (sky.restore() из skyLook вернёт её) и свет.
export function seasonSky(G, T, light) {
  const S = G.looks && G.looks.settings ? G.looks.settings[T.setting] : null
  const tones = seasonTones(T, S, G.looks && G.looks.mix)
  if (tones) { Object.assign(S, tones); if (overcastOf(T)) delete S.clouds }
  return seasonLight(T, light)
}

// После look3d: в пасмурный день тени мягче (край шире).
export function softenShadows(L, T) {
  if (!overcastOf(T) || !L.sun || !L.sun.shadow) return
  L.sun.shadow.radius = Math.max(L.sun.shadow.radius || 1, 6)
}

// Листопад вокруг камеры.
export function makeLeaves(L) {
  const THREE = L.THREE, cam = L.camera
  const R = 20, H = 14, n = L.quality === 'low' ? 40 : 80
  const geo = new THREE.PlaneGeometry(0.16, 0.07)
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: true })
  const mesh = new THREE.InstancedMesh(geo, mat, n)
  mesh.frustumCulled = false
  mesh.name = 'battle-leaves'
  const c = new THREE.Color(), seed = []
  for (let i = 0; i < n; i++) {
    seed.push([(Math.random() - 0.5) * 2 * R, Math.random() * H, (Math.random() - 0.5) * 2 * R, Math.random() * 6.28, 0.35 + Math.random() * 0.35, 1 + Math.random() * 2])
    mesh.setColorAt(i, c.set(LEAF_COLORS[i % LEAF_COLORS.length]).multiplyScalar(0.8 + Math.random() * 0.25))
  }
  L.scene.add(mesh)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1)
  const wrap = (v) => ((v + R) % (2 * R) + 2 * R) % (2 * R) - R
  let t = 0
  return {
    mesh,
    update(dt, at) {
      t += dt
      const cx = at ? at.x : cam.position.x, cy = at ? at.y : cam.position.y - 6, cz = at ? at.z : cam.position.z
      for (let i = 0; i < n; i++) {
        const s = seed[i]
        // Падает медленно, раскачиваясь и уходя по ветру.
        s[1] -= s[4] * dt
        s[0] += (Math.sin(t * 0.9 + s[3]) * 0.5 + 0.35) * dt
        s[2] += Math.cos(t * 0.7 + s[3]) * 0.4 * dt
        if (s[1] < -1) s[1] += H
        P.set(cx + wrap(s[0] - cx), cy + s[1], cz + wrap(s[2] - cz))
        E.set(t * s[5] + s[3], t * s[5] * 0.7, Math.sin(t * 1.3 + s[3]) * 1.2)
        M.compose(P, Q.setFromEuler(E), S1)
        mesh.setMatrixAt(i, M)
      }
      mesh.instanceMatrix.needsUpdate = true
    },
    destroy() { L.scene.remove(mesh); geo.dispose(); mat.dispose() },
  }
}
