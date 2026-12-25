// Animal characters of the game-like app engine (genre-app) as SVG strings: fox, hedgehog, bird, cat, bear,
// bunny, lamb, owl with a cap, bag, bow or scarf, in seven moods. Flat shapes, one light, a soft ground shadow.
import { shade, tint } from './genre-app-look.js'

const INK = '#33294a'
const CREAM = '#fff6ea'
const happyish = (m) => m === 'happy' || m === 'party'

function eyes(mood, xl, xr, y) {
  if (happyish(mood)) return [xl, xr].map((x) => '<path d="M' + (x - 6) + ' ' + (y + 1) + ' q6 -8 12 0" fill="none" stroke="' + INK + '" stroke-width="3.6" stroke-linecap="round"/>').join('')
  const ry = mood === 'wow' ? 8.5 : mood === 'sad' ? 5.5 : 7, rx = mood === 'wow' ? 6.6 : 5.6, dy = mood === 'think' ? -2.4 : 0
  return '<g class="ga-blink">' + [xl, xr].map((x) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + INK + '"/><circle cx="' + (x + 1.8) + '" cy="' + (y - 2.6 + dy) + '" r="2.2" fill="#fff"/>').join('') + '</g>'
}
function brows(mood, xl, xr, y) {
  const p = (d) => '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
  if (mood === 'sad') return p('M' + (xl - 7) + ' ' + (y - 10) + ' L' + (xl + 5) + ' ' + (y - 14)) + p('M' + (xr + 7) + ' ' + (y - 10) + ' L' + (xr - 5) + ' ' + (y - 14))
  if (mood === 'think') return p('M' + (xr - 6) + ' ' + (y - 15) + ' q6 -5 12 0')
  if (mood === 'wow') return [xl, xr].map((x) => p('M' + (x - 6) + ' ' + (y - 16) + ' q6 -5 12 0')).join('')
  return ''
}
function mouth(mood, x, y) {
  if (happyish(mood)) return '<path d="M' + (x - 8) + ' ' + (y - 2) + ' q8 13 16 0 z" fill="#7a2e3a"/><path d="M' + (x - 4) + ' ' + (y + 4) + ' q4 3 8 0" fill="#ff8fa3"/>'
  if (mood === 'sad') return '<path d="M' + (x - 6) + ' ' + (y + 3) + ' q6 -6 12 0" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
  if (mood === 'wow') return '<ellipse cx="' + x + '" cy="' + (y + 2) + '" rx="4" ry="5" fill="#7a2e3a"/>'
  if (mood === 'talk') return '<ellipse class="ga-mouthmove" cx="' + x + '" cy="' + (y + 1) + '" rx="4.6" ry="3.4" fill="#7a2e3a"/>'
  if (mood === 'think') return '<path d="M' + (x - 4) + ' ' + (y + 1) + ' h9" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
  return '<path d="M' + (x - 6) + ' ' + y + ' q6 6 12 0" fill="none" stroke="' + INK + '" stroke-width="3" stroke-linecap="round"/>'
}
function face(mood, f) {
  const op = happyish(mood) ? 0.7 : 0.45
  const cheeks = '<ellipse cx="' + (f.xl - 8) + '" cy="' + (f.ey + 11) + '" rx="6.5" ry="4" fill="#ff8fab" opacity="' + op + '"/><ellipse cx="' + (f.xr + 8) + '" cy="' + (f.ey + 11) + '" rx="6.5" ry="4" fill="#ff8fab" opacity="' + op + '"/>'
  const dots = mood === 'think' ? '<circle cx="100" cy="22" r="3" fill="' + INK + '" opacity=".35"/><circle cx="108" cy="12" r="4" fill="' + INK + '" opacity=".35"/>' : ''
  return brows(mood, f.xl, f.xr, f.ey) + eyes(mood, f.xl, f.xr, f.ey) + cheeks + (f.noMouth ? '' : mouth(mood, f.mx, f.my)) + dots
}
const ears = (c, d) => '<path d="M31 46 L35 11 L56 31Z" fill="' + c + '" stroke="' + c + '" stroke-width="6" stroke-linejoin="round"/><path d="M89 46 L85 11 L64 31Z" fill="' + c + '" stroke="' + c + '" stroke-width="6" stroke-linejoin="round"/><path d="M37 37 L38 20 L50 31Z" fill="' + d + '"/><path d="M83 37 L82 20 L70 31Z" fill="' + d + '"/>'
const belly = (c) => '<ellipse cx="60" cy="106" rx="25" ry="18" fill="' + c + '"/><ellipse cx="60" cy="110" rx="14" ry="12" fill="' + CREAM + '"/>'

