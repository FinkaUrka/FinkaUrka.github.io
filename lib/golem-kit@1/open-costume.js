// Costumes of the open kit people (open-people.js): hats, beards, capes, armour, masks as SVG strings over the body of the app engine
// (genre-app-art-people.js, viewBox 120x200, feet on y = 194). Every part is (g, spec) => svg, g = { cy, r, sh, hip, w, legs, top }.
import { shade, tint } from './genre-app-look.js'

const CX = 60
const p = (d, fill, more) => '<path d="' + d + '" fill="' + fill + '"' + (more || '') + '/>'
const c = (x, y, r, fill, more) => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (more || '') + '/>'
const line = (d, col, w, more) => p(d, 'none', ' stroke="' + col + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (more || ''))
const M = (...a) => a.map((v) => (typeof v === 'number' ? +v.toFixed(1) : v)).join(' ')

export const HATS = {
  helmet: (g) => p(M('M', CX - g.r - 3, g.cy + 2, 'V', g.cy - 6, 'Q', CX, g.top - 16, CX + g.r + 3, g.cy - 6, 'V', g.cy + 2, 'l-6 -6 H', CX - g.r + 3, 'Z'), '#b9c6d6') +
    p(M('M', CX - g.r - 3, g.cy - 8, 'h', 2 * g.r + 6, 'v5 h', -2 * g.r - 6, 'Z'), '#8394a8') + p(M('M', CX - 2, g.top - 5, 'q-22 -16 -30 2 q14 -5 30 6Z'), '#e0483f') + line(M('M', CX - 10, g.top - 1, 'q8 -5 18 -3'), '#ffffff', 3, ' opacity=".6"'),
  crown: (g) => p(M('M', CX - 17, g.top + 8, 'L', CX - 20, g.top - 12, 'l11 8 9 -13 9 13 11 -8 -3 20Z'), '#ffc83d') + p(M('M', CX - 17.5, g.top + 3, 'h35 l-1 5 h-33Z'), '#e09a1a') + c(CX, g.top - 2, 2.8, '#e0483f') + c(CX - 10, g.top - 1, 2, '#3b8bff') + c(CX + 10, g.top - 1, 2, '#3b8bff'),
  wizard: (g, s) => p(M('M', CX - g.r - 13, g.top + 9, 'Q', CX, g.top + 20, CX + g.r + 13, g.top + 9, 'Q', CX, g.top - 2, CX - g.r - 13, g.top + 9, 'Z'), shade(s.hatColor || '#4a3fb0', 0.2)) +
    p(M('M', CX - 18, g.top + 8, 'Q', CX - 6, g.top - 20, CX + 16, g.top - 30, 'Q', CX + 8, g.top - 10, CX + 18, g.top + 8, 'Q', CX, g.top + 15, CX - 18, g.top + 8, 'Z'), s.hatColor || '#4a3fb0') +
    p(M('M', CX - 17, g.top + 4, 'Q', CX, g.top + 11, CX + 17, g.top + 4, 'l1 5 Q', CX, g.top + 16, CX - 18, g.top + 9, 'Z'), '#ffc83d') + c(CX + 3, g.top - 10, 2.4, '#ffe58a') + c(CX - 5, g.top - 2, 1.8, '#ffe58a'),
  pirate: (g) => p(M('M', CX - g.r - 14, g.top + 6, 'Q', CX - 14, g.top - 22, CX, g.top - 16, 'Q', CX + 14, g.top - 22, CX + g.r + 14, g.top + 6, 'Q', CX, g.top + 14, CX - g.r - 14, g.top + 6, 'Z'), '#2d2838') +
    line(M('M', CX - g.r - 12, g.top + 6, 'Q', CX, g.top + 14, CX + g.r + 12, g.top + 6), '#ffc83d', 2.6) + c(CX, g.top - 6, 5, '#fff') + '<rect x="57" y="' + (g.top - 3) + '" width="6" height="4" rx="1" fill="#fff"/>' + c(CX - 2, g.top - 6.5, 1.3, '#2d2838') + c(CX + 2, g.top - 6.5, 1.3, '#2d2838'),
  cowboy: (g, s) => p(M('M', CX - g.r - 17, g.top + 4, 'Q', CX, g.top + 20, CX + g.r + 17, g.top + 4, 'Q', CX + 20, g.top + 12, CX + 16, g.top - 12, 'q-7 -8 -16 -3 q-9 -5 -16 3 Q', CX - 20, g.top + 12, CX - g.r - 17, g.top + 4, 'Z'), s.hatColor || '#a8683a') + p(M('M', CX - 17, g.top, 'q17 6 34 0 v5 q-17 6 -34 0Z'), shade(s.hatColor || '#a8683a', 0.45)),
  hood: (g, s) => p(M('M', CX - g.r - 4, g.cy + g.r * 0.8, 'Q', CX - g.r - 10, g.top - 6, CX + 2, g.top - 11, 'Q', CX + g.r + 10, g.top - 6, CX + g.r + 4, g.cy + g.r * 0.8, 'Q', CX + g.r - 1, g.top + 6, CX, g.top + 5, 'Q', CX - g.r + 1, g.top + 6, CX - g.r - 4, g.cy + g.r * 0.8, 'Z'), s.hatColor || '#4f7a3a'),
  army: (g) => p(M('M', CX - g.r - 5, g.cy - 4, 'Q', CX - g.r, g.top - 10, CX, g.top - 10, 'Q', CX + g.r, g.top - 10, CX + g.r + 5, g.cy - 4, 'Q', CX, g.cy - 11, CX - g.r - 5, g.cy - 4, 'Z'), '#66753f') + line(M('M', CX - 10, g.top - 3, 'q8 -4 16 -2'), '#ffffff', 3, ' opacity=".35"'),
  police: (g) => p(M('M', CX - g.r - 4, g.top + 2, 'Q', CX - 8, g.top - 16, CX, g.top - 14, 'Q', CX + 8, g.top - 16, CX + g.r + 4, g.top + 2, 'L', CX + g.r, g.top + 9, 'H', CX - g.r, 'Z'), '#27406b') + p(M('M', CX - g.r, g.top + 8, 'h', 2 * g.r, 'q2 7 ', -g.r, 7, 't', -g.r, -7, 'Z'), '#16233d') + c(CX, g.top - 2, 4.2, '#ffc83d'),
  hard: (g, s) => p(M('M', CX - g.r - 1, g.top + 10, 'Q', CX - g.r, g.top - 10, CX, g.top - 10, 'Q', CX + g.r, g.top - 10, CX + g.r + 1, g.top + 10, 'Z'), s.hatColor || '#ffc83d') + '<rect x="' + (CX - g.r - 6) + '" y="' + (g.top + 8) + '" width="' + (2 * g.r + 12) + '" height="5" rx="2.5" fill="' + shade(s.hatColor || '#ffc83d', 0.15) + '"/><rect x="56" y="' + (g.top - 12) + '" width="8" height="20" rx="4" fill="' + tint(s.hatColor || '#ffc83d', 0.3) + '"/>',
  straw: (g) => '<ellipse cx="60" cy="' + (g.top + 8) + '" rx="' + (g.r + 16) + '" ry="6.5" fill="#e3bd66"/>' + p(M('M', CX - 15, g.top + 7, 'Q', CX - 14, g.top - 11, CX, g.top - 11, 'T', CX + 15, g.top + 7, 'Z'), '#f0d084') + p(M('M', CX - 15, g.top + 3, 'h30 v4 h-30Z'), '#c9483f'),
  beanie: (g, s) => p(M('M', CX - g.r - 1, g.top + 13, 'Q', CX - g.r, g.top - 8, CX, g.top - 8, 'T', CX + g.r + 1, g.top + 13, 'Z'), s.hatColor || '#3a3348') + '<rect x="' + (CX - g.r - 2) + '" y="' + (g.top + 8) + '" width="' + (2 * g.r + 4) + '" height="7" rx="3.5" fill="' + shade(s.hatColor || '#3a3348', 0.25) + '"/>',
  santa: (g) => p(M('M', CX - g.r - 1, g.top + 9, 'Q', CX - 6, g.top - 22, CX + 26, g.top - 10, 'Q', CX + 14, g.top - 6, CX + g.r + 1, g.top + 9, 'Z'), '#e0483f') + '<rect x="' + (CX - g.r - 4) + '" y="' + (g.top + 5) + '" width="' + (2 * g.r + 8) + '" height="9" rx="4.5" fill="#fff"/>' + c(CX + 27, g.top - 8, 5.5, '#fff'),
  horns: (g) => [-1, 1].map((s) => p(M('M', CX + s * 8, g.top + 4, 'Q', CX + s * 12, g.top - 14, CX + s * 24, g.top - 16, 'Q', CX + s * 22, g.top - 2, CX + s * 17, g.top + 9, 'Z'), '#f3e3c3')).join(''),
  viking: (g, s) => HATS.horns(g, s) + p(M('M', CX - g.r - 2, g.top + 13, 'Q', CX - g.r, g.top - 10, CX, g.top - 10, 'T', CX + g.r + 2, g.top + 13, 'Z'), '#9aa9bb') + '<rect x="' + (CX - g.r - 3) + '" y="' + (g.top + 8) + '" width="' + (2 * g.r + 6) + '" height="6" rx="3" fill="#c98b3a"/>',
  halo: (g) => '<ellipse cx="60" cy="' + (g.top - 11) + '" rx="17" ry="5" fill="none" stroke="#ffd84a" stroke-width="4"/>',
  elf: (g) => p(M('M', CX - g.r, g.top + 10, 'Q', CX - 8, g.top - 18, CX + 20, g.top - 22, 'Q', CX + 12, g.top - 8, CX + g.r, g.top + 10, 'Q', CX, g.top + 4, CX - g.r, g.top + 10, 'Z'), '#3f9a52'),
  space: (g) => c(CX, g.cy, g.r + 9, '#dff1ff', ' fill-opacity=".25" stroke="#f4f7fb" stroke-width="5"') + line(M('M', CX - g.r * 0.75, g.cy - g.r * 0.45, 'q5 -12 16 -14'), '#ffffff', 4),
  top: (g) => '<ellipse cx="60" cy="' + (g.top + 5) + '" rx="' + (g.r + 8) + '" ry="5" fill="#26212f"/><rect x="46" y="' + (g.top - 24) + '" width="28" height="30" rx="3" fill="#322b3f"/><rect x="46" y="' + (g.top - 4) + '" width="28" height="6" fill="#c9483f"/>',
}

