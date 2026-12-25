/*
 * genre-rpg-view.js: вид движка genre-rpg.js на Phaser и look2d, две камеры темы (theme.camera) через одну проекцию
 * genre-iso.js: three4 сверху в три четверти и iso изометрия.
 *
 * three4: мир главы двумя картинками (земля и то, что поверх персонажей: genre-rpg-tiles.js), глубина по нижнему
 * краю. iso: пол одной картинкой ромбами, стены и укрытия отдельными блоками с глубиной (x + y): блок перед героем
 * его закрывает, силуэт героя и врагов за стеной просвечивает; спрайты в 8 сторон (5 строк листа и зеркало).
 * В обоих видах: герой, враги и вожак листами кадров (genre-rpg-art.js), тени, полоски здоровья, круги и линии
 * предупреждения ударов, дуга удара, пули героя и врагов, добыча с цветом редкости, ящики, сундук, ворота вожака,
 * стрелка к цели, туман неразведанного, время суток (тёмный слой и пятна света героя, факелов, ламп, пуль и редкой
 * добычи: приём CanvasModulate и PointLight2D из демо Godot lights_and_shadows). Камера ведёт героя с запасом по
 * взгляду и не выходит за края мира. Отклик на каждое событие боя: L.juice, звук темы или набора.
 *
 *   const V = makeView(scene, L, T, eng, icons)   V.build(sim)  V.update(dt)  V.feel(e)  V.add(obj, at)
 *   V.menu(on), V.tour(x, y): фон главного меню (туман прозрачнее, камера сдвинута от героя на x, y клеток)
 *   V.proj проекция, V.pointer() -> { x, y } клетка мира под указателем, V.takeTap() -> клетка касания по карте
 */
import { makeChars, FRAMES, COLS, rowOf } from './genre-rpg-art.js'
import { paintGround, lightCanvas, isoBlock, gunCanvas, GUN_TIP, RARITY_COLORS, mapColors } from './genre-rpg-tiles.js'
import { DARK } from './genre-rpg-theme.js'
import { canvas } from './genre-side-art.js'
import { topProj, isoProj, sector8, screenAngle } from './genre-iso.js'
import { WALL, PILLAR } from './genre-rpg-world.js'

export function layoutOf(W, H, L, iso) {
  const retro = !!L.look.retro, u = Math.max(1, L.unit || 1)
  let ts = retro ? 16 : H > W ? W / 8.5 : H / 9.5
  if (!retro) ts = Math.max(12, Math.floor(ts / u) * u)
  // Изометрия: ромб клетки 2hw x hw, hw чётное число пикселей рисунка.
  const hw = Math.max(2 * u, Math.round((ts * 0.8) / (2 * u)) * 2 * u)
  return { ts, hw, portrait: H > W * 1.05, iso: !!iso }
}
const PEEK = 0.5, MARGIN = 0.45 // под главным меню: прозрачность тумана, выход камеры за край карты (доля экрана)
const STEP = { forest: 'step_grass', cave: 'step_stone', dungeon: 'step_stone', ruins: 'step_stone', station: 'step_metal' }
const hash = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 }

// Куда поставить героя под главным меню: середина самой большой пустой полосы экрана (по высоте или по ширине) между
// надписями и кнопками меню. rects: { left, top, right, bottom } в точках экрана W x H. Ответ: доли экрана fx, fy.
export function menuSpot(rects, W, H) {
  const list = (rects || []).filter((r) => r && r.right > r.left && r.bottom > r.top)
  if (!list.length || !(W > 0 && H > 0)) return { fx: 0.5, fy: 0.5 }
  const gap = (lo, hi, size) => {
    const spans = list.map((r) => [Math.max(0, r[lo]), Math.min(size, r[hi])]).sort((a, b) => a[0] - b[0])
    let best = { len: 0, mid: 0.5 }, at = 0
    for (const [a, b] of spans.concat([[size, size]])) { if (a - at > best.len) best = { len: a - at, mid: (at + a) / 2 / size }; at = Math.max(at, b) }
    return best
  }
  const gy = gap('top', 'bottom', H), gx = gap('left', 'right', W), k = (v) => Math.max(0.15, Math.min(0.85, v))
  return gy.len * W >= gx.len * H ? { fx: 0.5, fy: k(gy.mid) } : { fx: k(gx.mid), fy: 0.55 }
}

