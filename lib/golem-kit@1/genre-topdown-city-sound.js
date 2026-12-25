/*
 * genre-topdown-city-sound.js: звук улицы города (genre-topdown.js, arena 'city'). Дима 28.11.2026: «музыка опять
 * супер громкая, хотя в таких играх упор на звуки, а не на музыку».
 *
 *   cityMusicTrim(G)                        // музыка города на CITY_MUSIC_DB тише звуков (громкость игрока та же);
 *                                           // прежний уровень: globalThis.GOLEM_CITY_MUSIC = 'old' до запуска
 *   const amb = makeCityAmbience(G)          // звуки улицы
 *   amb.update(dt, { x, z, foot, moving, run, surface, cars, peds, stars, cops, mine })   // каждый шаг игры
 *   amb.stop()                               // меню, конец
 *
 * Что звучит (всё через шину звуков набора: ползунок «Звуки», ограничитель):
 * - гул потока: низкий шум, громче, когда рядом едут машины (скорость и расстояние), и моторы двух ближних машин;
 * - гудки ближних машин потока изредка, сирена вдали раз в полминуты-минуту, в погоне — сирена ближней полиции;
 * - шаги героя пешком по покрытию: асфальт, плитка тротуара, газон сквера; бег чаще;
 * - гомон прохожих: шум в полосе голоса со слоговой дрожью, громче в толпе, и короткие реплики рядом;
 * - визг шин своей машины в заносе (st.slip — снос вбок, м/с): узкая полоса шума, громче с заносом.
 * Нет звука набора (тест под node) — молчит, не падает. Шум и реплики свои: узлы Web Audio в шину звуков набора.
 *
 * Звуки Lumina SFX (01.12.2026, для сравнения «прежний / новый», demo-sfx-city.html): тема с sfx Lumina
 * (genre-topdown-city-lumina.js withLumina: ?gsfx=lumina или поле темы sfx: 'lumina') — makeCityAmbience(G, T)
 * берёт записи вместо синтеза: гул потока и моторы ближних машин, шаги, гудки, сирены (у машины, что её включила),
 * визг шин, огонь у горящих машин; мотор своей машины amb.engine(o) петлями по оборотам; amb.play(key, o, e) —
 * звук события города (horn siren crash enter exit), false — звучит прежний. Гомон прохожих прежний (в Lumina нет).
 * С Lumina шумов потока и визга синтезом нет (не строятся: узлов меньше); T.sfx.legacy — вид Lumina до правки 01.12.
 */
import { makeLuminaStreet } from './genre-topdown-city-lumina.js'
// Город был −9 дБ к прежнему уровню музыки; с 28.11 весь набор тише на 8 дБ (audio.js MUS), город — ещё на 1 дБ.
// Прежние уровни разом: GOLEM_MUSIC_LEVEL = 'old' и GOLEM_CITY_MUSIC = 'old'.
export const CITY_MUSIC_DB = globalThis.GOLEM_MUSIC_LEVEL === 'old' ? -9 : -1

export function cityMusicTrim(G) {
  const M = G && G.sound && G.sound.music
  if (M && typeof M.trim === 'function') M.trim(globalThis.GOLEM_CITY_MUSIC === 'old' ? 0 : CITY_MUSIC_DB)
}

// Уровни: гул потока, гомон, моторы ближних машин (их громкость в конструкторе Golem.sound.engine).
export const AMB = { traffic: 0.055, trafficBase: 0.01, murmur: 0.035, engine: 0.5, engineR: 24, step: 0.3, horn: 0.32, siren: 0.2, skid: 0.12 }

/** Громкость гула по машинам: cars [{ x, z, v }], слушатель (x, z). 0..1,5. */
export function trafficLevel(cars, x, z) {
  let s = 0
  for (const c of cars) { const d2 = (c.x - x) ** 2 + (c.z - z) ** 2; if (d2 < 2500) s += Math.min(1, Math.abs(c.v) / 17) / (1 + d2 / 60) }
  return Math.min(1.5, s)
}
/** Сколько прохожих «слышно» (вес по расстоянию): peds [{ x, z }]. */
export function crowdLevel(peds, x, z) {
  let s = 0
  for (const p of peds) { const d2 = (p.x - x) ** 2 + (p.z - z) ** 2; if (d2 < 400) s += 1 / (1 + d2 / 25) }
  return s
}

