// People of the game-like app engine (genre-app) as SVG strings: one head and one face in every age from a
// baby to a senior, so a hero stays recognisable while growing. Eight hair styles, seven outfits, ten roles,
// glasses, an item in the hand and seven moods. viewBox 120x200, feet on y=194.
import { shade, tint, mix } from './genre-app-look.js'
import { picInSvg } from './genre-app-art-items.js'

const INK = '#2b2233'
const MOUTH = '#8a2d45'
const CX = 60
const GROUND = 194
const PANTS = '#3f3a55'
const JEANS = '#4b5f8f'

function lerp(pts, x) {
  if (x <= pts[0][0]) return pts[0][1]
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0) }
  }
  return pts[pts.length - 1][1]
}
/** Body geometry for an age (stylised growth: the head stays the same, the body grows). */
export function geo(age) {
  const a = Math.max(0, Math.min(90, Number(age) || 0))
  // teens grow fast here on purpose: 15, 17 and 20 must read as three heights side by side (review 11.12.2026)
  const H = lerp([[0, 64], [2, 86], [6, 106], [10, 122], [13, 132], [15, 142], [17, 155], [20, 167], [30, 169], [70, 162]], a)
  const r = lerp([[0, 21.5], [3, 21], [8, 20], [14, 19.5], [30, 19]], a)
  const cy = GROUND - H + r
  const sh = cy + r + 3
  const legs = (GROUND - sh) * lerp([[1, 0.3], [3, 0.36], [8, 0.43], [14, 0.47], [30, 0.48]], a)
  return { age: a, H, r, cy, sh, hip: GROUND - legs, legs, w: lerp([[1, 13], [4, 14], [10, 15.5], [13, 15.9], [15, 16.6], [17, 18.1], [20, 19.6], [30, 20.2], [60, 21]], a), baby: a < 1 }
}

// ---------- head ----------

