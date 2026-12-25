// Places of the game-like app engine (genre-app): 13 scene backdrops (400x260, ground at y=230) layered in the
// chapter colour, a house with a resident in the window, and the chest. Calm and night looks drop clouds and
// rainbows; night darkens the sky.
import { mix, shade, tint } from './genre-app-look.js'
import { picInSvg } from './genre-app-art-items.js'

let uid = 0
const nid = (p) => p + (++uid)

function grad(id, a, b) {
  return '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient></defs><rect width="400" height="260" fill="url(#' + id + ')"/>'
}
const sun = (x, y, r, c) => '<circle cx="' + x + '" cy="' + y + '" r="' + r * 1.8 + '" fill="' + c + '" opacity=".25" class="ga-glow"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'
const hill = (y, c, a) => '<path d="M0 ' + y + 'Q' + (100 + a) + ' ' + (y - 34) + ' 210 ' + (y - 6) + 'T400 ' + (y - 10) + 'V260H0Z" fill="' + c + '"/>'
const tree = (x, y, s, c) => '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-4" y="-6" width="8" height="30" rx="4" fill="#b8743f"/><circle cx="0" cy="-22" r="22" fill="' + c + '"/><circle cx="-14" cy="-10" r="14" fill="' + c + '"/><circle cx="14" cy="-10" r="14" fill="' + c + '"/><circle cx="-6" cy="-28" r="7" fill="#fff" opacity=".22"/></g>'
const pine = (x, y, s, c) => '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-3" y="-4" width="6" height="12" rx="2" fill="#8d6e63"/><path d="M0 -58 L22 -20 H-22Z M0 -42 L26 -2 H-26Z" fill="' + c + '" stroke="' + c + '" stroke-width="5" stroke-linejoin="round"/></g>'
const balloon = (x, y, c) => '<g class="ga-float"><path d="M' + x + ' ' + (y + 16) + 'q-4 14 2 30" stroke="#6b5e78" stroke-width="1.2" fill="none"/><ellipse cx="' + x + '" cy="' + y + '" rx="11" ry="14" fill="' + c + '"/><ellipse cx="' + (x - 4) + '" cy="' + (y - 5) + '" rx="3" ry="5" fill="#fff" opacity=".45"/></g>'
const tinyHouse = (x, y, s, wall, roof) => '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')"><rect x="-16" y="-22" width="32" height="26" rx="4" fill="' + wall + '"/><path d="M-21 -20 L0 -40 L21 -20Z" fill="' + roof + '" stroke="' + roof + '" stroke-width="4" stroke-linejoin="round"/><rect x="-6" y="-14" width="12" height="10" rx="3" fill="#fff8e6"/></g>'
function garland(x1, x2, y, cols) {
  let out = '<path d="M' + x1 + ' ' + y + 'Q' + (x1 + x2) / 2 + ' ' + (y + 22) + ' ' + x2 + ' ' + y + '" stroke="#6b5e78" stroke-width="1.5" fill="none"/>'
  for (let i = 1; i < 9; i++) { const t = i / 9, x = x1 + (x2 - x1) * t, yy = y + 11 * 4 * t * (1 - t) + 1; out += '<path d="M' + (x - 7) + ' ' + yy + 'h14l-7 14Z" fill="' + cols[i % cols.length] + '"/>' }
  return out
}
function horns(x, y, w, c) {
  let d = ''
  for (let i = x; i < x + w; i += 28) d += 'M' + (i + 4) + ' ' + y + 'q0-10 10-10t10 10M' + (i + 9) + ' ' + y + 'q0-5 5-5t5 5'
  return '<path d="' + d + '" stroke="' + c + '" stroke-width="3" fill="none" stroke-linecap="round"/>'
}
const item = (id, x, y, size) => picInSvg(id, x, y, size)

