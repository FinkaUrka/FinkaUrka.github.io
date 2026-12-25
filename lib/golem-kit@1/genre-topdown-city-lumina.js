/*
 * genre-topdown-city-lumina.js: звуки Lumina SFX в городе (genre-topdown.js, arena 'city') для сравнения «прежний /
 * новый» (Дима 01.12.2026: «сначала на одной игре, на городе»). Включает ?gsfx=lumina в адресе страницы или поле темы
 * sfx: 'lumina'; ?gsfx=0 (old, off) выключает и поле темы. По умолчанию звуки прежние. ?gsfx=lumina-old — Lumina в
 * виде до правки 01.12 (для сравнения на слух, demo-sfx-city.html).
 * Файлы: папка golem-sfx-lumina@1 рядом с набором (в архиве игры lib/golem-sfx-lumina@1/): mp3 моно, отрисованы
 * офлайн из рецептов Lumina SFX 1.5.0; лицензия звуков (в игре можно, паком для других нельзя) и записи CC0 по
 * каждому файлу — LICENSE.txt и manifest.json папки.
 *
 *   const T = withLumina(T0, rawTheme)   // город и выключатель: копия темы с sounds Lumina (shot по огнестрельному
 *                                        // оружию героя, enemyShot, explode) и sfx { kind: 'lumina', base }; иначе T0
 *   const lb = makeLuminaBank(G, base)   // genre-topdown-city-sound.js: петли (мотор по оборотам, поток, сирена,
 *                                        // огонь, визг шин) и разовые (шаги, двери, удары, гудки) через playFile
 * Разовые идут сведением набора (Golem.sound.playFile, audio-voices.js: роли, предел голосов); петли — свои узлы
 * Web Audio в шину звуков набора (ползунок «Звуки», ограничитель на выходе), на слабом телефоне их меньше.
 *
 * Правка 01.12 (Дима: «звуки пропадают, сильно зависает», «торможение будто нажимают и отпускают», «мотор рывками»):
 * - петля не глохнет сама: тишина только по stop(), в паузе игры (кадры идут, шагов нет: 30 кадров) и во сне набора
 *   (core.away, скрытая вкладка: контекст спит целиком). Подвисание игры (кадров нет) петли не трогает. Громкость и
 *   высота — новая цель только при заметной перемене, без cancelScheduledValues каждый кадр;
 * - петли собраны из ровных кусков записей: стык перекрёстным затуханием, медленная огибающая выровнена (bakeLoop);
 * - визг шин — непрерывная петля по силе юза; мотор — engineStep (газ по разгону в игровом времени, гистерезис,
 *   три передачи, обороты и нагрузка плавно); машины потока — петля закреплена за машиной (по id), уход плавный;
 * - у петель мотора и огня нет своего фильтра, у фона общий: узлов меньше.
 */
export const LUMINA_DIR = 'golem-sfx-lumina@1'
const v3 = (id, n = 3) => Array.from({ length: n }, (_, i) => id + '-' + (i + 1))
// Разовые звуки: ключ → варианты (имена файлов без .mp3). Повторы одинаковых вариантов Lumina убраны.
export const LUM = {
  pistol: v3('pistol-9mm'), rifle: v3('assault-rifle'), shotgun: v3('pump-shotgun', 2),
  explode: ['burned-out-car-hull-single-concussive-blast-1', 'burned-out-car-hull-blast-followed-by-falling-debris-1'],
  enter: ['car-enter-door-ignition'], exit: ['car-door-open-1'],
  bump: v3('car-bumper-bump', 2), crash: ['car-crash-metal-glass-1'],
  horn: ['compact-car-horn-1'], hornBig: ['heavy-truck-horn-1'],
  skid: v3('tire-skid-halt', 2), launch: ['car-tire-skid-launch-1'],
  road: v3('concrete-footstep'), walk: v3('ceramic-tile-footstep'), grass: v3('grass-footstep'),
  sirenFar: ['slow-city-siren-loop'], sirenNear: ['quick-response-siren-loop'],
}
// Петли: мотор (холостой, под нагрузкой, ход), поток (автобус), сирена, огонь.
export const LOOPS = {
  idle: 'car-engine-idle-loop', load: 'commuter-sedan-uphill-motor-load-loop', cruise: 'commuter-sedan-suburban-cruise-loop',
  bus: 'transit-bus-steady-cruise-loop', siren: 'quick-response-siren-loop', fire: 'burning-pallet-stack-in-a-loading-yard-sustained-burn-loop',
}
// Огнестрельное оружие с записью Lumina; у темы с другим оружием (лазер, лук) выстрел прежний.
export const FIREARMS = ['pistol', 'rifle', 'shotgun']
/** Все файлы папки, что может взять город (для архива и проверки папки). */
export function luminaFiles() {
  const s = new Set()
  for (const k of Object.keys(LUM)) for (const n of LUM[k]) s.add(n + '.mp3')
  for (const k of Object.keys(LOOPS)) s.add(LOOPS[k] + '.mp3')
  return [...s].sort()
}

