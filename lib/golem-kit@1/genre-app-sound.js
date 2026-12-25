// Sound of the game-like app engine (genre-app) over Golem.sound (section 5.5): named sounds, a soft typing
// click, filtered noise voices of residents, music by theme mood and short vibration. Every call is safe
// without Golem, without audio and when muted.

const VOICE = {
  'hiss-high': { type: 'noise', filter: 'highpass', freq: 4200, dur: 0.42, vol: 0.12, slide: 900 },
  'hiss-low': { type: 'noise', filter: 'bandpass', freq: 1900, dur: 0.42, vol: 0.14, slide: -500 },
  buzz: { type: 'sawtooth', freq: 140, dur: 0.38, vol: 0.06 },
  hum: { type: 'sine', freq: 220, dur: 0.4, vol: 0.1 },
}

/** Sound helper bound to the Golem global; kids get quieter mistakes. */
export function makeSound(G, theme) {
  const S = G && G.sound
  const kids = !!(theme && theme.kids)
  const call = (fn) => { try { fn() } catch (_) { /* sound is optional: a broken audio context must not stop the app */ } }
  // named sounds live in audio.js of the kit; it loads after golem-kit.js, so a tap before that is silent, not a warning
  const play = (name) => call(() => { if (S && S.play && S.ext && (!S.has || S.has(name))) S.play(name) })
  const tone = (o) => call(() => { if (S && S.tone) S.tone(o) })
  const buzz = (p) => call(() => { if (typeof navigator !== 'undefined' && navigator.vibrate && !(S && S.muted)) navigator.vibrate(p) })
  let musicOn = false
  return {
    tap() { play('tap'); buzz(10) },
    pop() { play('pop'); buzz(10) },
    ok(streak) {
      play('gain')
      if (streak > 1) tone({ type: 'triangle', freq: 660 + Math.min(10, streak) * 40, dur: 0.12, vol: 0.06, delay: 0.08 })
    },
    bad() { if (kids) tone({ type: 'triangle', freq: 220, dur: 0.22, vol: 0.07, slide: -60 }); else play('loss'); buzz([30, 40, 30]) },
    deny() { play('deny') },
    levelup() { play('levelup') },
    win() { play('win') },
    type() { tone({ type: 'square', freq: 1800 + Math.random() * 400, dur: 0.018, vol: 0.012 }) },
    voice(kind) { if (VOICE[kind]) tone(VOICE[kind]) },
    music() {
      const mood = theme && theme.music
      if (musicOn || !mood || mood === 'none') return
      musicOn = true
      call(() => { if (S && S.music && S.music.start) S.music.start(mood) })
    },
    stopMusic() { musicOn = false; call(() => { if (S && S.music && S.music.stop) S.music.stop() }) },
    toggle() { let m = false; call(() => { m = S && S.mute ? S.mute() : false }); return m },
    get muted() { return !!(S && S.muted) },
  }
}
