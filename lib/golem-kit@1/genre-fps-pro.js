/*
 * genre-fps-pro.js: отклик «взрослого» боя шутера genre-fps.js (style: 'real' или humans: true, genre-fps-tactics.js):
 * попадание в голову — свой звук (звонкий щелчок поверх глухого удара) и своя отметка у прицела (золотой крест с
 * кольцом, крупнее обычной), на каждое попадание, а не раз в 0,4 с. Кровь новой силы (облачко у головы) — только при
 * gore: true в теме (правило Димы); прежние брызги движка не трогаем.
 *
 *   const pro = proFeel(L, T, SND)   // в genre-fps.js при взрослом бое
 *   pro.headshot(ev, clock, blood)   // событие headshot боя
 */
const CSS = `.gfp-hs{position:fixed;left:50%;top:50%;width:64px;height:64px;margin:-32px 0 0 -32px;pointer-events:none;z-index:9320;opacity:0}
.gfp-hs.on{animation:gfp-hs .42s ease-out}
@keyframes gfp-hs{0%{opacity:1;transform:scale(.55)}25%{opacity:1;transform:scale(1.12)}100%{opacity:0;transform:scale(1)}}`
const MARK = '<svg viewBox="-32 -32 64 64" width="100%" height="100%"><g fill="none" stroke-linecap="round">' +
  '<path d="M-20-20L-9-9M20-20L9-9M-20 20L-9 9M20 20L9 9" stroke="rgba(0,0,0,.6)" stroke-width="7"/>' +
  '<path d="M-20-20L-9-9M20-20L9-9M-20 20L-9 9M20 20L9 9" stroke="#ffd24a" stroke-width="4"/>' +
  '<circle r="5" stroke="rgba(0,0,0,.6)" stroke-width="4.5"/><circle r="5" stroke="#ff5a3a" stroke-width="2.4"/></g></svg>'

export function proFeel(L, T, SND) {
  let el = null, at = -9
  const doc = globalThis.document
  function mark() {
    if (!doc || !doc.body) return
    if (!el) {
      const st = doc.createElement('style'); st.textContent = CSS; (doc.head || doc.documentElement).appendChild(st)
      el = doc.createElement('div'); el.className = 'gfp-hs'; el.innerHTML = MARK; doc.body.appendChild(el)
    }
    // перезапуск анимации: снять класс, пересчитать, поставить
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on')
  }
  return {
    headshot(ev, clock, blood) {
      if (clock - at < 0.08) return
      at = clock
      mark()
      if (T.sounds.headshot && SND.playFile) SND.playFile(T.sounds.headshot, { event: 'headshot', vol: 0.8 })
      else { SND.play('hit_flesh', { vol: 0.7, pitch: 0.72 }); SND.play('hit_metal', { vol: 0.42, pitch: 2 }) }
      // кровь новой силы — только по просьбе игрока (gore: true)
      if (T.gore === true && ev.at) L.fx.burst(ev.at, { colors: [blood || '#8a0d0d', '#5a0808'], count: 14, speed: 3.2, up: 0.6, life: 0.45, gravity: -7, size: 0.16, shape: 'spark' })
    },
  }
}
