/*
 * genre-behind-hud.js: экран движка genre-behind.js поверх холста. Гонка: место и круг, время (на время:
 * обратный отсчёт), скорость, нитро, у погони жизни и расстояние до погони, карта трассы с точками машин.
 * Платформер: предметы цели, жизни, время, контрольная точка. Общее: отсчёт старта, крупные надписи событий,
 * короткие сообщения, строки своего кода (line, game.hud.line) столбиком справа сверху. Цвета и шрифт стиля
 * игры (L.look); на телефоне не под кнопками набора. Сетевая гонка: место среди людей (sim.racers) и точки
 * чужих машин на карте (extra.dots).
 */
import { makeLines } from './genre-topdown-hooks.js'

export function makeHud(T, L, extra) {
  const P = L.palette, look = L.look, X = T.texts, race = T.mode === 'race'
  const ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.6)'
  const css = `
.gbb{position:fixed;inset:0;pointer-events:none;z-index:9300;font-family:${look.font};font-weight:${look.weight};color:#fff;display:none;-webkit-user-select:none;user-select:none}
.gbb.on{display:block}
.gbb-box{position:absolute;background:${ink};border-radius:12px;padding:5px 10px;text-shadow:0 1px 2px #000;font-variant-numeric:tabular-nums}
.gbb-tl{left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));font-size:15px;line-height:1.25}
.gbb-tl b{font-size:30px;color:${P.accent};margin-right:6px}.gbb-tl small{font-size:15px;opacity:.85}
.gbb-tc{left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top,0px));font-size:20px;white-space:nowrap}
.gbb-tc.low{color:#ff8a8a}
.gbb-rcol{position:absolute;right:calc(66px + env(safe-area-inset-right,0px));top:calc(10px + env(safe-area-inset-top,0px));display:flex;flex-direction:column;align-items:flex-end;gap:6px;max-width:min(320px,44vw)}
.gbb-rcol .gbb-box{position:static;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.gbb-tr{font-size:15px;text-align:right;line-height:1.3}
.gbb-line{font-size:15px;white-space:nowrap;text-align:right}
.gbb-tr b{font-size:24px}
.gbb-map{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));bottom:calc(10px + env(safe-area-inset-bottom,0px));width:132px;height:132px;background:${ink};border-radius:14px}
.gbb-bar{display:block;height:6px;border-radius:3px;background:rgba(255,255,255,.2);margin-top:4px;overflow:hidden}.gbb-bar i{display:block;height:100%;background:${P.danger}}
.gbb-banner{position:absolute;left:0;right:0;top:24%;text-align:center;opacity:0;transform:scale(.9);transition:opacity .2s,transform .2s}
.gbb-banner.on{opacity:1;transform:scale(1)}
.gbb-banner b{display:block;font-size:clamp(28px,6vw,64px);color:${P.accent};text-shadow:0 3px 0 rgba(0,0,0,.55),0 0 18px rgba(0,0,0,.5)}
.gbb-banner span{display:block;margin-top:6px;font-size:clamp(14px,2.2vw,22px);text-shadow:0 2px 4px #000}
.gbb-banner.bad b{color:${P.danger}}
.gbb-toast{left:50%;transform:translateX(-50%);bottom:calc(var(--golem-pad-right-h,0px) + 20px + env(safe-area-inset-bottom,0px));font-size:17px;opacity:0;transition:opacity .25s;white-space:nowrap}
.gbb-toast.on{opacity:1}
html.golem-touch-on .gbb-map{bottom:auto;top:calc(86px + env(safe-area-inset-top,0px));width:96px;height:96px}
@media (max-width:700px){.gbb-tc{top:calc(64px + env(safe-area-inset-top,0px));font-size:17px}.gbb-tl b{font-size:24px}.gbb-tr{font-size:13px}.gbb-tr b{font-size:19px}}`
  const doc = document
  const st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st)
  const root = doc.createElement('div'); root.className = 'gbb'
  root.innerHTML = '<div class="gbb-box gbb-tl"></div><div class="gbb-box gbb-tc"></div><div class="gbb-rcol"><div class="gbb-box gbb-tr"></div></div>' +
    (race ? '<canvas class="gbb-map" width="264" height="264"></canvas>' : '') + '<div class="gbb-box gbb-toast"></div><div class="gbb-banner"><b></b><span></span></div>'
  doc.body.appendChild(root)
  const q = (s) => root.querySelector(s)
  const el = { tl: q('.gbb-tl'), tc: q('.gbb-tc'), tr: q('.gbb-tr'), map: q('.gbb-map'), toast: q('.gbb-toast'), banner: q('.gbb-banner'), bT: q('.gbb-banner b'), bS: q('.gbb-banner span') }
  const put = (e, v) => { if (e && e._v !== v) { e._v = v; e.innerHTML = v; e.style.display = v ? '' : 'none' } }
  const clock = (s) => { s = Math.max(0, s); const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1) }
  // Строки своего кода: свои элементы под правым верхним блоком, текст только textContent.
  const rcol = q('.gbb-rcol'), extraEl = []
  const lines = makeLines((list) => {
    while (extraEl.length < list.length) extraEl.push(rcol.appendChild(Object.assign(doc.createElement('div'), { className: 'gbb-box gbb-line' })))
    extraEl.forEach((d, i) => { d.style.display = i < list.length ? '' : 'none'; if (i < list.length && d.textContent !== list[i]) d.textContent = list[i] })
  })
  const hearts = (n, max) => '❤'.repeat(Math.max(0, n)) + '<span style="opacity:.3">' + '❤'.repeat(Math.max(0, max - n)) + '</span>'

  // Карта трассы: осевая линия один раз в запасной холст, точки машин поверх каждый кадр. При камере темы в
  // изометрии карта повёрнута вместе с ней (верх карты это верх экрана); у остальных камер угол 0, как раньше.
  const MA = T.camera === 'iso' ? Math.PI / 4 : 0, mc = Math.cos(MA), ms = Math.sin(MA)
  const rot = (x, z) => [x * mc - z * ms, x * ms + z * mc]
  let mapBase = null, mapK = 1, mapC = [0, 0]
  if (race && el.map && extra && extra.track) {
    const tr = extra.track, ps = tr.pts
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (const p of ps) { const [u, v] = rot(p.x, p.z); x0 = Math.min(x0, u); x1 = Math.max(x1, u); z0 = Math.min(z0, v); z1 = Math.max(z1, v) }
    mapK = 220 / Math.max(x1 - x0, z1 - z0); mapC = [(x0 + x1) / 2, (z0 + z1) / 2]
    mapBase = doc.createElement('canvas'); mapBase.width = mapBase.height = 264
    const x = mapBase.getContext('2d')
    x.lineJoin = 'round'; x.lineCap = 'round'
    const path = () => { x.beginPath(); ps.forEach((p, i) => { const [u, v] = proj(p.x, p.z); if (i) x.lineTo(u, v); else x.moveTo(u, v) }); x.closePath() }
    x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 16; path(); x.stroke()
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 9; path(); x.stroke()
    const [u, v] = proj(ps[0].x, ps[0].z); x.fillStyle = '#ffffff'; x.fillRect(u - 7, v - 7, 14, 14); x.fillStyle = '#111'; x.fillRect(u - 7, v - 7, 7, 7); x.fillRect(u, v, 7, 7)
  }
  function proj(x, z) { const [u, v] = rot(x, z); return [132 + (u - mapC[0]) * mapK, 132 + (v - mapC[1]) * mapK] }
  function drawMap(sim) {
    if (!mapBase) return
    const x = el.map.getContext('2d')
    x.clearRect(0, 0, 264, 264); x.drawImage(mapBase, 0, 0)
    // Сетевая гонка: чужие машины цветом места (extra.dots: [{ x, z, color }]), под своей.
    const more = extra.dots ? extra.dots() : null
    if (more) for (const d of more) { const [u, v] = proj(d.x, d.z); x.fillStyle = d.color; x.strokeStyle = '#000'; x.lineWidth = 3; x.beginPath(); x.arc(u, v, 9, 0, 7); x.fill(); x.stroke() }
    const cs = sim.S.cars
    for (let i = cs.length - 1; i >= 0; i--) {
      const c = cs[i], [u, v] = proj(c.x, c.z)
      x.fillStyle = c.role === 'player' ? P.accent : c.role === 'chaser' ? '#ff2a3a' : c.color
      x.strokeStyle = '#000'; x.lineWidth = 3
      x.beginPath(); x.arc(u, v, c.role === 'player' ? 11 : 8, 0, 7); x.fill(); x.stroke()
    }
  }

  let bannerT = 0, toastT = 0, slow = 0
  return {
    show(v) { root.classList.toggle('on', !!v) },
    line: lines.line,
    // Своя плашка движка в правом столбике под скоростью (значок оружия боевой гонки): пустой блок, спрятан.
    slot(cls) { const d = doc.createElement('div'); d.className = 'gbb-box ' + cls; d.style.display = 'none'; rcol.insertBefore(d, el.tr.nextSibling); return d },
    banner(title, sub, bad, sec = 2) { el.bT.textContent = title || ''; el.bS.textContent = sub || ''; el.banner.classList.toggle('bad', !!bad); el.banner.classList.add('on'); bannerT = sec },
    toast(text) { el.toast.textContent = text; el.toast.classList.add('on'); toastT = 1.6 },
    sync(dt, sim) {
      if (bannerT > 0 && (bannerT -= dt) <= 0) el.banner.classList.remove('on')
      if (toastT > 0 && (toastT -= dt) <= 0) el.toast.classList.remove('on')
      if (race) drawMap(sim)
      if ((slow -= dt) > 0) return
      slow = 0.1
      const S = sim.S, G = T.goal
      if (race) {
        const pl = S.cars[0], racers = sim.racers ? sim.racers() : S.cars.filter((c) => c.role === 'rival').length + 1
        const lap = Math.min(G.laps, Math.max(1, S.lap || 1))
        put(el.tl, (G.type === 'race' ? `<b>${S.place}/${racers}</b>` : '') + `<small>${X.lap} ${lap}/${G.laps}</small>` + (G.type === 'escape' ? '<br>' + hearts(S.hp, G.hits) : ''))
        const t = G.type === 'time' ? S.timeLeft : S.raceT0 ? (S.over ? S.finishT : S.t) - S.raceT0 : 0
        put(el.tc, '⏱ ' + clock(t))
        el.tc.classList.toggle('low', G.type === 'time' && S.timeLeft < 6)
        const kmh = Math.round(Math.abs(pl.speed) * 4)
        let tr = `<b>${kmh}</b> ${X.speed}<br>${X.nitro} ${'⚡'.repeat(pl.nitro) || '·'}`
        if (G.type === 'escape') { const gap = Math.max(0, Math.min(60, S.gap || 60)); tr += `<span class="gbb-bar"><i style="width:${Math.round(100 - (gap / 60) * 100)}%"></i></span>` }
        if (S.coins) tr += '<br>🪙 ' + S.coins
        put(el.tr, tr)
      } else {
        put(el.tl, (G.type === 'collect' ? `<b>${T.items.icon} ${S.got}/${G.count}</b>` : `${T.items.icon} ${S.got}`) + '<br>' + hearts(S.hp, Math.max(T.lives, S.hp)))
        put(el.tc, '⏱ ' + clock(G.type === 'time' ? S.timeLeft : S.t))
        el.tc.classList.toggle('low', G.type === 'time' && S.timeLeft < 10)
        put(el.tr, (S.coins ? '🪙 ' + S.coins + '<br>' : '') + (S.check ? '🚩 ' + S.check : ''))
      }
    },
  }
}
