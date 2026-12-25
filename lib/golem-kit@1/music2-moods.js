/*
 * music2-moods.js: песни музыки v2 на каждое настроение набора, по две: hyper adventure epic race horror
 * retro space medieval. Их играет Golem.flow({ music: 'epic' }) и Golem.sound.music.start({ mood }):
 * audio.js сам грузит этот файл и music2.js, песню из двух выбирает зерно игры (у каждой игры своя).
 * Пока сэмплы идут, а их нет дольше нескольких секунд или они не загрузились, звучит прежний синтез
 * настроения. Песню по имени: Golem.sound.music.start({ song: 'epic-2' }).
 *
 * Песня данными (формат music2.js): гармония по тактам, партии считаются из аккордов (бас, подклад,
 * перебор), мелодия и ударные написаны здесь, чужих тем нет. Только живые инструменты samples/bank.json,
 * без колокольчиков и звона (Дима 23.11: без «дзинь» в бою). Интенсивность от 0.75 («бой»): свои рисунки
 * ударных и баса, вступают дорожки с from (медь, спиккато, литавры), подклад с upto уходит.
 * Сравнение с прежним синтезом на слух: listen-music-moods.html.
 */
;(function (root) {
  'use strict'

  // ---------- аккорды и партии из них ----------

  const PC = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 }
  const NM = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
  const nm = (m) => NM[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1)
  const QUAL = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6] }
  function chordOf(sym) {
    const m = /^([A-G][#b]?)(m|dim)?$/.exec(sym)
    if (!m) throw new Error('music2-moods: chord ' + sym)
    return { pc: PC[m[1]], iv: QUAL[m[2] || ''] }
  }
  // Звуки аккорда в окне [lo, hi] (midi), снизу вверх.
  function tones(sym, lo, hi) {
    const c = chordOf(sym), out = []
    for (let m = lo; m <= hi; m++) if (c.iv.indexOf((((m - c.pc) % 12) + 12) % 12) >= 0) out.push(m)
    return out
  }
  // Корень аккорда, ближайший к center.
  function rootOf(sym, center) {
    const pc = chordOf(sym).pc
    let m = center - ((((center - pc) % 12) + 12) % 12)
    if (center - m > 6) m += 12
    return m
  }
  const updown = (t) => t.concat(t.slice(1, -1).reverse())
  // Ритм нотами по шагам: x нота, X громче, o тише, - тянуть, . пауза; ноты по кругу (число или аккорд массивом).
  function line(rhythm, notes) {
    let k = 0
    return rhythm.split('').map((ch) => {
      if (ch === '-' || ch === '.') return ch
      const m = notes[k++ % notes.length]
      return (Array.isArray(m) ? m.map(nm).join('+') : nm(m)) + (ch === 'X' ? '!' : ch === 'o' ? '?' : '')
    }).join(' ')
  }
  // Партии такта по аккорду.
  const hold = (lo, hi, len) => (c) => tones(c, lo, hi).slice(0, 3).map(nm).join('+') + ':' + len
  const low = (center, len) => (c) => nm(rootOf(c, center)) + ':' + len
  const arp = (r, lo, hi, up) => (c) => line(r, up ? tones(c, lo, hi) : updown(tones(c, lo, hi)))
  const bass = (r, center, pick) => (c) => line(r, pick(rootOf(c, center)))
  const stab = (r, lo, hi) => (c) => line(r, [tones(c, lo, hi).slice(0, 3)])
  const drone = (notes, len) => () => notes + ':' + len

  // Песня общей формы: вступление (аккорды I), тема A, середина B, перебивка K, тема ещё раз (A2), кода (O или I).
  // parts: дорожка → { calm(аккорд), fight(аккорд), skip: ['intro', 'brk', ...] }; calm звучит всегда, fight
  // перекрывает его в бою; mel: строки мелодии на дорожки lead (A, B, A2, O); drums: рисунки calm, fight,
  // intro, introF, brk, brkF, fill, crash, rise (подъём перед перебивкой).
  function build(o) {
    const prog = Object.assign({ O: o.prog.I }, o.prog), D = o.drums || {}, lead = o.lead || ['lead']
    const patterns = {}
    const put = (name, lines) => { patterns[name] = lines; return name }
    function parts(key, where) {
      const calm = [], fight = []
      for (const t in o.parts) {
        const p = o.parts[t]
        if (p.skip && p.skip.indexOf(where) >= 0) continue
        if (p.calm) calm.push(put(t + key, { [t]: prog[key].map(p.calm).join(' | ') }))
        if (p.fight) fight.push(put(t + key + 'F', { [t]: prog[key].map(p.fight).join(' | ') }))
      }
      return { calm, fight }
    }
    const mel = (k, text) => { if (!text) return []; const lines = {}; for (const t of lead) lines[t] = text; return [put('mel' + k, lines)] }
    const dr = (k) => (D[k] ? [put('dr' + k, D[k])] : [])
    const fill = dr('fill'), crash = dr('crash'), rise = D.rise ? dr('rise') : fill
    const sections = {}
    const add = (name, key, x) => {
      const p = parts(key, name)
      sections[name] = { bars: prog[key].length, play: p.calm.concat(x.play || []), fight: p.fight.concat(x.fight || []), start: x.start || [], end: x.end || [] }
    }
    add('intro', 'I', { play: dr('intro'), fight: dr('introF'), end: fill })
    add('A', 'A', { play: mel('A', o.mel.A).concat(dr('calm')), fight: dr('fight'), start: crash, end: fill })
    add('B', 'B', { play: mel('B', o.mel.B).concat(dr('calm')), fight: dr('fight'), start: crash, end: rise })
    if (prog.K) add('brk', 'K', { play: dr('brk'), fight: dr('brkF'), end: fill })
    add('A2', 'A', { play: mel('A2', o.mel.A2 || o.mel.A).concat(dr('calm')), fight: dr('fight'), start: crash, end: fill })
    add('out', 'O', { play: mel('O', o.mel.O).concat(dr('calm')), fight: dr('fight'), end: fill })
    const form = o.form || ['intro', 'A', 'B'].concat(prog.K ? ['brk'] : [], ['A2', 'out'])
    const song = { title: o.title, mood: o.mood, bpm: o.bpm, meter: o.meter || '4/4', key: o.key, scale: o.scale, tracks: o.tracks, patterns, sections, form, loop: 'A' }
    for (const k of ['extra', 'swing', 'room', 'wet', 'gain', 'delay']) if (o[k] !== undefined) song[k] = o[k]
    return song
  }

  // Ударные, общие для песен на 4/4.
  const CRASH = { crash: 'X...............' }
  const RISE = { riser: 'x...............|................' }

  // ---------- hyper: бодрое ----------

  // Neon Sprint: ре мажор 126, бочка 808 «четыре в пол» в бою, бас 808 октавами, скрипки спиккато перебором,
  // мелодию ведёт пиццикато (щипок вместо синтезного «плака»), в бою её удваивает труба.
  const hyper1 = build({
    title: 'Neon Sprint', mood: 'hyper', bpm: 126, key: 'D', scale: 'major', room: 1.3, gain: 2,
    tracks: {
      drum: { inst: 'kick808', vol: 0, pump: true, rev: 0.03 },
      clap: { inst: 'clap', vol: -4, rev: 0.3 },
      hat: { inst: 'hat', vol: -10, pan: 0.15, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -12, pan: -0.15, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3, pan: 0.2 },
      riser: { inst: 'riser', vol: -10, rev: 0.3 },
      bass: { inst: 'bass808', vol: -2, duck: 0.3, glide: 0.06 },
      pad: { inst: 'cellos', vol: -15, rev: 0.45, upto: 0.75 },
      vln: { inst: 'violins', vol: -9, pan: -0.25, rev: 0.25, duck: 0.15 },
      lead: { inst: 'pizz', vol: 0, pan: 0.12, rev: 0.25, dly: 0.12 },
      lead2: { inst: 'trumpet', vol: -4, rev: 0.35, pan: -0.05, from: 0.7 },
    },
    prog: { I: ['D', 'A', 'Bm', 'G'], A: ['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G'], B: ['G', 'A', 'F#m', 'Bm', 'G', 'A', 'Bm', 'A'], K: ['Bm', 'G', 'D', 'A'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'A4:3 D5:3 F#5:2 A5:4 F#5:4 | E5:3 C#5:3 E5:2 A5:6 E5:2 | F#5:3 D5:3 F#5:2 B5:4 F#5:2 D5:2 | G5:4 F#5:2 E5:2 D5:4 B4:4 | A4:3 D5:3 F#5:2 A5:4 F#5:4 | E5:3 C#5:3 E5:2 A5:6 B5:2 | B5:4 A5:2 F#5:2 D5:4 F#5:4 | G5:2 F#5:2 E5:2 D5:2 B4:4 D5:4',
      B: 'D5:6 B4:2 D5:4 G5:4 | E5:6 C#5:2 E5:4 A5:4 | F#5:6 C#5:2 F#5:4 A5:4 | B5:8 A5:4 F#5:4 | G5:6 F#5:2 G5:4 B5:4 | A5:6 G5:2 A5:4 C#6:4 | D6:6 C#6:2 B5:4 F#5:4 | C#5:4 E5:4 A5:8',
      O: 'D5:16 | C#5:16 | D5:8 F#5:8 | D5:16',
    },
    parts: {
      pad: { calm: hold(50, 62, 16) },
      bass: { calm: bass('x-----x-x---x-x-', 36, (x) => [x, x, x, x + 12, x]), fight: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x, x + 12]), skip: ['intro'] },
      vln: { calm: arp('x-x-x-x-x-x-x-x-', 62, 79), fight: arp('xxxxxxxxxxxxxxxx', 62, 79) },
    },
    drums: {
      calm: { drum: 'X.......X..x....|X.......X..x..x.', clap: '....X.......X...|....X.......X...', hat: '..x...x...x...x.|..x...x...x.x.x.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X.x.', clap: '....X.......X...|....X.......X..x', hat: 'x.xxx.xxx.xxx.xx|x.xxx.xxx.xxxxxx', ohat: '..x...x...x...x.|..x...x...x...x.' },
      intro: { hat: '..o...o...o...o.' },
      introF: { drum: 'X...X...X...X...', hat: '..x...x...x...x.' },
      brk: { drum: 'X...............', clap: '................', hat: '....o.......o...' },
      fill: { drum: 'X...X...X.X.X.X.', clap: '....X...X.X.XXXX', hat: 'x.x.x.x.rrrrrrrr' },
      crash: CRASH, rise: RISE,
    },
  })

  // Brass Rally: фа мажор 132, медный поп: труба ведёт, клавесин на слабые доли (скенк), контрабас
  // пиццикато ходит по квинтам, малый барабан на 2 и 4; в бою валторны ударами, скрипки и бубен.
  const hyper2 = build({
    title: 'Brass Rally', mood: 'hyper', bpm: 132, key: 'F', scale: 'major', room: 1.2, gain: 1.3,
    tracks: {
      drum: { inst: 'kick808', vol: -1, pump: true, rev: 0.03 },
      snare: { inst: 'snare', vol: -5, rev: 0.25 },
      hat: { inst: 'hat', vol: -10, pan: 0.15, rev: 0.05 },
      tamb: { inst: 'tamb', vol: -11, pan: 0.25, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3, pan: -0.2 },
      bass: { inst: 'bassPizz', vol: -2, rev: 0.15 },
      skank: { inst: 'harpsichord', vol: -9, pan: -0.2, rev: 0.2 },
      stab: { inst: 'horn', vol: -8, rev: 0.3, pan: 0.15, from: 0.7 },
      vln: { inst: 'violins', vol: -10, pan: 0.25, rev: 0.25, from: 0.7 },
      lead: { inst: 'trumpet', vol: 0, rev: 0.35 },
    },
    prog: { I: ['F', 'Dm', 'Bb', 'C'], A: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C'], B: ['Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'F', 'C'], K: ['Dm', 'Bb', 'F', 'C'] },
    mel: {
      A: 'C5:2 F5:2 A5:3 G5:1 A5:4 C6:4 | D6:2 C6:2 A5:3 F5:1 D5:4 .:2 F5:2 | D5:2 F5:2 Bb5:3 A5:1 Bb5:4 D6:4 | C6:3 Bb5:1 A5:2 G5:2 E5:4 G5:4 | C5:2 F5:2 A5:3 G5:1 A5:4 C6:4 | D6:2 C6:2 A5:3 F5:1 D5:4 .:2 F5:2 | D6:2 C6:2 Bb5:3 A5:1 F5:4 Bb5:4 | G5:2 A5:2 G5:2 E5:2 C5:8',
      B: 'F5:6 D5:2 F5:4 Bb5:4 | G5:6 E5:2 G5:4 C6:4 | A5:6 E5:2 A5:4 C6:4 | D6:8 C6:4 A5:4 | Bb5:6 A5:2 Bb5:4 D6:4 | C6:6 Bb5:2 G5:4 E5:4 | F5:4 A5:4 C6:4 A5:4 | G5:8 E5:4 C5:4',
      O: 'A5:8 C6:8 | D6:8 A5:8 | Bb5:8 F5:8 | G5:8 E5:8',
    },
    parts: {
      bass: { calm: bass('x-------x---x---', 38, (x) => [x, x + 7, x]), fight: bass('x---x---x---x---', 38, (x) => [x, x + 7, x + 12, x + 7]) },
      skank: { calm: stab('..x...x...x...x.', 60, 72), fight: stab('..x...x.x.x...x.', 60, 72) },
      stab: { fight: stab('X.....x.....x...', 53, 65), skip: ['intro', 'brk'] },
      vln: { fight: arp('x-x-x-x-x-x-x-x-', 65, 81, true), skip: ['intro'] },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X..x....', snare: '....X.......X...|....X.......X...', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.' },
      fight: { drum: 'X..x..x.X..x..x.|X..x..x.X..x.x..', snare: '....X..o....X...|....X..o....X.oo', hat: 'xxxxxxxxxxxxxxxx|xxxxxxxxxxxxxxxx', tamb: '..x...x...x...x.|..x...x...x...x.' },
      intro: { drum: 'X.......X.......', hat: 'x.x.x.x.x.x.x.x.' },
      introF: { snare: '....X.......X...' },
      brk: { drum: 'X.......X.......', snare: '................', hat: 'x...x...x...x...' },
      fill: { drum: 'X...X...X...X...', snare: 'x.x.X.x.rrrrRRRR', hat: 'x.x.x.x.........' },
      crash: CRASH,
    },
  })

  // ---------- adventure: путешествие ----------

  // Open Road: соль мажор 100 с покачиванием, блок-флейта ведёт, арфа перебором (вместо лютни), подклад
  // виолончелей, контрабас; в бою валторна октавой ниже, пиццикато, литавры, малый барабан.
  const adventure1 = build({
    title: 'Open Road', mood: 'adventure', bpm: 100, key: 'G', scale: 'major', swing: 0.08, room: 1.8, gain: 3,
    tracks: {
      drum: { inst: 'frame', vol: -5, rev: 0.2 },
      tamb: { inst: 'tamb', vol: -12, pan: 0.25, rev: 0.15 },
      snare: { inst: 'snare', vol: -9, rev: 0.25, from: 0.7 },
      crash: { inst: 'cymbal', vol: -14, rev: 0.4, from: 0.6 },
      timp: { inst: 'timpani', vol: -7, rev: 0.35, from: 0.7 },
      bass: { inst: 'bassPizz', vol: -4, rev: 0.2 },
      pad: { inst: 'cellos', vol: -15, rev: 0.4, upto: 0.75 },
      harp: { inst: 'harp', vol: -6, pan: -0.25, rev: 0.4 },
      pizz: { inst: 'pizz', vol: -8, pan: 0.25, rev: 0.3, from: 0.7 },
      lead: { inst: 'recorder', vol: 1, rev: 0.35 },
      lead2: { inst: 'horn', vol: -4, rev: 0.4, oct: -1, from: 0.7 },
    },
    prog: { I: ['G', 'Em', 'C', 'D'], A: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D'], B: ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'D'], K: ['C', 'D', 'Em', 'D'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'D5:4 G5:4 B5:6 A5:2 | A5:6 F#5:2 D5:4 F#5:4 | G5:4 E5:4 B5:6 A5:2 | G5:6 E5:2 C5:8 | D5:4 G5:4 B5:4 D6:4 | D6:2 C6:2 A5:4 F#5:4 A5:4 | G5:4 E5:4 G5:4 C6:4 | A5:2 B5:2 A5:4 F#5:4 D5:4',
      B: 'B4:4 E5:4 G5:6 F#5:2 | E5:4 C5:4 E5:4 G5:4 | D5:6 B4:2 D5:4 G5:4 | F#5:8 A5:8 | G5:4 B5:4 E6:6 D6:2 | C6:4 G5:4 E5:4 G5:4 | A5:4 C6:4 E6:4 C6:4 | D6:6 C6:2 A5:4 F#5:4',
      O: 'B5:8 G5:8 | G5:8 E5:8 | E5:8 C5:8 | D5:8 F#5:8',
    },
    parts: {
      pad: { calm: hold(50, 64, 16) },
      bass: { calm: bass('x-------x-------', 38, (x) => [x, x + 7]), fight: bass('x---x---x---x---', 38, (x) => [x, x + 7, x + 12, x + 7]) },
      harp: { calm: arp('x-x-x-x-x-x-x-x-', 55, 74) },
      pizz: { fight: arp('x-x-x-x-x-x-x-x-', 62, 79, true), skip: ['intro'] },
      timp: { fight: bass('x-------x-------', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X.....x.X.......|X.....x.X...x...', tamb: '....x.......x...|....x.......x.x.' },
      fight: { drum: 'X..x..x.X..x..x.|X..x..x.X.x.x.x.', tamb: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.', snare: '....X.......X...|....X.......X.xx' },
      intro: { drum: 'x...............' },
      introF: { drum: 'X.......X.......' },
      brk: { drum: 'X.......x.......', tamb: '................' },
      fill: { drum: 'X..x..x.X.x.x.xx', snare: '........x.x.rrRR', tamb: 'x.x.x.x.xxxxxxxx' },
      crash: CRASH,
    },
  })

  // Lantern Trail: фа мажор, 6/8, неспешно; скрипка соло поёт, арфа перебором, рамочный барабан;
  // в бою валторна октавой ниже, пиццикато, большой барабан и литавры.
  const adventure2 = build({
    title: 'Lantern Trail', mood: 'adventure', bpm: 64, meter: '6/8', key: 'F', scale: 'major', room: 2.2, gain: 3.5,
    tracks: {
      drum: { inst: 'frame', vol: -6, rev: 0.25 },
      frHi: { inst: 'frameHi', vol: -11, pan: 0.2, rev: 0.2, from: 0.6 },
      bd: { inst: 'bdrum', vol: -7, rev: 0.4, from: 0.7 },
      timp: { inst: 'timpani', vol: -8, rev: 0.4, from: 0.7 },
      bass: { inst: 'bassPizz', vol: -5, rev: 0.25 },
      pad: { inst: 'cellos', vol: -14, rev: 0.45, upto: 0.75 },
      harp: { inst: 'harp', vol: -6, pan: 0.25, rev: 0.45 },
      pizz: { inst: 'pizz', vol: -9, pan: -0.25, rev: 0.3, from: 0.7 },
      lead: { inst: 'violin', vol: -1, rev: 0.42 },
      lead2: { inst: 'horn', vol: -5, oct: -1, rev: 0.45, from: 0.7 },
    },
    prog: { I: ['F', 'C', 'Dm', 'Bb'], A: ['F', 'C', 'Dm', 'Bb', 'F', 'Bb', 'C', 'C'], B: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'C'], K: ['Bb', 'C', 'Dm', 'C'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'C5:6 F5:4 G5:2 | E5:4 D5:2 C5:6 | D5:4 E5:2 F5:4 A5:2 | Bb5:6 F5:4 D5:2 | C5:6 F5:4 A5:2 | D6:4 C6:2 Bb5:6 | C6:4 Bb5:2 G5:4 E5:2 | E5:6 C5:6',
      B: 'A5:6 F5:4 D5:2 | D5:4 F5:2 Bb5:6 | A5:4 G5:2 F5:4 C5:2 | E5:6 G5:6 | F5:4 A5:2 D6:6 | D6:4 C6:2 Bb5:4 F5:2 | G5:4 A5:2 Bb5:4 D6:2 | C6:6 E5:6',
      O: 'A5:12 | G5:12 | F5:12 | F5:6 D5:6',
    },
    parts: {
      pad: { calm: hold(50, 64, 12) },
      bass: { calm: bass('x-----x-----', 38, (x) => [x, x + 7]), fight: bass('x---x-x---x-', 38, (x) => [x, x, x + 7, x + 7]) },
      harp: { calm: arp('x-x-x-x-x-x-', 53, 72) },
      pizz: { fight: arp('x-x-x-x-x-x-', 60, 77, true), skip: ['intro'] },
      timp: { fight: bass('x-----x-----', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X.....x.....|X.....x..x..' },
      fight: { drum: 'X..x..X..x..|X..x..X..xxx', frHi: '..x..x..x..x|..x..x..x..x', bd: 'X.....X.....|X.....X.....' },
      intro: { drum: 'x...........' },
      introF: { drum: 'X.....x.....' },
      brk: { drum: 'X...........' },
      fill: { drum: 'X..x..XxXxXx', frHi: 'xxxxxxrrrrrr' },
    },
  })

  // ---------- epic: босс, подвиг ----------

  // Iron Oath: ре минор 132, тема у валторн, хор, виолончели «галопом», скрипки спиккато, литавры и
  // большой барабан; в бою труба в унисон, малый барабан, литавры чаще.
  const epic1 = build({
    title: 'Iron Oath', mood: 'epic', bpm: 132, key: 'D', scale: 'minor', extra: ['C#'], room: 2.2, gain: 0,
    tracks: {
      drum: { inst: 'bdrum', vol: -4, rev: 0.4 },
      timp: { inst: 'timpani', vol: -6, rev: 0.4 },
      snare: { inst: 'snare', vol: -8, rev: 0.3, pan: 0.12, from: 0.65 },
      crash: { inst: 'cymbal', vol: -11, rev: 0.45, pan: -0.2 },
      bass: { inst: 'cellos', vol: -9, rev: 0.35 },
      spic: { inst: 'celloSpic', vol: -6, rev: 0.25, pan: 0.15 },
      vln: { inst: 'violins', vol: -8, rev: 0.3, pan: -0.25 },
      choir: { inst: 'choir', vol: -8, rev: 0.55 },
      lead: { inst: 'horn', vol: 3, rev: 0.45 },
      lead2: { inst: 'trumpet', vol: -3, rev: 0.45, pan: -0.1, from: 0.7 },
    },
    prog: { I: ['Dm', 'Dm', 'Bb', 'C'], A: ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'Gm', 'A'], B: ['Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'Gm', 'A'], K: ['Dm', 'Bb', 'Gm', 'A'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'D4:4 A4:6 G4:2 F4:4 | F4:4 D4:4 Bb4:8 | A4:4 C5:6 Bb4:2 A4:4 | G4:8 E4:4 C4:4 | D4:4 A4:6 Bb4:2 A4:4 | D5:6 C5:2 Bb4:4 F4:4 | G4:4 Bb4:4 D5:4 C5:2 Bb4:2 | A4:8 C#5:4 E5:4',
      B: 'F4:6 Bb4:2 D5:8 | C5:6 A4:2 F4:8 | E4:6 G4:2 C5:8 | D5:8 A4:8 | Bb4:4 D5:4 F5:6 E5:2 | F5:4 C5:4 A4:8 | G4:4 Bb4:4 D5:4 G5:4 | E5:8 C#5:4 A4:4',
      O: 'D5:16 | A4:16 | Bb4:8 D5:8 | C5:8 E5:8',
    },
    parts: {
      bass: { calm: low(40, 16), fight: bass('x-------x-------', 40, (x) => [x]) },
      spic: { calm: bass('x-x-x-x-x-x-x-x-', 45, (x) => [x, x, x + 7, x]), fight: bass('x-xxx-xxx-xxx-xx', 45, (x) => [x]) },
      vln: { calm: arp('x-x-x-x-x-x-x-x-', 62, 77), fight: arp('xxxxxxxxxxxxxxxx', 62, 77) },
      choir: { calm: hold(50, 64, 16) },
      timp: { calm: bass('x-------x-------', 47, (x) => [x]), fight: bass('x---x---x-x-x---', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X...x...' },
      fight: { drum: 'X..x..x.X..x..x.|X..x..x.X.x.x.x.', snare: '....X.......X...|....X.......X.rr' },
      intro: { drum: 'X...............' },
      introF: { drum: 'X.......X.......', snare: '............rrrr' },
      brk: { drum: 'X...............', snare: '................' },
      brkF: { snare: 'x.x.x.x.x.x.x.x.' },
      fill: { drum: 'X...X...X.X.XXXX', snare: '....x...rrrrRRRR' },
      crash: CRASH,
    },
  })

  // Last Stand: ми минор 92 вполовину, тяжело: хор, низкие виолончели, валторны, большой барабан, литавры,
  // рамочный барабан как тайко; перед перебивкой подъём шума.
  const epic2 = build({
    title: 'Last Stand', mood: 'epic', bpm: 92, key: 'E', scale: 'minor', extra: ['D#'], room: 2.6, gain: -0.3,
    tracks: {
      drum: { inst: 'bdrum', vol: -3, rev: 0.45 },
      timp: { inst: 'timpani', vol: -5, rev: 0.45 },
      frame: { inst: 'frame', vol: -8, rev: 0.35, pan: 0.15, from: 0.6 },
      snare: { inst: 'snare', vol: -9, rev: 0.35, from: 0.7 },
      crash: { inst: 'cymbal', vol: -10, rev: 0.5 },
      riser: { inst: 'riser', vol: -9, rev: 0.4 },
      bass: { inst: 'cellos', vol: -8, rev: 0.4 },
      vln: { inst: 'violins', vol: -9, rev: 0.35, pan: -0.2 },
      choir: { inst: 'choir', vol: -6, rev: 0.6 },
      lead: { inst: 'horn', vol: 3, rev: 0.5 },
      lead2: { inst: 'trumpet', vol: -3, rev: 0.5, pan: 0.1, from: 0.7 },
    },
    prog: { I: ['Em', 'C'], A: ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'B'], B: ['C', 'G', 'D', 'Em', 'C', 'G', 'Am', 'B'], K: ['Em', 'B'], O: ['Em', 'C', 'Am', 'Em'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'E4:8 G4:4 B4:4 | C5:8 B4:4 G4:4 | D5:8 B4:4 G4:4 | A4:8 F#4:8 | E4:4 G4:4 B4:4 E5:4 | E5:8 C5:4 G4:4 | A4:4 C5:4 E5:4 C5:4 | B4:8 D#5:4 F#5:4',
      B: 'G4:6 C5:2 E5:8 | D5:6 B4:2 G4:8 | F#4:6 A4:2 D5:8 | E5:8 B4:8 | C5:4 E5:4 G5:8 | B4:4 D5:4 G5:8 | A4:4 C5:4 E5:8 | F#5:4 D#5:4 B4:8',
      O: 'E5:16 | G5:8 E5:8 | E5:8 C5:8 | B4:16',
    },
    parts: {
      bass: { calm: low(40, 16), fight: bass('x-------x-------', 40, (x) => [x]) },
      choir: { calm: hold(52, 64, 16) },
      vln: { calm: arp('x-x-x-x-x-x-x-x-', 64, 79), fight: arp('xxxxxxxxxxxxxxxx', 64, 79) },
      timp: { calm: bass('x---------------', 47, (x) => [x]), fight: bass('x-x-x-x-x-x-x-x-', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X.........x.....|X.........x..x..' },
      fight: { drum: 'X..x..x...x..x..|X..x..x...x.x.x.', frame: '..x...x...x...x.|..x...x...x.xxxx', snare: '........X.......|........X.....rr' },
      intro: { drum: 'X...............' },
      introF: { drum: 'X.......X.......' },
      brk: { drum: 'X...............' },
      fill: { drum: 'X..x..x.X.x.XXXX', snare: '........rrrrRRRR', frame: 'x.x.x.x.xxxxxxxx' },
      crash: CRASH, rise: RISE,
    },
  })

  // ---------- race: гонка, погоня ----------

  // Redline: ля минор 150, гонит: бочка 808 на каждую долю, бас 808 восьмыми, скрипки спиккато
  // шестнадцатыми, труба с повторяющимся мотивом; в бою открытые хэты, виолончели и валторна.
  const race1 = build({
    title: 'Redline', mood: 'race', bpm: 150, key: 'A', scale: 'minor', extra: ['G#'], room: 1.2, gain: 0.3,
    tracks: {
      drum: { inst: 'kick808', vol: 0, pump: true, rev: 0.03 },
      clap: { inst: 'clap', vol: -4, rev: 0.25 },
      snare: { inst: 'snare', vol: -8, rev: 0.25, from: 0.6 },
      hat: { inst: 'hat', vol: -10, pan: 0.15, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -12, pan: -0.15, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3 },
      riser: { inst: 'riser', vol: -9, rev: 0.3 },
      bass: { inst: 'bass808', vol: -2, duck: 0.3, glide: 0.05 },
      vln: { inst: 'violins', vol: -8, pan: -0.25, rev: 0.25, duck: 0.15 },
      spic: { inst: 'celloSpic', vol: -7, pan: 0.2, rev: 0.2, from: 0.7 },
      pad: { inst: 'cellos', vol: -15, rev: 0.4, upto: 0.75 },
      lead: { inst: 'trumpet', vol: -1, rev: 0.35 },
      lead2: { inst: 'horn', vol: -6, oct: -1, rev: 0.4, from: 0.7 },
    },
    prog: { I: ['Am', 'F', 'C', 'G'], A: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'], B: ['F', 'G', 'Em', 'Am', 'F', 'G', 'Am', 'E'], K: ['Am', 'F', 'C', 'G'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'A4:3 A4:3 C5:2 E5:4 C5:2 A4:2 | A4:3 A4:3 C5:2 F5:4 C5:2 A4:2 | G4:3 G4:3 C5:2 E5:4 G5:4 | D5:6 B4:2 G4:4 B4:4 | E5:3 E5:3 A5:2 C6:4 A5:2 E5:2 | F5:3 F5:3 A5:2 C6:4 A5:2 F5:2 | E5:3 E5:3 G5:2 C6:4 G5:4 | B5:4 A5:2 G5:2 D5:8',
      B: 'C5:8 A4:4 C5:4 | D5:8 B4:4 D5:4 | E5:8 G5:4 B5:4 | A5:12 E5:4 | F5:8 A5:4 C6:4 | G5:8 B5:4 D6:4 | C6:8 A5:4 E5:4 | E5:4 G#5:4 B5:8',
      O: 'A5:16 | A5:8 F5:8 | G5:8 E5:8 | D5:8 B4:8',
    },
    parts: {
      bass: { calm: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x]), fight: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x, x + 12]), skip: ['intro'] },
      vln: { calm: (c) => { const r = rootOf(c, 64); return line('xxxxxxxxxxxxxxxx', [r, r + 12, r + 7, r + 12]) }, fight: arp('xxxxxxxxxxxxxxxx', 64, 81) },
      spic: { fight: bass('x-x-x-x-x-x-x-x-', 45, (x) => [x]) },
      pad: { calm: hold(52, 64, 16) },
    },
    drums: {
      calm: { drum: 'X...X...X...X...|X...X...X...X...', clap: '....X.......X...|....X.......X...', hat: '..x...x...x...x.|..x...x...x...x.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X.x.', clap: '....X.......X...|....X.......X...', snare: '..............x.|............x.xx', hat: 'xxxxxxxxxxxxxxxx|xxxxxxxxxxxxxxxx', ohat: '..x...x...x...x.|..x...x...x...x.' },
      intro: { hat: 'x.x.x.x.x.x.x.x.' },
      introF: { drum: 'X...X...X...X...' },
      brk: { drum: 'X...............', clap: '................', hat: '..x...x...x...x.' },
      fill: { drum: 'X...X...X.X.X.X.', clap: '....X...X...XXXX', snare: '........rrrrRRRR', hat: 'x.x.x.x.x.x.x.x.' },
      crash: CRASH, rise: RISE,
    },
    form: ['intro', 'A', 'B', 'brk', 'A2', 'B', 'out'],
  })

  // Night Highway: си минор 144, ломаный бит (бочка 808 и малый барабан), бас 808 со скольжением,
  // пиццикато шестнадцатыми, скрипка соло ведёт октавой выше; в бою валторна и виолончели спиккато.
  const race2 = build({
    title: 'Night Highway', mood: 'race', bpm: 144, key: 'B', scale: 'minor', extra: ['A#'], room: 1.4, gain: 2,
    tracks: {
      drum: { inst: 'kick808', vol: -1, pump: true, rev: 0.03 },
      snare: { inst: 'snare', vol: -4, rev: 0.2, pan: 0.08 },
      hat: { inst: 'hat', vol: -10, pan: 0.12, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -12, pan: -0.15, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3 },
      riser: { inst: 'riser', vol: -9, rev: 0.3 },
      bass: { inst: 'bass808', vol: -2, duck: 0.3, glide: 0.09 },
      pizz: { inst: 'pizz', vol: -8, pan: -0.25, rev: 0.25, duck: 0.2 },
      spic: { inst: 'celloSpic', vol: -8, pan: 0.2, rev: 0.2, from: 0.7 },
      choir: { inst: 'choir', vol: -12, rev: 0.5, upto: 0.75 },
      lead: { inst: 'violin', vol: -2, oct: 1, rev: 0.4 },
      lead2: { inst: 'horn', vol: -5, rev: 0.45, from: 0.7 },
    },
    prog: { I: ['Bm', 'G', 'D', 'A'], A: ['Bm', 'G', 'D', 'A', 'Bm', 'G', 'D', 'A'], B: ['Em', 'G', 'D', 'A', 'Em', 'G', 'F#m', 'F#'], K: ['Bm', 'G', 'Em', 'F#'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'F#4:8 B4:4 D5:4 | D5:8 B4:4 G4:4 | A4:8 F#4:4 A4:4 | C#5:8 E5:8 | B4:4 D5:4 F#5:8 | G5:8 D5:4 B4:4 | A4:4 D5:4 F#5:8 | E5:8 C#5:4 A4:4',
      B: 'G4:8 B4:4 E5:4 | D5:8 B4:8 | F#5:8 D5:4 A4:4 | E5:12 C#5:4 | B4:4 E5:4 G5:8 | B4:4 D5:4 G5:8 | A4:4 C#5:4 F#5:8 | F#5:8 A#4:4 C#5:4',
      O: 'B4:16 | B4:8 D5:8 | A4:16 | C#5:8 E5:8',
    },
    parts: {
      bass: { calm: bass('x-----x-x-------', 36, (x) => [x, x, x + 12]), fight: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x, x, x + 12, x]), skip: ['intro'] },
      pizz: { calm: arp('x-x-x-x-x-x-x-x-', 59, 78, true), fight: arp('xxxxxxxxxxxxxxxx', 59, 78) },
      spic: { fight: bass('x-x-x-x-x-x-x-x-', 47, (x) => [x, x + 7]) },
      choir: { calm: hold(50, 62, 16) },
    },
    drums: {
      calm: { drum: 'X.........X.....|X.........X..x..', snare: '....X.......X...|....X.......X...', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.' },
      fight: { drum: 'X.x.......X.x...|X.x.......X..xx.', snare: '....X..o.o..X...|....X..o.o..X.oo', hat: 'xxxxxxxxxxxxxxxx|xxxxxxxxxxxxxxxx', ohat: '..x.......x.....|..x.......x.....' },
      intro: { hat: 'x.x.x.x.x.x.x.x.' },
      introF: { drum: 'X.........X.....', snare: '....X.......X...' },
      brk: { drum: 'X...............', snare: '................', hat: 'x...x...x...x...' },
      fill: { drum: 'X.x.....X.x.X.X.', snare: '....X...rrrrRRRR', hat: 'x.x.x.x.xxxxxxxx' },
      crash: CRASH, rise: RISE,
    },
  })

  // Спокойнее и тише для гонок (Дима 28.11.2026: «музыка сильно громкая и неприятная»): варианты 3 и 4 настроения
  // race. По умолчанию не играют (PICK race остаётся 2): только явно { mood: 'race', variant: 3 } или 'race-3'.
  // Сравнение с прежней на слух: listen-race-music.html; в движке гонки выключатель GOLEM_RACE_MUSIC (genre-behind.js).

  // Coast Road: ре мажор 116, мягкий бит (бочка на 1 и 3, лёгкий малый на 2 и 4), тёплый бас щипком, пиццикато
  // перебором, подклад виолончелей; мелодию ведёт арфа с эхом, в бою её удваивают скрипки группой, бит прямой.
  const race3 = build({
    title: 'Coast Road', mood: 'race', bpm: 116, key: 'D', scale: 'major', room: 1.6, gain: -3,
    tracks: {
      drum: { inst: 'kick808', vol: -6, pump: true, rev: 0.05 },
      snare: { inst: 'snare', vol: -13, rev: 0.3 },
      hat: { inst: 'hat', vol: -16, pan: 0.15, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -17, pan: -0.15, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -17, rev: 0.3 },
      riser: { inst: 'riser', vol: -15, rev: 0.3 },
      bass: { inst: 'bassPizz', vol: -5, duck: 0.2 },
      pizz: { inst: 'pizz', vol: -12, pan: -0.2, rev: 0.25, dly: 0.15 },
      pad: { inst: 'cellos', vol: -15, rev: 0.45 },
      lead: { inst: 'harp', vol: -3, pan: 0.1, rev: 0.35, dly: 0.12 },
      lead2: { inst: 'violins', vol: -12, rev: 0.4, from: 0.7 },
    },
    prog: { I: ['D', 'A', 'Bm', 'G'], A: ['D', 'A', 'Bm', 'G', 'D', 'A', 'G', 'A'], B: ['G', 'A', 'F#m', 'Bm', 'G', 'A', 'Bm', 'A'], K: ['Bm', 'G', 'D', 'A'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'F#4:4 A4:4 D5:6 C#5:2 | E5:8 C#5:4 A4:4 | D5:4 F#5:4 B5:6 A5:2 | G5:8 F#5:4 D5:4 | F#4:4 A4:4 D5:6 E5:2 | F#5:8 E5:4 C#5:4 | D5:4 B4:4 G4:8 | A4:8 C#5:4 E5:4',
      B: 'B4:6 D5:2 G5:8 | A5:6 G5:2 F#5:4 E5:4 | F#5:6 E5:2 C#5:8 | D5:4 F#5:4 B5:8 | B5:6 A5:2 G5:4 D5:4 | E5:6 F#5:2 A5:8 | F#5:4 D5:4 B4:8 | C#5:4 E5:4 A5:8',
      O: 'D5:16 | C#5:16 | D5:8 F#5:8 | D5:16',
    },
    parts: {
      bass: { calm: bass('x-------x---x---', 38, (x) => [x, x, x + 7]), fight: bass('x---x---x---x-x-', 38, (x) => [x, x + 12]), skip: ['intro'] },
      pizz: { calm: arp('x-x-x-x-x-x-x-x-', 62, 79, true), fight: arp('x-xxx-xxx-xxx-xx', 62, 79) },
      pad: { calm: hold(50, 62, 16) },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X..x....', snare: '....x.......x...|....x.......x...', hat: '..o...o...o...o.|..o...o...o...o.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X.x.', snare: '....X.......X...|....X.......X..x', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.', ohat: '......x.......x.|......x.......x.' },
      intro: { hat: '..o...o...o...o.' },
      introF: { drum: 'X.......X.......' },
      brk: { drum: 'X...............', snare: '................', hat: '....o.......o...' },
      fill: { drum: 'X...X...X.X.X.X.', snare: '....x...x.x.xxxx', hat: 'x.x.x.x.x.x.x.x.' },
      crash: CRASH, rise: RISE,
    },
  })

  // Neon Drift: ля минор 104, ночной синтвейв живыми инструментами: бочка 808 с хлопком на 2 и 4, бас 808
  // восьмыми через октаву, пиццикато арпеджио с эхом, хор подкладкой; тему ведёт валторна мягко, в бою скрипки.
  const race4 = build({
    title: 'Neon Drift', mood: 'race', bpm: 104, key: 'A', scale: 'minor', extra: ['G#'], room: 1.8, gain: -3,
    tracks: {
      drum: { inst: 'kick808', vol: -4, pump: true, rev: 0.04 },
      clap: { inst: 'clap', vol: -10, rev: 0.4 },
      hat: { inst: 'hat', vol: -15, pan: 0.12, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -16, pan: -0.15, rev: 0.1, from: 0.7 },
      crash: { inst: 'cymbal', vol: -16, rev: 0.35 },
      riser: { inst: 'riser', vol: -14, rev: 0.35 },
      bass: { inst: 'bass808', vol: -5, duck: 0.25, glide: 0.04 },
      pizz: { inst: 'pizz', vol: -12, pan: 0.2, rev: 0.3, dly: 0.2 },
      pad: { inst: 'choir', vol: -14, rev: 0.6 },
      lead: { inst: 'horn', vol: -6, rev: 0.5, dly: 0.12 },
      lead2: { inst: 'violins', vol: -12, rev: 0.45, from: 0.7 },
    },
    prog: { I: ['Am', 'F', 'C', 'G'], A: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'E'], B: ['F', 'G', 'Em', 'Am', 'F', 'G', 'Am', 'E'], K: ['Am', 'F', 'C', 'G'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'E5:6 D5:2 C5:4 A4:4 | C5:8 A4:4 F4:4 | G4:4 C5:4 E5:6 D5:2 | D5:8 B4:4 G4:4 | E5:6 D5:2 C5:4 E5:4 | F5:8 E5:4 C5:4 | E5:4 G5:4 C5:8 | B4:8 G#4:4 B4:4',
      B: 'A4:6 C5:2 F5:8 | G5:6 F5:2 D5:8 | E5:6 D5:2 B4:8 | C5:4 E5:4 A5:8 | A5:6 G5:2 F5:4 C5:4 | D5:6 E5:2 G5:8 | E5:4 C5:4 A4:8 | B4:4 D5:4 G#4:8',
      O: 'E5:16 | C5:16 | E5:8 G5:8 | D5:16',
    },
    parts: {
      bass: { calm: bass('x-x-x-x-x-x-x-x-', 33, (x) => [x, x + 12]), fight: bass('x-x-x-x-x-x-x-x-', 33, (x) => [x, x + 12, x, x + 7]), skip: ['intro'] },
      pizz: { calm: arp('x-x-x-x-x-x-x-x-', 57, 76, true), fight: arp('xxxxxxxxxxxxxxxx', 57, 76, true) },
      pad: { calm: hold(52, 64, 16) },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X.......', clap: '....X.......X...|....X.......X...', hat: '..x...x...x...x.|..x...x...x...x.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X...', clap: '....X.......X...|....X.......X...', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.', ohat: '..x...x...x...x.|..x...x...x...x.' },
      intro: { hat: '..o...o...o...o.' },
      introF: { drum: 'X.......X.......' },
      brk: { drum: 'X...............', clap: '................', hat: '....o.......o...' },
      fill: { drum: 'X...X...X.X.X.X.', clap: '....X...X...X.XX', hat: 'x.x.x.x.x.x.x.x.' },
      crash: CRASH, rise: RISE,
    },
  })

  // ---------- horror: страх ----------

  // Hollow House: ля фригийский 60, гул виолончелей, низкий хор, редкие щипки, высокий смычковый
  // псалтерий (только в тишине), стук сердца большим барабаном; в бою спиккато и литавры, скрипки дрожат.
  const horror1 = build({
    title: 'Hollow House', mood: 'horror', bpm: 60, key: 'A', scale: 'phrygian', room: 3.2, wet: 1.2, gain: 3.6,
    tracks: {
      drum: { inst: 'bdrum', vol: -4, rev: 0.5 },
      timp: { inst: 'timpani', vol: -7, rev: 0.5, from: 0.6 },
      riser: { inst: 'riser', vol: -8, rev: 0.4 },
      bass: { inst: 'cellos', vol: -8, rev: 0.45 },
      choir: { inst: 'choir', vol: -10, rev: 0.65 },
      pizz: { inst: 'pizz', vol: -9, pan: 0.3, rev: 0.5 },
      glass: { inst: 'psaltery', vol: -13, pan: -0.3, rev: 0.7, upto: 0.75 },
      vln: { inst: 'violins', vol: -10, pan: -0.2, rev: 0.4, from: 0.6 },
      spic: { inst: 'celloSpic', vol: -7, pan: 0.15, rev: 0.3, from: 0.6 },
      lead: { inst: 'violin', vol: -3, rev: 0.55 },
    },
    prog: { I: ['Am', 'Bb'], A: ['Am', 'Bb', 'Am', 'F', 'Am', 'Bb', 'Dm', 'Am'], B: ['F', 'Bb', 'Dm', 'Am', 'F', 'Bb', 'Gm', 'Am'], O: ['Am', 'Am'] },
    mel: {
      A: 'E5:8 .:4 C5:4 | D5:8 F5:4 .:4 | E5:12 .:4 | F5:4 A5:8 .:4 | A5:10 G5:2 E5:4 | F5:8 D5:8 | D5:4 F5:4 A5:8 | E5:16',
      B: 'C6:8 A5:8 | Bb5:8 F5:8 | A5:8 F5:4 D5:4 | E5:12 .:4 | A5:4 C6:4 F6:8 | F6:8 D6:8 | D6:4 Bb5:4 G5:8 | A5:16',
      O: 'E5:16 | .:16',
    },
    parts: {
      bass: { calm: low(40, 16) },
      choir: { calm: hold(48, 60, 16) },
      pizz: { calm: (c) => { const r = rootOf(c, 57); return line('x.....x.....x...', [r, r + 7, r + 12]) } },
      glass: { calm: (c) => nm(tones(c, 76, 88)[0]) + ':16' },
      vln: { fight: (c) => { const t = tones(c, 64, 79); return line('xxxxxxxxxxxxxxxx', [t[t.length - 2], t[t.length - 1]]) } },
      spic: { fight: bass('x-x-x-x-x-x-x-x-', 45, (x) => [x, x, x + 12, x]) },
      timp: { fight: bass('x---x---x---x---', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X..x............|X..x............' },
      fight: { drum: 'X..x....X..x....|X..x....X..x..x.' },
      intro: { drum: 'X..x............' },
      introF: { drum: 'X..x....X..x....' },
      rise: RISE,
    },
    form: ['intro', 'A', 'B', 'out'],
  })

  // Deep Below: ре гармонический минор, 3/4, медленный вальс: арфа «бас-аккорд-аккорд», хор, гул,
  // скрипка соло; в бою пиццикато, виолончели спиккато, валторна внизу, литавры на каждую долю.
  const horror2 = build({
    title: 'Deep Below', mood: 'horror', bpm: 72, meter: '3/4', key: 'D', scale: 'harmonic', room: 3, wet: 1.2, gain: 3.4,
    tracks: {
      drum: { inst: 'bdrum', vol: -5, rev: 0.5 },
      timp: { inst: 'timpani', vol: -7, rev: 0.5 },
      riser: { inst: 'riser', vol: -9, rev: 0.4 },
      bass: { inst: 'cellos', vol: -8, rev: 0.45 },
      choir: { inst: 'choir', vol: -10, rev: 0.6 },
      harp: { inst: 'harp', vol: -6, pan: 0.25, rev: 0.5, upto: 0.8 },
      pizz: { inst: 'pizz', vol: -8, pan: -0.25, rev: 0.4, from: 0.6 },
      spic: { inst: 'celloSpic', vol: -7, pan: 0.15, rev: 0.3, from: 0.6 },
      lead: { inst: 'violin', vol: -3, rev: 0.5 },
      lead2: { inst: 'horn', vol: -7, oct: -1, rev: 0.5, from: 0.7 },
    },
    prog: { I: ['Dm', 'Dm', 'Bb', 'A'], A: ['Dm', 'Gm', 'A', 'Dm', 'Bb', 'Gm', 'A', 'A'], B: ['Gm', 'Dm', 'Bb', 'A', 'Gm', 'Dm', 'Edim', 'A'], O: ['Dm', 'A'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'A4:8 F4:4 | Bb4:8 G4:4 | C#5:8 E5:4 | D5:12 | D5:4 F5:4 Bb5:4 | G5:8 D5:4 | E5:4 C#5:4 A4:4 | E5:12',
      B: 'D5:8 Bb4:4 | F5:8 D5:4 | F5:4 D5:4 Bb4:4 | C#5:12 | G5:8 Bb5:4 | A5:8 F5:4 | G5:4 E5:4 Bb4:4 | A4:12',
      O: 'D5:12 | C#5:12',
    },
    parts: {
      bass: { calm: low(40, 12) },
      choir: { calm: hold(48, 60, 12) },
      harp: { calm: (c) => line('x---x---x---', tones(c, 50, 69)) },
      pizz: { fight: arp('x-x-x-x-x-x-', 57, 74, true) },
      spic: { fight: bass('x-x-x-x-x-x-', 45, (x) => [x, x, x + 12]) },
      timp: { calm: bass('x-----------', 47, (x) => [x]), fight: bass('x---x---x---', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X...........|X.......x...' },
      fight: { drum: 'X...x...x...|X...x...xx.x' },
      intro: { drum: 'X...........' },
      introF: { drum: 'X...x...x...' },
      rise: { riser: 'x...........|............' },
    },
    form: ['intro', 'A', 'B', 'A2', 'out'],
  })

  // ---------- retro: аркада ----------

  // Arcade 1984: до мажор 138, драм-машина 808, бас 808 октавами, клавесин шестнадцатыми (как арпеджио
  // приставки), блок-флейта отрывисто ведёт; в бою труба октавой ниже, открытые хэты, дробь.
  const retro1 = build({
    title: 'Arcade 1984', mood: 'retro', bpm: 138, key: 'C', scale: 'major', room: 1, gain: 2,
    tracks: {
      drum: { inst: 'kick808', vol: 0, pump: true, rev: 0.03 },
      clap: { inst: 'clap', vol: -4, rev: 0.2 },
      hat: { inst: 'hat', vol: -10, pan: 0.15, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -12, pan: -0.15, rev: 0.1, from: 0.7 },
      snare: { inst: 'snare', vol: -8, rev: 0.2, from: 0.65 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3 },
      bass: { inst: 'bass808', vol: -3, duck: 0.3, glide: 0.05 },
      arp: { inst: 'harpsichord', vol: -7, pan: -0.2, rev: 0.2, dly: 0.15 },
      pizz: { inst: 'pizz', vol: -10, pan: 0.25, rev: 0.2, upto: 0.75 },
      lead: { inst: 'recorder', vol: 0, rev: 0.3, gate: 0.7 },
      lead2: { inst: 'trumpet', vol: -5, oct: -1, rev: 0.3, from: 0.7 },
    },
    prog: { I: ['C', 'Am', 'F', 'G'], A: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'], B: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G'], K: ['Am', 'F', 'C', 'G'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'G5:2 G5:2 E5:2 G5:2 C6:4 G5:4 | A5:2 A5:2 E5:2 A5:2 C6:4 A5:4 | F5:2 A5:2 C6:2 A5:2 F5:4 C5:4 | D6:2 C6:2 B5:2 A5:2 G5:8 | E6:2 D6:2 C6:2 G5:2 E5:4 G5:4 | C6:2 B5:2 A5:2 E5:2 C5:4 E5:4 | A5:2 C6:2 F6:4 C6:4 A5:4 | B5:2 C6:2 D6:4 G5:8',
      B: 'C6:4 A5:4 F5:8 | D6:4 B5:4 G5:8 | E6:4 B5:4 G5:8 | A5:4 C6:4 E6:8 | F5:2 A5:2 C6:4 F6:8 | D6:4 B5:4 G5:4 B5:4 | E6:4 C6:4 G5:8 | D6:8 B5:4 G5:4',
      O: 'C6:8 G5:8 | A5:8 E5:8 | F5:8 A5:8 | G5:8 D6:8',
    },
    parts: {
      bass: { calm: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x, x + 12]), fight: bass('x-x-x-x-x-x-x-x-', 36, (x) => [x, x + 12, x + 7, x + 12]) },
      arp: { calm: arp('x-x-x-x-x-x-x-x-', 60, 79, true), fight: arp('xxxxxxxxxxxxxxxx', 60, 79, true) },
      pizz: { calm: stab('..x...x...x...x.', 60, 72), skip: ['intro'] },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X..x....', clap: '....X.......X...|....X.......X...', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X.x.', clap: '....X.......X...|....X.......X...', hat: 'x.xxx.xxx.xxx.xx|x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.|..x...x...x...x.', snare: '................|............rrrr' },
      intro: { hat: 'x.x.x.x.x.x.x.x.' },
      introF: { drum: 'X...X...X...X...' },
      brk: { drum: 'X.......X.......', clap: '................', hat: 'x...x...x...x...' },
      fill: { drum: 'X...X...X.X.X.X.', clap: '....X...X.X.XXXX', snare: '........rrrrRRRR' },
      crash: CRASH,
    },
  })

  // Night Drive 86: фа-диез минор 108, ночная дорога восьмидесятых: бочка 808 и хлопок с залом, бас 808
  // со скольжением, клавесин перебором с эхом, хор подкладом, скрипка соло ведёт.
  const retro2 = build({
    title: 'Night Drive 86', mood: 'retro', bpm: 108, key: 'F#', scale: 'minor', room: 2, gain: 2.5,
    tracks: {
      drum: { inst: 'kick808', vol: -1, pump: true, rev: 0.05 },
      clap: { inst: 'clap', vol: -5, rev: 0.4 },
      snare: { inst: 'snare', vol: -8, rev: 0.35, from: 0.65 },
      hat: { inst: 'hat', vol: -11, pan: 0.15, rev: 0.05 },
      ohat: { inst: 'ohat', vol: -12, pan: -0.15, rev: 0.1, from: 0.7 },
      tamb: { inst: 'tamb', vol: -13, pan: 0.3, rev: 0.1 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.4 },
      riser: { inst: 'riser', vol: -9, rev: 0.3 },
      bass: { inst: 'bass808', vol: -2, duck: 0.35, glide: 0.1 },
      arp: { inst: 'harpsichord', vol: -9, pan: 0.25, rev: 0.3, dly: 0.25 },
      pad: { inst: 'choir', vol: -11, rev: 0.55 },
      lead: { inst: 'violin', vol: -2, rev: 0.45, dly: 0.15 },
    },
    prog: { I: ['F#m', 'D', 'A', 'E'], A: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'A', 'E'], B: ['D', 'E', 'C#m', 'F#m', 'D', 'E', 'Bm', 'C#m'], K: ['D', 'E', 'F#m', 'F#m'] },
    mel: {
      A: 'C#5:6 A4:2 C#5:4 F#5:4 | F#5:6 D5:2 A4:8 | E5:6 C#5:2 A4:4 C#5:4 | B4:8 G#4:4 E4:4 | F#5:4 A5:4 C#6:8 | D6:6 C#6:2 A5:8 | C#6:4 B5:4 A5:4 E5:4 | G#5:8 B5:8',
      B: 'A5:8 F#5:4 D5:4 | B5:8 G#5:4 E5:4 | G#5:8 E5:4 C#5:4 | F#5:12 C#5:4 | D5:4 F#5:4 A5:8 | E5:4 G#5:4 B5:8 | D6:8 B5:4 F#5:4 | E6:8 C#6:4 G#5:4',
      O: 'C#5:16 | D5:8 F#5:8 | E5:8 C#5:8 | B4:8 G#4:8',
    },
    parts: {
      bass: { calm: bass('x-------x---x---', 38, (x) => [x, x, x + 12]), fight: bass('x-x-x-x-x-x-x-x-', 38, (x) => [x, x + 12]) },
      arp: { calm: arp('x-x-x-x-x-x-x-x-', 61, 80, true), fight: arp('xxxxxxxxxxxxxxxx', 61, 80) },
      pad: { calm: hold(52, 64, 16) },
    },
    drums: {
      calm: { drum: 'X.......X.......|X.......X.......', clap: '....X.......X...|....X.......X...', hat: '..x...x...x...x.|..x...x...x...x.', tamb: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.' },
      fight: { drum: 'X...X...X...X...|X...X...X..xX...', clap: '....X.......X...|....X.......X...', snare: '................|............rrRR', hat: 'x.xxx.xxx.xxx.xx|x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.|..x...x...x...x.' },
      intro: { tamb: 'x.x.x.x.x.x.x.x.' },
      introF: { drum: 'X.......X.......' },
      brk: { drum: 'X...............', clap: '................', hat: '................' },
      fill: { drum: 'X...X...X...X.X.', clap: '....X.......XXXX', snare: '........rrrrRRRR' },
      crash: CRASH, rise: RISE,
    },
  })

  // ---------- space: космос ----------

  // Orbit Drift: ля лидийский 88, невесомо: хор, арфа перебором с эхом, высокий смычковый псалтерий
  // ведёт в тишине, в бою его сменяет скрипка соло, вступают спиккато, малый барабан и литавры.
  const space1 = build({
    title: 'Orbit Drift', mood: 'space', bpm: 88, key: 'A', scale: 'lydian', room: 3.2, wet: 1.1, gain: 3.5,
    tracks: {
      drum: { inst: 'kick808', vol: -4, pump: true, rev: 0.1 },
      hat: { inst: 'hat', vol: -13, pan: 0.2, rev: 0.2 },
      snare: { inst: 'snare', vol: -10, rev: 0.4, from: 0.65 },
      timp: { inst: 'timpani', vol: -9, rev: 0.5, from: 0.7 },
      crash: { inst: 'cymbal', vol: -14, rev: 0.5 },
      bass: { inst: 'bass808', vol: -4, duck: 0.2, glide: 0.08 },
      low: { inst: 'cellos', vol: -14, rev: 0.5 },
      choir: { inst: 'choir', vol: -9, rev: 0.65 },
      harp: { inst: 'harp', vol: -7, pan: -0.3, rev: 0.55, dly: 0.2, upto: 0.8 },
      vln: { inst: 'violins', vol: -11, pan: 0.3, rev: 0.4, from: 0.7 },
      lead: { inst: 'psaltery', vol: -5, rev: 0.6, dly: 0.15, upto: 0.75 },
      lead2: { inst: 'violin', vol: -3, rev: 0.5, from: 0.7 },
    },
    prog: { I: ['A', 'B', 'A', 'B'], A: ['A', 'B', 'C#m', 'B', 'A', 'B', 'F#m', 'E'], B: ['F#m', 'E', 'A', 'B', 'F#m', 'E', 'C#m', 'B'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'E5:8 C#5:4 E5:4 | D#5:8 F#5:4 B5:4 | E5:6 G#5:2 C#6:8 | B5:8 F#5:8 | A5:4 C#6:4 E6:8 | D#6:6 C#6:2 B5:8 | A5:8 C#6:4 F#6:4 | G#5:8 B5:4 E6:4',
      B: 'F#5:8 A5:8 | G#5:8 E5:8 | C#6:8 A5:8 | B5:8 D#6:8 | C#6:6 A5:2 F#5:8 | B5:6 G#5:2 E5:8 | E5:4 G#5:4 C#6:8 | D#6:8 B5:8',
      O: 'E5:16 | F#5:16 | C#6:16 | B5:16',
    },
    parts: {
      bass: { calm: bass('x-------x-------', 36, (x) => [x]), fight: bass('x---x---x---x---', 36, (x) => [x, x, x + 12, x]), skip: ['intro'] },
      low: { calm: low(45, 16) },
      choir: { calm: hold(52, 64, 16) },
      harp: { calm: arp('x-x-x-x-x-x-x-x-', 57, 81, true) },
      vln: { fight: arp('xxxxxxxxxxxxxxxx', 64, 81), skip: ['intro'] },
      timp: { fight: bass('x-------x-------', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'X.........x.....|X.........x.....', hat: '..o...o...o...o.|..o...o...o.o.o.' },
      fight: { drum: 'X...X...X...X...|X...X...X...X.x.', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.', snare: '....X.......X...|....X.......X.rr' },
      introF: { drum: 'X.......X.......' },
      fill: { drum: 'X...X...X.X.X.X.', snare: '........rrrrRRRR' },
      crash: CRASH,
    },
  })

  // Star Harbor: ми дорийский, 6/8, медленно: скрипка соло, арфа с эхом, хор, гул виолончелей;
  // в бою валторна октавой ниже, виолончели «галопом», большой барабан и литавры.
  const space2 = build({
    title: 'Star Harbor', mood: 'space', bpm: 60, meter: '6/8', key: 'E', scale: 'dorian', room: 3, wet: 1.1, gain: 2.7,
    tracks: {
      drum: { inst: 'frame', vol: -7, rev: 0.35 },
      frHi: { inst: 'frameHi', vol: -12, pan: 0.25, rev: 0.25, from: 0.6 },
      bd: { inst: 'bdrum', vol: -7, rev: 0.5, from: 0.7 },
      timp: { inst: 'timpani', vol: -8, rev: 0.5, from: 0.7 },
      bass: { inst: 'cellos', vol: -9, rev: 0.45 },
      choir: { inst: 'choir', vol: -9, rev: 0.65 },
      harp: { inst: 'harp', vol: -6, pan: 0.3, rev: 0.55, dly: 0.15 },
      spic: { inst: 'celloSpic', vol: -8, pan: -0.15, rev: 0.3, from: 0.7 },
      lead: { inst: 'violin', vol: -2, rev: 0.55 },
      lead2: { inst: 'horn', vol: -6, oct: -1, rev: 0.5, from: 0.7 },
    },
    prog: { I: ['Em', 'A'], A: ['Em', 'A', 'G', 'D', 'Em', 'A', 'Bm', 'Bm'], B: ['G', 'D', 'A', 'Em', 'G', 'D', 'Bm', 'A'], K: ['Em', 'A', 'Em', 'A'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'B4:6 E5:4 F#5:2 | E5:6 C#5:6 | D5:4 B4:2 G4:6 | A4:6 F#4:6 | G5:6 E5:4 F#5:2 | A5:6 C#6:6 | B5:4 A5:2 F#5:6 | D5:12',
      B: 'B5:6 G5:6 | A5:6 F#5:6 | E5:4 C#5:2 A4:6 | B4:12 | D5:4 G5:2 B5:6 | D6:6 A5:6 | F#5:6 D5:6 | E5:6 C#5:6',
      O: 'B4:12 | C#5:12',
    },
    parts: {
      bass: { calm: low(40, 12) },
      choir: { calm: hold(50, 62, 12) },
      harp: { calm: arp('x-x-x-x-x-x-', 52, 74) },
      spic: { fight: (c) => line('x-xxx-x-xxx-', [rootOf(c, 45)]), skip: ['intro'] },
      timp: { fight: bass('x-----x-----', 47, (x) => [x]) },
    },
    drums: {
      calm: { drum: 'x.....o.....|x.....o..o..' },
      fight: { drum: 'X..x..X..x..|X..x..X..xxx', frHi: '.xx.xx.xx.xx|.xx.xx.xxxxx', bd: 'X.....X.....|X.....X.....' },
      intro: { drum: 'x...........' },
      introF: { drum: 'X.....X.....' },
      brk: { drum: 'x...........' },
      fill: { drum: 'X..x..XxXxXx', frHi: 'xxxxxxrrrrrr' },
    },
  })

  // ---------- medieval: средневековье ----------

  // Market Day: ре дорийский 112, ярмарка: блок-флейта ведёт, арфа перебором (за лютню), бурдон ре и ля,
  // контрабас квинтами, рамочный барабан и бубен; в бою скрипка-фидель октавой ниже, большой барабан.
  const medieval1 = build({
    title: 'Market Day', mood: 'medieval', bpm: 112, key: 'D', scale: 'dorian', swing: 0.1, room: 1.4, gain: 3,
    tracks: {
      drum: { inst: 'frame', vol: -5, rev: 0.25 },
      frHi: { inst: 'frameHi', vol: -11, pan: -0.2, rev: 0.2 },
      tamb: { inst: 'tamb', vol: -11, pan: 0.25, rev: 0.15 },
      bd: { inst: 'bdrum', vol: -8, rev: 0.4, from: 0.7 },
      drone: { inst: 'cellos', vol: -15, rev: 0.4 },
      bass: { inst: 'bassPizz', vol: -5, rev: 0.2 },
      harp: { inst: 'harp', vol: -7, pan: 0.25, rev: 0.35 },
      lead: { inst: 'recorder', vol: 1, rev: 0.35 },
      lead2: { inst: 'violin', vol: -4, oct: -1, rev: 0.35, pan: -0.1, from: 0.7 },
    },
    prog: { I: ['Dm', 'C', 'Dm', 'C'], A: ['Dm', 'C', 'Dm', 'Am', 'Dm', 'C', 'G', 'Dm'], B: ['F', 'C', 'G', 'Dm', 'F', 'C', 'Am', 'Am'], K: ['Dm', 'C', 'Dm', 'Am'] },
    lead: ['lead', 'lead2'],
    mel: {
      A: 'A5:4 D6:4 A5:2 G5:2 F5:4 | G5:4 E5:4 C5:4 E5:4 | F5:4 A5:4 D6:2 C6:2 A5:4 | E5:6 C5:2 A4:8 | D5:2 E5:2 F5:4 A5:4 D6:4 | E6:4 D6:2 C6:2 G5:8 | B5:4 D6:4 B5:2 A5:2 G5:4 | A5:4 F5:4 D5:8',
      B: 'C6:6 A5:2 F5:8 | E5:4 G5:4 C6:8 | D6:6 B5:2 G5:8 | A5:8 F5:8 | A5:4 C6:4 F6:8 | E6:6 D6:2 C6:8 | C6:4 A5:4 E5:8 | A5:16',
      O: 'D6:8 A5:8 | G5:8 E5:8 | F5:8 D5:8 | E5:8 G5:8',
    },
    parts: {
      drone: { calm: drone('D2+A2', 16) },
      bass: { calm: bass('x-------x-------', 38, (x) => [x, x + 7]), fight: bass('x---x---x---x---', 38, (x) => [x, x + 7]) },
      harp: { calm: arp('x-x-x-x-x-x-x-x-', 50, 69), fight: arp('xxxxxxxxxxxxxxxx', 57, 74, true) },
    },
    drums: {
      calm: { drum: 'X.....x...x.....|X.....x...x...x.', tamb: '....x.......x...|....x.......x...' },
      fight: { drum: 'X..x..x...x.x...|X..x..x...x.x.x.', frHi: '..x...x...x...x.|..x...x...x.x.x.', tamb: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.', bd: 'X.......X.......|X.......X.......' },
      intro: { drum: 'X.....x...x.....' },
      introF: { tamb: '....x.......x...' },
      brk: { drum: 'X...............', tamb: '................' },
      fill: { drum: 'X..x..x.X.x.xxxx', frHi: 'x.x.x.x.rrrrrrrr', tamb: 'x.x.x.x.x.x.x.x.' },
    },
  })

  // Knight's Estampie: ми дорийский, 3/4, танец рыцарей: скрипка ведёт, бурдон ми и си, арфа, контрабас,
  // рамочные барабаны; в бою блок-флейта в унисон, валторна октавой ниже, бубен и большой барабан.
  const medieval2 = build({
    title: "Knight's Estampie", mood: 'medieval', bpm: 120, meter: '3/4', key: 'E', scale: 'dorian', room: 1.6, gain: 3,
    tracks: {
      drum: { inst: 'frame', vol: -5, rev: 0.25 },
      frHi: { inst: 'frameHi', vol: -11, pan: 0.2, rev: 0.2 },
      tamb: { inst: 'tamb', vol: -11, pan: -0.25, rev: 0.15, from: 0.6 },
      bd: { inst: 'bdrum', vol: -8, rev: 0.4, from: 0.7 },
      drone: { inst: 'cellos', vol: -15, rev: 0.4 },
      bass: { inst: 'bassPizz', vol: -5, rev: 0.2 },
      harp: { inst: 'harp', vol: -7, pan: 0.25, rev: 0.35 },
      lead: { inst: 'violin', vol: 0, rev: 0.4 },
      lead2: { inst: 'recorder', vol: -5, rev: 0.35, pan: 0.15, from: 0.65 },
      lead3: { inst: 'horn', vol: -7, oct: -1, rev: 0.4, from: 0.75 },
    },
    prog: { I: ['Em', 'D', 'Em', 'D'], A: ['Em', 'D', 'Em', 'Bm', 'Em', 'D', 'A', 'Em'], B: ['G', 'D', 'A', 'Em', 'G', 'D', 'Bm', 'Bm'], O: ['Em', 'D', 'Em', 'Em'] },
    lead: ['lead', 'lead2', 'lead3'],
    mel: {
      A: 'E5:4 G5:2 F#5:2 E5:4 | F#5:4 A5:4 D5:4 | B5:4 A5:2 G5:2 E5:4 | F#5:8 D5:4 | G5:4 B5:4 E6:4 | D6:4 C#6:2 B5:2 A5:4 | C#6:4 B5:2 A5:2 E5:4 | E5:12',
      B: 'D5:4 G5:4 B5:4 | A5:4 F#5:4 D5:4 | E5:4 A5:4 C#6:4 | B5:8 G5:4 | G5:4 B5:4 D6:4 | F#6:4 E6:2 D6:2 A5:4 | D6:8 B5:4 | F#5:12',
      O: 'B5:12 | A5:12 | G5:4 F#5:4 E5:4 | E5:12',
    },
    parts: {
      drone: { calm: drone('E2+B2', 12) },
      bass: { calm: bass('x-------x---', 40, (x) => [x, x + 7]), fight: bass('x---x---x---', 40, (x) => [x, x + 7, x + 7]) },
      harp: { calm: arp('x-x-x-x-x-x-', 52, 71), fight: arp('xxxxxxxxxxxx', 59, 76, true) },
    },
    drums: {
      calm: { drum: 'X...x...x...|X...x...x.x.' },
      fight: { drum: 'X..xx..xx...|X..xx..xx.xx', frHi: '..x...x...x.|..x...x...xx', tamb: 'x.x.x.x.x.x.|x.x.x.x.x.x.', bd: 'X...........|X.......X...' },
      intro: { drum: 'X...........' },
      introF: { drum: 'X...x...x...' },
      fill: { drum: 'X..x..x.xxxx', frHi: 'xxxxxxrrrrrr' },
    },
    form: ['intro', 'A', 'B', 'A2', 'B', 'out'],
  })

  const SONGS = {
    hyper: [hyper1, hyper2], adventure: [adventure1, adventure2], epic: [epic1, epic2], race: [race1, race2],
    horror: [horror1, horror2], retro: [retro1, retro2], space: [space1, space2], medieval: [medieval1, medieval2],
  }
  // Песня настроения по умолчанию: выбор владельца на странице listen-music-moods.html (Дима 26.11.2026),
  // вторая только явно ({ mood, variant } или { song: 'epic-2' }). Номер с 1.
  const PICK = { hyper: 2, adventure: 1, epic: 1, race: 2, horror: 2, retro: 2, space: 2, medieval: 1 }
  // Спокойные песни гонки вне выбора настроения: только по имени race-3 и race-4 (Golem.sound.songs) или
  // { mood: 'race', variant: 3 } (audio.js ищет вариант сверх двух в реестре имён).
  const RACE_EXTRA = { 'race-3': race3, 'race-4': race4 }
  root.GOLEM_MOOD_SONGS = SONGS
  root.GOLEM_RACE_SONGS = RACE_EXTRA
  root.GOLEM_MOOD_PICK = PICK
  const G = root.Golem
  if (G && G.sound) {
    G.sound.moodSongs = SONGS
    G.sound.moodPick = PICK
    const named = {}
    for (const m in SONGS) SONGS[m].forEach((s, i) => { named[m + '-' + (i + 1)] = s })
    G.sound.songs = Object.assign(G.sound.songs || {}, named, RACE_EXTRA)
  }
})(typeof window !== 'undefined' ? window : this)