const SCENES = {
  street(p, id, k) {
    return grad(id, k.sky, '#fff4e4') + k.sun(330, 54, 22) + k.cloud(80, 50, 1) + k.cloud(230, 36, 0.7) + hill(176, mix(p.base, '#b8e6c9', 0.55), 30) +
      tinyHouse(52, 182, 1.1, '#ffe3ec', '#f28da8') + tinyHouse(108, 176, 0.85, '#fff1b3', '#f2b35c') + tinyHouse(296, 180, 1.05, '#dcd3f7', '#9b87e0') + tinyHouse(352, 184, 0.8, '#cfe7fb', '#6fa8e0') +
      tree(200, 190, 0.85, '#9ad8b0') + '<rect y="204" width="400" height="56" fill="' + mix(p.base, '#e9dcc7', 0.6) + '"/><path d="M0 214H400" stroke="#fff" stroke-width="3" stroke-dasharray="18 14" opacity=".8"/>'
  },
  forest(p, id, k) {
    const g = mix(p.base, '#8fd3a8', 0.6)
    return grad(id, k.sky, '#fff7e8') + k.sun(70, 50, 18) + k.cloud(260, 44, 0.8) + hill(166, tint(g, 0.25), 20) + pine(32, 196, 1.2, shade(g, 0.18)) + pine(84, 200, 0.9, shade(g, 0.1)) +
      pine(310, 194, 1.25, shade(g, 0.22)) + pine(366, 202, 0.95, shade(g, 0.08)) + hill(212, g, -20) + tree(214, 204, 0.7, tint(g, 0.1)) +
      '<rect x="150" y="150" width="96" height="10" rx="5" fill="#c98b5a"/><rect x="156" y="160" width="6" height="40" fill="#a1887f"/><rect x="234" y="160" width="6" height="40" fill="#a1887f"/><rect x="170" y="130" width="56" height="20" rx="6" fill="#fff"/><path d="M180 140h36" stroke="' + shade(p.base, 0.4) + '" stroke-width="3" stroke-linecap="round"/>'
  },
  night(p, id) {
    let stars = ''
    for (let i = 0; i < 22; i++) stars += '<circle cx="' + ((i * 71) % 400) + '" cy="' + (12 + ((i * 37) % 120)) + '" r="' + (1 + (i % 3) * 0.6) + '" fill="#fff" opacity=".85" class="ga-twinkle" style="animation-delay:' + (i % 5) * 0.4 + 's"/>'
    let lights = ''
    for (let i = 0; i < 11; i++) lights += '<circle cx="' + (20 + i * 36) + '" cy="' + (104 + Math.sin((i / 10) * Math.PI) * 20) + '" r="5" fill="' + ['#ffd166', '#ff8fab', '#9be3b8', '#a5c8ff'][i % 4] + '" class="ga-twinkle" style="animation-delay:' + i * 0.2 + 's"/>'
    return grad(id, '#3f3d7d', '#a99bd8') + stars + '<circle cx="320" cy="52" r="20" fill="#fff3c4"/><path d="M0 98 Q200 148 400 98" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/>' + lights +
      hill(186, mix(p.base, '#6f6aa8', 0.7), 30) + tinyHouse(80, 214, 1.1, '#5e5a9a', '#45417e') + tinyHouse(320, 216, 1, '#5e5a9a', '#45417e') + hill(222, mix(p.base, '#4f4a8a', 0.7), -30)
  },
  room(p, id, k) {
    const wall = mix(p.base, '#fff1e0', 0.5)
    return grad(id, wall, tint(wall, 0.4)) + '<rect x="238" y="30" width="116" height="100" rx="12" fill="' + k.sky + '"/>' + k.cloud(292, 84, 0.6) + '<rect x="238" y="30" width="116" height="100" rx="12" fill="none" stroke="#fff" stroke-width="8"/><path d="M296 30V130M238 80H354" stroke="#fff" stroke-width="5"/>' +
      '<rect x="40" y="76" width="130" height="8" rx="4" fill="' + shade(wall, 0.25) + '"/><rect x="52" y="48" width="12" height="28" rx="3" fill="#f28da8"/><rect x="66" y="52" width="12" height="24" rx="3" fill="#9b87e0"/><rect x="80" y="44" width="12" height="32" rx="3" fill="#6fcf97"/>' + item('globe', 118, 38, 40) +
      '<rect x="40" y="128" width="130" height="8" rx="4" fill="' + shade(wall, 0.25) + '"/>' + item('teddy', 60, 92, 36) + item('ball', 112, 100, 28) +
      '<rect x="0" y="196" width="400" height="64" fill="' + shade(wall, 0.14) + '"/><ellipse cx="200" cy="230" rx="140" ry="20" fill="' + tint(p.base, 0.15) + '"/>'
  },
  park(p, id, k) {
    const g = mix(p.base, '#a8e0b5', 0.55)
    return grad(id, k.sky, '#fff6ec') + k.sun(300, 60, 20) + k.cloud(90, 46, 0.9) + hill(178, tint(g, 0.2), 30) + tree(44, 200, 1.3, shade(g, 0.12)) + tree(356, 202, 1.15, shade(g, 0.18)) +
      '<rect x="300" y="118" width="5" height="90" fill="#6b5e78"/><circle cx="302" cy="116" r="9" fill="#fff1b3"/>' + balloon(150, 96, '#ff8fab') + balloon(176, 104, '#a5c8ff') +
      '<rect x="88" y="190" width="80" height="8" rx="4" fill="#c98b5a"/><rect x="88" y="176" width="80" height="6" rx="3" fill="#c98b5a"/><rect x="96" y="198" width="5" height="16" fill="#8a7180"/><rect x="156" y="198" width="5" height="16" fill="#8a7180"/>' +
      '<rect y="210" width="400" height="50" fill="' + shade(g, 0.05) + '"/><path d="M120 260Q200 214 280 260" fill="#fff" opacity=".45"/>'
  },
  school(p, id, k) {
    let win = ''
    for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) if (!(r === 1 && c === 2)) win += '<rect x="' + (98 + c * 44) + '" y="' + (94 + r * 44) + '" width="28" height="28" rx="4" fill="#fff"/>'
    return grad(id, k.sky, tint(p.base, 0.3)) + k.sun(60, 50, 18) + k.cloud(300, 40, 1) + hill(178, tint(p.deep, 0.5), 20) +
      '<rect x="84" y="72" width="232" height="128" rx="8" fill="#fff4ea"/><path d="M74 76L200 36L326 76Z" fill="' + p.deep + '"/><circle cx="200" cy="60" r="10" fill="#fff"/><path d="M200 54v6l4 3" stroke="#3b2f4a" stroke-width="2" fill="none"/>' + win +
      '<rect x="184" y="148" width="32" height="52" rx="6" fill="' + shade(p.deep, 0.15) + '"/>' + garland(84, 316, 78, ['#f29bb5', '#ffd166', '#7fd0ad', '#a998e4']) + tree(40, 190, 1.1, '#7fd0ad') + tree(362, 192, 1.2, '#86d6b4') +
      '<rect y="200" width="400" height="60" fill="' + tint(p.deep, 0.35) + '"/><path d="M150 260L180 200H220L250 260Z" fill="#fff" opacity=".6"/>'
  },
  hall(p, id) {
    const wall = mix(p.base, '#f4efe6', 0.55)
    let rows = ''
    for (let r = 0; r < 2; r++) rows += '<rect x="' + (20 - r * 10) + '" y="' + (196 + r * 24) + '" width="' + (360 + r * 20) + '" height="14" rx="5" fill="' + shade(wall, 0.3 + r * 0.06) + '"/>'
    return grad(id, wall, tint(wall, 0.3)) + '<rect x="92" y="34" width="216" height="118" rx="8" fill="#2f4a46"/><rect x="92" y="34" width="216" height="118" rx="8" fill="none" stroke="#c98b5a" stroke-width="7"/>' +
      '<path d="M130 70h70M130 88h110M130 106h56" stroke="#e8f1ec" stroke-width="3" stroke-linecap="round" opacity=".85"/><circle cx="262" cy="98" r="26" fill="none" stroke="#e8f1ec" stroke-width="2.6" opacity=".8"/><path d="M262 72v52M236 98h52" stroke="#e8f1ec" stroke-width="2" opacity=".6"/>' +
      '<rect x="30" y="40" width="40" height="120" rx="6" fill="' + tint(p.base, 0.4) + '"/><rect x="330" y="40" width="40" height="120" rx="6" fill="' + tint(p.base, 0.4) + '"/><rect x="0" y="178" width="400" height="82" fill="' + shade(wall, 0.1) + '"/>' + rows +
      '<rect x="150" y="160" width="100" height="18" rx="4" fill="#c98b5a"/>' + item('book', 168, 140, 26) + item('microscope', 212, 132, 32)
  },
  study(p, id) {
    const books = ['#f29bb5', '#86bdea', '#7fd0ad', '#ffd166', '#a998e4', '#f5a877'].map((c, i) => '<rect x="' + (262 + i * 16) + '" y="' + (62 - (i % 3) * 4) + '" width="12" height="' + (40 + (i % 3) * 4) + '" rx="2" fill="' + c + '"/>').join('')
    return grad(id, shade(p.base, 0.06), p.base) + '<rect x="40" y="30" width="110" height="90" rx="10" fill="#2f3b66"/><circle cx="120" cy="54" r="12" fill="#fff1b3"/><circle cx="70" cy="50" r="2" fill="#fff"/><circle cx="92" cy="86" r="1.5" fill="#fff"/><circle cx="58" cy="96" r="1.5" fill="#fff"/>' +
      '<rect x="34" y="24" width="122" height="102" rx="14" fill="none" stroke="#fff" stroke-width="8"/><rect x="250" y="102" width="116" height="8" rx="4" fill="#c98b5a"/>' + books +
      '<rect y="182" width="400" height="78" fill="' + tint(p.deep, 0.25) + '"/><rect x="100" y="168" width="200" height="12" rx="6" fill="#c98b5a"/><rect x="112" y="180" width="8" height="40" fill="#a1887f"/><rect x="280" y="180" width="8" height="40" fill="#a1887f"/>' + item('book', 140, 132, 38) + item('layers', 196, 140, 30) +
      '<path d="M252 168l10-40h14" stroke="#6b5e78" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M268 120h24l-6 14h-12Z" fill="#ffd166"/><path d="M264 134l-22 34h76l-22-34Z" fill="#fff6c9" opacity=".45"/>'
  },
  yurt(p, id) {
    const lid = id + 'l'
    let poles = ''
    for (let a = -70; a <= 70; a += 20) poles += '<path d="M200 -10L' + (200 + a * 4.2) + ' 70" stroke="' + shade(p.deep, 0.2) + '" stroke-width="5" opacity=".55"/>'
    return grad(id, p.light, p.base) + '<defs><pattern id="' + lid + '" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 0L22 22M22 0L0 22" stroke="' + shade(p.deep, 0.1) + '" stroke-width="2" opacity=".35"/></pattern></defs><rect y="70" width="400" height="130" fill="url(#' + lid + ')"/>' +
      '<path d="M0 0H400V70Q200 92 0 70Z" fill="' + shade(p.base, 0.06) + '"/>' + poles + '<circle cx="200" cy="-6" r="44" fill="#fff8e6"/><circle cx="200" cy="-6" r="44" fill="none" stroke="#c98b5a" stroke-width="7"/><path d="M160 -6H240M200 -50V38M172 -34L228 22M228 -34L172 22" stroke="#c98b5a" stroke-width="4"/>' +
      '<path d="M176 34L120 230H280L224 34Z" fill="#fff" opacity=".24"/><rect y="196" width="400" height="64" fill="' + shade(p.deep, 0.05) + '"/><rect x="30" y="206" width="340" height="48" rx="10" fill="' + p.deep + '"/>' + horns(44, 236, 320, '#fff8e6') + item('cradle', 290, 140, 76)
  },
  yard(p, id, k) {
    return grad(id, '#fffdf3', p.base) + k.sun(320, 54, 24) + k.cloud(60, 50, 1.1) + k.cloud(200, 34, 0.8) + hill(170, tint(p.deep, 0.45), 40) +
      '<rect x="30" y="120" width="86" height="64" rx="6" fill="#fff"/><path d="M22 124L73 88L124 124Z" fill="#86bdea"/><rect x="62" y="146" width="22" height="38" rx="4" fill="#f5a877"/><rect x="38" y="134" width="18" height="16" rx="3" fill="#cfe7fb"/><rect x="92" y="134" width="18" height="16" rx="3" fill="#cfe7fb"/>' +
      tree(350, 168, 1.3, '#7fd0ad') + hill(214, tint(p.deep, 0.2), -30) + [10, 40, 130, 160, 190, 300, 330, 360, 390].map((x) => '<rect x="' + x + '" y="164" width="8" height="26" rx="3" fill="#fff" opacity=".85"/>').join('') +
      '<path d="M0 172h400" stroke="#fff" stroke-width="3" opacity=".7"/><ellipse cx="200" cy="238" rx="130" ry="14" fill="#fff" opacity=".5"/>'
  },
  kindergarten(p, id, k) {
    const pics = [['#f29bb5', 40], ['#86bdea', 92], ['#ffd166', 300]].map((d) => '<g transform="rotate(' + ((d[1] % 7) - 3) + ' ' + d[1] + ' 60)"><rect x="' + d[1] + '" y="40" width="44" height="36" rx="3" fill="#fff"/><circle cx="' + (d[1] + 14) + '" cy="54" r="7" fill="' + d[0] + '"/><path d="M' + (d[1] + 6) + ' 70q16-12 32 0" stroke="#7fd0ad" stroke-width="3" fill="none"/></g>').join('')
    return grad(id, p.light, p.base) + '<rect x="150" y="30" width="100" height="90" rx="12" fill="' + k.sky + '"/><path d="M200 30v90M150 75h100" stroke="#fff" stroke-width="6"/>' + k.cloud(176, 58, 0.6) + '<rect x="146" y="26" width="108" height="98" rx="14" fill="none" stroke="#fff" stroke-width="8"/>' +
      pics + '<rect x="290" y="120" width="96" height="10" rx="5" fill="#c98b5a"/>' + item('blocks', 298, 78, 44) + item('ball', 344, 88, 32) +
      '<rect y="196" width="400" height="64" fill="' + tint(p.deep, 0.25) + '"/><ellipse cx="200" cy="232" rx="150" ry="22" fill="' + p.deep + '"/><ellipse cx="200" cy="232" rx="118" ry="15" fill="' + tint(p.deep, 0.35) + '"/>' +
      '<rect x="34" y="168" width="70" height="8" rx="4" fill="#f5a877"/><rect x="42" y="176" width="6" height="30" rx="3" fill="#f5a877"/><rect x="90" y="176" width="6" height="30" rx="3" fill="#f5a877"/>' + item('pencils', 48, 130, 38)
  },
  stage(p, id) {
    return grad(id, '#ffe3d1', p.base) + sun(300, 120, 34, '#fff1b3') + '<path d="M0 170L60 110L96 140L150 80L210 150L260 104L320 160L370 118L400 140V200H0Z" fill="' + tint(p.deep, 0.35) + '"/><path d="M150 80L166 98L150 96L136 100ZM260 104L272 118L258 116L248 118Z" fill="#fff"/>' +
      hill(204, tint(p.deep, 0.15), 10) + '<path d="M60 206V96Q200 40 340 96V206" stroke="#fff" stroke-width="10" fill="none" opacity=".9"/>' + garland(70, 330, 100, ['#e0645f', '#fff', '#ffd166']) +
      balloon(52, 110, '#e0645f') + balloon(348, 104, '#ffd166') + balloon(366, 122, '#fff') + '<rect y="206" width="400" height="54" fill="' + shade(p.deep, 0.05) + '"/><rect y="206" width="400" height="8" fill="' + shade(p.deep, 0.2) + '"/>'
  },
  meadow(p, id, k) {
    const flowers = [30, 70, 120, 290, 340, 380].map((x, i) => '<circle cx="' + x + '" cy="' + (232 + (i % 3) * 8) + '" r="4" fill="' + ['#ff8fab', '#ffd166', '#fff'][i % 3] + '"/>').join('')
    return grad(id, k.sky, tint(p.base, 0.4)) + k.sun(320, 60, 22) + k.cloud(70, 56, 1) + k.cloud(210, 40, 0.7) + hill(168, tint(p.deep, 0.45), 30) + tree(58, 188, 1.2, '#7fd0ad') + tree(342, 192, 0.9, '#8fd6b4') +
      hill(206, tint(p.deep, 0.2), -20) + item('kite', 240, 70, 40) + flowers
  },
}
export const PLACE_IDS = Object.keys(SCENES)

