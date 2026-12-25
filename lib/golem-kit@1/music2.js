/*
 * music2.js: музыка v2 набора Golem. Песня это данные (темп, размер, тональность, дорожки, узоры нот,
 * части и форма), играют её живые сэмплы инструментов из samples/ (CC0: VSCO 2 CE и VCSL от Versilian
 * Studios; бочка и бас 808, ковбелл, хор и подъём шума посчитаны набором). Подключать не нужно:
 * audio.js грузит этот файл сам, когда игра первый раз просит песню:
 *   Golem.flow({ music: { song: SONG } }) или Golem.sound.music.start({ song: SONG, intensity: 0.5 });
 *   Golem.sound.music.intensity(1, 2): «бой» (узоры fight, дорожки с from), 0.5 «спокойно»;
 *   Golem.sound.music.cue('win' | 'lose' | 'level' | 'boss'): фраза живыми инструментами этой песни;
 *   настроения { mood } играют песни music2-moods.js (по две на настроение), { style } и файлы как раньше.
 *
 * Песня (всё, кроме tracks, patterns, sections, form, необязательно):
 * {
 *   title: 'Powder Phonk', bpm: 128, meter: '4/4', key: 'E', scale: 'phrygian', swing: 0, room: 1.6,
 *   tracks: {                      // дорожка = инструмент из samples/bank.json
 *     kick: { inst: 'kick808', vol: 0, pump: true },        // vol в дБ; pump: по ней «качает» дорожки с duck
 *     bass: { inst: 'bass808', vol: -3, duck: 0.3, glide: 0.07 },
 *     bell: { inst: 'cowbell', vol: -6, rev: 0.25, dly: 0.2, pan: 0.2, lp: 5000 }, // rev, dly 0..1; lp, hp срезы в Гц
 *     harp: { inst: 'harpsichord', vol: -8, from: 0.7 },    // from: звучит при интенсивности от 0.7 («бой»)
 *     pad:  { inst: 'cellos', vol: -10, upto: 0.7, oct: -1 }, // upto: только «спокойно»; oct: сдвиг октав
 *   },
 *   patterns: {                    // узор: строки дорожек на 1..N тактов
 *     beat: { kick: 'X...x...X...x...', hat: 'x.x.x.x.x.x.x.x.' },  // ударные: X x o, 1-9 сила, r дробь, . пусто
 *     riff: { bass: 'E1 - - - F1 - E1 - . . ~D1 - E1 - - -' },     // ноты: шаг = 1/16 (в 6/8 и 3/4 тоже)
 *   },                             // - тянуть, . пауза, E3+G3+B3 аккорд, ! громче, ? тише, ~ скольжение, :4 = 4 шага
 *   sections: {                    // часть: такты и узоры; поздний узор перекрывает ранний на своих дорожках
 *     intro: { bars: 4, play: ['riff'] },
 *     A: { bars: 8, play: ['beat', 'riff'], fight: ['beatHard'], start: ['crash'], end: ['fill'] },  // start/end: первые/последние такты
 *   },
 *   form: ['intro', 'A', 'B', 'A'], loop: 'A',              // после конца формы снова с loop
 * }
 * Ещё по желанию: gain (дБ всей песни), wet (зал), delay (эхо в шагах, 3), extra: ['B'] (ноты вне лада нарочно),
 * у части shift (сдвиг в полутонах), calm (узоры только «спокойно»).
 * Проверка: Golem.sound.music.check(SONG) → { ok, errors, warnings, seconds, bars }.
 * Заранее скачать сэмплы (игра в меню): Golem.sound.music.prefetch(SONG).
 */