export function makeCityAmbience(G, T) {
  const SND = G && G.sound
  let nodes = null, dead = false, stepT = 0, hornT = 6, sirenT = 20 + Math.random() * 25, chatT = 2, copT = 0, syl = 0
  const engines = []
  const lum = SND && T && T.sfx && T.sfx.kind === 'lumina' && T.sfx.base ? makeLuminaStreet(G, T.sfx.base, { legacy: !!T.sfx.legacy }) : null
  const A = () => (SND && SND._core && SND._core.A && SND._core.A.ctx && SND._core.A.sfx ? SND._core.A : null)
  function build() {
    const a = A()
    if (nodes || dead || !a) return
    const c = a.ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const src = (f, q, type) => {
      const s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain()
      s.buffer = buf; s.loop = true; s.loopStart = Math.random(); flt.type = type; flt.frequency.value = f; flt.Q.value = q; g.gain.value = 0.0001
      s.connect(flt); flt.connect(g); g.connect(a.sfx); s.start()
      return { s, flt, g }
    }
    nodes = lum ? { murmur: src(650, 1.3, 'bandpass') } : { traffic: src(320, 0.7, 'lowpass'), murmur: src(650, 1.3, 'bandpass'), skid: src(1650, 5, 'bandpass') }
    // Второй пик голоса у гомона: та же полоса выше.
    const f2 = c.createBiquadFilter()
    f2.type = 'peaking'; f2.frequency.value = 1500; f2.Q.value = 1.4; f2.gain.value = 6
    nodes.murmur.flt.disconnect(); nodes.murmur.flt.connect(f2); f2.connect(nodes.murmur.g)
  }
  // Цель громкости шины: без следующего шага (пауза, вкладка в фоне) через 0,4 с тишина.
  function level(n, v, tc = 0.15) {
    const c = A().ctx, t = c.currentTime, g = n.g.gain
    g.cancelScheduledValues(t)
    g.setTargetAtTime(Math.max(0.0001, v), t, tc)
    g.setTargetAtTime(0.0001, t + 0.4, 0.12)
  }
  // Короткая реплика: «голос» пилой через две полосы, высота плывёт.
  function chatter(vol) {
    const a = A()
    if (!a || vol < 0.004) return
    const c = a.ctx, t = c.currentTime, o = c.createOscillator(), b1 = c.createBiquadFilter(), b2 = c.createBiquadFilter(), g = c.createGain(), dur = 0.18 + Math.random() * 0.35
    const f0 = Math.random() < 0.5 ? 120 + Math.random() * 50 : 190 + Math.random() * 70
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * (0.85 + Math.random() * 0.35), t + dur)
    b1.type = 'bandpass'; b1.frequency.value = 500 + Math.random() * 400; b1.Q.value = 4
    b2.type = 'bandpass'; b2.frequency.value = 1300 + Math.random() * 900; b2.Q.value = 5
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.04); g.gain.setTargetAtTime(0.0001, t + dur * 0.7, 0.05)
    o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g); g.connect(a.sfx)
    o.start(t); o.stop(t + dur + 0.3)
  }
  function update(dt, st) {
    if (dead || !SND) return
    build()
    const on = !!nodes
    // Шаги героя пешком: по покрытию.
    if (st.foot && st.moving) {
      if ((stepT -= dt) <= 0) {
        stepT = st.run ? 0.29 : 0.42
        if (lum) lum.step(st.surface, st.run)
        else SND.play(st.surface === 'road' ? 'step' : st.surface === 'grass' ? 'step_grass' : 'step_stone', { vol: AMB.step * (st.run ? 1.15 : 1) })
      }
    } else stepT = 0.05
    const cars = st.cars || [], peds = st.peds || [], tl = trafficLevel(cars, st.x, st.z)
    if (on) {
      if (!lum) level(nodes.traffic, AMB.trafficBase + AMB.traffic * tl)
      // Гомон: слоговая дрожь (громкость скачет 6-8 раз в секунду).
      syl += dt
      const crowd = crowdLevel(peds, st.x, st.z), wob = 0.55 + 0.45 * Math.abs(Math.sin(syl * 7.3) * Math.sin(syl * 3.1 + 1))
      level(nodes.murmur, Math.min(AMB.murmur, 0.006 * crowd) * wob, 0.06)
      if ((chatT -= dt) <= 0) { chatT = 0.6 + Math.random() * (crowd > 2 ? 1.2 : 3.5); if (crowd > 0.6) chatter(Math.min(0.05, 0.012 * crowd)) }
      const sk = st.slip > 3 ? Math.min(AMB.skid, (st.slip - 3) * 0.03) : 0
      if (!lum) level(nodes.skid, sk * (0.85 + 0.15 * Math.sin(syl * 31)), 0.04)
    }
    // Lumina: поток, моторы ближних, сирены, огонь, визг и гудки записями (genre-topdown-city-lumina.js).
    if (lum) { lum.update(dt, st, tl); return }
    // Моторы двух ближних едущих машин потока (своя машина звучит отдельно, в genre-topdown-city-feel.js).
    const near = cars.filter((c) => c !== st.mine && Math.abs(c.v) > 1).map((c) => ({ c, d: Math.hypot(c.x - st.x, c.z - st.z) })).filter((q) => q.d < AMB.engineR).sort((a, b) => a.d - b.d).slice(0, 2)
    for (let i = 0; i < 2; i++) {
      const q = near[i]
      if (!q) { if (engines[i]) { engines[i].stop(); engines[i] = null } continue }
      if (!engines[i] && SND.engine) engines[i] = SND.engine({ kind: 'car', vol: 0.0001 })
      const e = engines[i]
      if (!e) continue
      e.vol = AMB.engine * (1 - q.d / AMB.engineR) ** 2; e.last = -1
      e.set(Math.min(1, Math.abs(q.c.v) / 17))
    }
    // Гудок ближней машины потока, сирена вдали; в погоне сирена ближней полиции.
    if ((hornT -= dt) <= 0) {
      hornT = 7 + Math.random() * 12
      if (near[0] && near[0].d < 22) SND.play('horn', { vol: AMB.horn, dist: near[0].d, pitch: (Math.random() - 0.5) * 3 })
    }
    if (st.stars > 0 && st.cops && st.cops.length) {
      if ((copT -= dt) <= 0) { copT = 3.2; const d = Math.min(...st.cops.map((c) => Math.hypot(c.x - st.x, c.z - st.z))); if (d < 60) SND.play('siren', { vol: AMB.siren * 1.6, dist: d }) }
    } else if ((sirenT -= dt) <= 0) { sirenT = 30 + Math.random() * 35; SND.play('siren', { vol: AMB.siren, dist: 55 + Math.random() * 30 }) }
  }
  // Мотор своей машины (genre-topdown-city-feel.js): петли Lumina по оборотам или прежний синтез набора.
  function engine(o) { return lum ? lum.engine(o) : SND && SND.engine ? SND.engine(o) : null }
  // Звук события города: true — дан записью Lumina, false — играет прежний.
  function play(key, o, e) { return !!lum && !dead && lum.play(key, o, e) }
  function stop() {
    if (lum) lum.stop()
    for (let i = 0; i < engines.length; i++) if (engines[i]) { engines[i].stop(); engines[i] = null }
    if (nodes && A()) { const t = A().ctx.currentTime; for (const n of [nodes.traffic, nodes.murmur, nodes.skid]) if (n) { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0.0001, t, 0.1) } }
  }
  function dispose() { stop(); dead = true; if (nodes) { try { for (const n of [nodes.traffic, nodes.murmur, nodes.skid]) if (n) n.s.stop() } catch (_) {} nodes = null } }
  return { update, stop, dispose, engine, play, lumina: !!lum }
}
