// Start watch of the game-like app engine (genre-app): the first screen must be drawn shortly after the start.
// A start that drew nothing is tried once more; a second miss is an error (console.error, so the server check of the
// game sees it) and the entry genre-app.js then reloads the page once or shows a message (final check 11.12.2026:
// a black page after a reload, with no error anywhere).

export const START_MS = 7000 // the first screen waits for theme art files for 4 s at most

/**
 * Watch a start. o: { drawn: () => boolean, start: () => void, done: (ok) => void, ms, later: setTimeout-like }.
 * Returns a function that stops the watch.
 */
export function watchStart(o) {
  const later = o.later || setTimeout
  const ms = o.ms || START_MS
  let tries = 0, stopped = false
  const check = () => {
    if (stopped) return
    if (safe(o.drawn)) { stopped = true; o.done(true); return }
    if (tries++ === 0) {
      console.error('genre-app: no first screen ' + ms / 1000 + ' s after the start, starting again')
      try { o.start() } catch (e) { console.error('genre-app: the second start failed', e) }
      later(check, ms)
      return
    }
    stopped = true
    console.error('genre-app: no first screen after two starts, the app did not start')
    o.done(false)
  }
  later(check, ms)
  return () => { stopped = true }
}
function safe(fn) { try { return !!fn() } catch (_) { return false } }
