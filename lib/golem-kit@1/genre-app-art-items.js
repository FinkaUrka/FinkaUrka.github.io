// Pictures for the game-like app engine: items drawn by code (64x64, flat, no outline), interface icons
// (24x24) and the bundled picture files in golem-pics@1. One id dictionary for themes: a bundled file wins
// when both exist (it is richer), otherwise the code item. Pure strings: safe to import without a DOM.

import { siblingUrl } from './genre-app-files.js'

const SH = '<ellipse cx="32" cy="58" rx="20" ry="3.5" fill="#3b2f4a" opacity=".10"/>'

// Picture files shipped in usercontent/lib/golem-pics@1 (<id>.svg).
export const PIC_FILES = ['abacus', 'backpack', 'balloon', 'bee', 'bell', 'bone', 'books', 'bottle', 'bowl', 'brain', 'bus', 'cap',
  'car', 'cat', 'chair', 'checkers', 'cheese', 'chestnut', 'choco', 'coat', 'crown', 'dna', 'elephant', 'envelope', 'fire', 'forest',
  'gift', 'gradcap', 'hat', 'heart', 'house', 'juice', 'key', 'kite', 'lungs', 'mask', 'microscope', 'mouse', 'owl', 'party', 'pencil',
  'phone', 'pineapple', 'plane', 'puzzle', 'rainbow', 'scarf', 'shorts', 'shower', 'sled', 'snowflake', 'sparkles', 'speaker', 'star',
  'sun', 'teddy', 'ticket', 'tooth', 'trophy']

