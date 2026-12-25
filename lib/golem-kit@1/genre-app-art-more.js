// More art of the game-like app engine (genre-app): places lab, kitchen and city, guide animals dog and panda,
// and interface icons for exams, life bars and class mode. Registered into the base art modules on import.
import { addPlaces, PLACE_KIT } from './genre-app-art-places.js'
import { addSpecies, ANIMAL_KIT } from './genre-app-art-animals.js'
import { addIcons, ICON_KIT } from './genre-app-art-items.js'

const { grad, sun, tree, item, mix, shade, tint } = PLACE_KIT
const { face, belly, INK, CREAM } = ANIMAL_KIT
const { I, F } = ICON_KIT

const flask = (x, y, c) => '<path d="M' + (x - 5) + ' ' + (y - 30) + 'h10v12l12 18q3 6-4 6h-26q-7 0-4-6l12-18Z" fill="#eef6fb" stroke="#b9cbd8" stroke-width="2"/>' +
  '<path d="M' + (x - 13) + ' ' + (y - 4) + 'h26l3 4q1 2-2 2h-28q-3 0-2-2Z" fill="' + c + '"/><circle cx="' + (x - 3) + '" cy="' + (y - 9) + '" r="2" fill="' + c + '" opacity=".8"/>'
const jar = (x, y, h, c) => '<rect x="' + x + '" y="' + (y - h) + '" width="16" height="' + h + '" rx="4" fill="' + c + '"/><rect x="' + (x - 1) + '" y="' + (y - h - 4) + '" width="18" height="6" rx="2" fill="#8a7180"/>'