function hairCap(cy, r) {
  return 'M' + (CX - r - 1) + ' ' + (cy + 3) + 'Q' + (CX - r - 3) + ' ' + (cy - r - 5) + ' ' + CX + ' ' + (cy - r - 3) + 'Q' + (CX + r + 3) + ' ' + (cy - r - 5) + ' ' + (CX + r + 1) + ' ' + (cy + 3) +
    'Q' + (CX + r - 3) + ' ' + (cy - r * 0.5) + ' ' + (CX + r * 0.15) + ' ' + (cy - r * 0.6) + 'Q' + (CX - r * 0.45) + ' ' + (cy - r * 0.4) + ' ' + (CX - r - 1) + ' ' + (cy + 3) + 'Z'
}
function hairBack(p, g) {
  const { r, cy } = g
  if (p.hair === 'long') return '<path d="M' + (CX - r - 5) + ' ' + (cy - 2) + 'Q' + (CX - r - 7) + ' ' + (cy + r * 1.9) + ' ' + (CX - r + 2) + ' ' + (cy + r * 2.1) + 'H' + (CX + r - 2) + 'Q' + (CX + r + 7) + ' ' + (cy + r * 1.9) + ' ' + (CX + r + 5) + ' ' + (cy - 2) + 'Z" fill="' + p.hc + '"/>'
  if (p.hair === 'ponytail') return '<ellipse cx="' + (CX + r + 5) + '" cy="' + (cy + 8) + '" rx="7" ry="16" fill="' + p.hc + '" transform="rotate(-16 ' + (CX + r) + ' ' + cy + ')"/>'
  if (p.hair === 'braids') return [-1, 1].map((s) => [0, 9, 18, 26].map((d) => '<circle cx="' + (CX + s * (r + 2)) + '" cy="' + (cy + 8 + d) + '" r="' + (5.4 - d / 9) + '" fill="' + p.hc + '"/>').join('') + '<circle cx="' + (CX + s * (r + 2)) + '" cy="' + (cy + 37) + '" r="2.6" fill="#f29bb5"/>').join('')
  return ''
}
function hairFront(p, g) {
  const { r, cy } = g
  if (p.hair === 'none') return ''
  if (p.hair === 'tuft') return '<path d="M' + (CX - 2) + ' ' + (cy - r + 1) + 'q-2 -10 7 -10q-6 3 -1 9z" fill="' + p.hc + '"/>'
  if (p.hair === 'curly') return [-1, -0.62, -0.22, 0.22, 0.62, 1].map((k) => '<circle cx="' + (CX + k * r * 0.92) + '" cy="' + (cy - r * 0.6 - (1 - Math.abs(k)) * 6) + '" r="' + r * 0.36 + '" fill="' + p.hc + '"/>').join('')
  const bun = p.hair === 'bun' ? '<circle cx="' + (CX + 1) + '" cy="' + (cy - r - 5) + '" r="' + r * 0.44 + '" fill="' + p.hc + '"/>' : ''
  return bun + '<path d="' + hairCap(cy, r) + '" fill="' + p.hc + '"/><path d="M' + (CX - r * 0.5) + ' ' + (cy - r * 0.86) + 'q' + r * 0.3 + ' -' + r * 0.14 + ' ' + r * 0.6 + ' -' + r * 0.1 + '" stroke="#fff" stroke-opacity=".22" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
}
function eyes(mood, g) {
  const { r, cy } = g
  const y = cy + r * 0.1, dx = r * 0.38
  // open kit (open-people.js, 13.12): a hit closes the eyes tight
  if (mood === 'hurt') return [-1, 1].map((s) => { const x = CX + s * dx; return '<path d="M' + (x - s * 4) + ' ' + (y - 4) + 'L' + (x + s * 3) + ' ' + y + 'L' + (x - s * 4) + ' ' + (y + 4) + '" stroke="' + INK + '" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' }).join('')
  if (mood === 'happy' || mood === 'party') return [-1, 1].map((s) => { const x = CX + s * dx; return '<path d="M' + (x - 4) + ' ' + (y + 1) + 'Q' + x + ' ' + (y - 4.5) + ' ' + (x + 4) + ' ' + (y + 1) + '" stroke="' + INK + '" stroke-width="2.6" fill="none" stroke-linecap="round"/>' }).join('')
  const ry = mood === 'wow' ? 5 : mood === 'sad' ? 3.4 : 4.1, up = mood === 'think' ? -1.8 : 0
  return '<g class="ga-blink">' + [-1, 1].map((s) => { const x = CX + s * dx; return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + ry * 0.78 + '" ry="' + ry + '" fill="' + INK + '"/><circle cx="' + (x + 1) + '" cy="' + (y - 1.4 + up) + '" r="1.3" fill="#fff"/>' }).join('') + '</g>'
}
function brows(mood, g, hc) {
  const { r, cy } = g
  const y = cy - r * 0.26 - (mood === 'wow' ? 3 : 0)
  return [-1, 1].map((s) => {
    const x = CX + s * r * 0.38, tilt = mood === 'sad' ? s * 2.4 : mood === 'angry' ? -s * 2.8 : 0, lift = mood === 'think' && s > 0 ? 3 : 0
    return '<path d="M' + (x - 3.6) + ' ' + (y - lift - tilt) + 'Q' + x + ' ' + (y - 2.2 - lift) + ' ' + (x + 3.6) + ' ' + (y - lift + tilt) + '" stroke="' + shade(hc, 0.1) + '" stroke-width="2" fill="none" stroke-linecap="round" opacity=".9"/>'
  }).join('')
}
function mouth(mood, g) {
  const y = g.cy + g.r * 0.48
  const line = (d) => '<path d="' + d + '" stroke="' + INK + '" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
  if (mood === 'talk') return '<ellipse class="ga-mouthmove" cx="' + CX + '" cy="' + (y + 1) + '" rx="3.8" ry="2.8" fill="' + MOUTH + '"/>'
  if (mood === 'happy' || mood === 'party') return '<path d="M' + (CX - 6.5) + ' ' + (y - 1) + 'Q' + CX + ' ' + (y + 10) + ' ' + (CX + 6.5) + ' ' + (y - 1) + 'Z" fill="' + MOUTH + '"/><path d="M' + (CX - 3) + ' ' + (y + 4.2) + 'Q' + CX + ' ' + (y + 2) + ' ' + (CX + 3) + ' ' + (y + 4.2) + 'Q' + CX + ' ' + (y + 6.6) + ' ' + (CX - 3) + ' ' + (y + 4.2) + 'Z" fill="#ff8a9e"/>'
  if (mood === 'wow') return '<ellipse cx="' + CX + '" cy="' + (y + 1) + '" rx="2.8" ry="3.6" fill="' + MOUTH + '"/>'
  if (mood === 'sad' || mood === 'hurt' || mood === 'angry') return line('M' + (CX - 4.5) + ' ' + (y + 3) + 'Q' + CX + ' ' + (y - 1.5) + ' ' + (CX + 4.5) + ' ' + (y + 3))
  if (mood === 'think') return line('M' + (CX - 3) + ' ' + (y + 1.5) + 'L' + (CX + 4) + ' ' + y)
  return line('M' + (CX - 4.5) + ' ' + y + 'Q' + CX + ' ' + (y + 4.5) + ' ' + (CX + 4.5) + ' ' + y)
}
function headSvg(p, g, mood) {
  const { r, cy } = g
  const blush = mood === 'happy' || mood === 'party' ? 0.72 : 0.42
  const glasses = p.glasses ? [-1, 1].map((s) => '<circle cx="' + (CX + s * r * 0.38) + '" cy="' + (cy + r * 0.1) + '" r="' + r * 0.27 + '" fill="#fff" fill-opacity=".2" stroke="' + INK + '" stroke-width="1.6"/>').join('') + '<path d="M' + (CX - r * 0.11) + ' ' + (cy + r * 0.08) + 'h' + r * 0.22 + '" stroke="' + INK + '" stroke-width="1.6"/>' : ''
  return hairBack(p, g) + '<circle cx="' + (CX - r) + '" cy="' + (cy + 3) + '" r="4.6" fill="' + shade(p.skin, 0.05) + '"/><circle cx="' + (CX + r) + '" cy="' + (cy + 3) + '" r="4.6" fill="' + shade(p.skin, 0.05) + '"/>' +
    '<circle cx="' + CX + '" cy="' + cy + '" r="' + r + '" fill="' + p.skin + '"/>' + (p.turn ? '<g transform="translate(' + r * 0.24 * p.turn + ' 0)">' : '') +
    [-1, 1].map((s) => '<ellipse cx="' + (CX + s * r * 0.64) + '" cy="' + (cy + r * 0.4) + '" rx="3.8" ry="2.3" fill="#ff7f9c" opacity="' + blush + '"/>').join('') +
    (p.mask || '') + eyes(mood, g) + brows(mood, g, p.hc) + mouth(mood, g) + (p.turn ? glasses + '</g>' : '') + hairFront(p, g) + (p.turn ? '' : glasses) + hatSvg(p, g)
}
function hatSvg(p, g) {
  const { r, cy } = g, top = cy - r
  if (p.role === 'graduate') return '<path d="M' + (CX - 24) + ' ' + (top + 2) + 'L' + CX + ' ' + (top - 8) + 'L' + (CX + 24) + ' ' + (top + 2) + 'L' + CX + ' ' + (top + 11) + 'Z" fill="#2f2a48"/><rect x="' + (CX - 12) + '" y="' + (top + 3) + '" width="24" height="8" rx="2" fill="#2f2a48"/><path d="M' + (CX + 16) + ' ' + (top + 1) + 'v12" stroke="#ffc83d" stroke-width="2"/><circle cx="' + (CX + 16) + '" cy="' + (top + 14) + '" r="2.4" fill="#ffc83d"/>'
  if (p.role === 'chef') return '<rect x="' + (CX - 13) + '" y="' + (top - 8) + '" width="26" height="12" rx="3" fill="#fff"/><circle cx="' + (CX - 8) + '" cy="' + (top - 12) + '" r="8" fill="#fff"/><circle cx="' + (CX + 8) + '" cy="' + (top - 12) + '" r="8" fill="#fff"/><circle cx="' + CX + '" cy="' + (top - 16) + '" r="9" fill="#fff"/>'
  if (p.role === 'postman' || p.hat === 'cap') return '<path d="M' + (CX - r + 1) + ' ' + (top + 9) + 'Q' + CX + ' ' + (top - 10) + ' ' + (CX + r - 1) + ' ' + (top + 9) + 'Z" fill="' + p.accent + '"/><path d="M' + (CX + r - 6) + ' ' + (top + 8) + 'q12 -1 15 4q-9 1 -16 0Z" fill="' + shade(p.accent, 0.3) + '"/>'
  if (p.role === 'artist') return '<ellipse cx="' + (CX - 3) + '" cy="' + (top + 2) + '" rx="' + (r + 3) + '" ry="7" fill="#e0645f"/><circle cx="' + (CX - 3) + '" cy="' + (top - 5) + '" r="2.4" fill="#e0645f"/>'
  if (p.role === 'scientist') return '<rect x="' + (CX - r * 0.8) + '" y="' + (top + 3) + '" width="' + r * 1.6 + '" height="7" rx="3.5" fill="#86bdea" opacity=".9"/>'
  if (p.role === 'athlete') return '<rect x="' + (CX - r) + '" y="' + (cy - r * 0.62) + '" width="' + r * 2 + '" height="5" rx="2.5" fill="' + p.accent + '"/>'
  return ''
}

