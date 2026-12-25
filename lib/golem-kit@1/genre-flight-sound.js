/*
 * genre-flight-sound.js: звук движка полётов genre-flight.js. Свой мотор по виду машины (реактивный гул и форсаж,
 * поршневой рокот винта, хлопки лопастей вертолёта, гул звездолёта, взмахи крыльев дракона), свист ветра от
 * скорости, очереди пушек, пуск ракеты, сигналы захвата и предупреждения, взрывы. Обороты не прыгают: цель
 * плавно (подъём ~0,6/с, спад ~0,45/с), звук догоняет её за ~0,35 с. Записи набора (golem-sfx@1: smg, rifle,
 * laser, explode, blast, debris, hit_metal) кладутся слоем, если пришли. Нет звука (node, тесты): всё молчит.
 *
 *   const snd = makeFlightSound(G)
 *   snd.motor(kind)                                   // jet | prop | heli | ship | creature
 *   snd.update(dt, { thr, speed, max, boost, alive, on, cloud, flap })   // каждый кадр
 *   snd.guns(on, kind)                                 // очередь игрока: cannon | mg | laser | fire
 *   snd.shot(kind, dist)  snd.missile(me)  snd.boom({ big, dist, water })  snd.hit(k)  snd.hurt(k)  snd.flare()
 *   snd.tones({ lock: '' | 'locking' | 'locked', warn: '' | 'lock' | 'missile', stall, pullUp })
 *   snd.pause(); snd.stop()
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Голоса моторов: base (Гц основного тона на холостых), top (на полной), whine (свист турбины), roar (шум), pulse (Гц
// импульсов: винт, лопасти, взмахи), level.
const VOICES = {
  jet: { base: 55, top: 120, whine: [900, 2600], roar: 0.5, pulse: 0, level: 0.9 },
  prop: { base: 38, top: 92, whine: [0, 0], roar: 0.25, pulse: 1, level: 0.85 },
  heli: { base: 70, top: 110, whine: [1200, 1900], roar: 0.2, pulse: 1, level: 0.85 },
  ship: { base: 48, top: 96, whine: [420, 880], roar: 0.15, pulse: 0, level: 0.7 },
  creature: { base: 0, top: 0, whine: [0, 0], roar: 0, pulse: 1, level: 0.6 },
}

export function makeFlightSound(G) {
  const SND = G && G.sound
  const core = () => (SND && SND._core && SND._core.A && SND._core.A.ctx && SND._core.A.sfx ? SND._core.A : null)
  let eng = null, want = null, dead = false, noise = null, rev = 0, flapT = 0
  let gun = null, tone = null

  function noiseBuf(c) {
    if (noise) return noise
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0)
    let last = 0
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3 }
    return (noise = b)
  }
  const filt = (c, type, f, q = 0.7) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x }

  function build(id) {
    const A = core()
    if (!A || dead) return null
    const c = A.ctx, e = VOICES[id], out = c.createGain()
    out.gain.value = 0
    out.connect(A.sfx)
    const src = []
    const gain = (v = 0, to = out) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }
    const nz = c.createBufferSource(); nz.buffer = noiseBuf(c); nz.loop = true; src.push(nz)
    // Ветер: шум в полосе, громче и выше со скоростью (есть у всех).
    const windF = filt(c, 'bandpass', 500, 0.6), wind = gain()
    nz.connect(windF).connect(wind)
    // Рёв (сопло, выхлоп): тёмный шум; форсаж: отдельный низкий рокот.
    const roarF = filt(c, 'lowpass', 300, 0.8), roar = gain(), burnF = filt(c, 'lowpass', 140, 1.2), burn = gain()
    nz.connect(roarF).connect(roar); nz.connect(burnF).connect(burn)
    // Основной тон мотора: две пилы чуть врозь, через фильтр.
    let osc = null, osc2 = null, toneF = null, body = null
    if (e.base) {
      osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = e.base
      osc2 = c.createOscillator(); osc2.type = 'sawtooth'; osc2.frequency.value = e.base * 1.012
      toneF = filt(c, 'lowpass', 400, 1.1); body = gain()
      osc.connect(toneF); osc2.connect(toneF); toneF.connect(body)
      src.push(osc, osc2)
    }
    // Свист турбины.
    let wh = null, whG = null
    if (e.whine[0]) { wh = c.createOscillator(); wh.type = 'triangle'; wh.frequency.value = e.whine[0]; whG = gain(); wh.connect(whG); src.push(wh) }
    // Импульсы: винт и лопасти рубят звук (амплитудная модуляция частотой лопастей).
    let chop = null, chopG = null, chopNode = null
    if (e.pulse && id !== 'creature') {
      chopNode = c.createGain(); chopNode.gain.value = 0.5; chopNode.connect(out)
      chop = c.createOscillator(); chop.type = id === 'heli' ? 'sawtooth' : 'square'; chop.frequency.value = id === 'heli' ? 18 : 40
      chopG = c.createGain(); chopG.gain.value = 0.45
      chop.connect(chopG).connect(chopNode.gain)
      const slap = filt(c, 'bandpass', id === 'heli' ? 180 : 260, 0.9)
      nz.connect(slap).connect(chopNode)
      if (body) { body.disconnect(); body.connect(chopNode) }
      src.push(chop)
    }
    const t = c.currentTime
    for (const s of src) s.start(t)
    return { id, e, out, src, wind, windF, roar, roarF, burn, osc, osc2, toneF, body, wh, whG, chop, chopNode }
  }
  function motor(kind) {
    want = VOICES[kind] ? kind : 'jet'
    if (eng && eng.id !== want) { drop(eng); eng = null }
    rev = 0
  }
  function drop(n) {
    const A = core()
    if (!n || !A) return
    const t = A.ctx.currentTime
    n.out.gain.cancelScheduledValues(t)
    n.out.gain.setTargetAtTime(0, t, 0.1)
    for (const s of n.src) { try { s.stop(t + 0.6) } catch (_) {} }
  }

  // st: thr 0..1.35, speed м/с, max (наибольшая скорость машины), boost, alive, on (игра идёт), cloud 0..1, flap 0..1.
  function update(dt, st) {
    if (dead || !want) return
    if (!eng) eng = build(want)
    if (!eng) return
    const A = core(), c = A.ctx, t = c.currentTime, e = eng.e, tau = 0.35
    const on = st.on && st.alive ? 1 : 0
    const goal = on ? clamp((st.thr || 0) / 1.35, 0, 1) : 0
    rev += clamp(goal - rev, -0.45 * dt, 0.6 * dt)
    const sp = clamp((st.speed || 0) / Math.max(1, st.max || 1), 0, 1.4)
    eng.out.gain.setTargetAtTime(on ? e.level : 0, t, on ? 0.25 : 0.6)
    eng.windF.frequency.setTargetAtTime(380 + 1500 * sp, t, 0.4)
    eng.wind.gain.setTargetAtTime(0.03 + 0.22 * sp * sp + (st.cloud || 0) * 0.08, t, 0.4)
    eng.roarF.frequency.setTargetAtTime(220 + 600 * rev, t, tau)
    eng.roar.gain.setTargetAtTime(e.roar * (0.05 + 0.22 * rev), t, tau)
    eng.burn.gain.setTargetAtTime(st.boost && want !== 'creature' ? 0.35 : 0, t, st.boost ? 0.25 : 0.5)
    if (eng.osc) {
      const f = e.base + (e.top - e.base) * rev
      eng.osc.frequency.setTargetAtTime(f, t, tau); eng.osc2.frequency.setTargetAtTime(f * 1.012, t, tau)
      eng.toneF.frequency.setTargetAtTime(260 + 900 * rev, t, tau)
      eng.body.gain.setTargetAtTime(0.05 + 0.07 * rev, t, tau)
    }
    if (eng.wh) { eng.wh.frequency.setTargetAtTime(e.whine[0] + (e.whine[1] - e.whine[0]) * rev, t, 0.5); eng.whG.gain.setTargetAtTime(0.006 + 0.016 * rev, t, 0.5) }
    if (eng.chop) eng.chop.frequency.setTargetAtTime(want === 'heli' ? 15 + 7 * rev : 22 + 60 * rev, t, tau)
    // Дракон: взмах крыльев шумом, частота от тяги.
    if (want === 'creature' && on) {
      const rate = 0.7 + 1.6 * clamp(st.flap != null ? st.flap : rev, 0, 1.3)
      flapT -= dt * rate
      if (flapT <= 0 && (st.thr || 0) > 0.2) { flapT = 1; whoosh(0.22 + 0.2 * rev, 260, 0.35) }
    }
  }
  function whoosh(vol, f, dur) {
    const A = core()
    if (!A) return
    const c = A.ctx, t = c.currentTime
    const s = c.createBufferSource(); s.buffer = noiseBuf(c)
    const bp = filt(c, 'bandpass', f, 0.8), g = c.createGain()
    bp.frequency.setValueAtTime(f, t); bp.frequency.exponentialRampToValueAtTime(f * 2.2, t + dur * 0.4); bp.frequency.exponentialRampToValueAtTime(f * 0.8, t + dur)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    s.connect(bp).connect(g).connect(A.sfx)
    s.start(t, Math.random()); s.stop(t + dur + 0.05)
  }

  // ---------- оружие ----------
  // Очередь игрока: свой ровный «треск» частотой выстрелов (без сотни отдельных звуков в секунду) и слой записи.
  const ROF = { cannon: 15, mg: 14, laser: 9, fire: 3.5 }
  function guns(on, kind) {
    const A = core()
    if (!A) return
    const c = A.ctx, t = c.currentTime
    if (on && !gun) {
      const k = ROF[kind] ? kind : 'mg'
      const out = c.createGain(); out.gain.value = 0; out.connect(A.sfx)
      const gate = c.createGain(); gate.gain.value = 0.5; gate.connect(out)
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = ROF[k]
      const depth = c.createGain(); depth.gain.value = 0.5
      lfo.connect(depth).connect(gate.gain)
      const nz = c.createBufferSource(); nz.buffer = noiseBuf(c); nz.loop = true
      const bp = filt(c, k === 'laser' ? 'highpass' : 'bandpass', k === 'cannon' ? 520 : k === 'laser' ? 1800 : 900, 0.9)
      nz.connect(bp).connect(gate)
      const src = [lfo, nz]
      if (k === 'cannon') {
        const lo = c.createOscillator(); lo.type = 'sawtooth'; lo.frequency.value = ROF[k] * 4
        const lg = c.createGain(); lg.gain.value = 0.25
        lo.connect(filt(c, 'lowpass', 220)).connect(lg).connect(gate); src.push(lo)
      }
      if (k === 'laser') {
        const z = c.createOscillator(); z.type = 'square'; z.frequency.value = 640
        const zg = c.createGain(); zg.gain.value = 0.12
        z.connect(zg).connect(gate); src.push(z)
      }
      for (const s of src) s.start(t)
      out.gain.setTargetAtTime(k === 'fire' ? 0.18 : 0.32, t, 0.02)
      gun = { out, src, kind: k, t: 0 }
      if (k === 'fire') whoosh(0.4, 340, 0.5)
    } else if (!on && gun) {
      const g = gun; gun = null
      g.out.gain.setTargetAtTime(0, t, 0.04)
      for (const s of g.src) { try { s.stop(t + 0.3) } catch (_) {} }
    }
  }
  const play = (name, o) => { if (SND && SND.play) SND.play(name, o) }
  // Чужая очередь вблизи: запись набора тише и глуше.
  function shot(kind, dist) {
    const near = clamp(1 - dist / 900, 0, 1)
    if (near <= 0.05) return
    if (kind === 'laser') play('laser', { vol: 0.25 * near })
    else if (kind === 'fire') whoosh(0.25 * near, 300, 0.4)
    else play(kind === 'cannon' ? 'smg' : 'rifle', { vol: 0.22 * near, pitch: -4, auto: true })
  }
  // Пуск ракеты: шипящий рёв, уходящий вверх.
  function missile(me) { whoosh(me ? 0.55 : 0.3, 500, 1.3); if (me) play('blast', { vol: 0.25, pitch: 6 }) }
  function thump(o) {
    const A = core()
    if (!A) return
    const c = A.ctx, d = o.dist || 0, t = c.currentTime + Math.min(3, d / 340), far = clamp(d / 2500, 0, 1)
    const v = (o.vol || 1) * (1 - far * 0.85)
    if (v < 0.01) return
    const lp = filt(c, 'lowpass', (o.cut || 1200) * (1 - far * 0.7)); lp.connect(A.sfx)
    const osc = c.createOscillator(); osc.type = 'sine'
    osc.frequency.setValueAtTime(o.f0 || 70, t); osc.frequency.exponentialRampToValueAtTime(o.f1 || 30, t + 0.6)
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.6 * v, t + 0.015); og.gain.exponentialRampToValueAtTime(0.0001, t + (o.body || 1))
    osc.connect(og).connect(lp)
    const nz = c.createBufferSource(); nz.buffer = noiseBuf(c)
    const nf = filt(c, 'lowpass', 1600); nf.frequency.setValueAtTime(o.n0 || 1600, t); nf.frequency.exponentialRampToValueAtTime(110, t + (o.tail || 2))
    const ng = c.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.5 * v, t + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, t + (o.tail || 2))
    nz.connect(nf).connect(ng).connect(lp)
    osc.start(t); osc.stop(t + (o.body || 1) + 0.1); nz.start(t, Math.random()); nz.stop(t + (o.tail || 2) + 0.1)
  }
  function boom(o = {}) {
    const d = o.dist || 0, near = clamp(1 - d / 2500, 0.05, 1)
    if (o.water) { whoosh(0.4 * near, 700, 1.2); thump({ dist: d, vol: 0.5, f0: 60, tail: 1.4, n0: 900 }); return }
    play(o.big ? 'blast' : 'explode', { vol: (o.big ? 1 : 0.65) * near })
    thump({ dist: d, vol: o.big ? 1.2 : 0.6, f0: o.big ? 58 : 80, body: o.big ? 1.4 : 0.8, tail: o.big ? 3 : 1.6 })
    if (o.big && d < 1200) setTimeout(() => play('debris', { vol: 0.45 * near }), 240)
  }
  // Своё попадание по врагу: короткий звонкий щелчок; попали по мне: глухой удар по обшивке.
  function hit(k = 1) { play('hit_metal', { vol: 0.45 * k, pitch: 3 }) }
  function hurt(k = 1) { play('hit_metal', { vol: 0.8 * k, pitch: -6 }); thump({ dist: 0, vol: 0.35 * k, f0: 110, f1: 50, body: 0.25, tail: 0.4, n0: 2400 }) }
  function flare() { whoosh(0.3, 1400, 0.6); setTimeout(() => whoosh(0.22, 1700, 0.5), 120) }

  // ---------- сигналы кабины ----------
  // Два канала: свой захват (прерывистый писк, потом ровный тон) и тревога (нас ведут: редкий низкий писк; ракета:
  // частый высокий). Сваливание и «вверх» звучат в канале тревоги, если она молчит.
  function tones(st) {
    const A = core()
    if (!A || dead) return
    const c = A.ctx, t = c.currentTime
    if (!tone) {
      const mk = () => {
        const out = c.createGain(); out.gain.value = 0; out.connect(A.sfx)
        const gate = c.createGain(); gate.gain.value = 0; gate.connect(out)
        const o = c.createOscillator(); o.type = 'square'; o.frequency.value = 1000
        const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 4
        const d = c.createGain(); d.gain.value = 0.5
        const bias = c.createConstantSource ? c.createConstantSource() : null
        lfo.connect(d).connect(gate.gain)
        if (bias) { bias.offset.value = 0.5; bias.connect(gate.gain); bias.start(t) }
        o.connect(filt(c, 'lowpass', 2600)).connect(gate)
        o.start(t); lfo.start(t)
        return { out, o, lfo, d, bias }
      }
      tone = { lock: mk(), warn: mk(), lk: '', wn: '' }
    }
    const set = (ch, f, rate, solid, vol) => {
      ch.o.frequency.setTargetAtTime(f, t, 0.01)
      ch.lfo.frequency.setTargetAtTime(rate || 1, t, 0.01)
      ch.d.gain.setTargetAtTime(solid ? 0 : 0.5, t, 0.01)
      ch.out.gain.setTargetAtTime(vol, t, 0.03)
    }
    const lk = st.lock || ''
    if (lk !== tone.lk) { tone.lk = lk; if (lk === 'locked') set(tone.lock, 1650, 1, true, 0.05); else if (lk === 'locking') set(tone.lock, 1100, 5, false, 0.045); else set(tone.lock, 1000, 1, false, 0) }
    const wn = st.warn === 'missile' ? 'missile' : st.warn === 'lock' ? 'lock' : st.pullUp ? 'pull' : st.stall ? 'stall' : ''
    if (wn !== tone.wn) {
      tone.wn = wn
      if (wn === 'missile') set(tone.warn, 1300, 9, false, 0.07)
      else if (wn === 'lock') set(tone.warn, 760, 2.5, false, 0.055)
      else if (wn === 'pull') set(tone.warn, 620, 3, false, 0.06)
      else if (wn === 'stall') set(tone.warn, 420, 6, false, 0.05)
      else set(tone.warn, 600, 1, false, 0)
    }
  }
  function quietTones() { if (tone) { const A = core(); if (A) for (const ch of [tone.lock, tone.warn]) ch.out.gain.setTargetAtTime(0, A.ctx.currentTime, 0.03); tone.lk = tone.wn = '' } }
  function stop() { dead = true; drop(eng); eng = null; guns(false); quietTones() }
  function pause() { if (eng) { drop(eng); eng = null } guns(false); quietTones() }
  return { motor, update, guns, shot, missile, boom, hit, hurt, flare, tones, pause, stop, get on() { return !!eng } }
}
