/*
 * genre-builder-hud.js: экран движка genre-builder.js поверх холста: ресурсы с приростом за день, жители и
 * работники, день и скорость, цели с галочками, заказ, меню построек снизу (миниатюры, цена, замок до числа
 * жителей), подсказка выбранной постройки, короткие сообщения и крупные надписи событий. Цвета и шрифт стиля
 * игры (L.look), подписи из темы. Видно только в игре (show); на телефоне меню над кнопками набора.
 */
import { costText } from './genre-builder-theme.js'

export function makeHud(T, L, M, on) {
  const P = L.palette, look = L.look, X = T.texts
  const ink = look.night ? 'rgba(6,4,18,.74)' : 'rgba(18,14,30,.64)'
  const fmt = (n) => (M && M.fmt ? M.fmt(Math.floor(n)) : String(Math.floor(n)))
  const css = `
.gbh{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;-webkit-user-select:none;user-select:none}
.gbh.on{display:block}
.gbh-box{position:absolute;background:${ink};border-radius:12px;padding:5px 9px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gbh-res{left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-wrap:wrap;gap:4px 12px;max-width:min(560px,58vw);font-size:16px}
.gbh-res span{white-space:nowrap}.gbh-res small{font-size:12px;margin-left:3px;opacity:.9}.gbh-res .up{color:#8dff9a}.gbh-res .dn{color:#ff8a8a}.gbh-res .bad{color:#ff8a8a}
.gbh-day{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:16px;display:flex;align-items:center;gap:8px;white-space:nowrap}
.gbh-day button{pointer-events:auto;font:inherit;font-size:14px;color:#fff;background:${P.accent}33;border:2px solid ${P.accent};border-radius:9px;padding:2px 9px;cursor:pointer}
.gbh-goals{right:calc(66px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));font-size:14px;min-width:150px;max-width:34vw}
.gbh-goals b{display:block;font-size:12px;opacity:.8;text-transform:uppercase;letter-spacing:.04em}
.gbh-goals div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gbh-goals .ok{color:#8dff9a}
.gbh-order{right:calc(66px + env(safe-area-inset-right,0px));font-size:14px;max-width:34vw;border:2px solid ${P.gold};display:none}
.gbh-bar{left:50%;transform:translateX(-50%);bottom:calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:6px;padding:6px;pointer-events:auto;max-width:calc(100vw - 20px);overflow-x:auto;scrollbar-width:none}
.gbh-card{flex:0 0 auto;width:84px;border-radius:10px;background:rgba(255,255,255,.08);border:2px solid transparent;text-align:center;cursor:pointer;padding:3px 2px 4px;position:relative;font-size:12px;line-height:1.15;color:#fff;font-family:inherit}
.gbh-card img{width:60px;height:60px;border-radius:8px;display:block;margin:0 auto 2px}
.gbh-card i{display:block;font-style:normal;font-size:34px;height:60px;line-height:60px}
.gbh-card .n{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gbh-card .c{display:block;font-size:11px;opacity:.9;white-space:nowrap}
.gbh-card .k{position:absolute;left:4px;top:3px;font-size:11px;opacity:.75}
.gbh-card.sel{border-color:${P.accent};background:${P.accent}33}.gbh-card.no .c{color:#ff8a8a}.gbh-card.lock{opacity:.45}.gbh-card.lock .c{color:#fff}
.gbh-tip{left:50%;transform:translateX(-50%);bottom:calc(128px + env(safe-area-inset-bottom,0px));font-size:14px;max-width:min(640px,92vw);text-align:center;display:none}
.gbh-toast{left:50%;transform:translateX(-50%);bottom:calc(170px + env(safe-area-inset-bottom,0px));font-size:16px;color:#ffd0d0;opacity:0;transition:opacity .25s;white-space:nowrap}
.gbh-toast.on{opacity:1}
.gbh-banner{position:absolute;left:0;right:0;top:22%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .25s,transform .25s}
.gbh-banner.on{opacity:1;transform:scale(1)}
.gbh-banner b{display:block;font-size:clamp(26px,5vw,50px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gbh-banner span{display:block;margin-top:6px;font-size:clamp(14px,2.2vw,21px);text-shadow:0 2px 4px #000}
.gbh-banner.bad b{color:${P.danger}}
.gbh-lines{left:calc(10px + env(safe-area-inset-left,0px));font-size:14px;max-width:min(340px,58vw);display:none}
.gbh-lines div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
html.golem-touch-on .gbh-card{width:66px;font-size:11px}html.golem-touch-on .gbh-card img{width:46px;height:46px}html.golem-touch-on .gbh-card i{height:46px;line-height:46px;font-size:28px}
html.golem-touch-on .gbh-card .k{display:none}
html.golem-touch-on .gbh-bar{left:calc(8px + env(safe-area-inset-left,0px));transform:none;max-width:calc(100vw - 110px)}
html.golem-touch-on .gbh-tip{bottom:calc(106px + env(safe-area-inset-bottom,0px));font-size:12px}
html.golem-touch-on .gbh-toast{bottom:calc(150px + env(safe-area-inset-bottom,0px))}
@media (max-width:700px){.gbh-res{font-size:13px;max-width:calc(100vw - 86px)}.gbh-goals,.gbh-order{font-size:12px;min-width:0;max-width:70vw;right:auto;left:calc(10px + env(safe-area-inset-left,0px))}.gbh-day{display:none}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gbh'
  root.innerHTML = '<div class="gbh-box gbh-res"></div><div class="gbh-box gbh-day"><span></span><button type="button"></button></div><div class="gbh-box gbh-goals"></div><div class="gbh-box gbh-order"></div>' +
    '<div class="gbh-box gbh-tip"></div><div class="gbh-box gbh-toast"></div><div class="gbh-box gbh-bar"></div><div class="gbh-box gbh-lines"></div><div class="gbh-banner"><b></b><span></span></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { res: q('.gbh-res'), day: q('.gbh-day span'), speed: q('.gbh-day button'), goals: q('.gbh-goals'), order: q('.gbh-order'), tip: q('.gbh-tip'), toast: q('.gbh-toast'), bar: q('.gbh-bar'), lines: q('.gbh-lines'), banner: q('.gbh-banner'), bT: q('.gbh-banner b'), bS: q('.gbh-banner span') }
  // Свои строки игры (game.hud.line): под ресурсами слева, на узком экране под целями и заказом.
  const lines = new Map()
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.innerHTML = v } }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  el.speed.addEventListener('click', (e) => { e.stopPropagation(); on.speed() })
  const icon = (id) => (T.res.find((r) => r.id === id) || {}).icon || ''
  const defName = (id) => (T.defs.find((d) => d.id === id) || {}).name || id

  // Меню построек: все кроме главного здания, плюс снос.
  const menu = T.defs.filter((d) => d.role !== 'hall')
  const cards = menu.map((d, i) => {
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'gbh-card'
    b.innerHTML = `<span class="k">${i < 9 ? i + 1 : ''}</span><i>${esc(d.icon || (d.role === 'road' ? '🛣' : '🏠'))}</i><span class="n">${esc(d.name)}</span><span class="c">${esc(costText(d.cost, T))}</span>`
    b.addEventListener('click', (e) => { e.stopPropagation(); on.tool(i) })
    el.bar.appendChild(b)
    return b
  })
  const wreck = doc.createElement('button'); wreck.type = 'button'; wreck.className = 'gbh-card'
  wreck.innerHTML = `<span class="k">X</span><i>🧹</i><span class="n">${esc(X.demolish)}</span><span class="c">&nbsp;</span>`
  wreck.addEventListener('click', (e) => { e.stopPropagation(); on.tool(-2) })
  el.bar.appendChild(wreck)
  // Нажатие в меню не уходит в холст и не листает страницу.
  for (const t of ['pointerdown', 'wheel', 'touchstart']) root.addEventListener(t, (e) => e.stopPropagation(), { passive: true })

  function tipOf(d) {
    const parts = []
    const per = X.every.replace('{s}', Math.round(d.every))
    if (Object.keys(d.makes).length) parts.push(X.makes + ': ' + Object.entries(d.makes).map(([k, v]) => icon(k) + ' ' + v).join(' ') + (Object.keys(d.makes).some((k) => !(T.res.find((r) => r.id === k) || {}).flow) ? ' ' + per : ''))
    if (d.pop) parts.push('👥 +' + d.pop + ' ' + X.people)
    if (Object.keys(d.uses).length) parts.push(X.uses + ': ' + Object.entries(d.uses).map(([k, v]) => icon(k) + ' ' + v).join(' '))
    const need = []
    if (d.needs.road) need.push(X.road)
    for (const [k, v] of Object.entries(d.needs)) if (k !== 'road') need.push(icon(k) + ' ' + v)
    if (d.jobs) need.push('👷 ' + d.jobs)
    if (d.place !== 'land') need.push(X[d.place].toLowerCase())
    if (need.length) parts.push(X.needs + ': ' + need.join(', '))
    if (d.guard) parts.push('🛡 ' + X.guard + ' ' + d.guard)
    if (d.joy) parts.push('😊 ' + X.joy)
    return '<b>' + esc(d.name) + '</b>' + (parts.length ? ' · ' + esc(parts.join(' · ')) : '')
  }

  let bannerT = 0, toastT = 0, slow = 0
  return {
    menu,
    show(v) { root.classList.toggle('on', !!v) },
    setThumbs(map) { menu.forEach((d, i) => { if (map[d.id]) cards[i].querySelector('i').outerHTML = `<img alt="" src="${map[d.id]}">` }) },
    banner(title, sub, bad, sec = 2.4) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    toast(text) { el.toast.textContent = text; el.toast.classList.add('on'); toastT = 1.6 },
    // Своя строка: тот же id переписывает её, пустой текст убирает; не больше восьми строк.
    line(id, text) {
      if ((lines.get(id) || '') === (text || '')) return
      if (!text) lines.delete(id)
      else if (lines.has(id) || lines.size < 8) lines.set(id, String(text))
      el.lines.style.display = lines.size ? 'block' : 'none'
      el.lines.innerHTML = [...lines.values()].map((t) => '<div>' + esc(t) + '</div>').join('')
      slow = 0
    },
    sync(dt, sim, ui) {
      const S = sim.S
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if ((slow -= dt) > 0) return
      slow = 0.2
      let h = ''
      for (const r of T.res) {
        if (r.flow) { const sup = Math.round(S.supply[r.id]), dem = Math.round(S.demand[r.id]); h += `<span class="${sup < dem ? 'bad' : ''}">${r.icon} ${sup}/${dem}</span>`; continue }
        const n = Math.round(S.net[r.id] * T.day)
        h += `<span>${r.icon} ${fmt(S.res[r.id])}${n ? `<small class="${n > 0 ? 'up' : 'dn'}">${n > 0 ? '+' : ''}${n}</small>` : ''}</span>`
      }
      h += `<span>👥 ${S.pop}/${S.cap}</span><span class="${S.jobs > S.pop ? 'bad' : ''}">👷 ${S.workers}/${S.jobs}</span>`
      put(el.res, h)

      // Узкий экран: цели под ресурсами, день в их заголовке (скорость: кнопка ⏩ или T).
      const narrow = innerWidth <= 700, dayText = X.day.replace('{n}', Math.min(S.day, S.days)) + ' ' + X.of.replace('{m}', S.days)
      if (narrow) el.goals.style.top = (el.res.offsetTop + el.res.offsetHeight + 8) + 'px'
      else el.goals.style.top = ''
      let g = '<b>' + esc(narrow ? dayText : X.goals) + '</b>'
      for (const [k, have, need] of sim.goals()) {
        const ok = have >= need, label = k === 'pop' ? '👥' : T.res.some((r) => r.id === k) ? icon(k) : esc(defName(k))
        g += `<div class="${ok ? 'ok' : ''}">${ok ? '✓' : '○'} ${label} ${fmt(Math.min(have, need))}/${fmt(need)}</div>`
      }
      put(el.goals, g)
      put(el.day, esc(dayText))
      put(el.speed, '▶ ×' + S.speed)
      const o = S.order
      el.order.style.display = o ? 'block' : 'none'
      if (o) {
        el.order.style.top = (el.goals.offsetTop + el.goals.offsetHeight + 8) + 'px'
        put(el.order, '📦 ' + esc(o.text || X.order) + '<br>' + Object.entries(o.ask).map(([k, v]) => icon(k) + ' ' + fmt(Math.min(S.res[k], v)) + '/' + v).join(' ') + ' → ' + Object.entries(o.reward).map(([k, v]) => icon(k) + ' ' + v).join(' ') + ' · ⏳ ' + Math.ceil(o.left) + (T.lang === 'ru' ? ' с' : ' s'))
      }
      if (lines.size) {
        const under = narrow ? (o ? el.order : el.goals) : el.res
        el.lines.style.top = (under.offsetTop + under.offsetHeight + 8) + 'px'
      }
      menu.forEach((d, i) => {
        const c = cards[i], lock = !S.unlocked.has(d.id), poor = Object.entries(d.cost).some(([k, v]) => S.res[k] < v)
        c.classList.toggle('sel', ui.tool === i); c.classList.toggle('lock', lock); c.classList.toggle('no', !lock && poor)
        const cs = c.querySelector('.c'), want = lock ? '🔒 👥 ' + d.unlock : costText(d.cost, T) || '&nbsp;'
        if (cs._v !== want) { cs._v = want; cs.innerHTML = want }
      })
      wreck.classList.toggle('sel', ui.tool === -2)
      const sel = ui.tool >= 0 ? menu[ui.tool] : null
      el.tip.style.display = sel ? 'block' : 'none'
      if (sel) put(el.tip, tipOf(sel))
    },
  }
}