// ---------- body ----------

// open kit poses: walkA, walkB swing, attack reaches forward (the side of +x)
export const ARM = { walkA: [[8, 0.8], [1, 0.95]], walkB: [[1, 0.95], [8, 0.8]], attack: [[5, 0.9], [26, -0.02]], angry: [[5, 1], [5, 1]], hurt: [[10, 0.3], [10, 0.3]], idle: [[5, 1], [5, 1]], talk: [[5, 1], [16, -0.2]], happy: [[5, 1], [14, -1.25]], party: [[13, -1.3], [13, -1.3]], sad: [[2, 1], [2, 1]], think: [[5, 1], [-24, -0.55]], wow: [[8, -0.6], [8, -0.6]] }
function arms(p, g, mood, sleeve) {
  const len = (g.hip - g.sh) * 1.05, y0 = g.sh + 5
  const pose = ARM[p.arms] || ARM[mood] || ARM.idle
  return [-1, 1].map((s, i) => {
    const [dx, k] = pose[i]
    const sx = CX + s * (g.w - 3)
    let x = CX + s * (g.w + dx), y = y0 + len * k
    const think = s > 0 && mood === 'think'
    if (think) { x = CX + 7; y = g.cy + g.r * 0.8 }
    let line = 'L' + x + ' ' + y
    if (!think && k < 0) {
      // a raised arm is shorter than the torso and bends at the elbow: a straight stick far above the head looked
      // longer than the body on teens and adults (check 11.12.2026)
      const vx = x - sx, vy = y - y0, d = Math.hypot(vx, vy), max = len * 0.8
      if (d > max) { x = sx + (vx * max) / d; y = y0 + (vy * max) / d }
      line = 'Q' + (sx + (x - sx) * 0.4 + s * 7).toFixed(1) + ' ' + (y0 + (y - y0) * 0.55).toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1)
    }
    return '<path d="M' + sx + ' ' + y0 + line + '" stroke="' + sleeve + '" stroke-width="' + (g.baby ? 7 : 8.5) + '" stroke-linecap="round" fill="none"/><circle cx="' + (+x).toFixed(1) + '" cy="' + (+y).toFixed(1) + '" r="4.4" fill="' + p.skin + '"/>'
  }).join('')
}
function legsSvg(p, g) {
  if (g.baby) return [-1, 1].map((s) => '<ellipse cx="' + (CX + s * 12) + '" cy="' + (GROUND - 4) + '" rx="8" ry="5.5" fill="' + p.skin + '"/>').join('')
  const pants = p.pants || (p.outfit === 'dress' ? p.skin : p.outfit === 'onesie' ? p.color : p.outfit === 'suit' ? shade(p.suit, 0.1) : p.outfit === 'jacket' ? JEANS : p.outfit === 'cardigan' ? '#6b6375' : PANTS)
  const lw = g.age < 4 ? 9 : 10.5
  if (p.step) return [-1, 1].map((s) => '<g transform="translate(' + s * -2.5 + ' ' + (s * p.step > 0 ? -3 : 0) + ') rotate(' + s * p.step * -17 + ' ' + (CX + s * 7) + ' ' + g.hip + ')"><rect x="' + (CX + s * 7 - lw / 2) + '" y="' + (g.hip - 4) + '" width="' + lw + '" height="' + (GROUND - g.hip + 1) + '" rx="' + lw / 2 + '" fill="' + pants + '"/><ellipse cx="' + (CX + s * 7 + 3) + '" cy="' + (GROUND - 1.5) + '" rx="8" ry="4.2" fill="#2f2a3f"/></g>').join('')
  return [-1, 1].map((s) => '<rect x="' + (CX + s * 7 - lw / 2) + '" y="' + (g.hip - 4) + '" width="' + lw + '" height="' + (GROUND - g.hip + 1) + '" rx="' + lw / 2 + '" fill="' + pants + '"/><ellipse cx="' + (CX + s * 8.5) + '" cy="' + (GROUND - 1.5) + '" rx="8" ry="4.2" fill="#2f2a3f"/>').join('')
}
function torso(y0, y1, a, b) {
  return 'M' + (CX - a + 7) + ' ' + y0 + 'H' + (CX + a - 7) + 'Q' + (CX + a) + ' ' + y0 + ' ' + (CX + a + 1) + ' ' + (y0 + 7) + 'L' + (CX + b) + ' ' + (y1 - 5) + 'Q' + (CX + b) + ' ' + y1 + ' ' + (CX + b - 5) + ' ' + y1 +
    'H' + (CX - b + 5) + 'Q' + (CX - b) + ' ' + y1 + ' ' + (CX - b) + ' ' + (y1 - 5) + 'L' + (CX - a - 1) + ' ' + (y0 + 7) + 'Q' + (CX - a) + ' ' + y0 + ' ' + (CX - a + 7) + ' ' + y0 + 'Z'
}
function outfitSvg(p, g) {
  const { sh, hip, w } = g
  const long = p.gown ? hip + g.legs * 0.88 : p.outfit === 'coat' || p.outfit === 'dress' || p.role === 'graduate' ? hip + g.legs * 0.42 : hip + 3
  const base = sleeveOf(p)
  let out = '<path d="' + torso(sh, long, w, p.outfit === 'dress' ? w + 9 : w + 1.5) + '" fill="' + base + '"/>'
  if (p.outfit === 'coat' || p.outfit === 'suit') {
    const inner = p.outfit === 'coat' ? p.color : '#fbfbfd'
    out += '<path d="M' + (CX - 7) + ' ' + sh + 'L' + CX + ' ' + (sh + 15) + 'L' + (CX + 7) + ' ' + sh + 'Z" fill="' + inner + '"/>' +
      '<path d="M' + (CX - 7) + ' ' + sh + 'L' + (CX - 1) + ' ' + (long - 2) + 'M' + (CX + 7) + ' ' + sh + 'L' + (CX + 1) + ' ' + (long - 2) + '" stroke="' + (p.outfit === 'coat' ? '#dfe3ec' : shade(p.suit, 0.25)) + '" stroke-width="2"/>'
    if (p.outfit === 'suit') out += '<path d="M' + (CX - 2) + ' ' + (sh + 4) + 'h4l1 10-3 3-3-3Z" fill="' + p.accent + '"/>'
    else out += '<rect x="' + (CX + 6) + '" y="' + (sh + 16) + '" width="9" height="7" rx="2" fill="#e8ebf1"/>'
  }
  // life-stage clothes (genre-app-run.js stageLook): an open jacket over a tee, a shirt with a collar, a cardigan
  if (p.outfit === 'jacket') out += '<path d="M' + (CX - 6) + ' ' + sh + 'H' + (CX + 6) + 'L' + (CX + 4) + ' ' + (long - 1) + 'H' + (CX - 4) + 'Z" fill="' + p.color + '"/>' +
    '<path d="M' + (CX - 6) + ' ' + sh + 'l-4 9 5 3M' + (CX + 6) + ' ' + sh + 'l4 9 -5 3" stroke="' + shade(base, 0.3) + '" stroke-width="2" fill="none" stroke-linejoin="round"/>' +
    '<rect x="' + (CX + w - 9) + '" y="' + (hip - 12) + '" width="6" height="2.4" rx="1" fill="' + shade(base, 0.3) + '"/>'
  if (p.outfit === 'shirt') out += '<path d="M' + (CX - 7) + ' ' + (sh - 1) + 'L' + (CX - 1) + ' ' + (sh + 6) + 'L' + (CX - 8) + ' ' + (sh + 7) + 'ZM' + (CX + 7) + ' ' + (sh - 1) + 'L' + (CX + 1) + ' ' + (sh + 6) + 'L' + (CX + 8) + ' ' + (sh + 7) + 'Z" fill="#fff"/>' +
    [8, 15, 22].map((d) => '<circle cx="' + CX + '" cy="' + (sh + d) + '" r="1.3" fill="' + shade(base, 0.35) + '"/>').join('') +
    '<rect x="' + (CX - w) + '" y="' + (hip - 1) + '" width="' + 2 * w + '" height="4" fill="#3a3348"/>'
  if (p.outfit === 'cardigan') out += '<path d="M' + (CX - 7) + ' ' + sh + 'L' + CX + ' ' + (sh + 14) + 'L' + (CX + 7) + ' ' + sh + 'Z" fill="#f4f1ea"/>' +
    '<path d="M' + CX + ' ' + (sh + 14) + 'V' + (long - 1) + '" stroke="' + shade(base, 0.25) + '" stroke-width="1.6"/>' + [18, 25, 32].map((d) => '<circle cx="' + (CX + 2.6) + '" cy="' + (sh + d) + '" r="1.5" fill="#f4f1ea"/>').join('') +
    '<rect x="' + (CX - w + 2) + '" y="' + (hip - 10) + '" width="8" height="7" rx="2" fill="' + shade(base, 0.12) + '"/>'
  if (p.outfit === 'hoodie') out += '<path d="M' + (CX - 10) + ' ' + (sh + 1) + 'Q' + CX + ' ' + (sh + 9) + ' ' + (CX + 10) + ' ' + (sh + 1) + '" stroke="' + shade(p.color, 0.25) + '" stroke-width="3" fill="none"/><path d="M' + (CX - 3) + ' ' + (sh + 5) + 'v8M' + (CX + 3) + ' ' + (sh + 5) + 'v8" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><rect x="' + (CX - 9) + '" y="' + (hip - 11) + '" width="18" height="8" rx="3" fill="' + shade(p.color, 0.12) + '"/>'
  if (p.outfit === 'onesie' || p.outfit === 'uniform') out += [0, 8, 16].map((d) => '<circle cx="' + CX + '" cy="' + (sh + 7 + d) + '" r="1.7" fill="#fff" opacity=".85"/>').join('')
  if (p.outfit === 'uniform') out += '<path d="M' + (CX - 9) + ' ' + sh + 'L' + CX + ' ' + (sh + 7) + 'L' + (CX + 9) + ' ' + sh + 'Z" fill="#fff"/><rect x="' + (CX - w - 1) + '" y="' + (hip - 4) + '" width="' + (2 * w + 2) + '" height="4" fill="' + shade(p.color, 0.35) + '"/>'
  if (p.outfit === 'tee' || p.outfit === 'dress') out += '<path d="M' + (CX - 6) + ' ' + sh + 'Q' + CX + ' ' + (sh + 6) + ' ' + (CX + 6) + ' ' + sh + '" fill="' + p.skin + '"/>'
  return out + roleGear(p, g)
}
function roleGear(p, g) {
  const { sh } = g
  if (p.role === 'doctor') return '<path d="M' + (CX - 9) + ' ' + (sh + 1) + 'Q' + (CX - 15) + ' ' + (sh + 20) + ' ' + (CX - 4) + ' ' + (sh + 24) + '" stroke="#5b6475" stroke-width="2.2" fill="none"/><path d="M' + (CX + 9) + ' ' + (sh + 1) + 'Q' + (CX + 12) + ' ' + (sh + 14) + ' ' + (CX + 4) + ' ' + (sh + 18) + '" stroke="#5b6475" stroke-width="2.2" fill="none"/><circle cx="' + (CX - 3) + '" cy="' + (sh + 24) + '" r="3.6" fill="#8f98a8"/>'
  if (p.role === 'postman' || p.bag) return '<path d="M' + (CX - g.w + 2) + ' ' + (sh + 2) + 'L' + (CX + g.w + 2) + ' ' + (g.hip - 4) + '" stroke="' + shade(p.accent, 0.25) + '" stroke-width="3.4"/><rect x="' + (CX + g.w - 8) + '" y="' + (g.hip - 12) + '" width="18" height="15" rx="4" fill="' + p.accent + '"/><path d="M' + (CX + g.w - 8) + ' ' + (g.hip - 8) + 'l9 5 9 -5" stroke="#fff" stroke-width="1.6" fill="none"/>'
  if (p.role === 'student') return '<path d="M' + (CX - 8) + ' ' + (sh + 1) + 'v' + (g.hip - sh - 6) + 'M' + (CX + 8) + ' ' + (sh + 1) + 'v' + (g.hip - sh - 6) + '" stroke="' + shade(p.accent, 0.2) + '" stroke-width="2.6"/>'
  if (p.scarf) return '<path d="M' + (CX - 10) + ' ' + (sh - 1) + 'q10 7 20 0l1 5q-11 7-22 0Z" fill="' + p.accent + '"/><path d="M' + (CX + 5) + ' ' + (sh + 3) + 'l3 12 5-2-3-11Z" fill="' + shade(p.accent, 0.15) + '"/>'
  return ''
}
function babySvg(p, g, mood) {
  const by = GROUND - 22
  return '<ellipse cx="' + CX + '" cy="' + by + '" rx="25" ry="22" fill="' + p.color + '"/><path d="M' + (CX - 14) + ' ' + (by - 8) + 'q14 8 28 0" stroke="#fff" stroke-width="2" fill="none" opacity=".7"/>' +
    legsSvg(p, g) + arms(p, Object.assign({}, g, { sh: by - 16, hip: by + 4, w: 15 }), mood, p.color)
}
function itemSvg(p, g, mood) {
  if (!p.item || g.baby || !['idle', 'talk', 'sad'].includes(mood)) return ''
  const len = (g.hip - g.sh) * 1.05
  return picInSvg(p.item, CX - g.w - 21, g.sh + 5 + len - 16, 22)
}

