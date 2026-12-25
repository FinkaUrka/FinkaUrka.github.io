/*
 * genre-learn-art.js: рисунки движка «учебная игра» на обычном canvas 2D (без Phaser: в учебной игре главное текст,
 * он живёт в DOM, а сцена под ним лёгкая и быстрая на школьном телефоне).
 *
 * lookOf(T, G): палитра мира (ключи набора Golem.looks или свои: библиотека, класс) и вид: kids (яркий детский: толстая
 * обводка, круглые формы) или calm (спокойный взрослый: без обводки, приглушённые цвета).
 * makeArt(look): mascot (герой и помощник: сова, лис, кот, заяц, медведь, робот, ребёнок; позы idle run cheer sad talk,
 * вид со спины для бега), backdrop (фон мира одним кадром: небо, даль, земля, предметы), prop (дерево, ёлка, гриб,
 * кристалл, кактус, дом, коралл, камень, книги), star, heart, chest, cup, diploma, cloud.
 */
const TAU = Math.PI * 2

// Свои миры (вне набора) и запас, когда набора нет (тесты на node).
const OWN = {
  library: { sky: '#3a2a52', horizon: '#c98f5a', ground: '#8a5a36', path: '#d9b27a', scenery: '#6b4226', accent: '#ffcf5c', danger: '#e5484d', rock: '#a08a78', wood: '#7b4f2c', sun: '#ffe9b8', leaf: '#4f8f5a', gold: '#ffc83d', night: true },
  school: { sky: '#bfe3f7', horizon: '#f6f1dd', ground: '#d9b98a', path: '#efe2c4', scenery: '#2f6f5e', accent: '#ffb627', danger: '#e5484d', rock: '#b6bcc4', wood: '#9a6438', sun: '#fff6e6', leaf: '#4caf5a', gold: '#ffc83d' },
  nature: { sky: '#5bb8f5', horizon: '#d4f1ff', ground: '#7ccd55', path: '#e9cf94', scenery: '#45a64e', accent: '#ffc93c', danger: '#ef5a5a', rock: '#a3abb8', wood: '#9a6438', sun: '#fff4dc', leaf: '#45a64e', gold: '#ffc83d' },
}
const NIGHT = { cyberpunk: 1, retro: 1, space: 1, library: 1 }
const rgb = (hex) => { let h = String(hex).replace('#', ''); if (h.length === 3) h = h.replace(/./g, (c) => c + c); const n = parseInt(h.slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('') }
export const shade = (hex, k) => mix(hex, k < 0 ? '#000000' : '#ffffff', Math.abs(k))
export const rgba = (hex, a) => 'rgba(' + rgb(hex).join(',') + ',' + a + ')'
// Светлый ли цвет: тёмный текст на нём или светлый.
export const lum = (hex) => { const c = rgb(hex); return c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11 }
export const isLight = (hex) => lum(hex) > 150

export function lookOf(T, G) {
  const kids = T.look !== 'calm'
  let p = OWN[T.setting]
  if (!p && G && G.looks && G.looks.get) p = Object.assign({}, G.looks.get(kids ? 'toon' : 'minimal', T.setting).palette)
  p = Object.assign({}, p || OWN.nature)
  if (!p.leaf) p.leaf = p.scenery
  if (!p.gold) p.gold = '#ffc83d'
  if (!kids) for (const k of ['sky', 'horizon', 'ground', 'path', 'scenery', 'leaf', 'rock', 'wood']) { const c = rgb(p[k]), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; p[k] = mix('#' + c.map((v) => Math.round(l + (v - l) * 0.55).toString(16).padStart(2, '0')).join(''), '#f4f5f7', 0.25) }
  const night = !!NIGHT[T.setting] && kids
  if (!kids && NIGHT[T.setting]) { p.sky = mix(p.sky, '#20242c', 0.3); p.horizon = mix(p.horizon, '#f4f5f7', 0.3) }
  if (T.color) p.accent = T.color
  p.ink = kids ? mix(p.scenery, '#150d24', 0.82) : '#23262e'
  return { kids, night, setting: T.setting, palette: p, ink: p.ink, line: kids ? 3.4 : 0, good: kids ? '#2fbf71' : '#2f9e68', bad: kids ? '#ef4b5a' : '#d64550',
    font: kids ? '"Arial Rounded MT Bold","Trebuchet MS","Nunito",system-ui,sans-serif' : 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif', emoji: '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif' }
}

// Случайное число по номеру: предметы фона стоят на своих местах при каждой перерисовке.
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x) }