const SPECIES = {
  fox(c, m) {
    return { back: '<path d="M80 108 C110 108 118 80 108 58 C103 76 94 88 76 94Z" fill="' + c + '"/><path d="M108 58 C113 66 113 75 110 82 C105 76 104 66 108 58Z" fill="' + CREAM + '"/>',
      body: belly(c), head: ears(c, shade(c, 0.28)) + '<ellipse cx="60" cy="56" rx="35" ry="30" fill="' + c + '"/><path d="M26 58 C32 84 48 90 60 90 C72 90 88 84 94 58 C84 67 71 64 60 69 C49 64 36 67 26 58Z" fill="' + CREAM + '"/><ellipse cx="60" cy="71" rx="5" ry="3.6" fill="' + INK + '"/>' + face(m, { xl: 46, xr: 74, ey: 54, mx: 60, my: 80 }) }
  },
  hedgehog(c, m) {
    const pts = []
    for (let i = 0; i <= 18; i++) { const a = Math.PI * (0.95 + (i * 1.1) / 18), r = i % 2 ? 36 : 50; pts.push((60 + Math.cos(a) * r).toFixed(1) + ' ' + (66 + Math.sin(a) * r).toFixed(1)) }
    const d = shade(c, 0.2)
    return { back: '<path d="M' + pts.join(' L') + ' L104 88 L16 88Z" fill="' + d + '" stroke="' + d + '" stroke-width="5" stroke-linejoin="round"/><ellipse cx="60" cy="66" rx="40" ry="34" fill="' + c + '"/>',
      body: '<ellipse cx="60" cy="106" rx="26" ry="16" fill="' + c + '"/><ellipse cx="60" cy="109" rx="15" ry="10" fill="#fde4cf"/>',
      head: '<circle cx="38" cy="44" r="8" fill="#fde4cf"/><circle cx="82" cy="44" r="8" fill="#fde4cf"/><circle cx="38" cy="44" r="4" fill="#f6a7b8"/><circle cx="82" cy="44" r="4" fill="#f6a7b8"/><ellipse cx="60" cy="66" rx="29" ry="25" fill="#fde4cf"/><circle cx="60" cy="72" r="5" fill="' + INK + '"/>' + face(m, { xl: 49, xr: 71, ey: 61, mx: 60, my: 81 }) }
  },
  bird(c, m) {
    const d = shade(c, 0.22), l = tint(c, 0.6)
    const beak = happyish(m) || m === 'wow' || m === 'talk' ? '<path d="M53 69 L67 69 L60 76Z" fill="#ffb547"/><path d="M54 79 L66 79 L60 74Z" fill="#f08c2e"/>' : '<path d="M53 69 L67 69 L60 79Z" fill="#ffb547" stroke="#f08c2e" stroke-width="1.5" stroke-linejoin="round"/>'
    return { back: '<path d="M84 104 L104 116 L96 98Z" fill="' + d + '"/>', body: '<path d="M50 116 v8 M44 124 h12 M70 116 v8 M64 124 h12" stroke="#f08c2e" stroke-width="3.5" stroke-linecap="round"/>',
      head: '<path d="M56 34 C50 18 60 12 62 25 C66 13 76 18 66 34Z" fill="' + d + '"/><ellipse cx="60" cy="74" rx="40" ry="43" fill="' + c + '"/><ellipse cx="60" cy="92" rx="25" ry="22" fill="' + l + '"/><path d="M21 74 C10 88 18 108 36 106 C32 94 30 84 21 74Z" fill="' + d + '"/><path d="M99 74 C110 88 102 108 84 106 C88 94 90 84 99 74Z" fill="' + d + '"/>' + face(m, { xl: 46, xr: 74, ey: 60, mx: 60, my: 80, noMouth: true }) + beak }
  },
  cat(c, m) {
    const d = shade(c, 0.25)
    return { back: '<path d="M82 112 C104 112 108 92 100 84" fill="none" stroke="' + c + '" stroke-width="9" stroke-linecap="round"/>', body: belly(c),
      head: ears(c, d) + '<ellipse cx="60" cy="58" rx="34" ry="30" fill="' + c + '"/><ellipse cx="60" cy="74" rx="14" ry="10" fill="' + CREAM + '"/><path d="M57 70 h6 l-3 3.5z" fill="#e0607e"/><path d="M28 70 l14 2 M28 78 l14 -2 M92 70 l-14 2 M92 78 l-14 -2" stroke="' + d + '" stroke-width="2" stroke-linecap="round"/>' + face(m, { xl: 46, xr: 74, ey: 55, mx: 60, my: 78 }) }
  },
  bear(c, m) {
    const d = shade(c, 0.22)
    return { back: '', body: belly(c), head: '<circle cx="32" cy="32" r="12" fill="' + c + '"/><circle cx="88" cy="32" r="12" fill="' + c + '"/><circle cx="32" cy="32" r="6" fill="' + d + '"/><circle cx="88" cy="32" r="6" fill="' + d + '"/><ellipse cx="60" cy="58" rx="35" ry="31" fill="' + c + '"/><ellipse cx="60" cy="74" rx="15" ry="11" fill="' + CREAM + '"/><ellipse cx="60" cy="69" rx="5" ry="3.6" fill="' + INK + '"/>' + face(m, { xl: 46, xr: 74, ey: 54, mx: 60, my: 78 }) }
  },
  bunny(c, m) {
    return { back: '', body: belly(c), head: '<ellipse cx="44" cy="22" rx="9" ry="22" fill="' + c + '"/><ellipse cx="76" cy="22" rx="9" ry="22" fill="' + c + '"/><ellipse cx="44" cy="24" rx="4.5" ry="15" fill="#f6a7b8"/><ellipse cx="76" cy="24" rx="4.5" ry="15" fill="#f6a7b8"/><ellipse cx="60" cy="60" rx="33" ry="29" fill="' + c + '"/><ellipse cx="60" cy="74" rx="12" ry="8" fill="' + CREAM + '"/><path d="M57 70 h6 l-3 3.5z" fill="#e0607e"/>' + face(m, { xl: 47, xr: 73, ey: 57, mx: 60, my: 79 }) }
  },
  lamb(c, m) {
    const wool = [[34, 96, 18], [60, 90, 22], [86, 96, 18], [42, 112, 16], [78, 112, 16], [60, 114, 18]]
    const legs = [44, 54, 66, 76].map((x) => '<rect x="' + (x - 5) + '" y="112" width="10" height="16" rx="5" fill="#8a7180"/>').join('')
    const top = [[46, 30, 11], [74, 30, 11], [60, 24, 13]]
    return { back: legs + wool.map((w) => '<circle cx="' + w[0] + '" cy="' + (w[1] + 3) + '" r="' + w[2] + '" fill="#efe3d3"/>').join('') + wool.map((w) => '<circle cx="' + w[0] + '" cy="' + w[1] + '" r="' + w[2] + '" fill="#fffdf8"/>').join(''),
      body: '<path d="M38 86q22 12 44 0l2 8q-24 12-48 0Z" fill="' + c + '"/><path d="M74 90l5 18 8-3-4-16Z" fill="' + shade(c, 0.15) + '"/>',
      head: '<ellipse cx="32" cy="52" rx="13" ry="6" fill="#f1bfae" transform="rotate(-25 32 52)"/><ellipse cx="88" cy="52" rx="13" ry="6" fill="#f1bfae" transform="rotate(25 88 52)"/>' + top.map((w) => '<circle cx="' + w[0] + '" cy="' + w[1] + '" r="' + w[2] + '" fill="#fffdf8"/>').join('') +
        '<ellipse cx="60" cy="56" rx="24" ry="22" fill="#f6dccd"/>' + face(m, { xl: 50, xr: 70, ey: 52, mx: 60, my: 66 }) }
  },
  owl(c, m) {
    return { back: '<path d="M30 40l-6-26 22 16ZM90 40l6-26-22 16Z" fill="' + shade(c, 0.2) + '"/>', body: '<ellipse cx="50" cy="124" rx="8" ry="4" fill="#f5a877"/><ellipse cx="70" cy="124" rx="8" ry="4" fill="#f5a877"/>',
      head: '<ellipse cx="60" cy="76" rx="42" ry="48" fill="' + c + '"/><ellipse cx="60" cy="96" rx="26" ry="26" fill="' + tint(c, 0.6) + '"/><circle cx="46" cy="58" r="16" fill="#fff"/><circle cx="74" cy="58" r="16" fill="#fff"/>' + face(m, { xl: 46, xr: 74, ey: 58, mx: 60, my: 82, noMouth: true }) + '<path d="M55 70h10l-5 8Z" fill="#f5a877"/>' }
  },
}
export const ANIMALS = Object.keys(SPECIES)