const PLACES = {
  lab(p, id) {
    const wall = mix(p.base, '#eef3f6', 0.6)
    let cells = ''
    for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) cells += '<rect x="' + (54 + c * 17) + '" y="' + (44 + r * 17) + '" width="14" height="14" rx="3" fill="' + ['#f29bb5', '#86bdea', '#7fd0ad', '#ffd166', '#a998e4', '#f5a877'][(r + c) % 6] + '" opacity=".85"/>'
    return grad(id, wall, tint(wall, 0.35)) + '<rect x="44" y="34" width="122" height="70" rx="8" fill="#fff"/>' + cells +
      '<rect x="236" y="70" width="132" height="8" rx="4" fill="' + shade(wall, 0.25) + '"/>' + jar(246, 70, 26, '#7fd0ad') + jar(270, 70, 34, '#86bdea') + jar(294, 70, 22, '#f29bb5') + jar(318, 70, 30, '#ffd166') + jar(342, 70, 24, '#a998e4') +
      '<rect y="168" width="400" height="92" fill="' + shade(wall, 0.12) + '"/><rect x="20" y="160" width="360" height="14" rx="6" fill="' + p.deep + '"/><rect x="34" y="174" width="12" height="60" fill="' + shade(p.deep, 0.2) + '"/><rect x="354" y="174" width="12" height="60" fill="' + shade(p.deep, 0.2) + '"/>' +
      flask(92, 160, '#7fd0ad') + flask(134, 160, '#f29bb5') + item('microscope', 268, 104, 56) + item('molecule', 196, 116, 44) +
      '<rect x="0" y="234" width="400" height="26" fill="' + tint(p.deep, 0.3) + '"/>'
  },
  kitchen(p, id, k) {
    const wall = mix(p.base, '#fff4e6', 0.55)
    let tiles = ''
    for (let x = 0; x < 400; x += 28) tiles += '<path d="M' + x + ' 116V168" stroke="#fff" stroke-width="2" opacity=".7"/>'
    return grad(id, wall, tint(wall, 0.3)) + '<rect x="150" y="26" width="104" height="80" rx="10" fill="' + k.sky + '"/>' + k.sun(226, 56, 12) + '<rect x="150" y="26" width="104" height="80" rx="10" fill="none" stroke="#fff" stroke-width="7"/><path d="M202 26V106" stroke="#fff" stroke-width="5"/>' +
      '<rect x="30" y="64" width="96" height="7" rx="3" fill="#c98b5a"/>' + item('bowl', 36, 34, 32) + item('juice', 78, 30, 34) +
      '<rect x="290" y="64" width="90" height="7" rx="3" fill="#c98b5a"/>' + item('cheese', 296, 34, 32) + item('apple', 336, 34, 32) +
      '<rect y="116" width="400" height="52" fill="' + tint(p.base, 0.55) + '"/>' + tiles + '<path d="M0 142H400" stroke="#fff" stroke-width="2" opacity=".7"/>' +
      '<rect y="168" width="400" height="92" fill="' + p.deep + '"/><rect y="160" width="400" height="12" rx="3" fill="' + tint(p.deep, 0.5) + '"/>' +
      '<rect x="40" y="184" width="70" height="56" rx="8" fill="' + tint(p.deep, 0.18) + '"/><rect x="290" y="184" width="70" height="56" rx="8" fill="' + tint(p.deep, 0.18) + '"/><circle cx="102" cy="212" r="4" fill="#fff"/><circle cx="298" cy="212" r="4" fill="#fff"/>' +
      '<rect x="150" y="184" width="100" height="56" rx="8" fill="#5b6475"/><rect x="160" y="194" width="80" height="34" rx="6" fill="#3b2f4a" opacity=".55"/>' +
      '<ellipse cx="178" cy="160" rx="16" ry="4" fill="#3b2f4a" opacity=".4"/><path d="M164 146h28v10q0 6-6 6h-16q-6 0-6-6Z" fill="#e0645f"/><path d="M160 146h36" stroke="#c4504b" stroke-width="4" stroke-linecap="round"/>' +
      '<path d="M222 160q0-12 12-12t12 12Z" fill="#86bdea"/><path d="M246 152h10" stroke="#5f9fd6" stroke-width="4" stroke-linecap="round"/>'
  },
  city(p, id, k) {
    const blds = [[0, 92, 70, '#cfe7fb'], [64, 60, 64, '#ffe3ec'], [122, 110, 56, '#fff1b3'], [222, 74, 62, '#dcd3f7'], [278, 102, 58, '#c9f0df'], [330, 54, 70, '#ffd9c2']]
    const win = (x, y, w, h) => { let s = ''; for (let yy = y + 14; yy < 196; yy += 22) for (let xx = x + 10; xx < x + w - 14; xx += 18) s += '<rect x="' + xx + '" y="' + yy + '" width="9" height="12" rx="2" fill="#fff" opacity=".85"/>'; return s }
    return grad(id, k.sky, tint(p.base, 0.5)) + k.sun(186, 58, 18) + k.cloud(70, 36, 0.8) + k.cloud(300, 30, 0.6) +
      blds.map((b) => '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + (204 - b[1]) + '" rx="6" fill="' + mix(b[3], p.base, 0.25) + '"/>' + win(b[0], b[1], b[2], 204 - b[1])).join('') +
      tree(186, 196, 0.8, '#7fd0ad') + '<rect y="200" width="400" height="12" fill="' + tint(p.deep, 0.4) + '"/><rect y="212" width="400" height="48" fill="#6b6478"/>' +
      '<path d="M0 236H400" stroke="#fff" stroke-width="4" stroke-dasharray="22 18" opacity=".8"/>' + item('bus', 40, 182, 56) + item('car', 282, 196, 44)
  },
}

const SPECIES = {
  dog(c, m) {
    const d = shade(c, 0.3)
    return { back: '<path d="M84 108 C102 106 108 90 104 78" fill="none" stroke="' + c + '" stroke-width="8" stroke-linecap="round" class="ga-wag"/>', body: belly(c),
      head: '<ellipse cx="60" cy="56" rx="34" ry="31" fill="' + c + '"/><path d="M28 34 C14 38 12 64 22 76 C30 70 34 54 34 40Z" fill="' + d + '"/><path d="M92 34 C106 38 108 64 98 76 C90 70 86 54 86 40Z" fill="' + d + '"/>' +
        '<ellipse cx="60" cy="74" rx="18" ry="13" fill="' + CREAM + '"/><ellipse cx="60" cy="67" rx="6" ry="4.4" fill="' + INK + '"/>' + (m === 'happy' || m === 'party' ? '<path d="M56 84q4 8 8 0Z" fill="#f28da8"/>' : '') +
        face(m, { xl: 46, xr: 74, ey: 52, mx: 60, my: 78 }) }
  },
  panda(c, m) {
    const K = '#3b3448', W = '#fbfaf7'
    const patch = (x, r) => '<ellipse cx="' + x + '" cy="58" rx="10" ry="12.5" transform="rotate(' + r + ' ' + x + ' 58)" fill="' + K + '"/><circle cx="' + x + '" cy="56" r="7.6" fill="#fff"/>'
    return { back: '', body: '<ellipse cx="60" cy="106" rx="26" ry="18" fill="' + W + '"/><path d="M34 98q-6 14 6 18M86 98q6 14-6 18" stroke="' + K + '" stroke-width="11" stroke-linecap="round" fill="none"/>' + (c ? '<path d="M38 90q22 10 44 0" stroke="' + c + '" stroke-width="5" fill="none" stroke-linecap="round"/>' : ''),
      head: '<circle cx="32" cy="30" r="12" fill="' + K + '"/><circle cx="88" cy="30" r="12" fill="' + K + '"/><ellipse cx="60" cy="58" rx="35" ry="31" fill="' + W + '"/>' + patch(46, 20) + patch(74, -20) +
        '<ellipse cx="60" cy="71" rx="5" ry="3.6" fill="' + K + '"/>' + face(m, { xl: 46, xr: 74, ey: 56, mx: 60, my: 79 }) }
  },
}