export function makeArt(look) {
  const P = look.palette, ink = look.ink, kids = look.kids
  const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU) }
  const rr = (c, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath() }
  // Залить и обвести текущий путь: у детского вида обводка чернилами, у спокойного тонкая тень цвета.
  const paint = (c, fill, lw) => { c.fillStyle = fill; c.fill(); if (kids) { c.lineWidth = lw; c.strokeStyle = ink; c.stroke() } }
  const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath() }

  // ---------- герой и помощник ----------
  // who: { kind, color, emoji }; (x, y): точка под ногами; s: рост в пикселях. o: { pose, t, back, flip, talk }.
  function mascot(c, who, x, y, s, o = {}) {
    const t = o.t || 0, pose = o.pose || 'idle', run = pose === 'run', cheer = pose === 'cheer', sad = pose === 'sad'
    const bob = run ? Math.abs(Math.sin(t * 10)) * 5 : cheer ? Math.abs(Math.sin(t * 7)) * 14 : Math.sin(t * 2.2) * 1
    c.save(); c.translate(x, y)
    c.fillStyle = 'rgba(0,0,0,.18)'; ell(c, 0, 0, s * 0.3 * (1 - bob / 60), s * 0.065); c.fill()
    if (who.emoji) { c.fillStyle = '#000000'; c.font = Math.round(s * 0.8) + 'px ' + look.emoji; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(who.emoji, 0, -s * 0.08 - (bob * s) / 100); c.restore(); return }
    const u = s / 100
    c.scale(u * (o.flip < 0 ? -1 : 1), u); c.translate(0, -bob)
    c.lineJoin = 'round'; c.lineCap = 'round'
    const lw = 3.2, kind = who.kind || 'owl', col = who.color || '#8a5cf0', dark = shade(col, -0.28), lite = mix(col, '#ffffff', 0.62)
    const robot = kind === 'robot', kid = kind === 'kid', skin = '#f6c9a0', back = !!o.back
    const sw = run ? Math.sin(t * 10) : 0
    // хвост
    if (kind === 'fox') { ell(c, 30, -22, 17, 9, -0.6 + sw * 0.15); paint(c, col, lw); ell(c, 40, -31, 7, 5, -0.6); paint(c, '#ffffff', lw * 0.7) }
    if (kind === 'cat') { c.beginPath(); c.moveTo(18, -12); c.quadraticCurveTo(44, -14, 36, -42 + sw * 4); c.lineWidth = 8; c.strokeStyle = kids ? ink : dark; c.stroke(); c.lineWidth = 4.6; c.strokeStyle = col; c.stroke() }
    if (kind === 'bunny' && back) { ell(c, 0, -14, 7, 7); paint(c, '#ffffff', lw) }
    // ноги
    const legC = kid ? skin : robot ? dark : kind === 'owl' ? '#f5a623' : dark
    for (const sd of [-1, 1]) { const up = run ? Math.max(0, sd * sw) * 8 : 0; if (robot) { rr(c, sd * 11 - 6, -14 - up, 12, 14, 3) } else ell(c, sd * 11 + (run ? sd * sw * 3 : 0), -5 - up, 9, 6); paint(c, kid ? '#3a3f55' : legC, lw) }
    // руки или крылья
    const armA = cheer ? 2.3 : sad ? 0.15 : 0.35 + (run ? sw * 0.5 : 0)
    const arm = (sd) => { c.save(); c.translate(sd * 22, -40); c.rotate(sd * (cheer ? -armA : armA) * (run && sd < 0 ? -1 : 1)); if (robot) rr(c, -5, 0, 10, 22, 4); else ell(c, 0, 11, kind === 'owl' ? 9 : 6.5, 13); paint(c, kid ? skin : kind === 'owl' ? dark : col, lw); c.restore() }
    arm(-1); arm(1)
    // тело
    if (robot) rr(c, -22, -54, 44, 44, 10); else ell(c, 0, -30, 23, 26)
    paint(c, col, lw)
    if (back) { rr(c, -13, -50, 26, 28, 7); paint(c, robot ? lite : P.accent, lw * 0.8) } else if (kid) { rr(c, -22, -22, 44, 12, 5); paint(c, '#3a3f55', lw * 0.8) } else if (robot) { rr(c, -12, -44, 24, 16, 4); paint(c, lite, lw * 0.7) } else { ell(c, 0, -26, 14, 17); c.fillStyle = lite; c.fill() }
    // уши
    const hy = -70
    if (kind === 'owl') for (const sd of [-1, 1]) { poly(c, [[sd * 12, hy - 22], [sd * 27, hy - 34], [sd * 25, hy - 12]]); paint(c, dark, lw) }
    if (kind === 'fox' || kind === 'cat') for (const sd of [-1, 1]) { poly(c, [[sd * 8, hy - 20], [sd * 25, hy - 40], [sd * 27, hy - 10]]); paint(c, col, lw); if (!back) { poly(c, [[sd * 14, hy - 20], [sd * 23, hy - 32], [sd * 24, hy - 15]]); c.fillStyle = kind === 'fox' ? '#3b2a2a' : '#ffb3c7'; c.fill() } }
    if (kind === 'bunny') for (const sd of [-1, 1]) { ell(c, sd * 11, hy - 36, 7, 20, sd * 0.16); paint(c, col, lw); if (!back) { ell(c, sd * 11, hy - 36, 3, 13, sd * 0.16); c.fillStyle = '#ffb3c7'; c.fill() } }
    if (kind === 'bear') for (const sd of [-1, 1]) { ell(c, sd * 20, hy - 20, 9, 9); paint(c, col, lw); if (!back) { ell(c, sd * 20, hy - 20, 4.5, 4.5); c.fillStyle = lite; c.fill() } }
    if (robot) { c.beginPath(); c.moveTo(0, hy - 22); c.lineTo(0, hy - 36); c.lineWidth = 3; c.strokeStyle = kids ? ink : dark; c.stroke(); ell(c, 0, hy - 38, 4.5, 4.5); paint(c, P.accent, lw * 0.7) }
    // голова
    const tilt = sad ? 0.12 : cheer ? -0.06 : Math.sin(t * 1.6) * 0.03
    c.save(); c.translate(0, hy); c.rotate(tilt)
    if (robot) rr(c, -27, -24, 54, 44, 12); else ell(c, 0, 0, kind === 'owl' ? 29 : 26, kind === 'owl' ? 27 : 25)
    paint(c, kid ? skin : col, lw)
    // волосы ребёнка: шапочка с чёлкой, со спины голова целиком
    if (kid) { if (back) ell(c, 0, 0, 26, 25); else { c.beginPath(); c.arc(0, -1, 26.5, Math.PI * 1.04, Math.PI * 1.96); c.quadraticCurveTo(0, -19, -26.3, -4.3); c.closePath() } paint(c, '#5a3a22', lw) }
    if (!back) {
      if (kind === 'fox') { ell(c, -11, 9, 12, 10); c.fillStyle = '#ffffff'; c.fill(); ell(c, 11, 9, 12, 10); c.fill() }
      if (kind === 'bear' || kind === 'cat' || kind === 'bunny') { ell(c, 0, 9, 11, 8); c.fillStyle = lite; c.fill() }
      if (kind === 'owl') for (const sd of [-1, 1]) { ell(c, sd * 11, -2, 13, 13); c.fillStyle = lite; c.fill() }
      if (robot) { rr(c, -20, -12, 40, 18, 8); c.fillStyle = '#1d2333'; c.fill() }
      // глаза
      const blink = (t % 3.6) < 0.12, er = kind === 'owl' ? 6 : 4.4
      for (const sd of [-1, 1]) {
        const ex = sd * (kind === 'owl' ? 11 : 9.5), ey = robot ? -3 : -2
        // моргание: дужка; грусть: глаза вниз и брови домиком
        if (sad || blink) { c.beginPath(); if (sad) c.arc(ex, ey - 3, er * 0.85, 0.12 * Math.PI, 0.88 * Math.PI); else { c.moveTo(ex - er * 0.8, ey); c.lineTo(ex + er * 0.8, ey) } c.lineWidth = 2.6; c.strokeStyle = robot ? '#6fe0ff' : ink; c.stroke(); if (sad && !robot) { c.beginPath(); c.moveTo(ex - sd * 5, ey - er - 9); c.lineTo(ex + sd * 6, ey - er - 4); c.stroke() } continue }
        if (robot) { ell(c, ex, ey, 4.5, 5); c.fillStyle = '#6fe0ff'; c.fill(); continue }
        if (kind === 'owl') { ell(c, ex, ey, 8.5, 8.5); c.fillStyle = '#ffffff'; c.fill() }
        ell(c, ex, ey, er, er * (cheer ? 1.05 : 1)); c.fillStyle = kids ? ink : '#2a2d36'; c.fill()
        ell(c, ex + 1.4, ey - 1.6, er * 0.34, er * 0.34); c.fillStyle = '#ffffff'; c.fill()
      }
      // нос, клюв, рот
      if (kind === 'owl') { poly(c, [[-5, 5], [5, 5], [0, 13]]); paint(c, '#f5a623', lw * 0.7) }
      else if (!robot && !kid) { ell(c, 0, 6, 3.6, 2.8); c.fillStyle = kind === 'cat' || kind === 'bunny' ? '#ff7a9c' : '#2a1d1d'; c.fill() }
      if (kind === 'cat') { c.lineWidth = 1.4; c.strokeStyle = rgba(ink, 0.7); for (const sd of [-1, 1]) for (const k of [0, 1]) { c.beginPath(); c.moveTo(sd * 9, 9 + k * 3); c.lineTo(sd * 24, 6 + k * 6); c.stroke() } }
      if (kind === 'bunny') { rr(c, -3, 11, 6, 6, 1.5); c.fillStyle = '#ffffff'; c.fill() }
      const my = kind === 'owl' ? 17 : robot ? 12 : 12, talk = o.talk ? Math.abs(Math.sin(t * 9)) : 0
      c.lineWidth = 2.4; c.strokeStyle = robot ? '#6fe0ff' : kids ? ink : '#2a2d36'
      if (kind !== 'owl') {
        if (sad) { c.beginPath(); c.arc(0, my + 6, 6, Math.PI * 1.2, Math.PI * 1.8); c.stroke() }
        else if (cheer || talk > 0.25) { c.beginPath(); c.arc(0, my - 1, 6.5, 0, Math.PI); c.closePath(); c.fillStyle = robot ? '#6fe0ff' : '#7a2b3a'; c.fill(); if (!robot) c.stroke() }
        else { c.beginPath(); c.arc(0, my - 3, 6, Math.PI * 0.18, Math.PI * 0.82); c.stroke() }
      }
      if (kids && !robot) for (const sd of [-1, 1]) { ell(c, sd * 18, 8, 4.5, 3); c.fillStyle = 'rgba(255,120,150,.38)'; c.fill() }
    }
    c.restore(); c.restore()
  }

  // ---------- предметы ----------
  // (x, y): низ предмета, s: высота.
  function prop(c, kind, x, y, s, seed = 0) {
    const lw = Math.max(1.5, s * 0.035), r = hash(seed + 3)
    c.save(); c.translate(x, y); c.lineJoin = 'round'
    c.fillStyle = 'rgba(0,0,0,.14)'; ell(c, 0, 0, s * 0.3, s * 0.06); c.fill()
    if (kind === 'tree') { rr(c, -s * 0.06, -s * 0.4, s * 0.12, s * 0.4, s * 0.03); paint(c, P.wood, lw); for (const [dx, dy, k] of [[-0.16, -0.5, 0.2], [0.16, -0.52, 0.2], [0, -0.7, 0.26]]) { ell(c, dx * s, dy * s, k * s, k * s); paint(c, mix(P.leaf, '#ffffff', r * 0.12), lw) } }
    else if (kind === 'pine') { rr(c, -s * 0.05, -s * 0.2, s * 0.1, s * 0.2, 2); paint(c, P.wood, lw); for (const k of [0, 1, 2]) { poly(c, [[-s * (0.3 - k * 0.07), -s * (0.15 + k * 0.24)], [s * (0.3 - k * 0.07), -s * (0.15 + k * 0.24)], [0, -s * (0.52 + k * 0.24)]]); paint(c, shade(P.leaf, -0.12 + k * 0.06), lw) } }
    else if (kind === 'bush') { for (const [dx, k] of [[-0.2, 0.2], [0.2, 0.2], [0, 0.28]]) { ell(c, dx * s, -k * s * 0.9, k * s, k * s); paint(c, P.leaf, lw) } }
    else if (kind === 'mushroom') { rr(c, -s * 0.1, -s * 0.5, s * 0.2, s * 0.5, s * 0.08); paint(c, '#fff3e0', lw); c.beginPath(); c.arc(0, -s * 0.5, s * 0.36, Math.PI, 0); c.closePath(); paint(c, P.danger, lw); c.fillStyle = '#ffffff'; for (const [dx, dy] of [[-0.16, -0.62], [0.12, -0.7], [0.02, -0.56]]) { ell(c, dx * s, dy * s, s * 0.05, s * 0.05); c.fill() } }
    else if (kind === 'crystal') { poly(c, [[-s * 0.2, 0], [-s * 0.26, -s * 0.5], [0, -s], [s * 0.26, -s * 0.5], [s * 0.2, 0]]); paint(c, mix(P.accent, '#9ad8ff', 0.5), lw); poly(c, [[0, -s], [s * 0.26, -s * 0.5], [0, -s * 0.4]]); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill() }
    else if (kind === 'cactus') { rr(c, -s * 0.12, -s * 0.9, s * 0.24, s * 0.9, s * 0.12); paint(c, P.leaf, lw); rr(c, -s * 0.36, -s * 0.6, s * 0.14, s * 0.34, s * 0.07); paint(c, P.leaf, lw); rr(c, s * 0.2, -s * 0.72, s * 0.14, s * 0.3, s * 0.07); paint(c, P.leaf, lw) }
    else if (kind === 'rock') { poly(c, [[-s * 0.4, 0], [-s * 0.3, -s * 0.4], [0, -s * 0.6], [s * 0.34, -s * 0.36], [s * 0.42, 0]]); paint(c, P.rock, lw) }
    else if (kind === 'building' || kind === 'tower') {
      const w = s * (kind === 'tower' ? 0.34 : 0.5 + r * 0.2), col = kind === 'tower' ? P.rock : mix(P.scenery, look.night ? '#141433' : '#ffffff', 0.25 + r * 0.3)
      rr(c, -w / 2, -s, w, s, 3); paint(c, col, lw)
      if (kind === 'tower') { poly(c, [[-w * 0.7, -s], [w * 0.7, -s], [0, -s * 1.4]]); paint(c, P.danger, lw) }
      c.fillStyle = look.night ? P.accent : rgba('#ffffff', 0.7)
      const cols = kind === 'tower' ? 1 : 3, rows = Math.max(2, Math.floor(s / (w / 2.4)))
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) if (hash(seed * 7 + i * 3 + j) > (look.night ? 0.35 : 0.1)) c.fillRect(-w / 2 + (w / (cols + 0.5)) * (i + 0.45), -s + (s / (rows + 0.4)) * (j + 0.35), w / (cols * 2.2), s / (rows * 2.2))
    } else if (kind === 'coral') { c.lineCap = 'round'; for (const k of [-1, 0, 1]) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(k * s * 0.1, -s * 0.5, k * s * 0.34, -s * (0.8 - Math.abs(k) * 0.15)); c.lineWidth = s * 0.16; c.strokeStyle = kids ? ink : shade(P.scenery, -0.2); c.stroke(); c.lineWidth = s * 0.16 - lw * 2; c.strokeStyle = k ? P.scenery : P.danger; c.stroke() } }
    else if (kind === 'seaweed') { c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-s * 0.3, -s * 0.3, s * 0.3, -s * 0.6, 0, -s); c.lineWidth = s * 0.14; c.strokeStyle = P.leaf; c.stroke() }
    else if (kind === 'lamp') { rr(c, -s * 0.03, -s, s * 0.06, s, 2); paint(c, P.rock, lw); ell(c, 0, -s, s * 0.11, s * 0.11); paint(c, P.accent, lw) }
    else if (kind === 'books') { const cs = [P.danger, P.accent, P.leaf, mix(P.sky, '#4a7dff', 0.6)]; for (let i = 0; i < 3; i++) { rr(c, -s * (0.42 - i * 0.04), -s * (0.3 + i * 0.3), s * (0.84 - i * 0.08), s * 0.28, 3); paint(c, cs[(seed + i) % 4], lw) } }
    else if (kind === 'flower') { c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s * 0.6); c.lineWidth = s * 0.08; c.strokeStyle = P.leaf; c.stroke(); for (let i = 0; i < 5; i++) { ell(c, Math.cos((i / 5) * TAU) * s * 0.2, -s * 0.7 + Math.sin((i / 5) * TAU) * s * 0.2, s * 0.15, s * 0.15); c.fillStyle = [P.danger, '#ffffff', P.accent][seed % 3]; c.fill() } ell(c, 0, -s * 0.7, s * 0.12, s * 0.12); c.fillStyle = P.gold; c.fill() }
    c.restore()
  }
  function cloud(c, x, y, s) { c.fillStyle = look.night ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.92)'; for (const [dx, dy, k] of [[-0.5, 0.1, 0.3], [0, -0.1, 0.42], [0.5, 0.12, 0.28], [0, 0.2, 0.5]]) { ell(c, x + dx * s, y + dy * s * 0.6, k * s, k * s * 0.62); c.fill() } }

  function star(c, x, y, r, fill, lw) {
    c.beginPath()
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, k = i % 2 ? r * 0.46 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k) }
    c.closePath(); c.lineJoin = 'round'; c.fillStyle = fill || P.gold; c.fill()
    if (lw !== 0 && (kids || lw)) { c.lineWidth = lw || Math.max(1.5, r * 0.14); c.strokeStyle = fill === 'none' ? rgba(ink, 0.35) : ink; c.stroke() }
  }
  function heart(c, x, y, r, fill) {
    c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35); c.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.5, y - r * 0.1, x, y + r * 0.9)
    c.fillStyle = fill; c.fill(); if (kids) { c.lineWidth = Math.max(1.5, r * 0.16); c.strokeStyle = ink; c.stroke() }
  }
  // Награда финала: сундук (крышка откидывается, open 0..1), кубок или диплом.
  function reward(c, kind, x, y, s, open = 0) {
    const lw = Math.max(2, s * 0.03)
    c.save(); c.translate(x, y); c.lineJoin = 'round'
    c.fillStyle = 'rgba(0,0,0,.2)'; ell(c, 0, 0, s * 0.55, s * 0.09); c.fill()
    if (kind === 'cup') {
      rr(c, -s * 0.22, -s * 0.12, s * 0.44, s * 0.12, 4); paint(c, P.wood, lw); rr(c, -s * 0.05, -s * 0.34, s * 0.1, s * 0.24, 3); paint(c, P.gold, lw)
      for (const sd of [-1, 1]) { c.beginPath(); c.arc(sd * s * 0.3, -s * 0.62, s * 0.13, 0, TAU); c.lineWidth = s * 0.06; c.strokeStyle = kids ? ink : shade(P.gold, -0.2); c.stroke(); c.lineWidth = s * 0.06 - lw * 1.4; c.strokeStyle = P.gold; c.stroke() }
      c.beginPath(); c.moveTo(-s * 0.3, -s * 0.86); c.lineTo(s * 0.3, -s * 0.86); c.quadraticCurveTo(s * 0.28, -s * 0.36, 0, -s * 0.32); c.quadraticCurveTo(-s * 0.28, -s * 0.36, -s * 0.3, -s * 0.86); c.closePath(); paint(c, P.gold, lw)
      star(c, 0, -s * 0.62, s * 0.11, '#ffffff', 0)
    } else if (kind === 'diploma') {
      c.rotate(-0.06); rr(c, -s * 0.42, -s * 0.78, s * 0.84, s * 0.62, 6); paint(c, '#fffdf4', lw)
      c.fillStyle = rgba(ink, 0.25); for (let i = 0; i < 3; i++) c.fillRect(-s * 0.28, -s * (0.64 - i * 0.1), s * (0.56 - i * 0.1), s * 0.03)
      ell(c, s * 0.22, -s * 0.28, s * 0.1, s * 0.1); paint(c, P.danger, lw); star(c, s * 0.22, -s * 0.28, s * 0.06, P.gold, 0)
    } else {
      const lidA = -open * 1.15
      rr(c, -s * 0.45, -s * 0.46, s * 0.9, s * 0.46, s * 0.05); paint(c, P.wood, lw)
      if (open > 0.2) { c.fillStyle = rgba(P.gold, 0.9 * open); ell(c, 0, -s * 0.46, s * 0.36, s * 0.1); c.fill() }
      c.fillStyle = P.gold; c.fillRect(-s * 0.45, -s * 0.3, s * 0.9, s * 0.07); c.fillRect(-s * 0.06, -s * 0.46, s * 0.12, s * 0.46)
      c.save(); c.translate(-s * 0.45, -s * 0.46); c.rotate(lidA)
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -s * 0.16); c.quadraticCurveTo(s * 0.45, -s * 0.44, s * 0.9, -s * 0.16); c.lineTo(s * 0.9, 0); c.closePath(); paint(c, shade(P.wood, 0.12), lw)
      c.fillStyle = P.gold; c.fillRect(s * 0.39, -s * 0.3, s * 0.12, s * 0.3)
      c.restore()
      if (open < 0.5) { rr(c, -s * 0.07, -s * 0.52, s * 0.14, s * 0.16, 3); paint(c, P.gold, lw) }
    }
    c.restore()
  }

  // ---------- фон мира ----------
  // Один кадр без движения (вид хранит его картинкой): небо, светило, даль, земля, предметы. g: доля высоты до земли.
  function backdrop(c, w, h, o = {}) {
    const st = look.setting, g = h * (o.ground || 0.68), night = look.night
    const sky = c.createLinearGradient(0, 0, 0, g)
    sky.addColorStop(0, P.sky); sky.addColorStop(1, P.horizon)
    c.fillStyle = sky; c.fillRect(0, 0, w, h)
    const m = Math.min(w, h)
    if (st === 'library') return library(c, w, h, g, o.props === false || o.plain)
    if (st === 'school') return school(c, w, h, g)
    if (night || st === 'space') { c.fillStyle = '#ffffff'; for (let i = 0; i < 70; i++) { c.globalAlpha = 0.3 + hash(i) * 0.7; c.fillRect(hash(i + 100) * w, hash(i + 200) * g * 0.95, 1.5 + hash(i + 300) * 1.5, 1.5 + hash(i + 300) * 1.5) } c.globalAlpha = 1 }
    if (st === 'space') { ell(c, w * 0.78, g * 0.3, m * 0.13, m * 0.13); c.fillStyle = mix(P.scenery, '#ffffff', 0.2); c.fill(); c.beginPath(); c.ellipse(w * 0.78, g * 0.3, m * 0.22, m * 0.05, -0.3, 0, TAU); c.lineWidth = m * 0.012; c.strokeStyle = rgba(P.accent, 0.8); c.stroke() }
    else if (st === 'retro') { const gr = c.createLinearGradient(0, g * 0.25, 0, g); gr.addColorStop(0, P.accent); gr.addColorStop(1, P.danger); c.fillStyle = gr; ell(c, w * 0.5, g * 0.72, m * 0.26, m * 0.26); c.fill() }
    else if (st !== 'underwater') { ell(c, w * 0.8, g * 0.24, m * 0.085, m * 0.085); c.fillStyle = night ? '#e8ecff' : P.sun; c.fill(); if (!night) { c.fillStyle = rgba(P.sun, 0.25); ell(c, w * 0.8, g * 0.24, m * 0.14, m * 0.14); c.fill() } }
    if (st === 'underwater') { c.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 5; i++) { poly(c, [[w * (0.1 + i * 0.2), 0], [w * (0.18 + i * 0.2), 0], [w * (0.3 + i * 0.2), g], [w * (0.12 + i * 0.2), g]]); c.fill() } }
    // даль
    const far = (col, amp, base, freq, seed) => { c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w + 8; x += 8) c.lineTo(x, g - base * h - (Math.sin(x / w * freq + seed) * 0.5 + Math.sin(x / w * freq * 2.3 + seed * 2) * 0.25 + 0.75) * amp * h); c.lineTo(w, h); c.closePath(); c.fillStyle = col; c.fill() }
    if (st === 'modern' || st === 'cyberpunk') { for (let i = 0; i < 16; i++) { const bw = w * (0.05 + hash(i) * 0.05), bh = h * (0.12 + hash(i + 9) * 0.26), x = (i / 16) * w * 1.05 - bw * 0.3; c.fillStyle = mix(P.scenery, P.horizon, 0.55); c.fillRect(x, g - bh, bw, bh + 2); c.fillStyle = night ? rgba(P.accent, 0.55) : 'rgba(255,255,255,.35)'; for (let j = 0; j < 6; j++) if (hash(i * 11 + j) > 0.4) c.fillRect(x + bw * 0.2 + (j % 2) * bw * 0.36, g - bh + 8 + Math.floor(j / 2) * bh * 0.22, bw * 0.2, bh * 0.1) } }
    else if (st === 'retro') { c.fillStyle = P.ground; c.fillRect(0, g - 2, w, h - g + 2) }
    else { far(mix(P.scenery, P.horizon, 0.62), 0.11, 0.0, 7, 1.3); far(mix(P.scenery, P.horizon, 0.35), 0.07, -0.02, 11, 4.1) }
    if (st === 'medieval') { const cx = w * 0.24, cs = m * 0.2; c.fillStyle = mix(P.rock, P.horizon, 0.3); c.fillRect(cx - cs * 0.5, g - cs * 0.9, cs, cs * 0.9); for (const sd of [-1, 1]) { c.fillRect(cx + sd * cs * 0.5 - cs * 0.14, g - cs * 1.25, cs * 0.28, cs * 1.25); poly(c, [[cx + sd * cs * 0.5 - cs * 0.2, g - cs * 1.25], [cx + sd * cs * 0.5 + cs * 0.2, g - cs * 1.25], [cx + sd * cs * 0.5, g - cs * 1.6]]); c.fillStyle = mix(P.danger, P.horizon, 0.3); c.fill(); c.fillStyle = mix(P.rock, P.horizon, 0.3) } }
    // земля
    const gr = c.createLinearGradient(0, g, 0, h)
    gr.addColorStop(0, mix(P.ground, '#ffffff', night ? 0 : 0.12)); gr.addColorStop(1, shade(P.ground, -0.12))
    c.fillStyle = gr; c.fillRect(0, g, w, h - g)
    if (st === 'retro') { c.strokeStyle = rgba(P.danger, 0.7); c.lineWidth = 1.5; for (let i = -12; i <= 12; i++) { c.beginPath(); c.moveTo(w / 2 + i * w * 0.02, g); c.lineTo(w / 2 + i * w * 0.14, h); c.stroke() } for (let j = 1; j < 7; j++) { const y = g + (h - g) * Math.pow(j / 7, 1.8); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke() } }
    c.fillStyle = rgba(night ? '#000000' : '#ffffff', 0.1); for (let i = 0; i < 22; i++) { ell(c, hash(i + 40) * w, g + 8 + hash(i + 60) * (h - g - 10), 6 + hash(i) * 22, 2 + hash(i + 5) * 4); c.fill() }
    if (o.props === false) return
    // предметы мира по краям: середина остаётся под дорогу, карту или карточку.
    const kinds = { nature: ['tree', 'bush', 'flower', 'tree', 'rock'], medieval: ['pine', 'pine', 'rock', 'bush', 'tower'], fantasy: ['mushroom', 'crystal', 'tree', 'flower', 'mushroom'], cyberpunk: ['lamp', 'building', 'lamp'], retro: ['crystal', 'rock'], modern: ['tree', 'lamp', 'bush', 'building'], space: ['rock', 'crystal', 'rock'], underwater: ['coral', 'seaweed', 'rock', 'coral'], desert: ['cactus', 'rock', 'cactus'] }[st] || ['tree', 'bush']
    const n = o.count === undefined ? Math.round(w / 110) + 3 : o.count
    const list = []
    for (let i = 0; i < n; i++) { const fx = hash(i * 3 + 1), x = o.sides ? (i % 2 ? w * (1 - fx * 0.2) : w * fx * 0.2) : fx * w, d = hash(i * 5 + 2); list.push({ x, y: g + 6 + d * (h - g) * 0.5, s: (0.11 + d * 0.1) * Math.min(w, h * 1.2) * (o.scale || 1), k: kinds[i % kinds.length], i }) }
    list.sort((a, b) => a.y - b.y)
    for (const p of list) prop(c, p.k, p.x, p.y, p.s * (p.k === 'flower' || p.k === 'bush' || p.k === 'rock' ? 0.5 : 1), p.i)
  }
  // Библиотека: стена, арочные стеллажи с книгами, лампы, пол из досок.
  function library(c, w, h, g, plain) {
    const n = Math.max(3, Math.min(7, Math.round(w / 190))), gap = w / n, sw = gap * 0.74, top = g * 0.12
    const cols = [P.danger, P.accent, P.leaf, '#5a8dff', '#c66bff', '#ff9d5c', '#5cc8c0']
    for (let i = 0; i < n; i++) {
      const x = gap * i + (gap - sw) / 2
      c.beginPath(); c.moveTo(x, g); c.lineTo(x, top + sw / 2); c.arc(x + sw / 2, top + sw / 2, sw / 2, Math.PI, 0); c.lineTo(x + sw, g); c.closePath(); paint(c, P.scenery, 4)
      c.save(); c.clip()
      c.fillStyle = shade(P.scenery, -0.35); c.fillRect(x + sw * 0.08, top, sw * 0.84, g - top)
      const rows = Math.max(3, Math.floor((g - top) / (sw * 0.36))), rh = (g - top - sw * 0.2) / rows
      for (let r = 0; r < rows; r++) {
        const y = top + sw * 0.2 + r * rh
        let bx = x + sw * 0.1
        for (let k = 0; bx < x + sw * 0.9 - 4; k++) { const bw = sw * (0.045 + hash(i * 31 + r * 7 + k) * 0.05), bh = rh * (0.6 + hash(i * 17 + r * 3 + k) * 0.28); c.fillStyle = mix(cols[Math.floor(hash(i * 13 + r * 5 + k * 3) * cols.length)], '#2a1a14', 0.12); c.fillRect(bx, y + rh - bh - 4, bw - 1.5, bh); bx += bw }
        c.fillStyle = P.wood; c.fillRect(x, y + rh - 4, sw, 5)
      }
      c.restore()
    }
    const gl = c.createRadialGradient(w / 2, g * 0.1, 10, w / 2, g * 0.1, Math.max(w, h) * 0.75)
    gl.addColorStop(0, rgba(P.sun, 0.34)); gl.addColorStop(1, rgba(P.sun, 0))
    c.fillStyle = gl; c.fillRect(0, 0, w, h)
    const gr = c.createLinearGradient(0, g, 0, h); gr.addColorStop(0, mix(P.ground, '#ffffff', 0.1)); gr.addColorStop(1, shade(P.ground, -0.25))
    c.fillStyle = gr; c.fillRect(0, g, w, h - g)
    c.strokeStyle = rgba('#2a1a14', 0.25); c.lineWidth = 2; for (let j = 1; j < 5; j++) { const y = g + (h - g) * (j / 5); c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke() }
    if (plain) return
    c.fillStyle = rgba(P.danger, 0.85); rr(c, w * 0.2, g + (h - g) * 0.2, w * 0.6, (h - g) * 0.66, 20); c.fill(); c.strokeStyle = rgba(P.accent, 0.9); c.lineWidth = 4; rr(c, w * 0.2 + 10, g + (h - g) * 0.2 + 8, w * 0.6 - 20, (h - g) * 0.66 - 16, 14); c.stroke()
  }
  // Класс: стена, доска, окно, пол.
  function school(c, w, h, g) {
    c.fillStyle = P.horizon; c.fillRect(0, 0, w, g)
    const bw = Math.min(w * 0.6, h * 0.9), bx = w / 2 - bw / 2, by = g * 0.16, bh = g * 0.56
    rr(c, bx - 8, by - 8, bw + 16, bh + 16, 8); paint(c, P.wood, 3); rr(c, bx, by, bw, bh, 4); c.fillStyle = P.scenery; c.fill()
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2.5; c.lineCap = 'round'
    c.font = '700 ' + Math.round(bh * 0.2) + 'px ' + look.font; c.fillStyle = 'rgba(255,255,255,.75)'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('2 + 2 = 4', w / 2, by + bh * 0.34); c.fillText('A B C', w / 2, by + bh * 0.7)
    for (const sd of [-1, 1]) { const wx = w / 2 + sd * (bw / 2 + Math.min(w * 0.14, 130)), ww = Math.min(w * 0.12, 110); if (wx - ww / 2 < 6 || wx + ww / 2 > w - 6) continue; rr(c, wx - ww / 2, by, ww, bh * 0.8, 6); paint(c, mix(P.sky, '#ffffff', 0.2), 3); c.beginPath(); c.moveTo(wx, by); c.lineTo(wx, by + bh * 0.8); c.moveTo(wx - ww / 2, by + bh * 0.4); c.lineTo(wx + ww / 2, by + bh * 0.4); c.strokeStyle = kids ? ink : P.rock; c.lineWidth = 3; c.stroke() }
    const gr = c.createLinearGradient(0, g, 0, h); gr.addColorStop(0, mix(P.ground, '#ffffff', 0.15)); gr.addColorStop(1, shade(P.ground, -0.15))
    c.fillStyle = gr; c.fillRect(0, g, w, h - g); c.fillStyle = shade(P.ground, -0.3); c.fillRect(0, g - 5, w, 7)
  }
  return { mascot, prop, cloud, star, heart, reward, backdrop, ell, rr, poly, paint, P, ink, kids, hash }
}