/** Colour of the body and the sleeves of an outfit. */
function sleeveOf(p) {
  if (p.outfit === 'suit') return p.suit
  if (p.role === 'graduate') return '#2f2a48'
  if (p.outfit === 'jacket') return shade(p.color, 0.42)
  if (p.outfit === 'shirt') return tint(p.color, 0.62)
  if (p.outfit === 'cardigan') return mix(p.color, '#9a8f86', 0.5)
  return p.color
}
/** Hair turns grey with the years when the stage look asks for it (spec.grey 0..1). */
function greyHair(spec) {
  const hc = spec.hairColor || '#3a2a2a'
  return spec.grey > 0 ? mix(hc, '#cfcbd6', Math.min(1, spec.grey)) : hc
}
/** Headphones around the neck of a teen (stage look gear 'phones'). */
function neckGear(p, g) {
  if (p.gear !== 'phones') return ''
  const y = g.cy + g.r - 1
  return '<path d="M' + (CX - 12) + ' ' + y + 'Q' + CX + ' ' + (y + 14) + ' ' + (CX + 12) + ' ' + y + '" stroke="#2b2233" stroke-width="2.6" fill="none"/>' +
    [-1, 1].map((s) => '<rect x="' + (CX + s * 12 - 4.5) + '" y="' + (y - 4) + '" width="9" height="11" rx="4" fill="' + p.accent + '" stroke="#2b2233" stroke-width="1.4"/>').join('')
}

