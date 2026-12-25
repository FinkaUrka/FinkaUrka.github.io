/*
 * genre-topdown-city-hud.js: экран города для genre-topdown-hud.js: деньги, звёзды розыска и жизни под здоровьем,
 * карта города под очками (кварталы, места, герой, точка задания, полиция). Строится только у темы с городом.
 * Камера из-за спины (sim.eye): на карте конус взгляда от героя.
 * Бизнесы (тема city.businesses): на карте квадрат цвета вида, у своего золотой знак владельца; рядом с жизнями
 * счёт своих бизнесов (виден с первой покупки).
 *   const ch = makeCityHud(T, L, root, rcol)   // root: корень экрана боя, rcol: правый столбик
 *   ch.sync(dt, sim)
 */
import { BX, BZ } from './genre-topdown-city-plan.js'
import { BIZ_COLOR, OWNER } from './genre-topdown-city-theme.js'

const PLACE_COLOR = { shop: '#f2c230', bank: '#3ad06a', hospital: '#ff5a5a', garage: '#3a9dff', home: '#c58bff' }

export function makeCityHud(T, L, root, rcol) {
  const P = L.palette, look = L.look, doc = document, ink = look.night ? 'rgba(6,4,18,.72)' : 'rgba(18,14,30,.62)'
  const st = doc.createElement('style')
  st.textContent = `
.gtd-city{left:calc(12px + env(safe-area-inset-left,0px));top:calc(62px + env(safe-area-inset-top,0px));display:flex;gap:12px;align-items:center;font-size:17px;white-space:nowrap}
html.golem-touch-on .gtd-city{top:calc(106px + env(safe-area-inset-top,0px));font-size:15px}
.gtd-cash{color:#8dffa6}
.gtd-stars{color:${P.gold};letter-spacing:1px}
.gtd-stars i{font-style:normal;opacity:.22}
.gtd-stars.lost b{animation:gtd-blink .5s steps(2) infinite}
.gtd-stars b{font-weight:inherit}
.gtd-lives{color:#ff7a8a}
.gtd-own{color:${P.gold}}
.gtd-map{padding:4px;line-height:0}
.gtd-map canvas{border-radius:8px;display:block}
@keyframes gtd-blink{50%{opacity:.3}}`
  doc.head.appendChild(st)
  const box = doc.createElement('div')
  box.className = 'gtd-box gtd-city'
  const cash = box.appendChild(Object.assign(doc.createElement('span'), { className: 'gtd-cash' }))
  const stars = box.appendChild(Object.assign(doc.createElement('span'), { className: 'gtd-stars' }))
  const lives = box.appendChild(Object.assign(doc.createElement('span'), { className: 'gtd-lives' }))
  const own = box.appendChild(Object.assign(doc.createElement('span'), { className: 'gtd-own' }))
  own.style.display = 'none'
  root.appendChild(box)
  if (!T.city.police) stars.style.display = 'none'
  // Карта: кварталы и места один раз на свой холст, поверх каждый раз герой, цель и полиция.
  let cv = null, ctx = null, base = null, k = 1, mapT = 0
  function buildMap(c) {
    const w = 132, h = Math.round(w * c.D / c.W)
    k = w / (2 * c.W)
    const wrap = doc.createElement('div')
    wrap.className = 'gtd-box gtd-map'
    cv = doc.createElement('canvas'); cv.width = w * 2; cv.height = h * 2; cv.style.width = w + 'px'; cv.style.height = h + 'px'
    wrap.appendChild(cv); rcol.appendChild(wrap)
    ctx = cv.getContext('2d')
    base = doc.createElement('canvas'); base.width = cv.width; base.height = cv.height
    const x = base.getContext('2d')
    if (!x || !ctx) { ctx = null; return }
    x.scale(2, 2)
    x.fillStyle = '#3b3f4a'; x.fillRect(0, 0, w, h)
    for (const b of c.blocks) {
      x.fillStyle = b.kind === 'park' ? '#4f9a55' : b.kind === 'parking' ? '#565b68' : '#8f8a80'
      x.fillRect((b.x - BX / 2 + c.W) * k, (b.z - BZ / 2 + c.D) * k, BX * k, BZ * k)
    }
    if (c.sea) { x.fillStyle = '#2fa3c8'; x.fillRect(0, 0, w, 2.5) }
    for (const p of c.places) {
      x.fillStyle = PLACE_COLOR[p.kind] || BIZ_COLOR[p.look] || '#ffffff'
      if (p.kind === 'biz') x.fillRect((p.x + c.W) * k - 3, (p.z + c.D) * k - 3, 6, 6)
      else { x.beginPath(); x.arc((p.x + c.W) * k, (p.z + c.D) * k, 3.2, 0, 7); x.fill() }
    }
  }
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.textContent = v } }
  let starsWas = ''
  return {
    sync(dt, sim) {
      const S = sim.S, K = S.city, c = sim.layout.city
      if (!K) return
      put(cash, '$ ' + K.money)
      const sk = K.stars + '|' + (K.stars > 0 && !K.seen ? 1 : 0)
      if (sk !== starsWas) {
        starsWas = sk
        stars.replaceChildren(Object.assign(doc.createElement('b'), { textContent: '★'.repeat(K.stars) }), Object.assign(doc.createElement('i'), { textContent: '★'.repeat(5 - K.stars) }))
        stars.classList.toggle('lost', K.stars > 0 && !K.seen)
      }
      put(lives, '♥ ' + K.lives)
      if (K.owned.length) { own.style.display = ''; put(own, OWNER + ' ' + K.owned.length) } else if (own._v) { own._v = ''; own.style.display = 'none' }
      if (!cv) buildMap(c)
      if (!ctx || (mapT -= dt) > 0) return
      mapT = 0.12
      const H = S.hero, X = (x) => (x + c.W) * k * 2, Z = (z) => (z + c.D) * k * 2
      ctx.drawImage(base, 0, 0)
      const dot = (x, z, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Z(z), r, 0, 7); ctx.fill() }
      const blink = Math.floor(S.t * 4) % 2 === 0
      // Свои бизнесы: золотой квадрат с тёмной каймой и знаком владельца.
      for (const i of K.owned) {
        const p = c.places[i]
        ctx.fillStyle = '#1a1420'; ctx.fillRect(X(p.x) - 9, Z(p.z) - 9, 18, 18); ctx.fillStyle = P.gold; ctx.fillRect(X(p.x) - 7, Z(p.z) - 7, 14, 14)
        ctx.fillStyle = '#1a1420'; ctx.font = '700 13px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(OWNER, X(p.x), Z(p.z) + 1)
      }
      for (const o of K.cars) if (o.ctl === 'cop') dot(o.x, o.z, 5, blink ? '#ff3b4e' : '#3a8dff')
      for (const e of S.enemies) dot(e.x, e.z, 3.4, e.cop ? '#3a8dff' : '#ff3b4e')
      if (!S.won && !S.lost && sim.goal.marks) for (const m of sim.goal.marks()) { ctx.strokeStyle = P.gold; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(X(m.x), Z(m.z), 6, 0, 7); ctx.stroke() }
      if (sim.eye) {
        const f = sim.eye.fwd, a = Math.atan2(f[1], f[0]), L = 26
        ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.beginPath(); ctx.moveTo(X(H.x), Z(H.z)); ctx.arc(X(H.x), Z(H.z), L, a - 0.55, a + 0.55); ctx.closePath(); ctx.fill()
      }
      dot(H.x, H.z, 5.5, '#ffffff'); dot(H.x, H.z, 3.2, P.accent)
    },
  }
}