function extras(o) {
  let front = ''
  const a = o.accent || '#7c4dbb'
  if (o.scarf) front += '<path d="M36 88q24 12 48 0l2 8q-26 12-52 0Z" fill="' + a + '"/><path d="M74 92l5 18 8-3-4-16Z" fill="' + shade(a, 0.15) + '"/>'
  if (o.bag) front += '<path d="M42 92 L78 118" stroke="' + shade(a, 0.2) + '" stroke-width="4" stroke-linecap="round"/><rect x="66" y="104" width="30" height="22" rx="6" fill="' + a + '"/><path d="M66 110 L81 118 L96 110" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/>'
  if (o.hat === 'cap') front += '<path d="M40 34 C40 16 80 16 80 34Z" fill="' + a + '"/><path d="M78 33 C88 32 98 35 100 40 C92 41 84 39 76 38Z" fill="' + shade(a, 0.25) + '"/><rect x="40" y="31" width="40" height="5" rx="2.5" fill="' + shade(a, 0.25) + '"/><circle cx="60" cy="24" r="4" fill="#ffd166"/>'
  if (o.bow) front += '<path d="M66 24 l12 -8 v16z M66 24 l-12 -8 v16z" fill="' + o.bow + '"/><circle cx="66" cy="24" r="3.5" fill="' + shade(o.bow, 0.2) + '"/>'
  return front
}

