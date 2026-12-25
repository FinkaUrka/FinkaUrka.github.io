/*
 * audio-voices.js: сведение звуков golem-kit@1 (27.11.2026). Чистая логика без Web Audio.
 *
 * Обычный скрипт: кладёт GolemVoices в глобальный объект. Подключать не нужно: audio.js ставит его
 * рядом с собой сам (как набор ставит audio.js). Нет файла — audio.js сводит по-прежнему.
 * Зачем: в играх людей звук превращался в шум. Один общий предел в 28 голосов заполнялся выстрелами
 * с эхом за три секунды, и дальше пропадали все новые звуки; «очередь» из семи выстрелов играла на
 * каждый щелчок пистолета; вой на 6 с копился на каждом выстреле врага; рык был громче выстрела.
 * Устроено по Godot 4 (docs/golem-engine-godot-2026-11-27.md, раздел 2.1):
 *   - голоса по ключу звука (max_polyphony): у звука свой предел копий, лишняя самая старая гаснет;
 *   - роли вместо общей кучи: оружие, попадания, голоса, мир, интерфейс; у роли свой предел голосов
 *     и пауза, при переполнении вытесняется старый звук низкой роли, новый не теряется;
 *   - разбор файла при загрузке (импорт WAV: trim, normalize): тишина по краям, громкость, всплески;
 *   - «очередь» в файле (три и больше всплеска с ровным шагом): одиночному выстрелу один всплеск;
 *   - длинный звук на частом событии режется по роли и не повторяется раньше доли своей длины;
 *   - расстояние (AudioStreamPlayer3D): вдали срез верхов, за пределом дальности тишина;
 *   - варианты (AudioStreamRandomizer): список файлов, выбор без повтора подряд; таблица по оружию.
 * Тесты под node: tests/golemAudioVoices.test.mjs.
 */
