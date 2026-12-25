/*
 * genre-learn-hud.js: окна движка «учебная игра» в DOM (текст заданий должен читаться на любом телефоне, поэтому он
 * не на холсте): верхняя строка (номер задания, ход, серия, очки, жизни, таймер), окно задания (варианты, ввод числа
 * с клавишами, плитки по порядку, пары), разбор ошибки, реплика помощника, окна остановки и повтора, поле карточек
 * режима «пары», строка вопроса и ворот режима «полосы», подпись внизу, строки своего кода.
 *
 * makeHud(T, look, io): io это функции ввода (answer, digit, tile, undo, submit, pick, hint, next, say, flip, lane,
 * dash) и признаки (touch, speak). Раскладку (где окно и где помощник) даёт вид: place(L, w, h). Крупные кнопки от 52
 * пикселей, портрет и альбом, детский (kids) и спокойный (calm) вид одним набором правил через переменные CSS.
 */
import { fill } from './genre-learn-theme.js'
import { mix, shade, rgba, isLight } from './genre-learn-art.js'

const SAFE_T = 'env(safe-area-inset-top,0px)', SAFE_B = 'env(safe-area-inset-bottom,0px)'
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.8l3.1 6.6 7.2 1-5.3 5 1.3 7.2L12 18.1l-6.3 3.5L7 14.4l-5.3-5 7.2-1z"/></svg>'
function css(look) {
  const P = look.palette, k = look.kids, ink = look.ink, acc = P.accent
  const v = {
    '--lf': look.font, '--ink': ink, '--acc': acc, '--acct': isLight(acc) ? ink : '#ffffff', '--good': look.good, '--bad': look.bad,
    '--card': k ? '#fffdf6' : 'rgba(255,255,255,.97)', '--btn': k ? '#ffffff' : '#f3f5f8', '--bw': k ? '3px' : '1.5px', '--bc': k ? ink : 'rgba(35,38,46,.16)',
    '--r': k ? '20px' : '14px', '--sh': k ? '0 4px 0 ' + rgba(ink, 0.9) : '0 2px 10px rgba(20,24,40,.12)', '--sh2': k ? '0 7px 0 ' + ink + ',0 16px 34px rgba(0,0,0,.25)' : '0 18px 50px rgba(20,24,40,.2)',
    '--soft': k ? mix(acc, '#ffffff', 0.78) : '#eef1f6', '--w': k ? '800' : '650',
  }
  return '.lrn{' + Object.entries(v).map(([a, b]) => a + ':' + b).join(';') + ';position:fixed;left:0;top:0;right:0;bottom:0;z-index:20;pointer-events:none;font-family:var(--lf);font-weight:var(--w);color:var(--ink);-webkit-user-select:none;user-select:none;line-height:1.2}' +
    '.lrn *{box-sizing:border-box}:where(.lrn button){font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;margin:0}' +
    '.lrn-top{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));top:calc(8px + ' + SAFE_T + ');right:calc(68px + env(safe-area-inset-right,0px));height:40px;display:flex;align-items:center;gap:7px}' +
    '.lrn-pill{display:flex;align-items:center;gap:5px;height:36px;padding:0 11px;border-radius:18px;background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}' +
    '.lrn-pill.grow{flex:0 1 auto}.lrn-pill b{color:var(--bad)}.lrn-pill.hot{background:var(--acc);color:var(--acct)}' +
    '.lrn-prog{flex:1 1 60px;min-width:30px;max-width:280px;height:14px;border-radius:7px;background:rgba(0,0,0,.2);border:var(--bw) solid var(--bc);overflow:hidden}.lrn-prog i{display:block;height:100%;width:0;background:var(--acc);transition:width .3s}' +
    '.lrn-gap{flex:1 1 0}' +
    '.lrn-time{position:absolute;left:10px;right:10px;height:7px;border-radius:4px;background:rgba(0,0,0,.2);overflow:hidden}.lrn-time i{display:block;height:100%;background:var(--good)}.lrn-time.low i{background:var(--bad)}' +
    '.lrn-card{position:absolute;margin:auto 0;height:fit-content;display:flex;flex-direction:column;gap:calc(10px * var(--k,1));padding:calc(14px * var(--k,1));border-radius:calc(var(--r) + 4px);background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh2);pointer-events:auto;overflow:hidden auto}' +
    '.lrn-card.in{animation:lrn-in .22s ease-out}@keyframes lrn-in{from{opacity:0;transform:translateY(14px) scale(.98)}}' +
    '.lrn-qrow{display:flex;align-items:center;justify-content:center;gap:10px}' +
    '.lrn-q{font-size:var(--fq,22px);line-height:1.25;text-align:center;overflow-wrap:anywhere;flex:0 1 auto}.lrn-q u{text-decoration:none;display:inline-block;min-width:2.2em;border-bottom:3px solid var(--acc);margin:0 .15em}' +
    '.lrn-rnd{flex:0 0 auto;width:46px;height:46px;border-radius:50%;background:var(--acc);color:var(--acct);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:22px;padding:0}.lrn-rnd.big{width:84px;height:84px;font-size:40px;align-self:center}' +
    '.lrn-cap{text-align:center;font-size:calc(16px * var(--k,1));opacity:.75}' +
    '.lrn-body{flex:1 1 auto;display:flex;flex-direction:column;gap:10px;justify-content:center;min-height:0}' +
    '.lrn-opts{display:grid;gap:10px;grid-template-columns:1fr 1fr}.lrn-opts.one{grid-template-columns:1fr}' +
    '.lrn-opt{position:relative;min-height:calc(54px * var(--k,1));padding:8px 12px;border-radius:var(--r);background:var(--btn);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:var(--fo,20px);line-height:1.15;overflow-wrap:anywhere;transition:transform .08s}' +
    '.lrn-opt:active{transform:translateY(3px);box-shadow:none}.lrn-opt.ok{background:var(--good);color:#fff}.lrn-opt.no{background:var(--bad);color:#fff}.lrn-opt.off{opacity:.25;pointer-events:none}.lrn-opt.cur{outline:4px solid var(--acc);outline-offset:1px}.lrn-opt.sel{background:var(--acc);color:var(--acct)}' +
    '.lrn-opt.shake{animation:lrn-shake .3s}@keyframes lrn-shake{25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}' +
    '.lrn-n{position:absolute;left:7px;top:4px;font-size:11px;opacity:.45;font-weight:700}' +
    '.lrn-btn{align-self:center;min-width:180px;min-height:calc(52px * var(--k,1));padding:0 26px;border-radius:calc(26px * var(--k,1));background:var(--acc);color:var(--acct);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:calc(19px * var(--k,1))}.lrn-btn:active{transform:translateY(3px);box-shadow:none}.lrn-btn:disabled{opacity:.4;pointer-events:none}' +
    '.lrn-link{align-self:center;background:var(--soft);border:var(--bw) solid var(--bc);border-radius:20px;min-height:calc(36px * var(--k,1));padding:0 16px;font-size:calc(15px * var(--k,1))}' +
    '.lrn-in{display:flex;gap:12px;align-items:stretch;justify-content:center}.lrn-in.col{flex-direction:column;align-items:center}' +
    '.lrn-val{min-width:150px;min-height:calc(54px * var(--k,1));padding:6px 14px;border-radius:var(--r);background:var(--soft);border:var(--bw) dashed var(--bc);font-size:calc(30px * var(--k,1));display:flex;align-items:center;justify-content:center;gap:6px}.lrn-val small{font-size:18px;opacity:.7}.lrn-val:empty::before,.lrn-val.empty::before{content:"?";opacity:.3}' +
    '.lrn-pad{display:grid;grid-template-columns:repeat(3,minmax(52px,calc(76px * var(--k,1))));gap:7px;justify-content:center}.lrn-pad button{min-height:calc(48px * var(--k,1));border-radius:14px;background:var(--btn);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:22px;padding:0}.lrn-pad button:active{transform:translateY(3px);box-shadow:none}' +
    '.lrn-side{display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center}' +
    '.lrn-row{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;min-height:56px}.lrn-row.slot{padding:6px;border-radius:var(--r);background:var(--soft);border:var(--bw) dashed var(--bc)}' +
    '.lrn-tile{position:relative;min-width:calc(48px * var(--k,1));min-height:calc(50px * var(--k,1));padding:6px 12px;border-radius:14px;background:var(--btn);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:var(--ft,24px)}.lrn-tile.used{visibility:hidden}.lrn-tile:active{transform:translateY(3px);box-shadow:none}' +
    '.lrn-cols{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}' +
    '.lrn-fb{display:flex;flex-direction:column;gap:8px;align-items:center;text-align:center}.lrn-fbt{font-size:calc(24px * var(--k,1))}.lrn-fbt.ok{color:var(--good)}.lrn-fbt.no{color:var(--bad)}' +
    '.lrn-ans{padding:8px 16px;border-radius:var(--r);background:var(--good);color:#fff;font-size:var(--fo,20px);overflow-wrap:anywhere}.lrn-why{font-size:calc(17px * var(--k,1));line-height:1.35;font-weight:600;max-width:34em;overflow-wrap:anywhere}' +
    '.lrn-banner{align-self:center;padding:6px 18px;border-radius:18px;background:var(--good);color:#fff;font-size:calc(20px * var(--k,1));animation:lrn-pop .3s}@keyframes lrn-pop{from{transform:scale(.5);opacity:0}60%{transform:scale(1.12)}}' +
    '.lrn-shade{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;align-items:center;justify-content:center;padding:70px 16px 16px;pointer-events:auto;background:' + (k ? rgba(ink, 0.35) : 'rgba(30,34,44,.28)') + ';animation:lrn-fade .2s}@keyframes lrn-fade{from{opacity:0}}' +
    '.lrn-panel{width:min(440px,100%);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:12px;align-items:center;text-align:center;padding:20px 18px;border-radius:calc(var(--r) + 6px);background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh2);animation:lrn-in .25s ease-out}' +
    '.lrn-h{font-size:clamp(22px,5vmin,32px);line-height:1.15;overflow-wrap:anywhere}.lrn-p{font-size:17px;font-weight:600;line-height:1.35}.lrn-ico{font-size:44px;line-height:1}' +
    '.lrn-stars{display:flex;gap:6px;line-height:1}.lrn-stars span{display:block;width:54px;height:54px;animation:lrn-pop .35s backwards}.lrn-stars svg{display:block;width:100%;height:100%;overflow:visible;stroke:' + (k ? ink : 'rgba(35,38,46,.18)') + ';stroke-width:' + (k ? 1.7 : 0.8) + ';stroke-linejoin:round}' +
    '.lrn-bub{position:absolute;display:flex;align-items:center;justify-content:center;pointer-events:none}.lrn-bub div{max-width:100%;max-height:100%;overflow:hidden;padding:9px 13px;border-radius:18px;background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:var(--fb,16px);font-weight:650;line-height:1.3;animation:lrn-pop .25s}' +
    '.lrn-board{position:absolute;display:grid;gap:8px;pointer-events:auto;align-content:center;justify-content:center}' +
    '.lrn-mem{position:relative;border-radius:16px;background:var(--acc);border:var(--bw) solid var(--bc);box-shadow:var(--sh);padding:4px;font-size:var(--fm,18px);line-height:1.1;overflow:hidden;color:transparent;transition:transform .16s,background .16s;overflow-wrap:anywhere}' +
    '.lrn-mem::before{content:"?";position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);font-size:30px;color:var(--acct);opacity:.75}.lrn-mem.open,.lrn-mem.done{background:var(--card);color:var(--ink);transform:scale(1.03)}.lrn-mem.open::before,.lrn-mem.done::before{content:""}' +
    '.lrn-mem.done{background:' + mix(look.good, '#ffffff', 0.72) + ';transform:none;box-shadow:none;opacity:.8}.lrn-mem.cur{outline:4px solid ' + (k ? '#ffffff' : ink) + ';outline-offset:1px}' +
    '.lrn-lane{position:absolute;left:10px;right:10px;display:flex;flex-direction:column;gap:7px;align-items:stretch;pointer-events:auto}.lrn-lane .lrn-q{padding:8px 14px;border-radius:var(--r);background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh);align-self:center;max-width:100%}' +
    '.lrn-gates{display:flex;gap:8px;justify-content:center}.lrn-gates button{flex:1 1 0;max-width:260px;min-height:48px;padding:5px 8px;border-radius:14px;background:var(--btn);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:var(--fo,18px);overflow-wrap:anywhere}.lrn-gates button.cur{background:var(--acc);color:var(--acct)}.lrn-gates button.ok{background:var(--good);color:#fff}.lrn-gates button.no{background:var(--bad);color:#fff}' +
    '.lrn-chip{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(14px + ' + SAFE_B + ');max-width:calc(100% - 24px);padding:9px 16px;border-radius:20px;background:var(--card);border:var(--bw) solid var(--bc);box-shadow:var(--sh);font-size:16px;text-align:center;pointer-events:auto}' +
    'html.golem-touch-on .lrn-chip{bottom:auto;top:calc(56px + ' + SAFE_T + ')}' +
    '.lrn-lines{position:absolute;right:10px;top:calc(60px + ' + SAFE_T + ');display:flex;flex-direction:column;gap:4px;align-items:flex-end}.lrn-lines div{padding:4px 10px;border-radius:12px;background:var(--card);border:var(--bw) solid var(--bc);font-size:14px}' +
    '.lrn-hide{display:none!important}' +
    '@media (max-width:440px){.lrn-pill{font-size:14px;padding:0 9px;height:34px}.lrn-top{gap:5px}}' +
    '@media (max-height:440px){.lrn-lane{gap:5px}.lrn-lane .lrn-q{padding:5px 12px}.lrn-gates button{min-height:38px}}' +
    '@media (max-height:440px){.lrn-card{padding:9px 12px;gap:7px}.lrn-opt{min-height:46px}.lrn-btn{min-height:46px}.lrn-pad button{min-height:40px}.lrn-panel{padding:12px 16px;gap:8px}.lrn-stars span{width:40px;height:40px}.lrn-ico{font-size:30px}.lrn-shade{padding-top:56px}}' +
    '@media (prefers-reduced-motion:reduce){.lrn *{animation:none!important;transition:none!important}}'
}

