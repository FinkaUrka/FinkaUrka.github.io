/*
 * audio.js: расширение звука golem-kit@1. Подключать не нужно: golem-kit.js сам ставит его
 * сразу за собой (document.write, до кода игры). Отдельный тег тоже не помешает.
 *
 * Синтез Web Audio, а с 19.11.2026 и свои файлы игры (сгенерированные музыка и звуки, assets/):
 *   Golem.sound.playFile(path, { vol, pitch, vary, pan, delay }) и preload([paths]);
 *   Golem.sound.music.startFile(path, { loop, fade, vol }) или music.start(path), Golem.flow({ music: path }):
 *     петля без щелчка, переход между треками за fade секунд, громкость «Музыка» меню.
 * Сведение с 27.11.2026 (audio-voices.js рядом, ставится само): у звука свой предел копий (лишняя старая
 *   гаснет), у ролей (оружие, попадания, голоса, мир, интерфейс) свои пределы и паузы; файл при разборе
 *   подрезается по тишине, выравнивается по громкости роли, «очередь» выстрелов в нём даёт одиночному
 *   выстрелу один всплеск; длинный звук на частом событии режется и не копится. playFile ещё принимает
 *   список вариантов (без повтора подряд) и таблицу по оружию { pistol, rifle, default }, а в настройках
 *   event (ключ события темы: shot hit hurt ...) или role (weapon impact voice world ui), weapon, auto
 *   (автоматическое оружие), dist (метры до слушателя: вдали глуше, за far тишина), poly, gap, max.
 * Даёт:
 *   Golem.sound.play(name, { pitch, vol, pan, n, step, streak, delay }): полсотни звуков; каждый раз
 *     чуть другая высота и тембр, а серии (монеты, бойцы, комбо подряд) поднимаются по гамме; с 04.12 выстрелы,
 *     взрывы, попадания, шаги, подборы и мотор engine() играют записи папки golem-sfx@1 (Golem.sound.bank), синтез
 *     запасной, пока группа звуков грузится;
 *   Golem.sound.music.start({ mood, intensity }): генеративная музыка восьми настроений,
 *     intensity(v, sec) плавно добавляет партии, cue('win' | 'lose' | 'level' | 'boss') вставки;
 *     start({ style, seed }): стиль аранжировки (STYLES: свой лад, размер, темп, тембры, ударные и форма);
 *     без style звучит прежняя музыка настроения;
 *   Golem.sound.music.start({ song: SONG, intensity }) и Golem.flow({ music: { song: SONG } }): музыка v2,
 *     песня данными (темп, лад, дорожки, узоры, части) на живых сэмплах; music2.js грузится только тогда;
 *   с 26.11 настроение { mood } (и Golem.flow({ music: 'epic' })) тоже песня v2: по две на настроение в
 *     music2-moods.js, у игры своя из двух по зерну; пока сэмплы идут, тишина и мягкий вход (с 04.12), прежний
 *     синтез настроения только если песни не будет (файлы не пришли); { mood, synth: true } прежний синтез всегда;
 *   Golem.sound.engine({ kind }): двигатель для гонок, set(скорость 0..1);
 *   Golem.sound.volume({ sfx, music }): громкость раздельно, помнится в Golem.store;
 *   Golem.sound.music.trim(дБ): уровень музыки игры к звукам (город −9 дБ), громкость игрока не трогает.
 * Старые имена (jump coin hit ...) и music.start('retro' | 'calm' | 'action') работают.
 * Ограничитель на выходе держит пики ниже нуля децибел, даже когда звуков много.
 */