/** Включено ли: ?gsfx= в адресе главнее поля темы sfx: 'lumina' ('lumina-old' — вид до правки 01.12). */
export function luminaWanted(raw, search) {
  const m = /[?&]gsfx=([\w-]*)/.exec(String(search || ''))
  if (m) return /^lumina(-old)?$/.test(m[1].toLowerCase())
  return !!raw && typeof raw === 'object' && raw.sfx === 'lumina'
}
/** Адрес папки: рядом с golem-kit@1 (lib/golem-sfx-lumina@1/) или lib/ у страницы (архив игры). */
export function luminaBase(here, doc) {
  const u = String(here || '').replace(/[?#].*$/, '')
  if (/\/golem-kit@[^/]+\/[^/]*$/.test(u)) return new URL('../' + LUMINA_DIR + '/', u).href
  try { return new URL('lib/' + LUMINA_DIR + '/', doc && doc.baseURI).href } catch (_) { return null }
}

/** Тема города с звуками Lumina (новая копия) или та же тема. o: { search, base } для проверок. */
export function withLumina(T, raw, o = {}) {
  if (!T || !T.city) return T
  const search = o.search !== undefined ? o.search : typeof location !== 'undefined' ? location.search : ''
  if (!luminaWanted(raw, search)) return T
  const base = o.base || luminaBase(import.meta.url, typeof document !== 'undefined' ? document : null)
  if (!base) return T
  const list = (k) => LUM[k].map((n) => base + n + '.mp3')
  const lum = { enemyShot: list('pistol'), explode: list('explode') }
  const types = (T.weapons || []).map((g) => g && g.type)
  if (types.length && types.every((t) => FIREARMS.includes(t))) {
    lum.shot = {}
    for (const t of FIREARMS) if (types.includes(t)) lum.shot[t] = list(t)
  }
  const sfx = /[?&]gsfx=lumina-old\b/i.test(String(search || '')) ? { kind: 'lumina', base, legacy: true } : { kind: 'lumina', base }
  return { ...T, sounds: { ...(T.sounds || {}), ...lum }, sfx }
}

// ---------- мотор по оборотам (чистая логика, её проверяют тесты) ----------

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
const smooth = (lo, hi, x) => { const t = clamp((x - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t) }
// До правки 01.12 (вид lumina-old): четыре передачи, обороты сразу по скорости, после переключения падают до 0,42.
export const GEARS = [0, 0.18, 0.4, 0.66, 1.31]
/** Обороты 0..1 по скорости 0..1,3 (0 — стоит, холостой); вид до правки. */
export function engineRpm(speed) {
  const s = clamp(num(speed, 0), 0, 1.3)
  if (s < 0.02) return 0
  for (let i = 1; i < GEARS.length; i++) {
    if (s <= GEARS[i]) { const f = (s - GEARS[i - 1]) / (GEARS[i] - GEARS[i - 1]); return i === 1 ? 0.2 + 0.8 * f : 0.42 + 0.58 * f }
  }
  return 1
}
/** Смесь петель мотора: обороты r 0..1 и нагрузка l 0..1 (разгон) → громкости idle, load, cruise и скорость петель. */
export function engineMix(r, l) {
  r = clamp(num(r, 0), 0, 1); l = clamp(num(l, 0), 0, 1)
  const drive = smooth(0, 0.22, r)
  return { idle: 1 - drive * 0.85, load: drive * l, cruise: drive * (1 - 0.65 * l), rate: 0.72 + 0.62 * r, rateIdle: 1 + 0.3 * r, loud: 0.75 + 0.35 * r + 0.25 * l }
}
// Мотор после правки: три передачи (переключение вниз с запасом back), обороты после переключения не ниже 0,55 и
// плывут к цели (rpmUp/rpmDown с), газ — по разгону в игровом времени (сглажен accTc с, вкл/выкл с гистерезисом;
// на пределе скорости держится), нагрузка плавно (loadUp/loadDown с). Педаль в машине не хранится — разгон её и есть.
export const GEARS2 = [0, 0.3, 0.64, 1.31]
export const ENG = { accTc: 0.15, gasOn: 0.035, gasOff: 0.008, top: 0.93, loadUp: 0.35, loadDown: 0.5, rpmUp: 0.22, rpmDown: 0.35, back: 0.06 }
/** Шаг мотора: прежнее состояние p (или null), скорость 0..1,3, шаг игры dt с, boost — газ явно → новое состояние. */
export function engineStep(p, speed, dt, boost) {
  const s = clamp(num(speed, 0), 0, 1.3), q = p || { s, acc: 0, gas: 0, load: 0, gear: 0, rpm: 0 }
  dt = clamp(num(dt, 0), 0, 0.25)
  if (!(dt > 0)) return q
  const k = (tc) => 1 - Math.exp(-dt / tc)
  const acc = q.acc + (clamp((s - q.s) / dt, -3, 3) - q.acc) * k(ENG.accTc)
  const gas = boost || acc > (q.gas ? ENG.gasOff : ENG.gasOn) || (s > ENG.top && acc > -0.06) ? 1 : 0
  const load = q.load + (gas - q.load) * k(gas > q.load ? ENG.loadUp : ENG.loadDown)
  let gear = q.gear
  if (s < 0.02) gear = 0
  else {
    gear = Math.max(1, gear)
    while (gear < GEARS2.length - 1 && s > GEARS2[gear]) gear++
    while (gear > 1 && s < GEARS2[gear - 1] - ENG.back) gear--
  }
  const f = gear ? clamp((s - GEARS2[gear - 1]) / (GEARS2[gear] - GEARS2[gear - 1]), 0, 1) : 0
  const want = gear === 0 ? 0 : clamp((gear === 1 ? 0.15 + 0.7 * f : 0.55 + 0.42 * f) + 0.04 * load, 0, 1)
  const rpm = q.rpm + (want - q.rpm) * k(want > q.rpm ? ENG.rpmUp : ENG.rpmDown)
  return { s, acc, gas, load, gear, rpm }
}

// ---------- петли без пульсаций и щелчка на стыке (чистая логика) ----------
// Замер 01.12 (огибающая по 50 мс): у петли нагрузки в конце провал на 6 дБ (2,25–2,55 с), у хода — на 3–4 дБ
// (2,55–3,05 с), каждый круг слышен как «газовка»; у холостой после mp3 ступенька на стыке (щелчок раз в 3 с). Визг
// tire-skid-halt ровный только в начале (0–0,8 с), дальше затухает. Петля = ровные куски [файл, с, по] (0 — до края),
// сшитые перекрёстным затуханием x с, стык тоже; flat — доля выравнивания медленной огибающей (окно 0,2 с).
export const BAKE = {
  idle: { parts: [[LOOPS.idle, 0, 0]], x: 0.2, flat: 0.5 },
  load: { parts: [[LOOPS.load, 0.06, 2.2]], x: 0.25, flat: 0.7 },
  cruise: { parts: [[LOOPS.cruise, 0.05, 2.5]], x: 0.25, flat: 0.7 },
  bus: { parts: [[LOOPS.bus, 0, 0]], x: 0.3, flat: 0.5 },
  skid: { parts: [['tire-skid-halt-1', 0.03, 0.78], ['tire-skid-halt-2', 0.15, 1.0]], x: 0.12, flat: 0.8 },
}
// Перекрёстное затухание: похожие куски (тон мотора в фазе, сходство c > 0,6) — по сумме 1, иначе (шум) — по мощности;
// у тона по мощности был бы горб, в противофазе — провал (холостой ход давал провал на 7 дБ раз за круг).
const xf = (i, X, c) => { const u = i / X; return c > 0.6 ? [u, 1 - u] : [Math.sin(u * Math.PI * 0.5), Math.cos(u * Math.PI * 0.5)] }
// Сдвиг 0..range отсчётов второго куска, при котором окно w у его начала больше всего похоже на окно у a0 → [сдвиг, сходство].
function align(r, a0, b, b0, range, w) {
  let best = 0, bc = -2
  for (let s = 0; s <= range; s++) {
    let xy = 0, xx = 0, yy = 0
    for (let j = 0; j < w; j++) { const p = r[a0 + j], q = b[b0 + s + j]; xy += p * q; xx += p * p; yy += q * q }
    const c = xy / Math.sqrt(xx * yy + 1e-12)
    if (c > bc) { bc = c; best = s }
  }
  return [best, bc]
}
/** Куски (Float32Array) → одна петля: стыки кусков и круга перекрёстным затуханием x с (место стыка подбирается по
 *  сходству в пределах 30 мс), огибающая выровнена на flat. */
export function bakeLoop(parts, sr, x = 0.2, flat = 0) {
  const S = Math.round(sr * 0.03), w = Math.max(8, Math.round(sr * 0.02))
  let r = Float32Array.from(parts[0] || [])
  for (let p = 1; p < parts.length; p++) {
    const X = Math.min(Math.round(sr * x), r.length >> 2, parts[p].length >> 2), m = Math.max(0, (X >> 1) - (w >> 1))
    const [sh, c] = parts[p].length - X > S + w ? align(r, r.length - X + m, parts[p], m, S, Math.min(w, X)) : [0, 0]
    const bb = parts[p].subarray(sh), out = new Float32Array(r.length + bb.length - X)
    out.set(r.subarray(0, r.length - X))
    for (let i = 0; i < X; i++) { const [gi, go] = xf(i, X, c); out[r.length - X + i] = r[r.length - X + i] * go + bb[i] * gi }
    out.set(bb.subarray(X), r.length)
    r = out
  }
  // Круг: петля длиной N, начало плавно переходит в продолжение конца (y[N-1] → y[0] = r[N]); N — по сходству r[N..] с r[0..].
  const X = Math.min(Math.round(sr * x), r.length >> 2), m = Math.max(0, (X >> 1) - (w >> 1)), N0 = r.length - X - S
  const [sh, c] = N0 > X ? align(r, m, r, N0 + m, S, Math.min(w, X)) : [S, 0]
  const N = Math.max(1, N0 + sh), y = r.slice(0, N)
  for (let i = 0; i < X && N + i < r.length; i++) { const [gi, go] = xf(i, X, c); y[i] = r[i] * gi + r[N + i] * go }
  return flat > 0 ? flatten(y, sr, flat) : y
}
// Медленная огибающая к среднему: блоки по 10 мс, окно ±0,1 с по кругу петли, усиление (среднее/огибающая)^k в 0,5..2.
function flatten(y, sr, k) {
  const B = Math.max(1, Math.round(sr * 0.01)), nb = Math.max(1, Math.ceil(y.length / B)), e = new Float64Array(nb), W = 10
  let tot = 0
  for (let b = 0; b < nb; b++) { let s = 0, n = 0; for (let i = b * B; i < Math.min(y.length, (b + 1) * B); i++, n++) s += y[i] * y[i]; e[b] = s / Math.max(1, n); tot += e[b] }
  const mean = Math.sqrt(tot / nb), g = new Float32Array(nb)
  for (let b = 0; b < nb; b++) {
    let s = 0
    for (let j = -W; j <= W; j++) s += e[(((b + j) % nb) + nb) % nb]
    g[b] = clamp(Math.pow(mean / Math.max(1e-6, Math.sqrt(s / (2 * W + 1))), k), 0.5, 2)
  }
  const out = new Float32Array(y.length)
  for (let i = 0; i < y.length; i++) {
    const f = i / B - 0.5, b0 = Math.floor(f), w = f - b0, ga = g[((b0 % nb) + nb) % nb], gb = g[(b0 + 1) % nb]
    out[i] = y[i] * (ga + (gb - ga) * w)
  }
  return out
}

// ---------- звук в браузере ----------

// Уровни петель (громкость шины до ползунка «Звуки»); мотор своей машины умножается на vol из city-feel (0,4).
// Разовые сведение выравнивает по роли (мир −14 дБ), поэтому шаги, двери и визг тише множителем: замер demo-sfx-city.html.
// skidLoop — петля визга (идёт мимо сведения, прямо в шину): по замеру огибающей на уровне прежнего разового визга.
export const LV = { engine: 1.3, traffic: 0.3, trafficR: 26, bed: 0.06, bedBase: 0.012, siren: 0.22, sirenR: 70, fire: 0.35, fireR: 32, step: 0.13, skid: 0.3, skidLoop: 0.65, door: 0.3, horn: 0.6 }
// Пауза игры: столько кадров подряд без шага игры — петли гаснут (подвисание кадров не даёт, его не считаем).
export const PAUSE_FRAMES = 30

export function makeLuminaBank(G, base, opt = {}) {
  const SND = G && G.sound, LEG = !!opt.legacy
  const A = () => (SND && SND._core && SND._core.A && SND._core.A.ctx && SND._core.A.sfx ? SND._core.A : null)
  const LITE = (() => { try { const n = globalThis.navigator; return !!(G.isTouch && n && n.hardwareConcurrency && n.hardwareConcurrency <= 4) } catch (_) { return false } })()
  const url = (n) => base + n + '.mp3'
  const bytes = {}, decoded = {}, bufs = {}, said = {}, live = new Set(), shared = {}
  const warn = (k, e) => { if (said[k]) return; said[k] = 1; try { console.warn('[golem-kit] lumina ' + k, e) } catch (_) {} }
  // Файлы петли: куски BAKE (после правки) или сама запись (вид до правки).
  const filesOf = (k) => (!LEG && BAKE[k] ? BAKE[k].parts.map((p) => p[0]) : LOOPS[k] ? [LOOPS[k]] : [])
  // Разовые качаются сразу (сведение набора разберёт их с первым жестом), петли — сюда же, разбор свой.
  try { if (SND && SND.preload) SND.preload(Object.keys(LUM).flatMap((k) => LUM[k].map(url))) } catch (e) { warn('preload', e) }
  for (const k of [...Object.keys(LOOPS), 'skid']) {
    if (LITE && (k === 'load' || k === 'fire')) continue
    for (const f of filesOf(k)) {
      if (bytes[f]) continue
      try { bytes[f] = fetch(url(f)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + f); return r.arrayBuffer() }) } catch (e) { bytes[f] = Promise.reject(e) }
      bytes[f].catch((e) => warn(f, e))
    }
  }
  const decode = (a, f) => decoded[f] || (decoded[f] = bytes[f].then((ab) => new Promise((ok, bad) => { const p = a.ctx.decodeAudioData(ab.slice(0), ok, bad); if (p && p.then) p.then(ok, bad) })))
  // Буфер петли с первым AudioContext: запечённый из кусков или запись с подрезанными краями (тишина кодера mp3).
  function buf(k) {
    if (bufs[k] !== undefined) return bufs[k] || null
    const fs = filesOf(k), a = A()
    if (!fs.length || !fs.every((f) => bytes[f]) || !a) return null
    bufs[k] = null
    Promise.all(fs.map((f) => decode(a, f))).then((bs) => {
      const B = !LEG && BAKE[k]
      if (!B) { bufs[k] = { b: bs[0], ...edges(bs[0]) }; return }
      const sr = bs[0].sampleRate, y = bakeLoop(bs.map((b, i) => cut(b, B.parts[i][1], B.parts[i][2])), sr, B.x, B.flat)
      const b = a.ctx.createBuffer(1, y.length, sr)
      b.getChannelData(0).set(y)
      bufs[k] = { b, start: 0, end: y.length / sr }
    }).catch((e) => { bufs[k] = false; warn('decode ' + k, e) })
    return null
  }
  function one(key, o) {
    if (!SND || !SND.playFile || !LUM[key]) return false
    try { return SND.playFile(LUM[key].map(url), o || {}) } catch (e) { warn('play ' + key, e); return false }
  }
  // Пауза игры: кадры идут (requestAnimationFrame), а set не зовут PAUSE_FRAMES кадров — петли гаснут; следующий set
  // заведёт их заново. Подвисание (кадров нет) сюда не попадает.
  let idle = 0, watching = false
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null
  function watch() {
    if (!live.size) { watching = false; return }
    if (++idle >= PAUSE_FRAMES) { for (const v of [...live]) v.release(0.1); watching = false; return }
    raf(watch)
  }
  let warm = false
  function beat() {
    idle = 0
    // С первым шагом при живом звуке разбираем все петли сразу: визг и мотор не ждут разбора в первый раз.
    if (!warm && A()) { warm = true; for (const k of [...Object.keys(LOOPS), 'skid']) buf(k) }
    if (!watching && raf && !LEG) { watching = true; raf(watch) }
  }
  // Общий срез верхов (фон улицы): один фильтр на все петли с ним.
  function lowpass(a, f) {
    const c = a.ctx
    if (shared[f] && shared[f].context === c) return shared[f]
    const n = c.createBiquadFilter()
    n.type = 'lowpass'; n.Q.value = 0.5; n.frequency.value = f; n.connect(a.sfx)
    return (shared[f] = n)
  }
  // Петля: источник → (свой срез верхов: o.filter, или общий o.via Гц) → громкость → шина звуков.
  // set(громкость, скорость, срез) каждый шаг: цель громкости плавно (o.tc с), новая — только при заметной перемене.
  function loop(k, o = {}) {
    const v = { src: null, f: null, g: null, vol: -1, rate: -1, cut: -1, quiet: 0 }
    const own = LEG || !!o.filter, tc = num(o.tc, 0.12), tcOff = num(o.tcOff, tc)
    v.set = (vol, rate = 1, cutHz = 0) => {
      beat()
      const a = A()
      if (!a) return
      const c = a.ctx, t = c.currentTime
      vol = clamp(num(vol, 0), 0, 2); rate = clamp(num(rate, 1), 0.3, 2.5); cutHz = clamp(num(cutHz, 0) || 18000, 200, 18000)
      if (!v.src) {
        const B = buf(k)
        if (!B || vol < (LEG ? 0.0005 : 0.002)) return
        v.src = c.createBufferSource(); v.g = c.createGain(); v.f = own ? c.createBiquadFilter() : null
        v.src.buffer = B.b; v.src.loop = true; v.src.loopStart = B.start; v.src.loopEnd = B.end; v.g.gain.value = 0.0001
        v.src.playbackRate.value = rate
        if (v.f) { v.f.type = 'lowpass'; v.f.Q.value = 0.5; v.f.frequency.value = cutHz; v.src.connect(v.f); v.f.connect(v.g) } else v.src.connect(v.g)
        v.g.connect(o.via && !LEG ? lowpass(a, o.via) : a.sfx)
        v.src.start(t, B.start + Math.random() * (B.end - B.start) * 0.9)
        v.vol = v.rate = v.cut = -1; v.quiet = 0
        live.add(v)
      }
      const g = v.g.gain
      if (LEG) {
        // Вид до правки: отмена и цель каждый шаг, без следующего шага за 0,4 с — тишина.
        g.cancelScheduledValues(t); g.setTargetAtTime(Math.max(0.0001, vol), t, 0.08); g.setTargetAtTime(0.0001, t + 0.4, 0.12)
        v.src.playbackRate.setTargetAtTime(rate, t, 0.06); v.f.frequency.setTargetAtTime(cutHz, t, 0.06)
        return
      }
      if (Math.abs(vol - v.vol) > 0.002 + v.vol * 0.03) { g.setTargetAtTime(Math.max(0.0001, vol), t, vol > v.vol ? tc : tcOff); v.vol = vol }
      if (Math.abs(rate - v.rate) > 0.003) { v.src.playbackRate.setTargetAtTime(rate, t, 0.1); v.rate = rate }
      if (v.f && Math.abs(cutHz - v.cut) > 30 + v.cut * 0.03) { v.f.frequency.setTargetAtTime(cutHz, t, 0.12); v.cut = cutHz }
      // Тихая дольше 2 с — не держим (заведётся заново, когда понадобится).
      v.quiet = vol < 0.002 ? v.quiet || t : 0
      if (v.quiet && t - v.quiet > 2) v.release(0.05)
    }
    // Плавно в тишину за ~4 tc и освободить узлы.
    v.release = (sec = 0.25) => {
      if (!v.src) return
      const a = A(), s = v.src, g = v.g
      v.src = null; live.delete(v)
      try {
        if (a) { const t = a.ctx.currentTime; if (LEG) g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, sec); s.stop(t + sec * 6 + 0.05) } else s.stop()
      } catch (_) {}
    }
    v.stop = () => v.release(0.08)
    return v
  }
  // Мотор своей машины: как Golem.sound.engine (set(скорость 0..1, газ?, шаг игры dt), stop()), три петли по оборотам.
  function engine(o) {
    const k = clamp(num(o && o.vol, 1), 0, 2) * LV.engine
    const idleL = loop('idle', { tc: 0.12 }), load = LITE ? null : loop('load', { tc: 0.12 }), cruise = loop('cruise', { tc: 0.12 })
    let st = null, wall = 0, sp = 0, lt = 0, l = 0
    const h = { kind: 'car', lumina: true }
    h.set = (speed, boost, dt) => {
      const a = A()
      if (!a) return h
      let r, m
      if (LEG) {
        // Вид до правки: нагрузка из скорости по часам звука (шаг часов неровный — нагрузка скачет).
        const t = a.ctx.currentTime, d = lt ? clamp(t - lt, 0, 0.25) : 0, s = clamp(num(speed, 0), 0, 1.3)
        lt = t
        const dv = d > 0 ? (s - sp) / d : 0
        sp = s
        l += (clamp(dv * 2.5 + (boost ? 0.6 : 0), 0, 1) - l) * Math.min(1, d * 5)
        r = engineRpm(s); m = engineMix(r, l)
      } else {
        // Шаг игры; без него (страница сравнения) — по часам страницы, не по часам звука.
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
        const d = typeof dt === 'number' && dt >= 0 ? dt : wall ? (now - wall) / 1000 : 0
        wall = now
        st = engineStep(st, speed, d, !!boost)
        r = st.rpm; l = st.load; m = engineMix(r, l)
      }
      const v = k * m.loud
      idleL.set(v * m.idle, m.rateIdle)
      if (load) load.set(v * m.load, m.rate)
      cruise.set(v * (load ? m.cruise : m.cruise + m.load), m.rate)
      h.rpm = r; h.load = l; h.gear = st ? st.gear : 0
      return h
    }
    h.stop = () => { idleL.stop(); if (load) load.stop(); cruise.stop(); st = null; wall = 0 }
    return h
  }
  return { one, loop, engine, LITE, LEG, url, live }
}