export function makeHud(T, look, io) {
  const X = T.texts, doc = document
  const el = (tag, cls, parent, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; if (parent) parent.appendChild(e); return e }
  const btn = (cls, parent, text, on) => { const b = el('button', cls, parent, text); b.type = 'button'; b.tabIndex = -1; b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); on(e) }); return b }
  const style = el('style', '', doc.head); style.textContent = css(look)
  const root = el('div', 'golem-ui lrn ' + (look.kids ? 'lrn-kids' : 'lrn-calm'), doc.body)
  const top = el('div', 'lrn-top', root), pLabel = el('div', 'lrn-pill grow', top), prog = el('div', 'lrn-prog', top), progI = el('i', '', prog), gap = el('div', 'lrn-gap', top)
  const pStreak = el('div', 'lrn-pill hot', top), pScore = el('div', 'lrn-pill', top), pLives = el('div', 'lrn-pill', top)
  const time = el('div', 'lrn-time lrn-hide', root), timeI = el('i', '', time)
  const card = el('div', 'lrn-card lrn-hide', root), lane = el('div', 'lrn-lane lrn-hide', root), board = el('div', 'lrn-board lrn-hide', root)
  const bub = el('div', 'lrn-bub lrn-hide', root), bubT = el('div', '', bub), chip = el('div', 'lrn-chip lrn-hide', root), linesBox = el('div', 'lrn-lines', root)
  let shadeEl = null, L = null, W = 1, H = 1, K = 1, bubUntil = 0, primary = null, gates = [], mems = [], lastTask = null
  const show = (e, on) => e.classList.toggle('lrn-hide', !on)
  const fs = (len, big, small, a = 14, b = 60) => Math.round(Math.max(small, Math.min(big, big - ((len - a) / (b - a)) * (big - small))))

  function place(lay, w, h) {
    L = lay; W = w; H = h
    const c = lay.card
    K = Math.max(1, Math.min(1.45, Math.min(w / 860, h / 600)))
    root.style.setProperty('--k', String(Math.round(K * 100) / 100))
    // Окно задания по середине своего места, не шире удобной строки.
    const cw = Math.min(c.w, Math.round(800 * K))
    Object.assign(card.style, { left: Math.round(c.x + (c.w - cw) / 2) + 'px', top: c.y + 'px', bottom: Math.max(0, h - c.y - c.h) + 'px', width: cw + 'px', maxHeight: c.h + 'px' })
    Object.assign(board.style, { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px' })
    lane.style.top = 'calc(' + (lay.top - 4) + 'px + ' + SAFE_T + ')'
    time.style.top = 'calc(' + (lay.top - 7) + 'px + ' + SAFE_T + ')'
    if (lay.bubble) Object.assign(bub.style, { left: lay.bubble.x + 'px', top: lay.bubble.y + 'px', width: lay.bubble.w + 'px', height: Math.max(40, lay.bubble.h) + 'px' })
    card.classList.toggle('wide', cw > c.h * 1.25)
    root.style.setProperty('--fb', (w < 520 || h < 440 ? 14 : 17) + 'px')
  }

  // ---------- верхняя строка ----------
  let topKey = ''
  function topBar(o) {
    const key = [o.label, o.progress, o.score, o.lives, o.max, o.streak, W < 440].join('|')
    if (key !== topKey) {
      topKey = key
      pLabel.textContent = (W < 440 && o.short) || o.label || ''; show(pLabel, !!o.label)
      progI.style.width = Math.round(Math.max(0, Math.min(1, o.progress || 0)) * 100) + '%'
      show(pStreak, o.streak >= 2); pStreak.textContent = '🔥 ' + o.streak
      show(pScore, o.score !== undefined && o.score !== null); pScore.textContent = '⭐ ' + o.score
      show(pLives, o.max > 0)
      if (o.max > 0) { pLives.textContent = ''; el('b', '', pLives, '♥'.repeat(Math.max(0, o.lives))); el('span', '', pLives, '♡'.repeat(Math.max(0, o.max - o.lives))) }
      show(prog, W > 440)
    }
    const tl = o.time
    show(time, tl !== undefined && tl !== null && tl >= 0 && o.timeMax > 0)
    if (o.timeMax > 0 && tl >= 0) { timeI.style.width = Math.round((tl / o.timeMax) * 1000) / 10 + '%'; time.classList.toggle('low', tl < Math.min(5, o.timeMax * 0.3)) }
  }

  // ---------- окно задания ----------
  function question(parent, t, big) {
    const row = el('div', 'lrn-qrow', parent)
    const listen = t.mark === 'listen'
    if (!listen || !io.speak) { const q = el('div', 'lrn-q', row); const parts = String(t.q).split(/_{2,}/); parts.forEach((p, i) => { if (i) el('u', '', q, ' '); q.appendChild(doc.createTextNode(p)) }); q.style.setProperty('--fq', fs([...t.q].length, big, Math.max(15, big * 0.62), 24, 150) + 'px') }
    if (t.say && io.speak) btn('lrn-rnd' + (listen ? ' big' : ''), listen ? parent : row, '🔊', () => io.say(t.say))
    if (listen && io.speak) el('div', 'lrn-cap', parent, t.q)
    return row
  }
  function task(S, fresh) {
    const t = S.task
    if (!t) return
    show(card, true); show(board, false); show(lane, false); closePanel()
    card.textContent = ''; card.classList.toggle('in', !!fresh)
    lastTask = t; primary = null
    const wide = card.classList.contains('wide'), small = H < 440 || W < 400
    question(card, t, small ? 21 : 28 * K)
    const body = el('div', 'lrn-body', card)
    if (t.type === 'choice') {
      const maxLen = Math.max(...t.options.map((x) => [...x].length)), one = maxLen > (wide ? 26 : 12) && t.options.length > 2
      const g = el('div', 'lrn-opts' + (one ? ' one' : ''), body)
      g.style.setProperty('--fo', fs(maxLen, small ? 20 : 25 * K, 15, 6, 46) + 'px')
      const hid = S.used.hidden || []
      t.options.forEach((text, i) => { const b = btn('lrn-opt' + (hid.includes(i) ? ' off' : '') + (S.cursorOn && S.cursor === i ? ' cur' : ''), g, text, () => io.answer(i)); if (!io.touch) el('span', 'lrn-n', b, String(i + 1)) })
    } else if (t.type === 'input') {
      const box = el('div', 'lrn-in' + (wide ? '' : ' col'), body), side = el('div', 'lrn-side', box)
      const val = el('div', 'lrn-val' + (S.typed ? '' : ' empty'), side); val.textContent = S.typed.replace('.', t.lang === 'en' ? '.' : ',').replace('-', '−'); if (t.unit) el('small', '', val, t.unit)
      const pad = el('div', 'lrn-pad', box)
      for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', t.keys === 'neg' ? '-' : t.keys === 'dec' ? '.' : '', '0', 'back']) { if (!k) { el('span', '', pad); continue } btn('', pad, k === 'back' ? '⌫' : k === '-' ? '±' : k === '.' ? ',' : k, () => io.digit(k)) }
      if (t.keys === 'neg' && !Number.isInteger(t.value)) btn('lrn-link', side, ',', () => io.digit('.'))
      primary = btn('lrn-btn', side, X.check, () => io.submit()); primary.disabled = !S.typed || S.typed === '-'
    } else if (t.type === 'order') {
      const len = Math.max(...t.tiles.map((x) => [...x].length)), slot = el('div', 'lrn-row slot', body), pool = el('div', 'lrn-row', body)
      body.style.setProperty('--ft', Math.round((len > 6 ? 17 : len > 2 ? 20 : small ? 22 : 26) * K) + 'px')
      S.picked.forEach((i) => btn('lrn-tile', slot, t.tiles[i], () => io.tile(i)))
      t.tiles.forEach((text, i) => { const b = btn('lrn-tile' + (S.picked.includes(i) ? ' used' : ''), pool, text, () => io.tile(i)); if (!io.touch && !S.picked.includes(i)) el('span', 'lrn-n', b, String((i + 1) % 10)) })
      primary = btn('lrn-btn', body, X.check, () => io.submit()); primary.disabled = S.picked.length !== t.solution.length
    } else if (t.type === 'match') {
      const g = el('div', 'lrn-cols', body), maxLen = Math.max(...t.left.concat(t.right).map((x) => [...x].length))
      g.style.setProperty('--fo', fs(maxLen, small ? 18 : 22 * K, 14, 6, 30) + 'px')
      const doneR = S.matched.map((l) => t.key[l])
      for (let i = 0; i < t.left.length; i++) {
        const bl = btn('lrn-opt' + (S.matched.includes(i) ? ' ok' : S.sel === i ? ' sel' : ''), g, t.left[i], () => io.matchKey(i, 'l')); if (!io.touch) el('span', 'lrn-n', bl, String(i + 1))
        const br = btn('lrn-opt' + (doneR.includes(i) ? ' ok' : ''), g, t.right[i], () => io.matchKey(i, 'r')); br.dataset.r = i
      }
    }
    if (T.hints && S.phase === 'task') btn('lrn-link', card, '💡 ' + X.hint, () => io.hint())
  }
  // Разбор ответа: верный: зелёная кнопка и похвала; неверный: правильный ответ, пояснение, «Понятно».
  function feedback(S, given) {
    const t = S.task || lastTask, fb = S.feedback
    if (!t || !fb) return
    if (fb.ok) {
      card.querySelectorAll('.lrn-link,.lrn-btn').forEach((e) => e.remove())
      if (t.type === 'choice') { const b = card.querySelectorAll('.lrn-opt')[t.answer]; if (b) b.classList.add('ok') }
      el('div', 'lrn-banner', card, fb.title + (fb.gain ? '  +' + fb.gain : ''))
      return
    }
    show(card, true); show(lane, false); card.textContent = ''; card.classList.add('in')
    question(card, Object.assign({}, t, { mark: '' }), H < 440 ? 18 : 22 * K)
    const box = el('div', 'lrn-fb', el('div', 'lrn-body', card))
    el('div', 'lrn-fbt no', box, '✗ ' + fb.title)
    if (fb.label) el('div', 'lrn-ans', box, fill(X.rightIs, { a: fb.label }))
    if (fb.why && fb.why !== fb.label) el('div', 'lrn-why', box, fb.why)
    primary = btn('lrn-btn', box, X.gotIt, () => io.next())
  }
  function shake(sel) { const e = card.querySelector(sel); if (e) { e.classList.remove('shake'); void e.offsetWidth; e.classList.add('shake') } }

  // ---------- окна поверх сцены ----------
  function closePanel() { if (shadeEl) { shadeEl.remove(); shadeEl = null; primary = null } }
  function panel(o) {
    closePanel()
    show(card, false); show(lane, false)
    shadeEl = el('div', 'lrn-shade', root)
    const p = el('div', 'lrn-panel', shadeEl)
    if (o.icon) el('div', 'lrn-ico', p, o.icon)
    if (o.title) el('div', 'lrn-h', p, o.title)
    if (o.stars !== undefined) { const s = el('div', 'lrn-stars', p); for (let i = 0; i < 3; i++) { const x = el('span', '', s); x.innerHTML = STAR; x.firstChild.setAttribute('fill', i < o.stars ? look.palette.gold : look.kids ? '#d8dbe6' : '#e3e6ec'); x.style.animationDelay = i * 0.18 + 's' } }
    if (o.text) el('div', 'lrn-p', p, o.text)
    for (const line of o.list || []) el('div', 'lrn-why', p, line)
    primary = btn('lrn-btn', p, o.button || X.next, () => io.next())
  }
  function bubble(text, sec) { if (!L || !L.bubble || !text) { show(bub, false); return } bubT.textContent = text; bubT.style.animation = 'none'; void bubT.offsetWidth; bubT.style.animation = ''; show(bub, true); bubUntil = performance.now() + (sec || 4) * 1000 }
  function chipText(text) { show(chip, !!text); if (text && chip.textContent !== text) chip.textContent = text }

  // ---------- пары ----------
  function boardOpen(S, cols) {
    const B = S.board, n = B.cards.length, c = L.card, rows = Math.ceil(n / cols)
    const cw = Math.floor(Math.min((c.w - (cols - 1) * 8) / cols, 190)), ch = Math.floor(Math.min((c.h - (rows - 1) * 8) / rows, cw * (L.portrait ? 1.05 : 0.82), 150))
    show(card, false); show(lane, false); show(board, true); closePanel()
    board.textContent = ''; board.style.gridTemplateColumns = 'repeat(' + cols + ',' + cw + 'px)'; board.style.gridAutoRows = ch + 'px'
    mems = B.cards.map((cd, i) => { const b = btn('lrn-mem', board, cd.text, () => io.flip(i)); b.style.setProperty('--fm', fs([...cd.text].length, Math.min(26, ch * 0.34), 11, 4, 24) + 'px'); return b })
    boardSync(S)
  }
  function boardSync(S) { const B = S.board; if (!B) return; B.cards.forEach((cd, i) => { const b = mems[i]; if (!b) return; b.classList.toggle('open', cd.open); b.classList.toggle('done', cd.done); b.classList.toggle('cur', S.cursorOn && S.cursor === i && S.phase === 'task') }) }

  // ---------- полосы ----------
  function laneOpen(S) {
    const t = S.task
    show(card, false); show(board, false); show(lane, true); closePanel()
    lane.textContent = ''
    const long = t.options.some((x) => [...x].length > 9)
    const q = el('div', 'lrn-q', lane, t.q); q.style.setProperty('--fq', fs([...t.q].length, H < 440 ? 17 : 21, 13, 30, 150) + 'px')
    const g = el('div', 'lrn-gates', lane), maxLen = Math.max(...t.options.map((x) => [...x].length))
    g.style.setProperty('--fo', fs(maxLen, 20, 13, 5, 30) + 'px')
    gates = t.options.map((text, i) => btn('', g, (long ? 'ABCD'[i] + ': ' : '') + text, () => io.lane(i)))
    laneSync(S)
  }
  function laneSync(S) { const Ln = S.lanes, fb = S.phase === 'feedback' ? S.feedback : null; if (!Ln) return; gates.forEach((b, i) => { b.classList.toggle('cur', !fb && Ln.lane === i); b.classList.toggle('ok', !!fb && i === S.task.answer); b.classList.toggle('no', !!fb && !fb.ok && i === Ln.lane && i !== S.task.answer) }) }

  function lines(list) { linesBox.textContent = ''; for (const t of list) el('div', '', linesBox, t) }
  function frame() { if (bubUntil && performance.now() > bubUntil) { bubUntil = 0; show(bub, false) } }
  function clear() { show(card, false); show(board, false); show(lane, false); show(bub, false); show(chip, false); show(time, false); closePanel() }
  function visible(on) { show(root, on) }
  return {
    root, place, topBar, task, feedback, shake, panel, closePanel, bubble, chip: chipText, boardOpen, boardSync, laneOpen, laneSync, lines, frame, clear, visible,
    get open() { return !!shadeEl }, primary() { if (primary && !primary.disabled) primary.click() },
    remove() { root.remove(); style.remove() },
  }
}
