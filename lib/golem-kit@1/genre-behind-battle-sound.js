/*
 * genre-behind-battle-sound.js: звук режима «бой на технике» (genre-behind-battle-*.js). Свой мотор вместо гоночного
 * Golem.sound.engine (тот для гонок: обороты прыгают, как у машины на светофоре) и тяжёлые выстрелы и взрывы.
 *
 *   const snd = makeBattleSound(G)
 *   snd.motor(kind, cls)                        // свой мотор: tank | truck | car | buggy
 *   snd.update(dt, { throttle, speed, top, turn, track, boost, alive, on })   // каждый кадр
 *   snd.shot(gun, { me, dist })                 // выстрел: cannon | mg | rockets
 *   snd.boom({ big, dist })  snd.clank(k)  snd.ricochet(k)  snd.hit(k)  snd.reload(gun)
 *   snd.stop()
 *
 * Мотор (по мотивам процедурного звука танковых аренных игр, свой код): петля выхлопа из импульсов по цилиндрам
 * (дизельный «бубнёж» с неровными тактами), играется быстрее на оборотах; поверх низкий гул, стук дизеля, у танка
 * лязг траков частотой звеньев по скорости гусениц и визг траков в повороте, на месте ровный холостой рокот.
 * Обороты не прыгают: цель оборотов плавно (подъём ~0,7/с, спад ~0,5/с), звук догоняет её за ~0,3 с.
 * Записи набора (golem-sfx@1: cannon, explode, hit_metal, ricochet, rifle) кладутся слоем, если пришли; под ними
 * свой низ (удар и хвост грома), чтобы пушка была тяжёлой. Нет звука (node, тесты): всё молчит, не падает.
 */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// Голоса моторов: холостые такты (Гц выхлопа), максимум, цилиндры, неровность, доля стука, яркость, резонансы корпуса,
// гусеницы (частота звеньев на м/с, громкость, визг), громкость.
const VOICES = {
  tank: { idle: 26, max: 62, cyl: 12, lope: 0.22, diesel: 0.55, bright: 520, body: [70, 140], tracks: { rate: 2.6, level: 1, squeal: 1 }, level: 1 },
  truck: { idle: 32, max: 78, cyl: 6, lope: 0.18, diesel: 0.5, bright: 760, body: [95, 210], tracks: null, level: 0.85 },
  car: { idle: 42, max: 120, cyl: 8, lope: 0.28, diesel: 0.15, bright: 1100, body: [120, 260], tracks: null, level: 0.75 },
  buggy: { idle: 55, max: 150, cyl: 4, lope: 0.35, diesel: 0.1, bright: 1500, body: [160, 340], tracks: null, level: 0.7 },
}