const HEAVY = /bus|truck|lorry|van|fire/
/** Ближние машины: [{ c, d }] по расстоянию до (x, z), не дальше r, без своей и стоящих. */
export function nearCars(cars, x, z, r, mine, n) {
  return (cars || []).filter((c) => c && c !== mine && !c.dead && Math.abs(c.v) > 1).map((c) => ({ c, d: Math.hypot(c.x - x, c.z - z) }))
    .filter((q) => q.d < r).sort((a, b) => a.d - b.d).slice(0, n)
}
/**
 * Какие машины звучат: голоса закреплены за машинами (ids — кто звучит сейчас), n голосов, near — n+1 ближних [{ c, d }].
 * Машина держит голос, пока она среди near; новая из n ближних занимает свободный голос, а занятый забирает, только
 * если заметно ближе той, что ушла из n ближних (d < 0,75 её): на границе две машины не перекидывают голос каждый кадр.
 * → { keep: [id] (звучат дальше и новые), drop: [id] (гаснут) }
 */
export function trafficVoices(ids, near, n) {
  const top = near.slice(0, n), dist = new Map(near.map((q) => [q.c.id, q.d]))
  const keep = ids.filter((id) => dist.has(id)), drop = ids.filter((id) => !dist.has(id))
  for (const q of top) {
    const id = q.c.id
    if (keep.includes(id)) continue
    if (keep.length >= n) {
      const out = keep.filter((x) => !top.some((t) => t.c.id === x)).sort((a, b) => dist.get(b) - dist.get(a))[0]
      if (out === undefined || !(q.d < dist.get(out) * 0.75)) continue
      keep.splice(keep.indexOf(out), 1); drop.push(out)
    }
    keep.push(id)
  }
  return { keep, drop }
}
/** Звучит ли сирена машины: пожарная с сиреной, полиция в погоне, событие siren за последние 2,5 с. */
export const sirenOn = (c, stars, last, now) => !!c && !c.dead && (!!c.siren || (stars > 0 && c.ctl === 'cop') || now - num(last, -99) < 2.5)
/** Сила визга 0..1,2 по сносу slip (м/с): с 3 м/с, держится до 2,6 (гистерезис: юз тормозом даёт ровно 3,3). */
export const skidWant = (slip, on) => (slip > (on ? 2.6 : 3) ? clamp(0.45 + (slip - 3) * 0.12, 0.4, 1.2) : 0)

