/*
 * Четыре песни музыки v2 для Musket Rush (отряд мушкетёров идёт по мосту над морем, в конце босс).
 * Образец того, как агент Golem пишет песню данными: темп, лад, дорожки, узоры, части, форма.
 * Мелодии сочинены здесь, чужих тем нет. Страница прослушивания: listen-music-v2.html.
 * Подключение в игре: Golem.flow({ music: { song: MUSKET_SONGS.phonk } }); у босса Golem.sound.music.intensity(1, 2).
 */
;(function (root) {
  'use strict'

  // ---------- 1. Пороховой фонк: в духе образца (128, ми фригийский, бочка 808 на каждую долю, ковбелл) ----------
  // Гармония по 4 тактам: Em | Em | C | F→Em (i, i, bVI, bII→i). Бас 808 скользит, ковбелл держит крючок 3+3+2.
  // Бас двумя дорожками: 808 внизу и он же октавой выше (рычащая середина 150..500 Гц, как в образце; слышно и в телефоне).
  const BASS_A = 'E1:12 E1:2 E2:2 | E1:8 ~G1:4 ~F1:4 | C2:12 C2:2 ~B1:2 | F1:8 E1:4 ~D1:2 ~E1:2'
  const BASS_B = 'E1:6 E2:2 E1:6 D2:2 | E1:6 ~G1:2 ~A1:4 G1:2 F1:2 | C2:6 G1:2 C2:6 ~B1:2 | F1:6 F2:2 E1:4 ~D1:2 ~E1:2'
  const BASS_BRK = 'E1:16 | E1:16 | C2:16 | F1:8 ~E1:8'
  const HOOK_A = 'E5 . . E5 . . G5 F5 E5 . . E5 . . B4 . | B4 . . B4 . . D5 . E5 . . B4 . . G4 . | C5 . . E5 . . G5 . E5 . . C5 . . G4 . | F5 . . A5 . . G5 . E5 . . D5 . . B4 .'
  const phonk = {
    title: 'Gunpowder Phonk', bpm: 128, meter: '4/4', key: 'E', scale: 'phrygian', swing: 0.05, room: 1.4, gain: 0,
    tracks: {
      kick: { inst: 'kick808', vol: 0, pump: true, rev: 0.03 },
      bass: { inst: 'bass808', vol: 1, duck: 0.35, glide: 0.08, rev: 0 },
      bass2: { inst: 'bass808', vol: 2, oct: 1, duck: 0.35, glide: 0.08, rev: 0.05 },
      clap: { inst: 'clap', vol: -3, rev: 0.35 },
      hat: { inst: 'hat', vol: -9, pan: 0.18, rev: 0.05, lp: 9000 },
      ohat: { inst: 'ohat', vol: -11, pan: -0.2, rev: 0.1, from: 0.7 },
      bell: { inst: 'cowbell', vol: 3, pan: 0.1, rev: 0.22, dly: 0.18, duck: 0.2, lp: 4500 },
      harpsi: { inst: 'harpsichord', vol: -8, pan: -0.3, rev: 0.2, duck: 0.25, from: 0.65 },
      choir: { inst: 'choir', vol: -7, rev: 0.55 },
      riser: { inst: 'riser', vol: -8, rev: 0.3 },
      crash: { inst: 'cymbal', vol: -12, rev: 0.3, pan: 0.2 },
    },
    patterns: {
      // спокойно: половинный грув (бочка 1 и «3 и», хлопок на 3); бой: бочка на каждую долю, хлопок на 2 и 4
      beatHalf: { kick: 'X......x..x.....|X......x..x...x.', clap: '........X.......|........X.......', hat: 'x.o.x.o.x.o.x.o.|x.o.x.o.x.o.x.ox' },
      beatHalfB: { kick: 'X......x..x.....|X.....x...x..x..', clap: '........X.......|........X.....o.', hat: 'x.oxx.o.x.oxx.o.|x.oxx.o.x.oxrrrr' },
      beatFull: { kick: 'X...x...X...x...|X...x...X...x.x.', clap: '....X.......X...|....X.......X...', hat: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.xxxx', ohat: '..x...x...x...x.|..x...x...x...x.' },
      beatFullB: { kick: 'X...x...X...x...|X...x...X.x.x...', clap: '....X.......X...|....X.......X..o', hat: 'x.xxx.x.x.xxx.x.|x.xxx.x.x.xxrrrr', ohat: '..x...x...x...x.|..x...x...x.....' },
      beatBreak: { kick: 'X...............', clap: '........X.......', hat: '..o...o...o...o.' },
      fill: { kick: 'X...x...X.x.x.xx', clap: '....X.......X.XX', hat: 'x.x.x.x.rrrrrrrr' },
      buildUp: { kick: 'x...x...x.x.x.x.', clap: '........4.5.6789', hat: 'x.x.x.x.xxxxrrrr' },
      crash: { crash: 'X...............' },
      riser2: { riser: 'x...............|................' },
      // стоп-такт перед сбросом: вторая половина пустая у всех
      gap: {
        kick: 'X...x...X.......', clap: '....X...........', hat: 'x.x.x.x.x.......', ohat: '................',
        bass: 'E1:8 .:8', bass2: 'E1:8 .:8', bell: 'E5 . . E5 . . G5 . .:8', harpsi: 'E4 G4 B4 E5 B4 G4 E4 G4 .:8',
      },
      bassA: { bass: BASS_A, bass2: BASS_A },
      bassB: { bass: BASS_B, bass2: BASS_B },
      bassBreak: { bass: BASS_BRK, bass2: BASS_BRK },
      // крючок «три-три-два»: на сильных долях звуки аккорда, фригийская фа проскакивает шестнадцатой
      hookA: { bell: HOOK_A },
      hookA2: {
        bell: HOOK_A + ' | E5 . . E5 . . G5 F5 E5 . . E5 . . B4 . | B4 . . B4 . . D5 . E5 . . G5 . . F5 . | C5 . . E5 . . G5 . C6 . . G5 . . E5 . | F5 . . A5 . . C6 . B5 . . G5 . . E5 .',
      },
      hookB: {
        bell: 'B5 . B5 . G5 . A5 . G5 . . E5 . F5 E5 . | E5 . . . G5 . . F5 . . E5 . B4 . E5 . | G5 . G5 . E5 . F5 . E5 . . C5 . D5 C5 . | C5 . . . F5 . . A5 . . G5 . F5 . E5 .',
      },
      hookC: { bell: 'E5 .:15 | .:16 | G5 .:15 | F5 .:7 E5 .:7' },
      // бой: клавесин шестнадцатыми по аккордам, мушкетёрская примета эпохи
      arpA: {
        harpsi: 'E4 G4 B4 E5 B4 G4 E4 G4 B4 E5 G5 E5 B4 G4 E4 G4 | E4 G4 B4 E5 B4 G4 E4 G4 B4 E5 G5 E5 B4 G4 F4 G4 | C4 E4 G4 C5 G4 E4 C4 E4 G4 C5 E5 C5 G4 E4 C4 E4 | F4 A4 C5 F5 C5 A4 F4 A4 E4 G4 B4 E5 B4 G4 E4 G4',
      },
      choirPad: { choir: 'E3+B3:16 | E3+B3:16 | C3+G3:16 | F3+C4:8 E3+B3:8' },
    },
    sections: {
      intro: { bars: 4, play: ['hookA'], calm: ['beatBreak'], fight: ['beatHalf'], end: ['buildUp'] },
      A: { bars: 8, play: ['beatHalf', 'bassA', 'hookA'], fight: ['beatFull', 'arpA'], start: ['crash'], end: ['fill'] },
      B: { bars: 8, play: ['beatHalfB', 'bassB', 'hookB'], fight: ['beatFullB', 'arpA'], end: ['riser2', 'gap'] },
      brk: { bars: 4, play: ['beatBreak', 'bassBreak', 'hookC', 'choirPad'], end: ['buildUp'] },
      A2: { bars: 8, play: ['beatHalfB', 'bassA', 'hookA2'], fight: ['beatFullB', 'arpA'], start: ['crash'], end: ['fill'] },
      out: { bars: 4, play: ['beatHalf', 'bassBreak', 'hookC', 'choirPad'], fight: ['beatFull'], end: ['buildUp'] },
    },
    form: ['intro', 'A', 'B', 'brk', 'A2', 'out'], loop: 'A',
  }

  // ---------- 2. Туман над Скеллиге: северный, ре дорийский, 6/8, бурдон, скрипка, рамочный барабан, хор ----------
  // Скрипка соло играет за тальхарпу, псалтерь смычком даёт высокий холодный отзвук, низкий хор «оо».
  const MEL_A = 'A4:6 D5:4 C5:2 | A4:4 G4:2 E4:6 | F4:4 G4:2 A4:4 C5:2 | B4:6 A4:4 G4:2 | A4:6 D5:4 E5:2 | F5:4 E5:2 D5:4 C5:2 | C5:4 A4:2 G4:4 E4:2 | D4:12'
  const MEL_B = 'C5:2 D5:2 E5:2 F5:6 | E5:4 D5:2 C5:6 | D5:2 E5:2 F5:2 A5:6 | G5:4 F5:2 E5:6 | F5:4 G5:2 A5:4 F5:2 | G5:4 E5:2 C5:4 E5:2 | D5:4 B4:2 G4:4 B4:2 | A4:12'
  const CH_A = 'D3+F3+A3:12 | C3+E3+G3:12 | D3+F3+A3:12 | B2+D3+G3:12 | D3+F3+A3:12 | C3+F3+A3:12 | C3+E3+G3:12 | D3+F3+A3:12'
  const CH_B = 'C3+F3+A3:12 | C3+E3+G3:12 | D3+F3+A3:12 | C3+E3+A3:12 | C3+F3+A3:12 | C3+E3+G3:12 | B2+D3+G3:12 | C3+E3+A3:12'
  // такт 6/8 «галопом»: корень восьмая, две шестнадцатые, октава, ... квинта (2+1+1+2+2+1+1+2 = 12 шагов)
  const GAL68 = (rf) => { const [r, f] = rf.split(' '), o = r.replace(/\d/, (d) => +d + 1); return `${r}:2 ${r} ${r} ${o}:2 ${r}:2 ${r} ${r} ${f}:2` }
  const skellige = {
    title: 'Mist over Skellige', bpm: 58, meter: '6/8', key: 'D', scale: 'dorian', room: 2.8, wet: 1, gain: 4,
    tracks: {
      drone: { inst: 'cellos', vol: -15, rev: 0.45 },
      choir: { inst: 'choir', vol: -11, rev: 0.6 },
      fiddle: { inst: 'violin', vol: 0, rev: 0.42, pan: 0.05 },
      psal: { inst: 'psaltery', vol: -7, rev: 0.65, pan: -0.25, dly: 0.12 },
      harp: { inst: 'harp', vol: -7, rev: 0.45, pan: 0.3, upto: 0.75 },
      frame: { inst: 'frame', vol: -6, rev: 0.25 },
      frameHi: { inst: 'frameHi', vol: -10, pan: 0.2, rev: 0.2 },
      war: { inst: 'bdrum', vol: -6, rev: 0.45, from: 0.65 },
      horn: { inst: 'horn', vol: -5, rev: 0.5, pan: -0.1, from: 0.7 },
      spic: { inst: 'celloSpic', vol: -7, rev: 0.3, pan: 0.15, from: 0.7 },
    },
    patterns: {
      drone: { drone: 'D2+A2:12' },
      droneLow: { drone: 'D2+A2:12 | D2+A2:12 | C2+G2:12 | D2+A2:12' },
      choirA: { choir: CH_A },
      choirB: { choir: CH_B },
      choirIntro: { choir: 'D3+A3:12 | D3+A3:12 | C3+G3:12 | D3+A3:12' },
      fidA: { fiddle: MEL_A },
      fidB: { fiddle: MEL_B },
      fidBridge: { fiddle: 'D5:12 | C5:12 | A4:12 | B4:6 C5:6' },
      fidOut: { fiddle: 'A4:6 D5:6 | C5:12 | A4:6 G4:6 | D4:12' },
      psalIntro: { psal: 'A5:12 | D6:6 C6:6 | A5:12 | .:12' },
      psalA: { psal: 'A5:6 D6:4 C6:2 | A5:4 G5:2 E5:6 | F5:4 G5:2 A5:4 C6:2 | B5:6 A5:4 G5:2 | A5:6 D6:4 E6:2 | F6:4 E6:2 D6:4 C6:2 | C6:4 A5:2 G5:4 E5:2 | D5:12' },
      harpA: {
        harp: 'D3:2 A3:2 D4:2 F4:2 A4:2 F4:2 | C3:2 G3:2 C4:2 E4:2 G4:2 E4:2 | D3:2 A3:2 D4:2 F4:2 A4:2 F4:2 | G3:2 D4:2 G4:2 B4:2 D5:2 B4:2 | D3:2 A3:2 D4:2 F4:2 A4:2 F4:2 | F3:2 C4:2 F4:2 A4:2 C5:2 A4:2 | C3:2 G3:2 C4:2 E4:2 G4:2 E4:2 | D3:2 A3:2 D4:2 F4:2 A4:2 D5:2',
      },
      harpB: {
        harp: 'F3:2 C4:2 F4:2 A4:2 C5:2 A4:2 | C3:2 G3:2 C4:2 E4:2 G4:2 E4:2 | D3:2 A3:2 D4:2 F4:2 A4:2 F4:2 | A3:2 E4:2 A4:2 C5:2 E5:2 C5:2 | F3:2 C4:2 F4:2 A4:2 C5:2 A4:2 | C3:2 G3:2 C4:2 E4:2 G4:2 E4:2 | G3:2 D4:2 G4:2 B4:2 D5:2 B4:2 | A3:2 E4:2 A4:2 C5:2 E5:2 A5:2',
      },
      // 6/8: шаг 1/16, в такте 12 шагов, доли на 0 и 6
      heart: { frame: 'X.....o.....', frameHi: '............' },
      frameA: { frame: 'X.....X.....', frameHi: '..o.o...o.o.' },
      frameB: { frame: 'X..x..X..x.x', frameHi: '..x.x...x.xx', war: 'X...........|X.....x.....' },
      frameFill: { frame: 'X.x.x.XxXxXx', frameHi: 'xxxxxxrrrrrr', war: 'X.....X..X..' },
      hornA: { horn: MEL_A.replace(/([A-G])(\d)/g, (m, n, o) => n + (o - 1)) },
      hornB: { horn: MEL_B.replace(/([A-G])(\d)/g, (m, n, o) => n + (o - 1)) },
      // бой: виолончели спиккато «галопом» 6/8 по аккордам части
      spicA: { spic: ['D2 A2', 'C2 G2', 'D2 A2', 'G2 D3', 'D2 A2', 'F2 C3', 'C2 G2', 'D2 A2'].map(GAL68).join(' | ') },
      spicB: { spic: ['F2 C3', 'C2 G2', 'D2 A2', 'A2 E3', 'F2 C3', 'C2 G2', 'G2 D3', 'A2 E3'].map(GAL68).join(' | ') },
      spicIn: { spic: ['D2 A2', 'D2 A2', 'C2 G2', 'D2 A2'].map(GAL68).join(' | ') },
    },
    sections: {
      intro: { bars: 4, play: ['droneLow', 'choirIntro', 'psalIntro', 'heart'], fight: ['frameA'] },
      A: { bars: 8, play: ['drone', 'choirA', 'fidA', 'harpA', 'frameA'], fight: ['frameB', 'hornA', 'spicA'], end: ['frameFill'] },
      B: { bars: 8, play: ['drone', 'choirB', 'fidB', 'harpB', 'frameA'], fight: ['frameB', 'hornB', 'spicB'], end: ['frameFill'] },
      bridge: { bars: 4, play: ['droneLow', 'choirIntro', 'fidBridge', 'heart'], fight: ['frameB', 'spicIn'], end: ['frameFill'] },
      A2: { bars: 8, play: ['drone', 'choirA', 'fidA', 'psalA', 'frameA'], fight: ['frameB', 'hornA', 'spicA'], end: ['frameFill'] },
      out: { bars: 4, play: ['droneLow', 'choirIntro', 'fidOut', 'heart'], fight: ['frameA', 'spicIn'] },
    },
    form: ['intro', 'A', 'B', 'bridge', 'A2', 'out'], loop: 'A',
  }

  // ---------- 3. Штурм моста: героический оркестр, до минор, 4/4, 118 ----------
  // Скрипки спиккато шестнадцатыми, виолончели «галопом», тема у валторн, в бою труба октавой выше.
  const HORN_A = 'G3:4 C4:6 D4:2 Eb4:4 | D4:4 C4:4 G3:8 | Ab3:4 C4:4 Eb4:6 F4:2 | D4:12 .:4 | G3:4 C4:6 D4:2 Eb4:4 | F4:4 Eb4:4 D4:4 C4:4 | Eb4:6 D4:2 C4:4 Ab3:4 | B3:8 D4:4 G4:4'
  const HORN_B = 'Bb3:2 Bb3:2 Eb4:4 G4:8 | F4:4 D4:4 Bb3:8 | C4:2 C4:2 Eb4:4 G4:8 | Ab4:4 G4:4 Eb4:8 | F4:4 Ab4:4 C5:8 | Bb4:4 G4:4 Eb4:8 | Ab4:4 F4:4 Eb4:4 C4:4 | D4:4 B3:4 G3:8'
  const ARP = {
    Cm: 'G4! C5 Eb5 C5 G4 C5 Eb5 C5 G4! C5 Eb5 C5 G4 C5 Eb5 G5',
    Ab: 'Ab4! C5 Eb5 C5 Ab4 C5 Eb5 C5 Ab4! C5 Eb5 C5 Ab4 C5 Eb5 Ab5',
    Bb: 'Bb4! D5 F5 D5 Bb4 D5 F5 D5 Bb4! D5 F5 D5 Bb4 D5 F5 Bb5',
    G: 'G4! B4 D5 B4 G4 B4 D5 B4 G4! B4 D5 B4 G4 B4 D5 G5',
    Eb: 'G4! Bb4 Eb5 Bb4 G4 Bb4 Eb5 Bb4 G4! Bb4 Eb5 Bb4 G4 Bb4 Eb5 G5',
    Fm: 'F4! Ab4 C5 Ab4 F4 Ab4 C5 Ab4 F4! Ab4 C5 Ab4 F4 Ab4 C5 F5',
  }
  const GAL = (n, lo) => `${n}:2 ${n} ${n} ${n}:2 ${n} ${n} ${n}:2 ${n} ${n} ${n}:2 ${lo} ${lo}`
  const prog = (list, map) => list.map((c) => map[c]).join(' | ')
  // спокойно: те же скрипки восьмыми (каждая вторая нота тянется), в бою шестнадцатыми
  const ARP8 = Object.fromEntries(Object.entries(ARP).map(([k, v]) => [k, v.split(' ').map((t, i) => (i % 2 ? '-' : t)).join(' ')]))
  const PA = ['Cm', 'Cm', 'Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'G'], PB = ['Eb', 'Bb', 'Cm', 'Ab', 'Fm', 'Cm', 'Ab', 'G']
  const CELLO = { Cm: GAL('C3', 'G2'), Ab: GAL('Ab2', 'Eb2'), Bb: GAL('Bb2', 'F2'), G: GAL('G2', 'D2'), Eb: GAL('Eb3', 'Bb2'), Fm: GAL('F2', 'C3') }
  const CB = { Cm: 'C2:8 G1:8', Ab: 'Ab1:8 Eb2:8', Bb: 'Bb1:8 F1:8', G: 'G1:8 D2:8', Eb: 'Eb2:8 Bb1:8', Fm: 'F1:8 C2:8' }
  const PAD = { Cm: 'C3+G3+Eb4:16', Ab: 'Ab2+Eb3+C4:16', Bb: 'Bb2+F3+D4:16', G: 'G2+D3+B3:16', Eb: 'Eb3+Bb3+G4:16', Fm: 'F2+C3+Ab3:16' }
  const TIMP = { Cm: 'C3:8 G2:8', Ab: 'Ab2:8 Eb3:8', Bb: 'Bb2:8 F2:8', G: 'G2:8 D3:8', Eb: 'Eb3:8 Bb2:8', Fm: 'F2:8 C3:8' }
  const TIMPF = { Cm: 'C3 . . C3 C3 . . . G2 . . G2 G2 . . .', Ab: 'Ab2 . . Ab2 Ab2 . . . Eb3 . . Eb3 Eb3 . . .', Bb: 'Bb2 . . Bb2 Bb2 . . . F2 . . F2 F2 . . .', G: 'G2 . . G2 G2 . . . D3 . . D3 G2 G2 G2 G2', Eb: 'Eb3 . . Eb3 Eb3 . . . Bb2 . . Bb2 Bb2 . . .', Fm: 'F2 . . F2 F2 . . . C3 . . C3 C3 . . .' }
  const storm = {
    title: 'Storming the Bridge', bpm: 118, meter: '4/4', key: 'C', scale: 'minor', extra: ['B'], room: 2.2, gain: 1.5,
    tracks: {
      vln: { inst: 'violins', vol: -7, pan: -0.25, rev: 0.3 },
      vc: { inst: 'celloSpic', vol: -4, pan: 0.2, rev: 0.25 },
      cb: { inst: 'bassPizz', vol: -4, rev: 0.25 },
      pad: { inst: 'cellos', vol: -13, rev: 0.5, upto: 0.75 },
      horn: { inst: 'horn', vol: 4, rev: 0.45, pan: 0.05 },
      tpt: { inst: 'trumpet', vol: -2, rev: 0.45, pan: -0.1, oct: 1, from: 0.7 },
      snare: { inst: 'snare', vol: -6, rev: 0.3, pan: 0.12 },
      timp: { inst: 'timpani', vol: -6, rev: 0.4 },
      bd: { inst: 'bdrum', vol: -5, rev: 0.4 },
      cym: { inst: 'cymbal', vol: -10, rev: 0.45, pan: -0.2 },
    },
    patterns: {
      strA: { vln: prog(PA, ARP), vc: prog(PA, CELLO), cb: prog(PA, CB) },
      strB: { vln: prog(PB, ARP), vc: prog(PB, CELLO), cb: prog(PB, CB) },
      strIntro: { vln: prog(['Cm', 'Cm', 'Ab', 'G'], ARP), cb: prog(['Cm', 'Cm', 'Ab', 'G'], CB) },
      vlnA8: { vln: prog(PA, ARP8) },
      vlnB8: { vln: prog(PB, ARP8) },
      vlnIn8: { vln: prog(['Cm', 'Cm', 'Ab', 'G'], ARP8) },
      strC: { vc: prog(['Ab', 'Bb', 'Cm', 'G'], CELLO), cb: prog(['Ab', 'Bb', 'Cm', 'G'], CB) },
      padA: { pad: prog(PA, PAD) },
      padB: { pad: prog(PB, PAD) },
      padC: { pad: prog(['Ab', 'Bb', 'Cm', 'G'], PAD) },
      hornA: { horn: HORN_A, tpt: HORN_A },
      hornB: { horn: HORN_B, tpt: HORN_B },
      hornOut: { horn: 'C4:16 | Ab3:16 | B3:16 | D4:8 G3:8' },
      timpA: { timp: prog(PA, TIMP) },
      timpB: { timp: prog(PB, TIMP) },
      timpAF: { timp: prog(PA, TIMPF) },
      timpBF: { timp: prog(PB, TIMPF) },
      timpIntro: { timp: 'C3:16 | C3:16 | Ab2:16 | G2 G2 G2 G2 G2 G2 G2 G2 G2! G2 G2 G2 G2! G2 G2 G2!' },
      march: { snare: 'X...x.x.X...x.xx|X...x.x.X.x.rrrr', bd: 'X.......X.......' },
      marchF: { snare: 'X.oxx.oxX.oxx.ox|X.oxx.oxX.xxrrRR', bd: 'X...X...X...X...' },
      marchSoft: { snare: 'o...o.o.o...o.oo', bd: 'X...............' },
      build: { snare: 'x.x.x.x.xxxxrrRR|rrrrrrrrRRRRRRRR', bd: 'X.......X.......|X...X...X.X.XXXX' },
      fill: { snare: 'X.x.X.x.rrrrRRRR', bd: 'X.......X...X.X.', timp: 'C3 . G2 . C3 . G2 . C3 C3 G2 G2 C3! C3 G2 G2!' },
      crash: { cym: 'X...............' },
    },
    sections: {
      intro: { bars: 4, play: ['strIntro', 'timpIntro', 'marchSoft'], calm: ['vlnIn8'], end: ['fill'] },
      A: { bars: 8, play: ['strA', 'padA', 'hornA', 'timpA', 'march'], calm: ['vlnA8'], fight: ['timpAF', 'marchF'], start: ['crash'], end: ['fill'] },
      B: { bars: 8, play: ['strB', 'padB', 'hornB', 'timpB', 'march'], calm: ['vlnB8'], fight: ['timpBF', 'marchF'], start: ['crash'], end: ['fill'] },
      C: { bars: 4, play: ['strC', 'padC', 'marchSoft'], fight: ['marchF'], end: ['build'] },
      A2: { bars: 8, play: ['strA', 'padA', 'hornA', 'timpAF', 'marchF'], start: ['crash'], end: ['fill'] },
      out: { bars: 4, play: ['strIntro', 'hornOut', 'timpIntro', 'march'], calm: ['vlnIn8'], end: ['fill'] },
    },
    form: ['intro', 'A', 'B', 'C', 'A2', 'out'], loop: 'A',
  }

  // ---------- 4. Таверна на пристани: барочная жига, соль мажор, 6/8, 80 ----------
  // Блок-флейта ведёт, клавесин «бас-аккорд-аккорд», контрабас и пиццикато, бубен и рамочный барабан.
  const REC_A = 'G5:4 D5:2 B4:2 C5:2 D5:2 | E5:4 C5:2 G4:2 A4:2 B4:2 | C5:2 B4:2 A4:2 B4:4 G4:2 | A4:2 F#4:2 D4:2 A4:4 D5:2 | G5:4 D5:2 B4:2 C5:2 D5:2 | E5:2 F#5:2 G5:2 A5:4 G5:2 | A5:2 G5:2 F#5:2 E5:4 F#5:2 | G5:6 G4:6'
  const REC_A2 = 'G5:4 D5:2 B4:2 C5:2 D5:2 | E5:4 C5:2 G4:2 A4:2 B4:2 | C5:2 B4:2 A4:2 B4:4 G4:2 | A4:2 F#4:2 D4:2 A4:4 D5:2 | G5:4 D5:2 B4:2 C5:2 D5:2 | E5:2 F#5:2 G5:2 A5:2 B5:2 C6:2 | D6:4 B5:2 A5:2 G5:2 F#5:2 | G5:12'
  const REC_B = 'B5:4 G5:2 E5:4 G5:2 | A5:4 G5:2 E5:4 C5:2 | D5:2 E5:2 D5:2 B4:4 G4:2 | A4:4 B4:2 C5:2 D5:2 E5:2 | B5:4 G5:2 E5:4 B4:2 | C5:2 E5:2 G5:2 C6:4 B5:2 | A5:2 G5:2 F#5:2 E5:2 D5:2 C5:2 | D5:6 F#4:2 G4:2 A4:2'
  const VLN_C = 'B4:6 E5:6 | C5:4 B4:2 A4:6 | F#4:4 G4:2 A4:6 | B4:4 A4:2 G4:6 | E5:6 G5:6 | E5:4 D5:2 C5:6 | A4:4 B4:2 C5:4 D5:2 | F#5:6 .:6'
  const HP = {
    G: 'G2:2 G3+B3+D4:2 G3+B3+D4:2 D3:2 G3+B3+D4:2 G3+B3+D4:2', C: 'C3:2 G3+C4+E4:2 G3+C4+E4:2 G2:2 G3+C4+E4:2 G3+C4+E4:2',
    D: 'D3:2 F#3+A3+D4:2 F#3+A3+D4:2 A2:2 F#3+A3+D4:2 F#3+A3+D4:2', Em: 'E3:2 G3+B3+E4:2 G3+B3+E4:2 B2:2 G3+B3+E4:2 G3+B3+E4:2',
    Am: 'A2:2 A3+C4+E4:2 A3+C4+E4:2 E3:2 A3+C4+E4:2 A3+C4+E4:2',
  }
  const BP = { G: 'G2:6 D2:6', C: 'C2:6 G2:6', D: 'D2:6 A1:6', Em: 'E2:6 B1:6', Am: 'A1:6 E2:6' }
  const PZ = { G: 'G4:2 B4:2 D5:2 B4:2 G4:2 D4:2', C: 'G4:2 C5:2 E5:2 C5:2 G4:2 E4:2', D: 'F#4:2 A4:2 D5:2 A4:2 F#4:2 D4:2', Em: 'E4:2 G4:2 B4:2 G4:2 E4:2 B3:2', Am: 'E4:2 A4:2 C5:2 A4:2 E4:2 C4:2' }
  const JA = ['G', 'C', 'G', 'D', 'G', 'C', 'D', 'G'], JB = ['Em', 'C', 'G', 'D', 'Em', 'C', 'Am', 'D'], JC = ['Em', 'Am', 'D', 'G', 'C', 'Am', 'D', 'D']
  const tavern = {
    title: 'Tavern on the Pier', bpm: 80, meter: '6/8', key: 'G', scale: 'major', room: 1.2, gain: 4,
    tracks: {
      rec: { inst: 'recorder', vol: 2, rev: 0.35, pan: 0.05 },
      hpsi: { inst: 'harpsichord', vol: -9, rev: 0.3, pan: -0.22 },
      pizz: { inst: 'pizz', vol: -8, rev: 0.3, pan: 0.28 },
      bass: { inst: 'bassPizz', vol: -5, rev: 0.2 },
      fid: { inst: 'violin', vol: -6, rev: 0.35, pan: 0.15, oct: -1, from: 0.7 },
      vln: { inst: 'violin', vol: 1, rev: 0.4, pan: -0.05 },
      frame: { inst: 'frame', vol: -8, rev: 0.2 },
      tamb: { inst: 'tamb', vol: -10, pan: 0.3, rev: 0.15 },
      frHi: { inst: 'frameHi', vol: -10, pan: -0.15, rev: 0.15 },
    },
    patterns: {
      accA: { hpsi: prog(JA, HP), bass: prog(JA, BP) },
      accB: { hpsi: prog(JB, HP), bass: prog(JB, BP), pizz: prog(JB, PZ) },
      accC: { hpsi: prog(JC, HP), bass: prog(JC, BP) },
      accIntro: { hpsi: prog(['G', 'C', 'D', 'G'], HP), bass: prog(['G', 'C', 'D', 'G'], BP) },
      pizzA: { pizz: prog(JA, PZ) },
      recA: { rec: REC_A, fid: REC_A },
      recA2: { rec: REC_A2, fid: REC_A2 },
      recB: { rec: REC_B, fid: REC_B },
      vlnC: { vln: VLN_C },
      recOut: { rec: 'G5:4 D5:2 B4:2 C5:2 D5:2 | E5:4 C5:2 G4:2 A4:2 B4:2 | A4:2 B4:2 C5:2 D5:4 F#5:2 | G5:6 .:6' },
      percA: { frame: 'X.....x.....', tamb: '...o.....o..', frHi: '..o..o..o..o' },
      percF: { frame: 'X..x..X..x..', tamb: 'x..x.ox..x.o', frHi: '.xo.xo.xo.xo' },
      percSoft: { frame: 'x...........', tamb: '.........o..' },
      fill: { frame: 'X..x..XxxXxx', tamb: 'x.x.x.rrrrrr', frHi: 'xxxxxxxxxxxx' },
    },
    sections: {
      intro: { bars: 4, play: ['accIntro', 'percSoft'], fight: ['percA'], end: ['fill'] },
      A: { bars: 8, play: ['accA', 'recA', 'percA'], fight: ['percF', 'pizzA'], end: ['fill'] },
      B: { bars: 8, play: ['accB', 'recB', 'percA'], fight: ['percF'], end: ['fill'] },
      A2: { bars: 8, play: ['accA', 'pizzA', 'recA2', 'percA'], fight: ['percF'], end: ['fill'] },
      C: { bars: 8, play: ['accC', 'vlnC', 'percSoft'], fight: ['percA', 'pizzA'], end: ['fill'] },
      out: { bars: 4, play: ['accIntro', 'recOut', 'percA'], fight: ['percF'], end: ['fill'] },
    },
    form: ['intro', 'A', 'B', 'A2', 'C', 'A', 'out'], loop: 'A',
  }

  const SONGS = { phonk, skellige, storm, tavern }
  root.MUSKET_SONGS = SONGS
  const G = root.Golem
  if (G && G.sound) G.sound.songs = Object.assign(G.sound.songs || {}, { 'musket-phonk': phonk, 'musket-skellige': skellige, 'musket-storm': storm, 'musket-tavern': tavern })
})(typeof window !== 'undefined' ? window : this)
