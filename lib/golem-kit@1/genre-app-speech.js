// Spoken words of the game-like app engine (genre-app): a word is read by a voice of ITS language, not of the
// interface (review 11.12.2026: an English word in a Russian app would be read by a Russian voice). No voice of that
// language on the device: no speech at all (a wrong voice is worse than none). Speech is optional everywhere.

const KK = /[әғқңөұүһі]/i
const PT_MARKS = /[ãõçáéêíóúâôà]/i

/** Language of a word: Kazakh letters, Cyrillic (Kazakh in a Kazakh app), Latin (Portuguese marks or app), else app. */
export function wordLang(text, appLang, latin) {
  const s = String(text == null ? '' : text)
  if (KK.test(s)) return 'kk'
  if (/[а-яё]/i.test(s)) return appLang === 'kk' ? 'kk' : 'ru'
  if (/[a-z]/i.test(s)) return PT_MARKS.test(s) || appLang === 'pt' || latin === 'pt' ? 'pt' : 'en'
  return appLang
}

/** Latin language of a theme: Portuguese when its words carry Portuguese marks, else English. */
export function latinOf(theme) {
  const words = theme && Array.isArray(theme.words) ? theme.words : []
  return words.some((w) => PT_MARKS.test(w.text || '')) ? 'pt' : 'en'
}

// Chrome gives an empty list on the first getVoices() call and the voices a moment later (voiceschanged); Safari
// may never fire the event. The list is asked again on the event and a few times after the first empty answer, and
// a word step drawn before the voices came gets its speaker later (whenVoices). Check 11.12.2026: the first sound
// step opened silent, without a speaker.
const RETRY_MS = [250, 700, 1500, 3000]
const waiting = new Set()
let watching = false
function voicesNow() {
  const syn = globalThis.speechSynthesis
  if (!syn || !globalThis.SpeechSynthesisUtterance) return []
  try { return syn.getVoices() || [] } catch (_) { return [] }
}
function tellVoices() {
  if (!voicesNow().length) return
  ;[...waiting].forEach((fn) => { waiting.delete(fn); try { fn() } catch (e) { console.warn('genre-app: voice upgrade failed', e) } })
}
function watchVoices() {
  if (watching) return
  watching = true
  const syn = globalThis.speechSynthesis
  try { if (syn && syn.addEventListener) syn.addEventListener('voiceschanged', tellVoices) } catch (_) { /* no event: the retries below */ }
  RETRY_MS.forEach((ms) => setTimeout(tellVoices, ms))
}
/** Call fn once when the device voices are known (at once if they already are). Returns a function that cancels. */
export function whenVoices(fn) {
  if (voicesNow().length) { fn(); return () => {} }
  waiting.add(fn)
  watching = false
  watchVoices()
  return () => waiting.delete(fn)
}
// ask once at load: Chrome starts fetching its voices on the first call
voicesNow()

/** speak(text) for a voice of lang, or null when the device has none. */
export function speechFor(lang) {
  const syn = globalThis.speechSynthesis
  if (!syn || !globalThis.SpeechSynthesisUtterance) return null
  const voices = voicesNow()
  const v = voices.find((x) => String(x.lang || '').toLowerCase().startsWith(lang))
  if (!v) return null
  return (text) => {
    try { syn.cancel(); const u = new globalThis.SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 0.9; syn.speak(u) } catch (_) { /* speech is optional */ }
  }
}

/** speak() for this word in this app (its own language), or null. */
export function sayerFor(A, word) {
  return speechFor(wordLang(word, A.lang, latinOf(A.theme)))
}