;(function (root) {
  'use strict'
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
  const toDb = (v) => 20 * Math.log10(Math.max(v, 1e-9))
  const toLin = (d) => Math.pow(10, d / 20)
  // Запись таблицы по своему ключу: роль и событие приходят из кода игры, ключи прототипа (constructor) не роли.
  const own = (o, k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)

  // Вытесненный голос гаснет за это время (Godot останавливает сразу; у нас без щелчка).
  const FADE = 0.035
  // Голосов разом на всё (на слабом телефоне LITE).
  const TOTAL = 20, TOTAL_LITE = 12
  // Настройки, которые меняет страница прослушивания. tail: за куском «очереди» (один выстрел) идёт
  // затухание последнего выстрела записи, чтобы выстрел не обрывался щелчком.
  const TUNE = { tail: true }

  // Роли. prio: важность (при общем переполнении гаснет старый звук меньшей). max: голосов роли разом.
  // poly: копий одного звука. gap: пауза одного звука, с. len: предел длины, с (длиннее гаснет к пределу).
  // hold: звук не повторяется раньше этой доли своей громкой части. level: громкость самого громкого
  // окна 50 мс, дБ (к ней выравнивается файл). short: роль коротких звуков: тянущийся файл на ней
  // (вой на выстреле) играет по правилам голоса.
  const ROLES = {
    weapon: { prio: 4, max: 6, poly: 2, gap: 0.03, len: 1.4, hold: 0, level: -9, short: true },
    impact: { prio: 3, max: 6, poly: 2, gap: 0.04, len: 1.2, hold: 0, level: -12, short: true },
    voice: { prio: 2, max: 3, poly: 1, gap: 0.25, len: 2.6, hold: 0.5, level: -15, short: false },
    world: { prio: 1, max: 5, poly: 2, gap: 0.05, len: 4, hold: 0.15, level: -14, short: false },
    ui: { prio: 5, max: 4, poly: 2, gap: 0.03, len: 8, hold: 0, level: -13, short: false },
  }
  // Уровни: удар короткий, голос тянется секунды, поэтому при одной громкости окна голос слышен громче
  // выстрела. Замер игр 27.11: рык был громче выстрела на 4–9 дБ; теперь голос на 6 дБ тише оружия.
  const ROLE_NAMES = Object.keys(ROLES)
  // Тянущийся звук: громкая часть дольше этого, с.
  const LONG_BODY = 1.2

  // Событие темы движка → роль (ключи sounds всех движков жанров, включая 2D экшен-RPG genre-rpg.js).
  const EVENTS = {}
  const roles = (role, keys) => { for (const k of keys.split(' ')) EVENTS[k] = role }
  roles('weapon', 'shot shoot enemyShot melee attack swing whoosh throw special super')
  roles('impact', 'hit crit heavy block headshot kill stomp clash crash bossHit brick crate ice chain jelly stun bomb')
  roles('voice', 'hurt boss ko raid')
  roles('world', 'explode door jump land dash roll fall drift boost step spring slide trap drop demolish build reload go chest horn siren engine')
  roles('ui', 'cash pickup coin gold item potion equip levelup quest bossDown win lose wave checkpoint lap round fight select star combo match swap bad deny income done bonus gate grow loss place shuffle line color event')
  // Особое у события. one: событие это один удар, из «очереди» в файле берётся один всплеск
  // ('first' всегда первый, 'next' по кругу). boost: громче или тише роли, дБ.
  const EVENT_RULES = {
    shot: { one: 'first' }, shoot: { one: 'first' }, enemyShot: { one: 'first', boost: -2 },
    step: { one: 'next' }, coin: { one: 'next' },
    boss: { boost: 3 }, win: { boost: 2 }, lose: { boost: 2 }, explode: { boost: 3 },
    // Город: гудок и сирена звучат часто и со всех сторон, мотор фоном: тише роли.
    horn: { boost: -4 }, siren: { boost: -5 }, engine: { boost: -8 },
  }
  // Роль по словам имени файла (игра без движка зовёт playFile без события).
  const GUESS = [
    ['weapon', /(^|[-_])(shots?|gun|gunshot|rifle|pistol|shotgun|burst|laser|blaster|cannon|musket|bow|arrow|crossbow|sword|swing|slash|whoosh|fire|firing)([-_]|$)/],
    ['voice', /(^|[-_])(growl|snarl|roar|howl|bellow|scream|grunt|voice|laugh|moan|cry|shout|bark|screech|hiss|groan|yell)([-_]|$)/],
    ['impact', /(^|[-_])(hit|impact|punch|kick|smack|thud|slam|crack|crunch|clang|stab|smash)([-_]|$)/],
    ['ui', /(^|[-_])(click|ui|button|coin|pickup|beep|chime|fanfare|jingle|ding|bonus|win|lose|levelup|notify|select|pop)([-_]|$)/],
  ]
  // Синтез набора (Golem.sound.play): роль по имени звука, прочее мир.
  const SYNTH = {}
  const synth = (role, keys) => { for (const k of keys.split(' ')) SYNTH[k] = role }
  synth('weapon', 'shoot pistol rifle shotgun musket bow laser cannon swing')
  synth('impact', 'hit hit_flesh hit_metal hit_wood hit_stone kill hurt explode debris crash')
  synth('voice', 'boss')
  synth('ui', 'coin powerup win lose click tap back open deny buy score combo gem heal levelup fanfare gate_good gate_bad gain loss pop magic')

  const slugOf = (path) => String(path || '').replace(/[?#].*$/, '').replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '').toLowerCase()
  // Роль звука: названная в вызове, по событию темы, по имени файла; иначе мир.
  function roleOf(role, event, path) {
    if (own(ROLES, role)) return role
    if (own(EVENTS, event)) return own(EVENTS, event)
    const s = slugOf(path)
    if (s) for (const [r, re] of GUESS) if (re.test(s)) return r
    return 'world'
  }
  const roleOfName = (name) => own(SYNTH, name) || 'world'

  // ---------- голоса ----------

  // Распорядитель голосов. admit({ key, role, at, dur, poly, gap, prio, max }) → { ok, id, stop, why }:
  // ok false только из-за паузы звука (why 'gap'); иначе новый звук играет, а stop называет голоса,
  // которые надо погасить: лишняя старая копия звука, старый голос роли, при общем переполнении
  // самый старый звук самой низкой роли.
  function createMixer(o) {
    const total = Math.max(2, Math.round(num(o && o.total, TOTAL)))
    let live = [], seq = 0
    const last = {}
    const st = { played: 0, stolen: 0, skipped: 0, peak: 0 }
    const sweep = (now) => { live = live.filter((v) => v.end > now) }
    const oldest = (list) => list.reduce((a, b) => (b.t0 < a.t0 || (b.t0 === a.t0 && b.id < a.id) ? b : a))
    function admit(q) {
      const role = own(ROLES, q.role) ? q.role : 'world', R = ROLES[role]
      const at = num(q.at, 0), key = String(q.key)
      sweep(num(q.now, at))
      const gap = Math.max(0, num(q.gap, R.gap))
      if (last[key] !== undefined && at - last[key] < gap && at >= last[key]) { st.skipped++; return { ok: false, id: 0, stop: [], why: 'gap' } }
      const out = []
      const drop = (v) => { out.push(v.id); live.splice(live.indexOf(v), 1) }
      const poly = Math.max(1, Math.round(num(q.poly, R.poly)))
      for (let same = live.filter((v) => v.key === key); same.length >= poly; same = live.filter((v) => v.key === key)) drop(oldest(same))
      const max = Math.max(1, Math.round(num(q.max, R.max)))
      for (let mine = live.filter((v) => v.role === role); mine.length >= max; mine = live.filter((v) => v.role === role)) drop(oldest(mine))
      while (live.length >= total) {
        const low = Math.min(...live.map((v) => v.prio))
        drop(oldest(live.filter((v) => v.prio === low)))
      }
      const v = { id: ++seq, key, role, prio: num(q.prio, R.prio), t0: at, end: at + Math.max(0.01, num(q.dur, 0.2)) }
      live.push(v)
      last[key] = at
      st.played++
      st.stolen += out.length
      if (live.length > st.peak) st.peak = live.length
      return { ok: true, id: v.id, stop: out, why: '' }
    }
    return {
      admit,
      // Длина стала известна после запуска (синтез): конец голоса.
      end(id, t) { const v = live.find((x) => x.id === id); if (v) v.end = t },
      count(now) { if (now !== undefined) sweep(now); return live.length },
      list() { return live.map((v) => ({ id: v.id, key: v.key, role: v.role, t0: v.t0, end: v.end })) },
      stats() { return { played: st.played, stolen: st.stolen, skipped: st.skipped, peak: st.peak, total } },
      reset() { live = []; for (const k of Object.keys(last)) delete last[k]; st.played = st.stolen = st.skipped = st.peak = 0 },
    }
  }

  // ---------- разбор файла ----------

  // «Очередь»: три и больше всплеска с ровным шагом (каждый шаг в пределах 30 % от среднего по ряду).
  // Ряд продолжается, пока следующий всплеск не дальше 1,6 шага (последний выстрел очереди часто
  // запаздывает); всплеск дальше (щелчок перезарядки через две секунды) в очередь не входит.
  // → { step, n, slices: [[от, до]] по выстрелу, tail: [от, до] последний выстрел очереди со своим
  // затуханием, span: длина очереди }.
  function burstOf(on, bodyEnd) {
    if (on.length < 3) return null
    const gaps = on.slice(1).map((t, i) => t - on[i])
    const sorted = gaps.slice().sort((a, b) => a - b), med = sorted[sorted.length >> 1]
    if (!(med >= 0.04 && med <= 0.7)) return null
    const ok = gaps.map((g) => Math.abs(g - med) <= med * 0.3)
    let best = [0, 0]
    for (let i = 0, from = -1; i <= ok.length; i++) {
      if (ok[i] && from < 0) from = i
      if (!ok[i] && from >= 0) { if (i - from > best[1] - best[0]) best = [from, i]; from = -1 }
    }
    const a = best[0]
    let b = best[1]
    if (b - a < 2) return null
    let step = 0
    for (let i = a; i < b; i++) step += gaps[i]
    step /= b - a
    while (b < gaps.length && gaps[b] <= step * 1.6) b++
    const slices = []
    for (let i = a; i < b; i++) slices.push([on[i], on[i + 1]])
    // until: где кончается затухание последнего выстрела, если дальше в файле есть ещё звук (0: до конца файла)
    const until = b + 1 < on.length ? on[b + 1] - 0.01 : 0
    return { step, n: b - a + 1, slices, tail: [on[b], Math.min(until || Infinity, Math.max(bodyEnd, on[b] + 0.05))], until, span: on[b] - on[a] + step }
  }

  // Разбор звука (канал или каналы Float32Array) → { sec, start, end, peak, loud, body, onsets, burst }.
  // start и end: звук без тишины по краям, с; loud: самое громкое окно 50 мс, дБ; body: конец громкой
  // части (выше 10 % пика) от начала файла, с; onsets: всплески (удары, выстрелы), с.
  function analyze(chans, rate) {
    const ch = (Array.isArray(chans) ? chans : [chans]).filter((c) => c && c.length)
    const sr = num(rate, 44100)
    const len = ch.length ? ch[0].length : 0, sec = len / sr
    const none = { sec, start: 0, end: sec, peak: 0, loud: -120, body: 0, onsets: [], burst: null }
    const n = Math.min(len, Math.round(sr * 20)) // дальше 20 с не смотрим: это уже музыка или обстановка
    const W = Math.max(1, Math.round(sr * 0.005)), m = Math.floor(n / W)
    if (!m) return none
    const env = new Float32Array(m)
    let peak = 0, epk = 0
    for (let k = 0; k < m; k++) {
      let s = 0
      for (const c of ch) for (let i = k * W, e = i + W; i < e; i++) { const x = c[i]; s += x * x; const a = x < 0 ? -x : x; if (a > peak) peak = a }
      const r = Math.sqrt(s / (W * ch.length))
      env[k] = r
      if (r > epk) epk = r
    }
    if (!(epk > 1e-5)) return none
    // Начало по 1,5 % пика (удар без задержки кодера mp3), конец по 0,5 % (тихий хвост эха остаётся).
    let a = 0, b = m - 1
    while (a < m && env[a] <= epk * 0.015) a++
    while (b > a && env[b] <= epk * 0.005) b--
    const at = (k) => (k * W) / sr
    const start = Math.max(0, at(a) - 0.004), end = Math.min(sec, at(b + 1) + 0.02)
    let loud = 0
    for (let k = 0; k < m; k++) {
      let s = 0, c = 0
      for (let j = k; j < k + 10 && j < m; j++) { s += env[j] * env[j]; c++ }
      const r = Math.sqrt(s / Math.max(c, 10))
      if (r > loud) loud = r
    }
    let bodyK = a
    for (let k = b; k > a; k--) if (env[k] > epk * 0.1) { bodyK = k; break }
    const body = at(bodyK + 1)
    const onsets = []
    let lastK = -100
    for (let k = 0; k < m; k++) {
      let prev = 0
      for (let j = 1; j <= 6; j++) prev += k - j >= 0 ? env[k - j] : 0
      prev /= 6
      if (env[k] > epk * 0.25 && env[k] > prev * 2.5 && (k - lastK) * 0.005 > 0.04) { onsets.push(at(k)); lastK = k }
    }
    return { sec, start, end, peak, loud: toDb(loud), body, onsets, burst: burstOf(onsets, body) }
  }

  // Как сыграть разобранный файл. o: { role, event, auto, single, learned, n, max, poly, gap }.
  // auto: автоматическое оружие (выстрелы «очереди» по кругу, темп даёт стрельба игры); single:
  // одиночное; learned: звук-очередь без события уже повторялся, не доиграв; n: какой раз играет звук.
  // → { off, dur, fade, fadeIn, gain, gap, poly, prio, max, slice, tail, total }: off и dur в секундах
  // файла, fade затухание конца, gain множитель громкости, slice номер выстрела очереди или -1; tail
  // { off, dur, fade, cross }: вторая часть звука, затухание последнего выстрела записи, входит за cross
  // секунд до конца куска; total: длина звука целиком.
  function shape(info, o) {
    o = o || {}
    const R = own(ROLES, o.role) || ROLES.world, E = own(EVENT_RULES, o.event) || {}
    const b = info.burst
    const sus = R.short && !b && info.body - info.start > LONG_BODY
    const lenMax = Math.max(0.05, num(o.max, sus ? ROLES.voice.len : R.len))
    let off = info.start, end = info.end, fade = 0, slice = -1, tail = null
    const mode = !b ? '' : o.auto === true ? 'next' : o.single === true || E.one === 'first' ? 'first' : E.one === 'next' || o.learned ? 'next' : ''
    if (mode) {
      slice = mode === 'next' ? ((o.n | 0) % b.slices.length + b.slices.length) % b.slices.length : 0
      off = Math.max(info.start, b.slices[slice][0] - 0.005); end = Math.min(off + lenMax, Math.max(off + 0.03, b.slices[slice][1] - 0.003))
      fade = Math.min(0.025, (end - off) * 0.3)
      // Хвост: затухание последнего выстрела записи с того же места после удара, что и конец куска.
      const from = b.tail[0] + (end - off) - fade, left = (b.until || info.end) - from
      if (TUNE.tail && left > 0.08) {
        const dur = Math.min(left, Math.max(0.1, lenMax - (end - off)))
        tail = { off: from, dur, fade: left > dur ? Math.min(0.3, dur * 0.25) : Math.min(0.06, dur * 0.3), cross: fade }
      }
    } else if (end - off > lenMax) { end = off + lenMax; fade = Math.min(0.3, lenMax * 0.25) }
    // Конец раньше конца файла (срезан тихий хвост): без щелчка.
    if (!fade && end < info.sec - 0.02) fade = Math.min(0.06, (end - off) * 0.3)
    const hold = sus ? ROLES.voice.hold : R.hold
    const body = Math.max(0, Math.min(info.body, end) - off)
    const level = (sus ? ROLES.voice.level : R.level) + num(E.boost, 0)
    return {
      off, dur: end - off, fade, fadeIn: off > info.start + 0.01 ? 0.004 : 0, tail, total: end - off + (tail ? tail.dur - tail.cross : 0),
      // к уровню роли, но не громче полной шкалы по пику файла (тихий по среднему щелчок не разгоняется в хрип)
      gain: info.loud > -100 ? toLin(clamp(Math.min(level - info.loud, -toDb(info.peak)), -12, 6)) : 1,
      gap: Math.max(R.gap, num(o.gap, 0), sus ? ROLES.voice.gap : 0, slice >= 0 ? 0 : hold * body),
      poly: Math.max(1, Math.round(num(o.poly, sus ? 1 : R.poly))),
      prio: R.prio, max: R.max, slice,
    }
  }

  // ---------- расстояние ----------

  // d метров до слушателя → { vol, cutoff }: до near чисто, дальше верхи срезаются (cutoff, Гц; 0 без
  // фильтра), в последней четверти пути звук стихает, за far его нет (null). Громкость по расстоянию
  // считает сам движок (vol), здесь только срез и предел дальности.
  function distance(d, o) {
    if (!(typeof d === 'number' && d >= 0)) return { vol: 1, cutoff: 0 }
    const near = Math.max(0, num(o && o.near, 8)), far = Math.max(near + 1, num(o && o.far, 48))
    if (d >= far) return null
    const t = clamp((d - near) / (far - near), 0, 1)
    return { vol: t < 0.75 ? 1 : (1 - t) / 0.25, cutoff: t <= 0 ? 0 : Math.round(14000 * Math.pow(1500 / 14000, t)) }
  }

  // ---------- варианты и таблица по оружию ----------

  // Вариант из n без повтора прошлого подряд.
  function variant(n, last, rnd) {
    if (n <= 1) return 0
    const r = rnd || Math.random
    if (!(last >= 0 && last < n)) return Math.floor(r() * n) % n
    const i = Math.floor(r() * (n - 1)) % (n - 1)
    return i >= last ? i + 1 : i
  }
  // Таблица { pistol: путь, rifle: [пути], default: путь } → запись оружия o.weapon, иначе default,
  // иначе первая.
  function byWeapon(src, o) {
    if (!src || typeof src !== 'object' || Array.isArray(src)) return src
    const w = o && o.weapon, has = (k) => Object.prototype.hasOwnProperty.call(src, k)
    if (w && has(w)) return src[w]
    if (has('default')) return src.default
    const k = Object.keys(src)
    return k.length ? src[k[0]] : ''
  }
  // Что играть: путь строкой как есть; из списка вариант без повтора подряд (mem помнит прошлый);
  // из таблицы запись оружия. '' — играть нечего.
  function pick(src, o, mem, rnd) {
    const v = byWeapon(src, o)
    if (typeof v === 'string') return v
    if (!Array.isArray(v)) return ''
    const list = v.filter((s) => typeof s === 'string' && s)
    if (!list.length) return ''
    const key = list.join('|'), i = variant(list.length, mem ? mem[key] : -1, rnd)
    if (mem) mem[key] = i
    return list[i]
  }

  const V = {
    ROLES, ROLE_NAMES, EVENTS, EVENT_RULES, TUNE, FADE, TOTAL, TOTAL_LITE, LONG_BODY,
    isRole: (r) => !!own(ROLES, r), roleOf, roleOfName, createMixer, analyze, burstOf, shape, distance, variant, byWeapon, pick, toDb, toLin,
  }
  root.GolemVoices = V
  if (typeof module === 'object' && module && module.exports) module.exports = V
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this)
