/*
 * look-ascii.js: стиль ASCII, прототип 24.11.2026 (стиль ещё не включён, решает владелец). Обычный скрипт после
 * golem-kit.js; look3d-ascii.js грузит его сам. Даёт Golem.ascii (A). Приём: кадр игры в малом разрешении
 * (2x2 точки на клетку), яркость клетки выбирает символ из рампы (символы отсортированы по доле закрашенных точек
 * в шрифте устройства), цвет клетки красит символ, резкий перепад яркости (в 3D и глубины: силуэты) даёт символ линии
 * | - / \ по направлению. Проходы на видеокарте: клетки и свет клеток (cols x rows точек, копейки) и символы во весь
 * экран (две выборки текстуры на точку, ореол ещё пять из крошечной цели света).
 *
 *   A.grid(w, h, dpr, { cell }) сетка: клетка в CSS px (по умолчанию от короткой стороны, 10..18), cols, rows;
 *   A.atlas({ ramp, cell, font, weight }) атлас символов: рампа по возрастанию плотности, потом все печатные ASCII;
 *   A.rampOf(chars) номера символов набора в атласе по плотности (для своих рамп: фигуры, вода);
 *   A.layer(cols, rows) слой поверх кадра: put, text, sprite (рисунок символами), points (облако точек фигуры с
 *     глубиной и рампой, приём «фигура из символов»), outline (край фигуры символами); пустая клетка слоя пропускает кадр;
 *   A.screen(canvas, opts) для чистого canvas 2D: рисуйте в s.ctx (координаты CSS px холста), слой s.layer, в конце
 *     кадра s.present(). Без WebGL кадр рисуется fillText по клеткам (медленнее, тот же вид);
 *   A.VERT, A.FRAG_CELLS, A.FRAG_GLYPHS, A.uniforms(...) шейдеры для прохода three (look3d-ascii.js).
 *
 * Настройки вида (opts): ramp ('classic' | 'soft' | 'letters' | 'blocks' | своя строка), color (0 один цвет tint, 1 цвет
 * кадра), tint, edges (порог линий, 0 без них), glow (ореол), bg (фон), black и gamma (какие клетки пустые, контраст),
 * cell (клетка в CSS px), sub (точек кадра на клетку по стороне), maxDpr; в 3D ещё depth (порог силуэтов) и sky.
 * Стенд: demo-ascii.html (2D, 3D набора, фигура из символов demo-ascii-koi.js, плитка окна стилей).
 */
