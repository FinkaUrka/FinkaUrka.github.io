/*
 * genre-learn.js: движок жанра «учебная игра» для бесплатных игр Golem (Дима 28.11.2026: учителя и родители просят
 * игры на масштаб, таблицу умножения, английские слова, путешествие по карте с заданиями; агент писал их с нуля и не
 * укладывался в бюджет). Агент пишет тему, а не игру: режим, вид и содержание.
 *
 *   <script src="/lib/golem-kit@1/golem-kit.js"></script>
 *   import { learn } from '/lib/golem-kit@1/genre-learn.js'
 *   const game = learn({ theme: { title, lang, mode, look, setting, math, words, questions, stops, images, ... } })
 *
 * Режимы (mode): quiz (викторина: жизни, серия, таймер по желанию), map (путешествие по карте: остановки с заданиями,
 * помощник с подсказкой, звёзды, награда в конце), lanes (полосы: герой бежит к воротам с ответами), pairs (найди
 * пары карточек), walk (прогулка: герой ходит по комнате и подходит к собеседникам с заданиями).
 * Учебная часть: разбор ошибки (верный ответ и пояснение), повтор заданий с ошибкой, итог с процентом и звёздами,
 * без спешки по умолчанию. Phaser не нужен: текст в DOM, сцена на canvas 2D.
 *
 * Тема: genre-learn-theme.js; задачи математики: genre-learn-math.js; задания из слов и вопросов: genre-learn-tasks.js;
 * ход игры и свой код: genre-learn-run.js; бот: genre-learn-bot.js; рисунки: genre-learn-art.js; сцены:
 * genre-learn-view.js; окна: genre-learn-hud.js. Здесь: холст и раскладка, ввод (клавиши, касания, свайпы), озвучка
 * слов браузером (speechSynthesis, если есть голос языка), звуки темы с запасным синтезом, меню и музыка Golem.flow,
 * прогресс в Golem.store, Golem.test.state, точки проверки и встроенный Golem.test.autoplay.
 *
 * Свой код игры (одинаково во всех движках): game.on(name, fn), game.every(fn), game.state(), game.add(obj, at),
 * game.act.<глагол>(...), game.hud.line(id, text); подробно в genre-learn-run.js.
 */
import { normalizeTheme, controlsOf, fill } from './genre-learn-theme.js'
import { createGame, makeApi, press, ACTIONS, pairCols } from './genre-learn-run.js'
import { makeBot } from './genre-learn-bot.js'
import { lookOf } from './genre-learn-art.js'
import { makeView } from './genre-learn-view.js'
import { makeHud } from './genre-learn-hud.js'
import { makeLines } from './genre-topdown-hooks.js'

export const FOCUS = ['mistake', 'last', 'final']
const VOICES = { en: 'en-US', ru: 'ru-RU', pt: 'pt-BR', es: 'es-ES', de: 'de-DE', fr: 'fr-FR', it: 'it-IT', zh: 'zh-CN', ja: 'ja-JP', ko: 'ko-KR', tr: 'tr-TR', pl: 'pl-PL', uk: 'uk-UA' }
// Звук события: файл темы или синтез набора (второе имя: без audio.js).
const SYNTH = { correct: ['gate_good', 'coin'], wrong: ['gate_bad', 'hit'], star: ['gem', 'powerup'], win: ['fanfare', 'win'], lose: ['lose', 'lose'], step: ['step_grass', 'step'], tap: ['tap', 'click'], flip: ['pop', 'click'], match: ['combo', 'coin'], chest: ['levelup', 'powerup'], hint: ['magic', 'powerup'] }

// Озвучка слов браузером: только когда у него есть голос языка содержания.
function makeSpeech(T, force) {
  const syn = globalThis.speechSynthesis, U = globalThis.SpeechSynthesisUtterance
  const code = VOICES[T.contentLang.slice(0, 2)] || T.contentLang
  const ok = !!(T.speech && syn && typeof U === 'function' && typeof syn.speak === 'function' && typeof syn.getVoices === 'function')
  let voice = null
  function scan() { try { const list = syn.getVoices() || [], p = code.slice(0, 2).toLowerCase(), same = (v) => String(v.lang || '').toLowerCase().replace('_', '-'); voice = list.find((v) => same(v) === code.toLowerCase()) || list.find((v) => same(v).startsWith(p)) || null } catch (_) { voice = null } }
  if (ok) { scan(); try { if (syn.addEventListener) syn.addEventListener('voiceschanged', scan) } catch (_) {} }
  return {
    can: () => !!force || (ok && !!voice),
    say(text) { if (!ok || !text) return false; try { syn.cancel(); const u = new U(String(text).slice(0, 200)); u.lang = (voice && voice.lang) || code; if (voice) u.voice = voice; u.rate = 0.9; syn.speak(u); return true } catch (_) { return false } },
    stop() { try { if (ok) syn.cancel() } catch (_) {} },
  }
}

