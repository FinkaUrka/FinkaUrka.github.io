/*
 * genre-world-sound.js: звук мира движка «3D-мир из-за спины»: упор на звуки, музыка тихо (как в городе:
 * cityMusicTrim, −9 дБ). Шаги героя по покрытию (трава, камень, земля, асфальт, песок, доски), бег чаще, присед тише;
 * окружение по виду мира: улица — гул машин и гомон; школа — гомон детей, мяч, звонок; парк и деревня — птицы,
 * ветер, вода; кладбище — ветер, вороны, далёкий колокол; лагерь — гул генератора, рация; лес — ветер в кронах,
 * птицы, ночью сова. Ночью сверчки, в дождь шум дождя. Нет звука набора (node) — молчит, не падает.
 *
 *   const amb = makeWorldSound(G, T)
 *   amb.update(dt, { surface, moving, run, crouch, x, z, near })   // near: жителей рядом (гомон)
 *   amb.stop()
 */
import { cityMusicTrim } from './genre-topdown-city-sound.js'

export const STEP = { grass: 'step_grass', path: 'step_stone', plaza: 'step_stone', asphalt: 'step', court: 'step', dirt: 'step_sand', field: 'step_sand', sand: 'step_sand', wood: 'step_wood', water: 'step_water' }
export const AMB_OF = { street: ['traffic', 'murmur'], school: ['murmur', 'birds'], park: ['birds', 'wind'], graveyard: ['wind', 'crows'], village: ['birds', 'wind'], camp: ['hum', 'wind'], forest: ['wind', 'birds'] }

export function makeWorldSound(G, T) {
  const SND = G && G.sound
  cityMusicTrim(G)
  const kind = T.world.kind, night = T.world.time === 'night', rain = T.world.weather === 'rain', beds = AMB_OF[kind] || ['wind']
  let nodes = null, dead = false, stepT = 0, evT = 2, syl = 0, cricketT = 0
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
    nodes = { wind: src(420, 0.6, 'lowpass'), traffic: src(300, 0.7, 'lowpass'), murmur: src(700, 1.3, 'bandpass'), rain: src(2600, 0.4, 'highpass') }
    if (beds.includes('hum')) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 58; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180; g.gain.value = 0.0001; o.connect(f); f.connect(g); g.connect(a.sfx); o.start(); nodes.hum = { s: o, g } }
  }
  function level(n, v, tc = 0.2) {
    if (!n) return
    const c = A().ctx, t = c.currentTime, g = n.g.gain
    g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(0.0001, v), t, tc); g.setTargetAtTime(0.0001, t + 0.5, 0.15)
  }
  // Короткий синтез: птица (свист вверх-вниз), ворона (хриплая пила), сверчок (быстрые щелчки), сова, колокол.
  function tone(type, f0, f1, dur, vol, flt) {
    const a = A()
    if (!a) return
    const c = a.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.03, dur / 4)); g.gain.setTargetAtTime(0.0001, t + dur * 0.6, dur * 0.25)
    if (flt) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = flt; b.Q.value = 3; o.connect(b); b.connect(g) } else o.connect(g)
    g.connect(a.sfx); o.start(t); o.stop(t + dur + 0.3)
  }
  const bird = () => { const f = 2400 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) setTimeout(() => tone('sine', f * (0.9 + Math.random() * 0.2), f * (1.2 + Math.random() * 0.4), 0.09 + Math.random() * 0.05, 0.018), i * 110) }
  const crow = () => { for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) setTimeout(() => tone('sawtooth', 620, 420, 0.28, 0.02, 900), i * 380) }
  const owl = () => { tone('sine', 420, 380, 0.4, 0.03); setTimeout(() => tone('sine', 440, 360, 0.7, 0.03), 520) }
  const bell = () => { for (const [f, v] of [[420, 0.02], [840, 0.008], [1260, 0.005]]) tone('sine', f, f * 0.99, 2.6, v) }
  const radio = () => { for (let i = 0; i < 5; i++) setTimeout(() => tone('square', 900 + Math.random() * 500, 700, 0.07, 0.006, 1800), i * 90) }
  function update(dt, st) {
    if (dead || !SND) return
    build()
    if (st.moving) {
      if ((stepT -= dt) <= 0) {
        stepT = st.run ? 0.29 : st.crouch ? 0.6 : 0.43
        SND.play(STEP[st.surface] || 'step_grass', { vol: (st.crouch ? 0.14 : 0.3) * (st.run ? 1.15 : 1) })
      }
    } else stepT = 0.05
    if (!nodes) return
    syl += dt
    const gust = 0.6 + 0.4 * Math.sin(syl * 0.37) * Math.sin(syl * 0.13 + 1)
    level(nodes.wind, beds.includes('wind') ? (kind === 'graveyard' || kind === 'forest' ? 0.05 : 0.025) * gust : 0.008 * gust)
    level(nodes.traffic, beds.includes('traffic') ? 0.05 : 0)
    const crowd = Math.min(4, st.near || 0) + (kind === 'school' ? 1.5 : 0)
    level(nodes.murmur, beds.includes('murmur') ? Math.min(0.03, 0.006 * crowd) * (0.55 + 0.45 * Math.abs(Math.sin(syl * 7.3) * Math.sin(syl * 3.1 + 1))) : 0, 0.06)
    level(nodes.rain, rain ? 0.05 : 0)
    if (nodes.hum) level(nodes.hum, 0.012)
    if ((evT -= dt) <= 0) {
      evT = 2.5 + Math.random() * 5
      const r = Math.random()
      if (night) { if (kind === 'forest' || kind === 'graveyard') { if (r < 0.35) owl(); else if (kind === 'graveyard' && r < 0.5) bell() } else if (kind === 'camp' && r < 0.4) radio() }
      else if (rain) { /* в дождь птицы молчат */ }
      else if (beds.includes('birds') && r < 0.75) bird()
      else if (beds.includes('crows') && r < 0.4) crow()
      else if (kind === 'graveyard' && r < 0.55) bell()
      else if (kind === 'camp' && r < 0.5) radio()
      else if (kind === 'school' && r < 0.3) SND.play('bounce', { vol: 0.12 })
      else if (kind === 'street' && r < 0.3) SND.play('horn', { vol: 0.12, dist: 30 })
    }
    if (night && kind !== 'street' && (cricketT -= dt) <= 0) { cricketT = 0.5 + Math.random() * 0.9; for (let i = 0; i < 3; i++) setTimeout(() => tone('sine', 4300, 4250, 0.03, 0.006), i * 45) }
  }
  function stop() { if (nodes && A()) { const t = A().ctx.currentTime; for (const n of Object.values(nodes)) { n.g.gain.cancelScheduledValues(t); n.g.gain.setTargetAtTime(0.0001, t, 0.1) } } }
  return { update, stop, dispose() { stop(); dead = true } }
}