const STAR = 'M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8Z'
const HEART = 'M12 20.5C5 16 3 12.5 3 9.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 2.5c0 3-2 6.5-9 11Z'
const ICONS = {
  medal: I('<circle cx="12" cy="15" r="5.5"/><path d="M8.5 3l3.5 6.5L15.5 3"/>'),
  life: I('<path d="M3 12h4l2-4 3 8 2-4h7"/>'),
  team: I('<circle cx="8.5" cy="8" r="3"/><circle cx="16" cy="9" r="2.5"/><path d="M3 19c0-3.5 2.5-5.5 5.5-5.5S14 15.5 14 19M15 14c3 0 6 1.5 6 5"/>'),
  phone2: I('<rect x="7.5" y="3" width="9" height="18" rx="2.5"/><path d="M11 18h2M2.5 9.5L4.5 12l-2 2.5M21.5 9.5L19.5 12l2 2.5"/>'),
  'bar-money': F('<circle cx="12" cy="12" r="9.5" fill="currentColor"/><path d="M12 6.5v11M14.6 9Q12 7.4 10 8.8t1.8 3.3 2.4 3.1-4.6 1.3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>'),
  'bar-health': F('<path d="' + HEART + '" fill="currentColor"/><path d="M12 9.5v6M9 12.5h6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>'),
  'bar-mood': F('<circle cx="12" cy="12" r="9.5" fill="currentColor"/><circle cx="9" cy="10" r="1.4" fill="#fff"/><circle cx="15" cy="10" r="1.4" fill="#fff"/><path d="M8 14q4 4 8 0" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>'),
  'bar-energy': F('<path d="M13.5 2L5 13.5h6L10 22l9-12h-6Z" fill="currentColor"/>'),
  'bar-study': F('<path d="M3 5.5Q7.5 4 12 6.5v13Q7.5 17 3 18.5ZM21 5.5Q16.5 4 12 6.5v13q4.5-2.5 9-1Z" fill="currentColor"/><path d="M12 6.5v13" stroke="#fff" stroke-width="1.5"/>'),
  'bar-friends': F('<circle cx="8.5" cy="8" r="3.5" fill="currentColor"/><circle cx="16.5" cy="9" r="3" fill="currentColor" opacity=".7"/><path d="M2 20c0-4 3-6.5 6.5-6.5S15 16 15 20Z" fill="currentColor"/><path d="M14 14.2c.8-.5 1.7-.7 2.5-.7 3 0 5.5 2.2 5.5 6.5h-5.5" fill="currentColor" opacity=".7"/>'),
  'bar-fame': F('<path d="M4 10l12-5v14L4 14Z" fill="currentColor"/><path d="M6 14.5l1.5 5h3l-1.2-4.4M18.5 9.5h3M18.5 14.5l2.5 1.5M18.5 7l2.5-1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>'),
  'bar-skill': F('<circle cx="12" cy="12" r="9.5" fill="currentColor"/><circle cx="12" cy="12" r="6" fill="#fff"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),
  'bar-love': F('<path d="' + HEART + '" fill="currentColor"/>'),
  'bar-star': F('<path d="' + STAR + '" fill="currentColor"/>'),
}

addPlaces(PLACES)
addSpecies(SPECIES)
addIcons(ICONS)
export const MORE_PLACES = Object.keys(PLACES)
export const MORE_ANIMALS = Object.keys(SPECIES)
export const MORE_ICONS = Object.keys(ICONS)
