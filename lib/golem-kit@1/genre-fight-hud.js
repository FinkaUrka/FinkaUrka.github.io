/*
 * genre-fight-hud.js: экран движка genre-fight.js поверх холста: полоски здоровья с портретами и победами в
 * раундах, таймер, шкалы энергии (супер), место в турнире или выживании, крупные надписи (раунд, бой, нокаут),
 * свои строки своего кода; меню выбора режима и бойца (карточки с характеристиками, приёмом и связкой), экран
 * «VS» с лестницей соперников, окна итога. На телефоне в режиме «двое» две половины экрана с кнопками (pads).
 * Слой повторяет прямоугольник холста (place). Цвета и шрифт стиля игры (L.look). Кнопки жмутся мышью, пальцем
 * и клавишами: стрелки двигают выбор, Enter или пробел (primary) жмёт главное.
 */
import { fill } from './genre-fight-theme.js'

const KEY_ICON = { lp: '👊', lk: '🦶', hp: '💥', hk: '🦵', sp: '✨', super: '⚡' }
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

export function makeHud(T, look, icons) {
  const P = look.palette, X = T.texts, ink = P.ink || '#1a1030', night = look.night
  const card = night ? 'rgba(8,6,24,.9)' : 'rgba(255,253,246,.95)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '14px', pixel = look.ui === 'block'
  const c1 = '#ffcf3a', c2 = '#5ad1ff'
  const css = `
.fgh{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:#fff;-webkit-user-select:none;user-select:none;--u:6px;display:none}
.fgh.on{display:block}.fgh *{box-sizing:border-box}
.fgh-top{position:absolute;left:calc(var(--u)*2 + env(safe-area-inset-left,0px));right:calc(var(--u)*2 + 54px + env(safe-area-inset-right,0px));top:calc(var(--u)*1.6 + env(safe-area-inset-top,0px));display:none;align-items:flex-start;gap:calc(var(--u)*1.5)}
.fgh.ft .fgh-top,.fgh.ft .fgh-bot{display:flex}
.fgh-side{flex:1;display:flex;gap:calc(var(--u)*1);align-items:center;min-width:0}.fgh-side.r{flex-direction:row-reverse}
.fgh-face{width:calc(var(--u)*9);height:calc(var(--u)*9);border-radius:${pixel ? '0' : '50%'};background:${card};border:3px solid ${ink};object-fit:contain;flex:0 0 auto;image-rendering:${pixel ? 'pixelated' : 'auto'}}
.fgh-col{flex:1;min-width:0;display:flex;flex-direction:column;gap:calc(var(--u)*.5)}.fgh-side.r .fgh-col{align-items:flex-end}
.fgh-name{font-size:calc(var(--u)*2.8);text-shadow:0 2px 0 ${ink},0 0 6px rgba(0,0,0,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.fgh-hp{position:relative;width:100%;height:calc(var(--u)*3.2);background:#5a1020;border:3px solid ${ink};border-radius:${pixel ? '0' : '8px'};overflow:hidden}
.fgh-hp i,.fgh-hp b{position:absolute;top:0;bottom:0;left:0}.fgh-side.r .fgh-hp i,.fgh-side.r .fgh-hp b{left:auto;right:0}
.fgh-hp b{background:#fff3c0;transition:width .5s .25s}.fgh-hp i{background:linear-gradient(180deg,#fff27a,${P.gold || '#ffd23a'} 45%,#f0a020);transition:width .08s}
.fgh-hp.low i{background:linear-gradient(180deg,#ff9a7a,#ff4a3a)}
.fgh-pips{display:flex;gap:calc(var(--u)*.6)}.fgh-pips span{width:calc(var(--u)*1.8);height:calc(var(--u)*1.8);border-radius:${pixel ? '0' : '50%'};border:2px solid ${ink};background:rgba(0,0,0,.35)}.fgh-pips span.on{background:${P.gold || '#ffd23a'}}
.fgh-mid{flex:0 0 auto;display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*.3)}
.fgh-time{min-width:calc(var(--u)*9);text-align:center;font-size:calc(var(--u)*6);line-height:1;color:#ffe45c;text-shadow:0 3px 0 ${ink},0 0 8px rgba(0,0,0,.5);font-variant-numeric:tabular-nums}
.fgh-info{font-size:calc(var(--u)*1.9);background:rgba(0,0,0,.45);padding:2px calc(var(--u)*1);border-radius:${pixel ? '0' : '99px'};white-space:nowrap}
.fgh-bot{position:absolute;left:calc(var(--u)*2 + env(safe-area-inset-left,0px));right:calc(var(--u)*2 + env(safe-area-inset-right,0px));bottom:calc(var(--u)*1.6 + env(safe-area-inset-bottom,0px));display:none;justify-content:space-between}
.fgh.touch .fgh-bot{bottom:auto;top:calc(var(--u)*15 + env(safe-area-inset-top,0px))}
.fgh-en{width:32%;display:flex;flex-direction:column;gap:2px}.fgh-en.r{align-items:flex-end}
.fgh-en small{font-size:calc(var(--u)*1.7);opacity:.9;text-shadow:0 1px 0 ${ink}}
.fgh-bar{position:relative;width:100%;height:calc(var(--u)*1.9);background:rgba(0,0,0,.5);border:2px solid ${ink};border-radius:${pixel ? '0' : '99px'};overflow:hidden}
.fgh-bar i{position:absolute;top:0;bottom:0;left:0;background:linear-gradient(90deg,#3aa0ff,#8fd3ff)}.fgh-en.r .fgh-bar i{left:auto;right:0}
.fgh-bar.full i{background:linear-gradient(90deg,#ffe45c,#ffffff,#ffe45c);animation:fghfl .35s infinite alternate}
@keyframes fghfl{to{filter:brightness(1.4)}}
.fgh-banner{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%) scale(.6);font-size:calc(var(--u)*12);line-height:1;white-space:nowrap;text-shadow:0 5px 0 ${ink},0 0 18px rgba(0,0,0,.55);opacity:0;transition:opacity .15s,transform .2s cubic-bezier(.3,1.6,.5,1)}
.fgh-banner.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.fgh-toast{position:absolute;left:50%;top:24%;transform:translateX(-50%);font-size:calc(var(--u)*3.6);white-space:nowrap;text-shadow:0 3px 0 ${ink};opacity:0;transition:opacity .2s}.fgh-toast.on{opacity:1}
.fgh-lines{position:absolute;left:calc(var(--u)*2);top:calc(var(--u)*13);display:none;background:${card};color:${text};border:2px solid ${night ? P.accent : ink};border-radius:${pixel ? '0' : '10px'};padding:calc(var(--u)*.4) calc(var(--u)*1.2);font-size:calc(var(--u)*2.2);max-width:40%;line-height:1.25}
.fgh.touch .fgh-lines{top:calc(var(--u)*21)}
.fgh-lines div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fgh-dim{position:absolute;inset:0;background:rgba(0,0,0,.5);display:none;align-items:center;justify-content:center;pointer-events:auto}.fgh-dim.on{display:flex}
.fgh-card{background:${card};color:${text};border:4px solid ${night ? P.accent : ink};border-radius:${pixel ? '0' : '22px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2);width:min(96%,calc(var(--u)*150));max-height:94%;overflow:auto;text-align:center;animation:fghin .22s ease-out}
@keyframes fghin{from{transform:scale(.88);opacity:0}}
.fgh-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.4);color:${night ? P.accent : ink};line-height:1.1;text-shadow:0 3px 0 ${night ? "transparent" : P.accent}}
.fgh-modes{display:flex;gap:calc(var(--u)*1);justify-content:center;flex-wrap:wrap;margin-bottom:calc(var(--u)*1.2)}
.fgh-mode{pointer-events:auto;cursor:pointer;font:inherit;font-size:calc(var(--u)*2.4);padding:calc(var(--u)*.8) calc(var(--u)*2);border-radius:${pixel ? '0' : '99px'};border:3px solid ${night ? P.accent : ink};background:transparent;color:${text};touch-action:manipulation}
.fgh-mode.on{background:${P.accent};color:${ink}}.fgh-mode.foc{outline:3px dashed ${c1};outline-offset:2px}
.fgh-sub{font-size:calc(var(--u)*2);opacity:.75;margin:-2px 0 calc(var(--u)*1)}
.fgh-grid{display:grid;grid-template-columns:repeat(var(--cols,4),1fr);gap:calc(var(--u)*1)}
.fgh-f{pointer-events:auto;cursor:pointer;position:relative;border:3px solid ${night ? 'rgba(255,255,255,.25)' : 'rgba(0,0,0,.2)'};border-radius:${pixel ? '0' : '14px'};padding:calc(var(--u)*.6);background:${night ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'};display:flex;flex-direction:column;align-items:center;gap:2px;font-size:calc(var(--u)*2.2);touch-action:manipulation}
.fgh-f img{width:100%;aspect-ratio:1;max-height:calc(var(--u)*var(--fit,200));object-fit:contain;image-rendering:${pixel ? 'pixelated' : 'auto'}}
.fgh-f.c1{border-color:${c1};box-shadow:0 0 0 3px ${c1}}.fgh-f.c2{border-color:${c2};box-shadow:0 0 0 3px ${c2}}.fgh-f.c1.c2{box-shadow:0 0 0 3px ${c1},0 0 0 7px ${c2}}
.fgh-f em{position:absolute;top:2px;left:4px;font-style:normal;font-size:calc(var(--u)*1.7);color:${ink};background:${c1};padding:0 4px;border-radius:4px}.fgh-f em.p2{left:auto;right:4px;background:${c2}}
.fgh-sel{display:flex;gap:calc(var(--u)*2);align-items:center}.fgh-sel .fgh-grid{flex:1;min-width:0}.fgh-sel aside{flex:0 0 calc(var(--u)*46)}.fgh-sel h3{margin:0;font-size:calc(var(--u)*4);line-height:1.1}
.fgh.tall .fgh-sel{display:block}.fgh.tall .fgh-sel aside{margin-top:calc(var(--u)*2)}
.fgh-about{display:grid;grid-template-columns:auto 1fr;gap:calc(var(--u)*.4) calc(var(--u)*1.2);align-items:center;text-align:left;margin:calc(var(--u)*1.2) auto 0;max-width:calc(var(--u)*70);font-size:calc(var(--u)*2.1)}
.fgh-st{height:calc(var(--u)*1.4);border-radius:99px;background:rgba(127,127,127,.3);overflow:hidden}.fgh-st i{display:block;height:100%;background:${P.accent}}
.fgh-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.fgh-btn{pointer-events:auto;cursor:pointer;font:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1) calc(var(--u)*4);border-radius:${pixel ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.fgh-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}.fgh-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}
.fgh-vs{display:flex;align-items:center;justify-content:center;gap:calc(var(--u)*3)}
.fgh-vs figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:calc(var(--u)*3)}
.fgh-vs img{width:calc(var(--u)*26);height:calc(var(--u)*26);object-fit:contain;image-rendering:${pixel ? 'pixelated' : 'auto'};animation:fghl .4s ease-out}.fgh-vs figure.r img{animation-name:fghr}
@keyframes fghl{from{transform:translateX(-60%);opacity:0}}@keyframes fghr{from{transform:translateX(60%);opacity:0}}
.fgh-vs b{font-size:calc(var(--u)*9);color:${P.danger || '#ff3b30'};text-shadow:0 4px 0 ${ink}}
.fgh-q{font-size:calc(var(--u)*2.4);opacity:.85;margin-top:calc(var(--u)*.6)}
.fgh-lad{display:flex;gap:calc(var(--u)*.6);justify-content:center;margin-top:calc(var(--u)*1.2)}
.fgh-lad img{width:calc(var(--u)*7);height:calc(var(--u)*7);object-fit:contain;border:2px solid transparent;border-radius:${pixel ? '0' : '8px'};opacity:.45;image-rendering:${pixel ? 'pixelated' : 'auto'}}.fgh-lad img.done{opacity:.2;filter:grayscale(1)}.fgh-lad img.cur{opacity:1;border-color:${P.accent}}
.fgh-pads{position:absolute;inset:auto 0 0 0;height:46%;display:none;pointer-events:none}.fgh.duo .fgh-pads{display:block}
.fgh-pad{position:absolute;bottom:calc(var(--u)*2 + env(safe-area-inset-bottom,0px));display:flex;gap:calc(var(--u)*2);align-items:flex-end}.fgh-pad.a{left:calc(var(--u)*2 + env(safe-area-inset-left,0px))}.fgh-pad.b{right:calc(var(--u)*2 + env(safe-area-inset-right,0px));flex-direction:row-reverse}
.fgh-dp{display:grid;grid-template-columns:repeat(3,44px);grid-template-rows:repeat(3,44px)}
.fgh-k{pointer-events:auto;width:44px;height:44px;border-radius:${pixel ? '0' : '50%'};border:2px solid rgba(255,255,255,.7);background:rgba(0,0,0,.35);color:#fff;font-size:20px;display:flex;align-items:center;justify-content:center;touch-action:none}.fgh-k.on{background:rgba(255,255,255,.45)}
.fgh-kb{display:grid;grid-template-columns:repeat(2,54px);gap:8px}.fgh-kb .fgh-k{width:54px;height:54px;font-size:24px}
.fgh-pad.a .fgh-k{border-color:${c1}}.fgh-pad.b .fgh-k{border-color:${c2}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'fgh'
  const side = (r) => `<div class="fgh-side${r ? ' r' : ''}"><img class="fgh-face" alt=""><div class="fgh-col"><span class="fgh-name"></span><div class="fgh-hp"><b></b><i></i></div><div class="fgh-pips"></div></div></div>`
  root.innerHTML = `<div class="fgh-top">${side(0)}<div class="fgh-mid"><span class="fgh-time">60</span><span class="fgh-info"></span></div>${side(1)}</div>` +
    `<div class="fgh-bot"><div class="fgh-en"><small></small><div class="fgh-bar"><i></i></div></div><div class="fgh-en r"><small></small><div class="fgh-bar"><i></i></div></div></div>` +
    '<div class="fgh-banner"></div><div class="fgh-toast"></div><div class="fgh-lines"></div><div class="fgh-pads"></div><div class="fgh-dim"><div class="fgh-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)]
  const el = { sides: qa('.fgh-side'), time: q('.fgh-time'), info: q('.fgh-info'), en: qa('.fgh-en'), banner: q('.fgh-banner'), toast: q('.fgh-toast'), lines: q('.fgh-lines'), dim: q('.fgh-dim'), card: q('.fgh-card'), pads: q('.fgh-pads') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  let bannerT = 0, toastT = 0, btns = [], sel = null, last = {}

  const api = {
    root,
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      if (root.classList.contains('tall') !== r.height > r.width) { root.classList.toggle('tall'); if (sel) drawSelect() }
      root.style.setProperty('--u', (Math.min(r.width, r.height * 1.6) / 160).toFixed(2) + 'px')
    },
    // fight: полоски боя; none: только окна (меню, «VS», итог); off: слой спрятан (главное меню набора).
    show(mode) { root.classList.toggle('on', mode !== 'off'); root.classList.toggle('ft', mode === 'fight') },
    touch(on) { root.classList.toggle('touch', !!on) },
    // Бой: портреты, имена, кружки побед по числу раундов.
    match(names, faces, rounds) {
      el.sides.forEach((s, i) => { s.querySelector('.fgh-face').src = faces[i]; s.querySelector('.fgh-name').textContent = names[i]; s.querySelector('.fgh-pips').innerHTML = '<span></span>'.repeat(rounds) })
      el.en.forEach((e, i) => { e.querySelector('small').textContent = names[i] })
      last = {}
    },
    // st: снимок сессии; info: строка места (турнир, выживание).
    sync(dt, st, info) {
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!st || !st.p1) return
      const tm = T.rules.time ? String(Math.max(0, st.timer)) : '∞'
      if (last.tm !== tm) { last.tm = tm; el.time.textContent = tm }
      if (last.info !== info) { last.info = info; el.info.textContent = info; el.info.style.display = info ? '' : 'none' }
      ;[st.p1, st.p2].forEach((p, i) => {
        const k = Math.max(0, p.hp / p.maxHp), s = el.sides[i], w = (k * 100).toFixed(1) + '%'
        if (last['hp' + i] !== w) { last['hp' + i] = w; s.querySelector('.fgh-hp i').style.width = w; s.querySelector('.fgh-hp b').style.width = w; s.querySelector('.fgh-hp').classList.toggle('low', k < 0.3) }
        const pips = s.querySelectorAll('.fgh-pips span'); pips.forEach((d, j) => d.classList.toggle('on', j < p.wins))
        const e = el.en[i], ew = Math.min(100, p.energy) + '%'
        if (last['en' + i] !== ew) { last['en' + i] = ew; e.querySelector('i').style.width = ew; e.querySelector('.fgh-bar').classList.toggle('full', p.energy >= 100); e.querySelector('small').textContent = p.energy >= 100 ? X.superReady : p.name }
      })
    },
    banner(t, color, sec) { el.banner.textContent = t; el.banner.style.color = color || '#ffffff'; el.banner.classList.remove('on'); void el.banner.offsetWidth; el.banner.classList.add('on'); bannerT = sec || 1.2 },
    toast(t, sec) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec || 1.8 },
    lines(list) { el.lines.style.display = list.length ? 'block' : 'none'; el.lines.innerHTML = list.slice(0, 6).map((t) => '<div>' + esc(t) + '</div>').join('') },

    // ---------- окна ----------
    panel(o) {
      sel = null
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${o.html || ''}${o.text ? `<div class="fgh-q">${esc(o.text)}</div>` : ''}<div class="fgh-row"></div>`
      const row = el.card.querySelector('.fgh-row')
      btns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'fgh-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); btns = []; sel = null },
    get open() { return el.dim.classList.contains('on') },
    // «VS»: два бойца, арена, место в турнире и лестница соперников (ladder: [{ face, done, cur }]).
    vs(a, b, sub, ladder) {
      const lad = ladder ? `<div class="fgh-lad">${ladder.map((l) => `<img alt="" src="${l.face}" class="${l.done ? 'done' : l.cur ? 'cur' : ''}">`).join('')}</div>` : ''
      api.panel({ title: sub || X.vs, html: `<div class="fgh-vs"><figure><img alt="" src="${a.face}"><span>${esc(a.name)}</span></figure><b>${esc(X.vs)}</b><figure class="r"><img alt="" src="${b.face}"><span>${esc(b.name)}</span></figure></div>${b.line ? `<div class="fgh-q">«${esc(b.line)}»</div>` : ''}${lad}` })
    },
    // Выбор: o { modes, mode, faces, versus, onMode(m), onDone(picks) }. Клавиши: nav(dx, dy), primary().
    select(o) {
      sel = { o, mode: o.mode, cur: [0, 1], who: 0, picks: [], focus: 'grid' }
      drawSelect()
      el.dim.classList.add('on')
      return sel
    },
    nav(dx, dy) {
      if (!sel) return false
      const n = T.fighters.length, cols = colsOf(n)
      if (sel.focus === 'modes') {
        if (dy > 0) sel.focus = 'grid'
        else if (dx) { const m = sel.o.modes, i = (m.indexOf(sel.mode) + dx + m.length) % m.length; setMode(m[i]); return true }
      } else {
        const c = sel.cur[sel.who]
        if (dy < 0 && c < cols && sel.o.modes.length > 1) sel.focus = 'modes'
        else sel.cur[sel.who] = Math.max(0, Math.min(n - 1, c + dx + dy * cols))
      }
      drawSelect()
      return true
    },
    primary() {
      if (sel) { if (sel.focus === 'modes') { sel.focus = 'grid'; drawSelect(); return true } pick(sel.cur[sel.who]); return true }
      if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true }
      return false
    },
    get selecting() { return !!sel },

    // ---------- телефон, двое: половина экрана каждому ----------
    pads(on, state) {
      root.classList.toggle('duo', !!on)
      if (!on || el.pads.childElementCount) return
      const pad = (i) => {
        const d = doc.createElement('div'); d.className = 'fgh-pad ' + (i ? 'b' : 'a')
        const dirs = [['', ''], ['up', '▲'], ['', ''], ['left', '◀'], ['', ''], ['right', '▶'], ['', ''], ['down', '▼'], ['', '']]
        d.innerHTML = '<div class="fgh-dp">' + dirs.map(([a, l]) => (a ? `<button type="button" class="fgh-k" data-a="${a}">${l}</button>` : '<span></span>')).join('') + '</div>' +
          '<div class="fgh-kb">' + [['lp', '👊'], ['hp', '💥'], ['lk', '🦶'], ['sp', '✨']].map(([a, l]) => `<button type="button" class="fgh-k" data-a="${a}">${l}</button>`).join('') + '</div>'
        for (const b of d.querySelectorAll('.fgh-k')) {
          const a = b.dataset.a, down = (e) => { e.preventDefault(); e.stopPropagation(); state[i][a] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId) } catch (_) {} }
          const up = (e) => { e.preventDefault(); state[i][a] = false; b.classList.remove('on') }
          b.addEventListener('pointerdown', down); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up)
        }
        return d
      }
      el.pads.append(pad(0), pad(1))
    },
  }
  function setMode(m) { sel.mode = m; sel.who = 0; sel.picks = []; if (sel.o.onMode) sel.o.onMode(m) }
  function pick(i) {
    sel.picks[sel.who] = i
    if (sel.mode === 'versus' && sel.who === 0) { sel.who = 1; sel.cur[1] = (i + 1) % T.fighters.length; drawSelect(); return }
    const o = sel.o, picks = sel.picks.slice(), mode = sel.mode
    api.close()
    o.onDone(mode, picks)
  }
  // Сетка входит в экран целиком: лёжа рядом с ней сведения о бойце, стоя под ней.
  const colsOf = (n) => (n <= 4 || root.classList.contains('tall') ? Math.min(4, n) : n <= 8 ? Math.ceil(n / 2) : n <= 10 ? 5 : 6)
  function drawSelect() {
    const o = sel.o, n = T.fighters.length, cols = colsOf(n), fit = root.classList.contains('tall') ? 200 : Math.max(8, 70 / Math.ceil(n / cols) - 6.5), mode = sel.mode, f = T.fighters[sel.cur[sel.who]]
    const modes = o.modes.length > 1 ? `<div class="fgh-modes">${o.modes.map((m) => `<button type="button" class="fgh-mode${m === mode ? ' on' : ''}${sel.focus === 'modes' && m === mode ? ' foc' : ''}" data-m="${m}">${esc(X[m])}</button>`).join('')}</div>` : ''
    const who = mode === 'versus' ? (sel.who ? X.p2 : X.p1) + ': ' : ''
    const grid = `<div class="fgh-grid" style="--cols:${cols};--fit:${fit.toFixed(1)}">${T.fighters.map((x, i) => {
      const c = (sel.cur[0] === i && sel.who === 0) || sel.picks[0] === i ? ' c1' : '', c2 = mode === 'versus' && ((sel.who === 1 && sel.cur[1] === i) || sel.picks[1] === i) ? ' c2' : ''
      return `<div class="fgh-f${c}${c2}" data-i="${i}">${sel.picks[0] === i ? '<em>1</em>' : ''}${sel.picks[1] === i ? '<em class="p2">2</em>' : ''}<img alt="" src="${o.faces[i]}"><span>${esc(x.name)}</span></div>`
    }).join('')}</div>`
    const bar = (v) => `<div class="fgh-st"><i style="width:${Math.round(Math.max(0.08, Math.min(1, (v - 0.5) / 1)) * 100)}%"></i></div>`
    const about = `<div class="fgh-about"><span>${esc(X.speed)}</span>${bar(f.speed)}<span>${esc(X.power)}</span>${bar(f.power)}<span>${esc(X.reach)}</span>${bar(f.reach)}<span>${esc(X.special)}</span><span>${esc(f.special)}</span><span>${esc(X.combo)}</span><span>${esc(f.combo.name)}: ${f.combo.keys.map((k) => KEY_ICON[k]).join(' ')}</span></div>`
    el.card.innerHTML = `<h2>${esc(who + T.texts.choose)}</h2>${modes}<div class="fgh-sub">${esc(mode === 'versus' ? X.versusInfo + '. ' + (o.touch ? X.touch2[0] : X.duo[0] + '. ' + X.duo[1]) : X[mode + 'Info'] || '')}</div><div class="fgh-sel">${grid}<aside><h3>${esc(f.name)}</h3>${about}<div class="fgh-row"><button type="button" class="fgh-btn">${esc(mode === 'versus' && sel.who === 0 ? X.next : X.go)}</button></div></aside></div>`
    for (const b of el.card.querySelectorAll('.fgh-mode')) b.addEventListener('click', (e) => { e.stopPropagation(); setMode(b.dataset.m); drawSelect() })
    for (const c of el.card.querySelectorAll('.fgh-f')) c.addEventListener('click', (e) => { e.stopPropagation(); const i = +c.dataset.i; if (sel.cur[sel.who] === i || sel.o.tap) pick(i); else { sel.cur[sel.who] = i; drawSelect() } })
    el.card.querySelector('.fgh-row .fgh-btn').addEventListener('click', (e) => { e.stopPropagation(); pick(sel.cur[sel.who]) })
  }
  return api
}
export { fill }