const ITEMS = {
  cradle: '<path d="M9 50Q32 62 55 50" stroke="#b8743f" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M15 30Q32 6 49 30" stroke="#c98b5a" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="12" y="29" width="40" height="20" rx="7" fill="#eaa56a"/><rect x="12" y="36" width="40" height="6" fill="#d0645f"/><path d="M18 39l3-3 3 3-3 3zM29 39l3-3 3 3-3 3zM40 39l3-3 3 3-3 3z" fill="#fff3e0"/><path d="M16 31Q32 20 48 31Z" fill="#f6b6c8"/><rect x="9" y="25" width="7" height="26" rx="3.5" fill="#b8743f"/><rect x="48" y="25" width="7" height="26" rx="3.5" fill="#b8743f"/>',
  rattle: '<rect x="29" y="34" width="6" height="22" rx="3" fill="#f0c94d"/><circle cx="32" cy="56" r="5" fill="#f29bb5"/><circle cx="32" cy="22" r="15" fill="#a998e4"/><path d="M18 18q14 8 28 0M17 26q15 8 30 0" stroke="#fff" stroke-width="3" fill="none" opacity=".75"/><circle cx="26" cy="15" r="3" fill="#fff" opacity=".6"/>',
  alajip: '<path d="M8 44C18 30 26 52 34 38S48 24 56 34" fill="none" stroke="#3b2f4a" stroke-width="7" stroke-linecap="round"/><path d="M8 44C18 30 26 52 34 38S48 24 56 34" fill="none" stroke="#fff" stroke-width="7" stroke-dasharray="5 5"/><path d="M40 14l10 10M50 14L40 24" stroke="#86bdea" stroke-width="4" stroke-linecap="round"/><circle cx="38" cy="12" r="4" fill="none" stroke="#86bdea" stroke-width="3"/><circle cx="52" cy="12" r="4" fill="none" stroke="#86bdea" stroke-width="3"/>',
  asyk: '<path d="M10 36q-2-12 10-12q4-6 10 0q10-2 10 8q4 10-6 12q-6 6-12 0q-12 2-12-8Z" fill="#f3e3c3"/><path d="M18 34q6 4 14 0" stroke="#dcc49a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M32 44q-2-10 8-10q4-6 10 0q8 0 6 10q2 8-6 8q-6 5-11 0q-8 0-7-8Z" fill="#e0645f"/><path d="M38 44q5 3 11 0" stroke="#b84a46" stroke-width="3" fill="none" stroke-linecap="round"/>',
  ball: '<circle cx="32" cy="32" r="22" fill="#ffd166"/><path d="M12 26q20 10 40 0M12 38q20 10 40 0" stroke="#f29bb5" stroke-width="6" fill="none"/><circle cx="24" cy="22" r="5" fill="#fff" opacity=".55"/>',
  blocks: '<rect x="8" y="34" width="22" height="22" rx="4" fill="#f29bb5"/><rect x="34" y="34" width="22" height="22" rx="4" fill="#86bdea"/><rect x="21" y="10" width="22" height="22" rx="4" fill="#7fd0ad"/><path d="M15 50l4-10 4 10M17 46h4M40 40v10h3q4 0 4-3t-4-2h-3M40 45h3q3 0 3-3t-3-2h-3M30 16v10" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  pencils: '<g transform="rotate(-18 32 40)"><rect x="12" y="14" width="9" height="34" rx="2" fill="#f29bb5"/><path d="M12 48h9l-4.5 9Z" fill="#f6d7a8"/></g><rect x="27.5" y="10" width="9" height="36" rx="2" fill="#86bdea"/><path d="M27.5 46h9L32 56Z" fill="#f6d7a8"/><g transform="rotate(18 32 40)"><rect x="43" y="14" width="9" height="34" rx="2" fill="#7fd0ad"/><path d="M43 48h9l-4.5 9Z" fill="#f6d7a8"/></g>',
  book: '<path d="M6 16q14-4 26 4v34q-12-8-26-4Z" fill="#a998e4"/><path d="M58 16q-14-4-26 4v34q12-8 26-4Z" fill="#8a77d6"/><path d="M10 20q10-2 19 3v27q-9-5-19-3ZM54 20q-10-2-19 3v27q9-5 19-3Z" fill="#fff"/><path d="M14 28h11M14 34h11M39 28h11M39 34h11" stroke="#dcd3f7" stroke-width="2.5" stroke-linecap="round"/>',
  apple: '<path d="M32 20q-14-8-20 6t8 28q6 4 12 0q6 4 12 0q14-14 8-28t-20-6Z" fill="#f07167"/><path d="M32 20q0-8 5-12" stroke="#8a5a3c" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M34 14q8-6 14 0q-8 6-14 0Z" fill="#7fd0ad"/><ellipse cx="22" cy="30" rx="3" ry="6" fill="#fff" opacity=".45"/>',
  bike: '<circle cx="16" cy="42" r="11" fill="none" stroke="#3b2f4a" stroke-width="4"/><circle cx="48" cy="42" r="11" fill="none" stroke="#3b2f4a" stroke-width="4"/><path d="M16 42l10-18h16l6 18M26 24l8 18l8-18M22 18h8M42 24l-2-8h6" stroke="#f29bb5" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  idcard: '<rect x="6" y="14" width="52" height="36" rx="6" fill="#86bdea"/><rect x="6" y="14" width="52" height="9" rx="4" fill="#5f9fd6"/><rect x="12" y="27" width="14" height="17" rx="3" fill="#fff"/><circle cx="19" cy="33" r="3.5" fill="#c9a98f"/><path d="M14 43q5-6 10 0" fill="#c9a98f"/><path d="M31 30h20M31 36h14M31 42h18" stroke="#fff" stroke-width="3" stroke-linecap="round"/>',
  diploma: '<rect x="8" y="18" width="48" height="28" rx="6" fill="#fff4d1"/><circle cx="8" cy="32" r="6" fill="#f0c94d"/><circle cx="56" cy="32" r="6" fill="#f0c94d"/><rect x="28" y="16" width="8" height="32" fill="#e0645f"/><path d="M28 48l-4 10 8-4 8 4-4-10Z" fill="#c94f4a"/><path d="M14 26h10M14 32h10M40 26h10M40 32h10" stroke="#e0c98a" stroke-width="2.5" stroke-linecap="round"/>',
  bracelet: '<ellipse cx="32" cy="34" rx="22" ry="16" fill="none" stroke="#dcd3f7" stroke-width="3"/>' + [[10, 34, '#f29bb5'], [16, 23, '#ffd166'], [27, 18.5, '#7fd0ad'], [38, 18.5, '#86bdea'], [49, 23, '#a998e4'], [54, 34, '#f29bb5'], [48, 45, '#ffd166'], [32, 50, '#7fd0ad'], [16, 45, '#86bdea']].map((b) => '<circle cx="' + b[0] + '" cy="' + b[1] + '" r="5" fill="' + b[2] + '"/>').join(''),
  clock: '<circle cx="18" cy="14" r="7" fill="#f29bb5"/><circle cx="46" cy="14" r="7" fill="#f29bb5"/><circle cx="32" cy="34" r="20" fill="#fff"/><circle cx="32" cy="34" r="20" fill="none" stroke="#a998e4" stroke-width="5"/><path d="M32 34V22M32 34l8 5" stroke="#3b2f4a" stroke-width="3.5" stroke-linecap="round"/>',
  keys: '<circle cx="22" cy="22" r="12" fill="none" stroke="#f0c94d" stroke-width="6"/><path d="M30 30l18 18M42 42l5-5M47 47l5-5" stroke="#f0c94d" stroke-width="6" stroke-linecap="round"/>',
  shanyrak: '<circle cx="32" cy="32" r="24" fill="#fff8e6"/><circle cx="32" cy="32" r="24" fill="none" stroke="#c98b5a" stroke-width="6"/><path d="M8 32h48M32 8v48M15 15l34 34M49 15L15 49" stroke="#c98b5a" stroke-width="4"/><circle cx="32" cy="32" r="6" fill="#e0645f"/>',
  dombra: '<ellipse cx="22" cy="44" rx="14" ry="12" fill="#d08a4e"/><circle cx="22" cy="44" r="4" fill="#7a4a24"/><path d="M30 36L54 10" stroke="#b8743f" stroke-width="6" stroke-linecap="round"/><path d="M50 8l6 6" stroke="#7a4a24" stroke-width="4" stroke-linecap="round"/><path d="M18 46l32-34M22 48l32-34" stroke="#fff3e0" stroke-width="1"/>',
  pinecone: '<path d="M32 6C46 16 50 36 40 54C36 60 28 60 24 54C14 36 18 16 32 6Z" fill="#a86b3c"/>' + [14, 22, 30, 38, 46].map((y, i) => '<path d="M' + (22 - (i % 2) * 2) + ' ' + y + 'q10 7 20 0" fill="none" stroke="#7a4a24" stroke-width="2.4" stroke-linecap="round"/>').join('') + '<path d="M32 6v-3" stroke="#6b8e4e" stroke-width="3" stroke-linecap="round"/>',
  layers: '<path d="M8 52A24 24 0 0 1 56 52" fill="#f6b6c8"/><path d="M14 52A18 18 0 0 1 50 52" fill="#e88aa4"/><path d="M21 52A11 11 0 0 1 43 52" fill="#fbe3ea"/><path d="M6 52h52" stroke="#c45d7a" stroke-width="3" stroke-linecap="round"/>',
  organ: '<path d="M20 24q-14-6-14 6q0 8 10 8" fill="none" stroke="#e88aa4" stroke-width="4" stroke-linecap="round"/><path d="M44 24q14-6 14 6q0 8-10 8" fill="none" stroke="#e88aa4" stroke-width="4" stroke-linecap="round"/><path d="M18 20q14-6 28 0q2 18-8 26v10h-12v-10q-10-8-8-26Z" fill="#f6b6c8"/><circle cx="10" cy="40" r="5" fill="#f9d2a0"/><circle cx="54" cy="40" r="5" fill="#f9d2a0"/><path d="M26 26q6 4 12 0" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/>',
  molecule: '<path d="M18 20L32 32L48 22M32 32L30 50" stroke="#8a77d6" stroke-width="4"/><circle cx="18" cy="20" r="8" fill="#86bdea"/><circle cx="48" cy="22" r="9" fill="#f29bb5"/><circle cx="32" cy="32" r="10" fill="#a998e4"/><circle cx="30" cy="50" r="7" fill="#7fd0ad"/><circle cx="29" cy="29" r="3" fill="#fff" opacity=".6"/>',
  cell: '<ellipse cx="32" cy="32" rx="26" ry="22" fill="#c9f0df"/><ellipse cx="32" cy="32" rx="26" ry="22" fill="none" stroke="#7fd0ad" stroke-width="3"/><circle cx="36" cy="30" r="9" fill="#a998e4"/><circle cx="38" cy="28" r="3" fill="#6b58c9"/><ellipse cx="18" cy="38" rx="5" ry="3" fill="#f29bb5"/><ellipse cx="46" cy="44" rx="4" ry="2.5" fill="#ffd166"/>',
  stethoscope: '<path d="M18 8v14q0 12 10 12t10-12V8" stroke="#5b6475" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M28 34v8q0 12 12 12t10-12v-4" stroke="#5b6475" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="50" cy="34" r="7" fill="#8f98a8"/><circle cx="50" cy="34" r="3" fill="#e8ebf1"/>',
  letter: '<rect x="8" y="16" width="48" height="34" rx="6" fill="#fff4d1"/><path d="M8 20l24 16 24-16" stroke="#e0b65a" stroke-width="3" fill="none" stroke-linejoin="round"/><circle cx="46" cy="42" r="6" fill="#e0645f"/>',
  medal: '<path d="M22 6l10 18 10-18" stroke="#86bdea" stroke-width="7" fill="none"/><circle cx="32" cy="38" r="16" fill="#ffc83d"/><circle cx="32" cy="38" r="11" fill="none" stroke="#e0a100" stroke-width="2.5"/><path d="M32 31l2.4 4.8 5.3.7-3.8 3.7.9 5.2L32 43l-4.8 2.4.9-5.2-3.8-3.7 5.3-.7Z" fill="#fff3c4"/>',
  globe: '<circle cx="32" cy="30" r="22" fill="#86bdea"/><path d="M20 18q8 4 6 12t6 10q-6 4-12 0M40 12q-4 8 4 12t6 10" fill="#7fd0ad"/><path d="M32 52v6M22 58h20" stroke="#b8743f" stroke-width="4" stroke-linecap="round"/>',
  flag: '<path d="M14 8v50" stroke="#6b5e78" stroke-width="4" stroke-linecap="round"/><path d="M16 10h34l-8 10 8 10H16Z" fill="#f29bb5"/>',
}

