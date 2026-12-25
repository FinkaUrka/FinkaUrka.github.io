/*
 * genre-lane2d-hud.js: экран движка «дорога сверху» (genre-lane2d.js) поверх холста: прочность машины полосой, бензин,
 * скорость, цель этапа (время, метры, угнано, продержись), баллоны нитро, звёзды розыска, очки, этап; подсказка
 * «Угнать», когда рядом машина; крупные надписи, короткие подсказки, свои строки (game.hud.line), окна перед этапом и
 * после (машина, цель, итог, кнопки). Слой повторяет прямоугольник холста, кнопки жмутся мышью, пальцем, Enter.
 */
const GOAL_ICON = { time: '⏱', distance: '🏁', endless: '➜', escape: '🏁', survive: '⏱', steal: '🔑' }

export function makeHud(T, look, icons) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night || T.time === 'night'
  const card = night ? 'rgba(8,6,24,.82)' : 'rgba(255,253,246,.9)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '14px'
  const css = `
.lnh{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.lnh.on{display:block}.lnh *{box-sizing:border-box}
.lnh-bar{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.2 + env(safe-area-inset-top,0px));right:64px;display:none;flex-wrap:wrap;gap:calc(var(--u)*.8);align-items:center}
.lnh.lv .lnh-bar{display:flex}
.lnh-chip{display:flex;align-items:center;gap:calc(var(--u)*.5);background:${card};border:2px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.35) calc(var(--u)*1);font-size:calc(var(--u)*2.4);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.lnh-chip img{width:calc(var(--u)*3);height:calc(var(--u)*3);object-fit:contain}
.lnh-meter{display:block;width:calc(var(--u)*11);height:calc(var(--u)*1.5);border-radius:99px;background:rgba(0,0,0,.25);overflow:hidden;border:1px solid ${ink}}
.lnh-meter s{display:block;height:100%;width:100%;transition:width .2s;background:linear-gradient(90deg,#3fbf4a,#a6e85a)}
.lnh-meter.fuel s{background:linear-gradient(90deg,#ff7a1a,#ffd23d)}
.lnh-chip.low{animation:lnpulse .5s infinite alternate}.lnh-chip.low .lnh-meter s{background:${P.danger}}
@keyframes lnpulse{to{transform:scale(1.07)}}
.lnh-heat{color:#ffcf3d;letter-spacing:.04em}.lnh-heat i{font-style:normal;opacity:.25}
.lnh-steal{position:absolute;left:50%;bottom:calc(var(--u)*16);transform:translateX(-50%);display:none;background:${P.accent};color:${ink};border:3px solid ${ink};border-radius:999px;padding:calc(var(--u)*.6) calc(var(--u)*2.2);font-size:calc(var(--u)*3);box-shadow:0 4px 0 ${ink};animation:lnpulse .45s infinite alternate}
.lnh-steal.on{display:block}
.lnh-lines{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*7.4 + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.lnh-lines div{background:${card};border-radius:${round};padding:calc(var(--u)*.3) calc(var(--u)*1);font-size:calc(var(--u)*2.1);max-width:60vw}
.lnh-ban{position:absolute;left:50%;top:20%;transform:translate(-50%,-50%) scale(.85);text-align:center;opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap}
.lnh-ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.lnh-ban b{display:block;font-size:calc(var(--u)*5);color:#fff;text-shadow:0 4px 0 ${ink},0 0 16px rgba(0,0,0,.5)}.lnh-ban.bad b{color:${P.danger}}
.lnh-ban span{display:block;font-size:calc(var(--u)*3);color:#ffcf3d;text-shadow:0 2px 0 ${ink}}
.lnh-toast{position:absolute;left:50%;top:15%;transform:translate(-50%,-50%);font-size:calc(var(--u)*3.4);color:#fff;text-shadow:0 3px 0 ${ink},0 0 12px rgba(0,0,0,.5);opacity:0;transition:opacity .2s;white-space:nowrap}
.lnh-toast.on{opacity:1}
.lnh-dim{position:absolute;inset:0;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center;pointer-events:auto}
.lnh-dim.on{display:flex}
.lnh-card{background:${card};border:4px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '24px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2.2);width:min(92%,calc(var(--u)*66));text-align:center;animation:lnin .25s ease-out;max-height:94%;overflow:auto}
@keyframes lnin{from{transform:scale(.85);opacity:0}}
.lnh-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.6);color:${P.accent};line-height:1.1}
.lnh-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*1) 0}
.lnh-who img{width:calc(var(--u)*13);height:calc(var(--u)*13);object-fit:contain;flex:0 0 auto}
.lnh-who p{margin:0;font-size:calc(var(--u)*2.7);line-height:1.3}.lnh-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.lnh-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5);margin:calc(var(--u)*1) 0;font-size:calc(var(--u)*2.6)}
.lnh-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.lnh-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1.1) calc(var(--u)*4);border-radius:${look.ui === 'block' ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.lnh-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}
.lnh-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'lnh'
  root.innerHTML = '<div class="lnh-bar"></div><div class="lnh-lines"></div><div class="lnh-steal"></div><div class="lnh-ban"><b></b><span></span></div><div class="lnh-toast"></div><div class="lnh-dim"><div class="lnh-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { bar: q('.lnh-bar'), lines: q('.lnh-lines'), steal: q('.lnh-steal'), ban: q('.lnh-ban'), banT: q('.lnh-ban b'), banS: q('.lnh-ban span'), toast: q('.lnh-toast'), dim: q('.lnh-dim'), card: q('.lnh-card') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  el.steal.textContent = '🔑 ' + X.stealHint
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const chip = (cls, html) => `<div class="lnh-chip ${cls}">${html}</div>`
  const g = T.goal, fuelOn = T.pickups.includes('fuel'), nitroOn = T.pickups.includes('nitro')
  el.bar.innerHTML = chip('lnh-hp', `<img alt="" src="${icons.car}"><i class="lnh-meter"><s></s></i>`)
    + (fuelOn ? chip('lnh-fuel', `⛽<i class="lnh-meter fuel"><s></s></i>`) : '')
    + chip('lnh-goal', `${GOAL_ICON[g.type] || ''}<span></span>`)
    + chip('lnh-speed', '<span></span>')
    + (nitroOn ? chip('lnh-nitro', '<span></span>') : '')
    + (T.police.on ? chip('lnh-heat', '<span></span>') : '')
    + chip('lnh-score', '<span></span>')
    + (T.stages > 1 ? chip('lnh-lv', '<span></span>') : '')
  const part = { hp: q('.lnh-hp'), hpBar: q('.lnh-hp s'), fuel: q('.lnh-fuel'), fuelBar: q('.lnh-fuel s'), goal: q('.lnh-goal span'), goalBox: q('.lnh-goal'), speed: q('.lnh-speed span'), nitro: q('.lnh-nitro span'), heat: q('.lnh-heat span'), score: q('.lnh-score span'), lv: q('.lnh-lv span') }
  const set = (e, v) => { if (e && e._v !== v) { e._v = v; e.textContent = v } }
  const setH = (e, v) => { if (e && e._v !== v) { e._v = v; e.innerHTML = v } }
  const lineEls = new Map()
  let btns = [], banT = 0, toastT = 0, slow = 0
  const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s + ' s' }
  const api = {
    root,
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      root.style.setProperty('--u', (Math.max(5.2, Math.min(r.width, r.height) / 100)).toFixed(2) + 'px')
    },
    show(mode) { root.classList.toggle('on', mode !== 'none'); root.classList.toggle('lv', mode === 'level') },
    // Снимок игры (sim.snapshot) раз в 0.1 с.
    sync(dt, s, stage, stages, best) {
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s) { el.steal.classList.remove('on'); return }
      if ((slow -= dt) > 0) return
      slow = 0.1
      part.hpBar.style.width = Math.max(0, (s.hp / s.max) * 100).toFixed(1) + '%'
      part.hp.classList.toggle('low', s.hp <= s.max * 0.3)
      if (part.fuel) { part.fuelBar.style.width = Math.max(0, s.fuel || 0) + '%'; part.fuel.classList.toggle('low', (s.fuel || 0) < 25) }
      const n = s.goal || {}
      const v = g.type === 'time' ? mmss(s.timeLeft) + ' · ' + s.dist + '/' + n.distance + ' ' + X.meters
        : g.type === 'distance' || g.type === 'escape' ? s.dist + '/' + n.distance + ' ' + X.meters
        : g.type === 'endless' ? s.dist + ' ' + X.meters + (best ? ' · ' + X.best + ' ' + best : '')
        : g.type === 'survive' ? mmss(n.time - s.t)
        : s.stolen + '/' + n.count
      set(part.goal, v)
      part.goalBox.classList.toggle('low', (g.type === 'time' && s.timeLeft <= 10))
      set(part.speed, s.speed + ' ' + X.speed)
      if (part.nitro) set(part.nitro, s.boost ? '⚡⚡⚡' : '⚡' + s.nitro)
      if (part.heat) setH(part.heat, '★'.repeat(s.heat) + '<i>' + '★'.repeat(Math.max(0, 5 - s.heat)) + '</i>')
      set(part.score, X.score + ' ' + s.score)
      if (part.lv) set(part.lv, stage + '/' + stages)
      el.steal.classList.toggle('on', !!s.can)
    },
    banner(title, sub, bad, sec) { el.banT.textContent = title || ''; el.banS.textContent = sub || ''; el.ban.classList.toggle('bad', !!bad); el.ban.classList.add('on'); banT = sec || 1.6 },
    toast(t, sec) { el.toast.textContent = t; el.toast.classList.add('on'); toastT = sec || 1.4 },
    line(id, t) {
      let e = lineEls.get(id)
      if (!t) { if (e) { e.remove(); lineEls.delete(id) } return }
      if (!e) { e = doc.createElement('div'); el.lines.appendChild(e); lineEls.set(id, e) }
      e.textContent = t
    },
    // Окно: { title, who: { img, name, text }, list: [строки], buttons: [{ text, alt, on }] }; первая кнопка главная.
    panel(o) {
      const who = o.who ? `<div class="lnh-who"><img alt="" src="${o.who.img}"><p><small>${esc(o.who.name)}</small>${esc(o.who.text)}</p></div>` : ''
      const list = o.list && o.list.length ? `<div class="lnh-list">${o.list.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${who}${list}<div class="lnh-row"></div>`
      const row = el.card.querySelector('.lnh-row')
      btns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'lnh-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
      el.steal.classList.remove('on')
    },
    close() { el.dim.classList.remove('on'); btns = [] },
    get open() { return el.dim.classList.contains('on') },
    primary() { if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true } return false },
  }
  return api
}