/** Full animal SVG (viewBox 120x130, feet at 126). spec: { kind, color, hat, bag, bow, scarf, accent }. */
export function animalSvg(spec, mood, cls) {
  const o = spec || {}
  const make = SPECIES[o.kind] || SPECIES.fox
  const m = mood || 'idle'
  const p = make(o.color || '#f39a4e', m)
  return '<svg class="ga-char ga-mood-' + m + (cls ? ' ' + cls : '') + '" viewBox="0 0 120 130" aria-hidden="true"><ellipse cx="60" cy="126" rx="30" ry="4.5" fill="#33294a" opacity=".12"/>' +
    '<g class="ga-breathe">' + p.back + p.body + '<g class="ga-head">' + p.head + '</g>' + extras(o) + '</g></svg>'
}
/** Head only (for avatars and house windows), same coordinates. */
export function animalHead(spec, mood) {
  const o = spec || {}
  const p = (SPECIES[o.kind] || SPECIES.fox)(o.color || '#f39a4e', mood || 'idle')
  return (o.kind === 'hedgehog' ? p.back : '') + p.head + extras(Object.assign({}, o, { bag: false, scarf: false }))
}

import { personSvg, personHead } from './genre-app-art-people.js'
/** Any character (person or animal) as a full SVG. */
export function charSvg(spec, mood, opts) {
  const o = opts || {}
  if (!spec) return ''
  if (spec.kind === 'person') return personSvg(spec, mood, o)
  return animalSvg(Object.assign({ accent: o.accent }, spec), mood, o.cls)
}
/** Any character as a round face for avatars and portraits. */
export function charFace(spec, mood, opts) {
  if (!spec) return ''
  if (spec.kind === 'person') return personHead(spec, mood, opts)
  return '<svg class="ga-face" viewBox="10 2 100 100" aria-hidden="true">' + animalHead(Object.assign({ accent: opts && opts.accent }, spec), mood) + '</svg>'
}

/** Drawing helpers for extra animals (genre-app-art-more.js). */
export const ANIMAL_KIT = { face, belly, ears, INK, CREAM, shade, tint }
/** Add species { kind: (color, mood) => { back, body, head } }; known kinds are kept. */
export function addSpecies(more) {
  Object.keys(more).forEach((k) => { if (!SPECIES[k] && typeof more[k] === 'function') { SPECIES[k] = more[k]; ANIMALS.push(k) } })
}
