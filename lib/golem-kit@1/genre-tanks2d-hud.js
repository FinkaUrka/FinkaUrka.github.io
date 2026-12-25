/*
 * genre-tanks2d-hud.js: экран движка «танки сверху» (genre-tanks2d.js) поверх холста: у каждого игрока значок танка,
 * прочность полосой, жизни, перезарядка и действующие подборы; цель этапа (волна из скольких, врагов осталось, прочность
 * своего штаба или вражеского, в дуэли счёт раундов), очки, этап, полоса босса; крупные надписи, короткие подсказки,
 * свои строки (game.hud.line), окна перед этапом и после (танк, цель, итог, кнопки). Слой повторяет прямоугольник
 * холста, кнопки жмутся мышью, пальцем, Enter.
 */
const FX_ICON = { shield: '🛡', rapid: '⚡', power: '💥', speed: '➶' }

export function makeHud(T, look, icons) {
  const P = look.palette, X = T.texts, ink = P.ink, night = look.night || T.time === 'night'
  const card = night ? 'rgba(8,6,24,.82)' : 'rgba(255,253,246,.9)', text = night ? '#f2ecff' : ink
  const round = look.ui === 'block' ? '0px' : '14px'
  const css = `
.tkh{position:fixed;z-index:9300;pointer-events:none;font-family:${look.font};font-weight:${look.weight};color:${text};-webkit-user-select:none;user-select:none;--u:6px;display:none}
.tkh.on{display:block}.tkh *{box-sizing:border-box}
.tkh-bar{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*1.2 + env(safe-area-inset-top,0px));right:64px;display:none;flex-wrap:wrap;gap:calc(var(--u)*.8);align-items:center}
.tkh.lv .tkh-bar{display:flex}
.tkh-chip{display:flex;align-items:center;gap:calc(var(--u)*.5);background:${card};border:2px solid ${night ? P.accent : ink};border-radius:${round};padding:calc(var(--u)*.35) calc(var(--u)*1);font-size:calc(var(--u)*2.3);font-variant-numeric:tabular-nums;white-space:nowrap;box-shadow:0 3px 0 ${night ? 'transparent' : 'rgba(0,0,0,.25)'}}
.tkh-chip img{width:calc(var(--u)*3.4);height:calc(var(--u)*3.4);object-fit:contain}
.tkh-meter{display:block;width:calc(var(--u)*10);height:calc(var(--u)*1.5);border-radius:99px;background:rgba(0,0,0,.25);overflow:hidden;border:1px solid ${ink};position:relative}
.tkh-meter s{display:block;height:100%;width:100%;transition:width .2s;background:linear-gradient(90deg,#3fbf4a,#a6e85a)}
.tkh-meter u{position:absolute;left:0;bottom:0;height:3px;background:#ffd23d;width:0}
.tkh-meter.hq s{background:linear-gradient(90deg,#3f8fd8,#8fd0ff)}.tkh-meter.foe s{background:linear-gradient(90deg,#d84a3a,#ff9a6a)}
.tkh-chip.low{animation:tkpulse .5s infinite alternate}.tkh-chip.low .tkh-meter s{background:${P.danger}}
.tkh-chip.dead{opacity:.45}
@keyframes tkpulse{to{transform:scale(1.07)}}
.tkh-lives{color:#ff5a5a;letter-spacing:.02em}.tkh-fx{font-size:calc(var(--u)*2)}
.tkh-boss{position:absolute;left:50%;bottom:calc(var(--u)*2 + env(safe-area-inset-bottom,0px));transform:translateX(-50%);display:none;align-items:center;gap:calc(var(--u)*1);background:${card};border:2px solid ${P.danger};border-radius:${round};padding:calc(var(--u)*.4) calc(var(--u)*1.2);font-size:calc(var(--u)*2.2)}
.tkh-boss.on{display:flex}.tkh-boss .tkh-meter{width:calc(var(--u)*30)}.tkh-boss .tkh-meter s{background:linear-gradient(90deg,#b8222a,#ff5a3a)}
.tkh-lines{position:absolute;left:calc(var(--u)*1.4 + env(safe-area-inset-left,0px));top:calc(var(--u)*7.6 + env(safe-area-inset-top,0px));display:flex;flex-direction:column;gap:calc(var(--u)*.5)}
.tkh-lines div{background:${card};border-radius:${round};padding:calc(var(--u)*.3) calc(var(--u)*1);font-size:calc(var(--u)*2.1);max-width:60vw}
.tkh-ban{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%) scale(.85);text-align:center;opacity:0;transition:opacity .2s,transform .2s;white-space:nowrap}
.tkh-ban.on{opacity:1;transform:translate(-50%,-50%) scale(1)}
.tkh-ban b{display:block;font-size:calc(var(--u)*6);color:#fff;text-shadow:0 4px 0 ${ink},0 0 16px rgba(0,0,0,.5)}.tkh-ban.bad b{color:${P.danger}}
.tkh-ban span{display:block;font-size:calc(var(--u)*3);color:#ffcf3d;text-shadow:0 2px 0 ${ink}}
.tkh-toast{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);font-size:calc(var(--u)*3.2);color:#fff;text-shadow:0 3px 0 ${ink},0 0 12px rgba(0,0,0,.5);opacity:0;transition:opacity .2s;white-space:nowrap}
.tkh-toast.on{opacity:1}
.tkh-dim{position:absolute;inset:0;background:rgba(0,0,0,.42);display:none;align-items:center;justify-content:center;pointer-events:auto}
.tkh-dim.on{display:flex}
.tkh-card{background:${card};border:4px solid ${night ? P.accent : ink};border-radius:${look.ui === 'block' ? '0' : '24px'};box-shadow:0 8px 0 ${night ? 'transparent' : ink},0 18px 40px rgba(0,0,0,.35);padding:calc(var(--u)*2.2);width:min(92%,calc(var(--u)*66));text-align:center;animation:tkin .25s ease-out;max-height:94%;overflow:auto}
@keyframes tkin{from{transform:scale(.85);opacity:0}}
.tkh-card h2{margin:0 0 calc(var(--u)*1);font-size:calc(var(--u)*4.6);color:${P.accent};line-height:1.1}
.tkh-who{display:flex;gap:calc(var(--u)*1.4);align-items:center;text-align:left;margin:calc(var(--u)*1) 0}
.tkh-who img{width:calc(var(--u)*13);height:calc(var(--u)*13);object-fit:contain;flex:0 0 auto}
.tkh-who p{margin:0;font-size:calc(var(--u)*2.7);line-height:1.3}.tkh-who small{display:block;opacity:.7;font-size:calc(var(--u)*2)}
.tkh-list{display:flex;flex-direction:column;gap:calc(var(--u)*.5);margin:calc(var(--u)*1) 0;font-size:calc(var(--u)*2.4)}
.tkh-row{display:flex;gap:calc(var(--u)*1.4);justify-content:center;flex-wrap:wrap;margin-top:calc(var(--u)*1.6)}
.tkh-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-weight:inherit;font-size:calc(var(--u)*3);min-height:52px;padding:calc(var(--u)*1.1) calc(var(--u)*4);border-radius:${look.ui === 'block' ? '0' : '999px'};border:3px solid ${ink};background:${P.accent};color:${ink};box-shadow:0 5px 0 ${ink};touch-action:manipulation}
.tkh-btn.alt{background:${night ? 'rgba(255,255,255,.08)' : '#ffffff'};color:${text};border-color:${night ? P.accent : ink}}
.tkh-btn:active{transform:translateY(3px);box-shadow:0 2px 0 ${ink}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'tkh'
  root.innerHTML = '<div class="tkh-bar"></div><div class="tkh-lines"></div><div class="tkh-boss"><span></span><i class="tkh-meter"><s></s></i></div><div class="tkh-ban"><b></b><span></span></div><div class="tkh-toast"></div><div class="tkh-dim"><div class="tkh-card"></div></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { bar: q('.tkh-bar'), lines: q('.tkh-lines'), boss: q('.tkh-boss'), bossBar: q('.tkh-boss s'), ban: q('.tkh-ban'), banT: q('.tkh-ban b'), banS: q('.tkh-ban span'), toast: q('.tkh-toast'), dim: q('.tkh-dim'), card: q('.tkh-card') }
  for (const t of ['pointerdown', 'touchstart', 'wheel']) el.dim.addEventListener(t, (e) => e.stopPropagation(), { passive: true })
  q('.tkh-boss span').textContent = X.boss
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const chip = (cls, html) => `<div class="tkh-chip ${cls}">${html}</div>`
  const duel = T.mode === 'duel', two = T.players === 2 || duel
  const tankChip = (n, img) => chip('tkh-p' + n, `<img alt="" src="${img}"><i class="tkh-meter"><s></s><u></u></i>${duel ? '' : '<span class="tkh-lives"></span>'}<span class="tkh-fx"></span>`)
  el.bar.innerHTML = tankChip(0, icons.p1) + (two ? tankChip(1, icons.p2) : '')
    + (duel ? chip('tkh-rounds', '🏆<span></span>') : chip('tkh-goal', '<span></span>'))
    + (T.mode === 'defend' ? chip('tkh-hq', '🏠<i class="tkh-meter hq"><s></s></i>') : '')
    + (T.mode === 'assault' ? chip('tkh-hq', '🎯<i class="tkh-meter foe"><s></s></i>') : '')
    + (duel ? '' : chip('tkh-score', '<span></span>'))
    + (T.stages > 1 ? chip('tkh-lv', '<span></span>') : '')
  const pl = [0, 1].map((n) => ({ box: q('.tkh-p' + n), bar: q('.tkh-p' + n + ' s'), cd: q('.tkh-p' + n + ' u'), lives: q('.tkh-p' + n + ' .tkh-lives'), fx: q('.tkh-p' + n + ' .tkh-fx') }))
  const part = { goal: q('.tkh-goal span'), rounds: q('.tkh-rounds span'), hq: q('.tkh-hq'), hqBar: q('.tkh-hq s'), score: q('.tkh-score span'), lv: q('.tkh-lv span') }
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
    // Снимок игры (sim.snapshot) раз в 0.1 с; wins: счёт раундов дуэли.
    sync(dt, s, stage, stages, wins) {
      if (banT > 0 && (banT -= dt) <= 0) el.ban.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (!s) { el.boss.classList.remove('on'); return }
      if ((slow -= dt) > 0) return
      slow = 0.1
      s.players.forEach((p, i) => {
        const e = pl[i]
        if (!e || !e.box) return
        e.bar.style.width = Math.max(0, (p.hp / p.max) * 100).toFixed(1) + '%'
        e.cd.style.width = Math.max(0, (1 - p.reload) * 100).toFixed(0) + '%'
        e.box.classList.toggle('low', p.alive && p.hp <= p.max * 0.3)
        e.box.classList.toggle('dead', !p.alive)
        if (e.lives) set(e.lives, '♥' + Math.max(0, p.lives))
        set(e.fx, Object.keys(FX_ICON).filter((k) => p.fx[k] > 0).map((k) => FX_ICON[k]).join(''))
      })
      if (duel && s.rival && pl[1].box && s.players.length < 2) {
        const r = s.rival
        pl[1].bar.style.width = Math.max(0, (r.hp / r.max) * 100).toFixed(1) + '%'
        pl[1].box.classList.toggle('dead', !r.alive)
      }
      if (part.goal) set(part.goal, T.mode === 'assault' ? X.enemies + ' ' + s.left : X.wave + ' ' + Math.max(1, s.wave) + '/' + s.waves + ' · ' + X.enemies + ' ' + s.left)
      if (part.rounds) set(part.rounds, (wins ? wins[0] + ' : ' + wins[1] : '0 : 0') + ' / ' + T.goal.rounds)
      const H = T.mode === 'defend' ? s.hq : s.foeHq
      if (part.hq && H) { part.hqBar.style.width = Math.max(0, (H.hp / H.max) * 100).toFixed(1) + '%'; part.hq.classList.toggle('low', T.mode === 'defend' && H.hp <= H.max * 0.3) }
      if (part.score) set(part.score, X.score + ' ' + s.score)
      if (part.lv) set(part.lv, stage + '/' + stages)
      el.boss.classList.toggle('on', !!s.boss)
      if (s.boss) el.bossBar.style.width = Math.max(0, (s.boss.hp / s.boss.max) * 100).toFixed(1) + '%'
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
      const who = o.who ? `<div class="tkh-who"><img alt="" src="${o.who.img}"><p><small>${esc(o.who.name)}</small>${esc(o.who.text)}</p></div>` : ''
      const list = o.list && o.list.length ? `<div class="tkh-list">${o.list.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : ''
      el.card.innerHTML = `<h2>${esc(o.title)}</h2>${who}${list}<div class="tkh-row"></div>`
      const row = el.card.querySelector('.tkh-row')
      btns = (o.buttons || []).map((b) => { const e = doc.createElement('button'); e.type = 'button'; e.className = 'tkh-btn' + (b.alt ? ' alt' : ''); e.textContent = b.text; e.addEventListener('click', (ev) => { ev.stopPropagation(); if (!el.dim.classList.contains('on')) return; api.close(); b.on() }); row.appendChild(e); return b })
      el.dim.classList.add('on')
    },
    close() { el.dim.classList.remove('on'); btns = [] },
    get open() { return el.dim.classList.contains('on') },
    primary() { if (el.dim.classList.contains('on') && btns[0]) { const b = btns[0]; api.close(); b.on(); return true } return false },
  }
  return api
}