export function learn(opts = {}) {
  const G = globalThis.Golem
  if (!G || !G.loop) throw new Error('learn: include /lib/golem-kit@1/golem-kit.js first')
  const { theme: T, warnings } = normalizeTheme(opts && opts.theme !== undefined ? opts.theme : opts)
  if (warnings.length) console.warn('[learn] theme: ' + warnings.join('; '))
  T.menu = ((opts && opts.theme !== undefined ? opts.theme : opts) || {}).menu // главное меню (golem-title.js), проверяет набор
  document.documentElement.lang = T.lang
  document.title = T.title
  const io = { say: null, draw: null }
  const lines = makeLines((list) => { if (io.draw) io.draw(list) })
  const speech = makeSpeech(T, !!(opts.test && opts.test.speech))
  let hsh = 7
  for (const ch of T.title + T.mode + T.stops.length) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0
  const KEY = 'learn-' + hsh.toString(36)
  const game = createGame(T, { lines, get speech() { return speech.can() }, say: (t) => { if (io.say) io.say(t) }, save: (d) => G.store.set(KEY, d || undefined) })
  const api = Object.assign(makeApi(game), { theme: T, warnings })
  globalThis.__learn = api
  api.ready = new Promise((ok) => { const go = () => { try { run(G, T, warnings, api, game, io, lines, speech, KEY) } catch (e) { console.error('[learn]', e) } ok(api) }; if (document.body) go(); else document.addEventListener('DOMContentLoaded', go) })
  return api
}