/** Shaggy hair over the plain cap of the body. */
export const messy = (g, s) => p(M('M', CX - g.r - 2, g.cy - 1, 'l-5 -8 6 0 -4 -11 8 3 0 -11 9 6 4 -10 7 9 8 -8 2 11 8 -3 -2 10 6 1 -4 9 Q', CX + g.r - 4, g.cy - g.r * 0.5, CX + 8, g.cy - g.r * 0.5, 'l-4 6 -5 -7 -6 7 -4 -6 Q', CX - g.r + 2, g.cy - 8, CX - g.r - 2, g.cy - 1, 'Z'), s.hairColor || '#3a2a2a')
export const cape = (g, col) => p(M('M', CX - g.w + 2, g.sh + 1, 'H', CX + g.w - 2, 'Q', CX + g.w + 15, g.hip + 8, CX + g.w + 11, g.hip + g.legs * 0.7, 'Q', CX, g.hip + g.legs * 0.86, CX - g.w - 11, g.hip + g.legs * 0.7, 'Q', CX - g.w - 15, g.hip + 8, CX - g.w + 2, g.sh + 1, 'Z'), col)
export const wings = (g) => [-1, 1].map((s) => p(M('M', CX + s * 8, g.sh + 8, 'Q', CX + s * 44, g.sh - 22, CX + s * 50, g.sh + 10, 'Q', CX + s * 46, g.sh + 30, CX + s * 30, g.sh + 34, 'Q', CX + s * 18, g.sh + 34, CX + s * 8, g.sh + 22, 'Z'), '#fff', ' stroke="#d9e2f0" stroke-width="2"')).join('')
export const ears = (g, s) => [-1, 1].map((k) => p(M('M', CX + k * (g.r - 2), g.cy - 3, 'L', CX + k * (g.r + 14), g.cy - 9, 'L', CX + k * (g.r - 1), g.cy + 8, 'Z'), shade(s.skin, 0.05))).join('')
export const beard = (g, col, long) => p(M('M', CX - g.r, g.cy + 3, 'Q', CX - g.r * 0.7, g.cy + g.r * 0.34, CX, g.cy + g.r * 0.3, 'Q', CX + g.r * 0.7, g.cy + g.r * 0.34, CX + g.r, g.cy + 3, 'Q', CX + g.r * (long ? 0.8 : 0.9), g.cy + g.r * (long ? 2 : 1.35), CX, g.cy + g.r * (long ? 2.5 : 1.4), 'Q', CX - g.r * (long ? 0.8 : 0.9), g.cy + g.r * (long ? 2 : 1.35), CX - g.r, g.cy + 3, 'Z'), col) + line(M('M', CX - 4.5, g.cy + g.r * 0.54, 'q4.5 4 9 0'), '#8a2d45', 2.4)
export const armor = (g) => p(M('M', CX - g.w + 3, g.sh + 2, 'H', CX + g.w - 3, 'L', CX + g.w, g.hip - 10, 'Q', CX, g.hip + 4, CX - g.w, g.hip - 10, 'Z'), '#b9c6d6') + line(M('M', CX, g.sh + 4, 'V', g.hip - 5), '#8394a8', 2) + c(CX - g.w, g.sh + 7, 7, '#d3dde8') + c(CX + g.w, g.sh + 7, 7, '#d3dde8')
export const vest = (g) => p(M('M', CX - g.w + 1, g.sh + 1, 'H', CX - 5, 'L', CX - 3, g.hip + 2, 'H', CX - g.w - 1, 'Z M', CX + g.w - 1, g.sh + 1, 'H', CX + 5, 'L', CX + 3, g.hip + 2, 'H', CX + g.w + 1, 'Z'), '#ff8a2a') + p(M('M', CX - g.w, g.sh + 20, 'H', CX - 4, 'v4 H', CX - g.w, 'Z M', CX + 4, g.sh + 20, 'H', CX + g.w, 'v4 H', CX + 4, 'Z'), '#fff3a8')