export function makeBattleSound(G) {
  const SND = G && G.sound
  const core = () => (SND && SND._core && SND._core.A && SND._core.A.ctx && SND._core.A.sfx ? SND._core.A : null)
  let eng = null, want = null, dead = false, noise = null, rev = 0
  const cycles = new Map()

  function noiseBuf(c) {
    if (noise) return noise
    const n = c.sampleRate * 2, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0)
    let last = 0
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3 }
    return (noise = b)
  }
  // Петля выхлопа: импульс давления на каждый такт, цилиндры чуть разные (неровный дизельный ритм), всплеск шума
  // сгорания поверх. Быстрее проигранная: тот же мотор на оборотах.
  function cycleBuf(c, id) {
    if (cycles.has(id)) return cycles.get(id)
    const e = VOICES[id], stroke = c.sampleRate / e.idle, firings = e.cyl * 4, n = Math.round(stroke * firings)
    const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0)
    let seed = id.length * 977 + 13
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const strength = Array.from({ length: e.cyl }, () => 1 + e.lope * (r() * 2 - 1))
    const decay = stroke * 0.3, burst = stroke * 0.14, span = Math.ceil(decay * 6)
    for (let f = 0; f < firings; f++) {
      const a = strength[f % e.cyl] * (1 + 0.3 * e.lope * (r() * 2 - 1))
      const start = Math.round((f + 0.04 * (r() * 2 - 1)) * stroke) + n
      for (let i = 0; i < span; i++) d[(start + i) % n] += a * (Math.exp(-i / decay) + e.diesel * (r() * 2 - 1) * Math.exp(-i / burst))
    }
    let mean = 0, peak = 0
    for (let i = 0; i < n; i++) mean += d[i] / n
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs((d[i] -= mean)))
    for (let i = 0; i < n; i++) d[i] /= peak || 1
    cycles.set(id, b)
    return b
  }

  function build(id) {
    const A = core()
    if (!A || dead) return null
    const c = A.ctx, e = VOICES[id], out = c.createGain()
    out.gain.value = 0
    out.connect(A.sfx)
    const src = []
    const filt = (type, f, q = 0.7, g = 0) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; x.gain.value = g; return x }
    const gain = (v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(out); return g }
    const loop = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; src.push(s); return s }
    // Выхлоп: петля -> яркость -> два резонанса корпуса -> мягкое насыщение.
    const ex = loop(cycleBuf(c, id)), tone = filt('lowpass', 260, 0.8)
    const shaper = c.createWaveShaper(), curve = new Float32Array(512)
    for (let i = 0; i < 512; i++) curve[i] = Math.tanh(1.8 * ((i / 511) * 2 - 1))
    shaper.curve = curve
    const drone = gain(), knock = gain(), rumble = gain(), tracks = gain(), squeal = gain()
    ex.connect(tone); tone.connect(filt('peaking', e.body[0], 2.2, 9)).connect(filt('peaking', e.body[1], 2.5, 6)).connect(shaper).connect(drone)
    ex.connect(filt('bandpass', 1500 + 900 * e.diesel, 0.7)).connect(knock)
    const nz = loop(noiseBuf(c))
    nz.connect(filt('lowpass', 1.6 * e.body[0])).connect(rumble)
    // Траки: звенья бьют по ведущему колесу одно за другим (шум в полосе металла, модуляция частотой звеньев).
    let clank = null
    if (e.tracks) {
      const links = c.createGain(); links.gain.value = 0.5
      clank = c.createOscillator(); clank.type = 'square'; clank.frequency.value = 3; src.push(clank)
      const depth = c.createGain(); depth.gain.value = 0.48
      clank.connect(depth).connect(links.gain)
      nz.connect(filt('bandpass', 950, 1.3)).connect(links).connect(tracks)
      nz.connect(filt('bandpass', 2600, 18)).connect(squeal)
    }
    const t = c.currentTime
    for (const s of src) s.start(t)
    return { id, e, out, ex, tone, drone, knock, rumble, tracks, squeal, clank, src }
  }

  function motor(kind, cls) {
    want = VOICES[kind] ? kind : 'tank'
    if (eng && eng.id !== want) { drop(eng); eng = null }
    rev = 0
  }
  function drop(n) {
    const A = core()
    if (!n || !A) return
    const t = A.ctx.currentTime
    n.out.gain.cancelScheduledValues(t)
    n.out.gain.setTargetAtTime(0, t, 0.08)
    for (const s of n.src) { try { s.stop(t + 0.5) } catch (_) {} }
  }

  // st: throttle -1..1, speed м/с, top наибольшая, turn рад/с корпуса, track м/с гусениц, boost, alive, on (игра идёт).
  function update(dt, st) {
    if (dead || !want) return
    if (!eng) eng = build(want)
    if (!eng) return
    const A = core(), c = A.ctx, t = c.currentTime, e = eng.e
    const on = st.on && st.alive ? 1 : 0
    const move = clamp(Math.abs(st.speed) / Math.max(1, st.top), 0, 1)
    const load = clamp(Math.abs(st.throttle) * 0.7 + 0.3 * move + (st.boost ? 0.25 : 0), 0, 1)
    // Обороты: от холостых к нагрузке плавно, без скачков (дизель тянет, а не взвывает).
    const goal = on ? clamp(0.12 + 0.58 * move + 0.3 * Math.abs(st.throttle) + (st.boost ? 0.15 : 0), 0, 1) : 0
    rev += clamp(goal - rev, -0.5 * dt, 0.7 * dt)
    const firing = e.idle + (e.max - e.idle) * rev
    const tau = 0.3
    eng.ex.playbackRate.setTargetAtTime(firing / e.idle, t, tau)
    eng.tone.frequency.setTargetAtTime(220 + (e.bright - 220) * (0.25 + 0.75 * load) * (0.5 + 0.5 * rev), t, tau)
    eng.out.gain.setTargetAtTime(on ? 1 : 0, t, on ? 0.2 : 0.5)
    eng.drone.gain.setTargetAtTime(e.level * (0.09 + 0.1 * load), t, tau)
    eng.knock.gain.setTargetAtTime(e.level * e.diesel * (0.03 + 0.05 * load), t, tau)
    eng.rumble.gain.setTargetAtTime(e.level * (0.06 + 0.08 * load), t, 0.35)
    if (e.tracks) {
      const tr = Math.abs(st.track || st.speed)
      eng.clank.frequency.setTargetAtTime(1.5 + e.tracks.rate * tr, t, 0.12)
      eng.tracks.gain.setTargetAtTime(e.tracks.level * 0.11 * clamp(tr / 6, 0, 1), t, 0.15)
      const turning = clamp(Math.abs(st.turn || 0) / 0.6, 0, 1) * (0.45 + 0.55 * (1 - move))
      eng.squeal.gain.setTargetAtTime(e.tracks.squeal * 0.035 * turning, t, 0.15)
    }
  }

  // ---------- выстрелы и удары ----------
  // Низ выстрела: удар (синус с падением высоты) и хвост грома (тёмный шум), даль глуше и позже (звук летит 340 м/с).
  function thump(o) {
    const A = core()
    if (!A) return
    const c = A.ctx, d = o.dist || 0, t = c.currentTime + d / 340, far = clamp(d / 200, 0, 1)
    const v = (o.vol || 1) * (1 - far * 0.75)
    if (v < 0.01) return
    const g = c.createGain(), lp = c.createBiquadFilter()
    lp.type = 'lowpass'; lp.frequency.value = (o.cut || 900) * (1 - far * 0.7)
    g.connect(lp); lp.connect(A.sfx)
    const osc = c.createOscillator(); osc.type = 'sine'
    osc.frequency.setValueAtTime(o.f0 || 70, t); osc.frequency.exponentialRampToValueAtTime(o.f1 || 32, t + (o.drop || 0.5))
    const og = c.createGain(); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.012); og.gain.exponentialRampToValueAtTime(0.0001, t + (o.body || 0.9))
    osc.connect(og); og.connect(g)
    const nz = c.createBufferSource(); nz.buffer = noiseBuf(c)
    const ng = c.createGain(), nf = c.createBiquadFilter()
    nf.type = 'lowpass'; nf.frequency.setValueAtTime(o.n0 || 1400, t); nf.frequency.exponentialRampToValueAtTime(o.n1 || 140, t + (o.tail || 1.8))
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.45 * v * (o.roar || 1), t + 0.02); ng.gain.exponentialRampToValueAtTime(0.0001, t + (o.tail || 1.8))
    nz.connect(nf); nf.connect(ng); ng.connect(g)
    g.gain.value = 1
    osc.start(t); osc.stop(t + (o.body || 0.9) + 0.1)
    nz.start(t, Math.random()); nz.stop(t + (o.tail || 1.8) + 0.1)
  }
  // Металлический лязг: несколько негармоничных обертонов с быстрым спадом (затвор, попадание в броню).
  function ring(o) {
    const A = core()
    if (!A) return
    const c = A.ctx, t = c.currentTime + (o.delay || 0), v = o.vol || 0.5
    for (const [f, k, dec] of o.parts) {
      const os = c.createOscillator(), g = c.createGain()
      os.type = 'triangle'; os.frequency.value = f * (0.97 + Math.random() * 0.06)
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * k, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec)
      os.connect(g); g.connect(A.sfx); os.start(t); os.stop(t + dec + 0.05)
    }
  }
  const play = (name, o) => { if (SND && SND.play) SND.play(name, o) }

  function shot(gun, o = {}) {
    const d = o.dist || 0, near = o.me ? 1 : clamp(1 - d / 160, 0.1, 1)
    if (gun === 'cannon') {
      play('cannon', { vol: (o.me ? 1 : 0.7) * near, pitch: o.me ? -2 : -1 })
      thump({ dist: d, vol: o.me ? 1.1 : 0.75, f0: 75, f1: 30, drop: 0.45, body: 0.85, tail: o.me ? 2.2 : 1.6, n0: 1800, n1: 120, cut: 1400 })
    } else if (gun === 'rockets') {
      play('blast', { vol: 0.35 * near, pitch: 4 })
      thump({ dist: d, vol: (o.me ? 0.45 : 0.3), f0: 120, f1: 60, drop: 0.25, body: 0.35, tail: 0.9, n0: 3200, n1: 600, roar: 1.4 })
    } else {
      play('rifle', { vol: (o.me ? 0.5 : 0.32) * near, pitch: -3, auto: true })
      if (o.me) thump({ dist: 0, vol: 0.14, f0: 110, f1: 70, drop: 0.08, body: 0.12, tail: 0.18, n0: 2400, n1: 800 })
    }
  }
  function boom(o = {}) {
    const d = o.dist || 0, near = clamp(1 - d / 200, 0.08, 1)
    play(o.big ? 'blast' : 'explode', { vol: (o.big ? 1 : 0.7) * near })
    thump({ dist: d, vol: o.big ? 1.2 : 0.7, f0: o.big ? 60 : 80, f1: 26, drop: 0.7, body: o.big ? 1.4 : 0.8, tail: o.big ? 3 : 1.8, n0: 1600, n1: 90, roar: o.big ? 1.3 : 1 })
    if (o.big) setTimeout(() => play('debris', { vol: 0.5 * near }), 220)
  }
  // Сломанное укрытие: треск обломков и глухой удар (дальше тише).
  function crash(o = {}) {
    const d = o.dist || 0, near = clamp(1 - d / 160, 0.08, 1)
    play('debris', { vol: (o.big ? 0.8 : 0.6) * near, pitch: o.big ? -3 : 0 })
    thump({ dist: d, vol: o.big ? 0.55 : 0.35, f0: o.big ? 90 : 130, f1: 45, drop: 0.25, body: 0.4, tail: 0.8, n0: 2600, n1: 300 })
  }
  // Попадание по своей броне: глухой удар и звон корпуса.
  function clank(k = 1) {
    play('hit_metal', { vol: 0.8 * k, pitch: -5 })
    ring({ vol: 0.22 * k, parts: [[180, 1, 0.9], [433, 0.6, 0.6], [1170, 0.35, 0.3], [2290, 0.2, 0.15]] })
    thump({ dist: 0, vol: 0.5 * k, f0: 90, f1: 40, drop: 0.2, body: 0.35, tail: 0.5, n0: 2000, n1: 300 })
  }
  function ricochet(k = 1) { play('ricochet', { vol: 0.75 * k }); ring({ vol: 0.12 * k, parts: [[1850, 1, 0.5], [3100, 0.5, 0.3]] }) }
  // Своё попадание по врагу: звонкий тяжёлый удар.
  function hit(k = 1) { play('hit_metal', { vol: 0.6 * k, pitch: -2 }); ring({ vol: 0.1 * k, parts: [[260, 1, 0.5], [690, 0.5, 0.35]] }) }
  // Перезарядка пушки: лязг затвора двумя ударами; пулемёт: магазин набора.
  function reload(gun) {
    if (gun === 'mg') { play('reload', { vol: 0.55 }); return }
    ring({ vol: 0.2, parts: [[320, 1, 0.25], [740, 0.6, 0.18], [1180, 0.4, 0.12]] })
    ring({ vol: 0.26, delay: 0.14, parts: [[260, 1, 0.4], [610, 0.7, 0.3], [1530, 0.3, 0.15]] })
  }
  function stop() { dead = true; drop(eng); eng = null }
  function pause() { if (eng) { drop(eng); eng = null } }
  return { motor, update, shot, boom, crash, clank, ricochet, hit, reload, stop, pause, get on() { return !!eng } }
}