export function makeView(scene, L, T, eng, icons) {
  const Ph = globalThis.Phaser, VW = scene.scale.width, VH = scene.scale.height, iso = T.camera === 'iso'
  const { ts, hw } = layoutOf(VW, VH, L, iso)
  const Pal = L.palette, J = L.juice, hex = (c) => Ph.Display.Color.HexStringToColor(c).color
  const pix = L.look.style2d === 'pixel' || !!L.look.retro, u = Math.max(1, L.unit || 1), low = !!eng.low
  const P = iso ? isoProj(hw) : topProj(ts), X = P.x, Y = P.y, [EX, EY] = P.ellipse(1), BH = iso ? Math.max(u, Math.round((hw * 1.1) / u) * u) : 0
  const depthOf = (x, y) => 100 + (iso ? (x + y) * 0.5 : y)
  const snap = (v) => (pix ? Math.round(v / u) * u : v)
  const A = makeChars(scene, L, T, ts), cam = scene.cameras.main, ADD = Ph.BlendModes.ADD
  const tex = (key, make) => { if (!scene.textures.exists(key)) scene.textures.addCanvas(key, make()); return key }
  const pixel = (c, w) => { if (!pix || !globalThis.Golem.look2d.pixelize) return c; try { const sm = globalThis.Golem.look2d.pixelize(c, { width: Math.max(4, Math.round(w / u)), palette: 14, style: T.style, setting: T.setting }), big = canvas(c.width, c.height), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, c.width, c.height); return big } catch (_) { return c } }
  const icon = (kind, cells, o = {}) => { const px = Math.max(u * 6, Math.round((ts * cells) / u) * u); return tex('rpg:i:' + T.style + ':' + kind + ':' + px + ':' + (o.f | 0) + ':' + (o.type || ''), () => icons.draw(kind, px, { ...o, unit: u })) }
  const sound = (k, name, o) => eng.sound(k, name, o)
  let sim = null, W = null, S = null, objs = [], hero = null, foes = new Map(), drops = new Map(), crates = new Map(), shots = [], gates = [], lights = [], blocks = [], chest = null, rt = null, lightImg = null, tele = null, bars = null, trace = null, arrow = null, fogTex = null, fogRev = -1, addList = [], pending = [], tap = null
  let camX = 0, camY = 0, shX = 0, shY = 0, clock = 0, stepT = 0, dark = 0, cullT = 0, kick = 0, flashT = 0, flashK = 1
  // Оружие стрельбы в руках: рисунок по типу и эпохе, ствол вправо, рукоять на четверти длины.
  const GL = Math.max(u * 8, Math.round((ts * 1.15) / u) * u)
  const gunKey = (type) => tex('rpg:gun:' + T.style + ':' + T.setting + ':' + type + ':' + GL, () => pixel(gunCanvas(T, L.look, type, GL), GL))
  const keep = (o) => { objs.push(o); return o }
  const blockAt = new Map()
  // peek: фон главного меню, туман разведки прозрачнее (мир главы виден приглушённо), враги и огни в нём видны.
  let peek = false, fogImg = null, bounds = null
  const seenAt = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); return tx >= 0 && ty >= 0 && tx < W.w && ty < W.h && (peek || S.seen[ty * W.w + tx] > 0) }
  const wallAt = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y); if (tx < 0 || ty < 0 || tx >= W.w || ty >= W.h) return true; const t = W.t[ty * W.w + tx]; return t === WALL || t === PILLAR }

  // ---------- общие текстуры ----------
  const shadowKey = tex('rpg:shadow', () => { const c = canvas(64, 32), x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0.38)'; x.beginPath(); x.ellipse(32, 16, 30, 13, 0, 0, Math.PI * 2); x.fill(); return c })
  const lightKey = tex('rpg:light:' + (pix ? 1 : 0), () => lightCanvas(pix, 256))
  const slashKey = tex('rpg:slash:' + (pix ? u : 0), () => {
    let c = canvas(128, 128)
    const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 26, 64, 64, 62)
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,1)')
    x.fillStyle = g; x.beginPath(); x.arc(64, 64, 62, -1.05, 1.05); x.arc(40, 64, 50, 0.95, -0.95, true); x.closePath(); x.fill()
    if (pix && globalThis.Golem.look2d.pixelize) { try { const sm = globalThis.Golem.look2d.pixelize(c, { width: 32, palette: false }), big = canvas(128, 128), bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(sm, 0, 0, 128, 128); c = big } catch (_) {} }
    return c
  })
  const arrowKey = tex('rpg:arrow', () => { const c = canvas(48, 48), x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.strokeStyle = 'rgba(0,0,0,0.7)'; x.lineWidth = 4; x.lineJoin = 'round'; x.beginPath(); x.moveTo(44, 24); x.lineTo(10, 6); x.lineTo(18, 24); x.lineTo(10, 42); x.closePath(); x.stroke(); x.fill(); return c })

  // ---------- персонажи ----------
  function makeChar(art, scale = 1) {
    const sh = scene.add.image(0, 0, shadowKey).setDepth(2).setScale((ts * 0.9 * scale) / 64)
    const sp = scene.add.sprite(0, 0, art.key, 0).setOrigin(0.5, art.ay)
    sp.sh = sh; sp.art = art; sp.t = Math.random(); sp.ghost = null
    // Живое лицо (look2d-face.js): глаза моргают и смотрят на «чужого» (спиной к камере глаз нет — лица нет).
    if (L.face) L.face(sp, { role: art === A.hero || art === A.heroBare ? 'hero' : 'enemy', sway: false })
    return sp
  }
  // Кадр по стороне экрана: угол взгляда в мире плюс поворот камеры.
  function setFrame(sp, name, i, face) {
    const [row, flip] = rowOf(sector8(face + P.angle), iso), list = FRAMES[name]
    sp.setFrame(row * COLS + list[Math.min(list.length - 1, Math.max(0, i | 0))]); sp.setFlipX(flip)
  }
  function place(sp, x, y) {
    const px = snap(X(x, y)), py = snap(Y(x, y))
    sp.setPosition(px, py); sp.setDepth(depthOf(x, y))
    sp.sh.setPosition(px, py)
    if (iso) ghost(sp, x, y)
  }
  // Изометрия: персонаж за стеной или укрытием. Закрыт тот, чей спрайт на экране накрыт блоком ближе к камере (клетки к
  // югу и востоку от него). Закрытая часть просвечивает силуэтом в цветах самого персонажа; блоки, что закрывают
  // героя, ещё и становятся полупрозрачными.
  function covers(sp, x, y, out) {
    let hid = false
    for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) {
      const cx = Math.floor(x) + a, cy = Math.floor(y) + b
      if ((!a && !b) || !wallAt(cx, cy) || cx + cy + 1 <= x + y) continue
      const bx = X(cx + 1, cy + 1), by = Y(cx + 1, cy + 1), top = by - hw - BH * (W.map === 'forest' ? 1.4 : 1)
      // Блок накрывает торс или голову: по ширине ромб блока и половина ширины спрайта, по высоте от крыши до низа.
      if (Math.abs(sp.x - bx) < hw * 0.85 + ts * 0.12 && sp.y - ts * 0.2 > top && sp.y - ts * 1.1 < by - hw * 0.3) { hid = true; if (out) out.push(cy * W.w + cx); else return true }
    }
    return hid
  }
  let faded = []
  const cover = []
  function ghost(sp, x, y) {
    const me = sp === hero
    if (me) cover.length = 0
    const hid = sp.visible && covers(sp, x, y, me ? cover : null)
    if (me) {
      const now = cover.map((k) => blockAt.get(k)).filter(Boolean)
      for (const b of faded) if (!now.includes(b)) b.setAlpha(1)
      for (const b of now) b.setAlpha(0.4)
      faded = now
    }
    if (!hid) { if (sp.ghost) sp.ghost.setVisible(false); return }
    // Силуэт: тот же кадр в своих цветах, полупрозрачно поверх блоков. Открытая часть спрайта от него не меняется
    // (те же точки поверх тех же), закрытая просвечивает сквозь стену.
    if (!sp.ghost) sp.ghost = scene.add.sprite(0, 0, sp.texture.key, 0).setOrigin(0.5, sp.art.ay).setDepth(780).setAlpha(0.55)
    sp.ghost.setVisible(true).setTexture(sp.texture.key, sp.frame.name).setFlipX(sp.flipX).setPosition(sp.x, sp.y).setScale(sp.scaleX, sp.scaleY).setAngle(sp.angle)
  }
  function dropChar(sp) { if (sp.sh) sp.sh.destroy(); if (sp.ghost) sp.ghost.destroy(); sp.destroy() }

  // ---------- мир главы ----------
  function ground() {
    const C = mapColors(T, L.look, W.map)
    // Лес: деревья со спрайтов с 3D (look2d-flora.js, вид сверху), листва в цвет крыши карты; нет листа — прежний рисунок.
    // Один размер и два варианта на вид: четыре текстуры на лес (меньше смен текстуры при отрисовке, телефон).
    const GF = globalThis.Golem && globalThis.Golem.flora2d, flora = W.map === 'forest' && L.flora === 'top' && GF && GF.has('top')
    const treeAt = (cx, cy, x, y, size) => L.tree(x, y, { kind: hash(cx + 7, cy) < 0.3 ? 'pine' : 'tree', size: Math.round(size), v: hash(cx, cy) < 0.5 ? 0 : 1, color: C.roof, still: !!(globalThis.Golem.isTouch) })
    for (const k of ['rpg:ground', 'rpg:over']) if (scene.textures.exists(k)) scene.textures.remove(k)
    // За краем мира и в тумане один цвет: приглушённая крыша карты.
    { const c = Ph.Display.Color.HexStringToColor(C.roof); cam.setBackgroundColor(Ph.Display.Color.GetColor(c.red * 0.55, c.green * 0.55, c.blue * 0.55)) }
    if (!iso) {
      const GA = pix ? Math.max(8, Math.round(ts / u)) : 32, pic = paintGround(T, L.look, W, GA)
      scene.textures.addCanvas('rpg:ground', pic.ground); scene.textures.addCanvas('rpg:over', pic.over)
      keep(scene.add.image(0, 0, 'rpg:ground').setOrigin(0).setScale(ts / GA).setDepth(0))
      // Лес спрайтами: кроны рисунка поверх персонажей не нужны (их место заняли деревья с глубиной).
      if (!flora) keep(scene.add.image(0, 0, 'rpg:over').setOrigin(0).setScale(ts / GA).setDepth(500))
      // Край леса у прохода: деревья с глубиной по основанию, как персонажи (крона закрывает того, кто за ней).
      if (flora) for (let cy = 0; cy < W.h; cy++) for (let cx = 0; cx < W.w; cx++) {
        if (W.t[cy * W.w + cx] !== WALL) continue
        const open = (a, b) => a >= 0 && b >= 0 && a < W.w && b < W.h && W.t[b * W.w + a] !== WALL
        if (!open(cx, cy + 1) && !open(cx - 1, cy) && !open(cx + 1, cy) && !open(cx, cy - 1)) continue
        keep(treeAt(cx, cy, (cx + 0.5) * ts, (cy + 0.95) * ts, ts * 1.2).setDepth(depthOf(cx + 0.5, cy + 0.95)))
      }
      bounds = [0, 0, W.w * ts, W.h * ts]
      return
    }
    // Изометрия: пол ромбами одной картинкой (плоская земля, повёрнутая и сжатая проекцией), мельче экрана в gs раз.
    const gs = pix ? u : 2, ghw = hw / gs, gbh = BH / gs, GA = pix ? Math.max(8, Math.round(ghw)) : 24
    const flat = paintGround(T, L.look, W, GA, { flat: true }).ground
    const c = canvas(Math.ceil((W.w + W.h) * ghw), Math.ceil(((W.w + W.h) * ghw) / 2 + gbh + 2)), x = c.getContext('2d')
    x.imageSmoothingEnabled = !pix
    x.setTransform(ghw / GA, ghw / (2 * GA), -ghw / GA, ghw / (2 * GA), W.h * ghw, gbh)
    x.drawImage(flat, 0, 0)
    x.setTransform(1, 0, 0, 1, 0, 0)
    // Стены у пола: блоки с глубиной. Дальние стены не рисуются: разведанным бывает только пол и стены вплотную к
    // нему, остальное под туманом.
    const wall = (cx, cy) => cx < 0 || cy < 0 || cx >= W.w || cy >= W.h || W.t[cy * W.w + cx] === WALL
    const near = (cx, cy) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (!wall(cx + a, cy + b)) return true; return false }
    const bkey = (v, kind) => tex('rpg:blk:' + T.style + ':' + T.setting + ':' + W.map + ':' + hw + ':' + v + ':' + kind, () => pixel(isoBlock(T, L.look, W.map, hw, BH, v, kind), hw * 2))
    for (let cy = 0; cy < W.h; cy++) for (let cx = 0; cx < W.w; cx++) {
      const t = W.t[cy * W.w + cx]
      if (t === WALL && !near(cx, cy)) continue
      if (t !== WALL && t !== PILLAR) continue
      const img = flora && t === WALL ? keep(treeAt(cx, cy, X(cx + 0.5, cy + 0.5), Y(cx + 0.5, cy + 0.5), hw * 1.8).setDepth(depthOf(cx + 0.5, cy + 0.5)))
        : keep(scene.add.image(X(cx + 1, cy + 1), Y(cx + 1, cy + 1), bkey(Math.floor(hash(cx, cy) * 4), t === PILLAR ? 'pillar' : 'wall')).setOrigin(0.5, 1).setDepth(depthOf(cx + 0.5, cy + 0.5)))
      img.cx = cx; img.cy = cy
      blocks.push(img); blockAt.set(cy * W.w + cx, img)
    }
    scene.textures.addCanvas('rpg:ground', c)
    keep(scene.add.image(-W.h * hw, -BH, 'rpg:ground').setOrigin(0).setScale(gs).setDepth(0))
    bounds = [-W.h * hw - ts, -BH - ts * 2, (W.w + W.h) * hw + ts * 2, ((W.w + W.h) * hw) / 2 + BH + ts * 4]
  }
  // Туман неразведанного: по точке на клетку, сглажен; в изометрии лежит той же проекцией.
  function fog() {
    if (scene.textures.exists('rpg:fog')) scene.textures.remove('rpg:fog')
    // Текстура на клетку шире мира с каждой стороны: за краем всегда туман.
    fogTex = scene.textures.createCanvas('rpg:fog', W.w + 2, W.h + 2)
    if (fogTex.setFilter) fogTex.setFilter(Ph.Textures.FilterMode.LINEAR)
    fogRev = -1
    const img = scene.add.image(0, 0, 'rpg:fog').setOrigin(0)
    if (iso) { img.setPosition(0, -2 * hw).setRotation(Math.PI / 4).setScale(hw * Math.SQRT2); fogImg = keep(scene.add.container(0, 0, [img]).setScale(1, 0.5).setDepth(790)) } else fogImg = keep(img.setPosition(-ts, -ts).setScale(ts).setDepth(790))
    fogImg.setAlpha(peek ? PEEK : 1)
  }
  function fogDraw() {
    if (!fogTex || fogRev === S.seenRev) return
    fogRev = S.seenRev
    const fw = W.w + 2, fh = W.h + 2, x = fogTex.getContext(), im = x.createImageData(fw, fh), d = im.data, c = Ph.Display.Color.HexStringToColor(mapColors(T, L.look, W.map).roof)
    const cell = (i) => { const px = i % fw - 1, py = Math.floor(i / fw) - 1; return px < 0 || py < 0 || px >= W.w || py >= W.h ? -1 : py * W.w + px }
    for (let i = 0; i < fw * fh; i++) { const k = cell(i); d[i * 4] = c.red * 0.55; d[i * 4 + 1] = c.green * 0.55; d[i * 4 + 2] = c.blue * 0.55; d[i * 4 + 3] = k >= 0 && S.seen[k] ? 0 : 255 }
    x.putImageData(im, 0, 0)
    fogTex.refresh()
    for (const b of blocks) b.seen = S.seen[b.cy * W.w + b.cx] > 0
  }
  function build(s) {
    for (const o of objs) { try { o.destroy() } catch (_) {} }
    // Враги и добыча прошлой главы живут вне общего списка: убрать вместе с тенями и ореолами.
    for (const sp of foes.values()) { try { dropChar(sp) } catch (_) {} }
    for (const sp of drops.values()) { try { if (sp.ring) sp.ring.destroy(); sp.destroy() } catch (_) {} }
    if (hero && hero.ghost) { try { hero.ghost.destroy() } catch (_) {} }
    objs = []; foes = new Map(); drops = new Map(); crates = new Map(); shots = []; gates = []; lights = []; blocks = []; chest = null; rt = null
    blockAt.clear(); faded = []
    for (const a of addList) { try { a.destroy() } catch (_) {} }
    addList = []
    sim = s; W = s.W; S = s.S
    ground()
    fit()
    fog()
    dark = DARK[W.time] || 0
    const at = (x, y, key) => scene.add.image(X(x, y), Y(x, y), key)
    // Ворота вожака.
    if (!S.gateOpen) for (const g of W.gate) gates.push(keep(at(g.x + 0.5, g.y + 0.5, icon('gate', 1)).setOrigin(0.5, iso ? 0.8 : 0.5).setDepth(depthOf(g.x + 0.5, g.y + 0.9))))
    // Источники света: факел на стене, лампа, костёр, кристалл, гриб.
    for (const l of W.lights) {
      const o = { x: l.x, y: l.y, r: l.r, color: l.color, ph: Math.random() * 6, sp: null, glow: null, kind: l.kind }
      // Факел на стене: в изометрии висит на южной стороне блока (она видна слева), чуть впереди соседних блоков.
      if (l.kind !== 'none') { const wy = l.y + (l.wall ? (iso ? 0.27 : 0.1) : 0.3); o.sp = keep(at(l.x, wy, icon(l.kind, l.kind === 'fire' ? 1 : 0.8)).setOrigin(0.5, 0.9).setDepth(l.wall ? (iso ? depthOf(l.x + 0.3, l.y + 0.55) : 4) : depthOf(l.x, wy))); if (l.wall && iso) o.sp.y -= BH * 0.5; o.f1 = icon(l.kind, l.kind === 'fire' ? 1 : 0.8, { f: 1 }); o.f0 = o.sp.texture.key }
      if (dark > 0 && !low) o.glow = keep(at(l.x, l.y, lightKey).setBlendMode(ADD).setTint(hex(l.color)).setAlpha(0.22).setDepth(810).setScale((l.r * ts * 1.5) / 256))
      lights.push(o)
    }
    for (const c of S.crates) if (c.alive) { const sp = keep(at(c.x, c.y + 0.3, icon('crate', 0.85)).setOrigin(0.5, 0.92).setDepth(depthOf(c.x, c.y + 0.3))); sp.wx = c.x; sp.wy = c.y; crates.set(c.id, sp) }
    chest = keep(at(S.chest.x, S.chest.y + 0.35, icon(S.chest.open ? 'chestOpen' : 'chest', 1.15)).setOrigin(0.5, 0.92).setDepth(depthOf(S.chest.x, S.chest.y + 0.35)).setVisible(S.chest.shown))
    hero = keep(makeChar(A.hero)); keep(hero.sh)
    hero.slash = scene.add.image(0, 0, slashKey)
    hero.slashBox = keep(scene.add.container(0, 0, [hero.slash]).setScale(1, P.squash).setDepth(600).setVisible(false))
    hero.gun = T.combat !== 'melee' ? keep(scene.add.image(0, 0, gunKey(T.weapons[0].type)).setOrigin(0.25, 0.5).setVisible(false)) : null
    hero.flash = hero.gun ? keep(scene.add.image(0, 0, lightKey).setBlendMode(ADD).setTint(0xffe9a0).setDepth(701).setVisible(false)) : null
    tele = keep(scene.add.graphics().setDepth(3))
    trace = keep(scene.add.graphics().setDepth(700))
    bars = keep(scene.add.graphics().setDepth(820))
    arrow = keep(scene.add.image(0, 0, arrowKey).setDepth(830).setScale((ts * 0.5) / 48).setVisible(false))
    if (dark > 0) {
      const k = low ? 4 : 2
      rt = keep(scene.add.renderTexture(0, 0, Math.ceil(VW / k), Math.ceil(VH / k)).setOrigin(0).setScrollFactor(0).setScale(k).setDepth(800))
      rt.k = k
      lightImg = scene.make.image({ key: lightKey, add: false })
    }
    camX = X(S.hero.x, S.hero.y); camY = Y(S.hero.x, S.hero.y)
    cam.centerOn(camX, camY)
    for (const p of pending.splice(0)) add(p[0], p[1])
    cullT = 0
    update(0)
  }
  function foeSprite(f) {
    let sp = foes.get(f.id)
    if (sp) return sp
    sp = makeChar(f.boss ? A.boss(sim.chapter) : A.foe(f.k), f.boss ? f.size : f.size || 1)
    foes.set(f.id, sp)
    return sp
  }
  function dropSprite(d) {
    let sp = drops.get(d.id)
    if (sp) return sp
    const kind = d.kind === 'item' ? d.item.slot : d.kind, o = d.kind === 'item' && d.item.slot === 'weapon' ? { type: T.hero.weapon } : d.kind === 'gun' ? { type: T.weapons[d.gun].type } : {}
    sp = scene.add.image(0, 0, icon(kind, d.kind === 'gold' ? 0.5 : d.kind === 'gun' ? 0.8 : 0.62, o)).setOrigin(0.5, 0.8)
    sp.ph = Math.random() * 6
    if (d.kind === 'item' || d.kind === 'quest' || d.kind === 'gun') { const col = d.kind === 'item' ? RARITY_COLORS[d.item.rarity] : d.kind === 'gun' ? Pal.gold : Pal.accent; sp.ring = scene.add.image(0, 0, lightKey).setBlendMode(ADD).setTint(hex(col)).setAlpha(d.kind !== 'item' || d.item.rarity ? 0.55 : 0.25).setScale((ts * 1.1) / 256).setDepth(5); sp.lit = d.kind !== 'item' || d.item.rarity > 0 }
    drops.set(d.id, sp)
    return sp
  }

  // ---------- кадр ----------
  function update(dt) {
    if (!sim) return
    clock += dt
    fogDraw()
    const H = S.hero
    // Герой.
    const hurtNow = H.inv > 0.4 && H.st !== 'roll'
    // Бой both: с мечом только в ударе, иначе руки свободны под ствол.
    if (A.heroBare) { const art = H.st === 'attack' ? A.hero : A.heroBare; if (hero.texture.key !== art.key) hero.setTexture(art.key) }
    if (H.st === 'dead') { setFrame(hero, 'hurt', 0, H.face); hero.setAngle(Math.min(90, H.stT * 400)); hero.setAlpha(Math.max(0.35, 1 - H.stT)) }
    else {
      hero.setAngle(0); hero.setAlpha(H.inv > 0 && H.st !== 'roll' && Math.floor(clock * 16) % 2 ? 0.55 : 1)
      if (H.st === 'roll') setFrame(hero, 'roll', H.stT * 9, H.face)
      else if (H.st === 'attack') setFrame(hero, 'attack', H.stT < H.swing * 0.3 ? 0 : H.stT < H.swing * 0.7 ? 1 : 2, H.face)
      else if (hurtNow) setFrame(hero, 'hurt', 0, H.face)
      else if (H.firing && H.st !== 'walk') setFrame(hero, 'attack', 1, H.face)
      else if (H.st === 'walk') setFrame(hero, 'walk', (clock * 9) % 4, H.face)
      else setFrame(hero, 'idle', (clock * 2.4) % 2, H.face)
    }
    place(hero, H.x, H.y)
    gunDraw(dt, H)
    if (H.st === 'walk' && (stepT -= dt) <= 0) { stepT = 0.3; sound('step', STEP[W.map] || 'step_stone', { vol: 0.16 }) }
    // Враги.
    tele.clear(); bars.clear(); trace.clear()
    for (const f of S.foes) {
      if (!f.alive) continue
      const sp = foeSprite(f), vis = seenAt(f.x, f.y)
      sp.setVisible(vis); sp.sh.setVisible(vis)
      if (!vis) { if (sp.ghost) sp.ghost.setVisible(false); continue }
      sp.t += dt
      const wind = f.st === 'wind' || f.st === 'aim' || (f.boss && (f.st === 'slam' || f.st === 'summon' || f.st === 'volley' || f.st === 'ring'))
      if (f.st === 'stun') setFrame(sp, 'hurt', 0, f.face)
      else if (wind) setFrame(sp, 'attack', 0, f.face)
      else if (f.st === 'charge') setFrame(sp, 'attack', 1, f.face)
      else if (f.st === 'rest' && f.stT < 0.22) setFrame(sp, 'attack', 2, f.face)
      else if (f.moving) setFrame(sp, 'walk', (sp.t * 7) % 4, f.face)
      else setFrame(sp, 'idle', (sp.t * 2) % 2, f.face)
      if (wind) sp.setTint(Math.floor(clock * 12) % 2 ? 0xff8a8a : 0xffffff); else if (!sp.hitT) sp.clearTint()
      if (sp.hitT && (sp.hitT -= dt) <= 0) { sp.hitT = 0; sp.clearTint() }
      place(sp, f.x, f.y)
      if (f.hp < f.max && !f.boss) { const bw = ts * 0.7 * (f.size || 1), bx = sp.x - bw / 2, by = sp.y - sp.art.fh * 0.86; bars.fillStyle(0x000000, 0.6).fillRect(bx - 1, by - 1, bw + 2, Math.max(4, ts * 0.07) + 2); bars.fillStyle(hex(Pal.danger), 1).fillRect(bx, by, bw * Math.max(0, f.hp / f.max), Math.max(4, ts * 0.07)) }
      if (f.st === 'aim') { const len = f.boss ? 7 : 6, k = Math.min(1, f.stT / 0.5), ex = f.x + Math.cos(f.face) * len, ey = f.y + Math.sin(f.face) * len; tele.lineStyle(Math.max(2, ts * 0.12), hex(Pal.danger), 0.25 + k * 0.35).lineBetween(sp.x, sp.y - ts * 0.2, X(ex, ey), Y(ex, ey) - ts * 0.2) }
    }
    for (const [id, sp] of foes) if (!S.foes.some((f) => f.id === id && f.alive) && !sp.dying) { foes.delete(id); dropChar(sp) }
    // Круги удара: растёт заливка к моменту удара (в изометрии круг мира это эллипс).
    for (const z of S.zones) { const k = 1 - Math.max(0, z.t) / (z.max || 1), cx = X(z.x, z.y), cy = Y(z.x, z.y); tele.fillStyle(hex(Pal.danger), 0.14 + k * 0.2).fillEllipse(cx, cy, z.r * EX * 2 * (0.35 + 0.65 * k), z.r * EY * 2 * (0.35 + 0.65 * k)); tele.lineStyle(Math.max(2, ts * 0.05), hex(Pal.danger), 0.8).strokeEllipse(cx, cy, z.r * EX * 2, z.r * EY * 2) }
    // Снаряды врагов и пули героя (пуля: короткий след по ходу).
    while (shots.length < S.shots.length) shots.push(keep(scene.add.image(0, 0, lightKey).setBlendMode(ADD).setDepth(700)))
    shots.forEach((sp, i) => { const b = S.shots[i]; sp.setVisible(!!b); if (b) sp.setPosition(X(b.x, b.y), Y(b.x, b.y) - ts * 0.3).setScale((ts * (b.boss ? 0.8 : 0.6)) / 256).setTint(hex(b.boss ? Pal.danger : Pal.accent)) })
    if (S.bullets) for (const b of S.bullets) { const k = 0.035, x0 = b.x - b.vx * k, y0 = b.y - b.vy * k, lift = ts * 0.42; trace.lineStyle(Math.max(2, ts * 0.07), 0xffffff, 0.95).lineBetween(X(x0, y0), Y(x0, y0) - lift, X(b.x, b.y), Y(b.x, b.y) - lift); trace.lineStyle(Math.max(4, ts * 0.14), hex(Pal.gold), 0.35).lineBetween(X(x0, y0), Y(x0, y0) - lift, X(b.x, b.y), Y(b.x, b.y) - lift) }
    // Добыча.
    const seen = new Set()
    for (const d of S.drops) { const sp = dropSprite(d), vis = seenAt(d.x, d.y); seen.add(d.id); sp.setVisible(vis); if (sp.ring) sp.ring.setVisible(vis); const bob = Math.sin(clock * 4 + sp.ph) * ts * 0.05; sp.setPosition(X(d.x, d.y), Y(d.x, d.y) + bob).setDepth(depthOf(d.x, d.y) - 0.03); if (sp.ring) sp.ring.setPosition(X(d.x, d.y), Y(d.x, d.y)) }
    for (const [id, sp] of drops) if (!seen.has(id)) { if (sp.ring) sp.ring.destroy(); sp.destroy(); drops.delete(id) }
    // Свет мигает, значки огня в два кадра.
    for (const l of lights) { const fl = 1 + Math.sin(clock * 9 + l.ph) * 0.04, vis = seenAt(l.x, l.y + 0.3) || seenAt(l.x, l.y + 1); l.k = fl; l.on = vis; if (l.sp) { l.sp.setVisible(vis); if (l.f1) l.sp.setTexture(Math.floor(clock * 6 + l.ph) % 2 ? l.f1 : l.f0) } if (l.glow) l.glow.setVisible(vis).setScale((l.r * ts * 1.5 * fl) / 256) }
    // Блоки стен и ящики: вне экрана и в тумане не рисуются.
    if ((cullT -= dt) <= 0) {
      cullT = 0.2
      const v = cam.worldView, m = hw * 2 + BH
      for (const b of blocks) b.setVisible((peek || b.seen !== false) && b.x > v.x - m && b.x < v.right + m && b.y > v.y - m && b.y < v.bottom + m + BH)
      for (const sp of crates.values()) sp.setVisible(seenAt(sp.wx, sp.wy))
    }
    // Стрелка к цели: когда рядом нет боя и цель не под ногами.
    const g = sim.goalNow(), fight = S.foes.some((f) => f.alive && f.awake && Math.hypot(f.x - H.x, f.y - H.y) < 5)
    if (g && !fight && H.st !== 'dead' && Math.hypot(g.x - H.x, g.y - H.y) > 3) { const a = Math.atan2(g.go.y - H.y, g.go.x - H.x), r = 1.25 + Math.sin(clock * 5) * 0.08, ax = H.x + Math.cos(a) * r, ay = H.y + Math.sin(a) * r, sx = X(ax, ay), sy = Y(ax, ay) - ts * 0.4; arrow.setVisible(true).setPosition(sx, sy).setRotation(Math.atan2(sy - (hero.y - ts * 0.4), sx - hero.x)).setTint(hex(g.what === 'boss' ? Pal.danger : Pal.gold)) } else arrow.setVisible(false)
    // Камера: за героем с запасом по взгляду.
    const la = 0.9, tx = X(H.x + Math.cos(H.face) * la, H.y + Math.sin(H.face) * la), ty = Y(H.x + Math.cos(H.face) * la, H.y + Math.sin(H.face) * la) - ts * 0.4, k = Math.min(1, dt * 5)
    camX += (tx - camX) * k; camY += (ty - camY) * k
    cam.centerOn(snap(camX + shX), snap(camY + shY))
    night()
  }
  // Фон главного меню: сдвиг камеры от героя в клетках экрана (облёт), камера может выйти за край карты почти на
  // полэкрана (герою найдётся место между надписями меню), туман прозрачнее. tour(0, 0) и menu(false): камера снова
  // ровно на герое и в границах карты, как в игре.
  function fit() {
    if (!bounds) return
    const [x, y, w, h] = bounds, mx = peek ? VW * MARGIN : 0, my = peek ? VH * MARGIN : 0
    cam.setBounds(x - mx, y - my, w + 2 * mx, h + 2 * my)
  }
  function tour(x, y) {
    shX = (+x || 0) * ts; shY = (+y || 0) * ts
    if (sim && !shX && !shY) { cam.centerOn(snap(camX), snap(camY)); night() }
  }
  function menu(on) {
    peek = !!on
    fit()
    if (fogImg) fogImg.setAlpha(peek ? PEEK : 1)
    cullT = 0
    if (!peek) tour(0, 0)
  }
  // Ствол в руках: смотрит в сторону прицела (угол взгляда на экране, в изометрии со сжатием), влево перевёрнут, чтобы
  // не был вверх ногами; целясь вверх, уходит за героя. Откат на выстреле, вспышка у дула (у дробовика шире).
  function gunDraw(dt, H) {
    const g = hero.gun
    if (!g) return
    const info = sim.guns.info(), show = !!info && hero.visible && H.st !== 'dead' && H.st !== 'roll' && H.st !== 'attack'
    kick = Math.max(0, kick - dt * 9); flashT -= dt
    g.setVisible(show)
    if (!show) { hero.flash.setVisible(false); return }
    const a = screenAngle(P, H.face), ca = Math.cos(a), sa = Math.sin(a), r = ts * 0.26 - kick * ts * 0.13
    const gx = hero.x + ca * r, gy = hero.y - ts * 0.5 + sa * r * 0.8, key = gunKey(info.type)
    if (g.texture.key !== key) g.setTexture(key)
    g.setPosition(snap(gx), snap(gy)).setRotation(a + (info.reloading ? (ca < 0 ? -0.7 : 0.7) : 0) - kick * 0.12 * (ca < 0 ? -1 : 1)).setFlipY(ca < 0).setDepth(hero.depth + (sa > -0.25 ? 0.02 : -0.02)).setAlpha(hero.alpha)
    const tip = (GUN_TIP[info.type] - 0.25) * GL + ts * 0.08
    hero.flash.setVisible(flashT > 0)
    if (flashT > 0) hero.flash.setPosition(gx + ca * tip, gy + sa * tip).setRotation(a).setScale((ts * 0.75 * flashK) / 256, (ts * 0.42 * flashK * (flashK > 1.2 ? 1.5 : 1)) / 256).setAlpha(Math.min(1, flashT / 0.05))
  }
  // Темнота и свет: слой во весь экран, пятна вырезаются.
  function night() {
    if (!rt) return
    const k = rt.k, sx = cam.scrollX, sy = cam.scrollY, H = S.hero
    rt.clear(); rt.fill(W.time === 'night' ? 0x060a22 : W.time === 'dusk' ? 0x1a1030 : 0x05040c, dark)
    const cut = (x, y, r, a = 1) => { const px = (X(x, y) - sx) / k, py = (Y(x, y) - sy) / k, rr = (r * ts * 2) / k; if (px < -rr || py < -rr || px > VW / k + rr || py > VH / k + rr) return; lightImg.setScale(rr / 256).setAlpha(a); rt.erase(lightImg, px, py) }
    cut(H.x, H.y - 0.3, W.time === 'dusk' ? 4.6 : 3.7)
    for (const l of lights) if (l.on !== false) cut(l.x, l.y, l.r * (l.k || 1))
    for (const b of S.shots) cut(b.x, b.y - 0.3, 1.2, 0.8)
    if (S.bullets) for (const b of S.bullets) cut(b.x, b.y - 0.3, 0.9, 0.7)
    for (const d of S.drops) { const sp = drops.get(d.id); if (sp && sp.lit && sp.visible) cut(d.x, d.y, 1.1, 0.75) }
    if (S.chest.shown) cut(S.chest.x, S.chest.y, 2.2)
    if (!S.gateOpen) for (const g of W.gate) cut(g.x + 0.5, g.y + 0.5, 1.2, 0.5)
    if (S.boss.alive && S.boss.awake) cut(S.boss.x, S.boss.y - 0.4, 2.6, 0.7)
  }

  // ---------- отклик на события боя ----------
  const metal = (id) => { const f = S.foes.find((q) => q.id === id); const b = f && (f.boss ? T.chapters[sim.chapter].boss : T.enemies[f.k]).look.body; return b === 'robot' || b === 'undead' }
  const SHOT = { old: { pistol: 'bow', rifle: 'bow', shotgun: 'musket' }, now: { pistol: 'pistol', rifle: 'rifle', shotgun: 'shotgun' }, future: { pistol: 'laser', rifle: 'laser', shotgun: 'shotgun' }, deep: { pistol: 'bow', rifle: 'laser', shotgun: 'shotgun' } }
  function feel(e) {
    if (!sim || eng.fast) return
    const x = X(e.x || 0, e.y || 0), y = Y(e.x || 0, e.y || 0), hx = X(S.hero.x, S.hero.y), hy = Y(S.hero.x, S.hero.y)
    // Точка на шаг d от места события под углом мира a.
    const off = (a, d) => [X((e.x || 0) + Math.cos(a) * d, (e.y || 0) + Math.sin(a) * d), Y((e.x || 0) + Math.cos(a) * d, (e.y || 0) + Math.sin(a) * d)]
    switch (e.type) {
      case 'swing': {
        const sl = hero.slash, box = hero.slashBox, k3 = e.k === 3, sc = (e.range * EX * 1.05) / 62
        box.setVisible(true).setPosition(x, y - ts * 0.35)
        sl.setRotation(e.ang + P.angle).setScale(sc, sc * Math.min(1.5, e.arc / 120)).setAlpha(0.95).setTint(k3 ? hex(Pal.gold) : 0xffffff)
        scene.tweens.killTweensOf(sl)
        scene.tweens.add({ targets: sl, alpha: 0, duration: Math.max(120, e.time * 700), ease: 'Quad.in', onComplete: () => box.setVisible(false) })
        sound('swing', 'swing', { vol: k3 ? 0.6 : 0.42, pitch: 1 + (e.k - 1) * 0.12 })
        break
      }
      case 'slash': if (e.n && e.k === 3) { J.hitstop && J.hitstop(45); L.fx.shake(0.006, 120) } break
      // Один выстрел: одно событие и один звук; тип оружия выбирает запись таблицы sounds.shot.
      case 'shoot': { const [mx, my] = off(e.ang, e.gun === 'pistol' ? 0.75 : 1.05); kick = e.n > 1 ? 1.6 : e.auto ? 0.7 : 1; flashT = e.n > 1 ? 0.1 : 0.07; flashK = e.n > 1 ? 1.7 : e.auto ? 0.85 : 1; J.burst(mx, my - ts * 0.5, { kind: 'spark', colors: ['#fff6c0', Pal.gold], count: e.n > 1 ? 7 : 2 }); if (e.n > 1) L.fx.shake(0.004, 90); sound('shot', (SHOT[T.era] || SHOT.now)[e.gun] || 'pistol', { vol: e.auto ? 0.32 : 0.5, weapon: e.gun, auto: !!e.auto }); break }
      case 'reload': sound('reload', 'reload', { vol: 0.6 }); break
      case 'empty': sound('', 'empty', { vol: 0.6 }); break
      case 'swap': sound('', 'reload', { vol: 0.4 }); break
      case 'hit': case 'bossHit': {
        const sp = foes.get(e.id), [bx, by] = off(e.ang, 0.2)
        if (sp) { sp.setTintFill(0xffffff); sp.hitT = 0.08; if (J.damage) J.damage(sp, e.dmg, { crit: e.crit }) }
        J.burst(bx, by - ts * 0.4, { kind: 'spark', colors: e.crit ? [Pal.gold, '#ffffff'] : ['#ffffff', Pal.danger], count: e.crit ? 10 : 5 })
        if (e.type === 'bossHit') sound('bossHit', 'hit_metal', { vol: 0.5 })
        else if (e.crit) sound('crit', 'hit', { vol: 0.7 })
        else sound('hit', metal(e.id) ? 'hit_metal' : 'hit_flesh', { vol: 0.4 })
        break
      }
      case 'kill': {
        const sp = foes.get(e.id), [kx] = off(e.ang || 0, 0.5)
        if (sp) { foes.delete(e.id); sp.dying = true; if (sp.sh) sp.sh.destroy(); if (sp.ghost) sp.ghost.destroy(); sp.setTintFill(0xffffff); scene.tweens.add({ targets: sp, alpha: 0, scaleY: 0.3, scaleX: 1.3, x: kx, duration: 260, onComplete: () => sp.destroy() }) }
        if (e.quiet) break
        J.burst(x, y - ts * 0.3, { kind: 'smoke', colors: ['#ffffff'], count: 8 })
        if (e.xp && T.rpg.levels) J.text(x, y - ts * 0.9, '+' + e.xp + ' XP', { size: Math.round(ts * 0.3), color: '#9fe8ff' })
        sound('kill', 'kill', { vol: 0.5 })
        break
      }
      case 'hurt': J.hurt(Math.min(2, e.dmg / 12), { sound: false }); if (J.damage) J.damage(hero, e.dmg, { kind: 'bleed' }); sound('hurt', 'hurt', { vol: 0.8 }); break
      case 'dodge': J.text(x, y - ts, '✦', { size: Math.round(ts * 0.4), color: '#ffffff' }); break
      case 'roll': J.burst(x, y, { kind: 'smoke', colors: ['#ffffff'], count: 7 }); sound('roll', 'dash', { vol: 0.5 }); break
      case 'potion': J.ring(x, y - ts * 0.4, { color: '#3dff7a', size: ts * 2 }); if (J.damage) J.damage(hero, e.heal, { kind: 'heal' }); sound('potion', 'heal', { vol: 0.8 }); break
      case 'noPotion': sound('', 'empty', { vol: 0.5 }); eng.toast(T.texts.noPotion, 1); break
      case 'drop': if (e.kind === 'item') { J.ring(x, y, { color: RARITY_COLORS[e.rarity], size: ts * 1.4 }); if (e.rarity >= 2) sound('item', 'gem', { vol: 0.6 }) } break
      case 'pickup':
        if (e.what === 'gold') { J.burst(x, y, { kind: 'star', colors: [Pal.gold, '#ffffff'], count: 4 }); sound('gold', 'coin', { vol: 0.35 }) }
        else if (e.what === 'potion') { J.pickup(x, y, { color: Pal.danger, sound: false }); sound('pickup', 'gem', { vol: 0.6 }) }
        else if (e.what === 'ammo') { J.pickup(x, y, { text: '+' + e.n, color: Pal.gold, sound: false }); sound('pickup', 'reload', { vol: 0.6 }) }
        // Название оружия и вещи пишет плашка внизу (genre-rpg.js, eng.toast): над героем без второй надписи.
        else if (e.what === 'gun') { J.pickup(hx, hy - ts * 0.6, { text: e.got ? '' : e.name, color: Pal.gold, sound: false }); sound('item', 'powerup', { vol: 0.7 }) }
        else if (e.what === 'quest') { J.pickup(x, y, { text: e.n + '/' + e.need, color: Pal.accent, sound: false }); sound('quest', 'score', { vol: 0.8 }) }
        else if (e.item) { J.pickup(hx, hy - ts * 0.6, { color: RARITY_COLORS[e.item.rarity], sound: false }); sound('item', 'powerup', { vol: 0.7 }) }
        break
      case 'levelup': if (J.levelUp) J.levelUp(x, y - ts * 0.6, { text: T.texts.levelUp.replace('{n}', e.level), sound: false, confetti: 12 }); J.ring(x, y - ts * 0.4, { color: Pal.gold, size: ts * 4 }); sound('levelup', 'levelup', { vol: 0.9 }); break
      case 'equip': J.ring(hx, hy - ts * 0.4, { color: RARITY_COLORS[e.item.rarity], size: ts * 2.2 }); sound('equip', 'buy', { vol: 0.7 }); break
      case 'sell': sound('gold', 'coin', { vol: 0.6 }); break
      case 'quest': if (!e.done) sound('quest', 'score', { vol: 0.45 }); break
      case 'gate': for (const g of gates) scene.tweens.add({ targets: g, alpha: 0, scaleY: 0.1, duration: 500, onComplete: () => g.destroy() }); gates = []; J.ring(x, y, { color: Pal.accent, size: ts * 4 }); L.fx.shake(0.006, 300); sound('gate', 'open', { vol: 0.9 }); break
      case 'locked': sound('', 'deny', { vol: 0.6 }); break
      case 'wake': J.text(x, y - ts * 1.1, '!', { size: Math.round(ts * 0.5), color: Pal.danger }); break
      case 'charge': J.burst(x, y, { kind: 'smoke', colors: ['#ffffff'], count: 6 }); sound('', 'boost', { vol: 0.4 }); break
      case 'stun': J.burst(x, y - ts * 0.9, { kind: 'star', colors: [Pal.gold, '#ffffff'], count: 6 }); L.fx.shake(0.005, 150); sound('', 'hit_stone', { vol: 0.6 }); break
      case 'strike': if (e.round) { J.ring(x, y, { color: Pal.danger, size: e.reach * EX * 2.2 }); L.fx.shake(e.boss ? 0.01 : 0.005, 160); sound('', 'hit_stone', { vol: 0.5 }) } else { const [sx, sy] = off(e.ang, 0.6); J.burst(sx, sy - ts * 0.3, { kind: 'spark', colors: ['#ffffff'], count: 3 }) } break
      case 'shot': sound('enemyShot', T.era === 'future' ? 'laser' : e.boss ? 'magic' : 'bow', { vol: 0.4 }); break
      case 'impact': J.burst(x, y - ts * 0.3, { kind: 'spark', colors: [e.wall ? '#ffffff' : Pal.accent, '#ffffff'], count: 3 }); break
      case 'bossStart': L.fx.shake(0.01, 400); sound('boss', 'boss', { vol: 0.9 }); break
      case 'bossPhase': J.shockwave ? J.shockwave(x, y, { size: ts * 6 }) : J.ring(x, y, { color: Pal.danger, size: ts * 6 }); L.fx.shake(0.012, 350); sound('boss', 'boss', { vol: 0.8 }); break
      case 'bossMove': if (e.kind === 'summon') J.ring(x, y, { color: Pal.danger, size: ts * 3 }); break
      case 'slam': J.shockwave ? J.shockwave(x, y, { size: e.r * EX * 2 }) : J.ring(x, y, { color: Pal.danger, size: e.r * EX * 2 }); L.fx.shake(0.016, 300); sound('', 'explode', { vol: 0.7 }); break
      case 'summon': J.ring(x, y, { color: Pal.danger, size: ts * 2 }); sound('', 'spawn', { vol: 0.6 }); break
      case 'bossDown': if (J.explosion) J.explosion(x, y - ts * 0.5, Math.min(2.4, ts / 36)); J.slowmo && J.slowmo(0.35, 0.8); L.fx.shake(0.014, 400); sound('bossDown', 'explode', { vol: 1 }); break
      case 'chestShow': chest.setVisible(true).setScale(0.2); scene.tweens.add({ targets: chest, scale: 1, duration: 350, ease: 'Back.out' }); J.ring(x, y, { color: Pal.gold, size: ts * 3 }); break
      case 'chest': chest.setTexture(icon('chestOpen', 1.15)); J.burst(x, y - ts * 0.4, { kind: 'star', colors: [Pal.gold, '#ffffff'], count: 24 }); L.fx.confetti && L.fx.confetti(x, y - ts, { sound: false }); sound('chest', 'fanfare', { vol: 0.9 }); break
      case 'crate': { const sp = crates.get(e.id); if (sp) { crates.delete(e.id); sp.destroy() } if (J.debris) J.debris(x, y, { count: 6, colors: [Pal.wood || '#8a5a32', '#d9b38a'], speed: ts * 3 }); else J.burst(x, y, { count: 8 }); sound('', 'hit_wood', { vol: 0.6 }); break }
      case 'dead': L.fx.shake(0.012, 400); J.slowmo && J.slowmo(0.4, 0.6); break
    }
  }

  // ---------- указатель: экран -> мир обратной проекцией ----------
  const WP = [0, 0]
  const toCell = (p) => { P.toWorld(p.worldX, p.worldY + ts * 0.3, WP); return { x: WP[0], y: WP[1] } }
  scene.input.on('pointerdown', (p) => { if (p.wasTouch && sim) tap = toCell(p) })
  if (T.combat !== 'melee') scene.input.setDefaultCursor('crosshair')

  // ---------- свои предметы игры ----------
  // obj: объект Phaser, холст или (scene) => объект; at: { x, y } клеток. Убирается со сменой главы.
  function add(obj, at) {
    if (!sim) { pending.push([obj, at]); return { destroy() { const i = pending.findIndex((p) => p[0] === obj); if (i >= 0) pending.splice(i, 1) } } }
    let o = obj
    try {
      if (typeof obj === 'function') o = obj(scene)
      else if (obj && typeof obj.getContext === 'function') { const key = 'rpg:add:' + addList.length + ':' + Math.round(clock * 1000); scene.textures.addCanvas(key, obj); o = scene.add.image(0, 0, key).setOrigin(0.5, 0.9) }
    } catch (err) { console.warn('[rpg] add:', err); return null }
    if (!o || typeof o.setPosition !== 'function') { console.warn('[rpg] add: a Phaser object, a canvas or (scene) => object is expected'); return null }
    const p = at && typeof at === 'object' ? at : {}
    if (typeof p.x === 'number' && typeof p.y === 'number') { o.setPosition(X(p.x, p.y), Y(p.x, p.y)); if (o.setDepth) o.setDepth(depthOf(p.x, p.y)) }
    addList.push(o)
    return o
  }
  return {
    ts, hw, proj: P, build, update, feel, add, tour, menu, get hero() { return hero }, get blocks() { return blocks.length }, get sim() { return sim },
    // Клетка мира под указателем (мышь) и последнее касание по карте (раз).
    pointer: () => { const p = scene.input.activePointer; return p ? toCell(p) : null },
    takeTap: () => { const t = tap; tap = null; return t },
  }
}