// Masks go under the eyes: ninja (all but the eyes), band (hero, thief), patch (the strap of a pirate).
export const MASKS = {
  ninja: (g, s) => c(CX - g.r * 0.2, g.cy, g.r + 0.8, s.maskColor || '#2b2836') + '<rect x="' + (CX - g.r * 0.86) + '" y="' + (g.cy - g.r * 0.28) + '" width="' + g.r * 1.72 + '" height="' + g.r * 0.64 + '" rx="' + g.r * 0.3 + '" fill="' + (s.skin || '#f6d2bd') + '"/>',
  band: (g, s) => '<rect x="' + (CX - g.r * 0.98) + '" y="' + (g.cy - g.r * 0.28) + '" width="' + g.r * 1.8 + '" height="' + g.r * 0.72 + '" rx="' + g.r * 0.34 + '" fill="' + (s.maskColor || '#2b2836') + '"/>' + [-1, 1].map((k) => c(CX + k * g.r * 0.38, g.cy + g.r * 0.1, g.r * 0.28, '#fff')).join(''),
  patch: (g) => line(M('M', CX - g.r, g.cy - g.r * 0.35, 'L', CX + g.r * 0.7, g.cy - g.r * 0.1), '#2d2838', 2.4),
}
// Over the face, already shifted to the side the person looks at.
export const FRONT = {
  patch: (g) => c(CX - g.r * 0.14, g.cy + g.r * 0.08, g.r * 0.28, '#2d2838'),
  fangs: (g) => p(M('M', CX, g.cy + g.r * 0.5, 'l2 5 2 -5Z M', CX + 6, g.cy + g.r * 0.5, 'l2 5 2 -5Z'), '#fff'),
  nose: (g) => c(CX + g.r * 0.24, g.cy + g.r * 0.3, 5, '#ff4b4b') + c(CX + g.r * 0.24 - 1.5, g.cy + g.r * 0.3 - 1.5, 1.5, '#fff'),
}