;(function (root) {
  'use strict'
  const G = root && root.Golem
  if (!G || !G.sound || G.sound._m2) return
  const said = {}
  const warn = (where, e) => { const k = where + (e && e.message); if (said[k]) return; said[k] = 1; try { console.warn('[golem-kit] ' + where, e) } catch (_) {} }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const db = (v) => Math.pow(10, num(v, 0) / 20)

  // ---------- чистая логика (её проверяют тесты) ----------

  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d)$/
  function midiOf(s) {
    const m = NOTE_RE.exec(String(s))
    if (!m) return null
    return PC[m[1].toUpperCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1)
  }
  const nameOf = (m) => NAMES[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1)
  const SCALES = {
    major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11],
    melodic: [0, 2, 3, 5, 7, 9, 11], phrygdom: [0, 1, 4, 5, 7, 8, 10], pentaminor: [0, 3, 5, 7, 10], pentamajor: [0, 2, 4, 7, 9], blues: [0, 3, 5, 6, 7, 10],
  }
  const SCALE_ALIAS = { aeolian: 'minor', ionian: 'major', mixo: 'mixolydian', phryg: 'phrygian', 'harmonic minor': 'harmonic', hijaz: 'phrygdom', penta: 'pentaminor' }
  const scaleOf = (s) => SCALES[s] || SCALES[SCALE_ALIAS[s]] || null

  // Размер: шаг всегда 1/16. bpm в 4/4, 3/4, 2/4 считает четверти, в 6/8, 9/8, 12/8 четверти с точкой.
  function meterOf(meter, grid) {
    const m = /^(\d+)\/(\d+)$/.exec(String(meter || '4/4'))
    if (!m) return null
    const num = +m[1], den = +m[2]
    if (!(num >= 1 && num <= 16) || [2, 4, 8, 16].indexOf(den) < 0) return null
    const steps = num * (16 / den)
    const compound = den === 8 && num % 3 === 0 && num > 3
    const beatSteps = compound ? 6 : 16 / den
    return { num, den, steps: grid > 0 ? grid : steps, natural: steps, beatSteps, compound }
  }
  // Строка нот: шаги через пробел или |. Возвращает события { s, n, notes, vel, glide } и длину в шагах.
  function parseNotes(line) {
    const ev = [], bad = []
    let s = 0, cur = null
    for (const raw of String(line).split(/[\s|]+/)) {
      if (!raw) continue
      const m = /^(.*?)(?::(\d{1,3}))?$/.exec(raw)
      const tok = m[1], len = m[2] ? Math.max(1, +m[2]) : 1
      if (tok === '-' || tok === '_') { if (cur) cur.n += len; s += len; continue }
      if (tok === '.' || tok === 'r') { cur = null; s += len; continue }
      let t = tok, vel = 0.8, glide = false
      if (t[0] === '~') { glide = true; t = t.slice(1) }
      if (/!$/.test(t)) { vel = 1; t = t.slice(0, -1) } else if (/\?$/.test(t)) { vel = 0.45; t = t.slice(0, -1) }
      const notes = t.split('+').map(midiOf)
      if (!t || notes.some((n) => n === null)) { bad.push(raw); s += len; cur = null; continue }
      cur = { s, n: len, notes, vel, glide }
      ev.push(cur)
      s += len
    }
    return { ev, steps: s, bad }
  }
  // Строка ударных: один знак = шаг. X 1.0, x 0.8, o 0.45, 1-9 сила 0.15..1, r дробь (два удара), . - пусто.
  const DRUM_VEL = { X: 1, x: 0.8, o: 0.45, O: 0.6 }
  function parseDrums(line) {
    const ev = [], bad = []
    let s = 0
    for (const ch of String(line).replace(/[\s|]+/g, '')) {
      if (ch === '.' || ch === '-' || ch === '_') { s++; continue }
      if (DRUM_VEL[ch]) ev.push({ s, n: 1, vel: DRUM_VEL[ch] })
      else if (ch >= '1' && ch <= '9') ev.push({ s, n: 1, vel: 0.15 + ((+ch - 1) / 8) * 0.85 })
      else if (ch === 'r' || ch === 'R') ev.push({ s, n: 1, vel: ch === 'R' ? 0.9 : 0.65, roll: true })
      else bad.push(ch)
      s++
    }
    return { ev, steps: s, bad }
  }
  // Строка нот: есть имя ноты, пробел или «:n». Ударные пишутся сплошняком (можно с |): 'X...x...|X.x.x...'.
  const isNoteLine = (line) => /[A-Ga-g][#b]?-?\d|\s|:\d/.test(String(line).trim())

  // Песня в удобный вид: шаги, такты, узоры, части, порядок тактов. Ошибки в errors, не бросает.
  function prepare(song) {
    const errors = [], warnings = []
    const P = { song, errors, warnings, tracks: {}, patterns: {}, sections: {}, bars: [], loopBar: 0 }
    if (!song || typeof song !== 'object') { errors.push('the song must be an object'); return P }
    const M = meterOf(song.meter, num(song.grid, 0))
    if (!M) { errors.push('meter «' + song.meter + '» not understood: use the form 4/4, 3/4, 6/8'); return P }
    P.meter = M
    const bpm = num(song.bpm, 0)
    if (!(bpm >= 40 && bpm <= 220)) errors.push('bpm from 40 to 220, not ' + song.bpm)
    P.bpm = clamp(bpm || 100, 40, 220)
    const barSec = (M.natural / M.beatSteps) * (60 / P.bpm)
    P.barSec = barSec
    P.stepSec = barSec / M.steps
    P.grid = M.steps
    P.key = midiOf(String(song.key || 'C') + '4')
    if (P.key === null) { warnings.push('key «' + song.key + '» not understood, using C'); P.key = 60 }
    P.scale = song.scale ? scaleOf(song.scale) : null
    if (song.scale && !P.scale) warnings.push('scale «' + song.scale + '» unknown, available: ' + Object.keys(SCALES).join(' '))
    // дорожки
    const tr = song.tracks && typeof song.tracks === 'object' ? song.tracks : {}
    if (!Object.keys(tr).length) errors.push('no tracks (tracks)')
    for (const name in tr) {
      const t = tr[name] || {}
      if (typeof t.inst !== 'string' || !t.inst) { errors.push('track ' + name + ': no inst'); continue }
      P.tracks[name] = { name, inst: t.inst, vol: num(t.vol, 0), pan: clamp(num(t.pan, 0), -1, 1), rev: clamp(num(t.rev, 0.15), 0, 1), dly: clamp(num(t.dly, 0), 0, 1),
        from: num(t.from, -1), upto: num(t.upto, 2), oct: Math.round(num(t.oct, 0)), duck: clamp(num(t.duck, 0), 0, 0.95), pump: !!t.pump,
        glide: clamp(num(t.glide, 0.06), 0.005, 1), gate: clamp(num(t.gate, 1), 0.1, 1.5),
        lp: t.lp > 0 ? clamp(t.lp, 200, 20000) : 0, hp: t.hp > 0 ? clamp(t.hp, 20, 5000) : 0 }
    }
    // узоры
    const pats = song.patterns && typeof song.patterns === 'object' ? song.patterns : {}
    for (const pn in pats) {
      const p = pats[pn] || {}, out = { name: pn, bars: 0, lines: {} }
      for (const tn in p) {
        if (!P.tracks[tn]) { errors.push('pattern ' + pn + ': no track ' + tn); continue }
        const r = isNoteLine(p[tn]) ? parseNotes(p[tn]) : parseDrums(p[tn])
        if (r.bad.length) errors.push('pattern ' + pn + ', track ' + tn + ': not understood «' + r.bad.slice(0, 4).join(' ') + '» (notes separated by spaces: E4 - . G4!, drums written solid: X..x)')
        if (!r.steps || r.steps % P.grid) { errors.push('pattern ' + pn + ', track ' + tn + ': ' + r.steps + ' steps, but a bar has ' + P.grid + ' (must be a multiple)'); continue }
        out.lines[tn] = { ev: r.ev, bars: r.steps / P.grid, notes: isNoteLine(p[tn]) }
        out.bars = Math.max(out.bars, r.steps / P.grid)
      }
      for (const tn in out.lines) if (out.bars % out.lines[tn].bars) errors.push('pattern ' + pn + ': track ' + tn + ' of ' + out.lines[tn].bars + ' bars does not fit into ' + out.bars)
      P.patterns[pn] = out
    }
    // части
    const secs = song.sections && typeof song.sections === 'object' ? song.sections : {}
    const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : [])
    for (const sn in secs) {
      const s = secs[sn] || {}
      const bars = Math.round(num(s.bars, 0))
      if (!(bars >= 1 && bars <= 64)) errors.push('section ' + sn + ': bars from 1 to 64')
      const out = { name: sn, bars: Math.max(1, bars || 1), play: list(s.play), calm: list(s.calm), fight: list(s.fight), start: list(s.start), end: list(s.end), shift: Math.round(num(s.shift, 0)) }
      for (const k of ['play', 'calm', 'fight', 'start', 'end']) for (const pn of out[k]) if (!P.patterns[pn]) errors.push('section ' + sn + ': no pattern ' + pn)
      P.sections[sn] = out
    }
    const form = Array.isArray(song.form) && song.form.length ? song.form : Object.keys(secs)
    if (!form.length) errors.push('no sections (sections) and no form (form)')
    for (const sn of form) {
      const s = P.sections[sn]
      if (!s) { errors.push('form: no section ' + sn); continue }
      for (let i = 0; i < s.bars; i++) P.bars.push({ sec: sn, i })
    }
    const lp = song.loop === undefined ? (form.length > 1 ? 1 : 0) : typeof song.loop === 'number' ? song.loop : form.indexOf(song.loop)
    if (lp < 0 || lp >= form.length) warnings.push('loop «' + song.loop + '» is not in the form, looping from the start')
    let lb = 0
    for (let i = 0; i < Math.max(0, Math.min(form.length - 1, lp)); i++) lb += P.sections[form[i]] ? P.sections[form[i]].bars : 0
    P.loopBar = lb
    P.form = form
    P.seconds = P.bars.length * barSec
    return P
  }
  // Какой узор у дорожки в такте i части: поздний перекрывает ранний; fight или calm по интенсивности.
  function patternFor(P, sec, i, track, fight) {
    let hit = null
    const take = (names, start) => { for (const pn of names) { const p = P.patterns[pn]; if (p && p.lines[track]) hit = { p, line: p.lines[track], start } } }
    take(sec.play, 0)
    take(fight ? sec.fight : sec.calm, 0)
    for (const pn of sec.start) { const p = P.patterns[pn]; if (p && p.lines[track] && i < p.bars) hit = { p, line: p.lines[track], start: 0 } }
    for (const pn of sec.end) {
      const p = P.patterns[pn]
      if (p && p.lines[track] && i >= sec.bars - p.bars) hit = { p, line: p.lines[track], start: sec.bars - p.bars }
    }
    return hit
  }
  const FIGHT = 0.75
  // Насколько тише песня под вставкой (music.cue).
  const CUE_DUCK = 0.35
  // События такта номер b (с начала песни, с кругом): { track, s, n, notes?, vel, glide, roll }.
  function barEvents(P, b, I) {
    const N = P.bars.length
    if (!N) return { sec: null, ev: [] }
    const p = b < N ? b : P.loopBar + ((b - P.loopBar) % Math.max(1, N - P.loopBar))
    const at = P.bars[p], sec = P.sections[at.sec], fight = I >= FIGHT, out = []
    for (const tn in P.tracks) {
      const h = patternFor(P, sec, at.i, tn, fight)
      if (!h) continue
      const lb = (at.i - h.start) % h.line.bars, s0 = lb * P.grid, s1 = s0 + P.grid
      const t = P.tracks[tn], shift = h.line.notes ? sec.shift + 12 * t.oct : 0
      for (const e of h.line.ev) {
        if (e.s < s0 || e.s >= s1) continue
        out.push({ track: tn, s: e.s - s0, n: e.n, vel: e.vel, glide: !!e.glide, roll: !!e.roll, notes: e.notes ? e.notes.map((m) => m + shift) : null })
      }
    }
    return { sec: at.sec, i: at.i, pos: p, ev: out }
  }
  // Части по времени (для страницы и проверок): [{ sec, bar, bars, t0, t1 }].
  function timeline(P) {
    const out = []
    let bar = 0
    for (const sn of P.form || []) {
      const s = P.sections[sn]
      if (!s) continue
      out.push({ sec: sn, bar, bars: s.bars, t0: bar * P.barSec, t1: (bar + s.bars) * P.barSec })
      bar += s.bars
    }
    return out
  }
  const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t) }
  // Громкость дорожки от интенсивности: from (вступает к «бою»), upto (уходит в «бою»).
  function trackLevel(t, I) {
    let k = 1
    if (t.from >= 0) k *= smooth((I - t.from + 0.12) / 0.24)
    if (t.upto <= 1) k *= 1 - smooth((I - t.upto + 0.12) / 0.24)
    return k
  }
  // Сэмпл для ноты: ближайший по высоте; rate для playbackRate.
  function pickSample(inst, m) {
    const ns = inst && inst.notes
    if (!ns || !ns.length) return null
    let best = ns[0]
    for (const s of ns) if (Math.abs(s.m - m) < Math.abs(best.m - m)) best = s
    return { s: best, rate: Math.pow(2, (m - best.m) / 12) }
  }
  // Какие файлы нужны песне: пройти всю форму в обоих режимах.
  function needFiles(P, bank) {
    const need = {}
    const add = (inst, f) => { (need[inst] = need[inst] || {})[f] = 1 }
    for (const b in P.bars) for (const I of [0.5, 1]) {
      for (const e of barEvents(P, +b, I).ev) {
        const t = P.tracks[e.track], inst = bank && bank.insts[t.inst]
        if (!inst) continue
        if (inst.kind === 'drum') {
          const k = e.vel < 0.55 && inst.hits.soft ? 'soft' : 'x'
          for (const h of inst.hits[k] || inst.hits.x) add(t.inst, h.f)
        } else if (e.notes) for (const m of e.notes) { const p = pickSample(inst, m); if (p) add(t.inst, p.s.f) }
      }
    }
    const out = []
    for (const i in need) for (const f in need[i]) out.push(i + '/' + f)
    return out
  }
  // Проверка песни для агента и тестов: ошибки разбора, ноты вне лада, вне диапазона инструмента.
  function check(song, bank) {
    const P = prepare(song)
    const errors = P.errors.slice(), warnings = P.warnings.slice()
    if (bank) for (const tn in P.tracks) if (!bank.insts[P.tracks[tn].inst]) errors.push('track ' + tn + ': no instrument ' + P.tracks[tn].inst + ', available: ' + Object.keys(bank.insts).join(' '))
    let notes = 0
    const outside = {}, range = {}
    if (!errors.length) {
      const allow = (Array.isArray(song.extra) ? song.extra : []).map((n) => ((PC[String(n)[0]] + (/#/.test(n) ? 1 : /b/.test(n) ? -1 : 0)) % 12 + 12) % 12)
      for (let b = 0; b < P.bars.length; b++) for (const I of [0.5, 1]) for (const e of barEvents(P, b, I).ev) {
        if (!e.notes) continue
        notes += e.notes.length
        const inst = bank && bank.insts[P.tracks[e.track].inst]
        for (const m of e.notes) {
          const pc = (((m - P.key) % 12) + 12) % 12
          if (P.scale && P.scale.indexOf(pc) < 0 && allow.indexOf((((m % 12) + 12) % 12)) < 0) outside[nameOf(m).replace(/-?\d+$/, '')] = (outside[nameOf(m).replace(/-?\d+$/, '')] || 0) + 1
          if (inst && inst.notes) { const lo = inst.notes[0].m - 8, hi = inst.notes[inst.notes.length - 1].m + 8; if (m < lo || m > hi) range[e.track] = nameOf(m) }
        }
      }
      for (const k in outside) warnings.push('note ' + k + ' outside the scale ' + (song.key || 'C') + ' ' + (song.scale || '') + ': ' + outside[k] + ' times (if on purpose, add it to extra)')
      for (const k in range) warnings.push('track ' + k + ': note ' + range[k] + ' is outside the instrument range, sounds strained')
      if (P.seconds < 30) warnings.push('the song is short: ' + P.seconds.toFixed(0) + ' s before it loops')
    }
    return { ok: !errors.length, errors, warnings, bars: P.bars.length, seconds: +num(P.seconds, 0).toFixed(1), notes }
  }

  // Вставки (music.cue) живыми инструментами песни: короткая фраза в её тональности, песня на это время тише.
  // lead: [полутон от тоники, начало и длина в восьмых]; chord с восьмой at на len восьмых; hits удары
  // [восьмая, сила]; crash тарелка; low: фраза внизу (валторна, виолончели); duck: сколько восьмых песня тише.
  // Без колокольчиков: ведут медь, смычок, флейта (Дима: без «дзинь»).
  const CUES = {
    win: { lead: [[0, 0, 1], [4, 1, 1], [7, 2, 1], [12, 3, 5]], chord: [0, 4, 7], at: 3, len: 6, hits: [[0, 0.6], [3, 1]], crash: 3, duck: 9 },
    level: { lead: [[0, 0, 0.5], [4, 0.5, 0.5], [7, 1, 0.5], [12, 1.5, 3]], hits: [[1.5, 0.8]], duck: 5 },
    lose: { lead: [[7, 0, 1.5], [3, 1.5, 1.5], [0, 3, 1.5], [-5, 4.5, 4]], chord: [-12, -9, -5], at: 4.5, len: 5, hits: [[4.5, 0.5]], duck: 10 },
    boss: { lead: [[0, 0, 1], [0, 1.5, 1], [1, 3, 4]], low: true, hits: [[0, 1], [1.5, 1], [3, 1]], crash: 3, duck: 8 },
  }
  const CUE_LEAD = ['trumpet', 'horn', 'violin', 'recorder', 'violins', 'pizz', 'harp', 'harpsichord', 'cellos', 'choir', 'celloSpic', 'bassPizz']
  const CUE_LOW = ['horn', 'cellos', 'celloSpic', 'trumpet', 'bassPizz', 'choir', 'bass808']
  const CUE_PAD = ['cellos', 'choir', 'horn', 'violin', 'recorder', 'trumpet']
  const CUE_HIT = ['timpani', 'bdrum', 'kick808', 'frame', 'snare', 'clap']
  // План вставки для песни: [{ inst, m (midi; у ударных null), at и len в восьмых, vel }]. Только
  // инструменты песни (их сэмплы уже скачаны); нет подходящего: та часть пропускается.
  function cuePlan(P, bank, name) {
    const q = CUES[name]
    if (!q || !bank || !bank.insts) return null
    const have = {}
    for (const tn in P.tracks) if (bank.insts[P.tracks[tn].inst]) have[P.tracks[tn].inst] = bank.insts[P.tracks[tn].inst]
    const first = (list, ok) => list.find((n) => have[n] && (!ok || ok(have[n]))) || null
    // октава тоники у середины сэмплов инструмента (low: ниже середины)
    const place = (inst, shift) => {
      const ns = have[inst].notes, mid = (ns[0].m + ns[ns.length - 1].m) / 2 + shift
      let b = P.key
      while (b + 6 > mid + 6) b -= 12
      while (b + 6 < mid - 6) b += 12
      return b
    }
    const out = []
    const lead = first(q.low ? CUE_LOW : CUE_LEAD, (i) => i.notes)
    if (lead) { const b = place(lead, q.low ? -7 : 0); for (const [s, at, len] of q.lead) out.push({ inst: lead, m: b + s, at, len, vel: 0.9 }) }
    const pad = q.chord && first(CUE_PAD, (i) => i.notes && i.notes.some((n) => n.loop))
    if (pad) { const b = place(pad, -3); for (const s of q.chord) out.push({ inst: pad, m: b + s + (s < -6 ? 12 : 0), at: q.at, len: q.len, vel: 0.7 }) }
    const hit = first(CUE_HIT)
    if (hit) for (const [at, vel] of q.hits || []) out.push({ inst: hit, m: have[hit].notes ? place(hit, -4) : null, at, len: 1, vel })
    if (q.crash !== undefined && have.cymbal) out.push({ inst: 'cymbal', m: null, at: q.crash, len: 1, vel: 0.9 })
    return { notes: out, duck: q.duck }
  }

  // ---------- звук ----------

  // Папка набора: от адреса этого файла (или golem-kit.js), чтобы сэмплы шли с того же usercontent.
  // «Играть.html» (scripts/golem-play-file.mjs): набор вставлен в страницу текстом, адреса у скриптов нет,
  // сэмплы лежат в таблице файлов страницы по lib/golem-kit@1/samples/…: папка lib/golem-kit@1/ у страницы
  // (как текстуры, texlibBase в look3d-texlib.js), файлы отдаёт подмена fetch страницы.
  const PLAY_DIR = 'lib/golem-kit@1/'
  const BASE = (() => {
    try {
      const d = root.document, me = d && d.currentScript
      if (me && /music2\.js(?=[?#]|$)/.test(me.src || '')) return me.src.replace(/music2\.js(?=[?#]|$).*$/, '')
      const k = d && d.querySelector && d.querySelector('script[src*="golem-kit.js"]')
      if (k && k.src) return k.src.replace(/golem-kit\.js(?=[?#]|$).*$/, '')
      const F = root.__golemPlayFiles
      if (F && Object.prototype.hasOwnProperty.call(F, PLAY_DIR + 'samples/bank.json')) return String(root.location.href).replace(/[?#].*$/, '').replace(/[^/]*$/, '') + PLAY_DIR
    } catch (_) {}
    return '/lib/golem-kit@1/'
  })()
  let bankP = null
  function loadBank() {
    if (!bankP) bankP = root.fetch(BASE + 'samples/bank.json').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' samples/bank.json'); return r.json() })
    bankP.catch((e) => { bankP = null; warn('music2 bank', e) })
    return bankP
  }
  const BUF = typeof WeakMap === 'function' ? new WeakMap() : null
  const BYTES = {}
  // Байты файла: качаются один раз (можно заранее, до первого касания, пока AudioContext ещё нет).
  function bytesOf(url) {
    if (!BYTES[url]) {
      BYTES[url] = root.fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.arrayBuffer() })
      BYTES[url].catch(() => { delete BYTES[url] })
    }
    return BYTES[url]
  }
  // Заранее скачать банк и файлы песни (игра ещё в меню). Есть AudioContext: сразу и разобрать звук,
  // тогда на «Начать игру» песня стартует без паузы.
  function prefetch(song, base, ctx) {
    const b0 = base || BASE
    return loadBank().then((b) => Promise.all(needFiles(prepare(song), b).map((f) => (ctx ? bufferOf(ctx, b0 + 'samples/' + f) : bytesOf(b0 + 'samples/' + f)).catch(() => null)))).catch(() => null)
  }
  // Сэмпл в AudioBuffer: разбирается один раз на контекст. start: где кончается тишина кодера MP3.
  function bufferOf(c, url) {
    let m = BUF && BUF.get(c)
    if (!m) { m = {}; if (BUF) BUF.set(c, m) }
    if (m[url]) return m[url]
    // decodeAudioData забирает буфер себе: разбираем копию, байты остаются для другого контекста
    m[url] = bytesOf(url)
      .then((ab) => new Promise((ok, bad) => { const p = c.decodeAudioData(ab.slice(0), ok, bad); if (p && p.then) p.then(ok, bad) }))
      .then((b) => { const d = b.getChannelData(0); let i = 0; while (i < d.length && Math.abs(d[i]) < 2e-4) i++; b.__start = Math.min(i, 4096) / b.sampleRate; return b })
    m[url].catch((e) => { delete m[url]; warn('music2 sample ' + url, e) })
    return m[url]
  }
  // Отражения зала: стерео шум с затуханием и темнеющим хвостом.
  function makeIR(c, sec) {
    const n = Math.max(64, Math.round(c.sampleRate * sec)), b = c.createBuffer(2, n, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch)
      let lp = 0, seed = 1234 + ch * 777
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1 }
      const pre = Math.round(0.012 * c.sampleRate)
      for (let i = 0; i < n; i++) {
        const x = i / n, k = 0.6 - 0.5 * x
        lp += (rnd() - lp) * k
        d[i] = i < pre ? 0 : lp * Math.exp(-6.9 * x) * (1 + 0.6 * Math.exp(-i / (0.03 * c.sampleRate)))
      }
    }
    return b
  }

  // Песня: тот же договор, что у песен audio.js: scheduleUntil, intensity, boundary, ducking, stop, root, sd, echo, gain.
  // out: шина музыки набора; opts: { intensity, seed, bank, base, lite }.
  function makeSongV2(c, out, spec, opts) {
    opts = opts || {}
    const P = prepare(spec.song)
    const I0 = clamp(num(spec.intensity, 0.5), 0, 1)
    const st = { mood: spec.mood || null, style: null, song: spec.song, I: I0, target: I0, rate: 0.5, step: 0, next: 0, ready: false, loading: true, failed: false, progress: 0, sec: null, bar: -1, t0: 0, errors: P.errors }
    const bus = c.createGain()
    bus.gain.value = 0.0001
    let comp = null
    try {
      comp = c.createDynamicsCompressor()
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.008; comp.release.value = 0.22
      bus.connect(comp); comp.connect(out)
    } catch (_) { bus.connect(out) }
    const song = spec.song || {}
    const lite = !!opts.lite
    // зал и эхо
    const rev = c.createConvolver ? c.createConvolver() : null
    const revIn = c.createGain()
    if (rev) {
      rev.buffer = makeIR(c, clamp(num(song.room, 1.8), 0.4, 4) * (lite ? 0.6 : 1))
      const ret = c.createGain(); ret.gain.value = clamp(num(song.wet, 0.9), 0, 2)
      revIn.connect(rev); rev.connect(ret); ret.connect(bus)
    }
    const dlyIn = c.createGain()
    if (c.createDelay) {
      const d = c.createDelay(2), fb = c.createGain(), lp = c.createBiquadFilter(), ret = c.createGain()
      d.delayTime.value = clamp(P.stepSec * num(song.delay, 3), 0.05, 1.9)
      fb.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 3200; ret.gain.value = 0.7
      dlyIn.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(ret); ret.connect(bus)
    }
    // дорожки: громкость (с интенсивностью) → «качание» → панорама → шина; посылы в зал и эхо
    const TR = {}
    for (const tn in P.tracks) {
      const t = P.tracks[tn]
      const g = c.createGain(), dk = c.createGain()
      g.gain.value = Math.max(0.0001, db(t.vol) * trackLevel(t, I0))
      // срезы: hp убирает гул снизу, lp приглушает яркость (Гц)
      let mid = g
      for (const [type, hz] of [['highpass', t.hp], ['lowpass', t.lp]]) {
        if (!hz) continue
        const f = c.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = 0.7
        mid.connect(f); mid = f
      }
      mid.connect(dk)
      let head = dk
      if (t.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = t.pan; dk.connect(p); head = p }
      head.connect(bus)
      if (rev && t.rev > 0) { const s = c.createGain(); s.gain.value = t.rev; head.connect(s); s.connect(revIn) }
      if (t.dly > 0) { const s = c.createGain(); s.gain.value = t.dly; head.connect(s); s.connect(dlyIn) }
      TR[tn] = { t, g, dk, lvl: trackLevel(t, I0), mono: null, last: {}, rr: 0 }
    }
    let bank = null
    const base = opts.base || BASE
    const live = new Set()
    let seed = (num(spec.seed, 7) >>> 0) || 7
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

    // Загрузка: банк, потом только нужные файлы. Песня ждёт, пока всё не придёт.
    const ready = (opts.bank ? Promise.resolve(opts.bank) : loadBank()).then((b) => {
      bank = b
      for (const tn in P.tracks) if (!b.insts[P.tracks[tn].inst]) warn('music2', new Error('no instrument ' + P.tracks[tn].inst + ', available: ' + Object.keys(b.insts).join(' ')))
      const files = needFiles(P, b)
      let done = 0
      return Promise.all(files.map((f) => (opts.buffers ? Promise.resolve(opts.buffers[f]) : bufferOf(c, base + 'samples/' + f)).then((buf) => { done++; st.progress = done / files.length; return [f, buf] }, () => { done++; return [f, null] })))
    }).then((pairs) => {
      st.bufs = {}
      let got = 0
      for (const [f, buf] of pairs) if (buf) { st.bufs[f] = buf; got++ }
      st.ready = true; st.loading = false
      // пришло меньше половины сэмплов: песня не звучит, audio.js играет прежнюю музыку настроения
      if (pairs.length && got < pairs.length / 2) { st.broken = true; warn('music2 samples', new Error(got + ' of ' + pairs.length + ' loaded')); return }
      // opts.fade: постоянная времени вступления (песня сменяет запасной синтез мягче)
      bus.gain.setTargetAtTime(Math.max(0.0001, songGain(st.I)), c.currentTime, Math.max(0.02, num(opts.fade, 0.05)))
    }, (e) => { st.failed = true; st.broken = true; st.loading = false; warn('music2 load', e) })
    if (P.errors.length) { st.broken = true; warn('music2 song', new Error(P.errors.slice(0, 3).join('; '))) }

    // 0.32 (-10 дБ): песня v2 в игре на том же месте под звуками, что прежняя музыка набора (замер в
    // Musket Rush 24.11: музыка на 6 дБ тише звуков по RMS). gain песни поверх, в дБ.
    const songGain = (I) => db(num(song.gain, 0)) * 0.32 * (0.8 + 0.2 * I)
    // потолок одновременных нот: телефону хватает; при записи наперёд (OfflineAudioContext) его снимают
    const CAP = num(opts.maxVoices, lite ? 40 : 90)
    const bufFor = (inst, f) => st.bufs && st.bufs[inst + '/' + f]

    // Одна нота: сэмпл, высота, огибающая; кольцевые (щипок, удар) звучат до конца сэмпла.
    function voice(T, inst, instName, m, vel, t, dur, glide) {
      const p = pickSample(inst, m)
      if (!p) return
      const buf = bufFor(instName, p.s.f)
      if (!buf) return
      if (live.size > CAP && vel < 0.9) return
      const amp = Math.pow(clamp(vel, 0.05, 1.2), 1.5)
      // моно с глиссандо: та же нота скользит к новой высоте
      const att = Math.max(0.002, num(inst.att, 0.003)), rel = Math.max(0.02, num(inst.rel, 0.1))
      if (inst.mono && T.mono && T.mono.end > t - 0.001) {
        const v = T.mono
        v.g.gain.cancelScheduledValues(t)
        v.g.gain.setValueAtTime(v.amp, t)
        if (glide && v.inst === instName) {
          // легато: та же нота скользит к новой высоте и тянется до конца новой
          const r1 = Math.pow(2, (m - v.s.m) / 12)
          v.src.playbackRate.setValueAtTime(v.rate, t)
          v.src.playbackRate.exponentialRampToValueAtTime(r1, t + T.t.glide)
          v.rate = r1
          v.end = t + dur
          v.g.gain.setValueAtTime(v.amp, t + dur)
          v.g.gain.setTargetAtTime(0.0001, t + dur, rel / 3)
          return
        }
        v.g.gain.setTargetAtTime(0.0001, t, 0.012)
      }
      const src = c.createBufferSource(), g = c.createGain()
      src.buffer = buf
      src.playbackRate.setValueAtTime(p.rate, t)
      const s0 = buf.__start || 0, sampleLen = (buf.duration - s0) / p.rate
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(amp, t + att)
      src.connect(g); g.connect(T.g)
      let end
      if (p.s.loop) {
        // тянущийся (смычок, дыхание, хор): петля, пока нота длится, потом отпускание
        src.loop = true
        src.loopStart = s0 + p.s.loop[0]; src.loopEnd = s0 + p.s.loop[1]
        const off = Math.max(t + att + 0.01, t + dur)
        g.gain.setValueAtTime(amp, off)
        g.gain.setTargetAtTime(0.0001, off, rel / 3)
        end = off + rel * 1.6
        src.start(t, s0)
        src.stop(end + 0.05)
      } else if (inst.mono) {
        // моно без петли (бас 808): нота длится, сколько записано, но не дольше сэмпла
        const off = Math.max(t + att + 0.005, Math.min(t + dur, t + sampleLen))
        g.gain.setValueAtTime(amp, off)
        g.gain.setTargetAtTime(0.0001, off, rel / 3)
        end = Math.min(t + sampleLen, off + rel * 1.6)
        src.start(t, s0)
      } else {
        // щипок и удар (арфа, клавесин, пиццикато, литавры): звенят до конца сэмпла, как настоящие
        end = t + sampleLen
        src.start(t, s0)
      }
      // повтор той же ноты гасит прошлую (струна, клавиша): хвосты не копятся
      const prev = T.last[m]
      if (prev && prev.end > t && !inst.mono) { try { prev.g.gain.cancelScheduledValues(t); prev.g.gain.setValueAtTime(prev.amp, t); prev.g.gain.setTargetAtTime(0.0001, t, 0.03) } catch (_) {} }
      const v = { src, g, amp, end, s: p.s, rate: p.rate, inst: instName }
      T.last[m] = v
      if (inst.mono) T.mono = { src, g, amp, s: p.s, rate: p.rate, inst: instName, end: t + dur }
      live.add(v)
      src.onended = () => { live.delete(v); try { g.disconnect() } catch (_) {} }
    }
    function drum(T, inst, instName, vel, t) {
      const k = vel < 0.55 && inst.hits.soft ? 'soft' : 'x', list = inst.hits[k] || inst.hits.x
      const h = list[T.rr++ % list.length]
      const buf = bufFor(instName, h.f)
      if (!buf) return
      if (live.size > CAP && vel < 0.7) return
      const src = c.createBufferSource(), g = c.createGain()
      src.buffer = buf
      src.playbackRate.value = 1 + (rnd() - 0.5) * 0.012
      // тихий слой уже на 8 дБ ниже громкого: сила удара меняет немного сверху
      g.gain.value = Math.pow(clamp(k === 'soft' ? 0.6 + vel * 0.8 : vel, 0.05, 1.2), 1.4)
      src.connect(g); g.connect(T.g)
      src.start(t, buf.__start || 0)
      const v = { src, g }
      live.add(v)
      src.onended = () => { live.delete(v); try { g.disconnect() } catch (_) {} }
      // «качание»: дорожки с duck проседают от удара этой
      if (T.t.pump) for (const tn in TR) { const d = TR[tn].t.duck; if (d > 0) { const dg = TR[tn].dk.gain; dg.setTargetAtTime(1 - d, t, 0.004); dg.setTargetAtTime(1, t + 0.05, 0.09) } }
    }
    // Начало такта: события такта по интенсивности, громкости дорожек.
    let plan = null
    function bar(b) {
      const r = barEvents(P, b, st.I)
      st.sec = r.sec; st.bar = r.pos
      plan = []
      for (const e of r.ev) (plan[e.s] = plan[e.s] || []).push(e)
    }
    function stepAt(i, t0) {
      const s = i % P.grid
      if (s === 0) bar(Math.floor(i / P.grid))
      const list = plan && plan[s]
      if (!list) return
      const sw = s % 2 ? clamp(num(song.swing, 0), 0, 0.5) * P.stepSec : 0
      for (const e of list) {
        const T = TR[e.track], inst = bank && bank.insts[T.t.inst]
        if (!inst || T.lvl < 0.01) continue
        const t = Math.max(c.currentTime, t0 + sw + (rnd() - 0.5) * 0.006)
        const vel = e.vel * (0.95 + rnd() * 0.08)
        if (inst.kind === 'drum') {
          drum(T, inst, T.t.inst, vel, t)
          if (e.roll) drum(T, inst, T.t.inst, vel * 0.85, t + P.stepSec / 2)
        } else if (e.notes) {
          const dur = e.n * P.stepSec * T.t.gate
          e.notes.forEach((m, k) => voice(T, inst, T.t.inst, m, vel * (k ? 0.92 : 1), t + k * 0.004, dur, e.glide))
        }
      }
    }
    function levels(t, tc) {
      for (const tn in TR) {
        const T = TR[tn], L = trackLevel(T.t, st.I)
        if (Math.abs(L - T.lvl) < 0.004) continue
        T.lvl = L
        T.g.gain.setTargetAtTime(Math.max(0.0001, db(T.t.vol) * L), t, tc)
      }
      if (st.ready) bus.gain.setTargetAtTime(Math.max(0.0001, songGain(st.I) * st.duck * (c.currentTime < st.cueEnd ? CUE_DUCK : 1)), t, tc)
    }
    st.duck = 1
    st.cueEnd = 0
    // Вставка поверх песни (cuePlan): свои голоса мимо шины песни (её на время приглушаем), хвост в зал.
    let cueOut = null
    function cue(name) {
      const plan = st.ready && !st.broken && !st.failed && cuePlan(P, bank, name)
      if (!plan || !plan.notes.length) return false
      if (!cueOut) { cueOut = c.createGain(); cueOut.gain.value = 1; cueOut.connect(comp || out); if (rev) { const s = c.createGain(); s.gain.value = 0.3; cueOut.connect(s); s.connect(revIn) } }
      cueOut.gain.setValueAtTime(Math.max(0.0001, songGain(Math.max(st.I, 0.6)) * 1.15), c.currentTime)
      const t0 = Math.max(st.next, c.currentTime + 0.03) + ((st.step % 2) ? P.stepSec : 0), e = P.stepSec * 2
      st.cueEnd = t0 + plan.duck * e
      bus.gain.setTargetAtTime(Math.max(0.0001, songGain(st.I) * st.duck * CUE_DUCK), Math.max(c.currentTime, t0 - 0.05), 0.05)
      let n = 0
      for (const q of plan.notes) {
        const inst = bank.insts[q.inst]
        if (!inst) continue
        if (inst.kind === 'drum') { const h = (inst.hits.x || [])[0], buf = h && bufFor(q.inst, h.f); if (buf && cueVoice(buf, 1, q.vel, t0 + q.at * e, 0, false)) n++; continue }
        // ближайший скачанный сэмпл инструмента (не дальше октавы)
        let best = null
        for (const s of inst.notes) if (bufFor(q.inst, s.f) && (!best || Math.abs(s.m - q.m) < Math.abs(best.m - q.m))) best = s
        if (!best || Math.abs(best.m - q.m) > 12) continue
        if (cueVoice(bufFor(q.inst, best.f), Math.pow(2, (q.m - best.m) / 12), q.vel, t0 + q.at * e, q.len * e, best.loop, inst)) n++
      }
      return n > 0
    }
    function cueVoice(buf, rate, vel, t, dur, loop, inst) {
      const src = c.createBufferSource(), g = c.createGain(), s0 = buf.__start || 0
      const amp = Math.pow(clamp(vel, 0.05, 1.2), 1.5), att = Math.max(0.004, num(inst && inst.att, 0.004)), rel = Math.max(0.05, num(inst && inst.rel, 0.15))
      src.buffer = buf
      src.playbackRate.setValueAtTime(rate, t)
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(amp, t + att)
      src.connect(g); g.connect(cueOut)
      if (loop) {
        src.loop = true; src.loopStart = s0 + loop[0]; src.loopEnd = s0 + loop[1]
        const off = Math.max(t + att + 0.01, t + dur)
        g.gain.setValueAtTime(amp, off)
        g.gain.setTargetAtTime(0.0001, off, rel / 3)
        src.start(t, s0); src.stop(off + rel * 1.6 + 0.05)
      } else src.start(t, s0)
      const v = { src, g }
      live.add(v)
      src.onended = () => { live.delete(v); try { g.disconnect() } catch (_) {} }
      return true
    }
    return {
      st, P, ready,
      gain: bus,
      echo: dlyIn,
      sd: P.stepSec,
      scheduleUntil(tEnd, dt) {
        st.I = st.I + clamp(st.target - st.I, -(dt || 0) * st.rate, (dt || 0) * st.rate)
        levels(c.currentTime, 0.15)
        if (!st.ready || st.failed || st.broken) return
        // первый такт чуть впереди часов (контекст мог только что проснуться с currentTime 0); отстали: догоняем
        if (!st.t0) { st.next = c.currentTime + 0.1; st.t0 = st.next }
        else if (st.next < c.currentTime) st.next = c.currentTime + 0.05
        while (st.next < tEnd) { stepAt(st.step, st.next); st.next += P.stepSec; st.step++ }
      },
      intensity(v, sec) { st.target = clamp(num(v, st.target), 0, 1); st.rate = 1 / Math.max(0.05, num(sec, 2)) },
      boundary() { const t = Math.max(st.next, c.currentTime + 0.03); return t + ((st.step % 2) ? P.stepSec : 0) },
      ducking(v, t) { st.duck = v; if (st.ready) bus.gain.setTargetAtTime(Math.max(0.0001, songGain(st.I) * v), t, 0.06) },
      stop(fade) {
        const t = c.currentTime, f = Math.max(0.02, num(fade, 0.4))
        bus.gain.cancelScheduledValues(t)
        bus.gain.setTargetAtTime(0.0001, t, f / 3)
        st.failed = true // больше ничего не ставить
        for (const v of live) { try { v.src.stop(t + f + 0.1) } catch (_) {} }
        setTimeout(() => { try { bus.disconnect() } catch (_) {} try { if (comp) comp.disconnect() } catch (_) {} }, Math.max(200, f * 2000 + 200))
      },
      root: () => P.key - 12,
      cue,
    }
  }

  G.sound._m2 = {
    make: makeSongV2,
    prefetch,
    check: (song) => check(song, null),
    checkWith: check,
    loadBank,
    base: BASE,
    _lib: { midiOf, nameOf, meterOf, parseNotes, parseDrums, prepare, barEvents, patternFor, timeline, trackLevel, pickSample, needFiles, check, SCALES, FIGHT, makeIR, CUES, cuePlan },
  }
})(typeof window !== 'undefined' ? window : this)