/** Code-drawn item SVG (without a wrapper) or '' when the id is unknown. */
export function itemBody(id) {
  return ITEMS[id] ? SH + ITEMS[id] : ''
}
export const ITEM_IDS = Object.keys(ITEMS)

// Words that point to an existing id (theme leniency): first match wins.
const ALIAS = { cone: 'pinecone', 'pine-cone': 'pinecone', yurt: 'shanyrak', envelope2: 'letter', mail: 'letter', cup: 'trophy',
  pencils2: 'pencils', ticket2: 'ticket', notebook: 'book', textbook: 'book', atlas: 'book', toy: 'teddy', bear: 'teddy',
  hood: 'coat', jacket: 'coat', doctor: 'stethoscope', graduation: 'gradcap', school: 'backpack', candy: 'choco', hats: 'hat' }

/** Known picture id after aliases, or '' if unknown. */
export function picId(raw) {
  const id = String(raw == null ? '' : raw).trim().toLowerCase()
  if (!id) return ''
  if (PIC_FILES.includes(id) || ITEMS[id]) return id
  return ALIAS[id] && (PIC_FILES.includes(ALIAS[id]) || ITEMS[ALIAS[id]]) ? ALIAS[id] : ''
}

// file address next to the kit, in an archive or inside a one-file page (genre-app-files.js)
const picUrl = (id) => siblingUrl('golem-pics@1', id + '.svg')