function kit(look, p) {
  const soft = look === 'calm' || look === 'night'
  return {
    sky: look === 'night' ? '#4b4a8f' : look === 'calm' ? mix(p.base, '#dfe8ee', 0.6) : mix(p.base, '#cfe9ff', 0.55),
    cloud: (x, y, s) => (soft ? '' : '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')" fill="#fff" opacity=".92"><g class="ga-cloud"><circle cx="0" cy="0" r="12"/><circle cx="14" cy="-6" r="15"/><circle cx="30" cy="0" r="11"/><rect x="-6" y="0" width="42" height="10" rx="5"/></g></g>'),
    sun: (x, y, r) => (look === 'night' ? '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#fff3c4"/>' : sun(x, y, r, look === 'calm' ? '#f3dc9a' : '#ffd166')),
  }
}
/** Scene SVG of a place in a chapter fill colour (hex). */
export function sceneSvg(place, fill, look, cls) {
  const draw = SCENES[place] || SCENES.meadow
  const p = { base: fill, deep: shade(fill, 0.22), light: tint(fill, 0.5) }
  const id = nid('gs')
  const night = look === 'night' && place !== 'night' ? '<rect width="400" height="260" fill="#14112a" opacity=".38"/>' : ''
  // is-mid: a thin strip shows the middle of the place (table, wall, houses) rather than the floor
  const fit = cls && /\bis-mid\b/.test(cls) ? 'xMidYMid slice' : 'xMidYMax slice'
  return '<svg class="ga-scene' + (cls ? ' ' + cls : '') + '" viewBox="0 0 400 260" preserveAspectRatio="' + fit + '" aria-hidden="true">' + draw(p, id, kit(look, p)) + night + '</svg>'
}

