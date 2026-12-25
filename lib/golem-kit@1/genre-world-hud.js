/*
 * genre-world-hud.js: экран движка «3D-мир из-за спины»: цепочка целей (сделанные с галочкой, текущая со счётом),
 * стрелка к цели с расстоянием (поворот от взгляда камеры), жизни, сердца, таймер, патроны, мини-карта (мир, герой
 * с конусом камеры, стража с конусами, враги, цель), полосы тревоги над стражей, подсказка действия, реплика
 * собеседника, крупная надпись событий, строки своего кода.
 *
 *   const hud = makeHud(T, sim, V, { touch })
 *   hud.sync(dt)            // каждый кадр (тяжёлое — реже)
 *   hud.show(on)
 *   hud.banner(text, sub, bad, sec), hud.toast(text), hud.line(id, text)
 */
import { goalText } from './genre-world-theme.js'

export const HAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 12V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10V5.5a1.5 1.5 0 0 1 3 0V13c0 4-2.5 7-6 7-2.4 0-3.8-1.2-5-3l-2.3-3.6a1.5 1.5 0 0 1 2.4-1.8L8 13"/></svg>'
export const CROUCH_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4.6" r="2.2" fill="currentColor"/><path d="M12 8.5 9.5 13l4 2.2-1 5.3M9.5 13l-3 2.5M12.5 9.5l3.5 2.5"/><path d="M4 21.5h16" opacity=".5"/></svg>'