const kept = []
/** Load picture files ahead (answer pictures appeared late on the first look, review 11.12.2026). Never throws. */
export function preloadPics(ids) {
  if (typeof Image === 'undefined') return 0
  let n = 0
  new Set((ids || []).map(picId)).forEach((id) => {
    if (!id || !PIC_FILES.includes(id)) return
    try { const img = new Image(); img.decoding = 'async'; img.src = picUrl(id); kept.push(img); n++ } catch (_) { /* a picture is optional */ }
  })
  return n
}

/** HTML for a picture id: bundled file first, then code item; '' for unknown ids. */
export function picHtml(raw, cls) {
  const id = picId(raw)
  if (!id) return ''
  const c = 'ga-pic' + (cls ? ' ' + cls : '')
  if (PIC_FILES.includes(id)) return '<img class="' + c + '" src="' + picUrl(id) + '" alt="" draggable="false" decoding="async">'
  return '<svg class="' + c + '" viewBox="0 0 64 64" aria-hidden="true">' + itemBody(id) + '</svg>'
}

/** Picture as SVG body only (for scenes): code items inline, files as <image>. */
export function picInSvg(raw, x, y, size) {
  const id = picId(raw)
  if (!id) return ''
  if (PIC_FILES.includes(id)) return '<image href="' + picUrl(id) + '" x="' + x + '" y="' + y + '" width="' + size + '" height="' + size + '"/>'
  const k = size / 64
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + k + ')">' + itemBody(id) + '</g>'
}