;(function (root) {
  'use strict'
  const G = root.Golem || (root.Golem = {})
  if (G.ascii) return
  const warn = (where, e) => { try { console.warn('[golem-kit] look-ascii ' + where, e) } catch (_) {} }
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d)
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

  // ---------- символы ----------

  const FONT = 'Menlo, Consolas, "DejaVu Sans Mono", "Roboto Mono", "Droid Sans Mono", "Courier New", monospace'
  // Рампы: порядок не важен, атлас сортирует по замеру в шрифте устройства. Пробел всегда первый (пустая клетка).
  const RAMPS = {
    classic: ' .:-=+*#%@',
    soft: ' .,:;~-=+<>*',
    letters: ' .,:;il1tfjrxzuoaeSZNB#$@',
    blocks: ' .:░▒▓█',
  }
  const EDGES = '|-/\\'
  const PRINTABLE = (() => { let s = ''; for (let i = 32; i < 127; i++) s += String.fromCharCode(i); return s })()
  const DEFAULTS = { ramp: 'soft', color: 1, tint: '#9fe8b0', edges: 0.6, glow: 0.35, bg: '#07080c', black: 0.06, gamma: 0.8, sub: 2, weight: 700, sky: 'scene' }

  const canvasOf = (w, h) => {
    const c = root.document ? root.document.createElement('canvas') : null
    if (c) { c.width = w; c.height = h }
    return c
  }
  const rgbOf = (hex) => { const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  const rgb01 = (hex) => rgbOf(hex).map((v) => v / 255)

  // Доля закрашенных точек символа (0..1) в шрифте устройства: по ней рампа идёт от пустого к плотному.
  const covers = new Map()
  let probe = null
  function cover(ch, font, weight) {
    const key = weight + '|' + font + '|' + ch
    if (covers.has(key)) return covers.get(key)
    let v = ch === ' ' ? 0 : 0.5
    try {
      if (!probe) probe = canvasOf(24, 40)
      const x = probe.getContext('2d', { willReadFrequently: true })
      x.clearRect(0, 0, 24, 40)
      x.font = weight + ' 36px ' + font
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
      x.fillText(ch, 12, 21)
      const d = x.getImageData(0, 0, 24, 40).data
      let s = 0
      for (let i = 3; i < d.length; i += 4) s += d[i]
      v = s / (255 * 24 * 40)
    } catch (e) { warn('cover', e) }
    covers.set(key, v)
    return v
  }
  const rampChars = (r) => {
    const s = RAMPS[r] || (typeof r === 'string' && r.length > 1 ? r : RAMPS[DEFAULTS.ramp])
    return [...new Set([' ', ...s])]
  }
  const sortByCover = (chars, font, weight) => chars.slice().sort((a, b) => cover(a, font, weight) - cover(b, font, weight))

  // Атлас: первые rampN символов рампа по плотности (номер = ступень яркости), дальше печатные ASCII и свои символы.
  // Порядок не зависит от размера клетки: номера символов слоя живут дольше атласа (пересборка при смене размера).
  function atlas(o) {
    o = o || {}
    const font = o.font || FONT, weight = o.weight || DEFAULTS.weight
    const ramp = sortByCover(rampChars(o.ramp || DEFAULTS.ramp), font, weight)
    const rest = [...PRINTABLE, ...(o.extra || '')].filter((ch, i, a) => !ramp.includes(ch) && a.indexOf(ch) === i)
    const chars = ramp.concat(rest)
    const cw = Math.max(2, Math.round(num(o.cw, 8))), ch = Math.max(3, Math.round(num(o.ch, 14)))
    const cols = 16, rows = Math.ceil(chars.length / cols)
    const c = canvasOf(cols * cw, rows * ch)
    const index = new Map()
    chars.forEach((s, i) => index.set(s, i))
    if (c) {
      const x = c.getContext('2d')
      x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height)
      x.font = weight + ' ' + Math.max(3, Math.round(ch * 0.9)) + 'px ' + font
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'
      chars.forEach((s, i) => { if (s !== ' ') x.fillText(s, (i % cols) * cw + cw / 2, Math.floor(i / cols) * ch + ch * 0.54) })
    }
    const at = (s) => (index.has(s) ? index.get(s) : 0)
    return { canvas: c, cw, ch, cols, rows, n: chars.length, rampN: ramp.length, chars, index, at, edges: [...EDGES].map(at), font, weight, ramp: ramp.join('') }
  }
  // Номера символов набора в атласе, от пустого к плотному (своя рампа фигуры или воды).
  function rampOf(at, chars, font, weight) {
    return sortByCover(rampChars(chars), font || at.font, weight || at.weight).map((s) => at.at(s))
  }

  // Сетка: клетка в CSS px (по умолчанию короткая сторона / 34, от 10 до 18), в точках устройства целая.
  function grid(w, h, dpr, o) {
    o = o || {}
    const css = num(o.cell, clamp(Math.round(Math.min(w, h) / 34), 10, 18))
    const d = num(dpr, 1) || 1
    const ch = Math.max(4, Math.round(css * d)), cw = Math.max(3, Math.round(css * d * num(o.aspect, 0.6)))
    const W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d))
    const cols = Math.ceil(W / cw), rows = Math.ceil(H / ch)
    return { W, H, cw, ch, cols, rows, off: H - rows * ch, css }
  }

  // ---------- слой: символы поверх кадра ----------

  // Клетка слоя: r, g, b и номер символа + 1 (0: пусто, кадр виден). r считается сверху.
  function layer(cols, rows, at) {
    const data = new Uint8Array(cols * rows * 4), depth = new Float32Array(cols * rows).fill(Infinity)
    const L = { cols, rows, data, depth, at, dirty: true }
    const colOf = (c) => (Array.isArray(c) ? c : rgb01(c || '#ffffff'))
    L.clear = () => { data.fill(0); depth.fill(Infinity); L.dirty = true; return L }
    // put(c, r, символ или номер, цвет '#hex' или [0..1 x3], глубина): ближняя глубина побеждает.
    // putRgb(c, r, номер символа, r, g, b 0..1, глубина): то же без массивов (тысячи точек фигуры на кадр).
    L.putRgb = (c, r, g, R, Gc, B, z) => {
      c = Math.floor(c); r = Math.floor(r)
      if (c < 0 || r < 0 || c >= cols || r >= rows) return false
      const i = (rows - 1 - r) * cols + c, zz = num(z, -Infinity)
      if (zz > depth[i]) return false
      depth[i] = zz
      data[i * 4] = clamp(R * 255, 0, 255); data[i * 4 + 1] = clamp(Gc * 255, 0, 255); data[i * 4 + 2] = clamp(B * 255, 0, 255)
      data[i * 4 + 3] = g + 1
      L.dirty = true
      return true
    }
    L.put = (c, r, s, col, z) => {
      const k = colOf(col)
      return L.putRgb(c, r, typeof s === 'number' ? s : at.at(s), k[0], k[1], k[2], z)
    }
    L.text = (c, r, str, col) => { [...String(str)].forEach((s, k) => L.put(c + k, r, s, col)); return L }
    // sprite(c, r, рисунок, цвета): рисунок строками; цвета '#hex' или { символ: '#hex' }; пробел прозрачный.
    L.sprite = (c, r, art, colors, z) => {
      const lines = Array.isArray(art) ? art : String(art).replace(/^\n/, '').split('\n')
      lines.forEach((line, y) => [...line].forEach((s, x) => {
        if (s === ' ') return
        const col = typeof colors === 'string' || Array.isArray(colors) ? colors : (colors && (colors[s] || colors['*'])) || '#ffffff'
        L.put(c + x, r + y, s, col, z)
      }))
      return L
    }
    // points(n, x, y, z, lum, rgb, ramp): облако точек фигуры в клетках (x, y дробные, сверху), ближняя точка
    // побеждает, яркость 0..1 выбирает символ рампы, rgb Float32Array по 3 на точку. Возвращает занятые клетки.
    L.points = (n, x, y, z, lum, rgb, ramp, own) => {
      const R = ramp || rampOf(at, 'letters'), top = R.length - 1
      for (let p = 0; p < n; p++) {
        const g = R[clamp(Math.round(lum[p] * top), 1, top)]
        if (L.putRgb(x[p], y[p], g, rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2], z[p]) && own) own[(rows - 1 - Math.floor(y[p])) * cols + Math.floor(x[p])] = 1
      }
      return L
    }
    // outline(own, k): край фигуры (клетки own, сосед снаружи пустой) символами / \ ( ) _ -, цвет темнее на k,
    // часть края пропускается (рваная линия держит форму живой, как у штриха карандашом).
    L.outline = (own, k, gaps, seed) => {
      const get = (c, r) => c >= 0 && r >= 0 && c < cols && r < rows && own[(rows - 1 - r) * cols + c]
      let s = (seed | 0) || 1
      const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff }
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        if (!get(c, r)) continue
        const up = !get(c, r - 1), dn = !get(c, r + 1), lf = !get(c - 1, r), rt = !get(c + 1, r)
        if (!(up || dn || lf || rt) || rnd() < num(gaps, 0.12)) continue
        const g = lf && up ? '/' : lf && dn ? '\\' : rt && up ? '\\' : rt && dn ? '/' : lf ? '(' : rt ? ')' : dn ? '_' : '-'
        const i = ((rows - 1 - r) * cols + c) * 4
        data[i + 3] = at.at(g) + 1
        for (let q = 0; q < 3; q++) data[i + q] = data[i + q] * num(k, 0.8)
      }
      L.dirty = true
      return L
    }
    return L
  }

  // ---------- шейдеры (GLSL ES 1.0: WebGL 1 и three) ----------

  const VERT = 'attribute vec3 position;\nvoid main() { gl_Position = vec4(position.xy, 0.0, 1.0); }'
  const VERT_THREE = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }'
  // Проход клеток: на клетку одна точка цели cols x rows. a = номер символа / 255, rgb = цвет символа.
  const FRAG_CELLS = [
    'uniform sampler2D tScene;',
    'uniform sampler2D tLayer;',
    'uniform sampler2D tDepth;',
    'uniform vec2 uCells;',
    'uniform vec2 uCellPx;',
    'uniform vec2 uCanvas;',
    'uniform float uOff;',
    'uniform float uRampN;',
    'uniform vec4 uEdge;',
    'uniform float uEdgeK;',
    'uniform float uBlack;',
    'uniform float uGamma;',
    'uniform float uColor;',
    'uniform vec3 uTint;',
    'uniform float uLayer;',
    'uniform float uSky;',
    'uniform float uDepthK;',
    'uniform vec2 uClip;',
    'float lumOf(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }',
    'vec2 uvOf(vec2 c) { return vec2(c.x * uCellPx.x / uCanvas.x, (c.y * uCellPx.y + uOff) / uCanvas.y); }',
    'float L(vec2 c) { return lumOf(texture2D(tScene, uvOf(c)).rgb); }',
    'float Z(vec2 c) { float d = texture2D(tDepth, uvOf(c)).r; return uClip.x * uClip.y / (uClip.y - d * (uClip.y - uClip.x)); }',
    // Символ линии по направлению перепада (gx, gy): линия идёт поперёк перепада.
    'float edgeGlyph(float gx, float gy) {',
    '  float t = atan(gy / uCellPx.y, gx / uCellPx.x);',
    '  if (t < 0.0) t += 3.14159265;',
    '  float k = floor(t / 0.78539816 + 0.5);',
    '  return k < 0.5 || k > 3.5 ? uEdge.x : k < 1.5 ? uEdge.w : k < 2.5 ? uEdge.y : uEdge.z;',
    '}',
    'void main() {',
    '  vec2 cell = floor(gl_FragCoord.xy);',
    '  vec4 lay = texture2D(tLayer, (cell + 0.5) / uCells);',
    '  if (uLayer > 0.5 && lay.a > 0.5 / 255.0) {',
    '#ifdef GLOW_OUT',
    '    gl_FragColor = vec4(lay.a > 1.5 / 255.0 ? lay.rgb * 0.5 : vec3(0.0), 1.0);',
    '#else',
    '    gl_FragColor = vec4(lay.rgb, lay.a - 1.0 / 255.0);',
    '#endif',
    '    return;',
    '  }',
    '  vec2 c0 = cell + 0.5;',
    '  vec3 src = 0.25 * (texture2D(tScene, uvOf(c0 + vec2(-0.25, -0.25))).rgb + texture2D(tScene, uvOf(c0 + vec2(0.25, -0.25))).rgb',
    '    + texture2D(tScene, uvOf(c0 + vec2(-0.25, 0.25))).rgb + texture2D(tScene, uvOf(c0 + vec2(0.25, 0.25))).rgb);',
    '  float l = clamp((lumOf(src) - uBlack) / max(1.0 - uBlack, 0.001), 0.0, 1.0);',
    '  if (uSky > 0.5 && texture2D(tDepth, uvOf(c0)).r > 0.99999) l *= uSky > 1.5 ? 0.0 : 0.4;',
    '  l = pow(l, uGamma);',
    '  float g = floor(l * (uRampN - 1.0) + 0.5);',
    '  bool edge = false;',
    // Край по глубине (3D): силуэт ближнего предмета линией на его стороне, даже если цвет как у фона.
    '  if (uDepthK > 0.0) {',
    '    float zc = Z(c0);',
    '    float a = Z(c0 + vec2(-1.0, 1.0)) / zc, b = Z(c0 + vec2(0.0, 1.0)) / zc, c = Z(c0 + vec2(1.0, 1.0)) / zc;',
    '    float d = Z(c0 + vec2(-1.0, 0.0)) / zc, f = Z(c0 + vec2(1.0, 0.0)) / zc;',
    '    float e = Z(c0 + vec2(-1.0, -1.0)) / zc, h = Z(c0 + vec2(0.0, -1.0)) / zc, i = Z(c0 + vec2(1.0, -1.0)) / zc;',
    '    float gx = (c + 2.0 * f + i) - (a + 2.0 * d + e), gy = (a + 2.0 * b + c) - (e + 2.0 * h + i);',
    '    if (length(vec2(gx, gy)) > uDepthK && (a + b + c + d + f + e + h + i) > 8.0) { g = edgeGlyph(gx, gy); edge = true; }',
    '  }',
    // Край по яркости: линия только на светлой стороне перепада (иначе линии двоятся).
    '  if (!edge && uEdgeK > 0.0 && l > 0.04) {',
    '    float a = L(c0 + vec2(-1.0, 1.0)), b = L(c0 + vec2(0.0, 1.0)), c = L(c0 + vec2(1.0, 1.0));',
    '    float d = L(c0 + vec2(-1.0, 0.0)), f = L(c0 + vec2(1.0, 0.0));',
    '    float e = L(c0 + vec2(-1.0, -1.0)), h = L(c0 + vec2(0.0, -1.0)), i = L(c0 + vec2(1.0, -1.0));',
    '    float gx = (c + 2.0 * f + i) - (a + 2.0 * d + e);',
    '    float gy = (a + 2.0 * b + c) - (e + 2.0 * h + i);',
    '    float mean = (a + b + c + d + f + e + h + i) * 0.125;',
    '    if (length(vec2(gx, gy)) > uEdgeK && lumOf(src) >= mean) { g = edgeGlyph(gx, gy); edge = true; }',
    '  }',
    '  float m = max(src.r, max(src.g, src.b));',
    '  vec3 hue = mix(vec3(1.0), src / max(m, 0.001), smoothstep(0.03, 0.2, m));',
    '  vec3 col = mix(uTint, hue, uColor) * (edge ? max(0.8, l) : mix(0.45, 1.0, l));',
    '#ifdef GLOW_OUT',
    '  gl_FragColor = vec4(col * (g < 0.5 ? 0.0 : g < uRampN ? g / (uRampN - 1.0) : 0.45), 1.0);',
    '#else',
    '  gl_FragColor = vec4(g < 0.5 ? col * l : col, g / 255.0);',
    '#endif',
    '}',
  ].join('\n')
  // Проход символов: клетка, точка внутри клетки, символ из атласа (ближайший сосед), ореол: свет клеток
  // (цвет на плотность символа, цель cols x rows) рядом и на полторы клетки по диагоналям.
  const FRAG_GLYPHS = [
    'uniform sampler2D tCells;',
    'uniform sampler2D tGlow;',
    'uniform sampler2D tAtlas;',
    'uniform vec2 uCells;',
    'uniform vec2 uCellPx;',
    'uniform vec2 uAtlasGrid;',
    'uniform vec2 uAtlasPx;',
    'uniform float uOff;',
    'uniform vec3 uBg;',
    'uniform float uGlow;',
    'void main() {',
    '  vec2 p = vec2(gl_FragCoord.x, gl_FragCoord.y - uOff);',
    '  vec2 cell = floor(p / uCellPx);',
    '  vec2 inC = p - cell * uCellPx;',
    '  vec4 c = texture2D(tCells, (cell + 0.5) / uCells);',
    '  float gi = floor(c.a * 255.0 + 0.5);',
    '  float gc = mod(gi, uAtlasGrid.x), gr = floor(gi / uAtlasGrid.x);',
    '  vec2 a = vec2(gc * uCellPx.x + inC.x, (gr + 1.0) * uCellPx.y - inC.y);',
    '  float m = texture2D(tAtlas, vec2(a.x / uAtlasPx.x, 1.0 - a.y / uAtlasPx.y)).r;',
    '  vec3 glow = vec3(0.0);',
    '  if (uGlow > 0.0) {',
    '    vec2 gu = p / (uCells * uCellPx), d = 1.5 / uCells;',
    '    vec3 far = texture2D(tGlow, gu + d).rgb + texture2D(tGlow, gu - d).rgb + texture2D(tGlow, gu + vec2(d.x, -d.y)).rgb + texture2D(tGlow, gu - vec2(d.x, -d.y)).rgb;',
    '    glow = (texture2D(tGlow, gu).rgb * 0.6 + far * 0.125) * uGlow;',
    '  }',
    '  gl_FragColor = vec4(uBg + c.rgb * m + glow, 1.0);',
    '}',
  ].join('\n')

  // Значения униформ из настроек и сетки (общие для WebGL 1 и three).
  function uniforms(o, g, at) {
    const sky = o.sky === 'blank' ? 2 : o.sky === 'dim' ? 1 : 0
    return {
      uCells: [g.cols, g.rows], uCellPx: [g.cw, g.ch], uCanvas: [g.W, g.H], uOff: g.off,
      uRampN: at.rampN, uEdge: at.edges, uEdgeK: num(o.edges, DEFAULTS.edges), uBlack: num(o.black, DEFAULTS.black),
      uGamma: num(o.gamma, DEFAULTS.gamma), uColor: num(o.color, DEFAULTS.color), uTint: rgb01(o.tint || DEFAULTS.tint),
      uSky: sky, uDepthK: num(o.depth, 0), uClip: [0.1, 100], uAtlasGrid: [at.cols, at.rows], uAtlasPx: [at.cols * at.cw, at.rows * at.ch],
      uBg: rgb01(o.bg || DEFAULTS.bg), uGlow: num(o.glow, DEFAULTS.glow),
    }
  }

  // ---------- чистый canvas 2D ----------

  function compile(gl, vs, fs, defs) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s }
    const pre = (defs || '') + '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n'
    const p = gl.createProgram()
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, pre + fs))
    gl.bindAttribLocation(p, 0, 'position')
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
    const loc = {}
    return { p, u: (name) => (name in loc ? loc[name] : (loc[name] = gl.getUniformLocation(p, name))) }
  }
  function texture(gl, filter) {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  function setUniforms(gl, prog, u) {
    for (const k in u) {
      const l = prog.u(k), v = u[k]
      if (!l) continue
      if (typeof v === 'number') gl.uniform1f(l, v)
      else if (v.length === 2) gl.uniform2fv(l, v)
      else if (v.length === 3) gl.uniform3fv(l, v)
      else if (v.length === 4) gl.uniform4fv(l, v)
    }
  }

  // screen(canvas, opts): холст во весь свой CSS-размер. s.ctx рисует кадр в координатах CSS px холста (s.w x s.h),
  // s.layer символы поверх, s.cell(x, y) клетка точки игры, s.present() в конце кадра; s.stats.ms время прохода.
  function screen(canvas, o) {
    o = Object.assign({}, DEFAULTS, o || {})
    const src = canvasOf(2, 2), ctx = src.getContext('2d', { willReadFrequently: !!o.cpu })
    let gl = null
    if (!o.cpu) { try { gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false }) } catch (e) { warn('webgl', e) } }
    const ctx2 = gl ? null : canvas.getContext('2d')
    const s = { ctx, w: 1, h: 1, cols: 1, rows: 1, layer: null, atlas: null, grid: null, gl: !!gl, stats: { ms: 0 }, opts: o }
    let P1 = null, P1g = null, P2 = null, tScene = null, tLayer = null, tCells = null, tGlow = null, tAtlas = null, fbo = null, fboG = null, atKey = ''
    if (gl) {
      try {
        P1 = compile(gl, VERT, FRAG_CELLS); P1g = compile(gl, VERT, FRAG_CELLS, '#define GLOW_OUT\n'); P2 = compile(gl, VERT, FRAG_GLYPHS)
        const buf = gl.createBuffer()
        gl.bindBuffer(gl.ARRAY_BUFFER, buf)
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW)
        gl.enableVertexAttribArray(0)
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
        tScene = texture(gl, gl.LINEAR); tLayer = texture(gl, gl.NEAREST); tCells = texture(gl, gl.NEAREST); tGlow = texture(gl, gl.LINEAR); tAtlas = texture(gl, gl.NEAREST)
        fbo = gl.createFramebuffer(); fboG = gl.createFramebuffer()
      } catch (e) { warn('shader', e); gl = null; s.gl = false }
    }
    function resize() {
      const w = canvas.clientWidth || root.innerWidth || 1, h = canvas.clientHeight || root.innerHeight || 1
      const dpr = Math.min(root.devicePixelRatio || 1, num(o.maxDpr, 2))
      const g = grid(w, h, dpr, o)
      const key = g.cw + 'x' + g.ch
      if (s.grid && s.grid.W === g.W && s.grid.H === g.H && s.grid.cw === g.cw && s.grid.ch === g.ch) return
      s.grid = g; s.w = w; s.h = h; s.cols = g.cols; s.rows = g.rows
      canvas.width = g.W; canvas.height = g.H
      src.width = g.cols * o.sub; src.height = g.rows * o.sub
      if (key !== atKey || !s.atlas) { s.atlas = atlas({ ramp: o.ramp, cw: g.cw, ch: g.ch, font: o.font, weight: o.weight, extra: o.extra }); atKey = key }
      s.layer = layer(g.cols, g.rows, s.atlas)
      if (gl) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
        gl.bindTexture(gl.TEXTURE_2D, tAtlas)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s.atlas.canvas)
        for (const [t, f] of [[tCells, fbo], [tGlow, fboG]]) {
          gl.bindTexture(gl.TEXTURE_2D, t)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, g.cols, g.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
          gl.bindFramebuffer(gl.FRAMEBUFFER, f)
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      }
    }
    // Кадр рисуется в координатах CSS px холста; перед кадром игра зовёт s.begin() (размер, очистка, масштаб).
    // Малый холст кадра покрывает ровно холст игры: sub x sub точек на клетку.
    s.begin = () => {
      resize()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, src.width, src.height)
      ctx.setTransform(src.width / s.w, 0, 0, src.height / s.h, 0, 0)
      s.layer.clear()
      return ctx
    }
    s.cell = (x, y) => ({ c: Math.floor((x * s.grid.W / s.w) / s.grid.cw), r: Math.floor((y * s.grid.H / s.h) / s.grid.ch) })
    s.present = () => {
      const t0 = root.performance ? root.performance.now() : 0
      if (gl) drawGl(); else drawCpu()
      s.stats.ms = (root.performance ? root.performance.now() : 0) - t0
    }
    function drawGl() {
      const g = s.grid, u = uniforms(o, g, s.atlas)
      gl.disable(gl.BLEND)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tScene)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tLayer)
      if (s.layer.dirty) {
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, g.cols, g.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, s.layer.data)
        s.layer.dirty = false
      }
      const u1 = Object.assign({}, u, { uLayer: 1, uSky: 0 })
      gl.viewport(0, 0, g.cols, g.rows)
      for (const [prog, f] of u.uGlow > 0 ? [[P1, fbo], [P1g, fboG]] : [[P1, fbo]]) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f)
        gl.useProgram(prog.p)
        gl.uniform1i(prog.u('tScene'), 0); gl.uniform1i(prog.u('tLayer'), 1); gl.uniform1i(prog.u('tDepth'), 0)
        setUniforms(gl, prog, u1)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.viewport(0, 0, g.W, g.H)
      gl.useProgram(P2.p)
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tCells)
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tAtlas)
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tGlow)
      gl.uniform1i(P2.u('tCells'), 2); gl.uniform1i(P2.u('tAtlas'), 3); gl.uniform1i(P2.u('tGlow'), 4)
      setUniforms(gl, P2, u)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    // Без WebGL: средняя яркость клетки и fillText. Медленнее (тысячи вызовов), вид тот же без линий и ореола.
    function drawCpu() {
      const g = s.grid, at = s.atlas, d = ctx.getImageData(0, 0, src.width, src.height).data, sw = src.width, k = o.sub
      const bg = o.bg || DEFAULTS.bg, black = num(o.black, DEFAULTS.black), gamma = num(o.gamma, DEFAULTS.gamma)
      ctx2.fillStyle = bg; ctx2.fillRect(0, 0, g.W, g.H)
      ctx2.font = at.weight + ' ' + Math.round(g.ch * 0.9) + 'px ' + at.font
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle'
      for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
        const li = ((g.rows - 1 - r) * g.cols + c) * 4, ly = s.layer.data
        let ch, col
        if (ly[li + 3]) { ch = at.chars[ly[li + 3] - 1]; col = 'rgb(' + ly[li] + ',' + ly[li + 1] + ',' + ly[li + 2] + ')' }
        else {
          let R = 0, Gg = 0, B = 0
          for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) { const i = ((r * k + y) * sw + c * k + x) * 4; R += d[i]; Gg += d[i + 1]; B += d[i + 2] }
          R /= k * k * 255; Gg /= k * k * 255; B /= k * k * 255
          const l = Math.pow(clamp((R * 0.299 + Gg * 0.587 + B * 0.114 - black) / (1 - black), 0, 1), gamma)
          const gi = Math.round(l * (at.rampN - 1))
          if (!gi) continue
          const m = Math.max(R, Gg, B, 0.001), f = (0.45 + 0.55 * l) * 255 / m
          ch = at.chars[gi]; col = 'rgb(' + (R * f | 0) + ',' + (Gg * f | 0) + ',' + (B * f | 0) + ')'
        }
        if (ch === ' ') continue
        ctx2.fillStyle = col
        ctx2.fillText(ch, c * g.cw + g.cw / 2, r * g.ch + g.ch * 0.54)
      }
    }
    resize()
    return s
  }

  G.ascii = { DEFAULTS, RAMPS, FONT, atlas, rampOf, grid, layer, screen, uniforms, cover, VERT, VERT_THREE, FRAG_CELLS, FRAG_GLYPHS, rgb01 }
})(typeof window !== 'undefined' ? window : this)