export function makeHud(T, sim, V, o = {}) {
  const doc = document, X = T.texts, W = sim.W, touch = !!o.touch
  const st = doc.createElement('style')
  st.textContent = `
.gw{position:fixed;inset:0;pointer-events:none;z-index:9200;font:600 15px/1.25 system-ui,"Segoe UI",sans-serif;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.gw-box{position:absolute;background:rgba(14,16,24,.55);border-radius:12px;padding:8px 11px;backdrop-filter:blur(4px)}
.gw-goals{left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));max-width:min(330px,44vw)}
.gw-goals b{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;opacity:.7;margin-bottom:3px}
.gw-goals div{padding:1px 0;opacity:.45;font-weight:500}.gw-goals div.now{opacity:1;font-weight:700;color:#ffe27a}.gw-goals div.ok{opacity:.55;text-decoration:line-through}
.gw-goals div.ok::before{content:'✓ ';color:#7dff9a;text-decoration:none}
.gw-stat{right:calc(64px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;gap:12px;align-items:center;font-size:17px}
.gw-lives{color:#ff7a8a}.gw-hp{color:#ffb0b8;letter-spacing:-1px}.gw-time{color:#9fe0ff}.gw-ammo{color:#ffe27a}
.gw-arrow{left:50%;top:calc(12px + env(safe-area-inset-top,0px));transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px 12px}
.gw-arrow i{display:block;width:26px;height:26px;transition:transform .12s linear}
.gw-map{right:calc(10px + env(safe-area-inset-right,0px));top:calc(56px + env(safe-area-inset-top,0px));padding:4px;line-height:0}
.gw-map canvas{border-radius:8px}
.gw-prompt{left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);padding:7px 14px;font-size:16px;white-space:nowrap}
.gw-prompt kbd{display:inline-block;background:#fff;color:#111;border-radius:5px;padding:0 6px;margin-right:6px;text-shadow:none;font:700 14px/20px system-ui}
.gw-say{left:50%;bottom:calc(128px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);max-width:min(560px,86vw);padding:10px 16px;font-weight:500;font-size:16px;text-align:center}
.gw-say b{color:#ffe27a;margin-right:6px}
.gw-banner{left:50%;top:30%;transform:translateX(-50%);text-align:center;font-size:34px;font-weight:800;background:none;backdrop-filter:none;text-shadow:0 2px 8px rgba(0,0,0,.7);white-space:nowrap;transition:opacity .25s}
.gw-banner small{display:block;font-size:17px;font-weight:600;opacity:.9}.gw-banner.bad{color:#ff6a6a}
.gw-bar{position:absolute;width:38px;height:6px;margin-left:-19px;border-radius:3px;background:rgba(0,0,0,.5);overflow:hidden}
.gw-bar i{display:block;height:100%;background:#ffd84a}.gw-bar.hot i{background:#ff4d4d}
.gw-bang{position:absolute;margin:-30px 0 0 -6px;font:900 24px system-ui;color:#ff4d4d;text-shadow:0 0 6px #000}
.gw-lines{left:calc(10px + env(safe-area-inset-left,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));font-weight:500}
.gw-hidden{left:50%;bottom:calc(50px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);color:#9fe0ff;font-size:14px;padding:4px 10px}
html.golem-touch-on .gw{font-size:12px}html.golem-touch-on .gw-goals{max-width:32vw;padding:6px 9px}html.golem-touch-on .gw-goals b{display:none}html.golem-touch-on .gw-prompt{bottom:calc(150px + env(safe-area-inset-bottom,0px))}
html.golem-touch-on .gw-say{bottom:calc(190px + env(safe-area-inset-bottom,0px))}html.golem-touch-on .gw-banner{font-size:26px}`
  doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gw'; doc.body.appendChild(root)
  const el = (cls, parent = root, tag = 'div') => { const e = doc.createElement(tag); e.className = cls; parent.appendChild(e); return e }
  const goals = el('gw-box gw-goals'), stat = el('gw-box gw-stat'), arrow = el('gw-box gw-arrow'), prompt = el('gw-box gw-prompt'), say = el('gw-box gw-say'), banner = el('gw-box gw-banner'), lines = el('gw-box gw-lines'), hidden = el('gw-box gw-hidden')
  arrow.innerHTML = '<i><svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 2 20 20 12 15.5 4 20z" fill="#ffe27a" stroke="#000" stroke-opacity=".5"/></svg></i><span></span>'
  const arrowI = arrow.querySelector('i'), arrowT = arrow.querySelector('span')
  const lives = el('gw-lives', stat, 'span'), hp = el('gw-hp', stat, 'span'), time = el('gw-time', stat, 'span'), ammo = el('gw-ammo', stat, 'span')
  hidden.textContent = X.hidden
  for (const e of [prompt, say, banner, lines, hidden]) e.style.display = 'none'
  const hasFoes = T.people.some((p) => p.role === 'enemy') || T.people.some((p) => p.role === 'patrol' || p.role === 'chase')
  // Мини-карта: мир один раз, сверху герой, стража, враги, цель.
  const MW = touch ? 104 : 140, k = MW / (W.half * 2), wrapM = el('gw-box gw-map'), cv = doc.createElement('canvas')
  cv.width = MW * 2; cv.height = MW * 2; cv.style.width = cv.style.height = MW + 'px'; wrapM.appendChild(cv)
  const ctx = cv.getContext('2d'), base = doc.createElement('canvas'); base.width = base.height = MW * 2
  const MX = (x) => (x + W.half) * k * 2, MZ = (z) => (z + W.half) * k * 2
  {
    const b = base.getContext('2d')
    if (b) {
      const SC = { path: '#b9b0a0', plaza: '#c8c0b2', dirt: '#9a7d5a', asphalt: '#555a64', sand: '#d8c49a', court: '#b5553a', field: '#6d5434' }
      b.fillStyle = W.base === 'dirt' ? '#8a7d58' : '#4f7a3f'; b.fillRect(0, 0, MW * 2, MW * 2)
      for (const p of W.patches) {
        const c = SC[p.s]; if (!c) continue
        b.fillStyle = c; b.strokeStyle = c
        if (p.pts) { b.lineWidth = p.w * k * 2; b.lineCap = 'round'; b.beginPath(); p.pts.forEach((q, i) => (i ? b.lineTo(MX(q[0]), MZ(q[1])) : b.moveTo(MX(q[0]), MZ(q[1])))); b.stroke() }
        else if (p.r != null) { b.beginPath(); b.arc(MX(p.x), MZ(p.z), p.r * k * 2, 0, 7); b.fill() }
        else b.fillRect(MX(p.x0), MZ(p.z0), (p.x1 - p.x0) * k * 2, (p.z1 - p.z0) * k * 2)
      }
      b.fillStyle = '#3f86b0'; for (const w of W.water) { b.beginPath(); b.arc(MX(w.x), MZ(w.z), w.r * k * 2, 0, 7); b.fill() }
      for (const s of W.solids) {
        if (s.edge) continue
        if (s.r != null) { b.fillStyle = 'rgba(30,60,30,.7)'; b.beginPath(); b.arc(MX(s.x), MZ(s.z), Math.max(1.5, s.r * k * 2 * 2.5), 0, 7); b.fill() }
        else { b.fillStyle = s.h > 3 ? '#d9cfbf' : 'rgba(40,40,40,.55)'; b.fillRect(MX(s.x - s.hw), MZ(s.z - s.hd), Math.max(1.5, s.hw * 2 * k * 2), Math.max(1.5, s.hd * 2 * k * 2)) }
      }
    }
  }
  // Полосы тревоги над стражей.
  const bars = new Map()
  const barOf = (p) => { if (!bars.has(p.uid)) { const b = el('gw-bar'); b.appendChild(doc.createElement('i')); const bang = el('gw-bang'); bang.textContent = '!'; bars.set(p.uid, { b, i: b.firstChild, bang }) } return bars.get(p.uid) }
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  const shown = (e, on) => { const v = on ? '' : 'none'; if (e.style.display !== v) e.style.display = v }
  let bannerT = 0, slowT = 0, mapT = 0, lastGoalKey = ''
  const custom = new Map()
  const api = {
    root,
    show(on) { root.style.display = on ? '' : 'none' },
    banner(text, sub, bad, sec = 1.8) { banner.innerHTML = ''; banner.append(text); if (sub) { const s = doc.createElement('small'); s.textContent = sub; banner.appendChild(s) } banner.classList.toggle('bad', !!bad); shown(banner, true); banner.style.opacity = 1; bannerT = sec },
    toast(text) { api.banner('', text, false, 1.4) },
    line(id, text) { if (text) custom.set(id, String(text)); else custom.delete(id); lines.textContent = [...custom.values()].join('\n'); lines.style.whiteSpace = 'pre-line'; shown(lines, custom.size > 0) },
    sync(dt) {
      const S = sim.S, Hs = S.hero
      if ((bannerT -= dt) <= 0 && banner.style.display !== 'none') { banner.style.opacity = 0; if (bannerT < -0.3) shown(banner, false) }
      // Стрелка к цели: угол от взгляда камеры.
      const gn = sim.goalNow()
      shown(arrow, !!gn.target && !S.won && !S.lost)
      if (gn.target) {
        const dx = gn.target[0] - Hs.x, dz = gn.target[1] - Hs.z, d = Math.hypot(dx, dz)
        const yaw = V.yaw(), fx = -Math.sin(yaw), fz = -Math.cos(yaw)
        const ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz)
        arrowI.style.transform = 'rotate(' + (ang * 180 / Math.PI).toFixed(1) + 'deg)'
        put(arrowT, Math.round(d) + (T.lang === 'en' ? ' m' : T.lang === 'pt' ? ' m' : ' м'))
      }
      // Подсказка действия и реплика.
      const n = sim.near()
      shown(prompt, !!n)
      if (n) { const key = touch ? '' : 'E'; const word = { take: X.take, drop: X.drop, deliver: X.drop, talk: X.talk, use: X.use }[n.kind]; const txt = (key ? key + '|' : '') + word + ': ' + n.name; if (prompt._v !== txt) { prompt._v = txt; prompt.innerHTML = ''; if (key) { const kb = doc.createElement('kbd'); kb.textContent = key; prompt.appendChild(kb) } prompt.append(word + ': ' + n.name) } }
      shown(say, !!S.dialog)
      if (S.dialog) { const txt = S.dialog.who + '|' + S.dialog.text; if (say._v !== txt) { say._v = txt; say.innerHTML = ''; const b = doc.createElement('b'); b.textContent = S.dialog.who + ':'; say.append(b, S.dialog.text) } }
      shown(hidden, Hs.hidden)
      // Полосы тревоги (каждый кадр: идут за головой).
      for (const p of S.people) {
        if (p.role !== 'patrol' && p.role !== 'chase') continue
        const B = barOf(p), on = (p.sus > 0.03 || p.state === 'alert' || p.state === 'search') && p.state !== 'down' && !S.won && !S.lost && (p.x - Hs.x) ** 2 + (p.z - Hs.z) ** 2 < 900
        const sp = on ? V.screenOf(p.x, 2.25 * (p.def.size || 1), p.z) : null
        shown(B.b, !!sp && p.state !== 'alert'); shown(B.bang, !!sp && (p.state === 'alert' || p.state === 'search'))
        if (sp) { B.b.style.transform = `translate(${sp.x}px,${sp.y}px)`; B.i.style.width = Math.round(p.sus * 100) + '%'; B.b.classList.toggle('hot', p.sus > 0.66); B.bang.style.transform = `translate(${sp.x}px,${sp.y}px)`; B.bang.textContent = p.state === 'search' ? '?' : '!' }
      }
      if ((slowT -= dt) > 0) return
      slowT = 0.12
      // Цели списком.
      const gk = S.gi + '|' + gn.text
      if (gk !== lastGoalKey) {
        lastGoalKey = gk
        goals.innerHTML = ''
        const b = doc.createElement('b'); b.textContent = X.goals; goals.appendChild(b)
        T.goals.forEach((g, i) => { const d = doc.createElement('div'); d.className = i < S.gi ? 'ok' : i === S.gi ? 'now' : ''; d.textContent = i === S.gi ? gn.text : goalText(T, g, i < S.gi ? g.count : 0); goals.appendChild(d) })
      }
      put(lives, '♥ ' + S.lives)
      shown(hp, hasFoes && T.people.some((p) => p.role === 'enemy')); put(hp, '▮'.repeat(Math.max(0, Math.ceil(Hs.hp))) + '▯'.repeat(Math.max(0, Hs.hpMax - Math.ceil(Hs.hp))))
      shown(time, !!T.timer); if (T.timer) { const s = Math.ceil(S.timeLeft); put(time, '⏱ ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')) }
      shown(ammo, !!Hs.gun); if (Hs.gun) put(ammo, '• ' + Hs.gun.ammo)
      // Мини-карта.
      if (!ctx || (mapT -= 0.12) > 0) return
      mapT = 0.12
      ctx.drawImage(base, 0, 0)
      const dot = (x, z, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(MX(x), MZ(z), r, 0, 7); ctx.fill() }
      for (const p of S.people) {
        if (p.state === 'dead') continue
        if (p.role === 'patrol' || p.role === 'chase') {
          const r = 12 * k * 2 * p.def.sight * sim.sightK(p)
          ctx.fillStyle = p.state === 'alert' ? 'rgba(255,60,60,.45)' : 'rgba(255,216,74,.35)'; ctx.beginPath(); ctx.moveTo(MX(p.x), MZ(p.z)); ctx.arc(MX(p.x), MZ(p.z), r, p.a - 0.62, p.a + 0.62); ctx.closePath(); ctx.fill()
          dot(p.x, p.z, 4, p.state === 'alert' ? '#ff3b3b' : '#ffb000')
        } else if (p.role === 'enemy') dot(p.x, p.z, 3.6, '#ff3b4e')
        else if (p.role === 'quest' || p.role === 'talk') dot(p.x, p.z, 3.6, '#7dd8ff')
      }
      if (gn.target) { ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(MX(gn.target[0]), MZ(gn.target[1]), 7, 0, 7); ctx.stroke() }
      const yaw = V.yaw(), ca = Math.atan2(-Math.cos(yaw), -Math.sin(yaw))
      ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.moveTo(MX(Hs.x), MZ(Hs.z)); ctx.arc(MX(Hs.x), MZ(Hs.z), 26, ca - 0.5, ca + 0.5); ctx.closePath(); ctx.fill()
      dot(Hs.x, Hs.z, 5.5, '#ffffff'); dot(Hs.x, Hs.z, 3.4, '#3ad0ff')
    },
  }
  return api
}
