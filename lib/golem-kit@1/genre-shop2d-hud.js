/*
 * genre-shop2d-hud.js: экран движка «мастерская, магазин, кухня» (genre-shop2d.js) поверх холста: выручка дня с полосой до
 * цели (в rush выручка и сердца), день из скольких, сколько гостей ещё придёт, серия; крупные надписи, короткие
 * подсказки, свои строки (game.hud.line); окна перед днём и после (звёзды, выручка, касса), окно улучшений между днями
 * (строки с ценой и кнопкой «Купить», клавиши 1-5). Слой повторяет прямоугольник холста, кнопки жмутся мышью, пальцем,
 * Enter.
 */
import { money } from './genre-shop2d-theme.js'

export function makeHud(T, look, icon) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night || T.time === 'night'
  const card = night ? 'rgba(8,6,24,.84)' : 'rgba(255,253,246,.92)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '14px', rush = T.mode === 'rush'
  const css = `
.sph{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.sph.on{display:block}.sph *{box-sizing:border-box}
.sph-bar{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.2 + env(safe-area-inset-top,0px));right:64px;display:none;flex-wrap:wrap;gap:calc(var(--u)*.8);align-items:center}
.sph.lv .sph-bar{display:flex}
.sph-chip{display:flex;align-items:center;gap:calc(var(--u)*.6);background:${card};border:2px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.35) calc(var(--u)*1);font-size:calc(var(--u)*2.3);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.sph-chip img{width:calc(var(--u)*3.4);height:calc(var(--u)*3.4);object-fit:contain}
.sph-meter{display:block;width:calc(var(--u)*11);height:calc(var(--u)*1.5);border-radius:99px;background:rgba(0,0,0,.25);overflow:hidden;border:1px solid ${ink}}
.sph-meter s{display:block;height:100%;width:0;transition:width .25s;background:linear-gradient(90deg,#f0b429,#ffe066)}
.sph-chip.ok .sph-meter s{background:linear-gradient(90deg,#3fbf4a,#a6e85a)}
.sph-chip.hot{animation:sppulse .45s infinite alternate}
@keyframes sppulse{to{transform:scale(1.08)}}
.sph-lives{color:#ff5a5a;letter-spacing:.04em}
.sph-lines{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*7.6 + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.sph-lines div{background:${card};border-radius:${round};padding:calc(var(--u)*.3) calc(var(--u)*1);font-size:calc(var(--u)*2.1);max-width:60vw}
.sph-ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%) scale(.85);text-align:center;opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap}
.sph-ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.sph-ban b{display:block;font-size:calc(var(--u)*6);color:#fff;text-shadow:0 4px 0 ${ink},0 0 16px rgba(0,0,0,.5)}.sph-ban.bad b{color:${P.danger}}
.sph-ban span{display:block;font-size:calc(var(--u)*3);color:#ffcf3d;text-shadow:0 2px 0 ${ink}}
.sph-toast{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);font-size:calc(var(--u)*3);color:#fff;text-shadow:0 3px 0 ${ink},0 0 12px rgba(0,0,0,.5);opacity:0;transition:opacity .2s;white-space:nowrap}
.sph-toast.on{opacity:1}
.sph-dim{position:absolute;inset:0;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center;pointer-events:auto}
.sph-dim.on{display:flex}
.sph-card{background:${card};border:4px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '24px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2.2);width:min(94%,calc(var(--u)*70));text-align:center;animation:spin .25s ease-out;max-height:96%;overflow:auto}
@keyframes spin{from{transform:scale(.85);opacity:0}}
.sph-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.6);color:${P.accent};line-height:1.1}
.sph-stars{font-size:calc(var(--u)*6);letter-spacing:.1em;line-height:1}.sph-stars i{font-style:normal;color:#ffcf3d;text-shadow:0 3px 0 ${ink}}.sph-stars i.off{color:rgba(0,0,0,.18);text-shadow:none}
.sph-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*1) 0}
.sph-who img{width:calc(var(--u)*13);height:calc(var(--u)*13);object-fit:contain;flex:0 0 auto}
.sph-who p{margin:0;font-size:calc(var(--u)*2.7);line-height:1.3}.sph-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.sph-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5);margin:calc(var(--u)*1) 0;font-size:calc(var(--u)*2.4)}
.sph-rows{display:flex;flex-direction:column;gap:calc(var(--u)*.7);margin:calc(var(--u)*1) 0;text-align:left}
.sph-r{display:flex;align-items:center;gap:calc(var(--u)*1);background:${night ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'};border-radius:${round};padding:calc(var(--u)*.6) calc(var(--u)*1)}
.sph-r kbd{font:inherit;font-size:calc(var(--u)*1.8);border:2px solid ${ink};border-radius:6px;padding:0 calc(var(--u)*.6);opacity:.75}
.sph-r span{flex:1;font-size:calc(var(--u)*2.3);line-height:1.2}.sph-r small{display:block;opacity:.7;font-size:calc(var(--u)*1.8)}
.sph-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.sph-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1.1) calc(var(--u)*4);border-radius:${look.ui === 'block' ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.sph-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}
.sph-btn.sm{font-size:calc(var(--u)*2.2);min-height:44px;padding:calc(var(--u)*.6) calc(var(--u)*1.8)}
.sph-btn[disabled]{opacity:.4;cursor:default}
.sph-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'sph'
  root.innerHTML = '<div class="sph-bar"></div><div class="sph-lines"></div><div class="sph-ban"><b></b><span></span></div><div class="sph-toast"></div><div class="sph-dim"><div class="sph-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { bar: q('.sph-bar'), lines: q('.sph-lines'), ban: q('.sph-ban'), banT: q('.sph-ban b'), banS: q('.sph-ban span'), toast: q('.sph-toast'), dim: q('.sph-dim'), card: q('.sph-card') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const chip = (cls, html) => `<div class="sph-chip ${cls}">${html}</div>`
  el.bar.innerHTML = chip('sph-money', `<img alt="" src="${icon}"><span></span>` + (rush ? '' : '<i class="sph-meter"><s></s></i>'))
    + (rush ? chip('sph-l', '<span class="sph-lives"></span>') : chip('sph-day', '<span></span>'))
    + chip('sph-g', '<span></span>') + chip('sph-combo', '<span></span>')
  const part = { money: q('.sph-money span'), moneyBox: q('.sph-money'), meter: q('.sph-money s'), day: q('.sph-day span'), lives: q('.sph-lives'), guests: q('.sph-g span'), combo: q('.sph-combo span'), comboBox: q('.sph-combo') }
  const set = (e, v) => { if (e && e._v !== v) { e._v = v; e.textContent = v } }
  const lineEls = new Map()
  let btns = [], keys = [], banT = 0, toastT = 0, slow = 0
  const api = {
    root,
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      root.style.setProperty('--u', (Math.max(5.2, Math.min(r.width, r.height) / 100)).toFixed(2) + 'px')
    },
    show(mode) { root.classList.toggle('on', mode !== 'none'); root.classList.toggle('lv', mode === 'level') },
    // Снимок дня (sim.snapshot) раз в 0.1 с.
    sync(dt, s, day, days) {
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s) return
      if ((slow -= dt) > 0) return
      slow = 0.1
      set(part.money, rush ? money(T, s.earned) : money(T, s.earned) + ' / ' + money(T, s.goal))
      if (part.meter) { part.meter.style.width = Math.min(100, (s.earned / Math.max(1, s.goal)) * 100).toFixed(1) + '%'; part.moneyBox.classList.toggle('ok', s.earned >= s.goal) }
      if (part.day) set(part.day, X.day.replace('{n}', day) + (days > 1 ? ' / ' + days : ''))
      if (part.lives) set(part.lives, '♥'.repeat(Math.max(0, s.lives)) || '♡')
      set(part.guests, '👤 ' + (rush ? s.served : Math.max(0, s.left)))
      set(part.combo, '🔥 x' + Math.max(0, s.combo))
      part.comboBox.style.opacity = s.combo >= 2 ? '1' : '.55'
      part.comboBox.classList.toggle('hot', s.combo >= 5)
    },
    banner(title, sub, bad, sec) { el.banT.textContent = title || ''; el.banS.textContent = sub || ''; el.ban.classList.toggle('bad', !!bad); el.ban.classList.add('on'); banT = sec || 1.6 },
    toast(t, sec) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec || 1.4 },
    line(id, t) {
      let e = lineEls.get(id)
      if (!t) { if (e) { e.remove(); lineEls.delete(id) } return }
      if (!e) { e = doc.createElement('div'); el.lines.appendChild(e); lineEls.set(id, e) }
      e.textContent = t
    },
    // Окно: { title, stars, who: { img, name, text }, list, rows: [{ key, text, sub, btn, off, on }], buttons: [{ text, alt, on }] }.
    // Кнопка строки окно не закрывает (покупка), first кнопка окна главная (Enter).
    panel(o) {
      const stars = o.stars != null ? `<div class="sph-stars">${[0, 1, 2].map((i) => `<i class="${i < o.stars ? '' : 'off'}">★</i>`).join('')}</div>` : ''
      const who = o.who ? `<div class="sph-who"><img alt="" src="${o.who.img}"><p><small>${esc(o.who.name)}</small>${esc(o.who.text)}</p></div>` : ''
      const list = o.list && o.list.length ? `<div class="sph-list">${o.list.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''
      const rows = o.rows && o.rows.length ? `<div class="sph-rows">${o.rows.map((r, i) => `<div class="sph-r">${r.key ? `<kbd>${esc(r.key)}</kbd>` : ''}<span>${esc(r.text)}<small>${esc(r.sub || '')}</small></span><button type="button" class="sph-btn sm" data-r="${i}"${r.off ? ' disabled' : ''}>${esc(r.btn)}</button></div>`).join('')}</div>` : ''
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${stars}${who}${list}${rows}<div class="sph-row"></div>`
      keys = (o.rows || []).map((r) => (r.off ? null : r.on))
      el.card.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); const f = keys[+b.dataset.r]; if (f) f() }))
      const row = el.card.querySelector('.sph-row')
      btns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'sph-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); btns = []; keys = [] },
    get open() { return el.dim.classList.contains('on') },
    primary() { if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true } return false },
    // Строка окна по номеру (клавиши 1-5 в окне улучшений).
    row(i) { const f = keys[i]; if (el.dim.classList.contains('on') && f) { f(); return true } return false },
  }
  return api
}
