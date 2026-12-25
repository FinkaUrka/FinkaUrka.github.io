// Look of the game-like app engine (genre-app): four looks, chapter colours, accent contrast, CSS variables,
// fonts from golem-fonts@1 and the check that the font has the letters of the theme language.
import { siblingUrl } from './genre-app-files.js'

export const LOOKS = {
  pastel: { bg: '#fff8f1', surface: '#ffffff', ink: '#3b2f4a', ink2: '#6b5e78', line: '#ecdfd2', accent: '#7c4dbb', ok: ['#26804f', '#d6f5e3', '#1f6b45'], bad: ['#c8463f', '#ffe1de', '#a3302a'], gold: '#ffc83d' },
  bright: { bg: '#f3f6ff', surface: '#ffffff', ink: '#1f2430', ink2: '#5b6475', line: '#dfe5f0', accent: '#2563eb', ok: ['#188038', '#e3f5e8', '#146c2e'], bad: ['#d93025', '#fde4e1', '#b3261e'], gold: '#ffc83d' },
  calm: { bg: '#f6f4ef', surface: '#ffffff', ink: '#23262d', ink2: '#5d6270', line: '#e4e0d6', accent: '#2f6f6a', ok: ['#2e7d55', '#dcefe3', '#22603f'], bad: ['#b5473f', '#f6e0dc', '#933a33'], gold: '#d9a521' },
  night: { bg: '#1b1830', surface: '#262242', ink: '#f5f3ff', ink2: '#b9b2d6', line: '#3a3560', accent: '#8b6cff', ok: ['#3fae74', '#1f3a30', '#9be3bd'], bad: ['#e0645c', '#3d2230', '#ffb4ad'], gold: '#ffd166' },
}
export const CHAPTER_COLORS = {
  rose: ['#ffd3df', '#efdfe2', '#4a2b3d'], butter: ['#fff1b3', '#efe8cf', '#4a4026'], mint: ['#c9f0df', '#dce9e1', '#21423a'],
  sky: ['#cfe7fb', '#dbe4ec', '#22364d'], lavender: ['#dcd3f7', '#e2dfec', '#2f2a52'], peach: ['#ffd8be', '#efe0d4', '#4a3125'],
}

// ---------- colour maths ----------

function rgb(c) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '').trim())
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null
}
export function mix(a, b, t) {
  const x = rgb(a), y = rgb(b)
  if (!x || !y) return a || b || '#999999'
  return '#' + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, '0')).join('')
}
export const shade = (c, t) => mix(c, '#1d1626', t)
export const tint = (c, t) => mix(c, '#ffffff', t)
function lum(c) {
  const x = rgb(c)
  if (!x) return 0.5
  const ch = x.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}