const I = (body) => '<svg class="ga-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>'
const F = (body) => '<svg class="ga-ico" viewBox="0 0 24 24" aria-hidden="true">' + body + '</svg>'
const STAR = 'M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8Z'

const ICONS = {
  close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  cross: I('<path d="M7 7l10 10M17 7L7 17"/>'),
  back: I('<path d="M15 5l-7 7 7 7"/>'),
  sound: I('<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>'),
  mute: I('<path d="M4 9h4l5-4v14l-5-4H4Z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
  lock: I('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  book: I('<path d="M4 5.5Q8 4 12 6.5v13Q8 17 4 18.5ZM20 5.5Q16 4 12 6.5v13q4-2.5 8-1Z"/>'),
  fork: I('<path d="M12 21v-7M12 14L6 8M12 14l6-6M6 8V4M18 8V4"/>'),
  gift: I('<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18M12 9v11M12 9q-6-6-7-2t7 2q6-6 7-2t-7 2"/>'),
  page: I('<path d="M6 3h9l4 4v14H6Z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>'),
  album: I('<rect x="3" y="5" width="18" height="15" rx="2.5"/><path d="M3 10h18M9 14h6"/>'),
  path: I('<path d="M7 20c0-4 10-4 10-8S7 8 7 4"/><circle cx="7" cy="20" r="1.5"/><circle cx="7" cy="4" r="1.5"/>'),
  settings: I('<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>'),
  bulb: I('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/>'),
  shuffle: I('<path d="M3 7h4l10 10h4M3 17h4l10-10h4M18 4l3 3-3 3M18 14l3 3-3 3"/>'),
  erase: I('<path d="M9 6h11v12H9l-6-6Z"/><path d="M12 10l4 4M16 10l-4 4"/>'),
  arrow: I('<path d="M4 12h15M13 6l6 6-6 6"/>'),
  play: F('<path d="M8 5.5v13l10.5-6.5Z" fill="currentColor"/>'),
  trophy: I('<path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4q0 4 3 5M17 6h3q0 4-3 5M12 14v4M8 20h8"/>'),
  star: F('<path d="' + STAR + '" fill="#ffc83d" stroke="#e0a100" stroke-width="1.2" stroke-linejoin="round"/>'),
  starOff: F('<path d="' + STAR + '" fill="var(--line)" stroke="var(--line)" stroke-width="1.2" stroke-linejoin="round"/>'),
  sun: F('<circle cx="12" cy="12" r="5" fill="#ffb938"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8" stroke="#ffb938" stroke-width="2.2" stroke-linecap="round"/>'),
  leaf: F('<path d="M5 19C5 9 11 4 20 4c0 9-5 15-15 15Z" fill="#59b27f"/><path d="M5 19L14 10" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>'),
  moon: F('<path d="M15 3a8.5 8.5 0 1 0 6 13A7 7 0 0 1 15 3Z" fill="#ffd166"/><circle cx="18" cy="6" r="1.2" fill="#ffd166"/>'),
  flame: F('<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9Z" fill="#ff8a3d"/><path d="M12 13c2 2 3 3 3 5a3 3 0 0 1-6 0c0-2 2-3 3-5Z" fill="#ffd166"/>'),
}

/** Interface icon SVG by name ('' when unknown). */
export function icon(name, cls) {
  const s = ICONS[name] || ''
  return cls && s ? s.replace('class="ga-ico"', 'class="ga-ico ' + cls + '"') : s
}
export const ICON_NAMES = Object.keys(ICONS)

/** Streak icon by look: sun (pastel), leaf (calm), star (night), flame (bright). */
export function streakIcon(look) {
  return icon(look === 'calm' ? 'leaf' : look === 'night' ? 'star' : look === 'bright' ? 'flame' : 'sun')
}

/** Add interface icons { name: svg } (genre-app-art-more.js); known names are kept. */
export function addIcons(more) {
  Object.keys(more).forEach((k) => { if (!ICONS[k]) { ICONS[k] = more[k]; ICON_NAMES.push(k) } })
}
export const ICON_KIT = { I, F }