;(function (root) {
  'use strict'
  const G = root && root.Golem
  if (!G || !G.sound || G.sound.ext) return
  const core = G.sound._core || null
  const said = {}
  const warn = (where, e) => { const k = where + (e && e.message); if (said[k]) return; said[k] = 1; try { console.warn('[golem-kit] ' + where, e) } catch (_) {} }
  const safe = (where, fn, fb) => function () {
    try { return fn.apply(this, arguments) } catch (e) { warn(where, e); return typeof fb === 'function' ? fb.apply(this, arguments) : fb }
  }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)

  // ---------- чистая логика (её проверяют тесты) ----------

  // Случайность с зерном (mulberry32): музыка с одним зерном повторяется.
  function rngOf(seed) {
    let a = seed >>> 0 || 1
    return () => {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  // Зерно музыки без явного seed: от названия игры (заголовок страницы, без него адрес) и настроения
  // (FNV-1a). У каждой игры своя постоянная мелодия, а не новая при каждой загрузке.
  function gameSeed(title, path, mood) {
    const name = String(title || '').replace(/\s+/g, ' ').trim() || String(path || '').replace(/index\.html?$/i, '')
    const s = name + '|' + (mood || '')
    let h = 0x811c9dc5
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0
    return h || 1
  }
  // Вариант из n без повтора прошлого подряд.
  function pickVariant(n, last, r) {
    if (n <= 1) return 0
    if (!(last >= 0 && last < n)) return Math.floor(r() * n) % n
    const i = Math.floor(r() * (n - 1)) % (n - 1)
    return i >= last ? i + 1 : i
  }
  // Серия: тот же ряд в пределах win секунд поднимается на ступень (до max), пауза сбрасывает.
  function makeStreak() {
    const s = {}
    return (key, t, win, max) => {
      const p = s[key]
      const step = p && t - p.t >= 0 && t - p.t <= win ? Math.min(max, p.step + 1) : 0
      s[key] = { t, step }
      return step
    }
  }
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11],
    phryg: [0, 1, 3, 5, 7, 8, 10], mixo: [0, 2, 4, 5, 7, 9, 10], penta: [0, 2, 4, 7, 9], harmonic: [0, 2, 3, 5, 7, 8, 11],
  }
  // Ступень гаммы в полутоны: scaleSemis(7, major) = 12.
  function scaleSemis(step, scale) {
    const n = scale.length, o = Math.floor(step / n)
    return scale[((step % n) + n) % n] + 12 * o
  }
  const smooth = (lo, hi, x) => { const t = clamp((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t) }
  // Громкость партий от интенсивности 0..1. part: 'A' куплет, 'B' смена партий, 'break' без ударных и баса.
  function layerLevels(I, part) {
    const B = part === 'B', br = part === 'break'
    return {
      chord: 0.6 + 0.4 * I,
      bass: br ? 0 : smooth(0.05, 0.25, I),
      arp: smooth(0.05, 0.25, I) * (B || I > 0.6 ? 1 : 0.7),
      drums: br ? 0 : smooth(0.28, 0.48, I),
      lead: B ? smooth(0.82, 1, I) : smooth(0.25, 0.45, I),
      perc: br ? 0 : smooth(0.6, 0.85, I),
    }
  }
  // Рисунок ударных: 0 тихо, 1..3 плотнее.
  const drumLevel = (I) => (I < 0.28 ? 0 : I < 0.58 ? 1 : I < 0.8 ? 2 : 3)
  // Подход к цели со скоростью rate в секунду.
  const approach = (cur, target, dt, rate) => (cur < target ? Math.min(target, cur + rate * dt) : Math.max(target, cur - rate * dt))

  // Мелодия фразы на 4 такта по 16 шагов: [{ s, deg, n }], deg ступень гаммы от тоники.
  // Ритм из шаблонов (x звук, - тянуть, . пауза), такты 1 и 3 одним ритмом (мотив узнаётся).
  // На сильных долях (шаги 0 и 8) звук аккорда такта, между ними ход по гамме; конец на тонике.
  const END = ['x...x...x-------', 'x.x.x...x-------', 'x---x---x-------']
  function genMelody(r, rhythms, prog, o) {
    o = o || {}
    const lo = -2, hi = 9, out = []
    let prev = 2 + Math.floor(r() * 3)
    const pat = [rhythms[Math.floor(r() * rhythms.length)], rhythms[Math.floor(r() * rhythms.length)]]
    const end = END[Math.floor(r() * END.length)]
    for (let bar = 0; bar < 4; bar++) {
      const rh = bar === 3 ? end : pat[bar % 2], ch = prog[bar % prog.length]
      for (let i = 0; i < 16; i++) {
        if (rh[i] !== 'x') continue
        let n = 1
        while (i + n < 16 && rh[i + n] === '-') n++
        if (n === 1 && i + 1 < 16 && rh[i + 1] !== 'x') n = 2
        let deg
        const last = bar === 3 && rh.indexOf('x', i + 1) < 0
        if (last) deg = prev > 4 ? 7 : 0
        else if (i % 8 === 0) deg = nearestTone(prev, ch, r, lo, hi)
        else {
          const mv = r() < 0.7 ? (r() < 0.5 ? -1 : 1) : r() < 0.6 ? (r() < 0.5 ? -2 : 2) : 0
          deg = prev + mv
          if (deg < lo) deg = lo + (lo - deg)
          if (deg > hi) deg = hi - (deg - hi)
        }
        out.push({ s: bar * 16 + i, deg, n })
        prev = deg
      }
    }
    return out
  }
  // Ближайший к prev звук аккорда (ступени ch, ch+2, ch+4 в любой октаве) в пределах lo..hi.
  function nearestTone(prev, ch, r, lo, hi) {
    let best = [], bd = 99
    for (let d = lo; d <= hi; d++) {
      const k = (((d - ch) % 7) + 7) % 7
      if (k !== 0 && k !== 2 && k !== 4) continue
      const dist = Math.abs(d - prev)
      if (dist < bd) { bd = dist; best = [d] } else if (dist === bd) best.push(d)
    }
    return best[Math.floor(r() * best.length)]
  }
  // Вариация фразы: четверть слабых нот на ступень выше или ниже, сильные доли и конец на месте.
  function varyMelody(mel, r) {
    return mel.map((nt, i) => (i === mel.length - 1 || nt.s % 8 === 0 || r() > 0.25 ? nt : { s: nt.s, n: nt.n, deg: clamp(nt.deg + (r() < 0.5 ? -1 : 1), -2, 9) }))
  }

  // ---------- стили аранжировки: сочинение тем (чистая логика) ----------

  // Размер стиля: шагов в доле (шестнадцатые; в 6/8 доля это пунктирная четверть), шагов в такте, опоры мелодии.
  function meterOf(y) {
    const beat = y.meter === '6/8' ? 6 : 4, beats = y.meter === '3/4' ? 3 : y.meter === '6/8' ? 2 : 4
    return { beat, spb: beat * beats, strong: beats === 2 ? [0, 6] : [0, 8] }
  }
  // Ближайшая к prev октава ступени d в пределах lo..hi.
  function nearestDeg(prev, d, lo, hi) {
    let best = d, bd = 1e9
    for (let k = -3; k <= 3; k++) { const x = d + 7 * k; if (x >= lo && x <= hi && Math.abs(x - prev) < bd) { bd = Math.abs(x - prev); best = x } }
    return best
  }
  // Фраза на 4 такта по spb шагов. pats ритмы тактов (x звук, - тянуть, . пауза), prog аккорды тактов ступенями,
  // strong опоры (там звук аккорда), между ними ход по ладу дугой: в начале чаще вверх, к концу вниз.
  // Последний звук на корне последнего аккорда. head и from: первые такты уже готовы. orn: доля длинных нот
  // с форшлагом сверху (g: 1).
  function genPhrase(r, o) {
    const out = (o.head || []).map((nt) => Object.assign({}, nt))
    const spb = o.spb, lo = o.lo, hi = o.hi
    let prev = out.length ? out[out.length - 1].deg : o.start
    for (let bar = o.from || 0; bar < 4; bar++) {
      const pat = o.pats[bar], ch = o.prog[bar], up = bar < 2 ? 0.62 : bar === 2 ? 0.5 : 0.32
      for (let i = 0; i < spb; i++) {
        if (pat[i] !== 'x') continue
        let n = 1
        while (i + n < spb && pat[i + n] === '-') n++
        const last = bar === 3 && pat.indexOf('x', i + 1) < 0
        let deg
        if (last) deg = nearestDeg(prev, ch, lo - 3, hi) // конец можно и под тоникой: без скачка в септиму
        else if (o.strong.indexOf(i) >= 0) deg = strongTone(prev, ch, r, lo, hi)
        else {
          const size = r() < 0.72 ? 1 : r() < 0.7 ? 2 : 0
          deg = prev + (r() < up ? size : -size)
          if (deg < lo) deg = lo + (lo - deg)
          if (deg > hi) deg = hi - (deg - hi)
        }
        const nt = { s: bar * spb + i, deg, n }
        if (o.orn && n >= 4 && !last && r() < o.orn) nt.g = 1
        out.push(nt)
        prev = deg
      }
    }
    return out
  }
  // Опора фразы стиля: соседний звук аккорда (вверх или вниз), тот же звук держится реже (в 2 из 10 раз).
  function strongTone(prev, ch, r, lo, hi) {
    const tone = (d) => { const k = (((d - ch) % 7) + 7) % 7; return k === 0 || k === 2 || k === 4 }
    if (tone(prev) && r() < 0.2) return prev
    let best = [], bd = 99
    for (let d = lo; d <= hi; d++) {
      if (d === prev || !tone(d)) continue
      const dist = Math.abs(d - prev)
      if (dist < bd) { bd = dist; best = [d] } else if (dist === bd) best.push(d)
    }
    return best.length ? best[Math.floor(r() * best.length)] : prev
  }
  const shiftBars = (mel, bars, spb) => mel.map((nt) => Object.assign({}, nt, { s: nt.s + bars * spb }))
  // Период на 8 тактов: вопрос (конец на аккорде 4-го такта) и ответ с тем же началом (конец на 8-м).
  function genPeriod(r, o) {
    const spb = o.spb
    const ante = genPhrase(r, Object.assign({}, o, { pats: [o.motif, o.answer, o.motif, o.cad], prog: o.prog.slice(0, 4) }))
    const head = ante.filter((nt) => nt.s < 2 * spb)
    const cons = genPhrase(r, Object.assign({}, o, { pats: [o.motif, o.answer, o.motif, o.cad], prog: o.prog.slice(4, 8), head, from: 2 }))
    return ante.concat(shiftBars(cons, 4, spb))
  }
  // Часть B: две фразы выше темы, свой ритм.
  function themeB(y, r, spb, strong) {
    const pick = (a) => a[Math.floor(r() * a.length)]
    const motif = pick(y.rhythmB), answer = pick(y.rhythmB)
    const o = { spb, strong, lo: 0, hi: 10, orn: y.orn }
    const p1 = genPhrase(r, Object.assign({ start: 4 + Math.floor(r() * 2), pats: [motif, answer, motif, y.cad], prog: y.prog.B.slice(0, 4) }, o))
    const p2 = genPhrase(r, Object.assign({ start: p1[p1.length - 1].deg, pats: [motif, answer, answer, y.cad], prog: y.prog.B.slice(4, 8) }, o))
    return p1.concat(shiftBars(p2, 4, spb))
  }
  // Возврат темы: часть слабых нот на ступень выше или ниже, опоры и конец на месте.
  function varyPhrase(mel, r, strong, spb) {
    return mel.map((nt, i) => (i === mel.length - 1 || strong.indexOf(nt.s % spb) >= 0 || r() > 0.3 ? nt : Object.assign({}, nt, { deg: clamp(nt.deg + (r() < 0.5 ? -1 : 1), -2, 8) })))
  }
  // Контрмелодия: на опорах звук аккорда ниже мелодии, без унисона с ней, плавно от прошлого звука.
  function genCounter(r, prog, bars, spb, pos, lead) {
    const out = []
    let prev = 0, j = 0, L = null
    for (let bar = 0; bar < bars; bar++) {
      const ch = prog[bar % prog.length]
      for (let k = 0; k < pos.length; k++) {
        const s = bar * spb + pos[k]
        while (j < lead.length && lead[j].s <= s) L = lead[j++].deg
        let best = 0, bs = 1e9
        for (let d = -7; d <= 3; d++) {
          const q = (((d - ch) % 7) + 7) % 7
          if (q !== 0 && q !== 2 && q !== 4) continue
          let sc = Math.abs(d - prev) + r() * 0.9
          if (L !== null && d >= L) sc += 4
          if (L !== null && (((d - L) % 7) + 7) % 7 === 0) sc += 2
          if (sc < bs) { bs = sc; best = d }
        }
        out.push({ s, deg: best, n: (k + 1 < pos.length ? pos[k + 1] : spb) - pos[k] })
        prev = best
      }
    }
    return out
  }
  // Темы песни стиля из зерна: A период, B две фразы выше, R вариация A; к каждой контрмелодия (cA cB cR).
  function composeStyle(y, r) {
    const { spb, strong } = meterOf(y)
    const pick = (a) => a[Math.floor(r() * a.length)]
    const motif = pick(y.rhythm), others = y.rhythm.filter((p) => p !== motif)
    const answer = pick(others.length ? others : y.rhythm)
    const A = genPeriod(r, { spb, strong, lo: -2, hi: 8, start: 2 + Math.floor(r() * 3), motif, answer, cad: y.cad, prog: y.prog.A, orn: y.orn })
    const B = themeB(y, r, spb, strong)
    const R = varyPhrase(A, r, strong, spb)
    return { A, B, R, cA: genCounter(r, y.prog.A, 8, spb, strong, A), cB: genCounter(r, y.prog.B, 8, spb, strong, B), cR: genCounter(r, y.prog.A, 8, spb, strong, R) }
  }

  // Громкость: { sfx, music } от 0 до 1, помнится в Golem.store.
  const VOL_KEY = '_volume'
  function readVolume() {
    let v = null
    try { v = G.store.get(VOL_KEY, null) } catch (_) {}
    return { sfx: clamp(num(v && v.sfx, 1), 0, 1), music: clamp(num(v && v.music, 0.7), 0, 1) }
  }

  // ---------- синтез ----------

  // Кэш на контекст: шум, пульс 25 и 12.5 %, кривые перегруза.
  function synthOf(c) {
    if (c.__golemSynth) return c.__golemSynth
    const S = { ctx: c, curves: {}, echo: null }
    const len = Math.floor(c.sampleRate * 1.5)
    S.noise = c.createBuffer(1, len, c.sampleRate)
    S.pink = c.createBuffer(1, len, c.sampleRate)
    const w = S.noise.getChannelData(0), p = S.pink.getChannelData(0)
    let b = 0
    for (let i = 0; i < len; i++) {
      w[i] = Math.random() * 2 - 1
      b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02 // бурый шум: гул взрывов и рёва
      p[i] = b * 3.5
    }
    const pulse = (duty) => {
      if (!c.createPeriodicWave) return null
      const n = 48, re = new Float32Array(n), im = new Float32Array(n)
      for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty)
      return c.createPeriodicWave(re, im)
    }
    try { S.pulse = pulse(0.25); S.pulse12 = pulse(0.125) } catch (_) { S.pulse = S.pulse12 = null }
    try { c.__golemSynth = S } catch (_) {}
    return S
  }
  function curve(S, k) {
    if (S.curves[k]) return S.curves[k]
    const n = 1024, a = new Float32Array(n), m = Math.tanh(k)
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; a[i] = Math.tanh(k * x) / m }
    return (S.curves[k] = a)
  }
  // Эхо: задержка с затуханием и фильтром, вход у возвращённого узла.
  function makeEcho(c, time, fb, dest) {
    if (!c.createDelay) return null
    const inp = c.createGain(), d = c.createDelay(1), f = c.createGain(), lp = c.createBiquadFilter()
    d.delayTime.value = time; f.gain.value = fb; lp.type = 'lowpass'; lp.frequency.value = 2600
    inp.connect(d); d.connect(lp); lp.connect(f); f.connect(d); lp.connect(dest)
    return inp
  }

  // Слой звука. w волна: sine square sawtooth triangle pulse pulse12 noise pink. f частота, to конечная
  // (экспонентой за st, иначе за всю длину), a атака, h удержание, d спад, v громкость, at задержка,
  // flt [тип, частота, Q, конечная, время], fm [отношение, глубина], vib [Гц, центы], det второй генератор
  // со сдвигом в центах, dr перегруз, echo доля в эхо. k: { p высота, f фильтр, v громкость }.
  // Возвращает время конца.
  function voice(S, dest, o, t0, k, echo) {
    const c = S.ctx
    const t = Math.max(0, t0 + (o.at || 0)), d = Math.max(0.008, o.d || 0.1), h = Math.max(0, o.h || 0)
    const a = Math.max(0.001, Math.min(o.a || 0.003, 2))
    const v = Math.max(0.0002, (o.v === undefined ? 0.2 : o.v) * k.v)
    const end = t + a + h + d
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(v, t + a)
    if (h) g.gain.setValueAtTime(v, t + a + h)
    g.gain.exponentialRampToValueAtTime(0.0001, end)
    g.connect(dest)
    if (o.echo && echo) { const s = c.createGain(); s.gain.value = o.echo; g.connect(s); s.connect(echo) }
    let head = g
    if (o.flt || o.w === 'noise' || o.w === 'pink') {
      const fl = o.flt || ['lowpass', o.f || 2000]
      const f = c.createBiquadFilter()
      f.type = fl[0]
      const f0 = clamp(fl[1] * k.f, 20, 18000)
      f.frequency.setValueAtTime(f0, t)
      if (fl[2]) f.Q.setValueAtTime(fl[2], t)
      if (fl[3]) f.frequency.exponentialRampToValueAtTime(clamp(fl[3] * k.f, 20, 18000), t + (fl[4] || a + h + d))
      f.connect(head)
      head = f
    }
    if (o.dr && c.createWaveShaper) {
      const sh = c.createWaveShaper()
      sh.curve = curve(S, o.dr)
      sh.connect(head)
      head = sh
    }
    const srcs = []
    if (o.w === 'noise' || o.w === 'pink') {
      const s = c.createBufferSource()
      s.buffer = o.w === 'pink' ? S.pink : S.noise
      s.loop = true
      s.connect(head)
      s.start(t, Math.random() * 1.2)
      srcs.push(s)
    } else {
      const f = clamp((o.f || 440) * k.p, 10, 16000)
      const mk = (det) => {
        const s = c.createOscillator()
        const pw = o.w === 'pulse' ? S.pulse : o.w === 'pulse12' ? S.pulse12 : null
        if (pw) s.setPeriodicWave(pw)
        else s.type = o.w === 'pulse' || o.w === 'pulse12' ? 'square' : o.w || 'square'
        s.frequency.setValueAtTime(f, t)
        if (o.to) s.frequency.exponentialRampToValueAtTime(clamp(o.to * k.p, 10, 16000), t + (o.st || a + h + d))
        if (det) s.detune.setValueAtTime(det, t)
        s.connect(head)
        s.start(t)
        srcs.push(s)
        return s
      }
      const s1 = mk(0)
      const s2 = o.det ? mk(o.det) : null
      if (o.fm) {
        const m = c.createOscillator(), mg = c.createGain()
        m.type = 'sine'
        m.frequency.setValueAtTime(f * o.fm[0], t)
        mg.gain.setValueAtTime(f * o.fm[1], t)
        mg.gain.exponentialRampToValueAtTime(Math.max(0.01, f * o.fm[1] * 0.08), end)
        m.connect(mg); mg.connect(s1.frequency)
        if (s2) mg.connect(s2.frequency)
        m.start(t); srcs.push(m)
      }
      if (o.vib) {
        const l = c.createOscillator(), lg = c.createGain()
        l.frequency.setValueAtTime(o.vib[0], t)
        lg.gain.setValueAtTime(o.vib[1], t)
        l.connect(lg); lg.connect(s1.detune)
        if (s2) lg.connect(s2.detune)
        l.start(t); srcs.push(l)
      }
    }
    for (const s of srcs) s.stop(end + 0.03)
    return end
  }

  // ---------- звуки ----------

  const arp = (notes, base, o) => notes.map((st, i) => Object.assign({ f: base * Math.pow(2, st / 12), at: i * o.step }, o.layer, i === notes.length - 1 ? o.last : null))
  const P = (semi) => Math.pow(2, semi / 12)
  // fn(r, o, step) → слои; var разброс высоты в полутонах; series ряд серии (scale гамма, win окно, max потолок).
  const SFX = {
    // старые имена
    jump: { var: 1.2, fn: () => [{ w: 'square', f: 240, to: 620, d: 0.15, v: 0.12, flt: ['lowpass', 3200] }, { w: 'sine', f: 480, to: 1240, d: 0.11, v: 0.06 }] },
    coin: { var: 0.15, series: 'coin', fn: () => [{ w: 'square', f: 988, d: 0.05, v: 0.117, flt: ['lowpass', 4500] }, { w: 'square', f: 1319, at: 0.055, d: 0.2, v: 0.117, flt: ['lowpass', 5200] }, { w: 'sine', f: 2637, at: 0.055, d: 0.14, v: 0.046 }] },
    hit: { var: 1.5, fn: () => [{ w: 'sawtooth', f: 240, to: 90, d: 0.15, v: 0.15, flt: ['lowpass', 2000] }, { w: 'noise', d: 0.08, v: 0.2, flt: ['bandpass', 2200, 0.8] }, { w: 'sine', f: 110, to: 60, d: 0.12, v: 0.28 }] },
    explode: { var: 1.5, gap: 0.06, fn: () => [{ w: 'noise', d: 0.85, v: 0.42, flt: ['lowpass', 3500, 0.7, 120] }, { w: 'sine', f: 85, to: 32, d: 0.65, v: 0.45, dr: 2 }, { w: 'noise', at: 0.02, d: 0.32, v: 0.2, flt: ['bandpass', 900, 0.6, 300] }, { w: 'pink', at: 0.08, d: 1.1, v: 0.2, flt: ['lowpass', 600, 0.5, 80] }] },
    powerup: { var: 0.3, fn: () => arp([0, 4, 7, 12, 16], 523, { step: 0.055, layer: { w: 'square', d: 0.08, v: 0.109, flt: ['lowpass', 4200] }, last: { d: 0.3, echo: 0.3 } }).concat([{ w: 'sine', f: 2093, at: 0.2, d: 0.35, v: 0.046, vib: [7, 25] }]) },
    click: { var: 0.8, fn: () => [{ w: 'triangle', f: 1100, d: 0.03, v: 0.16 }, { w: 'noise', d: 0.012, v: 0.05, flt: ['highpass', 4000] }] },
    win: { var: 0, gap: 0.3, fn: () => arp([0, 4, 7, 12, 16], 523, { step: 0.1, layer: { w: 'triangle', d: 0.12, v: 0.203 } }).concat([0, 4, 7].map((s) => ({ w: 'square', f: 523 * P(s + 12), at: 0.5, d: 0.6, a: 0.02, v: 0.051, flt: ['lowpass', 3000], vib: [6, 12] }))) },
    lose: { var: 0, gap: 0.3, fn: () => arp([7, 3, 0, -5], 392, { step: 0.17, layer: { w: 'triangle', d: 0.16, v: 0.216, vib: [6, 20] }, last: { d: 0.6, to: 392 * P(-7), vib: [5, 35] } }) },
    shoot: { var: 1, fn: () => [{ w: 'square', f: 900, to: 180, d: 0.12, v: 0.09, flt: ['lowpass', 5000] }, { w: 'noise', d: 0.04, v: 0.07, flt: ['highpass', 2000] }] },
    step: { var: 2, gap: 0.06, fn: () => [{ w: 'noise', d: 0.05, v: 0.12, flt: ['lowpass', 900] }, { w: 'sine', f: 120, to: 80, d: 0.04, v: 0.1 }] },

    // оружие
    pistol: { var: 1.2, gap: 0.04, fn: () => [{ w: 'noise', d: 0.09, v: 0.38, flt: ['bandpass', 2600, 0.7, 900] }, { w: 'sine', f: 170, to: 55, d: 0.13, v: 0.42, dr: 1.5 }, { w: 'square', f: 1900, d: 0.018, v: 0.04 }, { w: 'noise', at: 0.03, d: 0.26, v: 0.1, flt: ['lowpass', 1400, 0.5, 250], echo: 0.25 }] },
    rifle: { var: 1, gap: 0.025, fn: () => [{ w: 'noise', d: 0.06, v: 0.34, flt: ['bandpass', 3200, 0.8, 1200] }, { w: 'sine', f: 150, to: 50, d: 0.09, v: 0.4, dr: 2 }, { w: 'square', f: 95, to: 60, d: 0.05, v: 0.06, flt: ['lowpass', 800] }, { w: 'noise', at: 0.02, d: 0.15, v: 0.08, flt: ['lowpass', 1800, 0.5, 300] }] },
    shotgun: {
      var: 0.8, gap: 0.08, fn: (r, o) => {
        const L = [{ w: 'noise', d: 0.3, v: 0.42, flt: ['lowpass', 6000, 0.6, 350] }, { w: 'sine', f: 110, to: 38, d: 0.28, v: 0.48, dr: 3 }]
        for (let i = 0; i < 3; i++) L.push({ w: 'noise', at: r() * 0.04, d: 0.03, v: 0.1, flt: ['highpass', 3000] })
        if (o.pump !== false) L.push({ w: 'noise', at: 0.32, d: 0.04, v: 0.11, flt: ['bandpass', 2400, 2] }, { w: 'square', at: 0.32, f: 700, d: 0.02, v: 0.035 }, { w: 'noise', at: 0.43, d: 0.05, v: 0.13, flt: ['bandpass', 1800, 2] }, { w: 'square', at: 0.43, f: 520, d: 0.025, v: 0.04 })
        return L
      },
    },
    // мушкет: глухой тяжёлый хлопок пороха с долгим низким хвостом (без звона современного ствола)
    musket: { var: 1, gap: 0.05, fn: () => [{ w: 'noise', d: 0.32, v: 0.4, flt: ['lowpass', 1700, 0.6, 220] }, { w: 'sine', f: 95, to: 36, d: 0.3, v: 0.5, dr: 2.5 }, { w: 'noise', d: 0.025, v: 0.12, flt: ['bandpass', 2400, 1] }, { w: 'pink', at: 0.04, d: 0.6, v: 0.14, flt: ['lowpass', 650, 0.5, 110] }] },
    // лук: щелчок тетивы с дрожью и свист стрелы
    bow: { var: 1.5, gap: 0.04, fn: () => [{ w: 'triangle', f: 210, to: 170, d: 0.16, v: 0.16, vib: [26, 30] }, { w: 'sine', f: 420, to: 340, d: 0.08, v: 0.05 }, { w: 'noise', d: 0.012, v: 0.08, flt: ['highpass', 3000] }, { w: 'noise', at: 0.02, d: 0.16, v: 0.1, flt: ['bandpass', 1600, 1.2, 3400] }] },
    laser: { var: 2, gap: 0.04, fn: () => [{ w: 'sawtooth', f: 1500, to: 220, st: 0.18, d: 0.2, v: 0.1, flt: ['lowpass', 5000, 1, 1200] }, { w: 'sine', f: 2600, to: 500, d: 0.16, v: 0.09, fm: [0.5, 0.3], echo: 0.3 }, { w: 'square', f: 3000, to: 1500, d: 0.05, v: 0.03 }] },
    reload: { var: 0.6, gap: 0.3, fn: () => [{ w: 'noise', d: 0.025, v: 0.16, flt: ['bandpass', 3000, 3] }, { w: 'square', f: 2100, d: 0.015, v: 0.04 }, { w: 'noise', at: 0.12, d: 0.14, v: 0.09, flt: ['bandpass', 1400, 2, 3200] }, { w: 'noise', at: 0.42, d: 0.035, v: 0.2, flt: ['bandpass', 2000, 2.5] }, { w: 'square', at: 0.42, f: 650, d: 0.03, v: 0.06 }, { w: 'sine', at: 0.42, f: 180, to: 120, d: 0.05, v: 0.14 }] },
    empty: { var: 0.5, fn: () => [{ w: 'square', f: 2600, d: 0.012, v: 0.09 }, { w: 'noise', d: 0.02, v: 0.162, flt: ['bandpass', 3500, 3] }] },
    swing: { var: 2, fn: (r) => { const up = r() < 0.5; return [{ w: 'noise', a: 0.05, d: 0.18, v: 0.884, flt: ['bandpass', up ? 500 : 2400, 1.8, up ? 2400 : 600] }, { w: 'noise', at: 0.04, d: 0.12, v: 0.272, flt: ['bandpass', 2400, 2, 900] }] } },
    // пушка танка: хлопок, низкий удар, треск, хвост гула и лязг затвора
    cannon: { var: 0.8, gap: 0.1, fn: () => [{ w: 'noise', d: 0.5, v: 0.42, flt: ['lowpass', 4500, 0.6, 200] }, { w: 'sine', f: 72, to: 28, d: 0.55, v: 0.55, dr: 3 }, { w: 'noise', d: 0.05, v: 0.28, flt: ['highpass', 2500] }, { w: 'pink', at: 0.05, d: 0.9, v: 0.18, flt: ['lowpass', 500, 0.5, 90] }, { w: 'noise', at: 0.32, d: 0.04, v: 0.08, flt: ['bandpass', 1800, 2] }] },
    // гильза о пол: звонкий металл с отскоком
    casing: { var: 2, gap: 0.03, fn: (r) => { const f = 2400 + r() * 900; return [{ w: 'sine', f, d: 0.12, v: 0.07 }, { w: 'sine', f: f * 2.7, d: 0.07, v: 0.04 }, { w: 'noise', d: 0.01, v: 0.05, flt: ['highpass', 5000] }, { w: 'sine', at: 0.09 + r() * 0.04, f: f * 1.06, d: 0.08, v: 0.04 }] } },

    // попадания
    hit_flesh: { var: 2, fn: () => [{ w: 'sine', f: 130, to: 55, d: 0.14, v: 0.4 }, { w: 'noise', d: 0.1, v: 0.28, flt: ['lowpass', 900, 1, 250] }, { w: 'noise', d: 0.05, v: 0.1, flt: ['bandpass', 1600, 1.5] }, { w: 'triangle', f: 320, to: 180, d: 0.06, v: 0.07 }] },
    hit_metal: {
      var: 1, fn: (r) => {
        const f = 700 + r() * 500
        return [{ w: 'sine', f, d: 0.42, v: 0.12 }, { w: 'sine', f: f * 2.76, d: 0.28, v: 0.08 }, { w: 'sine', f: f * 5.4, d: 0.16, v: 0.045 }, { w: 'sine', f: f * 1.52, d: 0.32, v: 0.05 }, { w: 'noise', d: 0.03, v: 0.22, flt: ['highpass', 3500] }]
      },
    },
    hit_wood: { var: 2.5, fn: () => [{ w: 'triangle', f: 340, to: 260, d: 0.09, v: 0.28 }, { w: 'noise', d: 0.06, v: 0.2, flt: ['bandpass', 900, 3] }, { w: 'sine', f: 620, d: 0.05, v: 0.09 }, { w: 'noise', at: 0.01, d: 0.12, v: 0.05, flt: ['bandpass', 2400, 1.2] }] },
    hit_stone: {
      var: 2, fn: (r) => [{ w: 'noise', d: 0.07, v: 0.28, flt: ['bandpass', 1900, 1] }, { w: 'sine', f: 210, to: 120, d: 0.06, v: 0.22 }, { w: 'noise', at: 0.015, d: 0.18, v: 0.09, flt: ['lowpass', 1200, 0.5, 300] },
        { w: 'noise', at: 0.03 + r() * 0.05, d: 0.02, v: 0.06, flt: ['highpass', 4000] }, { w: 'noise', at: 0.06 + r() * 0.05, d: 0.02, v: 0.05, flt: ['highpass', 4500] }],
    },
    kill: { var: 2, gap: 0.05, fn: () => [{ w: 'noise', d: 0.3, v: 0.3, flt: ['lowpass', 2500, 0.7, 180] }, { w: 'square', f: 700, to: 110, d: 0.24, v: 0.07, flt: ['lowpass', 2000] }, { w: 'sine', f: 95, to: 38, d: 0.28, v: 0.4 }, { w: 'sine', at: 0.04, f: 1200, to: 2400, d: 0.08, v: 0.045 }] },
    hurt: { var: 1.5, gap: 0.08, fn: () => [{ w: 'sawtooth', f: 330, to: 150, d: 0.2, v: 0.13, flt: ['lowpass', 1400], vib: [30, 40] }, { w: 'noise', d: 0.09, v: 0.18, flt: ['lowpass', 1200] }, { w: 'sine', f: 85, to: 50, d: 0.18, v: 0.36 }] },
    // обломки после взрыва: шорох и стук кусков вразнобой
    debris: { var: 2, gap: 0.08, fn: (r) => [{ w: 'noise', d: 0.25, v: 0.16, flt: ['bandpass', 1200, 0.8] }].concat([0, 1, 2, 3].map(() => ({ w: 'noise', at: 0.04 + r() * 0.3, d: 0.03, v: 0.08 + r() * 0.06, flt: ['bandpass', 1500 + r() * 2500, 2] }))) },

    // толпа и ворота
    gate_good: { var: 0, series: 'gate', scale: 'major', win: 1.5, max: 7, gap: 0.08, fn: () => [{ w: 'noise', a: 0.08, d: 0.3, v: 0.17, flt: ['bandpass', 600, 1.2, 4000] }].concat(arp([0, 4, 7, 12], 659, { step: 0.045, layer: { w: 'square', d: 0.1, v: 0.102, flt: ['lowpass', 4000] } }), arp([12, 16, 19, 24], 659, { step: 0.045, layer: { w: 'sine', d: 0.1, v: 0.068 } }), [{ w: 'sine', f: 2637, at: 0.18, d: 0.4, v: 0.051, vib: [7, 25], echo: 0.3 }]) },
    gate_bad: { var: 0.5, gap: 0.08, fn: () => [{ w: 'square', f: 330, to: 180, d: 0.32, v: 0.08, flt: ['lowpass', 1600] }, { w: 'square', f: 311, to: 170, d: 0.32, v: 0.07, flt: ['lowpass', 1400] }, { w: 'sine', f: 90, to: 45, d: 0.25, v: 0.36 }, { w: 'noise', d: 0.15, v: 0.1, flt: ['lowpass', 900] }] },
    gain: {
      var: 0.1, series: 'gain', scale: 'major', win: 1, max: 9, fn: (r, o) => {
        const n = Math.max(1, num(o.n, 1)), notes = n >= 20 ? [0, 4, 7, 12] : n >= 8 ? [0, 4, 7] : n >= 3 ? [0, 7] : [0]
        const base = 659 * P(Math.min(7, Math.round(Math.log2(n + 1) * 1.5)))
        const L = arp(notes, base, { step: 0.04, layer: { w: 'triangle', d: 0.12, v: 0.22 }, last: { d: 0.25 } }).concat(arp(notes, base * 2, { step: 0.04, layer: { w: 'square', d: 0.06, v: 0.05, flt: ['lowpass', 5000] } }))
        if (n >= 3) L.push({ w: 'sine', f: base * 4, at: 0.05, d: 0.3, v: 0.025, vib: [8, 30], echo: 0.25 })
        return L
      },
    },
    loss: {
      var: 0.8, gap: 0.08, fn: (r, o) => {
        const n = Math.max(1, num(o.n, 1)), low = P(-Math.min(5, Math.round(Math.log2(n + 1))))
        return [{ w: 'triangle', f: 440 * low, to: 220 * low, d: 0.24, v: 0.16, vib: [12, 30] }, { w: 'square', f: 220 * low, to: 110 * low, d: 0.26, v: 0.05, flt: ['lowpass', 1000] }, { w: 'noise', d: 0.12, v: 0.11, flt: ['lowpass', 1500, 0.7, 300] }, { w: 'sine', f: 70, to: 45, d: 0.2, v: 0.32 }]
      },
    },
    spawn: { var: 0.2, series: 'spawn', scale: 'major', win: 0.5, max: 14, gap: 0.02, fn: () => [{ w: 'sine', f: 520, to: 1040, d: 0.07, v: 0.14 }, { w: 'triangle', f: 1040, at: 0.03, d: 0.06, v: 0.045 }, { w: 'noise', d: 0.02, v: 0.04, flt: ['highpass', 5000] }] },
    pop: { var: 3, gap: 0.02, fn: () => [{ w: 'sine', f: 380, to: 1300, st: 0.03, d: 0.05, v: 0.18 }, { w: 'noise', d: 0.015, v: 0.05, flt: ['bandpass', 3000] }] },

    // успех
    levelup: { var: 0, gap: 0.4, fn: () => arp([0, 4, 7, 12, 16, 19], 523, { step: 0.055, layer: { w: 'square', d: 0.09, v: 0.096, flt: ['lowpass', 4500] } }).concat(arp([12, 16, 19, 24, 28, 31], 523, { step: 0.055, layer: { w: 'sine', d: 0.08, v: 0.056 } }), [12, 16, 19].map((s) => ({ w: 'triangle', f: 523 * P(s), at: 0.33, a: 0.02, d: 0.7, v: 0.096, vib: [6, 14], echo: 0.25 })), [{ w: 'noise', at: 0.3, a: 0.05, d: 0.5, v: 0.08, flt: ['highpass', 5000, 0.7, 9000] }]) },
    fanfare: {
      var: 0, gap: 0.6, fn: () => {
        const br = (st, at, d) => ({ w: 'sawtooth', f: 392 * P(st), at, a: 0.03, d, v: 0.045, det: 7, flt: ['lowpass', 900, 1.2, 3200, 0.1] })
        const L = []
        for (const at of [0, 0.15]) for (const s of [0, 5, 9]) L.push(br(s, at, 0.12))
        for (const s of [5, 9, 12, 17]) L.push(Object.assign(br(s, 0.3, 0.9), { h: 0.25, vib: [5, 10] }))
        for (let i = 0; i < 6; i++) L.push({ w: 'noise', at: i * 0.05, d: 0.05, v: 0.05 + i * 0.012, flt: ['bandpass', 1900, 0.9] })
        L.push({ w: 'noise', at: 0.3, d: 1, v: 0.06, flt: ['highpass', 4500] })
        return L
      },
    },
    boss: { var: 1.5, gap: 1, fn: () => [{ w: 'sawtooth', f: 85, to: 58, a: 0.12, d: 1.1, v: 0.16, dr: 4, fm: [0.31, 0.5], flt: ['lowpass', 900, 1.5, 300] }, { w: 'sawtooth', f: 87.5, to: 57, a: 0.12, d: 1.1, v: 0.12, flt: ['lowpass', 700] }, { w: 'pink', a: 0.1, d: 1.2, v: 0.32, flt: ['bandpass', 400, 0.8, 200] }, { w: 'sine', f: 45, a: 0.1, d: 1.1, v: 0.3 }] },

    // город (genre-topdown-city-feel.js): гудок, сирена, авария
    horn: { var: 0.6, gap: 0.25, fn: () => [{ w: 'square', f: 392, a: 0.01, d: 0.06, h: 0.26, v: 0.07, flt: ['lowpass', 1700] }, { w: 'square', f: 494, a: 0.01, d: 0.06, h: 0.26, v: 0.06, flt: ['lowpass', 1900] }] },
    siren: { var: 0, gap: 0.6, fn: () => [{ w: 'sawtooth', f: 620, to: 930, a: 0.03, d: 0.5, v: 0.06, flt: ['lowpass', 2400] }, { w: 'sawtooth', f: 930, to: 620, at: 0.5, a: 0.02, d: 0.55, v: 0.06, flt: ['lowpass', 2400] }] },
    crash: { var: 2, gap: 0.12, fn: () => [{ w: 'noise', d: 0.3, v: 0.4, flt: ['lowpass', 2600, 0.7, 500] }, { w: 'sine', f: 130, to: 48, d: 0.22, v: 0.32 }, { w: 'noise', at: 0.04, d: 0.45, v: 0.1, flt: ['highpass', 3800] }] },

    // движение и гонки
    boost: { var: 1, gap: 0.2, fn: () => [{ w: 'noise', a: 0.05, d: 0.65, v: 0.32, flt: ['bandpass', 500, 1, 5000] }, { w: 'sawtooth', f: 110, to: 420, d: 0.6, v: 0.128, flt: ['lowpass', 1500, 1, 4000] }, { w: 'sine', f: 220, to: 880, d: 0.5, v: 0.08 }] },
    dash: { var: 2, fn: () => [{ w: 'noise', a: 0.03, d: 0.2, v: 0.48, flt: ['bandpass', 900, 1.4, 3500] }, { w: 'sine', f: 300, to: 600, d: 0.12, v: 0.08 }] },
    land: { var: 2, fn: () => [{ w: 'noise', d: 0.09, v: 0.22, flt: ['lowpass', 500] }, { w: 'sine', f: 110, to: 55, d: 0.1, v: 0.3 }] },
    bounce: { var: 2, fn: () => [{ w: 'sine', f: 180, to: 620, st: 0.12, d: 0.22, v: 0.18, vib: [18, 60] }, { w: 'triangle', f: 360, to: 1240, d: 0.15, v: 0.045 }] },
    splash: { var: 1.5, fn: (r) => [{ w: 'noise', a: 0.01, d: 0.4, v: 0.25, flt: ['lowpass', 3500, 0.7, 500] }].concat([0, 1, 2].map(() => { const f = 600 + r() * 700; return { w: 'sine', at: 0.05 + r() * 0.25, f, to: f * 1.8, d: 0.05, v: 0.05 } })) },
    step_grass: { var: 3, gap: 0.06, fn: () => [{ w: 'noise', a: 0.008, d: 0.06, v: 0.11, flt: ['highpass', 2500] }, { w: 'noise', d: 0.05, v: 0.05, flt: ['bandpass', 5000, 1] }] },
    step_stone: { var: 3, gap: 0.06, fn: () => [{ w: 'noise', d: 0.035, v: 0.14, flt: ['bandpass', 2200, 1.3] }, { w: 'sine', f: 190, to: 130, d: 0.04, v: 0.12 }] },
    step_wood: { var: 3, gap: 0.06, fn: () => [{ w: 'sine', f: 240, to: 170, d: 0.06, v: 0.2 }, { w: 'noise', d: 0.04, v: 0.09, flt: ['bandpass', 800, 2.5] }] },
    step_metal: { var: 2, gap: 0.06, fn: () => [{ w: 'sine', f: 1150, d: 0.12, v: 0.045 }, { w: 'sine', f: 2700, d: 0.08, v: 0.025 }, { w: 'noise', d: 0.03, v: 0.1, flt: ['bandpass', 3000, 2] }, { w: 'sine', f: 160, d: 0.05, v: 0.09 }] },
    step_sand: { var: 3, gap: 0.06, fn: () => [{ w: 'noise', a: 0.015, d: 0.09, v: 0.192, flt: ['lowpass', 2600, 0.5, 900] }] },
    step_water: { var: 3, gap: 0.06, fn: (r) => { const f = 500 + r() * 300; return [{ w: 'noise', a: 0.01, d: 0.12, v: 0.26, flt: ['bandpass', 1200, 1.2, 600] }, { w: 'sine', at: 0.02, f, to: f * 1.6, d: 0.05, v: 0.09 }] } },

    // интерфейс и очки
    tap: { var: 0.5, fn: () => [{ w: 'sine', f: 1500, d: 0.035, v: 0.12 }, { w: 'triangle', f: 3000, d: 0.02, v: 0.025 }] },
    back: { var: 0.3, fn: () => [{ w: 'sine', f: 900, to: 600, d: 0.07, v: 0.12 }] },
    open: { var: 0.3, fn: () => [{ w: 'sine', f: 700, d: 0.05, v: 0.1 }, { w: 'sine', f: 1050, at: 0.05, d: 0.08, v: 0.1 }] },
    deny: { var: 0.2, gap: 0.15, fn: () => [{ w: 'square', f: 200, d: 0.07, v: 0.06, flt: ['lowpass', 1200] }, { w: 'square', f: 190, at: 0.09, d: 0.1, v: 0.06, flt: ['lowpass', 1200] }] },
    buy: { var: 0.2, gap: 0.15, fn: () => [{ w: 'square', f: 1568, d: 0.05, v: 0.05, flt: ['lowpass', 5000] }, { w: 'square', f: 2093, at: 0.06, d: 0.25, v: 0.05, flt: ['lowpass', 6000], echo: 0.2 }, { w: 'noise', at: 0.06, d: 0.15, v: 0.06, flt: ['highpass', 6000] }] },
    score: { var: 0, series: 'score', scale: 'major', win: 0.25, max: 24, gap: 0.02, fn: () => [{ w: 'triangle', f: 1047, d: 0.03, v: 0.1 }] },
    combo: { var: 0, series: 'combo', scale: 'major', win: 2.5, max: 14, gap: 0.03, fn: () => [{ w: 'square', f: 659, d: 0.12, v: 0.06, flt: ['lowpass', 4000] }, { w: 'sine', f: 1319, d: 0.18, v: 0.05, vib: [8, 20], echo: 0.2 }, { w: 'noise', d: 0.05, v: 0.03, flt: ['highpass', 7000] }] },
    gem: { var: 0.3, series: 'gem', win: 0.9, max: 10, fn: () => [{ w: 'sine', f: 1568, d: 0.5, v: 0.138, fm: [3.5, 1.2], echo: 0.2 }, { w: 'sine', f: 2093, at: 0.04, d: 0.35, v: 0.075, fm: [2, 0.6] }, { w: 'triangle', f: 3136, at: 0.08, d: 0.2, v: 0.037 }] },
    heal: { var: 0.3, gap: 0.2, fn: () => arp([0, 4, 7, 12], 784, { step: 0.07, layer: { w: 'sine', a: 0.02, d: 0.25, v: 0.098, echo: 0.3, vib: [6, 12] } }) },
    magic: { var: 0, gap: 0.15, fn: (r) => [0, 1, 2, 3, 4].map((i) => ({ w: 'sine', f: 1047 * P(SCALES.penta[Math.floor(r() * 5)] + 12 * Math.floor(r() * 2)), at: i * 0.06, d: 0.35, v: 0.076, fm: [3, 0.8], echo: 0.3 })) },
  }
  const NAMES = Object.keys(SFX)

  // ---------- состояние ----------

  const A = core && core.A
  const R = { S: null, vol: readVolume(), musBus: null, lim: null, ready: false, last: {}, ends: [], streak: makeStreak(), song: null, want: null, timer: 0, t: 0, engines: [], track: null, mix: null, voices: [], bag: {}, far: 0, old: false, ring: [] }
  const MAX_SOUNDS = 28 // прежнее сведение (нет audio-voices.js): одновременных звуков, новый сверх предела не играет
  // Уровень музыки относительно звуков при одинаковой громкости. Дима 28.11.2026 (третий раз: «музыка опять сильно
  // громкая», упор на звуки): во всех движках на 8 дБ тише, 1,15 → 0,46. Прежний — globalThis.GOLEM_MUSIC_LEVEL = 'old'
  // до загрузки набора. Свои поправки движков (music.trim, город) считаются уже от нового уровня.
  const MUS = globalThis.GOLEM_MUSIC_LEVEL === 'old' ? 1.15 : 0.46
  // Слабый телефон (сенсорный экран и до 4 ядер): музыка без второго генератора и вибрато, узлов вдвое меньше.
  const LITE = (() => { try { const n = root.navigator; return !!(G.isTouch && n && n.hardwareConcurrency && n.hardwareConcurrency <= 4) } catch (_) { return false } })()
  const live = () => !!(A && A.ctx && A.ctx.state === 'running' && !A.muted)

  // Узлы расширения появляются вместе с AudioContext набора (по первому жесту игрока).
  function ensure() {
    if (!A || !A.ctx) return false
    const c = A.ctx
    if (R.S && R.S.ctx === c) return true
    R.S = synthOf(c)
    try {
      if (c.createDynamicsCompressor) limiter(c)
    } catch (e) { try { A.master.connect(c.destination) } catch (_) {} warn('audio limiter', e) }
    if (c.addEventListener) c.addEventListener('statechange', () => note('state'))
    note('ready')
    if (!R.guard && root.setInterval) R.guard = root.setInterval(safe('sound.guard', guard), 1000)
    R.musBus = c.createGain()
    R.musBus.connect(A.master)
    R.S.echo = makeEcho(c, 0.17, 0.28, A.sfx)
    applyVolume()
    // песня v2 скачана заранее: AudioContext появился (первое касание в меню), сразу разбираем её звук
    if (R.pre) preNow(c)
    // записанные звуки (golem-sfx@1), заказанные до первого касания: разбираем
    bankDecode()
    return true
  }
  // Ограничитель на выходе: мастер -> ограничитель -> динамики (пересборка: прежний отключается).
  function limiter(c) {
    if (R.lim) { try { R.lim.disconnect() } catch (_) {} }
    const l = c.createDynamicsCompressor()
    l.threshold.value = -4; l.knee.value = 4; l.ratio.value = 16; l.attack.value = 0.002; l.release.value = 0.18
    A.master.disconnect()
    A.master.connect(l)
    l.connect(c.destination)
    R.lim = l
    W.ctx = null
  }

  // ---------- сторож звука (Дима 01.12.2026: «в браузере пропадают музыка и звуки») ----------
  // Раз в секунду, пока страница видна и не ушла в сон набора (core.away):
  // - контекст не running: звонок, будильник, другое приложение забрало звук, resume из события вкладки не прошёл, а
  //   statechange больше не приходит (набор будил только по нему) — будим снова (core.wake), касание будит как раньше;
  // - выход молчит при включённом звуке (громкость мастера застряла в нуле: сон не отменился) — возвращаем её;
  // - ограничитель отдал NaN или молчит при сигнале на входе (один NaN от фильтра — и DynamicsCompressor молчит до
  //   перезагрузки страницы, вместе с ним вся музыка и звуки) — выход собирается заново.
  // Журнал: Golem.sound.journal() — последние 24 записи { t, what, state, ct }; коротко в __golemProbe.sound.
  const J = [], W = { ctx: null, inA: null, outA: null, buf: null, dead: 0, low: 0, wakes: 0, fixes: 0 }
  const clock = () => { try { return root.performance.now() } catch (_) { return Date.now() } }
  function note(what) {
    const c = A && A.ctx
    J.push({ t: Math.round(clock()), what, state: c ? c.state : '-', ct: c ? Math.round(c.currentTime * 100) / 100 : 0 })
    if (J.length > 24) J.shift()
    try { if (root.__golemProbe) root.__golemProbe.sound = { state: c ? c.state : '-', wakes: W.wakes, fixes: W.fixes, last: J.slice(-6) } } catch (_) {}
  }
  function rms(an) {
    an.getFloatTimeDomainData(W.buf)
    let s = 0
    for (let i = 0; i < W.buf.length; i++) { const x = W.buf[i]; if (!(x === x) || x === Infinity || x === -Infinity) return -1; s += x * x }
    return Math.sqrt(s / W.buf.length)
  }
  function guard() {
    const c = A && A.ctx, d = root.document
    if (!c || c.state === 'closed' || (d && d.visibilityState === 'hidden') || (core.away && core.away())) { W.low = W.dead = 0; return }
    if (c.state !== 'running') {
      W.wakes++; note('wake')
      if (core.wake) core.wake()
      else { const p = c.resume && c.resume(); if (p && p.catch) p.catch(() => {}) }
      return
    }
    const g = A.master && A.master.gain, vol = core.VOL || 0.8
    if (g && !A.muted && g.value < vol * 0.02) {
      if (++W.low >= 2) { W.low = 0; W.fixes++; note('gain'); if (core.wake) core.wake(); else { g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(vol, c.currentTime, 0.05) } }
    } else W.low = 0
    if (!R.lim || !c.createAnalyser) return
    if (W.ctx !== c) {
      W.ctx = c; W.buf = new Float32Array(256)
      W.inA = c.createAnalyser(); W.outA = c.createAnalyser(); W.inA.fftSize = W.outA.fftSize = 256
      A.master.connect(W.inA); R.lim.connect(W.outA)
      return
    }
    const a = rms(W.inA), b = rms(W.outA)
    // NaN сразу; тишина на выходе при сигнале на входе — три проверки подряд.
    if (b < 0 || a < 0 || (a > 0.003 && b < 1e-6 ? ++W.dead >= 3 : (W.dead = 0))) { W.dead = 0; W.fixes++; note(b < 0 || a < 0 ? 'nan' : 'mute'); limiter(c) }
  }
  function applyVolume() {
    if (!A || !A.ctx || !R.musBus) return
    const t = A.ctx.currentTime
    A.sfx.gain.setTargetAtTime(Math.max(0.0001, R.vol.sfx), t, 0.03)
    R.musBus.gain.setTargetAtTime(Math.max(0.0001, R.vol.music * MUS * (R.trim || 1)), t, 0.03)
  }

  const ALIAS = { shot: 'pistol', gun: 'pistol', smg: 'rifle', machinegun: 'rifle', sniper: 'rifle', revolver: 'pistol', plasma: 'laser', blast: 'explode', ricochet: 'hit_metal', pump: 'reload', blaster: 'laser', flintlock: 'musket', blunderbuss: 'musket', arrow: 'bow', crossbow: 'bow', flesh: 'hit_flesh', metal: 'hit_metal', wood: 'hit_wood', stone: 'hit_stone', death: 'kill', damage: 'hurt', level: 'levelup', roar: 'boss', ui: 'tap' }

  // Высота и тембр этого раза: разброс var, ступень серии, pitch от игры.
  function variation(def, o, now) {
    const r = Math.random
    let step = 0
    if (def.series && o.streak !== false) step = o.step !== undefined ? Math.max(0, Math.floor(num(o.step, 0))) : R.streak(def.series, now, def.win || 0.8, def.max || 12)
    const semis = (def.series ? scaleSemis(step, SCALES[def.scale || 'penta']) : 0) + num(o.pitch, 0) + (r() * 2 - 1) * (def.var === undefined ? 0.5 : def.var)
    return { step, p: Math.pow(2, semis / 12), f: 1 + (r() * 2 - 1) * 0.12, v: clamp(num(o.vol, 1), 0, 2) * (0.88 + r() * 0.12) }
  }

  // ---------- сведение: голоса по звуку и ролям (audio-voices.js) ----------

  // Сведение или null: файл не доехал либо включено прежнее (страница прослушивания «прежний / новый»).
  const vox = () => (R.old ? null : root.GolemVoices || null)
  const mixer = (X) => R.mix || (R.mix = X.createMixer({ total: LITE ? X.TOTAL_LITE : X.TOTAL }))
  // Цепочка одного звука: своя громкость (по ней он гаснет, когда вытеснен), срез верхов вдали, панорама.
  function chain(c, o, far) {
    let dest = A.sfx
    const pan = clamp(num(o.pan, 0), -1, 1)
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; p.connect(dest); dest = p }
    if (far && far.cutoff && c.createBiquadFilter) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = far.cutoff; f.Q.value = 0.5; f.connect(dest); dest = f }
    const g = c.createGain()
    g.connect(dest)
    return g
  }
  // Занять голос: null (пауза этого звука) или номер голоса. Вытесненные гаснут за X.FADE: лишняя старая
  // копия звука, старый голос роли, при общем переполнении самый старый звук низкой роли.
  function claim(X, q, now) {
    const a = mixer(X).admit(q)
    if (!a.ok) return 0
    for (const id of a.stop) {
      const v = R.voices.find((x) => x.id === id)
      if (!v) continue
      try {
        const p = v.g.gain
        p.cancelScheduledValues(now)
        p.setValueAtTime(Math.max(0.0001, p.value), now)
        p.linearRampToValueAtTime(0.0001, now + X.FADE)
        if (v.src) v.src.stop(now + X.FADE + 0.01)
        if (v.src2) v.src2.stop(now + X.FADE + 0.01)
      } catch (e) { warn('sound voice', e) }
      v.end = now + X.FADE
    }
    R.voices = R.voices.filter((v) => v.end > now)
    return a.id
  }

  function play(name, o) {
    o = o || {}
    const key = SFX[name] ? name : ALIAS[name]
    const def = SFX[key]
    if (!def) { warn('sound.play', new Error('no sound «' + name + '», available: ' + NAMES.join(' '))); return false }
    if (!live() || !ensure()) return false
    // Записанный звук набора (golem-sfx@1), если он есть и уже пришёл; иначе синтез.
    if (BANK[name] || BANK[key]) { try { if (playBank(name, key, def, o)) return true } catch (e) { warn('sound bank', e) } }
    const c = A.ctx, now = c.currentTime, X = vox()
    const gap = def.gap === undefined ? 0.035 : def.gap
    let dest = A.sfx, id = 0, g = null
    if (X) {
      const far = X.distance(o.dist, o)
      if (!far) { R.far++; return false }
      id = claim(X, { key: 'sfx:' + key, role: X.isRole(o.role) ? o.role : X.roleOfName(key), now, at: now, dur: 0.5, gap, poly: 3 }, now)
      if (!id) return false
      g = dest = chain(c, o, far)
      g.gain.value = Math.max(0.0001, far.vol)
    } else {
      if (R.last[key] !== undefined && now - R.last[key] < gap) return false
      R.ends = R.ends.filter((e) => e > now)
      if (R.ends.length >= MAX_SOUNDS) return false
      R.last[key] = now
      const pan = clamp(num(o.pan, 0), -1, 1)
      if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; p.connect(A.sfx); dest = p }
    }
    const k = variation(def, o, now)
    let end = now
    for (const L of def.fn(Math.random, o, k.step)) end = Math.max(end, voice(R.S, dest, L, now + Math.max(0, num(o.delay, 0)), k, R.S.echo))
    if (id) { R.voices.push({ id, g, src: null, end }); R.mix.end(id, end) } else R.ends.push(end)
    return true
  }

  // ---------- двигатель ----------

  // engine({ kind: 'car' | 'tank' | 'jet', vol }) → { set(скорость 0..1, ускорение?), stop() }. set звать каждый кадр.
  // Машина и танк с 04.12.2026 на записанных петлях мотора (golem-sfx@1: холостой ход, ход, нагрузка; у танка гусеницы):
  // пока петли грузятся, звучит прежний синтез, пришли — синтез плавно уходит. Реактивный (jet) синтезом.
  const MOTOR = { car: ['motor_idle', 'motor_cruise', 'motor_load'], tank: ['motor_tank', 'motor_idle'] }
  function motorBufs(kind) {
    const names = MOTOR[kind]
    if (!names || bankOff()) return null
    const out = []
    for (const n of names) { const l = bankReady(n); if (!l) return null; out.push(FILES[l[0]].ready) }
    return out
  }
  // Петля без щелчка: края записи с задержкой кодера mp3 подрезаны.
  function loopSrc(c, buf) {
    const s = c.createBufferSource(), d = buf.getChannelData(0), e = edgeTrim(d, buf.sampleRate, 0.06, 1e-4)
    s.buffer = buf; s.loop = true
    if (e.end - e.start > 0.5) { s.loopStart = e.start; s.loopEnd = e.end }
    return s
  }
  function engine(o) {
    o = o || {}
    const h = { kind: o.kind === 'jet' ? 'jet' : o.kind === 'tank' ? 'tank' : 'car', vol: clamp(num(o.vol, 1), 0, 2), speed: 0, boost: 0, nodes: null, dead: false, last: -1 }
    function buildRec(bufs) {
      const c = A.ctx, t = c.currentTime, out = c.createGain()
      out.gain.setValueAtTime(0.0001, t)
      out.connect(A.sfx)
      const n = { out, rec: true, src: [], layers: [] }
      for (const b of bufs) {
        const s = loopSrc(c, b), g = c.createGain()
        g.gain.value = 0.0001
        s.connect(g); g.connect(out)
        s.start(t, Math.random() * Math.max(0.01, b.duration - 0.2))
        n.src.push(s); n.layers.push({ s, g })
      }
      return n
    }
    function drop(n, f) {
      if (!n || !A.ctx) return
      const t = A.ctx.currentTime
      n.out.gain.cancelScheduledValues(t)
      n.out.gain.setTargetAtTime(0.0001, t, f)
      for (const x of n.src) { try { x.stop(t + f * 6) } catch (_) {} }
    }
    function build() {
      if (h.dead || !live() || !ensure()) return
      const bufs = h.kind !== 'jet' ? motorBufs(h.kind) : null
      if (h.nodes && (h.nodes.rec || !bufs)) return
      if (bufs) { drop(h.nodes, 0.25); h.nodes = buildRec(bufs); return }
      if (h.kind !== 'jet') { const names = MOTOR[h.kind]; if (names) bankLoad('motor') }
      const c = A.ctx, t = c.currentTime, out = c.createGain(), lp = c.createBiquadFilter()
      out.gain.setValueAtTime(0.0001, t)
      lp.type = 'lowpass'; lp.frequency.value = 400; lp.Q.value = 2
      lp.connect(out); out.connect(A.sfx)
      const n = { out, lp, src: [] }
      if (h.kind !== 'jet') {
        const a = c.createOscillator(), b = c.createOscillator(), am = c.createGain(), lfo = c.createOscillator(), lg = c.createGain()
        a.type = 'sawtooth'; b.type = 'square'
        am.gain.value = 0.7; lfo.type = 'sine'; lg.gain.value = 0.3
        a.connect(am); b.connect(am); am.connect(lp); lfo.connect(lg); lg.connect(am.gain)
        n.a = a; n.b = b; n.lfo = lfo; n.src.push(a, b, lfo)
      } else {
        const a = c.createOscillator()
        a.type = 'triangle'; a.connect(lp); n.a = a; n.src.push(a)
      }
      const s = c.createBufferSource(), ng = c.createGain(), bp = c.createBiquadFilter()
      s.buffer = R.S.noise; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 0.8; ng.gain.value = 0.0001
      s.connect(bp); bp.connect(ng); ng.connect(out)
      n.noise = ng; n.bp = bp; n.src.push(s)
      for (const x of n.src) x.start(t)
      h.nodes = n
    }
    function apply() {
      build()
      const n = h.nodes
      if (!n) return
      const s = clamp(h.speed + h.boost * 0.25, 0, 1.3), t = A.ctx.currentTime, tc = 0.08
      if (n.rec) return applyRec(n, s, t)
      const vol = h.vol * (0.09 + s * 0.07)
      n.out.gain.setTargetAtTime(Math.max(0.0001, vol), t, tc)
      if (h.kind !== 'jet') {
        const f = 42 + s * 120
        n.a.frequency.setTargetAtTime(f, t, tc); n.b.frequency.setTargetAtTime(f * 0.5, t, tc); n.lfo.frequency.setTargetAtTime(f * 0.5, t, tc)
        n.lp.frequency.setTargetAtTime(300 + s * 2600, t, tc)
        n.noise.gain.setTargetAtTime(0.02 + s * 0.12 + h.boost * 0.15, t, tc); n.bp.frequency.setTargetAtTime(500 + s * 1800, t, tc)
      } else {
        n.a.frequency.setTargetAtTime(90 + s * 260, t, tc)
        n.lp.frequency.setTargetAtTime(500 + s * 3000, t, tc)
        n.noise.gain.setTargetAtTime(0.1 + s * 0.35 + h.boost * 0.3, t, tc); n.bp.frequency.setTargetAtTime(700 + s * 3500, t, tc)
      }
    }
    // Записанный мотор: машина — холостой ход уходит, ход растёт и поднимается с скоростью, нагрузка на ускорении;
    // танк — гусеницы и рокот, высота и громкость по скорости. Уровни сверены с прежним синтезом (замер 04.12).
    const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k) }
    function applyRec(n, s, t) {
      const tc = 0.12, L = n.layers, set = (p, v) => p.setTargetAtTime(v, t, tc)
      if (h.kind === 'tank') {
        set(n.out.gain, Math.max(0.0001, h.vol * 0.42 * (0.55 + 0.45 * Math.min(1, s))))
        set(L[0].g.gain, 0.15 + 0.85 * ss(0.02, 0.35, s)); set(L[0].s.playbackRate, 0.8 + 0.35 * s)
        set(L[1].g.gain, 0.7 - 0.45 * ss(0.05, 0.5, s)); set(L[1].s.playbackRate, 0.7 + 0.25 * s)
        return
      }
      set(n.out.gain, Math.max(0.0001, h.vol * 0.5))
      set(L[0].g.gain, 0.08 + 0.92 * (1 - ss(0.04, 0.45, s))); set(L[0].s.playbackRate, 0.95 + 0.45 * s)
      set(L[1].g.gain, 0.0001 + 0.85 * ss(0.02, 0.35, s)); set(L[1].s.playbackRate, 0.72 + 0.6 * s)
      set(L[2].g.gain, 0.0001 + 0.75 * h.boost * ss(0.05, 0.3, s)); set(L[2].s.playbackRate, 0.8 + 0.45 * s)
    }
    h.set = safe('engine.set', (speed, boost) => {
      if (h.dead) return h
      h.speed = clamp(num(speed, 0), 0, 1.3); h.boost = boost ? 1 : 0
      const key = Math.round(h.speed * 200) + h.boost * 1000
      // петли пришли, а скорость та же: перестраиваем
      const swap = h.nodes && !h.nodes.rec && h.kind !== 'jet' && !!motorBufs(h.kind)
      if (key !== h.last || !h.nodes || swap) { h.last = key; apply() }
      return h
    }, () => h)
    h.stop = safe('engine.stop', () => {
      h.dead = true
      const n = h.nodes
      h.nodes = null
      R.engines = R.engines.filter((e) => e !== h)
      if (!n || !A.ctx) return
      const t = A.ctx.currentTime
      n.out.gain.setTargetAtTime(0.0001, t, 0.08)
      for (const x of n.src) { try { x.stop(t + 0.5) } catch (_) {} }
    })
    R.engines.push(h)
    return h
  }

  // ---------- музыка ----------

  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12)
  // Инструменты: (частота, длина в секундах, сила 0..1) → слои.
  const INST = {
    pluck: (f, l, v) => [{ w: 'square', f, d: Math.min(0.35, l * 1.3), v: 0.055 * v, flt: ['lowpass', f * 6, 2, f * 1.6] }],
    chip: (f, l, v) => [{ w: 'pulse', f, d: 0.06, h: Math.max(0, l * 0.8 - 0.06), v: 0.05 * v }],
    chiparp: (f, l, v) => [{ w: 'pulse12', f, d: 0.07, v: 0.045 * v }],
    chipbass: (f, l, v) => [{ w: 'triangle', f, d: 0.05, h: Math.max(0, l * 0.85 - 0.05), v: 0.15 * v }],
    saw: (f, l, v) => [{ w: 'sawtooth', f, a: 0.01, d: 0.15, h: Math.max(0, l - 0.12), v: 0.032 * v, det: 9, flt: ['lowpass', Math.min(9000, f * 5), 1], vib: [5.5, 12], echo: 0.3 }],
    saw16: (f, l, v) => [{ w: 'sawtooth', f, d: 0.11, v: 0.035 * v, flt: ['lowpass', f * 6, 3, f * 1.5], echo: 0.35 }],
    brass: (f, l, v) => [{ w: 'sawtooth', f, a: 0.04, d: 0.2, h: Math.max(0, l - 0.12), v: 0.04 * v, det: 6, flt: ['lowpass', f * 1.5, 1.5, f * 5, 0.08] }],
    flute: (f, l, v) => [{ w: 'sine', f, a: 0.05, d: 0.15, h: Math.max(0, l - 0.12), v: 0.075 * v, vib: [5, 14] }, { w: 'triangle', f: f * 2, a: 0.05, d: 0.1, h: Math.max(0, l - 0.12), v: 0.01 * v }, { w: 'noise', a: 0.02, d: 0.08, v: 0.01 * v, flt: ['bandpass', f * 2, 3] }],
    bell: (f, l, v) => [{ w: 'sine', f, d: Math.max(0.5, l * 2), v: 0.06 * v, fm: [3.5, 1.4], echo: 0.25 }],
    lute: (f, l, v) => [{ w: 'triangle', f, d: 0.35, v: 0.09 * v }, { w: 'square', f, d: 0.12, v: 0.018 * v, flt: ['lowpass', f * 4] }],
    pad: (f, l, v) => [{ w: 'sawtooth', f, a: Math.min(0.5, l * 0.3), d: 0.4, h: Math.max(0, l - 0.3), v: 0.03 * v, det: 12, flt: ['lowpass', 1400, 0.7] }],
    choir: (f, l, v) => [{ w: 'sawtooth', f, a: 0.3, d: 0.4, h: l * 0.7, v: 0.022 * v, det: 8, flt: ['bandpass', 900, 2], vib: [5, 10] }, { w: 'sine', f, a: 0.3, d: 0.4, h: l * 0.7, v: 0.02 * v }],
    stab: (f, l, v) => [{ w: 'sawtooth', f, d: 0.14, v: 0.034 * v, det: 10, flt: ['lowpass', 2600, 1, 900] }],
    sub: (f, l, v) => [{ w: 'sine', f, d: 0.12, h: Math.max(0, l * 0.8 - 0.1), v: 0.2 * v }, { w: 'triangle', f: f * 2, d: 0.08, v: 0.025 * v }],
    pump: (f, l, v) => [{ w: 'sawtooth', f, d: Math.min(0.25, l), v: 0.07 * v, flt: ['lowpass', f * 5, 2, f * 1.5] }, { w: 'sine', f, d: Math.min(0.25, l), v: 0.1 * v }],
    ostinato: (f, l, v) => [{ w: 'sawtooth', f, d: 0.12, v: 0.06 * v, flt: ['lowpass', f * 4, 1.5, f * 1.5] }, { w: 'sine', f, d: 0.1, v: 0.06 * v }],
    drone: (f, l, v) => [{ w: 'sawtooth', f, a: 1.2, d: 1.5, h: Math.max(0, l - 1.5), v: 0.03 * v, det: 7, flt: ['lowpass', 380, 1] }, { w: 'sine', f: f / 2, a: 1, d: 1.5, h: Math.max(0, l - 1.5), v: 0.07 * v }],
    fifths: (f, l, v) => [{ w: 'triangle', f, a: 0.2, d: 0.5, h: Math.max(0, l - 0.5), v: 0.08 * v }, { w: 'triangle', f: f * 1.5, a: 0.2, d: 0.5, h: Math.max(0, l - 0.5), v: 0.04 * v }],
    glass: (f, l, v) => [{ w: 'sine', f, a: 0.2, d: Math.max(0.8, l), v: 0.03 * v, vib: [3, 20], echo: 0.45 }, { w: 'sine', f: f * 1.414, a: 0.4, d: Math.max(0.8, l), v: 0.008 * v }],
    // Тембры стилей (STYLES): духовые, смычковые, щипковые, хоры, колокола, бурдоны.
    fife: (f, l, v) => [{ w: 'triangle', f, a: 0.015, d: 0.09, h: Math.max(0, l - 0.08), v: 0.07 * v, vib: [6, 9] }, { w: 'sine', f: f * 2, a: 0.015, d: 0.06, h: Math.max(0, l - 0.08), v: 0.012 * v }, { w: 'noise', a: 0.01, d: 0.04, v: 0.012 * v, flt: ['bandpass', f * 3, 4] }],
    oboe: (f, l, v) => [{ w: 'square', f, a: 0.03, d: 0.1, h: Math.max(0, l - 0.1), v: 0.04 * v, flt: ['bandpass', f * 3, 1.4], vib: [5.5, 8] }, { w: 'sawtooth', f, a: 0.03, d: 0.08, h: Math.max(0, l - 0.1), v: 0.012 * v, flt: ['lowpass', f * 4] }],
    harpsi: (f, l, v) => [{ w: 'sawtooth', f, d: Math.min(0.7, 0.25 + l), v: 0.03 * v, flt: ['lowpass', f * 8, 1, f * 2] }, { w: 'square', f: f * 2, d: 0.06, v: 0.008 * v, flt: ['highpass', f * 2] }],
    bassoon: (f, l, v) => [{ w: 'sawtooth', f, a: 0.025, d: 0.08, h: Math.max(0, l - 0.09), v: 0.06 * v, flt: ['lowpass', f * 3.5, 2.5] }, { w: 'sine', f, a: 0.02, d: 0.08, h: Math.max(0, l - 0.09), v: 0.05 * v }],
    accordion: (f, l, v) => [{ w: 'sawtooth', f, a: 0.05, d: 0.1, h: Math.max(0, l - 0.1), v: 0.032 * v, det: 16, flt: ['bandpass', f * 2.5, 0.9] }, { w: 'square', f: f / 2, a: 0.05, d: 0.1, h: Math.max(0, l - 0.1), v: 0.012 * v, flt: ['lowpass', f * 2] }],
    fiddle: (f, l, v) => [{ w: 'sawtooth', f, a: 0.025, d: 0.09, h: Math.max(0, l - 0.08), v: 0.034 * v, flt: ['lowpass', f * 4.5, 1.3], vib: [6, 13] }, { w: 'noise', a: 0.008, d: 0.035, v: 0.007 * v, flt: ['bandpass', f * 3, 6] }],
    horn: (f, l, v) => [{ w: 'sawtooth', f, a: 0.08, d: 0.25, h: Math.max(0, l - 0.2), v: 0.04 * v, det: 5, flt: ['lowpass', f * 1.3, 1, f * 3.5, 0.18] }, { w: 'sine', f, a: 0.07, d: 0.25, h: Math.max(0, l - 0.2), v: 0.03 * v }],
    strings: (f, l, v) => [{ w: 'sawtooth', f, a: Math.min(0.3, 0.08 + l * 0.2), d: 0.3, h: Math.max(0, l - 0.25), v: 0.022 * v, det: 11, flt: ['lowpass', f * 4, 0.7], vib: [5.2, 11] }],
    cello: (f, l, v) => [{ w: 'sawtooth', f, a: 0.1, d: 0.3, h: Math.max(0, l - 0.25), v: 0.04 * v, det: 4, flt: ['lowpass', f * 3, 1.3], vib: [5, 9] }],
    pizz: (f, l, v) => [{ w: 'triangle', f, d: 0.22, v: 0.11 * v }, { w: 'sawtooth', f, d: 0.05, v: 0.02 * v, flt: ['lowpass', f * 3] }],
    tuba: (f, l, v) => [{ w: 'sawtooth', f, a: 0.02, d: 0.12, h: Math.max(0, l * 0.6 - 0.1), v: 0.045 * v, flt: ['lowpass', f * 2.5, 2] }, { w: 'sine', f, a: 0.02, d: 0.15, h: Math.max(0, l * 0.6 - 0.1), v: 0.12 * v }],
    guitar: (f, l, v) => [{ w: 'triangle', f, d: 0.7, v: 0.075 * v }, { w: 'sawtooth', f, d: 0.18, v: 0.014 * v, flt: ['lowpass', f * 5, 1, f * 1.5] }],
    dbass: (f, l, v) => [{ w: 'sine', f, a: 0.008, d: Math.min(0.6, l + 0.1), v: 0.2 * v }, { w: 'triangle', f: f * 2, d: 0.09, v: 0.03 * v }],
    talharpa: (f, l, v) => [{ w: 'sawtooth', f, a: 0.11, d: 0.25, h: Math.max(0, l - 0.2), v: 0.03 * v, det: 5, flt: ['bandpass', f * 2.4, 1.1], vib: [4.6, 9] }, { w: 'sawtooth', f, a: 0.12, d: 0.25, h: Math.max(0, l - 0.2), v: 0.012 * v, flt: ['lowpass', f * 1.6, 0.8] }, { w: 'noise', a: 0.04, d: 0.1, v: 0.008 * v, flt: ['bandpass', f * 5, 3] }],
    throat: (f, l, v) => [{ w: 'sawtooth', f, a: 0.35, d: 0.5, h: Math.max(0, l - 0.4), v: 0.03 * v, det: 6, flt: ['bandpass', 380, 3.5] }, { w: 'sawtooth', f, a: 0.35, d: 0.5, h: Math.max(0, l - 0.4), v: 0.012 * v, flt: ['bandpass', 1100, 6] }, { w: 'sine', f, a: 0.35, d: 0.5, h: Math.max(0, l - 0.4), v: 0.035 * v }],
    bourdon: (f, l, v) => [{ w: 'sawtooth', f, a: 0.6, d: 0.8, h: Math.max(0, l - 0.8), v: 0.022 * v, flt: ['lowpass', 520, 1] }, { w: 'sawtooth', f: f * 1.5, a: 0.6, d: 0.8, h: Math.max(0, l - 0.8), v: 0.014 * v, flt: ['lowpass', 760, 1] }, { w: 'sine', f: f / 2, a: 0.6, d: 0.8, h: Math.max(0, l - 0.8), v: 0.05 * v }],
    aah: (f, l, v) => [{ w: 'sawtooth', f, a: 0.12, d: 0.3, h: Math.max(0, l - 0.25), v: 0.022 * v, det: 7, flt: ['bandpass', 760, 2.5], vib: [5, 15] }, { w: 'sawtooth', f, a: 0.12, d: 0.3, h: Math.max(0, l - 0.25), v: 0.01 * v, flt: ['bandpass', 1150, 4] }, { w: 'sine', f, a: 0.12, d: 0.3, h: Math.max(0, l - 0.25), v: 0.02 * v }],
    bigbell: (f, l, v) => [{ w: 'sine', f, d: Math.max(1.6, l * 2), v: 0.05 * v, fm: [1.41, 1.6], echo: 0.3 }, { w: 'sine', f: f / 2, d: Math.max(1.2, l * 1.5), v: 0.025 * v }],
    organ: (f, l, v) => [{ w: 'sine', f, a: 0.08, d: 0.3, h: Math.max(0, l - 0.25), v: 0.08 * v }, { w: 'sine', f: f * 2, a: 0.08, d: 0.3, h: Math.max(0, l - 0.25), v: 0.03 * v }, { w: 'triangle', f: f * 3, a: 0.08, d: 0.3, h: Math.max(0, l - 0.25), v: 0.01 * v }],
    whistle: (f, l, v) => [{ w: 'sine', f, a: 0.02, d: 0.08, h: Math.max(0, l - 0.07), v: 0.065 * v, vib: [6.5, 16] }, { w: 'noise', a: 0.01, d: 0.04, v: 0.01 * v, flt: ['bandpass', f * 2, 5] }],
    bouzouki: (f, l, v) => [{ w: 'sawtooth', f, d: 0.4, v: 0.026 * v, det: 9, flt: ['lowpass', f * 4, 1, f * 1.3] }],
  }
  const DRUM = {
    kick: (v) => [{ w: 'sine', f: 150, to: 45, st: 0.12, d: 0.22, v: 0.36 * v }, { w: 'noise', d: 0.012, v: 0.05 * v, flt: ['highpass', 3000] }],
    snare: (v) => [{ w: 'noise', d: 0.15, v: 0.13 * v, flt: ['bandpass', 1900, 0.8] }, { w: 'triangle', f: 200, to: 160, d: 0.07, v: 0.1 * v }],
    snarebig: (v) => [{ w: 'noise', d: 0.3, v: 0.12 * v, flt: ['bandpass', 1700, 0.7], echo: 0.3 }, { w: 'triangle', f: 190, to: 150, d: 0.08, v: 0.1 * v }],
    clap: (v) => [0, 0.011, 0.022].map((at) => ({ w: 'noise', at, d: at > 0.02 ? 0.12 : 0.012, v: 0.11 * v, flt: ['bandpass', 1300, 1.2] })),
    hat: (v) => [{ w: 'noise', d: 0.03, v: 0.05 * v, flt: ['highpass', 7500] }],
    ohat: (v) => [{ w: 'noise', d: 0.16, v: 0.04 * v, flt: ['highpass', 7000] }],
    tom: (v) => [{ w: 'sine', f: 130, to: 80, d: 0.25, v: 0.24 * v }],
    taiko: (v) => [{ w: 'sine', f: 85, to: 50, d: 0.45, v: 0.36 * v, dr: 1 }, { w: 'noise', d: 0.08, v: 0.1 * v, flt: ['lowpass', 600] }],
    crash: (v) => [{ w: 'noise', d: 1.1, v: 0.06 * v, flt: ['highpass', 4500] }],
    shaker: (v) => [{ w: 'noise', a: 0.01, d: 0.05, v: 0.035 * v, flt: ['bandpass', 6500, 1.5] }],
    tamb: (v) => [{ w: 'noise', d: 0.08, v: 0.045 * v, flt: ['highpass', 6000] }, { w: 'square', f: 5200, d: 0.03, v: 0.005 * v }],
    hand: (v) => [{ w: 'sine', f: 220, to: 160, d: 0.12, v: 0.15 * v }, { w: 'noise', d: 0.03, v: 0.045 * v, flt: ['bandpass', 1500, 2] }],
    nkick: (v) => [{ w: 'noise', d: 0.06, v: 0.2 * v, flt: ['lowpass', 400] }, { w: 'square', f: 110, to: 50, d: 0.06, v: 0.07 * v }],
    nsnare: (v) => [{ w: 'noise', d: 0.09, v: 0.11 * v, flt: ['lowpass', 5000] }],
    nhat: (v) => [{ w: 'noise', d: 0.02, v: 0.04 * v, flt: ['highpass', 8000] }],
    heart: (v) => [{ w: 'sine', f: 62, to: 42, d: 0.14, v: 0.38 * v }, { w: 'sine', at: 0.18, f: 58, to: 40, d: 0.16, v: 0.3 * v }],
    riser: (v) => [{ w: 'noise', a: 1.6, d: 0.3, v: 0.06 * v, flt: ['bandpass', 300, 4, 3000, 1.9] }],
    // Ударные стилей: литавры, военный и большой барабаны, рамочный барабан, коробочка, топот, удар, волна.
    timp: (v) => [{ w: 'sine', f: 98, to: 88, st: 0.5, d: 0.8, v: 0.3 * v }, { w: 'sine', f: 196, to: 176, d: 0.25, v: 0.05 * v }, { w: 'noise', d: 0.04, v: 0.05 * v, flt: ['lowpass', 900] }],
    sdrum: (v) => [{ w: 'noise', d: 0.11, v: 0.11 * v, flt: ['bandpass', 2600, 0.8] }, { w: 'triangle', f: 230, to: 180, d: 0.05, v: 0.07 * v }],
    bdrum: (v) => [{ w: 'sine', f: 72, to: 46, st: 0.2, d: 0.5, v: 0.3 * v }, { w: 'noise', d: 0.04, v: 0.05 * v, flt: ['lowpass', 300] }],
    frame: (v) => [{ w: 'sine', f: 92, to: 58, st: 0.1, d: 0.38, v: 0.32 * v }, { w: 'noise', d: 0.05, v: 0.07 * v, flt: ['lowpass', 1100] }],
    frametap: (v) => [{ w: 'noise', d: 0.035, v: 0.055 * v, flt: ['bandpass', 2000, 1.4] }, { w: 'sine', f: 300, to: 230, d: 0.04, v: 0.035 * v }],
    wood: (v) => [{ w: 'sine', f: 880, to: 800, d: 0.045, v: 0.08 * v }, { w: 'noise', d: 0.01, v: 0.03 * v, flt: ['bandpass', 2500, 3] }],
    stomp: (v) => [{ w: 'sine', f: 85, to: 45, d: 0.16, v: 0.28 * v }, { w: 'noise', d: 0.06, v: 0.08 * v, flt: ['lowpass', 520] }],
    boom: (v) => [{ w: 'sine', f: 58, to: 33, st: 0.5, d: 1.3, v: 0.38 * v, dr: 1 }, { w: 'noise', d: 0.3, v: 0.06 * v, flt: ['lowpass', 260] }],
    wave: (v) => [{ w: 'pink', a: 1.3, d: 1.9, v: 0.05 * v, flt: ['lowpass', 700, 0.7, 2200, 1.4] }],
  }
  // Настроения. key тоника (MIDI), prog аккорды тактов ступенями гаммы, rhythm ритмы мелодии,
  // bass/chord/arp рисунки по уровням (r тоника, o октава, f квинта, x удар), drums рисунки 1..3.
  const MOODS = {
    hyper: {
      bpm: 124, key: 62, scale: 'major', prog: [[0, 4, 5, 3], [3, 4, 0, 5], [5, 3, 0, 4]], lead: 'pluck', leadOct: 12, bass: 'pump', chord: 'stab', arp: 'bell', arpPat: 'up8', fill: 'snare', crash: 1,
      rhythm: ['x.x.x.xx..x.x...', 'x..x..x.x.x.xx..', 'x.x...x.x.x.x...', 'xx..x.x...x.x.x.'],
      bassPat: ['r.......r.......', 'r...r...r...r...', 'r.ror.orr.ror.or'], chordPat: ['..x...x...x...x.', '..x...x...x...x.', '..x..x.x..x..x.x'],
      drums: { kick: ['x.......x.......', 'x...x...x...x...', 'x...x...x...x.x.'], clap: ['........x.......', '....x.......x...', '....x.......x...'], hat: ['..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx'] },
    },
    adventure: {
      bpm: 100, key: 60, scale: 'major', prog: [[0, 4, 5, 3], [3, 0, 4, 4], [5, 3, 4, 0]], lead: 'flute', leadOct: 12, bass: 'sub', chord: 'pad', arp: 'lute', arpPat: 'ud8', swing: 0.08, fill: 'tom',
      rhythm: ['x..x..x.x-......', 'x.x.x...x..x....', 'x...x.x.x.x.x...', 'x..x..x...x.x...'],
      bassPat: ['r...............', 'r.......f.......', 'r..r..f.r..r..f.'],
      drums: { tom: ['x...............', 'x.......x.......', 'x.....x.x...x...'], shaker: ['....x.......x...', '..x...x...x...x.', 'xxxxxxxxxxxxxxxx'], kick: ['................', '................', 'x.......x.......'] },
    },
    epic: {
      bpm: 132, key: 50, scale: 'minor', prog: [[0, 5, 2, 6], [0, 3, 6, 4], [5, 6, 4, 4]], lead: 'brass', leadOct: 12, bass: 'ostinato', chord: 'choir', arp: 'brass', arpPat: 'stab', arpOct: 0, fill: 'taiko', crash: 1,
      rhythm: ['x-------x---x---', 'x---x---x-x-x---', 'x-----x-x-------'],
      bassPat: ['r.......r.......', 'r.r.r.r.r.r.r.r.', 'rrrrrrrrrrrrrrrr'],
      drums: { taiko: ['x...............', 'x.......x.....x.', 'x..x..x.x..x..x.'], snare: ['................', '........x.......', '....x.......x.xx'], ohat: ['................', '................', '..x...x...x...x.'] },
    },
    race: {
      bpm: 116, key: 57, scale: 'minor', prog: [[0, 5, 2, 6], [5, 3, 0, 4], [0, 6, 5, 6]], lead: 'saw', leadOct: 12, bass: 'pump', chord: 'pad', arp: 'saw16', arpPat: 'up16', fill: 'snare', crash: 1,
      rhythm: ['x-..x-..x-x-....', 'x---x.x.x---....', 'x.x.x---x.x.x---'],
      bassPat: ['r.......r.......', 'r.r.r.r.r.r.r.r.', 'rorororororororo'],
      drums: { kick: ['x.......x.......', 'x...x...x...x...', 'x...x...x...x...'], snarebig: ['................', '....x.......x...', '....x.......x..x'], hat: ['..x...x...x...x.', '..x...x...x...x.', 'x.xxx.xxx.xxx.xx'] },
    },
    horror: {
      bpm: 64, key: 45, scale: 'phryg', prog: [[0, 0, 1, 0], [0, 5, 1, 0]], lead: 'glass', leadOct: 24, bass: 'drone', chord: 'pad', arp: 'glass', arpPat: 'rare', chordLow: 1,
      rhythm: ['x---------------', '........x-------', '................', '....x-------....'],
      bassPat: ['r...............', 'r...............', 'r...............'],
      drums: { heart: ['................', 'x...............', 'x.......x.......'] },
    },
    retro: {
      bpm: 140, key: 60, scale: 'major', prog: [[0, 5, 3, 4], [0, 3, 4, 0], [5, 3, 4, 4]], lead: 'chip', leadOct: 12, bass: 'chipbass', chord: null, arp: 'chiparp', arpPat: 'up16', fill: 'nsnare', crash: 1,
      rhythm: ['x.x.x.x.x...x...', 'x..x..x.x.x.x...', 'x-x-x.x.x-......', 'x.xxx.x.x.x.xx..'],
      bassPat: ['r.......r.......', 'r.o.r.o.r.o.r.o.', 'roroflfoforoflfo'],
      drums: { nkick: ['x.......x.......', 'x...x...x...x...', 'x...x...x.x.x...'], nsnare: ['................', '....x.......x...', '....x.......x.x.'], nhat: ['..x...x...x...x.', 'x.x.x.x.x.x.x.x.', 'xxxxxxxxxxxxxxxx'] },
    },
    space: {
      bpm: 92, key: 57, scale: 'lydian', prog: [[0, 1, 5, 4], [5, 1, 3, 0]], lead: 'bell', leadOct: 12, bass: 'sub', chord: 'pad', arp: 'bell', arpPat: 'ud8', fill: 'tom',
      rhythm: ['x-------x-------', 'x---x-------x---', 'x-------....x---'],
      bassPat: ['r...............', 'r.......r.......', 'r.....r...r.....'],
      drums: { hat: ['....x.......x...', '..x...x...x...x.', 'x.x.x.x.x.x.x.x.'], kick: ['x...............', 'x.......x.......', 'x.......x.......'], snare: ['................', '................', '....x.......x...'] },
    },
    medieval: {
      bpm: 112, key: 62, scale: 'dorian', prog: [[0, 6, 0, 4], [0, 3, 6, 0], [5, 6, 0, 4]], lead: 'flute', leadOct: 12, bass: 'fifths', chord: null, arp: 'lute', arpPat: 'ud8', swing: 0.12, fill: 'hand',
      rhythm: ['x--x--x-x-x-x---', 'x-x-x---x--x-x--', 'x--xx-x-x---x---'],
      bassPat: ['r...............', 'r.......r.......', 'r.......r.......'],
      drums: { hand: ['x.....x.........', 'x.....x...x.....', 'x..x..x...x.x...'], tamb: ['........x.......', '....x.......x...', '..x...x...x...x.'] },
    },
  }
  // Стили аранжировки: start({ style, seed, intensity }). Свои лад, размер, темп, тембры, ударные, бас,
  // контрмелодия и форма (I вступление, A тема, B середина, T переход, R возврат темы; дальше по кругу с A).
  // Рисунки по шагам такта (в 4/4 16, в 3/4 и 6/8 12): [спокойно, бой, бой к концу четверти тактов].
  // bass: r корень, f квинта, t терция, o октава. harm.mode: block аккорд, arp перебор, pad тянуть.
  // Ударные: x удар, X акцент, o тихо. amb: [звук, раз в N тактов]. orn: доля длинных нот с форшлагом.
  const STYLES = {
    march: {
      meter: '4/4', bpm: 108, key: 62, scale: 'major',
      lead: { inst: 'fife', oct: 12 }, counter: { inst: 'oboe', oct: 0 }, dbl: { inst: 'horn', oct: -12 },
      bass: { inst: 'bassoon', oct: -24, pat: ['r...f...r...f...', 'r.r.f.f.r.r.o.f.'] },
      harm: { inst: 'harpsi', oct: 0, mode: 'block', pat: ['x...x...x...x...', 'x.x.x.x.x.x.x.x.'] },
      drums: { sdrum: ['....x.......x.x.', 'x.xxx.x.x.xxx.xx'], bdrum: ['x.......x.......', 'x...x...x...x...'] },
      fill: 'sdrum', crash: 'crash',
      rhythm: ['x--xx-x-x-x-x---', 'x-x-x--xx---x---', 'x---x-xxx---x-x-', 'x--xx--xx-x-x---'],
      rhythmB: ['x---x---x-x-x---', 'x-x-x-x-x---x---', 'x-----x-x---x---'],
      cad: 'x-x-x---x-------',
      prog: { I: [0, 4], A: [0, 3, 0, 4, 0, 3, 4, 0], B: [3, 0, 4, 0, 3, 0, 1, 4], T: [4, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    shanty: {
      meter: '6/8', bpm: 56, key: 64, scale: 'minor',
      lead: { inst: 'accordion', oct: 0 }, counter: { inst: 'cello', oct: 0 }, dbl: { inst: 'fiddle', oct: 0 },
      bass: { inst: 'dbass', oct: -24, pat: ['r.....f.....', 'r..r..f..f..'] },
      harm: { inst: 'guitar', oct: -12, mode: 'arp', pat: ['x.x.x.x.x.x.', 'x.xxx.x.xxx.'] },
      drums: { stomp: ['x.....x.....', 'x.....x.....'], clap: ['', '......x.....'], tamb: ['', '..x.x...x.x.'] },
      amb: ['wave', 2], fill: 'stomp', crash: 'crash',
      rhythm: ['x---x-x---x-', 'x-x-x-x---x-', 'x-----x-x-x-', 'x---x-x-x-x-'],
      rhythmB: ['x-----x-----', 'x---x-x-----', 'x-x-x-x-----'],
      cad: 'x-x-x-x-----',
      prog: { I: [0, 0], A: [0, 6, 5, 4, 0, 6, 4, 0], B: [2, 6, 0, 4, 5, 2, 3, 4], T: [5, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    heroic: {
      meter: '4/4', bpm: 92, key: 58, scale: 'major',
      lead: { inst: 'horn', oct: 12 }, counter: { inst: 'strings', oct: 12 }, dbl: { inst: 'strings', oct: 12 },
      bass: { inst: 'cello', oct: -24, pat: ['r.......f.......', 'r.r.r.r.f.f.f.f.'] },
      pad: { inst: 'strings', oct: 0 },
      harm: { inst: 'brass', oct: 0, mode: 'block', pat: ['', 'x.....x.....x...'] },
      drums: { timp: ['x...............', 'x.....x.x...x.x.', 'x.x.x.x.x.x.x.xx'], sdrum: ['', '....x..x....x.xx'], bdrum: ['', 'x.......x.......'] },
      fill: 'timp', crash: 'crash',
      rhythm: ['x-----x-x---x---', 'x---x---x-----x-', 'x-----x-x-x-x---', 'x--xx-------x---'],
      rhythmB: ['x-------x-------', 'x---x-x-x-------', 'x-------x---x---'],
      cad: 'x---x---x-------',
      prog: { I: [0, 3], A: [0, 5, 3, 4, 0, 5, 4, 0], B: [5, 2, 3, 0, 5, 2, 3, 4], T: [3, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    phrygian: {
      meter: '4/4', bpm: 70, key: 52, scale: 'phryg',
      lead: { inst: 'aah', oct: 12 }, counter: { inst: 'cello', oct: 0 }, dbl: { inst: 'brass', oct: -12 },
      bass: { inst: 'ostinato', oct: -12, pat: ['r...............', 'r.r.r.rrr.r.r.rr'] },
      pad: { inst: 'choir', oct: 0 },
      drone: { inst: 'drone', oct: -12 },
      drums: { taiko: ['x...............', 'x..x..x.x..x..x.', 'x.xx.xx.x.xx.xxx'], tom: ['', '....x.......x.xx'], snarebig: ['', '........x.......'] },
      fill: 'tom', crash: 'boom',
      rhythm: ['x-------x---x---', 'x---x-------x---', 'x-----x-x-------', 'x---x---x---x---'],
      rhythmB: ['x---x---x-------', 'x-x-x-x-x-------', 'x-------x-x-x---'],
      cad: 'x-------x-------',
      prog: { I: [0, 0], A: [0, 1, 6, 1, 0, 1, 5, 0], B: [3, 5, 1, 0, 3, 5, 6, 1], T: [1, 1] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    pizzicato: {
      meter: '4/4', bpm: 120, key: 65, scale: 'major',
      lead: { inst: 'pizz', oct: 12 }, counter: { inst: 'bassoon', oct: -12 }, dbl: { inst: 'oboe', oct: 0 },
      bass: { inst: 'tuba', oct: -24, pat: ['r.......f.......', 'r...f...r...f...'] },
      harm: { inst: 'pizz', oct: 0, mode: 'block', pat: ['....x.......x...', '..x...x...x...x.'] },
      drums: { wood: ['....x.......x...', 'x...x.x.x...x.x.'], sdrum: ['', '....x.......x...'], bdrum: ['', 'x.......x.......'] },
      fill: 'wood', crash: null,
      rhythm: ['x.x.x...x.x.x...', 'x.xxx.x.x...x...', 'x...x.x.x.x.x...', 'xx.xx...x.x.x...'],
      rhythmB: ['x-x-x-x-x---x---', 'x.x.x.x.x.x.x...', 'x---x.x.x---x...'],
      cad: 'x.x.x...x.......',
      prog: { I: [0, 4], A: [0, 4, 0, 4, 0, 4, 4, 0], B: [3, 0, 1, 4, 5, 1, 4, 4], T: [4, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    jig: {
      meter: '6/8', bpm: 112, key: 62, scale: 'mixo',
      lead: { inst: 'fiddle', oct: 12 }, counter: { inst: 'bouzouki', oct: 0 }, dbl: { inst: 'whistle', oct: 0 },
      bass: { inst: 'dbass', oct: -24, pat: ['r.....f.....', 'r...o.f...o.'] },
      harm: { inst: 'guitar', oct: -12, mode: 'block', pat: ['x.....x.....', 'x...x.x...x.'] },
      drone: { inst: 'bourdon', oct: -12 },
      drums: { frame: ['x.....x.....', 'X.x.x.X.x.x.', 'X.xxx.X.xxx.'], frametap: ['', '..x.x...x.x.'], stomp: ['', 'x.....x.....'] },
      fill: 'frame', crash: null, orn: 0.35,
      rhythm: ['x-x-x-x-x-x-', 'x---x-x-x-x-', 'x-x-x-x---x-', 'x-x-x-x-x---'],
      rhythmB: ['x---x-x---x-', 'x-x-x-x-x-x-', 'x-----x-x-x-'],
      cad: 'x-x-x-x-----',
      prog: { I: [0, 0], A: [0, 6, 0, 4, 0, 6, 4, 0], B: [3, 0, 3, 6, 3, 0, 4, 4], T: [4, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    bells: {
      meter: '3/4', bpm: 63, key: 57, scale: 'harmonic',
      lead: { inst: 'bigbell', oct: 12 }, counter: { inst: 'strings', oct: 0 }, dbl: { inst: 'horn', oct: -12 },
      bass: { inst: 'organ', oct: -24, pat: ['r...........', 'r...f...r...'] },
      pad: { inst: 'choir', oct: 0 },
      drums: { boom: ['x...........', 'x...........'], taiko: ['', 'x...x...x.x.', 'x.x.x.x.xxxx'], snarebig: ['', '........x...'] },
      fill: 'taiko', crash: 'crash',
      rhythm: ['x---x---x---', 'x-------x---', 'x-----x-x---', 'x---x-------'],
      rhythmB: ['x-----------', 'x---x---x---', 'x-------x---'],
      cad: 'x---x-------',
      prog: { I: [0, 5], A: [0, 5, 3, 4, 0, 5, 4, 0], B: [5, 3, 0, 4, 5, 3, 4, 4], T: [4, 4] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
    // Северный, в духе Скеллиге: бурдон на квинте, смычковая тальхарпа, рамочный барабан, гортанный хор.
    skellige: {
      meter: '3/4', bpm: 66, key: 50, scale: 'dorian',
      lead: { inst: 'talharpa', oct: 12 }, counter: { inst: 'aah', oct: 12 }, dbl: { inst: 'talharpa', oct: -12 },
      bass: { inst: 'cello', oct: -12, pat: ['', 'r.......f...'] },
      harm: { inst: 'throat', oct: 0, mode: 'pad', pat: ['x...........', 'x...........'] },
      drone: { inst: 'bourdon', oct: -12 },
      drums: { frame: ['x.......o...', 'X...x...x...', 'X...x.x.xxxx'], frametap: ['', '..o...o...o.'], boom: ['', 'x...........'] },
      fill: 'frame', crash: 'boom', orn: 0.3,
      rhythm: ['x-----x-x---', 'x-------x---', 'x---x-------', 'x-x-x-------'],
      rhythmB: ['x-----------', 'x---x---x---', 'x-------x---'],
      cad: 'x---x-------',
      prog: { I: [0, 0], A: [0, 6, 0, 3, 0, 6, 6, 0], B: [2, 6, 3, 0, 2, 6, 3, 6], T: [0, 6] },
      form: [['I', 2], ['A', 8], ['B', 8], ['T', 2], ['R', 8]],
    },
  }
  // Старые названия: calm, action и retro набора.
  const LEGACY = { calm: { mood: 'adventure', intensity: 0.22 }, action: { mood: 'race', intensity: 0.85 }, retro: { mood: 'retro', intensity: 0.6 }, boss: { mood: 'epic', intensity: 0.9 }, chill: { mood: 'space', intensity: 0.3 }, scary: { mood: 'horror', intensity: 0.5 }, puzzle: { mood: 'adventure', intensity: 0.35 } }

  const LAYERS = ['drums', 'bass', 'chord', 'arp', 'lead', 'perc']
  // Песня: свой узел громкости (плавное появление и уход), партии своими узлами.
  function makeSong(S, out, spec) {
    const c = S.ctx, m = MOODS[spec.mood], r = rngOf(spec.seed || 1)
    const scale = SCALES[m.scale], bpm = num(spec.bpm, m.bpm), sd = 60 / bpm / 4
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, c.currentTime)
    g.gain.setTargetAtTime(1, c.currentTime, 0.25)
    g.connect(out)
    const echo = makeEcho(c, sd * 3, 0.32, g)
    const lg = {}
    for (const n of LAYERS) { lg[n] = c.createGain(); lg[n].gain.value = 0.0001; lg[n].connect(g) }
    const st = {
      mood: spec.mood, m, I: clamp(num(spec.intensity, 0.5), 0, 1), target: clamp(num(spec.intensity, 0.5), 0, 1), rate: 0.5,
      step: 0, next: 0, key: num(spec.key, m.key), shift: 0, part: 'A', lvl: 0, progA: m.prog[0], progB: m.prog[1 % m.prog.length], mel: null, melB: null, cycle: 0, duck: 1,
    }
    st.mel = genMelody(r, m.rhythm, st.progA)
    st.melB = genMelody(r, m.rhythm, st.progB)
    const deg = (d) => scaleSemis(d, scale)
    const note = (inst, mid, len, vel, t, layer) => {
      const fn = INST[inst]
      if (!fn) return
      const k = { p: 1, f: 1, v: vel }
      for (const L of fn(midi(mid), len, 1)) voice(S, lg[layer], LITE ? Object.assign({}, L, { det: 0, vib: null }) : L, t, k, echo)
    }
    const hit = (drum, vel, t, layer) => { for (const L of DRUM[drum](1)) voice(S, lg[layer || 'drums'], L, t, { p: 1, f: 1, v: vel }, echo) }

    // Начало такта: часть формы, уровень ударных, громкости партий. Форма 32 такта: A A B A'.
    function bar(b, t) {
      const pos = b % 32
      if (pos === 0 && b > 0) {
        st.cycle++
        st.shift = [0, 2, 0, -3][st.cycle % 4]
        st.progB = m.prog[(st.cycle + 1) % m.prog.length]
        st.mel = st.cycle % 2 ? varyMelody(st.mel, r) : genMelody(r, m.rhythm, st.progA)
        st.melB = genMelody(r, m.rhythm, st.progB)
      }
      st.part = pos >= 22 && pos < 24 && st.I < 0.9 ? 'break' : pos >= 16 && pos < 24 ? 'B' : 'A'
      st.lvl = drumLevel(st.I)
      st.bi = st.I < 0.4 ? 0 : st.I < 0.75 ? 1 : 2
      const L = layerLevels(st.I, st.part)
      for (const n of LAYERS) lg[n].gain.setTargetAtTime(Math.max(0.0001, L[n] * st.duck), t, 0.12)
      const lvIdx = Math.max(0, st.lvl - 1)
      if ((pos === 0 || pos === 24) && st.I > 0.55 && b > 0 && m.crash) hit('crash', 0.8 + 0.4 * st.I, t, 'perc')
      if (st.mood === 'horror' && pos % 8 === 6 && st.I > 0.3) hit('riser', 0.6 + st.I, t, 'perc')
      return lvIdx
    }
    // Один шаг (шестнадцатая).
    function stepAt(i, t0) {
      const b = Math.floor(i / 16), s = i % 16
      const t = t0 + (s % 4 === 2 && m.swing ? m.swing * 2 * sd : 0)
      if (s === 0) st.lv = bar(b, t0)
      const prog = st.part === 'B' || st.part === 'break' ? st.progB : st.progA
      const ch = prog[b % 4], root = st.key + st.shift
      const lv = st.lv || 0
      // ударные
      if (st.lvl > 0) for (const d in m.drums) { const p = m.drums[d][lv]; if (p && p[s] === 'x') hit(d, s % 4 === 0 ? 1 : 0.8, t) }
      if (m.fill && st.lvl > 0 && b % 8 === 7 && s >= 12 && st.part !== 'break' && st.I > 0.45) hit(m.fill, 0.5 + (s - 12) * 0.12, t, 'perc')
      // бас
      const bp = m.bassPat[st.bi || 0]
      const bc = bp[s]
      if (bc && bc !== '.') {
        let n = root - 24 + deg(ch)
        if (n > root - 12 + 2) n -= 12
        if (bc === 'o') n += 12
        else if (bc === 'f') n += 7
        else if (bc === 'l') n -= 12 - 7
        let len = 1
        while (s + len < 16 && bp[s + len] === '.') len++
        note(m.bass, n, Math.min(len, 8) * sd * 0.95, 0.9, t, 'bass')
      }
      // аккорды
      if (m.chord) {
        const tones = [ch, ch + 2, ch + 4].map((d) => { let n = root + deg(d) - (m.chordLow ? 12 : 0); while (n > root + 14 - (m.chordLow ? 12 : 0)) n -= 12; return n })
        if (m.chord === 'stab') { const p = m.chordPat[lv]; if (p[s] === 'x') tones.forEach((n) => note('stab', n + 12, sd * 1.5, 0.9, t, 'chord')) }
        else if (s === 0) tones.forEach((n) => note(m.chord, n, sd * 16, 0.9, t, 'chord'))
      }
      // арпеджио
      if (m.arp) {
        const seq = [ch, ch + 2, ch + 4, ch + 7], pat = m.arpPat, oct = m.arpOct === undefined ? 12 : m.arpOct
        let idx = -1
        if (pat === 'up16') idx = s % 4
        else if (pat === 'up8') idx = s % 2 ? -1 : (s / 2) % 4
        else if (pat === 'ud8') idx = s % 2 ? -1 : [0, 1, 2, 3, 2, 1, 0, 1][s / 2]
        else if (pat === 'stab') idx = s === 0 || s === 6 || s === 12 ? 0 : -1
        else if (pat === 'rare') idx = s === 0 && r() < 0.5 ? Math.floor(r() * 4) : -1
        if (idx >= 0) {
          if (pat === 'stab') [ch, ch + 2, ch + 4].forEach((d) => note(m.arp, root + deg(d), sd * 2, 0.8, t, 'arp'))
          else note(m.arp, root + oct + deg(seq[idx]), sd * 1.6, s % 4 === 0 ? 1 : 0.75, t, 'arp')
        }
      }
      // мелодия: в части B своя фраза (смена партий), иначе тема с вариациями
      const mel = st.part === 'B' || st.part === 'break' ? st.melB : st.mel
      const ph = (b % 4) * 16 + s
      for (const nt of mel) if (nt.s === ph) note(m.lead, root + (m.leadOct || 12) + deg(nt.deg), nt.n * sd * 0.95, s % 8 === 0 ? 1 : 0.85, t, 'lead')
    }
    return {
      st,
      gain: g,
      // Ставит ноты до tEnd по часам контекста.
      scheduleUntil(tEnd, dt) {
        st.I = approach(st.I, st.target, dt || 0, st.rate)
        if (st.next < c.currentTime) st.next = c.currentTime + 0.05
        while (st.next < tEnd) { stepAt(st.step, st.next); st.next += sd; st.step++ }
      },
      intensity(v, sec) { st.target = clamp(num(v, st.target), 0, 1); st.rate = 1 / Math.max(0.05, num(sec, 2)) },
      // Ближайшая граница восьмой: вставки встают в долю.
      boundary() { const t = Math.max(st.next, c.currentTime + 0.03); const k = (st.step % 2) ? sd : 0; return t + k },
      ducking(v, t) { st.duck = v; for (const n of LAYERS) lg[n].gain.setTargetAtTime(Math.max(0.0001, layerLevels(st.I, st.part)[n] * v), t, 0.06) },
      stop(fade) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, Math.max(0.02, num(fade, 0.4) / 3)); setTimeout(() => { try { g.disconnect() } catch (_) {} }, Math.max(200, num(fade, 0.4) * 2000)) },
      root: () => st.key + st.shift,
      sd,
      echo,
    }
  }
  // ---------- песня стиля ----------

  const SLAYERS = ['drone', 'pad', 'amb', 'bass', 'harm', 'lead', 'dbl', 'counter', 'drums', 'perc']
  // Громкость партий стиля. До 0.35 подклад, к 0.5 «спокойно» (мелодия, бас, лёгкие ударные), от 0.75 «бой»:
  // свой рисунок ударных и баса, контрмелодия и в теме, мелодия в две октавы, тарелки и громче.
  function styleLevels(I, sec) {
    const edge = sec === 'I' || sec === 'T', fight = smooth(0.7, 0.95, I), vol = 0.82 + 0.25 * I
    const L = {
      drone: 0.6 + 0.4 * I, pad: 0.55 + 0.45 * I, amb: 1 - 0.5 * I,
      bass: smooth(0.08, 0.3, I), harm: smooth(0.12, 0.32, I),
      lead: edge ? 0 : smooth(0.2, 0.4, I), dbl: edge ? 0 : fight,
      counter: edge ? 0 : sec === 'A' ? fight * 0.9 : smooth(0.3, 0.5, I),
      drums: smooth(0.3, 0.5, I), perc: fight,
    }
    for (const k in L) L[k] *= vol
    return L
  }
  const styleLvl = (I) => (I < 0.35 ? 0 : I < 0.75 ? 1 : 2)
  // Тот же договор, что у makeSong: scheduleUntil, intensity, boundary, ducking, stop, root, sd, echo.
  function makeStyleSong(S, out, spec) {
    const c = S.ctx, y = STYLES[spec.style], r = rngOf(spec.seed || 1), M = meterOf(y)
    const scale = SCALES[y.scale], spb = M.spb, beat = M.beat, sd = 60 / num(spec.bpm, y.bpm) / beat
    const mel = composeStyle(y, r) // первым из зерна: страница прослушивания рисует те же темы
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, c.currentTime)
    g.gain.setTargetAtTime(1, c.currentTime, 0.25)
    g.connect(out)
    const echo = makeEcho(c, sd * beat * 0.75, 0.3, g)
    const lg = {}
    for (const n of SLAYERS) { lg[n] = c.createGain(); lg[n].gain.value = 0.0001; lg[n].connect(g) }
    const seq = []
    for (const [sec, n] of y.form) for (let i = 0; i < n; i++) seq.push({ sec, i, n })
    const loop0 = Math.max(0, seq.findIndex((x) => x.sec !== 'I'))
    const I0 = clamp(num(spec.intensity, 0.5), 0, 1)
    const st = { mood: spec.mood, style: spec.style, I: I0, target: I0, rate: 0.5, step: 0, next: 0, key: num(spec.key, y.key), x: seq[0], sec: seq[0].sec, lvl: styleLvl(I0), L: styleLevels(I0, seq[0].sec), cycle: 0, duck: 1, arp: 0, mel }
    const deg = (d) => scaleSemis(d, scale)
    const note = (inst, mid, len, vel, t, layer) => {
      const k = { p: 1, f: 1, v: vel }
      for (const L of INST[inst](midi(mid), len, 1)) voice(S, lg[layer], LITE ? Object.assign({}, L, { det: 0, vib: null }) : L, t, k, echo)
    }
    const hit = (drum, vel, t, layer) => { for (const L of DRUM[drum](1)) voice(S, lg[layer || 'drums'], L, t, { p: 1, f: 1, v: vel }, echo) }
    const chordOf = (x) => { const p = y.prog[x.sec === 'R' ? 'A' : x.sec]; return p[x.i % p.length] }
    const tones = (ch, oct) => [ch, ch + 2, ch + 4].map((d) => { const base = st.key + oct; let n = base + deg(d); while (n > base + 12) n -= 12; return n })

    // Начало такта: место в форме, новый круг (новая середина через раз, новая вариация темы), громкости, бурдон.
    function bar(b, t) {
      const p = b < seq.length ? b : loop0 + ((b - loop0) % (seq.length - loop0))
      if (p === loop0 && b > loop0) {
        st.cycle++
        if (st.cycle % 2 === 0) { mel.B = themeB(y, r, spb, M.strong); mel.cB = genCounter(r, y.prog.B, 8, spb, M.strong, mel.B) }
        mel.R = varyPhrase(mel.A, r, M.strong, spb)
        mel.cR = genCounter(r, y.prog.A, 8, spb, M.strong, mel.R)
      }
      const x = seq[p]
      st.x = x; st.sec = x.sec; st.arp = 0
      st.lvl = styleLvl(st.I)
      st.L = styleLevels(st.I, x.sec)
      for (const n of SLAYERS) lg[n].gain.setTargetAtTime(Math.max(0.0001, st.L[n] * st.duck), t, 0.15)
      if (x.i === 0 && b > 0) {
        if (st.lvl === 2 && y.crash) hit(y.crash, 0.9 + 0.3 * st.I, t, 'perc')
        if (x.sec === 'T' && st.I > 0.6) hit('riser', 0.6 + 0.5 * st.I, t, 'perc')
      }
      if (y.drone && x.i % 2 === 0) note(y.drone.inst, st.key + y.drone.oct, sd * spb * 2.02, 0.9, t, 'drone')
      if (y.amb && b % y.amb[1] === 0) hit(y.amb[0], 1, t, 'amb')
      if (y.pad) for (const n of tones(chordOf(x), y.pad.oct)) note(y.pad.inst, n, sd * spb * 1.02, 0.8, t, 'pad')
    }
    function drums(x, s, t, fight, acc) {
      for (const d in y.drums) {
        const set = y.drums[d], peak = fight && set[2] && (x.i % 4 >= 2 || x.sec === 'T')
        const p = set[peak ? 2 : fight], k = p && p[s]
        if (k && k !== '.') hit(d, (k === 'X' ? 1.2 : k === 'o' ? 0.55 : 0.9) * acc, t)
      }
      if (y.fill && st.lvl > 0 && x.sec !== 'I' && x.i === x.n - 1 && s >= spb - beat && (fight || s % 2 === 0)) hit(y.fill, 0.45 + (0.6 * (s - spb + beat)) / beat, t)
    }
    function bass(s, t, ch, fight, acc) {
      const bp = y.bass && y.bass.pat[fight], bc = bp && bp[s]
      if (!bc || bc === '.') return
      const base = st.key + y.bass.oct
      let n = base + deg(ch)
      if (n > base + 7) n -= 12
      if (bc === 'o') n += 12
      else if (bc === 'f') n += deg(ch + 4) - deg(ch)
      else if (bc === 't') n += deg(ch + 2) - deg(ch)
      let len = 1
      while (s + len < spb && bp[s + len] === '.') len++
      note(y.bass.inst, n, len * sd * 0.92, 0.9 * acc, t, 'bass')
    }
    function harm(s, t, ch, fight, acc) {
      const h = y.harm, hp = h && h.pat[fight], hc = hp && hp[s]
      if (!hc || hc === '.') return
      if (h.mode === 'arp') {
        const order = [ch, ch + 2, ch + 4, ch + 7, ch + 4, ch + 2]
        note(h.inst, st.key + h.oct + deg(order[st.arp++ % order.length]), sd * 3, 0.75 * acc, t, 'harm')
      } else if (h.mode === 'pad') {
        let len = 1
        while (s + len < spb && hp[s + len] !== 'x') len++
        for (const n of tones(ch, h.oct)) note(h.inst, n, len * sd, 0.8, t, 'harm')
      } else for (const n of tones(ch, h.oct)) note(h.inst, n, sd * 1.5, 0.75 * acc, t, 'harm')
    }
    // Мелодия (с форшлагом и удвоением в бою) и контрмелодия своей части.
    function lines(x, s, t, acc) {
      const ph = x.i * spb + s, L = st.L
      if (L.lead > 0.02) for (const nt of mel[x.sec]) {
        if (nt.s !== ph) continue
        const m = st.key + y.lead.oct + deg(nt.deg), len = nt.n * sd * 0.95
        if (nt.g) {
          note(y.lead.inst, st.key + y.lead.oct + deg(nt.deg + 1), sd * 0.55, acc * 0.7, t, 'lead')
          note(y.lead.inst, m, Math.max(sd, len - sd * 0.5), acc, t + sd * 0.5, 'lead')
        } else note(y.lead.inst, m, len, acc, t, 'lead')
        if (y.dbl && L.dbl > 0.02) note(y.dbl.inst, m + y.dbl.oct, len, acc * 0.75, t, 'dbl')
      }
      if (y.counter && L.counter > 0.02) for (const nt of mel['c' + x.sec]) if (nt.s === ph) note(y.counter.inst, st.key + y.counter.oct + deg(nt.deg), nt.n * sd * 0.95, 0.8, t, 'counter')
    }
    // Один шаг (шестнадцатая).
    function stepAt(i, t) {
      const b = Math.floor(i / spb), s = i % spb
      if (s === 0) bar(b, t)
      const x = st.x, L = st.L, fight = st.lvl === 2 ? 1 : 0, ch = chordOf(x)
      const acc = s === 0 ? 1 : s % beat === 0 ? 0.86 : 0.72
      if (L.drums > 0.02) drums(x, s, t, fight, acc)
      if (y.bass && L.bass > 0.02) bass(s, t, ch, fight, acc)
      if (y.harm && L.harm > 0.02) harm(s, t, ch, fight, acc)
      if (x.sec === 'A' || x.sec === 'B' || x.sec === 'R') lines(x, s, t, acc)
    }
    return {
      st,
      gain: g,
      scheduleUntil(tEnd, dt) {
        st.I = approach(st.I, st.target, dt || 0, st.rate)
        if (st.next < c.currentTime) st.next = c.currentTime + 0.05
        while (st.next < tEnd) { stepAt(st.step, st.next); st.next += sd; st.step++ }
      },
      intensity(v, sec) { st.target = clamp(num(v, st.target), 0, 1); st.rate = 1 / Math.max(0.05, num(sec, 2)) },
      boundary() { const t = Math.max(st.next, c.currentTime + 0.03); const k = (st.step % 2) ? sd : 0; return t + k },
      ducking(v, t) { st.duck = v; const L = styleLevels(st.I, st.sec); for (const n of SLAYERS) lg[n].gain.setTargetAtTime(Math.max(0.0001, L[n] * v), t, 0.06) },
      stop(fade) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, Math.max(0.02, num(fade, 0.4) / 3)); setTimeout(() => { try { g.disconnect() } catch (_) {} }, Math.max(200, num(fade, 0.4) * 2000)) },
      root: () => st.key,
      sd,
      echo,
    }
  }

  // Вставки поверх музыки: короткая фраза в тональности песни, музыка на это время тише.
  const CUES = {
    win: { dur: 1.6, notes: [[0, 0, 1], [4, 1, 1], [7, 2, 1], [12, 3, 6]], chord: [0, 4, 7, 12], at: 3, inst: 'brass' },
    level: { dur: 1.1, notes: [[0, 0, 0.5], [2, 0.5, 0.5], [4, 1, 0.5], [7, 1.5, 0.5], [9, 2, 0.5], [12, 2.5, 4]], chord: [12, 16, 19], at: 2.5, inst: 'pluck' },
    lose: { dur: 1.8, notes: [[7, 0, 1.5], [3, 1.5, 1.5], [0, 3, 1.5], [-5, 4.5, 5]], chord: [-12, -9, -5], at: 4.5, inst: 'flute' },
    boss: { dur: 1.4, notes: [[-12, 0, 1], [-12, 1.5, 1], [-11, 3, 4]], chord: [-12, -9, -5, -1], at: 3, inst: 'brass', drums: [[0, 'taiko'], [1.5, 'taiko'], [3, 'taiko'], [3, 'crash']] },
  }
  function cueOn(song, name) {
    const q = CUES[name]
    if (!q || !A || !A.ctx) return false
    const S = R.S, sd = song.sd * 2, t = song.boundary(), root = song.root() + 12
    song.ducking(0.3, t)
    setTimeout(() => { if (R.song === song) song.ducking(1, A.ctx.currentTime) }, (t - A.ctx.currentTime + q.dur) * 1000)
    const out = song.gain, k = { p: 1, f: 1, v: 1 }
    for (const [semi, at, len] of q.notes) for (const L of INST[q.inst](midi(root + semi), len * sd, 1)) voice(S, out, Object.assign({}, L, { v: L.v * 1.6 }), t + at * sd, k, song.echo)
    for (const semi of q.chord) for (const L of INST.pad(midi(root + semi), q.dur, 1)) voice(S, out, Object.assign({}, L, { v: L.v * 2.2 }), t + q.at * sd, k, song.echo)
    for (const [at, d] of q.drums || []) for (const L of DRUM[d](1)) voice(S, out, L, t + at * sd, k, song.echo)
    return true
  }

  // ---------- свои файлы игры: звуки и музыка (assets/sfx, assets/music) ----------

  // Подрезка тишины по краям для цикла: декодер mp3 оставляет задержку кодера в начале и хвост
  // в конце, без подрезки стык цикла «икает». Не дальше max секунд с каждой стороны.
  function edgeTrim(data, rate, max, eps) {
    const lim = Math.min(data.length >> 1, Math.round(rate * max))
    let a = 0, b = data.length
    while (a < lim && Math.abs(data[a]) < eps) a++
    while (data.length - b < lim && b > a + 1 && Math.abs(data[b - 1]) < eps) b--
    return { start: a / rate, end: b / rate }
  }
  const isFilePath = (v) => typeof v === 'string' && /\.(mp3|ogg|m4a|wav)([?#]|$)/i.test(v)
  // Путь → { bytes: Promise<ArrayBuffer>, buf: Promise<AudioBuffer> | null, ready, failed }.
  // Файл качается сразу (до первого жеста), разбирается, когда есть AudioContext.
  const FILES = {}
  function fileOf(path) {
    let f = FILES[path]
    if (f) return f
    f = FILES[path] = { bytes: null, buf: null, ready: null, failed: false }
    try {
      f.bytes = root.fetch(path).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path); return r.arrayBuffer() })
    } catch (e) { f.bytes = Promise.reject(e) }
    f.bytes.catch((e) => { f.failed = true; warn('sound file ' + path, e) })
    return f
  }
  function decoded(path) {
    const f = fileOf(path)
    if (!f.buf && A && A.ctx) {
      const c = A.ctx
      f.buf = f.bytes.then((ab) => new Promise((ok, bad) => {
        const p = c.decodeAudioData(ab.slice(0), ok, bad)
        if (p && p.then) p.then(ok, bad)
      })).then((b) => { f.ready = b; if (f.sfx) infoOf(f); return b })
      f.buf.catch((e) => { f.failed = true; warn('sound file ' + path, e) })
    }
    return f.buf
  }
  // Разбор звука для сведения (тишина по краям, громкость, всплески, «очередь»): раз на файл, при загрузке
  // звука (playFile, preload); музыку (music.startFile) не разбираем.
  function infoOf(f) {
    const X = root.GolemVoices
    if (f.info || !X || !f.ready) return f.info || null
    try {
      const b = f.ready, ch = []
      for (let i = 0; i < Math.min(2, b.numberOfChannels || 1); i++) ch.push(b.getChannelData(i))
      f.info = X.analyze(ch, b.sampleRate)
    } catch (e) { warn('sound file analyze', e) }
    return f.info || null
  }
  function startBuffer(path, o) {
    const c = A.ctx, f = FILES[path], now = c.currentTime, X = vox()
    const s = c.createBufferSource()
    s.buffer = f.ready
    // Каждый раз чуть другая высота (vary, полутона), как у синтеза: очередь выстрелов не «пулемётит».
    const semis = num(o.pitch, 0) + (Math.random() * 2 - 1) * clamp(num(o.vary, 0.3), 0, 12)
    const rate = Math.pow(2, semis / 12)
    s.playbackRate.value = rate
    const at = now + Math.max(0, num(o.delay, 0)), vol = clamp(num(o.vol, 1), 0, 2)
    const info = X ? infoOf(f) : null
    if (!info) {
      // Прежнее сведение: файл целиком, общий предел голосов. Сюда же попадает файл, чей разбор не удался.
      if (X) { R.ends = R.ends.filter((e) => e > now); if (R.ends.length >= MAX_SOUNDS) return false }
      const g = c.createGain()
      g.gain.value = vol
      let dest = A.sfx
      const pan = clamp(num(o.pan, 0), -1, 1)
      if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; p.connect(A.sfx); dest = p }
      s.connect(g)
      g.connect(dest)
      s.start(at)
      R.ends.push(at + f.ready.duration / rate)
      if (R.ring.push(s) > 64) R.ring.splice(0, 32)
      return true
    }
    const far = X.distance(o.dist, o)
    if (!far) { R.far++; return false }
    const role = X.roleOf(o.role, o.event, path)
    // «Очередь» в файле без события (игра без движка): звук повторился, не доиграв, значит игра вешает
    // его на каждый выстрел. С этого раза играет по одному выстрелу, недоигранная очередь гаснет.
    const learn = !!info.burst && !f.learned && f.at !== undefined && now - f.at < info.burst.span
    if (learn) f.learned = true
    const p = X.shape(info, { role, event: o.event, auto: o.auto, single: o.single, learned: f.learned, n: f.n | 0, max: o.max, poly: o.poly, gap: o.gap })
    const dur = p.dur / rate, end = at + p.total / rate
    const id = claim(X, { key: 'file:' + path, role, now, at, dur: p.total / rate, poly: learn ? 1 : p.poly, gap: p.gap, prio: p.prio }, now)
    if (!id) return false
    f.at = now
    f.n = (f.n | 0) + 1
    // g: громкость голоса (по ней он гаснет, когда вытеснен); ход громкости куска на ней же, а если за
    // куском идёт хвост (один выстрел из «очереди» и затухание записи), у куска и хвоста свои узлы.
    const g = chain(c, o, far), base = Math.max(0.0001, vol * p.gain * far.vol), T = p.tail
    const env = (gp, top, t0, t1, fadeIn, fadeOut) => {
      if (fadeIn) { gp.setValueAtTime(0.0001, t0); gp.linearRampToValueAtTime(top, t0 + fadeIn) } else gp.setValueAtTime(top, t0)
      if (fadeOut) { gp.setValueAtTime(top, t1 - fadeOut); gp.linearRampToValueAtTime(0.0001, t1) }
    }
    let src2 = null
    if (T) {
      const g1 = c.createGain(), g2 = c.createGain(), cross = T.cross / rate
      src2 = c.createBufferSource()
      src2.buffer = f.ready
      src2.playbackRate.value = rate
      g.gain.setValueAtTime(base, at)
      env(g1.gain, 1, at, at + dur, p.fadeIn / rate, p.fade / rate)
      env(g2.gain, 1, at + dur - cross, end, Math.max(0.004, cross), T.fade / rate)
      s.connect(g1); g1.connect(g)
      src2.connect(g2); g2.connect(g)
      src2.start(at + dur - cross, T.off, T.dur)
    } else {
      env(g.gain, base, at, at + dur, p.fadeIn / rate, p.fade / rate)
      s.connect(g)
    }
    s.start(at, p.off, p.dur)
    R.voices.push({ id, g, src: s, src2, end })
    return true
  }
  // Все пути значения (строка, список вариантов, таблица по оружию): для загрузки заранее.
  // Запись таблицы по оружию без сведения (audio-voices.js не доехал): своя, иначе default, иначе первая.
  const byGun = (v, o) => { if (!v || typeof v !== 'object' || Array.isArray(v)) return v; const has = (k) => Object.prototype.hasOwnProperty.call(v, k); return o.weapon && has(o.weapon) ? v[o.weapon] : has('default') ? v.default : v[Object.keys(v)[0]] }
  const flat = (v, out) => { if (typeof v === 'string') { if (v && !out.includes(v)) out.push(v) } else if (v && typeof v === 'object') for (const k of Object.keys(v)) flat(v[k], out); return out }
  // playFile(path, { vol, pitch, vary, pan, delay, event, role, weapon, auto, dist, poly, gap, max }): звук из
  // файла игры, громкость «Звук» меню. path: путь, список вариантов (без повтора подряд) или таблица по
  // оружию { pistol: путь, rifle: [пути], default: путь } (o.weapon). event: ключ события темы (shot hit hurt
  // ...), по нему роль звука в сведении; role называет её прямо; auto: автоматическое оружие; dist: метры.
  function playFile(src, o) {
    o = o || {}
    const X = vox()
    const path = typeof src === 'string' ? src : X ? X.pick(src, o, R.bag) : flat(byGun(src, o), [])[0]
    if (typeof path !== 'string' || !path) throw new Error('a sound file path is needed')
    const f = fileOf(path)
    f.sfx = true
    if (!live() || !ensure()) return false
    const c = A.ctx, now = c.currentTime
    if (!X) {
      const key = 'file:' + path
      if (R.last[key] !== undefined && now - R.last[key] < 0.03) return false
      R.ends = R.ends.filter((e) => e > now)
      if (R.ends.length >= MAX_SOUNDS) return false
      R.last[key] = now
    }
    if (f.ready) return startBuffer(path, o)
    // Ещё не разобран: прозвучит, если успеет за 0,25 с (выстрел позже уже мимо).
    const p = decoded(path)
    if (p) p.then(() => { if (live() && A.ctx.currentTime - now < 0.25) startBuffer(path, o) }, () => {})
    return false
  }
  function preload(paths) {
    for (const p of flat(paths, [])) { fileOf(p).sfx = true; decoded(p) }
    return true
  }

  // ---------- записанные звуки набора: папка golem-sfx@1 рядом с golem-kit@1 (Дима 04.12.2026) ----------
  // «Звуки стрельбы как микроволновка»: выстрелы, взрывы, попадания, шаги, подборы и мотор play() и engine() берут
  // из записей (scripts/golem-sfx/build.mjs), синтез только запасной: пока группа грузится, файла нет или банк
  // выключен (globalThis.GOLEM_SFX = 'synth' до загрузки набора или ?gsfx=synth в адресе). Группы грузятся лениво:
  // первый звук группы качает её целиком (guns ~200 КБ, boom ~200, hits ~70, steps ~55, pick ~20, motor ~115),
  // Golem.sound.bank.load('guns boom') заранее. Имя → группа, файлы (вариант без повтора подряд), событие сведения.
  const BANK = (() => {
    const B = {}
    const add = (g, ev, list) => {
      for (const it of list.split(' ')) {
        const [name, spec] = it.split('=')
        const files = spec.split(',').flatMap((s) => { const m = /^([a-z_]+)\*(\d)$/.exec(s); return m ? Array.from({ length: +m[2] }, (_, i) => m[1] + '-' + (i + 1)) : [s] })
        B[name] = { g, ev, files }
      }
    }
    add('guns', 'shot', 'pistol=pistol*3 rifle=rifle*3 smg=smg*2 shotgun=shotgun*2 sniper=sniper*2 revolver=revolver*2 musket=musket*2 laser=laser*2 plasma=plasma*2')
    add('guns', '', 'reload=reload-1 pump=pump-1 empty=empty-1 casing=casing*2 swing=swing*2')
    add('boom', 'explode', 'explode=explode*3 blast=blast*2 debris=debris-1')
    add('boom', 'shot', 'cannon=cannon*2')
    add('boom', 'crash', 'crash=crash-1,crash_truck-1')
    add('hits', '', 'hit_flesh=hit_flesh*3 hit_metal=hit_metal*2 hit_wood=hit_wood*2 hit_stone=hit_stone*2 ricochet=ricochet*2')
    add('steps', 'step', 'step=step_stone*3 step_stone=step_stone*3 step_grass=step_grass*3 step_metal=step_metal*3 step_sand=step_sand*3 step_wood=step_wood*3 step_water=step_water*2')
    add('steps', 'land', 'land=land-1,land_wood-1')
    add('pick', 'coin', 'coin=coin*2 gem=gem*2')
    add('pick', '', 'heal=heal-1')
    add('motor', 'engine', 'motor_idle=motor_idle motor_load=motor_load motor_cruise=motor_cruise motor_tank=motor_tank skid=skid-1')
    return B
  })()
  // Автоматическое оружие: «очередь» в записи не режется на одиночный всплеск.
  const BANK_AUTO = { rifle: 1, smg: 1, plasma: 1 }
  const BANK_ROLE = { hits: 'impact', guns: 'weapon' }
  const BANK_VOL = 0.7
  const bankOff = () => {
    if (globalThis.GOLEM_SFX === 'synth' || R.old) return true
    try { return /[?&#]gsfx=synth\b/.test(String(root.location && root.location.search) + String(root.location && root.location.hash)) } catch (_) { return false }
  }
  // Папка банка: как music2.js, от адреса этого файла (…/golem-kit@1/audio.js → …/golem-sfx@1/), тега golem-kit.js,
  // в «Играть.html» lib/golem-sfx@1/ у страницы, иначе корень песочницы.
  const bankDir = () => {
    if (R.bankDir) return R.bankDir
    let dir = '/lib/golem-sfx@1/'
    try {
      const d = root.document, k = !ME && d && d.querySelector && d.querySelector('script[src*="golem-kit.js"]')
      const src = ME || (k && k.src) || ''
      if (root.__golemPlayFiles) dir = String(root.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'lib/golem-sfx@1/'
      else if (/golem-kit@1\/[^/]*$/.test(src)) dir = src.replace(/golem-kit@1\/[^/]*$/, 'golem-sfx@1/')
    } catch (_) {}
    return (R.bankDir = dir)
  }
  const bankPath = (f) => bankDir() + f + '.mp3'
  // Группа: качаем все её файлы (разбор, когда есть AudioContext). Ошибка сети: группа молчит, играет синтез.
  function bankLoad(groups) {
    if (bankOff() || !canV2()) return false
    const want = typeof groups === 'string' ? groups.split(/[\s,]+/) : Array.isArray(groups) ? groups : []
    R.bankWant = R.bankWant || {}
    for (const g of want) {
      if (!g || R.bankWant[g]) continue
      R.bankWant[g] = 1
      for (const k of Object.keys(BANK)) if (BANK[k].g === g) for (const f of BANK[k].files) { const p = bankPath(f); fileOf(p).sfx = true; if (A && A.ctx) decoded(p) }
    }
    return true
  }
  // Пришёл AudioContext: заказанные группы разбираются.
  function bankDecode() { if (R.bankWant) for (const g of Object.keys(R.bankWant)) for (const k of Object.keys(BANK)) if (BANK[k].g === g) for (const f of BANK[k].files) decoded(bankPath(f)) }
  // Готовые файлы звука (разобраны), или null: группа ещё идёт либо не пришла.
  function bankReady(name) {
    const b = BANK[name]
    if (!b || bankOff() || !canV2()) return null
    bankLoad(b.g)
    const ok = b.files.map(bankPath).filter((p) => FILES[p] && FILES[p].ready)
    return ok.length ? ok : null
  }
  // Звук из банка вместо синтеза: false — не вышло (нет файла), true — сыграл или сведение отказало по паузе.
  function playBank(name, key, def, o) {
    const list = bankReady(name) || (key !== name ? bankReady(key) : null)
    if (!list) return false
    const b = BANK[BANK[name] ? name : key], X = vox()
    const bag = R.bag['bank:' + name] || (R.bag['bank:' + name] = { last: -1 })
    const i = list.length < 2 ? 0 : X ? X.variant(list.length, bag.last, Math.random) : (bag.last + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length
    bag.last = i
    const c = A.ctx, now = c.currentTime
    const step = def && def.series && o.streak !== false ? (o.step !== undefined ? Math.max(0, Math.floor(num(o.step, 0))) : R.streak(def.series, now, def.win || 0.8, def.max || 12)) : 0
    const opt = Object.assign({}, o, {
      // записи громче прежнего синтеза на 4–6 дБ (замер 04.12 на шине звуков): на 3 дБ тише
      vol: clamp(num(o.vol, 1), 0, 2) * BANK_VOL,
      pitch: num(o.pitch, 0) * 0.5 + (step ? scaleSemis(step, SCALES[def.scale || 'penta']) : 0),
      vary: o.vary === undefined ? 0.35 : o.vary,
      event: o.event || b.ev || undefined,
      role: X && X.isRole(o.role) ? o.role : BANK_ROLE[b.g],
      auto: o.auto === undefined ? !!BANK_AUTO[name] : o.auto,
    })
    if (!X) {
      if (R.last['bank:' + name] !== undefined && now - R.last['bank:' + name] < 0.03) return true
      R.ends = R.ends.filter((e) => e > now)
      if (R.ends.length >= MAX_SOUNDS) return true
      R.last['bank:' + name] = now
    }
    startBuffer(list[i], opt)
    return true
  }
  // Музыка из файла: петля без щелчка (края подрезаны), переход между треками за fade секунд.
  function playTrack(buf, w) {
    const c = A.ctx, t = c.currentTime
    if (R.track) stopTrack(w.fade)
    const s = c.createBufferSource(), g = c.createGain()
    s.buffer = buf
    let from = 0
    if (w.loop) {
      s.loop = true
      const e = edgeTrim(buf.getChannelData(0), buf.sampleRate, 0.15, 1e-4)
      if (e.end - e.start > 1) { s.loopStart = e.start; s.loopEnd = e.end; from = e.start }
    }
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(Math.max(0.0001, w.vol), t + Math.max(0.01, w.fade))
    s.connect(g)
    g.connect(R.musBus)
    s.start(t, from)
    const tr = { path: w.file, src: s, gain: g }
    s.onended = () => { if (R.track === tr) { R.track = null; if (R.want === w && !w.loop) R.want = null } }
    R.track = tr
  }
  function stopTrack(fade) {
    const tr = R.track
    if (!tr || !A || !A.ctx) return
    R.track = null
    const t = A.ctx.currentTime, d = Math.max(0.01, num(fade, 0.8)), gp = tr.gain.gain
    try {
      gp.cancelScheduledValues(t)
      gp.setValueAtTime(Math.max(0.0001, gp.value), t)
      gp.linearRampToValueAtTime(0.0001, t + d)
      tr.src.stop(t + d + 0.05)
    } catch (e) { warn('music.stopFile', e) }
  }
  function fileTick(w) {
    if (R.song) { R.song.stop(w.fade || 0.8); R.song = null }
    if (R.track && R.track.path === w.file) return
    const f = fileOf(w.file)
    if (f.failed) return
    if (!f.ready) { decoded(w.file); return }
    playTrack(f.ready, w)
  }
  // music.startFile(path, { loop: true, fade: 1.5, vol: 1 }): та же громкость «Музыка» меню.
  function musicStartFile(path, o) {
    o = o || {}
    if (typeof path !== 'string' || !path) throw new Error('a music file path is needed')
    fileOf(path)
    if (core && core.musicStop) { try { core.musicStop() } catch (_) {} }
    const vol = clamp(num(o.vol, 1), 0, 2)
    // Тот же трек уже играет: без перезапуска, только громкость.
    if (R.want && R.want.file === path && R.track && R.track.path === path) {
      R.want.vol = vol
      if (A && A.ctx) R.track.gain.gain.setTargetAtTime(Math.max(0.0001, vol), A.ctx.currentTime, 0.1)
      return true
    }
    R.want = { file: path, loop: o.loop !== false, fade: clamp(num(o.fade, 1.5), 0, 10), vol }
    if (!R.timer) R.timer = setInterval(safe('music', tick), 100)
    tick()
    return true
  }

  // Планировщик: раз в 100 мс ставит ноты на 0.35 с вперёд по часам AudioContext.
  function tick() {
    const w = R.want
    if (!w) { if (!R.song && !R.track && R.timer) { clearInterval(R.timer); R.timer = 0 } return }
    if (!live() || !ensure()) { if (R.song) R.song.st.next = 0; return }
    if (w.file) return fileTick(w)
    if (R.track) stopTrack(0.8)
    const c = A.ctx
    if (!R.song || !sameSong(R.song.st, w)) {
      const next = w.song || w.v2 ? makeV2(w) : w.style ? makeStyleSong(R.S, R.musBus, w) : makeSong(R.S, R.musBus, w)
      if (R.song) R.song.stop(0.8)
      R.song = next
      R.t = c.currentTime
    }
    const dt = Math.min(0.5, Math.max(0, c.currentTime - R.t))
    R.t = c.currentTime
    R.song.scheduleUntil(c.currentTime + 0.35, dt)
  }
  // ---------- музыка v2: песня данными, живые сэмплы (music2.js) ----------

  // music2.js (движок) и music2-moods.js (песни настроений) лежат рядом с audio.js и грузятся, когда игра
  // впервые просит песню или настроение: прочим играм (стили, файлы) они не нужны. Уже есть (G.sound._m2,
  // G.sound.moodSongs: «Играть.html» вставляет их в страницу за audio.js) — не грузятся.
  const ME = (() => { try { const s = root.document && root.document.currentScript; return s && /audio\.js(?=[?#]|$)/.test(s.src || '') ? s.src : '' } catch (_) { return '' } })()
  const canV2 = () => typeof root.fetch === 'function'
  // Папка набора без адреса своего файла и тега golem-kit.js: в «Играть.html» (таблица файлов страницы)
  // lib/golem-kit@1/ у страницы, как у music2.js и текстур; иначе корень песочницы.
  const kitDir = () => (root.__golemPlayFiles ? String(root.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '') + 'lib/golem-kit@1/' : '/lib/golem-kit@1/')
  function loadScript(key, file) {
    if (R[key]) return
    R[key] = 'load'
    try {
      const d = root.document, k = !ME && d.querySelector && d.querySelector('script[src*="golem-kit.js"]')
      const src = ME ? ME.replace(/audio\.js(?=[?#]|$)/, file) : k && k.src ? k.src.replace(/golem-kit\.js(?=[?#]|$)/, file) : kitDir() + file
      const s = d.createElement('script')
      s.src = src
      // файл пришёл: сэмплы песни качаются сразу, ещё до первого касания (в меню)
      s.onload = () => { R[key] = 'ok'; preNow(ctxNow()) }
      s.onerror = () => { R[key] = 'fail'; warn(file, new Error('failed to load ' + src + ': the previous music plays')) }
      ;(d.head || d.documentElement).appendChild(s)
    } catch (e) { R[key] = 'fail'; warn(file, e) }
  }
  function loadV2(moods) {
    if (!G.sound._m2) loadScript('m2', 'music2.js')
    if (moods && !G.sound.moodSongs) loadScript('m2moods', 'music2-moods.js')
  }
  const ctxNow = () => (A && A.ctx ? A.ctx : null)
  // Экран загрузки набора ещё стоит: заранее качаемая музыка ждёт меню. Так она не отнимает сеть у моделей
  // и не держит экран (bank.json считается загрузкой, сэмплы MP3 нет). Без экрана загрузки сразу; предел 16 с.
  function afterBoot(fn) {
    const busy = () => { const p = root.__golemProbe, l = p && p.loading; return !!(l && l.t1 == null) }
    if (!busy()) return fn()
    let n = 0
    const t = setInterval(() => { if (!busy() || ++n > 80) { clearInterval(t); fn() } }, 200)
  }
  // Песня настроения (music2-moods.js): variant 1 или 2 явно, иначе выбранная владельцем (G.sound.moodPick),
  // без выбора своя из двух по зерну игры.
  function moodSong(mood, seed, variant) {
    const lib = G.sound.moodSongs, list = lib && lib[mood]
    if (!list || !list.length) return null
    // Вариант сверх двух: песня по имени из реестра (спокойные гонки race-3 и race-4, music2-moods.js).
    const more = variant > list.length && G.sound.songs && G.sound.songs[mood + '-' + variant]
    if (more) return more
    const pick = G.sound.moodPick && G.sound.moodPick[mood]
    const n = variant >= 1 && variant <= list.length ? variant : pick >= 1 && pick <= list.length ? pick : 0
    return list[n ? n - 1 : (seed >>> 0) % list.length]
  }
  // Что качать заранее: объект песни или настроение { mood, seed, variant }.
  function preSong(x) { return !x ? null : x.tracks ? x : x.mood ? moodSong(x.mood, x.seed, x.variant) : null }
  function preNow(c) {
    const m2 = G.sound._m2
    if (!m2) return
    const w = R.want
    for (const x of [w && (w.song || (w.v2 ? w : null)), R.pre]) {
      const song = preSong(x)
      if (song) { try { m2.prefetch(song, null, c) } catch (e) { warn('music.prefetch', e) } }
    }
  }
  // Та же песня: настроение, стиль, песня v2 и её вариант совпадают (тогда меняется только интенсивность).
  const sameSong = (st, w) => st.mood === w.mood && (st.style || null) === (w.style || null) && (st.song || null) === (w.song || null) &&
    !!(st.song || st.v2) === !!(w.song || w.v2) && (st.variant || 0) === (w.variant || 0)

  // Песня v2 (своя { song } или песня настроения) в обёртке по договору песен: scheduleUntil, intensity,
  // boundary, ducking, stop, root, cue. Пока music2.js и сэмплы идут, тишина, песня вступает мягко (Дима 04.12.2026:
  // «слышу во всех играх старую музыку» — прежний синтез через 4 с загрузки звучал, пока шли сэмплы, а на медленной
  // сети и всю игру). Прежний синтез настроения только когда песни не будет: файл не загрузился, сэмплов пришло
  // меньше половины, в песне ошибки (st.broken), нет сети (fetch). Прежнее ожидание 4 с и синтез после него:
  // globalThis.GOLEM_MUSIC_WAIT = 'synth' до загрузки набора.
  const V2_WAIT = globalThis.GOLEM_MUSIC_WAIT === 'synth' ? 4 : Infinity
  function makeV2(w) {
    const c = A.ctx, born = c.currentTime
    const st = { mood: w.mood || null, style: null, song: w.song || null, v2: true, variant: w.variant || 0, I: w.intensity, loading: true }
    const fb = MOODS[w.mood] ? w.mood : w.song && MOODS[w.song.mood] ? w.song.mood : 'adventure'
    let inner = null, alt = null, dead = false, gone = false, tgt = w.intensity, sec = 2
    const ok = () => !!(inner && inner.st.ready && !inner.st.broken)
    const cur = () => (ok() ? inner : alt)
    function open() {
      const m2 = G.sound._m2, song = w.song || moodSong(w.mood, w.seed, w.variant)
      if (m2 && song) {
        inner = m2.make(c, R.musBus, { song, intensity: st.I, seed: w.seed, mood: w.mood }, { lite: LITE, fade: 0.9 })
        inner.intensity(tgt, sec)
      } else if (!canV2() || R.m2 === 'fail' || (!w.song && R.m2moods === 'fail')) dead = true
      else loadV2(!w.song)
    }
    return {
      st,
      get v2() { return inner },
      get sd() { const a = cur(); return a ? a.sd : 0.125 },
      get gain() { const a = cur(); return a ? a.gain : R.musBus },
      get echo() { const a = cur(); return a ? a.echo : null },
      scheduleUntil(tEnd, dt) {
        if (gone) return
        if (!inner && !dead) open()
        if (inner) {
          inner.scheduleUntil(tEnd, dt)
          if (inner.st.broken) { inner.stop(0.05); inner = null; dead = true }
        }
        if (!ok() && !alt && w.fallback !== false && (dead || c.currentTime - born > V2_WAIT)) {
          alt = makeSong(R.S, R.musBus, { mood: fb, intensity: st.I, seed: w.seed, bpm: w.bpm, key: w.key })
          alt.intensity(tgt, sec)
        }
        if (alt && ok()) { alt.stop(1.5); alt = null }
        if (alt) alt.scheduleUntil(tEnd, dt)
        const a = cur()
        if (a) st.I = a.st.I
        st.loading = !ok() && !dead
      },
      intensity(v, s) { tgt = clamp(num(v, tgt), 0, 1); sec = num(s, 2); if (inner) inner.intensity(v, s); if (alt) alt.intensity(v, s) },
      boundary() { const a = cur(); return a ? a.boundary() : c.currentTime + 0.05 },
      ducking(v, t) { if (inner) inner.ducking(v, t); if (alt) alt.ducking(v, t) },
      stop(f) { gone = true; if (inner) inner.stop(f); if (alt) alt.stop(f) },
      root() { const a = cur(); return a ? a.root() : 60 },
      // Вставка: живыми инструментами песни (music2.js), на запасном синтезе прежней фразой.
      cue(name) {
        if (ok() && inner.cue && inner.cue(name)) return true
        if (!alt) return false
        if (name === 'boss') play('boss', { vol: 0.8 })
        return cueOn(alt, name)
      },
    }
  }
  function musicStartSong(o) {
    let song = o.song
    // 'epic-2': песня настроения по имени; песни ещё не загружены: то же настроение с этим вариантом
    const named = typeof song === 'string' && /^([a-z]+)-(\d)$/.exec(song)
    if (typeof song === 'string') song = (G.sound.songs || {})[song] || null
    if (!song && named && MOODS[named[1]]) return musicStart({ mood: named[1], variant: +named[2], intensity: o.intensity, seed: o.seed, fade: o.fade })
    if (!song || typeof song !== 'object') { warn('music.start', new Error('song: the song must be an object { bpm, tracks, patterns, sections, form }')); return false }
    if (core && core.musicStop) { try { core.musicStop() } catch (_) {} }
    const same = R.want && R.want.song === song
    const I = clamp(num(o.intensity, same ? R.want.intensity : 0.5), 0, 1)
    const d = root.document, seed = num(o.seed, 0) || gameSeed(d && d.title, root.location && root.location.pathname, song.title || 'song')
    // fallback: false: без запасного синтеза (страница прослушивания: в слоте новой песни только она)
    R.want = { mood: null, style: null, song, intensity: I, seed, fallback: o.fallback !== false }
    if (R.song && R.song.st.song === song) R.song.intensity(I, o.fade === undefined ? 1.5 : o.fade)
    if (G.sound._m2 && !same) G.sound._m2.prefetch(song)
    loadV2()
    if (!R.timer) R.timer = setInterval(safe('music', tick), 100)
    tick()
    return true
  }
  function musicStart(o) {
    // Файл игры вместо настроения: start('assets/music/x.mp3') или start({ file, loop, fade }), так и Golem.flow({ music: путь }).
    if (isFilePath(o)) return musicStartFile(o, {})
    if (o && typeof o === 'object' && typeof o.file === 'string') return musicStartFile(o.file, o)
    // Песня v2 данными: start({ song: SONG, intensity }), так и Golem.flow({ music: { song: SONG } }).
    if (o && typeof o === 'object' && o.song) return musicStartSong(o)
    // Строкой: старое имя, стиль аранжировки (STYLES) или настроение.
    const spec = typeof o === 'string' ? LEGACY[o] || (STYLES[o] ? { style: o } : { mood: o }) : o || {}
    const mood = MOODS[spec.mood] ? spec.mood : 'hyper'
    let style = typeof spec.style === 'string' && spec.style ? spec.style : null
    if (style && !STYLES[style]) { warn('music.start', new Error('no style «' + style + '», available: ' + Object.keys(STYLES).join(' '))); style = null }
    if (core && core.musicStop) { try { core.musicStop() } catch (_) {} }
    // Настроение играет песню v2 (music2-moods.js); synth: true или стиль: прежний синтез. Без сети (fetch) и
    // когда файлы песен не загрузились, тоже синтез.
    const v2 = !style && !spec.synth && canV2() && R.m2 !== 'fail' && R.m2moods !== 'fail'
    const variant = Math.round(num(spec.variant, 0))
    const want = { mood, style, v2, variant }
    const I = clamp(num(spec.intensity, R.want && sameSong(R.want, want) ? R.want.intensity : 0.5), 0, 1)
    // Явный seed главнее; без него мелодия (и песня из двух) своя у игры и одна и та же при каждой загрузке.
    const d = root.document, seed = num(spec.seed, 0) || gameSeed(d && d.title, root.location && root.location.pathname, style || mood)
    R.want = { mood, style, intensity: I, seed, bpm: spec.bpm, key: spec.key, v2, variant }
    if (R.song && sameSong(R.song.st, R.want)) R.song.intensity(I, spec.fade === undefined ? 1.5 : spec.fade)
    if (v2) loadV2(true)
    if (!R.timer) R.timer = setInterval(safe('music', tick), 100)
    tick()
  }
  // music.prefetch: что качать. Файлы, стили и прежний синтез не качаются.
  function prefetchSpec(x) {
    if (!x) return null
    if (typeof x === 'object' && x.tracks) return x
    if (typeof x === 'object' && x.song) {
      if (typeof x.song === 'object') return x.song
      const s = (G.sound.songs || {})[x.song], m = /^([a-z]+)-(\d)$/.exec(String(x.song))
      return s || (m && MOODS[m[1]] ? { mood: m[1], variant: +m[2] } : null)
    }
    if (typeof x === 'string' && isFilePath(x)) return null
    const spec = typeof x === 'string' ? LEGACY[x] || (STYLES[x] ? null : { mood: x }) : x
    if (!spec || spec.style || spec.synth || spec.file || !MOODS[spec.mood]) return null
    const d = root.document
    return { mood: spec.mood, variant: Math.round(num(spec.variant, 0)), seed: num(spec.seed, 0) || gameSeed(d && d.title, root.location && root.location.pathname, spec.mood) }
  }
  function musicStop(fade) {
    R.want = null
    if (R.song) { R.song.stop(fade); R.song = null }
    if (R.track) stopTrack(fade)
    if (R.timer) { clearInterval(R.timer); R.timer = 0 }
  }
  // Короткая вставка: win, lose, level, boss. Без музыки звучит похожий звук.
  function cue(name) {
    const sfx = { win: 'win', lose: 'lose', level: 'levelup', boss: 'boss' }[name]
    if (!sfx) { warn('music.cue', new Error('no cue «' + name + '», available: win lose level boss')); return false }
    if (!live() || !R.song) return play(sfx)
    // песня v2: фраза её же живыми инструментами; не вышло (сэмплы ещё идут): звук вставки
    if (R.song.cue) return R.song.cue(name) || play(sfx, { vol: 0.8 })
    if (name === 'boss') play('boss', { vol: 0.8 })
    return cueOn(R.song, name)
  }

  // ---------- подключение к набору ----------

  const music = {
    // trim(дБ): уровень музыки этой игры относительно звуков (город: музыка тише, упор на звуки улицы); громкость
    // игрока (volume) не трогает и не запоминается. Без аргумента — текущий в дБ.
    trim: safe('music.trim', (db) => { if (typeof db === 'number' && isFinite(db)) { R.trim = Math.pow(10, clamp(db, -40, 6) / 20); applyVolume() } return 20 * Math.log10(R.trim || 1) }, 0),
    start: safe('music.start', musicStart),
    stop: safe('music.stop', musicStop),
    // intensity(0..1, секунды): плавно; без аргументов текущая.
    intensity: safe('music.intensity', (v, sec) => {
      if (v === undefined) return R.song ? R.song.st.I : R.want ? R.want.intensity : 0
      if (R.want) R.want.intensity = clamp(num(v, 0.5), 0, 1)
      if (R.song) R.song.intensity(v, sec)
      return clamp(num(v, 0.5), 0, 1)
    }, 0),
    mood: safe('music.mood', (m) => musicStart({ mood: m, intensity: R.want ? R.want.intensity : 0.5 })),
    cue: safe('music.cue', cue, false),
    moods: Object.keys(MOODS),
    styles: Object.keys(STYLES),
    startFile: safe('music.startFile', musicStartFile, false),
    // Заранее скачать сэмплы песни v2 (при загрузке игры, ещё в меню): старт музыки без паузы.
    // Golem.flow зовёт его сам с music игры: песня, { song }, настроение строкой или { mood }.
    prefetch: safe('music.prefetch', (x) => {
      const p = prefetchSpec(x)
      if (!p || !canV2() || !(R.vol.music > 0)) return false
      R.pre = p
      afterBoot(safe('music.prefetch', () => { loadV2(!!p.mood); preNow(ctxNow()) }))
      return true
    }, false),
    // Проверка песни v2: { ok, errors, warnings, seconds, bars }; до загрузки music2.js { pending: true }.
    check: safe('music.check', (song) => (G.sound._m2 ? G.sound._m2.check(song) : (loadV2(), { ok: true, pending: true, errors: [], warnings: [] })), null),
    // Песня v2 грузит сэмплы: { loading, progress, section, bar }; иначе null.
    get state() { const s = R.song && (R.song.v2 ? R.song.v2.st : R.song.st); return s && s.song ? { loading: !!s.loading, progress: s.progress || 0, section: s.sec, bar: s.bar, failed: !!s.failed && !s.ready, t0: s.t0 || 0 } : null },
    // Звучит песня v2 (живые сэмплы), а не прежний синтез.
    get v2() { const s = R.song && R.song.v2; return !!(s && s.st.ready && !s.st.broken && !s.st.failed) },
    get playing() { return R.want ? R.want.style || R.want.mood || R.want.file || (R.want.song && (R.want.song.title || 'song')) || null : null },
  }
  const volume = safe('sound.volume', (o) => {
    if (o && typeof o === 'object') {
      if (o.sfx !== undefined) R.vol.sfx = clamp(num(o.sfx, R.vol.sfx), 0, 1)
      if (o.music !== undefined) R.vol.music = clamp(num(o.music, R.vol.music), 0, 1)
      try { G.store.set(VOL_KEY, { sfx: R.vol.sfx, music: R.vol.music }) } catch (_) {}
      applyVolume()
    }
    return { sfx: R.vol.sfx, music: R.vol.music }
  }, () => ({ sfx: 1, music: 0.7 }))

  const S0 = G.sound
  S0.play = safe('sound.play', play, false)
  S0.playFile = safe('sound.playFile', playFile, false)
  S0.preload = safe('sound.preload', preload, false)
  S0.has = (name) => !!(SFX[name] || ALIAS[name])
  S0.names = NAMES
  S0.music = music
  S0.engine = safe('sound.engine', engine, () => ({ set() { return this }, stop() {} }))
  // Записанные звуки набора (golem-sfx@1): load('guns boom hits steps pick motor') качает группы заранее;
  // names — звуки банка; has(name) — звук пришёл и play() играет запись; on — банк включён.
  S0.bank = {
    load: safe('sound.bank.load', bankLoad, false),
    names: Object.keys(BANK),
    groups: [...new Set(Object.values(BANK).map((b) => b.g))],
    has: (name) => { const b = BANK[name]; return !!(b && !bankOff() && b.files.some((f) => FILES[bankPath(f)] && FILES[bankPath(f)].ready)) },
    files: (name) => (BANK[name] ? BANK[name].files.map(bankPath) : []),
    get on() { return !bankOff() && canV2() },
  }
  S0.volume = volume
  S0.journal = () => J.slice()
  S0.ext = '1.0'
  // Для тестов: чистая логика и синтез в любой контекст (OfflineAudioContext).
  S0._lib = {
    edgeTrim, isFilePath, rngOf, gameSeed, pickVariant, makeStreak, scaleSemis, layerLevels, drumLevel, approach, genMelody, varyMelody, nearestTone, readVolume, SCALES, MOODS, SFX, INST, DRUM, LEGACY,
    render(ctx, dest, name, o, t) { const S = synthOf(ctx); const def = SFX[name]; const k = variation(def, o || {}, t || 0); let e = 0; for (const L of def.fn(Math.random, o || {}, k.step)) e = Math.max(e, voice(S, dest, L, t || 0, k, null)); return e },
    song(ctx, dest, spec) { return makeSong(synthOf(ctx), dest, Object.assign({ mood: 'hyper', intensity: 0.5, seed: 7 }, spec)) },
    STYLES, meterOf, genPhrase, genCounter, styleLevels,
    // Темы стиля из зерна, те же, что сочинит песня: { A, B, R, cA, cB, cR }.
    composeStyle: (name, seed) => composeStyle(STYLES[name], rngOf(seed || 1)),
    styleSong(ctx, dest, spec) { return makeStyleSong(synthOf(ctx), dest, Object.assign({ style: 'march', intensity: 0.5, seed: 7 }, spec)) },
    // Сведение. voices(): голосов сейчас и счётчики { now, peak, played, stolen, skipped, far } (при прежнем
    // сведении { old, now }); mixOld(true) включает прежнее (страница «прежний / новый»); fileInfo(path)
    // разбор файла.
    voices() {
      const now = A && A.ctx ? A.ctx.currentTime : 0
      if (!vox() || !R.mix) return { old: !vox(), now: R.ends.filter((e) => e > now).length, peak: 0, played: 0, stolen: 0, skipped: 0, far: R.far }
      return Object.assign(R.mix.stats(), { old: false, now: R.mix.count(now), far: R.far })
    },
    mixOld(on) { R.old = !!on; return R.old },
    // Заглушить всё, что звучит, и забыть паузы и счётчики (страница прослушивания между прогонами).
    hush() {
      if (!A || !A.ctx) return
      const now = A.ctx.currentTime
      for (const v of R.voices) { try { v.g.gain.cancelScheduledValues(now); v.g.gain.setValueAtTime(0.0001, now); if (v.src) v.src.stop(now + 0.02); if (v.src2) v.src2.stop(now + 0.02) } catch (_) {} }
      for (const x of R.ring) { try { x.stop(now + 0.02) } catch (_) {} }
      R.voices = []; R.ring = []; R.ends = []; R.last = {}; R.far = 0
      for (const k of Object.keys(FILES)) { FILES[k].at = undefined; FILES[k].n = 0; FILES[k].learned = false }
      if (R.mix) R.mix.reset()
    },
    fileInfo: (path) => (FILES[path] ? infoOf(FILES[path]) : null),
  }
  // Сведение (audio-voices.js) лежит рядом и ставится сразу за этим файлом, как набор ставит его самого:
  // document.write до кода игры, иначе тегом. Уже есть (GolemVoices: «Играть.html» вставляет его в
  // страницу) — не грузим. Не доехал — звук сводится по-прежнему.
  if (!root.GolemVoices) {
    try {
      const d = root.document, me = d && d.currentScript
      const k = !ME && d && d.querySelector && d.querySelector('script[src*="golem-kit.js"]')
      const src = ME ? ME.replace(/audio\.js(?=[?#]|$)/, 'audio-voices.js') : k && k.src ? k.src.replace(/golem-kit\.js(?=[?#]|$)/, 'audio-voices.js') : ''
      if (src && ME && me && d.readyState === 'loading' && !me.async && !me.defer) d.write('<script src="' + src + '"><\/script>')
      else if (src) {
        const s = d.createElement('script')
        s.src = src
        s.onerror = () => warn('audio-voices.js', new Error('failed to load ' + src + ': the previous sound mixing is used'))
        ;(d.head || d.documentElement).appendChild(s)
      }
    } catch (e) { warn('audio-voices.js', e) }
  }
  // Набор начал старую музыку раньше, чем загрузилось расширение: перехватываем.
  if (core && core.M && core.M.want) { const w = core.M.want; try { core.musicStop() } catch (_) {} musicStart(w) }
})(typeof window !== 'undefined' ? window : this)
