/*
 * genre-side-hud.js: экран движка genre-side.js поверх холста: сердца, монеты, цель (предметы, метры, враги, время),
 * уровень, оружие и патроны, полоса босса, крупные надписи (уровень, контрольная точка, босс, волна), короткие
 * подсказки, свои строки (game.hud.line), окна перед уровнем и после (герой, цель, итог, кнопки). Слой повторяет
 * прямоугольник холста (place), ничего не кладёт под кнопки телефона и паузу. Цвета и шрифт стиля игры (L.look).
 * Кнопки жмутся мышью, пальцем и Enter или пробелом (primary()).
 */
import { fill } from './genre-side-theme.js'

const ICON = { exit: '🚪', collect: '✦', boss: '☠', time: '⏱', distance: '➜', endless: '➜', kills: '✕' }
// Значок цели «до выхода» по своему выходу темы (world.exit); без него дверь, как было.
const EXIT_ICON = { door: '🚪', portal: '🌀', flag: '🏁' }

export function makeHud(T, look, icons) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night
  const card = night ? 'rgba(8,6,24,.82)' : 'rgba(255,253,246,.9)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '14px'
  const css = `
.sdh{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.sdh.on{display:block}.sdh *{box-sizing:border-box}
.sdh-bar{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.2 + env(safe-area-inset-top,0px));right:64px;display:none;flex-wrap:wrap;gap:calc(var(--u)*.9);align-items:center}
.sdh.lv .sdh-bar{display:flex}
.sdh-chip{display:flex;align-items:center;gap:calc(var(--u)*.5);background:${card};border:2px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.4) calc(var(--u)*1.1);font-size:calc(var(--u)*2.5);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.sdh-chip img{width:calc(var(--u)*3.2);height:calc(var(--u)*3.2);object-fit:contain;image-rendering:${look.ui === 'block' ? 'pixelated' : 'auto'}}
.sdh-hp{color:${P.danger};letter-spacing:.06em}.sdh-chip.low{animation:sdpulse .6s infinite alternate}
@keyframes sdpulse{to{transform:scale(1.08)}}
.sdh-chip.ok{color:#3fbf4a}
.sdh-lines{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*7.6 + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.sdh-lines div{background:${card};border-radius:${round};padding:calc(var(--u)*.3) calc(var(--u)*1);font-size:calc(var(--u)*2.1);max-width:60vw}
.sdh-boss{position:absolute;left:50%;transform:translateX(-50%);top:calc(var(--u)*7.4 + env(safe-area-inset-top,0px));width:min(60%,calc(var(--u)*60));display:none;text-align:center}
.sdh-boss.on{display:block}.sdh-boss b{display:block;font-size:calc(var(--u)*2.4);text-shadow:0 2px 0 ${ink},0 0 8px rgba(0,0,0,.5);color:#fff}
.sdh-boss i{display:block;height:calc(var(--u)*1.7);border-radius:99px;background:rgba(0,0,0,.45);border:2px solid ${ink};overflow:hidden}
.sdh-boss i s{display:block;height:100%;background:linear-gradient(90deg,${P.danger},${P.gold});width:100%;transition:width .2s}
.sdh-ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%) scale(.85);text-align:center;opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap}
.sdh-ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.sdh-ban b{display:block;font-size:calc(var(--u)*6.4);color:#fff;text-shadow:0 4px 0 ${ink},0 0 16px rgba(0,0,0,.5)}.sdh-ban.bad b{color:${P.danger}}
.sdh-ban span{display:block;font-size:calc(var(--u)*2.8);color:#fff;text-shadow:0 2px 0 ${ink}}
.sdh-toast{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-size:calc(var(--u)*3.4);color:#fff;text-shadow:0 3px 0 ${ink},0 0 12px rgba(0,0,0,.5);opacity:0;transition:opacity .2s;white-space:nowrap}
.sdh-toast.on{opacity:1}
.sdh-dim{position:absolute;inset:0;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center;pointer-events:auto}
.sdh-dim.on{display:flex}
.sdh-card{background:${card};border:4px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '24px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2.2);width:min(92%,calc(var(--u)*66));text-align:center;animation:sdin .25s ease-out;max-height:94%;overflow:auto}
@keyframes sdin{from{transform:scale(.85);opacity:0}}
.sdh-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.6);color:${P.accent};line-height:1.1}
.sdh-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*1) 0}
.sdh-who img{width:calc(var(--u)*13);height:calc(var(--u)*13);object-fit:contain;flex:0 0 auto;image-rendering:${look.ui === 'block' ? 'pixelated' : 'auto'}}
.sdh-who p{margin:0;font-size:calc(var(--u)*2.7);line-height:1.3}.sdh-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.sdh-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5);margin:calc(var(--u)*1) 0;font-size:calc(var(--u)*2.6)}
.sdh-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.sdh-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1.1) calc(var(--u)*4);border-radius:${look.ui === 'block' ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.sdh-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}
.sdh-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'sdh'
  root.innerHTML = '<div class="sdh-bar"></div><div class="sdh-lines"></div><div class="sdh-boss"><b></b><i><s></s></i></div><div class="sdh-ban"><b></b><span></span></div><div class="sdh-toast"></div><div class="sdh-dim"><div class="sdh-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { bar: q('.sdh-bar'), lines: q('.sdh-lines'), boss: q('.sdh-boss'), bossName: q('.sdh-boss b'), bossBar: q('.sdh-boss s'), ban: q('.sdh-ban'), banT: q('.sdh-ban b'), banS: q('.sdh-ban span'), toast: q('.sdh-toast'), dim: q('.sdh-dim'), card: q('.sdh-card') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const chip = (cls, html) => `<div class="sdh-chip ${cls}">${html}</div>`
  const g = T.goal
  el.bar.innerHTML = chip('sdh-hp', '') + chip('sdh-coin', `<img alt="" src="${icons.coin}"><span></span>`) + chip('sdh-goal', `${g.type === 'collect' ? `<img alt="" src="${icons.item}">` : (g.type === 'exit' && EXIT_ICON[T.world.exit]) || ICON[g.type] || ''}<span></span>`) + (T.mode === 'gun' ? chip('sdh-gun', '<span></span>') : '') + chip('sdh-lv', '<span></span>')
  const part = { hp: q('.sdh-hp'), coin: q('.sdh-coin span'), goal: q('.sdh-goal span'), goalBox: q('.sdh-goal'), gun: q('.sdh-gun span'), lv: q('.sdh-lv span'), lvBox: q('.sdh-lv') }
  const set = (e, v) => { if (e && e._v !== v) { e._v = v; e.textContent = v } }
  const lineEls = new Map()
  let btns = [], banT = 0, toastT = 0, slow = 0
  const api = {
    root,
    place(r) {
      Object.assign(root.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' })
      root.style.setProperty('--u', (Math.max(5.2, Math.min(r.width, r.height) / 100)).toFixed(2) + 'px')
    },
    show(mode) { root.classList.toggle('on', mode !== 'none'); root.classList.toggle('lv', mode === 'level') },
    // Снимок игры (sim.snapshot) раз в 0.1 с.
    sync(dt, s, level, levels) {
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s || (slow -= dt) > 0) return
      slow = 0.1
      set(part.hp, '❤'.repeat(Math.max(0, Math.min(8, s.lives))) || '·')
      part.hp.classList.toggle('low', s.lives <= 1)
      set(part.coin, String(s.coins))
      const v = g.type === 'collect' ? s.items + '/' + s.need : g.type === 'kills' ? s.kills + '/' + s.need : g.type === 'time' ? Math.ceil(s.timeLeft) + ' ' + 's' : g.type === 'distance' ? s.dist + '/' + s.need + ' m' : g.type === 'endless' ? s.dist + ' m' : s.boss ? Math.ceil((s.boss.hp / s.boss.max) * 100) + '%' : fill(X.level, { n: level })
      set(part.goal, v)
      part.goalBox.classList.toggle('ok', (g.type === 'collect' || g.type === 'kills') && s.need > 0 && (g.type === 'collect' ? s.items : s.kills) >= s.need)
      part.goalBox.classList.toggle('low', g.type === 'time' && s.timeLeft <= 10)
      // One chip for the level: with an exit goal and no boss the goal chip already says «Уровень n» (13.12).
      set(part.lv, levels > 1 ? level + '/' + levels : fill(X.level, { n: level }))
      const twice = levels < 2 && g.type === 'exit' && !s.boss
      if (part.lvBox && part.lvBox._h !== twice) { part.lvBox._h = twice; part.lvBox.style.display = twice ? 'none' : '' }
      if (part.gun) set(part.gun, (s.gunName || '') + (s.ammo != null ? ' · ' + (s.reloading ? '…' : s.ammo) : ''))
      if (s.boss) { el.boss.classList.add('on'); el.bossBar.style.width = Math.max(0, (s.boss.hp / s.boss.max) * 100).toFixed(1) + '%' } else el.boss.classList.remove('on')
    },
    bossName(n) { el.bossName.textContent = n || '' },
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
      const who = o.who ? `<div class="sdh-who"><img alt="" src="${o.who.img}"><p><small>${esc(o.who.name)}</small>${esc(o.who.text)}</p></div>` : ''
      const list = o.list && o.list.length ? `<div class="sdh-list">${o.list.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${who}${list}<div class="sdh-row"></div>`
      const row = el.card.querySelector('.sdh-row')
      btns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'sdh-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); btns = [] },
    get open() { return el.dim.classList.contains('on') },
    primary() { if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true } return false },
  }
  return api
}