/** Person SVG. spec: normalized character; opts: { accent, cls }. */
export function personSvg(spec, mood, opts) {
  const o = opts || {}
  const m = mood || 'idle'
  const g = geo(spec.age == null ? 30 : spec.age)
  const p = Object.assign({}, spec, { hc: greyHair(spec), skin: spec.skin || '#f6d2bd', color: spec.color || '#86bdea', accent: o.accent || '#7c4dbb' })
  p.hair = g.baby ? 'tuft' : g.age < 3 && p.hair === 'bun' ? 'short' : p.hair || 'short'
  p.outfit = g.baby ? 'onesie' : p.outfit || 'tee'
  p.suit = shade(p.color, 0.55)
  const sleeve = p.outfit === 'coat' ? '#f1f2f6' : sleeveOf(p)
  const neck = '<rect x="' + (CX - 4.5) + '" y="' + (g.cy + g.r - 4) + '" width="9" height="' + (g.sh - g.cy - g.r + 7) + '" fill="' + shade(p.skin, 0.06) + '"/>'
  const body = g.baby ? babySvg(p, g, m) : legsSvg(p, g) + outfitSvg(p, g) + arms(p, g, m, sleeve) + neck + neckGear(p, g)
  return '<svg class="ga-char ga-person ga-mood-' + m + (o.cls ? ' ' + o.cls : '') + '" viewBox="0 0 120 200" aria-hidden="true">' +
    '<ellipse cx="' + CX + '" cy="' + (GROUND + 1) + '" rx="' + (g.baby ? 30 : 26) + '" ry="4.5" fill="#000" opacity=".12"/>' +
    '<g class="ga-breathe">' + body + itemSvg(p, g, m) + '<g class="ga-head">' + headSvg(p, g, m) + '</g></g></svg>'
}
/** Head only (avatars): viewBox cropped around the head. */
export function personHead(spec, mood, opts) {
  const g = geo(spec.age == null ? 30 : spec.age)
  const p = Object.assign({}, spec, { hc: greyHair(spec), skin: spec.skin || '#f6d2bd', accent: (opts && opts.accent) || '#7c4dbb' })
  if (g.baby) p.hair = 'tuft'
  const s = g.r * 3.2
  return '<svg class="ga-face" viewBox="' + (CX - s / 2) + ' ' + (g.cy - s * 0.52) + ' ' + s + ' ' + s + '" aria-hidden="true">' + headSvg(p, g, mood || 'idle') + '</svg>'
}
export { tint }