function run(G, T, warnings, api, game, io, lines, speech, KEY) {
  const SND = G.sound, X = T.texts, staged = T.mode === 'map' || T.mode === 'walk'
  const look = lookOf(T, G)
  // Меню и экраны набора в цветах игры.
  if (G.looks && G.looks.get && G.looks.theme) { const lk = G.looks.get(look.kids ? 'toon' : 'minimal', T.setting); G.looks.theme(Object.assign({}, lk, { night: look.night, palette: Object.assign({}, lk.palette, look.palette) }), { vignette: false }) }
  const canvas = document.createElement('canvas')
  canvas.style.zIndex = '0'
  document.body.appendChild(canvas)
  const ctx = canvas.getContext('2d')
  const fit = G.fit(canvas, { ctx })
  const view = makeView(canvas, ctx, T, look)
  let best = G.store.get('best', 0), runs = 0, flow = null, helloSaid = false, nearT = 0, lastSize = '', padOn = true

  // ---------- звук ----------
  if (SND.preload && Object.keys(T.sounds).length) SND.preload(Object.values(T.sounds).flat())
  const rich = !!SND.volume
  function sound(k, o) {
    const f = T.sounds[k]
    if (f && SND.playFile) { SND.playFile(f, Object.assign({ event: k, role: k === 'step' ? 'world' : 'ui' }, o)); return }
    SND.play(SYNTH[k][rich ? 0 : 1], o)
  }

  // ---------- окна ----------
  const hud = makeHud(T, look, {
    get touch() { return !!G.isTouch }, get speak() { return speech.can() },
    answer: (i) => game.answer(i), digit: (ch) => game.digit(ch), tile: (i) => game.tile(i), undo: () => game.undo(), submit: () => game.submit(),
    matchKey: (i, side) => { if (side === 'l') game.select(i); else game.matchKey(i) }, hint: () => game.hint(), next: () => game.next(),
    say: (text) => speech.say(text), flip: (i) => game.flip(i), lane: (i) => game.laneTo(i),
  })
  hud.visible(false)
  io.draw = (list) => hud.lines(list)
  io.draw(Object.values(lines.lines))
  io.say = (t) => { hud.bubble(t, 5); view.talk(2.5) }

  function refit() {
    const key = fit.w + 'x' + fit.h + '@' + fit.dpr
    if (key === lastSize) return
    lastSize = key
    view.resize(fit.w, fit.h, fit.dpr)
    hud.place(view.L, fit.w, fit.h)
    const S = game.S
    if (!S || !flow || flow.state === 'menu') return
    // Поворот телефона посреди задания: окно и поле перестраиваются под новую раскладку.
    if (S.board && S.phase === 'task') openBoard(S)
    else if (S.lanes && S.task && S.phase === 'task') hud.laneOpen(S)
    else if (S.task && S.phase === 'task') hud.task(S, false)
  }
  function openBoard(S) { const cols = pairCols(S.board.cards.length, view.L.portrait); game.layout(cols); hud.boardOpen(S, cols) }
  const stopOf = (S) => (S.si >= 0 ? S.stops[S.si] : null)
  function label(S) {
    const no = S.task ? game.taskNo() : null, st = stopOf(S)
    if (S.reviewing && no) return X.review + ' · ' + no.n + '/' + no.m
    if (T.mode === 'pairs') return S.board ? (fit.w < 440 ? S.si + 1 + ' / ' + S.stops.length : fill(X.boardN, { n: S.si + 1, m: S.stops.length })) + ' · ' + fill(X.moves, { n: S.board.tries }) : ''
    if (staged) return no && st ? st.name + ' · ' + no.n + '/' + no.m : T.mode === 'walk' ? fill(X.visit, { n: game.doneCount(), m: S.stops.length }) : fill(X.stopN, { n: Math.min(S.stops.length, game.doneCount() + 1), m: S.stops.length })
    return no ? fill(X.task, { n: no.n, m: no.m }) : ''
  }
  const center = () => { const c = view.L.card; return { x: c.x + c.w / 2, y: c.y + c.h * 0.42 } }

  // ---------- события игры: окна, звук, отклик сцены ----------
  function onEvent(e, S) {
    switch (e.type) {
      case 'start': hud.clear(); helloSaid = false; break
      case 'level': {
        if (!staged) break
        const st = stopOf(S), raw = T.stops[S.si]
        hud.clear(); hud.panel({ icon: raw.icon || '', title: st.name, text: raw.text || fill(X.stopN, { n: S.si + 1, m: S.stops.length }), button: X.go })
        sound('tap')
        break
      }
      case 'task': {
        if (S.lanes) hud.laneOpen(S); else hud.task(S, true)
        if (e.task.mark === 'listen') speech.say(e.task.say)
        if (!helloSaid && T.hints && !S.lanes) { helloSaid = true; io.say(X.helper) }
        break
      }
      case 'key': case 'tile': case 'cursor': if (S.board) hud.boardSync(S); else if (S.task && S.phase === 'task' && !S.lanes) hud.task(S, false); break
      case 'hint': if (S.task && S.phase === 'task') hud.task(S, false); if (e.text) io.say(e.text); else view.talk(1.2); sound('hint'); break
      case 'matchOk': sound('match'); if (S.task) hud.task(S, false); break
      case 'matchMiss': sound('wrong', { vol: 0.6 }); hud.task(S, false); hud.shake('[data-r="' + e.r + '"]'); break
      case 'right': {
        sound('correct'); view.setMood('cheer', 1.4)
        const c = S.lanes ? { x: fit.w / 2, y: fit.h * 0.5 } : center()
        view.confetti(c.x, c.y, S.streak >= 3 ? 34 : 18)
        if (e.gain) view.pop('+' + e.gain, c.x, c.y - 10, look.good)
        if (S.lanes) hud.laneSync(S); else hud.feedback(S)
        if (S.feedback.say) speech.say(S.feedback.say)
        break
      }
      case 'wrong': sound('wrong'); view.setMood('sad', 2.6); if (S.lanes) hud.laneSync(S); hud.feedback(S); break
      case 'review': hud.clear(); hud.panel({ icon: '🔁', title: X.review, text: fill(X.reviewText, { n: e.n }), button: X.go }); break
      case 'stop': hud.clear(); hud.panel({ title: T.mode === 'pairs' ? X.boardDone : X.stopDone, stars: e.stars, text: T.mode === 'pairs' ? fill(X.moves, { n: S.board.tries }) : '', button: X.next }); sound('star'); view.burst(fit.w / 2, fit.h * 0.4, 9); view.setMood('cheer', 2); break
      case 'board': openBoard(S); break
      case 'flip': sound('flip'); hud.boardSync(S); break
      case 'pair': sound('match'); hud.boardSync(S); view.pop(e.a + ' = ' + e.b, fit.w / 2, view.L.top + 44, look.good); break
      case 'pairMiss': hud.boardSync(S); break
      case 'lane': sound('tap'); hud.laneSync(S); break
      case 'dash': sound('step'); break
      case 'step': sound('step', { vol: 0.5 }); break
      case 'final': hud.clear(); hud.visible(false); sound('chest'); view.confetti(fit.w / 2, fit.h * 0.35, 60); break
      case 'done': finish(S, true); break
      case 'lost': hud.clear(); finish(S, false); break
    }
  }
  // Итог: экран набора со счётом, звёздами и списком «стоит повторить».
  function finish(S, won) {
    const R = S.result || { percent: 0, stars: 0, right: 0, total: 0, mistakes: [] }
    if (won && R.percent > best) { best = R.percent; G.store.set('best', best) }
    const content = (card) => {
      const row = document.createElement('div')
      row.style.cssText = 'font-size:40px;line-height:1;margin-top:10px;letter-spacing:4px'
      row.textContent = '★'.repeat(R.stars) + '☆'.repeat(Math.max(0, 3 - R.stars))
      row.style.color = look.palette.gold
      if (won) card.insertBefore(row, card.children[1] || null)
      if (!R.mistakes.length) return
      const box = document.createElement('div')
      box.style.cssText = 'margin-top:14px;font-size:14px;line-height:1.35;text-align:left;opacity:.9;max-height:22vh;overflow:auto'
      const hd = document.createElement('b'); hd.textContent = X.repeat; box.appendChild(hd)
      for (const m of R.mistakes) { const d = document.createElement('div'); d.textContent = '• ' + m.q + ' → ' + m.a; box.appendChild(d) }
      card.appendChild(box)
    }
    const so = { title: won ? X.win : X.lose, subtitle: fill(X.score, { n: R.right, m: R.total }) + (won && X.finish ? ' · ' + X.finish : ''), score: R.percent + '%', scoreLabel: X.result, best: best ? best + '%' : null, bestLabel: X.best, content, sound: false }
    sound(won ? 'win' : 'lose')
    hud.visible(false)
    if (won) flow.win(so); else flow.over(so)
  }

  // ---------- ввод ----------
  const digits = {}
  for (let i = 0; i < 10; i++) digits['n' + i] = ['Digit' + i, 'Numpad' + i]
  G.input.bind(Object.assign(digits, { go: ['Enter', 'NumpadEnter', 'Space'], back: ['Backspace', 'Delete'], minus: ['Minus', 'NumpadSubtract'], dot: ['Period', 'Comma', 'NumpadDecimal'], hint: ['KeyH'], say: ['KeyL'], jump: [], action: [], fire: [] }))
  // Телефон: у прогулки джойстик и кнопка задания, у полос стрелки и рывок (свайпы тоже работают). В остальных
  // режимах отвечают пальцем прямо в окне задания: набору говорим, что управление пальцем есть (проверка ботом на
  // телефоне иначе пишет «управлять пальцем нечем»).
  const pad = !G.touch ? null
    : T.mode === 'walk' ? G.touch({ joystick: 'left', buttons: [{ action: 'go', label: '★', size: 88 }] })
      : T.mode === 'lanes' ? G.touch({ joystick: false, buttons: [{ action: 'up', icon: 'up', size: 78, at: { right: 20, bottom: 22 } }, { action: 'left', icon: 'left', size: 72, at: { left: 18, bottom: 22 } }, { action: 'right', icon: 'right', size: 72, at: { left: 106, bottom: 22 } }] })
        : G.touch({ joystick: false, buttons: [] })
  // Полосы на телефоне: свайп в сторону меняет полосу, вверх ускоряет; касание слева или справа от героя тоже.
  let down = null
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY } })
  canvas.addEventListener('pointerup', (e) => {
    const S = game.S
    if (!down || !S || !flow || flow.state !== 'play') { down = null; return }
    const dx = e.clientX - down.x, dy = e.clientY - down.y
    down = null
    if (S.lanes && S.phase === 'task') { if (Math.abs(dx) > 26 && Math.abs(dx) > Math.abs(dy)) game.lane(dx); else if (dy < -26) game.dash(); else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) { if (e.clientX < fit.w * 0.4) game.lane(-1); else if (e.clientX > fit.w * 0.6) game.lane(1) } return }
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && (S.phase === 'travel' || S.phase === 'final')) press(game, 'go')
  })

  // ---------- цикл ----------
  function update(dt) {
    refit()
    const S = game.S, I = G.input
    if (!S) return
    for (const a of ACTIONS) if (I.pressed(a)) { if (a === 'say') { if (S.task && S.task.say) speech.say(S.task.say) } else if (a === 'go' && hud.open) hud.primary(); else press(game, a) }
    if (S.walk) {
      const ax = I.axis()
      game.move(S.phase === 'travel' ? ax.x : 0, S.phase === 'travel' ? ax.y : 0)
      // Постоял рядом: задание открывается само (на телефоне не нужно искать кнопку).
      if (S.phase === 'travel' && S.walk.near >= 0 && !S.walk.moving) { nearT += dt; if (nearT > 0.9) { nearT = 0; game.interact() } } else nearT = 0
    }
    game.tick(dt)
    for (const e of game.take()) onEvent(e, S)
    // Джойстик прогулки виден, только пока герой ходит: под окном задания он мешает.
    if (pad && S.walk) { const want = S.phase === 'travel'; if (want !== padOn) { padOn = want; if (want) pad.show(); else pad.hide() } }
    hud.topBar({ label: label(S), short: S.task && !S.reviewing ? game.taskNo().n + ' / ' + game.taskNo().m : '', progress: S.total ? (S.right + S.wrong) / S.total : 0, score: S.points, lives: S.lives, max: T.lives, streak: S.streak, time: S.phase === 'task' && S.timeLeft > 0 ? S.timeLeft : null, timeMax: T.timer })
    // Окно начала или итога остановки закрывается, когда игра пошла дальше (Enter, касание).
    if (hud.open && S.phase !== 'intro' && S.phase !== 'stopEnd' && S.phase !== 'review') hud.closePanel()
    hud.chip(S.phase === 'travel' && S.walk && S.walk.near >= 0 ? X.talk + ': ' + S.stops[S.walk.near].name : '')
    hud.frame()
  }
  const loop = G.loop(update, (dt) => { refit(); view.draw(dt, game, flow ? flow.state : 'menu') })
  flow = G.flow({
    title: T.title, subtitle: T.subtitle || X.intro, controls: controlsOf(T, G.isTouch), lang: T.lang, loop, music: T.music === 'none' ? undefined : T.music, orientation: T.orientation === 'any' ? false : T.orientation,
    start() {
      // «Начать заново» из паузы: путь с первой остановки; «Начать игру» из меню продолжает сохранённый путь.
      if (staged && flow && flow.state === 'pause') G.store.set(KEY, undefined)
      runs++; hud.visible(true); hud.clear(); speech.stop()
      game.begin({ seed: runs, keep: staged ? G.store.get(KEY, null) : null })
    },
    menu() { hud.clear(); hud.visible(false); speech.stop() },
    pause() { game.pause(true); speech.stop() },
    resume() { game.pause(false) },
    // Главное меню: холст медленно плывёт (по умолчанию).
    mainMenu: G.title ? G.title.of(T.menu) : undefined,
  })

  // ---------- точки проверки ----------
  // mistake: неверный ответ на первое задание (разбор ошибки); last: последняя остановка; final: сразу награда.
  function focus(name) {
    if (!FOCUS.includes(name)) return false
    const S = game.S
    if (!S) return false
    if (name === 'final') { game.act.win(); return true }
    if (name === 'last' && staged) { S.stops.forEach((s, i) => { if (i < S.stops.length - 1) { s.done = true; s.stars = 3 } }); S.phase = 'stopEnd'; game.next(); return true }
    if (name === 'mistake') { if (S.phase === 'intro') game.next(); const t = S.task; if (t && t.type === 'choice') game.answer((t.answer + 1) % t.options.length); else if (S.lanes) game.dash(); return true }
    return true
  }
  for (const f of FOCUS) G.test.focus(f, () => focus(f))

  // ---------- проверка ботом: те же действия, что у игрока ----------
  G.test.state(() => Object.assign(game.snapshot(), { flow: flow.state, panel: hud.open, scene: view.scene, speech: speech.can(), warnings: warnings.slice(0, 4) }))
  G.test.autoplay(async (bot) => {
    const ai = makeBot(bot.skill == null ? 1 : bot.skill, runs + 1), held = {}
    const hold = (a, on) => { if (!!held[a] !== !!on) { held[a] = !!on; bot.hold(a, !!on) } }
    const free = () => { for (const a in held) hold(a, false) }
    for (let k = 0; k < 200000; k++) {
      const S = game.S
      if (S && S.phase === 'done') { free(); return 'win' }
      if (S && S.phase === 'lost') { free(); return 'lose' }
      if (flow.state !== 'play' || !S) { free(); await bot.wait(80); continue }
      const d = ai.decide(bot.state())
      hold('left', d.axis.x < 0); hold('right', d.axis.x > 0); hold('up', d.axis.y < 0); hold('down', d.axis.y > 0)
      for (const a of d.press) await bot.press(a, 34)
      await bot.wait(d.wait)
    }
    free()
    return game.S && game.S.phase === 'done' ? 'win' : 'lose'
  })

  Object.assign(api, { hud, flow, loop, view, game, look, pad, focus, speech, reset() { G.store.set(KEY, undefined) } })
  api.hud.line = (id, text) => lines.line(id, text)
  Object.defineProperty(api, 'mode', { get: () => (game.S ? game.S.phase : 'idle'), enumerable: true, configurable: true })
  return api
}

export default learn