/** House with a resident in the round window (sort and the homes home screen). */
export function houseSvg(o) {
  const wall = o.wall || '#cfe7fb', roof = o.roof || shade(wall, 0.25), clip = nid('hw')
  const who = o.who ? '<svg x="12" y="72" width="80" height="86" viewBox="0 0 120 130"><g class="ga-peek">' + o.who + '</g></svg>' : ''
  return '<svg class="ga-house" viewBox="0 0 160 186" aria-hidden="true"><ellipse cx="80" cy="179" rx="70" ry="7" fill="#33294a" opacity=".1"/>' +
    '<rect x="106" y="22" width="18" height="40" rx="4" fill="' + shade(roof, 0.2) + '"/><rect x="22" y="72" width="116" height="104" rx="16" fill="' + wall + '"/><rect x="22" y="150" width="116" height="26" rx="10" fill="' + shade(wall, 0.08) + '"/>' +
    '<path d="M14 80 L80 22 L146 80Z" fill="' + roof + '" stroke="' + roof + '" stroke-width="16" stroke-linejoin="round"/>' +
    '<defs><clipPath id="' + clip + '"><circle cx="52" cy="114" r="24"/></clipPath></defs><circle cx="52" cy="114" r="24" fill="' + (o.lit ? '#ffe58a' : '#fff8e6') + '"/><g clip-path="url(#' + clip + ')">' + who + '</g>' +
    '<circle cx="52" cy="114" r="24" fill="none" stroke="#fff" stroke-width="6"/><rect x="92" y="114" width="30" height="62" rx="15" fill="' + shade(wall, 0.3) + '"/><circle cx="116" cy="146" r="2.8" fill="#ffd166"/>' +
    '<circle cx="30" cy="172" r="5" fill="#ff8fab"/><circle cx="40" cy="175" r="4" fill="#ffd166"/><circle cx="130" cy="174" r="4.5" fill="#9be3b8"/>' +
    (o.label ? '<rect x="52" y="38" width="56" height="30" rx="10" fill="#fff"/><text x="80" y="60" text-anchor="middle" class="ga-house-label" fill="' + shade(roof, 0.35) + '">' + esc(o.label) + '</text>' : '') + '</svg>'
}

