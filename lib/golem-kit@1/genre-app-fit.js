// "More below" cue of the game-like app engine (genre-app): a scroll box of the current screen that hides content
// below its edge gets the class ga-more (a soft fade at the bottom, CSS in genre-app-css-more.js), so a person on a
// short screen (phone lying down, a laptop window) sees that the list goes on. Watches content changes, scrolling
// and resizing; the returned function stops watching. Safe without a DOM.

const HIDDEN_PX = 10

/** Start watching the scroll boxes (.ga-scroll) inside screen. Returns stop(). */
export function watchMore(screen) {
  if (!screen || typeof window === 'undefined' || typeof MutationObserver === 'undefined') return () => {}
  let frame = 0
  const mark = () => {
    frame = 0
    screen.querySelectorAll('.ga-scroll').forEach((b) => {
      b.classList.toggle('ga-more', b.scrollHeight - b.clientHeight - b.scrollTop > HIDDEN_PX)
    })
  }
  const soon = () => { if (!frame) frame = requestAnimationFrame(mark) }
  const mo = new MutationObserver(soon)
  mo.observe(screen, { childList: true, subtree: true })
  screen.addEventListener('scroll', soon, true)
  window.addEventListener('resize', soon)
  // pictures and fonts change heights after they load
  const late = [setTimeout(soon, 300), setTimeout(soon, 1200)]
  soon()
  return () => {
    mo.disconnect()
    screen.removeEventListener('scroll', soon, true)
    window.removeEventListener('resize', soon)
    late.forEach(clearTimeout)
    if (frame) cancelAnimationFrame(frame)
  }
}