// Улица на звуках Lumina для genre-topdown-city-sound.js: update каждый шаг, play на события города (true — звук дан).
export function makeLuminaStreet(G, base, opt = {}) {
  const lb = makeLuminaBank(G, base, opt), R = Math.random, LEG = lb.LEG
  // Фон: две петли через один общий срез верхов (до правки — свой фильтр у каждой).
  const bed = lb.LITE ? [lb.loop('bus', { via: 560, tc: 0.5 })] : [lb.loop('bus', { via: 560, tc: 0.5 }), lb.loop('cruise', { via: 560, tc: 0.5 })]
  const NT = lb.LITE ? 1 : 2, tv = new Map(), legacyTraffic = Array.from({ length: NT }, () => lb.loop('cruise'))
  const siren = lb.loop('siren', { filter: true, tc: 0.15 }), fire = lb.loop('fire', { tc: 0.3 }), skid = lb.loop('skid', { tc: 0.05, tcOff: 0.12 }), marks = new Map()
  let clock = 0, skidT = 0, skidK = 0, hornT = 6, farT = 25 + R() * 25, cars = []
  const fall = (d, r) => clamp(1 - d / r, 0, 1)
  const cutAt = (d, r) => 1800 + 16000 * fall(d, r) ** 2
  const carVol = (q) => [LV.traffic * fall(q.d, LV.trafficR) ** 2, 0.7 + 0.5 * Math.min(1, Math.abs(q.c.v) / 17), cutAt(q.d, LV.trafficR)]
  // Моторы ближних машин потока: петля хода за машиной (по id), выше с скоростью, глуше вдали; ушла — гаснет плавно.
  function traffic(near) {
    if (LEG) { legacyTraffic.forEach((v, i) => { const q = near[i]; if (q) v.set(...carVol(q)); else v.stop() }); return }
    const { keep, drop } = trafficVoices([...tv.keys()], near, NT)
    for (const id of drop) { tv.get(id).release(0.35); tv.delete(id) }
    for (const id of keep) if (!tv.has(id)) tv.set(id, lb.loop('cruise', { filter: true, tc: 0.25, tcOff: 0.3 }))
    for (const q of near) { const v = tv.get(q.c.id); if (v) v.set(...carVol(q)) }
  }
  // Визг шин своей машины: снос вбок или юз; до правки — разовый визг раз в 1,05 с, после — ровная петля по силе юза.
  function tires(dt, st) {
    if (LEG) {
      if (st.slip > 3 && st.mine) {
        if ((skidT -= dt) <= 0) { skidT = 1.05; lb.one(Math.abs(st.mine.v) < 4 ? 'launch' : 'skid', { vol: LV.skid * clamp(0.5 + (st.slip - 3) * 0.12, 0.4, 1.2), event: 'drift' }) }
      } else skidT = 0
      return
    }
    const want = st.mine ? skidWant(num(st.slip, 0), skidK > 0.05) : 0
    skidK += (want - skidK) * (1 - Math.exp(-clamp(num(dt, 0), 0, 0.25) / (want > skidK ? 0.04 : 0.12)))
    const v = st.mine ? Math.abs(num(st.mine.v, 0)) : 0
    if (skidK > 0.01) skid.set(LV.skidLoop * skidK, v < 4 ? 0.82 : 0.88 + 0.2 * Math.min(1, v / 17))
    else skid.release(0.12)
  }
  function update(dt, st, trafficLvl) {
    clock += dt
    cars = st.cars || []
    const x = st.x, z = st.z, lv = LV.bedBase + LV.bed * clamp(num(trafficLvl, 0), 0, 1.5)
    bed[0].set(lv, 0.8, 650)
    if (bed[1]) bed[1].set(lv * 0.6, 0.62, 480)
    const near = nearCars(cars, x, z, LV.trafficR, st.mine, NT + (LEG ? 0 : 1))
    traffic(near)
    // Сирена ближней машины, у которой она звучит.
    let sq = null
    for (const c of cars) if (sirenOn(c, st.stars, marks.get(c.id), clock)) { const d = Math.hypot(c.x - x, c.z - z); if (d < LV.sirenR && (!sq || d < sq.d)) sq = { c, d } }
    if (sq) siren.set(LV.siren * (0.15 + 0.85 * fall(sq.d, LV.sirenR) ** 1.5), 1, cutAt(sq.d, LV.sirenR)); else if (LEG) siren.stop(); else siren.release(0.3)
    // Огонь: горящая машина громко, тлеющий остов тише.
    let fq = 0
    for (const c of cars) { const k = c.burn > 0 ? 1 : c.smolder ? 0.45 : 0; if (k) fq = Math.max(fq, k * fall(Math.hypot(c.x - x, c.z - z), LV.fireR) ** 2) }
    if (fq > 0.002) fire.set(LV.fire * fq, 1); else if (LEG) fire.stop(); else fire.release(0.4)
    tires(dt, st)
    // Гудок ближней машины изредка; сирена вдали без погони.
    if ((hornT -= dt) <= 0) { hornT = 7 + R() * 12; if (near[0] && near[0].d < 22) horn(near[0].c, { vol: 0.5, dist: near[0].d }) }
    if (!sq && (farT -= dt) <= 0) { farT = 30 + R() * 35; lb.one('sirenFar', { vol: 0.5, dist: 55 + R() * 30, far: 110, event: 'siren' }) }
  }
  function horn(c, o) { return lb.one(c && HEAVY.test((c.kind || '') + ' ' + (c.model || '')) ? 'hornBig' : 'horn', { ...o, vol: num(o && o.vol, 0.5) * LV.horn, event: 'horn' }) }
  function play(key, o = {}, e) {
    switch (key) {
      case 'horn': horn(e && cars.find((c) => c.id === e.car), o); return true
      case 'siren':
        if (e && e.car) { marks.set(e.car, clock); return true }
        lb.one('sirenNear', { vol: num(o.vol, 0.6) * 0.6, event: 'siren' }); return true
      case 'crash': { const k = e ? num(e.k, 5) : 5; lb.one(k < 6 ? 'bump' : 'crash', { ...o, vol: num(o.vol, 0.6) * (k < 6 ? 0.7 + k * 0.06 : 1), event: 'crash' }); return true }
      case 'enter': lb.one('enter', { vol: LV.door * 1.2, event: 'door' }); return true
      case 'exit': lb.one('exit', { vol: LV.door, event: 'door' }); return true
      default: return false
    }
  }
  function step(surface, run) { return lb.one(surface === 'road' ? 'road' : surface === 'grass' ? 'grass' : 'walk', { vol: LV.step * (run ? 1.15 : 1), event: 'step' }) }
  function stop() {
    for (const v of [...bed, ...legacyTraffic, ...tv.values(), siren, fire, skid]) v.stop()
    tv.clear(); skidK = 0
  }
  return { update, play, step, stop, engine: lb.engine, bank: lb }
}

// Края записи без тишины кодера: не дальше 60 мс с каждой стороны.
function edges(b) {
  const d = b.getChannelData(0), rate = b.sampleRate, lim = Math.min(d.length >> 2, Math.round(rate * 0.06))
  let a = 0, e = d.length
  while (a < lim && Math.abs(d[a]) < 1e-4) a++
  while (d.length - e < lim && e > a + 1 && Math.abs(d[e - 1]) < 1e-4) e--
  return { start: a / rate, end: e / rate }
}
// Кусок записи [от, до] с (0 — до края), внутри краёв без тишины кодера.
function cut(b, from, to) {
  const e = edges(b), sr = b.sampleRate, d = b.getChannelData(0)
  const a = Math.round(Math.max(e.start, num(from, 0)) * sr), z = Math.round((to > 0 ? Math.min(e.end, to) : e.end) * sr)
  return d.subarray(a, Math.max(a + 2, Math.min(d.length, z)))
}