/** Chest; the lid opens with the is-open class. */
export function chestSvg() {
  return '<svg class="ga-chest" viewBox="0 0 160 140" aria-hidden="true"><ellipse cx="80" cy="132" rx="62" ry="7" fill="#33294a" opacity=".12"/>' +
    '<rect x="22" y="62" width="116" height="66" rx="12" fill="#d9894a"/><rect x="22" y="62" width="116" height="14" fill="#c4743a"/><rect x="36" y="62" width="10" height="66" fill="#ffd166"/><rect x="114" y="62" width="10" height="66" fill="#ffd166"/>' +
    '<path d="M52 100q28 18 56 0" stroke="#c4743a" stroke-width="4" fill="none" opacity=".6"/><g class="ga-lid"><path d="M22 66 V50 C22 26 138 26 138 50 V66Z" fill="#e9a05e"/><rect x="36" y="32" width="10" height="34" fill="#ffd166"/><rect x="114" y="32" width="10" height="34" fill="#ffd166"/></g>' +
    '<rect x="68" y="58" width="24" height="26" rx="6" fill="#ffd166"/><circle cx="80" cy="69" r="4" fill="#9a5a26"/></svg>'
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
}

/** Drawing helpers for extra places (genre-app-art-more.js). */
export const PLACE_KIT = { grad, sun, hill, tree, pine, balloon, tinyHouse, garland, item, mix, shade, tint }
/** Add scenes { id: draw(p, id, k) }; known ids are kept. */
export function addPlaces(more) {
  Object.keys(more).forEach((k) => { if (!SCENES[k] && typeof more[k] === 'function') { SCENES[k] = more[k]; PLACE_IDS.push(k) } })
}