export function contrast(a, b) {
  const la = lum(a), lb = lum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
/** Darken until white text on it has contrast 4.5 (section 5.2). */
export function safeAccent(c) {
  let a = rgb(c) ? c : '#7c4dbb'
  for (let i = 0; i < 12 && contrast(a, '#ffffff') < 4.5; i++) a = shade(a, 0.1)
  return a
}
/** Fill of a chapter (name or #hex) in this look. */
export function chapterFill(color, look) {
  const row = CHAPTER_COLORS[color]
  if (row) return look === 'calm' ? row[1] : look === 'night' ? row[2] : row[0]
  if (!rgb(color)) return CHAPTER_COLORS.lavender[0]
  if (look === 'night') return mix(color, '#1b1830', 0.7)
  return contrast(color, '#3b2f4a') < 7 ? tint(color, 0.6) : color
}
/** Edge (press lip) of a fill: 20-25% darker. */
export const edgeOf = (fill) => shade(fill, 0.22)

/** CSS variables for a theme on :root. */
export function cssVars(theme) {
  const L = LOOKS[theme.look] || LOOKS.pastel
  const accent = safeAccent(theme.accent || L.accent)
  const night = theme.look === 'night'
  return {
    '--bg': L.bg, '--surface': L.surface, '--ink': L.ink, '--ink2': L.ink2, '--line': L.line,
    '--line-edge': night ? shade(L.line, 0.3) : shade(L.line, 0.12),
    '--accent': accent, '--accent-edge': shade(accent, 0.3), '--accent-soft': night ? mix(accent, L.surface, 0.72) : tint(accent, 0.86),
    '--accent-ink': night ? tint(accent, 0.5) : shade(accent, 0.2),
    '--ok': L.ok[0], '--ok-edge': shade(L.ok[0], 0.3), '--ok-soft': L.ok[1], '--ok-ink': L.ok[2],
    '--bad': L.bad[0], '--bad-edge': shade(L.bad[0], 0.3), '--bad-soft': L.bad[1], '--bad-ink': L.bad[2],
    '--gold': L.gold, '--gold-edge': shade(L.gold, 0.25), '--gold-ink': '#4a3500',
    '--off': night ? '#34304f' : mix(L.line, L.bg, 0.3), '--off-edge': night ? '#2a2642' : shade(L.line, 0.1), '--off-ink': night ? '#7c75a0' : mix(L.ink2, L.line, 0.45),
  }
}

// ---------- fonts ----------

const FILES = { nunito: 'nunito-app.woff2', onest: 'onest-app.woff2', rubik: 'rubik-app.woff2', lora: 'lora-app.woff2' }
const WEIGHTS = { nunito: '200 1000', onest: '100 900', rubik: '300 900', lora: '400 700' }
const BY_FONT = { rounded: ['nunito', 'nunito'], clean: ['onest', 'onest'], bold: ['rubik', 'nunito'], book: ['nunito', 'lora'] }
export const family = (key) => 'GA ' + key.charAt(0).toUpperCase() + key.slice(1)
const fontUrl = (key) => siblingUrl('golem-fonts@1', FILES[key])

/** Heading and text families of a theme font: { head, text, keys }. */
export function fontsOf(font) {
  const pair = BY_FONT[font] || BY_FONT.rounded
  return { head: family(pair[0]), text: family(pair[1]), keys: [...new Set(pair)] }
}
/** @font-face rules for the keys (inserted once with the engine CSS). */
export function fontFaces(keys) {
  return keys.map((k) => '@font-face{font-family:"' + family(k) + '";src:url(' + fontUrl(k) + ') format("woff2");font-weight:' + WEIGHTS[k] + ';font-style:normal;font-display:swap}').join('')
}
/** Preload the main font file (a <link rel=preload> in head). */
export function preloadFont(key) {
  if (typeof document === 'undefined' || document.querySelector('link[data-ga-font="' + key + '"]')) return
  const l = document.createElement('link')
  l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous'; l.href = fontUrl(key)
  l.setAttribute('data-ga-font', key)
  document.head.appendChild(l)
}

export const LANG_LETTERS = { kk: 'әғқңөұүһіӘҒҚҢӨҰҮҺІ', ru: 'жщыэюЖЩЫЭЮ', en: 'gqwxyz', pt: 'ãõçéêíó' }
function widthOf(ctx, fam, text) {
  ctx.font = '800 32px ' + fam
  return ctx.measureText(text).width
}
/** True when the family draws the letters of lang itself (not a fallback): load, check, compare widths. */
export async function lettersOk(fam, lang) {
  const letters = LANG_LETTERS[lang] || LANG_LETTERS.ru
  if (typeof document === 'undefined' || !document.fonts) return true
  try {
    await Promise.race([document.fonts.load('800 20px "' + fam + '"', letters), new Promise((r) => setTimeout(r, 3000))])
    if (!document.fonts.check('800 20px "' + fam + '"', letters)) return false
    const c = document.createElement('canvas').getContext('2d')
    if (!c) return true
    const a = widthOf(c, '"' + fam + '", monospace', letters), b = widthOf(c, 'monospace', letters)
    const s = widthOf(c, '"' + fam + '", serif', letters), t = widthOf(c, 'serif', letters)
    return Math.abs(a - b) > 0.5 || Math.abs(s - t) > 0.5
  } catch (_) {
    return false
  }
}
