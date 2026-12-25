/*
 * genre-match3-hud.js: экран движка genre-match3.js поверх холста: панель уровня (номер, ходы или время, очки с
 * тремя звёздами, цели со значками фишек и препятствий), герой с репликами, заголовок карты и кнопка «Играть»,
 * окна перед уровнем (реплика героя, цели) и после (звёзды, «Дальше», «Ещё раз», «К карте»), короткие надписи.
 * Слой повторяет прямоугольник холста (place): телефон вертикально панель сверху и герой снизу, компьютер панель слева.
 * Цвета и шрифт стиля игры (L.look). Кнопки жмутся мышью, пальцем и клавишами Enter или пробел (primary()).
 */
import { fill, goalText } from './genre-match3-theme.js'

// Сколько холста занимает экран: поле встаёт в остальное.
export const RESERVE = { tall: { top: 0.17, bottom: 0.12 }, wide: { left: 0.3 }, map: { top: 0.1, bottom: 0.14 } }
const ICON = { ice: '❄', jelly: '◼', crate: '▣', score: '★', drop: '⬇' }

export function makeHud(T, look, icons) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night
  const card = night ? 'rgba(8,6,24,.86)' : 'rgba(255,253,246,.94)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '16px'
  const css = `
.m3h{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.m3h.on{display:block}.m3h *{box-sizing:border-box}
.m3h-bar{position:absolute;display:none;gap:calc(var(--u)*1.2);padding:calc(var(--u)*1.2);background:${card};border:3px solid ${night ? P.accent : ink};border-radius:${round};box-shadow:0 4px 0 ${night ? 'transparent' : 'rgba(0,0,0,.35)'}}
.m3h.lv .m3h-bar{display:flex}
.m3h.tall .m3h-bar{left:calc(var(--u)*1.5);right:calc(var(--u)*1.5 + 52px);top:calc(var(--u)*1.2 + env(safe-area-inset-top,0px));height:15%;align-items:center;justify-content:space-between}
.m3h.tall .m3h-mv{font-size:calc(var(--u)*9.5)}.m3h.tall .m3h-lv{font-size:calc(var(--u)*3.3)}.m3h.tall .m3h-k{font-size:calc(var(--u)*2.6)}.m3h.tall .m3h-sc{font-size:calc(var(--u)*4.6)}
.m3h.tall .m3h-g{font-size:calc(var(--u)*4)}.m3h.tall .m3h-g img,.m3h.tall .m3h-g span.ic{width:calc(var(--u)*7.5);height:calc(var(--u)*7.5)}.m3h.tall .m3h-meter{width:calc(var(--u)*24);height:calc(var(--u)*1.9)}
.m3h.tall .m3h-goals{flex-direction:column;gap:calc(var(--u)*.4)}.m3h.tall .m3h-bub{font-size:calc(var(--u)*3.4)}
.m3h.wide .m3h-bar{left:calc(var(--u)*1.6 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.6);width:27%;bottom:calc(var(--u)*1.6);flex-direction:column;justify-content:flex-start}
.m3h-box{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:0}
.m3h-k{font-size:calc(var(--u)*1.9);opacity:.75;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap}
.m3h-mv{font-size:calc(var(--u)*6.2);line-height:1;color:${P.accent};text-shadow:0 2px 0 ${night ? '#000' : 'rgba(0,0,0,.25)'};font-variant-numeric:tabular-nums}
.m3h-mv.low{color:${P.danger};animation:m3pulse .6s infinite alternate}
@keyframes m3pulse{to{transform:scale(1.12)}}
.m3h-lv{font-size:calc(var(--u)*2.6);white-space:nowrap}
.m3h-sc{font-size:calc(var(--u)*3);font-variant-numeric:tabular-nums}
.m3h-meter{position:relative;width:calc(var(--u)*16);height:calc(var(--u)*1.4);border-radius:99px;background:${night ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.18)'};margin-top:calc(var(--u)*.6);overflow:visible}
.m3h-meter i{position:absolute;left:0;top:0;bottom:0;border-radius:99px;background:linear-gradient(90deg,${P.gold},${P.accent});width:0}
.m3h-meter b{position:absolute;top:50%;transform:translate(-50%,-50%);font-size:calc(var(--u)*2.2);color:${night ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.25)'};text-shadow:none}.m3h-meter b.on{color:${P.gold};text-shadow:0 0 6px rgba(0,0,0,.45)}
.m3h-goals{display:flex;gap:calc(var(--u)*1.2);flex-wrap:wrap;justify-content:center}
.m3h-g{display:flex;align-items:center;gap:calc(var(--u)*.5);font-size:calc(var(--u)*2.7);font-variant-numeric:tabular-nums;white-space:nowrap}
.m3h-g img,.m3h-g span.ic{width:calc(var(--u)*5);height:calc(var(--u)*5);display:inline-flex;align-items:center;justify-content:center;font-size:calc(var(--u)*3.4);object-fit:contain}
.m3h-g.ok{color:#3fbf4a}.m3h-g.ok::after{content:'✓';margin-left:2px}
.m3h.wide .m3h-goals{flex-direction:column;align-items:flex-start;gap:calc(var(--u)*1.6)}
.m3h.wide .m3h-g{font-size:calc(var(--u)*4)}.m3h.wide .m3h-g img,.m3h.wide .m3h-g span.ic{width:calc(var(--u)*8);height:calc(var(--u)*8)}
.m3h.wide .m3h-mv{font-size:calc(var(--u)*10)}.m3h.wide .m3h-lv{font-size:calc(var(--u)*3.6)}.m3h.wide .m3h-sc{font-size:calc(var(--u)*4.2)}.m3h.wide .m3h-k{font-size:calc(var(--u)*2.3)}
.m3h.wide .m3h-meter{width:calc(var(--u)*22);height:calc(var(--u)*1.8)}.m3h.wide .m3h-box{gap:calc(var(--u)*.3)}
.m3h-hero{position:absolute;display:none;align-items:flex-end;gap:calc(var(--u)*.8)}
.m3h.lv .m3h-hero{display:flex}
.m3h.tall .m3h-hero{left:calc(var(--u)*1.5);bottom:calc(var(--u)*1 + env(safe-area-inset-bottom,0px));height:11%;right:calc(var(--u)*1.5)}
.m3h.wide .m3h-hero{left:calc(var(--u)*3);bottom:calc(var(--u)*3);width:24%;flex-direction:column;align-items:flex-start}.m3h.wide .m3h-bub{max-width:100%;font-size:calc(var(--u)*2.8)}
.m3h-hero img{height:100%;max-height:calc(var(--u)*13);image-rendering:${look.ui === 'block' ? 'pixelated' : 'auto'};filter:drop-shadow(0 3px 0 rgba(0,0,0,.25))}
.m3h.wide .m3h-hero img{height:calc(var(--u)*17);max-height:none}
.m3h-bub{background:${card};border:3px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.8) calc(var(--u)*1.4);font-size:calc(var(--u)*2.4);max-width:70%;opacity:0;transform:translateY(6px);transition:opacity .2s,transform .2s}
.m3h-bub.on{opacity:1;transform:none}
.m3h-map{position:absolute;left:0;right:0;top:0;bottom:0;display:none}
.m3h.mp .m3h-map{display:block}
.m3h-head{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--u)*1.4 + env(safe-area-inset-top,0px));background:${card};border:3px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.8) calc(var(--u)*2);text-align:center;white-space:nowrap;max-width:calc(100% - 120px)}
.m3h-head b{display:block;font-size:calc(var(--u)*3.2);color:${P.accent};overflow:hidden;text-overflow:ellipsis}.m3h-head span{font-size:calc(var(--u)*2.2)}
.m3h-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1.2) calc(var(--u)*4);border-radius:${look.ui === 'block' ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.m3h-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}
.m3h-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}
.m3h-go{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(var(--u)*2 + env(safe-area-inset-bottom,0px));white-space:nowrap}
.m3h-go:active{transform:translate(-50%,3px)}
.m3h-dim{position:absolute;inset:0;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center;pointer-events:auto}
.m3h-dim.on{display:flex}
.m3h-card{background:${card};border:4px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '26px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2.2);width:min(92%,calc(var(--u)*62));text-align:center;animation:m3in .25s ease-out}
@keyframes m3in{from{transform:scale(.85);opacity:0}}
.m3h-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.4);color:${P.accent};line-height:1.1}
.m3h-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*1) 0}
.m3h-who img{width:calc(var(--u)*13);height:calc(var(--u)*13);object-fit:contain;flex:0 0 auto;image-rendering:${look.ui === 'block' ? 'pixelated' : 'auto'}}
.m3h-who p{margin:0;font-size:calc(var(--u)*2.7);line-height:1.3}.m3h-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.m3h-list{display:flex;flex-direction:column;gap:calc(var(--u)*.6);margin:calc(var(--u)*1.2) 0;font-size:calc(var(--u)*2.6);align-items:center}
.m3h-list div{display:flex;align-items:center;gap:calc(var(--u)*.8)}.m3h-list img,.m3h-list span.ic{width:calc(var(--u)*4.4);height:calc(var(--u)*4.4);display:inline-flex;align-items:center;justify-content:center;object-fit:contain}
.m3h-stars{font-size:calc(var(--u)*7.5);letter-spacing:.08em;margin:calc(var(--u)*.6) 0}.m3h-stars i{font-style:normal;color:rgba(0,0,0,.18);display:inline-block}.m3h-stars i.on{color:${P.gold};text-shadow:0 3px 0 ${ink};animation:m3star .45s cubic-bezier(.3,1.6,.5,1) both}
@keyframes m3star{from{transform:scale(0) rotate(-40deg)}}
.m3h-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.m3h-toast{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%) scale(.9);font-size:calc(var(--u)*4.6);color:#fff;text-shadow:0 3px 0 ${ink},0 0 14px rgba(0,0,0,.5);opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap;text-align:center}
.m3h-toast.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.m3h-lines{position:absolute;display:none;background:${card};border:2px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '10px'};padding:calc(var(--u)*.4) calc(var(--u)*1.2);font-size:calc(var(--u)*2.3);max-width:46%;line-height:1.25}
.m3h.wide .m3h-lines{font-size:calc(var(--u)*2.8);max-width:26%}
.m3h-lines div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'm3h tall'
  root.innerHTML = '<div class="m3h-bar"></div><div class="m3h-hero"><img alt=""><div class="m3h-bub"></div></div>' +
    '<div class="m3h-map"><div class="m3h-head"><b></b><span></span></div><button type="button" class="m3h-btn m3h-go"></button></div>' +
    '<div class="m3h-toast"></div><div class="m3h-lines"></div><div class="m3h-dim"><div class="m3h-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { bar: q('.m3h-bar'), hero: q('.m3h-hero img'), bub: q('.m3h-bub'), head: q('.m3h-head'), headT: q('.m3h-head b'), sub: q('.m3h-head span'), go: q('.m3h-go'), toast: q('.m3h-toast'), lines: q('.m3h-lines'), dim: q('.m3h-dim'), card: q('.m3h-card') }
  // Свои строки игры (game.hud.line): на уровне под панелью (телефон) или под целями (компьютер), на карте под
  // заголовком; место пересчитывается в sync.
  const lines = new Map()
  function placeLines() {
    if (!lines.size) return
    const R = root.getBoundingClientRect(), lv = root.classList.contains('lv'), wide = root.classList.contains('wide')
    const box = lv ? (wide ? [...el.bar.querySelectorAll('.m3h-box')].pop() || el.bar : el.bar) : el.head
    const r = box.getBoundingClientRect(), u = parseFloat(root.style.getPropertyValue('--u')) || 6
    el.lines.style.top = Math.round(r.bottom - R.top + u) + 'px'
    el.lines.style.left = Math.round((lv ? el.bar.getBoundingClientRect().left : r.left) - R.left + (lv && wide ? u * 1.2 : 0)) + 'px'
  }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) { el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true }); el.go.addEventListener(t, (e) => e.stopPropagation(), { passive: true }) }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  el.hero.src = icons.hero
  const iconOf = (g) => { const src = g.kind === 'collect' ? icons.tiles[g.tile] : g.kind === 'drop' ? icons.item : icons.goal && icons.goal[g.kind]; return src ? `<img alt="" src="${src}">` : `<span class="ic">${ICON[g.kind] || '•'}</span>` }
  let goGo = null, panelBtns = [], bubT = 0, toastT = 0, slow = 0, cur = null

  const api = {
    root,
    // Прямоугольник холста в CSS px: слой встаёт ровно на него.
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      root.style.setProperty('--u', (Math.min(r.width, r.height) / 100).toFixed(2) + 'px')
      const wide = r.width > r.height * 1.15
      root.classList.toggle('wide', wide); root.classList.toggle('tall', !wide)
      return wide
    },
    show(mode) { root.classList.add('on'); root.classList.toggle('lv', mode === 'level'); root.classList.toggle('mp', mode === 'map'); if (mode === 'none') root.classList.remove('on') },
    // Уровень: строит панель целей.
    level(lv) {
      cur = lv
      const ice = { ice: X.ice, jelly: X.jelly, crate: X.crate }
      el.bar.innerHTML = `<div class="m3h-box"><span class="m3h-lv">${esc(fill(X.level, { n: lv.index + 1 }))}</span><span class="m3h-k">${esc(lv.time ? X.time : X.moves)}</span><span class="m3h-mv">0</span></div>` +
        `<div class="m3h-box"><span class="m3h-k">${esc(X.score)}</span><span class="m3h-sc">0</span><div class="m3h-meter"><i></i><b style="left:33%">★</b><b style="left:66%">★</b><b style="left:99%">★</b></div></div>` +
        `<div class="m3h-box"><span class="m3h-k">${esc(X.goals)}</span><div class="m3h-goals">${lv.goals.map((g, k) => `<div class="m3h-g" data-k="${k}" title="${esc(ice[g.kind] || goalText(T, g))}">${iconOf(g)}<span>0/${g.n}</span></div>`).join('')}</div></div>`
      slow = 0
    },
    // shown: счёт шага, который сейчас идёт на поле (иначе итог поля).
    sync(dt, b, shown) {
      if (bubT > 0 && (bubT -= dt) <= 0) el.bub.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if ((slow -= dt) > 0) return
      slow = 0.1
      placeLines()
      if (!b || !cur) return
      const s = Object.assign(b.snapshot(), shown || {}), mv = q('.m3h-mv')
      if (!mv) return
      const left = cur.time ? s.time : s.moves
      const v = cur.time ? Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0') : String(left)
      if (mv._v !== v) { mv._v = v; mv.textContent = v }
      mv.classList.toggle('low', cur.time ? left <= 15 : left <= 5)
      const sc = q('.m3h-sc'); if (sc._v !== s.score) { sc._v = s.score; sc.textContent = s.score }
      const top = cur.stars[1] * 1.08, k = Math.min(1, s.score / top)
      q('.m3h-meter i').style.width = (k * 100).toFixed(1) + '%'
      const bs = root.querySelectorAll('.m3h-meter b')
      bs[0].classList.toggle('on', s.goals.every(([, h, n]) => h >= n)); bs[1].classList.toggle('on', s.score >= cur.stars[0]); bs[2].classList.toggle('on', s.score >= cur.stars[1])
      bs[0].style.left = '30%'; bs[1].style.left = (cur.stars[0] / top * 100).toFixed(1) + '%'; bs[2].style.left = (cur.stars[1] / top * 100).toFixed(1) + '%'
      s.goals.forEach(([, have, need], i) => { const g = root.querySelector('.m3h-g[data-k="' + i + '"]'); if (!g) return; const t = have + '/' + need; const sp = g.querySelector('span:last-child'); if (sp._v !== t) { sp._v = t; sp.textContent = t } g.classList.toggle('ok', have >= need) })
    },
    // Место цели на экране (для полёта собранной фишки): CSS px.
    goalAt(k) { const g = root.querySelector('.m3h-g[data-k="' + k + '"]'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } },
    say(t, sec) { el.bub.textContent = t; el.bub.classList.add('on'); bubT = sec || 2.2 },
    // Своя строка: тот же id переписывает её, пустой текст убирает; не больше шести строк, видна в игре.
    line(id, text) {
      if ((lines.get(id) || '') === (text || '')) return
      if (!text) lines.delete(id)
      else if (lines.has(id) || lines.size < 6) lines.set(id, String(text))
      el.lines.style.display = lines.size ? 'block' : 'none'
      el.lines.innerHTML = [...lines.values()].map((t) => '<div>' + esc(t) + '</div>').join('')
      slow = 0
    },
    toast(t, sec) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec || 1.6 },
    map(title, sub, btn, on) { el.headT.textContent = title; el.sub.textContent = sub; el.go.textContent = btn; el.go.style.display = btn ? '' : 'none'; goGo = on },
    // Окно: { title, who: { img, name, text }, goals, stars, text, buttons: [{ text, alt, on }] }; первая кнопка главная.
    panel(o) {
      const who = o.who ? `<div class="m3h-who"><img alt="" src="${o.who.img}"><p><small>${esc(o.who.name)}</small>${esc(o.who.text)}</p></div>` : ''
      const goals = o.goals ? `<div class="m3h-list">${o.goals.map((g) => `<div>${iconOf(g)}<span>${esc(goalText(T, g))}</span></div>`).join('')}</div>` : ''
      const stars = o.stars != null ? `<div class="m3h-stars">${[0, 1, 2].map((i) => `<i class="${i < o.stars ? 'on' : ''}" style="animation-delay:${0.15 + i * 0.25}s">★</i>`).join('')}</div>` : ''
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${stars}${who}${o.text ? `<div class="m3h-list"><span>${esc(o.text)}</span></div>` : ''}${goals}<div class="m3h-row"></div>`
      const row = el.card.querySelector('.m3h-row')
      panelBtns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'm3h-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); panelBtns = [] },
    get open() { return el.dim.classList.contains('on') },
    // Enter или пробел: главная кнопка окна, иначе кнопка карты.
    primary() {
      if (el.dim.classList.contains('on') && panelBtns[0]) { const b = panelBtns[0]; api.close(); b.on(); return true }
      if (root.classList.contains('mp') && goGo && el.go.style.display !== 'none') { goGo(); return true }
      return false
    },
  }
  el.go.addEventListener('click', (e) => { e.stopPropagation(); if (goGo) goGo() })
  return api
}
