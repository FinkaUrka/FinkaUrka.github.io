/*
 * look2d-sprites.js: спрайты с наших 3D-моделей для 2D-движков (задание 2d-quality, 30.11.2026). Обычный скрипт,
 * look2d.js ставит его сам рядом с собой. Листы снимает scripts/golem-sprites/bake.mjs (закрытая часть) в папку
 * golem-sprites@1 рядом с набором (в архиве игры: lib/golem-sprites@1/ у страницы): <Имя>.png и <Имя>_n.png (карта
 * рельефа), manifest.json. Модели CC0 (Quaternius, Kenney).
 *
 *   await Golem.sprites2d.preload(['Human', 'Orc'])   картинки и описание (экран загрузки ждёт); нет папки — false
 *   Golem.sprites2d.pick(who, 'hero' | 'enemy')       имя листа для героя или врага темы (look.sprite или по виду тела)
 *   Golem.sprites2d.draw(ctx, имя, сторона, анимация, кадр, { fw, fh, ay, size, flip, normal })   кадр на холст
 *   Golem.sprites2d.normals(scene, ключ, кадров, fw, fh, (ctx, i) => draw(..., { normal: true }))   рельеф листа
 *   Golem.sprites2d.useFor(theme)                     включены ли листы для темы (Phaser 4; ретро-стили или sprites: true)
 *   draw(..., { style: 'toon' })                      мультяшный кадр (04.12.2026): ступени света по рельефу листа, ярче
 *                                                     цвет, тёмная обводка и линии на стыках (toon, anime); лист тот же
 *
 * Стороны: s se e ne n (сверху в три четверти) и side (сбоку лицом вправо); sw w nw — зеркало se e ne. Анимации:
 * idle walk run attack hurt death. Движки genre-side и genre-rpg берут листы сами (8, 16, 32 бита в Phaser 4), тема
 * sprites: false — прежние рисунки кодом, sprites: true — листы и в других стилях (toon и ретро — листы и без него).
 * Обычные люди (Man Woman Grandpa Grandma Kid Girl, 04.12.2026): люди кодом набора, кадр 128, только idle walk hurt.
 */
;(function (root) {
  'use strict'
  const G = root.Golem
  if (!G || G.sprites2d) return
  const doc = root.document
  const warn = (where, e) => { try { console.warn('[golem-kit] look2d-sprites ' + where, e) } catch (_) {} }
  const DIR = 'golem-sprites@1'
  const MIRROR = { sw: 'se', w: 'e', nw: 'ne' }
  const RETRO = { '8bit': 1, '16bit': 1, '32bit': 1 }

  // Папка листов: рядом с golem-kit@1 (адрес этого скрипта) или lib/ у страницы (архив, «Играть.html»).
  const own = (() => { try { const s = doc && doc.currentScript && doc.currentScript.src; return s && /look2d-sprites\.js/.test(s) ? s : '' } catch (_) { return '' } })()
  let base = own ? own.replace(/golem-kit@1\/look2d-sprites\.js.*$/, DIR + '/') : 'lib/' + DIR + '/'
  const state = { man: null, img: {}, failed: false, cel: {}, props: {} }
  const loadImg = (src) => new Promise((ok) => { const im = new root.Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src })
  async function manifest() {
    if (state.man || state.failed) return state.man
    try {
      let r = await root.fetch(base + 'manifest.json')
      if (!r.ok && base !== 'lib/' + DIR + '/') { base = 'lib/' + DIR + '/'; r = await root.fetch(base + 'manifest.json') }
      state.man = r.ok ? await r.json() : null
    } catch (_) { state.man = null }
    if (!state.man) state.failed = true
    return state.man
  }
  // preload(names): листы цвета и рельефа. Отдаёт true, если всё пришло.
  async function preload(names) {
    const man = await manifest()
    if (!man) return false
    let ok = true
    await Promise.all([].concat(names || []).map(async (n) => {
      const c = man.characters && man.characters[n]
      if (!c) { ok = false; return }
      if (state.img[n]) return
      const [col, nor] = await Promise.all([loadImg(base + c.file), loadImg(base + c.normal)])
      if (col) state.img[n] = { col, nor, info: c }
      else ok = false
    }))
    return ok
  }
  const has = (n) => !!state.img[n]
  // Вещи листом (монета вида сбоку, scripts/golem-sprites/bake-props.mjs): props(view) грузит лист, prop(view, name) — холст вещи.
  async function props(view) {
    const man = await manifest(), pr = man && man.props && man.props[view]
    if (!pr) return false
    if (!state.props[view]) state.props[view] = { img: await loadImg(base + pr.file), items: pr.items || {} }
    return !!state.props[view].img
  }
  function prop(view, name) {
    const p = state.props[view], r = p && p.img && p.items[name]
    if (!r || !doc) return null
    const c = doc.createElement('canvas'); c.width = r[2]; c.height = r[3]
    c.getContext('2d').drawImage(p.img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3])
    return c
  }

  // Тема: листы в Phaser 4 в ретро-стилях и в toon (мультяшная обработка листа, Дима 04.12) или при sprites: true;
  // не при sprites: false.
  function useFor(T) {
    if (!T || T.sprites === false) return false
    const v4 = G.light2d && G.light2d.v4 && G.light2d.v4()
    // 04.12 (часть D): листы во всех стилях по умолчанию (герой и враги готовыми картинками), рисунок кодом только
    // при sprites: false.
    return !!v4
  }
  // Имя листа: look.sprite темы (имя из манифеста) или по виду тела и словам.
  const WORDS = [[/ninja|ниндз|шиноби|assassin|ассасин|самура|samurai|ronin/i, 'Ninja_2'], [/slime|blob|слиз|желе|gel|ooze/i, 'Green_Blob'], [/wolf|волк|dog|пёс|пес|собак|fox|лис|hound|lobo|cão|raposa/i, 'Wolf'], [/orc|орк|goblin|гоблин|troll|тролл|brute|громил|ogre|огр/i, 'Orc']]
  // Враг-человек (14.12: полицейский, стражник и браконьер выходили зелёным орком): лист героя по оружию и шлему, в
  // современном мире и с огнестрелом рисунок кодом в цветах темы (маска, каска, ствол).
  const MAN = /bandit|бандит|raider|солдат|soldier|guard|страж|knight|рыцар|warrior|воин/i, GUN = /blaster|pistol|rifle|gun|shotgun|smg/i
  // Монстры листами (04.12, list.js): после прежних слов, чтобы рыцарь-дракон остался рыцарем.
  WORDS.push([/demon|демон|дьявол|devil|\bimps?\b|diabo|demônio/i, 'Demon_2'], [/ghost|призрак|привидени|wraith|phantom|fantasma/i, 'Ghost'], [/spider|паук|паучи|aranha/i, 'Spider'], [/\bbats?\b|летуч|morcego/i, 'Bat'], [/dragon|дракон|drake|wyvern|dragão/i, 'Dragon'], [/mushroom|гриб|fung[ui]|cogumelo/i, 'Mushnub_Evolved'], [/yeti|йети|bigfoot|sasquatch/i, 'Yeti_2'], [/\bfrogs?\b|лягуш|\btoads?\b|жаб[аы]|\bsapos?\b/i, 'Frog'])
  const BODY = { slime: 'Green_Blob', beast: 'Wolf', rat: 'Wolf', mouse: 'Wolf', skeleton: 'Orc', undead: 'Orc' }
  function pick(who, role, T) {
    if (!who) return null
    const look = who.look || {}
    if (typeof look.sprite === 'string') return look.sprite
    if (look.sprite === false || who.px || look.kit) return null
    const text = [who.name, who.id, who.kind, look.body].filter((v) => typeof v === 'string').join(' ')
    // Герой (Дима 04.12: «главный герой нарисован супер стрёмно»): лист героя по словам, оружию и шлему (heroPick).
    if (role === 'hero') return heroPick(who, look, text, T)
    const man = look.body === 'human' || look.body === 'soldier' || (!look.body && MAN.test(text))
    for (const [re, n] of WORDS) if (re.test(text) && !(man && n === 'Orc' && !/orc|орк|goblin|гоблин|troll|тролл/i.test(text))) return n
    return man ? foePick(who, look, text, T) : BODY[look.body] || null
  }
  // Герои листами (рыцарь, маг, разбойник с ножами, стрелок с арбалетом, варвар): слова имени, оружие, шлем; человек
  // без примет — рыцарь, в современном мире Human. Зверь, робот, скафандр, своя фигура — рисунок кодом.
  const HERO_WORDS = [[/knight|рыцар|paladin|паладин|warrior|воин|\bsir\b|(?:^|[^а-яё])сэр(?![а-яё])|cavaleiro|guerreir/i, 'Knight'], [/mage|wizard|(?:^|[^а-яё])маг(?![иа-яё])|колдун|волшеб|чароде|witch|ведьм|sorcer|fairy|(?:^|[^а-яё])фе[яи](?![а-яё])|bruxa|\bmago\b|\bfada\b/i, 'Mage'], [/archer|лучни|ranger|следопыт|hunter|охотни|\bbow\b|crossbow|арбалет|arqueir|caçador/i, 'Ranger'], [/rogue|(?:^|[^а-яё])вор(?![а-яё])|thief|разбойн|assassin|ассасин|ninja|ниндз|шпион|\bspy\b|ladr[ãa]o|espi[ãa]o/i, 'Rogue'], [/barbarian|варвар|viking|викинг|berserk|берсерк|bárbaro/i, 'Barbarian']]
  const HERO_WEAPON = { sword: 'Knight', hammer: 'Knight', spear: 'Knight', mace: 'Knight', staff: 'Mage', wand: 'Mage', magic: 'Mage', bow: 'Ranger', crossbow: 'Ranger', dagger: 'Rogue', knife: 'Rogue', claws: 'Rogue', axe: 'Barbarian' }
  const HERO_HELMET = { knight: 'Knight', crown: 'Knight', witch: 'Mage', hood: 'Ranger', mask: 'Rogue', horns: 'Barbarian', horned: 'Barbarian' }
  const MODERN = /modern|cyberpunk|space|retro/
  // Внешность из темы важнее оружия (13.12: у демона с красной кожей и рогами в руке был меч, и выходил рыцарь).
  // Демон и не людская кожа (красная, зелёная, синяя): готовые герои сюда не годятся, рисунок кодом в цветах темы.
  const DEMON_WORDS = /demon|демон|дьявол|devil|(?<![а-яё])(ч[её]рт|бес)(?![а-яё])|diabo|demônio/i
  function oddSkin(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim().replace(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i, '$1$1$2$2$3$3'))
    if (!m) return false
    const n = parseInt(m[1], 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo
    if (d < 40) return false
    const h = ((hi === r ? (g - b) / d : hi === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360
    return h > 50 && h < 345 ? true : (h < 12 || h >= 345) && d / hi > 0.6
  }
  function heroPick(who, look, text, T) {
    if (DEMON_WORDS.test(text) || oddSkin(look.skin)) return null
    if ((look.kind && look.kind !== 'human') || look.ears || (look.body && look.body !== 'human') || /space|visor/.test(look.helmet || '')) return null
    for (const [re, n] of HERO_WORDS) if (re.test(text)) return n
    // Современный мир: обычный человек, а не рыцарь с молотом.
    if (T && MODERN.test(T.setting || '')) return 'Human'
    const w = look.weapon || who.weapon
    if ((look.helmet === 'hood' || look.helmet === 'mask') && (w === 'sword' || w === 'dagger')) return 'Rogue'
    if (HERO_WEAPON[w]) return HERO_WEAPON[w]
    if (HERO_HELMET[look.helmet]) return HERO_HELMET[look.helmet]
    return 'Knight'
  }
  // Тот же лист, что у героя, врагу не даём: в драке их не различить.
  function foePick(who, look, text, T) {
    if (!T || MODERN.test(T.setting || '') || GUN.test(look.weapon || who.weapon || '')) return null
    const n = heroPick(who, { ...look, body: 'human' }, text, T), h = T.hero ? pick(T.hero, 'hero', T) : 'Knight'
    return n && n !== 'Human' && n !== h ? n : null
  }
  const HEROES = ['Knight', 'Mage', 'Rogue', 'Ranger', 'Barbarian']
  // Имена листов темы движка (герой, враги, вожаки), чтобы загрузить заранее.
  function namesFor(T) {
    if (!useFor(T)) return []
    const out = new Set(), add = (w, r) => { const n = pick(w, r, T); if (n) out.add(n) }
    add(T.hero, 'hero')
    for (const f of T.enemies || []) add(f, 'enemy')
    if (T.boss) add(T.boss, 'enemy')
    for (const c of T.chapters || []) if (c && c.boss) add(c.boss, 'enemy')
    return [...out]
  }

  // ---------- мультяшный вид (toon, anime) ----------
  // Лист снят ровным светом сверху слева; рельеф листа знает нормаль каждой точки. Свет по нормали режется на ступени
  // (цвет делится на ровный свет и умножается на свет ступени, так рисунок одежды и лица остаётся), цвет ярче, вокруг
  // фигуры тёмная обводка, на стыках частей (рука перед телом: нормаль резко меняется) тонкая линия. Один раз на лист
  // и стиль, вес не растёт: тот же файл.
  const CEL = {
    toon: { cut: [0.14, 0.52], level: [0.46, 0.74, 1.08], sat: 1.28, lift: 1.06, line: 48, inner: 0.42 },
    anime: { cut: [0.3], level: [0.6, 1.04], sat: 1.14, lift: 1.08, line: 64, inner: 0.55 },
    // Пиксельные и ретро (04.12): ровные ступени света и сочный цвет до сетки, обводку ставит outline() после сетки.
    pixel: { cut: [0.18, 0.56], level: [0.52, 0.8, 1.1], sat: 1.4, lift: 1.08, line: 0, inner: 9 },
  }
  const SUN = (() => { const v = [-0.55, 0.75, 0.6], l = Math.hypot(v[0], v[1], v[2]); return v.map((a) => a / l) })()
  const smoothLight = (d) => 0.42 + 0.66 * (d > 0 ? d : 0)
  const inkOf = (hex) => { const n = parseInt(String(hex || '#1a1030').replace('#', '').slice(0, 6), 16) || 0x1a1030; return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
  // Чистая часть (без холста, для тестов): цвет и рельеф RGBA w x h, кадр F -> новый цвет.
  function celCore(c, nm, w, h, F, kind, ink) {
    const k = CEL[kind] || CEL.toon, out = new Uint8ClampedArray(c.length), N = w * h
    if (!Array.isArray(ink)) ink = inkOf(ink)
    const band = (d) => { let b = 0; while (b < k.cut.length && d > k.cut[b]) b++; return b }
    const mid = k.level.map((v) => v)
    const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N)
    for (let i = 0; i < N; i++) { nx[i] = nm[i * 4] / 127.5 - 1; ny[i] = nm[i * 4 + 1] / 127.5 - 1; nz[i] = nm[i * 4 + 2] / 127.5 - 1 }
    // Свет по нормали, сглаженный 3x3 по фигуре: шум сжатого рельефа не даёт крапинок на границе ступеней.
    const D0 = new Float32Array(N), D = new Float32Array(N)
    for (let i = 0; i < N; i++) D0[i] = nx[i] * SUN[0] + ny[i] * SUN[1] + nz[i] * SUN[2]
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!c[i * 4 + 3]) continue
      let sum = 0, n = 0
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (c[j * 4 + 3] > 100) { sum += D0[j]; n++ } }
      D[i] = n ? sum / n : D0[i]
    }
    for (let i = 0; i < N; i++) {
      const a = c[i * 4 + 3]
      if (!a) continue
      const d = D[i]
      const r0 = Math.max(0.45, Math.min(1.9, (mid[band(d)] / smoothLight(d)) * k.lift))
      let r = c[i * 4] * r0, g = c[i * 4 + 1] * r0, b = c[i * 4 + 2] * r0
      const l = r * 0.3 + g * 0.59 + b * 0.11
      r = l + (r - l) * k.sat; g = l + (g - l) * k.sat; b = l + (b - l) * k.sat
      out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a
    }
    // Линии на стыках: соседняя точка повёрнута резко (угол нормалей) и другого цвета (рука перед телом, а не пальцы
    // одной кисти), обе непрозрачные.
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
      const i = y * w + x
      if (c[i * 4 + 3] < 200) continue
      let edge = 0
      for (const j of [i + 1, i + w]) {
        if (c[j * 4 + 3] < 200) continue
        if (Math.abs(c[i * 4] - c[j * 4]) + Math.abs(c[i * 4 + 1] - c[j * 4 + 1]) + Math.abs(c[i * 4 + 2] - c[j * 4 + 2]) < 48) continue
        const dot = nx[i] * nx[j] + ny[i] * ny[j] + nz[i] * nz[j]
        if (1 - dot > k.inner) edge = 1
      }
      if (edge) { out[i * 4] = out[i * 4] * 0.25 + ink[0] * 0.75; out[i * 4 + 1] = out[i * 4 + 1] * 0.25 + ink[1] * 0.75; out[i * 4 + 2] = out[i * 4 + 2] * 0.25 + ink[2] * 0.75 }
    }
    if (!k.line) return out
    // Обводка силуэта толщиной кадр / line (у кадра 64 две точки, у 128 три).
    const lw = Math.max(1, Math.round(F / k.line)), solid = new Uint8Array(N)
    for (let i = 0; i < N; i++) solid[i] = c[i * 4 + 3] > 110 ? 1 : 0
    let edge = solid
    for (let s = 0; s < lw; s++) {
      const nxt = new Uint8Array(N)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; nxt[i] = edge[i] || (x > 0 && edge[i - 1]) || (x < w - 1 && edge[i + 1]) || (y > 0 && edge[i - w]) || (y < h - 1 && edge[i + w]) ? 1 : 0 }
      edge = nxt
    }
    for (let i = 0; i < N; i++) {
      if (!edge[i] || solid[i]) continue
      const a = out[i * 4 + 3] / 255
      out[i * 4] = ink[0] * (1 - a) + out[i * 4] * a; out[i * 4 + 1] = ink[1] * (1 - a) + out[i * 4 + 1] * a; out[i * 4 + 2] = ink[2] * (1 - a) + out[i * 4 + 2] * a; out[i * 4 + 3] = 255
    }
    return out
  }
  const CEL_STYLE = { toon: 'toon', anime: 'anime', pixel: 'pixel', '8bit': 'pixel', '16bit': 'pixel', '32bit': 'pixel' }
  // Обводка в 1 точку цветом ink вокруг непрозрачного (кадр после сетки пиксельного стиля: силуэт читается).
  function outline(c, ink) {
    const x = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height, img = x.getImageData(0, 0, w, h), d = img.data, N = w * h
    const rgb = Array.isArray(ink) ? ink : inkOf(ink), solid = new Uint8Array(N)
    for (let i = 0; i < N; i++) solid[i] = d[i * 4 + 3] > 100 ? 1 : 0
    for (let y = 0; y < h; y++) for (let X = 0; X < w; X++) {
      const i = y * w + X
      if (solid[i]) continue
      if ((X > 0 && solid[i - 1]) || (X < w - 1 && solid[i + 1]) || (y > 0 && solid[i - w]) || (y < h - 1 && solid[i + w])) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255 }
    }
    x.putImageData(img, 0, 0)
    return c
  }
  const celKind = (style) => CEL_STYLE[style] || null
  // Мультяшный лист (холст) для стиля; нет рельефа или холста — null (кадр как снят).
  function cel(name, style, ink) {
    const kind = CEL_STYLE[style], s = state.img[name]
    if (!kind || !s || !s.nor || !doc) return null
    const key = name + ':' + kind + ':' + (ink || '')
    if (state.cel[key] !== undefined) return state.cel[key]
    let out = null
    try {
      const w = s.col.naturalWidth || s.col.width, h = s.col.naturalHeight || s.col.height
      const cv = doc.createElement('canvas'); cv.width = w; cv.height = h
      const x = cv.getContext('2d', { willReadFrequently: true })
      x.drawImage(s.nor, 0, 0, w, h)
      const nm = x.getImageData(0, 0, w, h).data
      x.clearRect(0, 0, w, h); x.drawImage(s.col, 0, 0)
      const img = x.getImageData(0, 0, w, h)
      img.data.set(celCore(img.data, nm, w, h, s.info.frame[0], kind, ink))
      x.putImageData(img, 0, 0)
      out = cv
    } catch (e) { warn('cel ' + name, e) }
    state.cel[key] = out
    return out
  }

  // Кадр листа на холст: ноги в (fw / 2, fh * ay), высота кадра листа size * fh. normal: карта рельефа вместо цвета
  // (при зеркале x нормали меняет знак: красный канал инвертируется). style: 'toon' | 'anime' — мультяшный кадр,
  // ink — цвет обводки (палитра стиля).
  function draw(x, name, view, anim, i, o) {
    const s = state.img[name]
    if (!s) return false
    o = o || {}
    const info = s.info, F = info.frame[0], mir = MIRROR[view], v = mir || view
    const row = info.views.indexOf(v), a = info.anims[anim] || info.anims.idle
    if (row < 0 || !a) return false
    const col = a.col + Math.max(0, Math.min(a.frames - 1, Math.round(i) | 0))
    const fw = o.fw || F, fh = o.fh || F, size = (o.size || 1) * fh, ay = o.ay === undefined ? info.anchor[1] : o.ay
    const flip = !!mir !== !!o.flip
    const src = o.normal ? s.nor : (o.style && cel(name, o.style, o.ink)) || s.col
    if (!src) return false
    x.save()
    x.imageSmoothingEnabled = true
    if ('imageSmoothingQuality' in x) x.imageSmoothingQuality = 'high'
    x.translate(fw / 2, fh * ay)
    if (flip) x.scale(-1, 1)
    x.drawImage(src, col * F, row * F, F, F, -size / 2, -size * info.anchor[1], size, size)
    x.restore()
    if (o.normal && flip) {
      // Зеркало: нормаль по x в другую сторону.
      const img = x.getImageData(0, 0, fw, fh), d = img.data
      for (let k = 0; k < d.length; k += 4) if (d[k + 3]) d[k] = 255 - d[k]
      x.putImageData(img, 0, 0)
    }
    return true
  }
  // Рельеф готового листа (кадры в ряд или сеткой cols): тот же рисунок кадров картой рельефа, в источник текстуры.
  function normals(scene, key, n, fw, fh, paint, cols, unit) {
    try {
      if (!scene.textures.exists(key)) return false
      const t = scene.textures.get(key), src = t.getSourceImage(), C = cols || n
      const c = doc.createElement('canvas'); c.width = src.width; c.height = src.height
      const x = c.getContext('2d', { willReadFrequently: true })
      x.fillStyle = 'rgb(128,128,255)'; x.fillRect(0, 0, c.width, c.height)
      const f = doc.createElement('canvas'); f.width = fw; f.height = fh
      const fx = f.getContext('2d', { willReadFrequently: true })
      for (let i = 0; i < n; i++) { fx.clearRect(0, 0, fw, fh); paint(fx, i); x.clearRect((i % C) * fw, Math.floor(i / C) * fh, fw, fh); x.fillRect((i % C) * fw, Math.floor(i / C) * fh, fw, fh); x.drawImage(f, (i % C) * fw, Math.floor(i / C) * fh) }
      // Пиксельные стили: рельеф на той же сетке (уменьшить и увеличить без сглаживания).
      if (unit > 1) { const sm = doc.createElement('canvas'); sm.width = Math.max(1, Math.round(c.width / unit)); sm.height = Math.max(1, Math.round(c.height / unit)); const sx = sm.getContext('2d'); sx.imageSmoothingEnabled = true; sx.drawImage(c, 0, 0, sm.width, sm.height); x.imageSmoothingEnabled = false; x.clearRect(0, 0, c.width, c.height); x.drawImage(sm, 0, 0, c.width, c.height) }
      // Прозрачность как у цвета (пиксельная сетка листа уже приведена).
      const a = src.getContext ? src.getContext('2d').getImageData(0, 0, src.width, src.height).data : null
      if (a) { const img = x.getImageData(0, 0, c.width, c.height), d = img.data; for (let k = 3; k < d.length; k += 4) d[k] = a[k]; x.putImageData(img, 0, 0) }
      t.setDataSource(c)
      return true
    } catch (e) { warn('normals ' + key, e); return false }
  }
  // Кадр анимации из доли 0..1 (позиция в цикле): номер кадра листа.
  const at = (name, anim, k) => { const s = state.img[name], a = s && (s.info.anims[anim] || s.info.anims.idle); return a ? Math.min(a.frames - 1, Math.floor(k * a.frames)) : 0 }
  // Доля роста персонажа в кадре листа (двуногие выше, слизь и звери ниже): для подгонки под клетку движка.
  // Свои листы (люди кодом) пишут долю в манифест (fill).
  const fill = (name) => { const s = state.img[name]; return s && s.info.fill ? s.info.fill : s && s.info.arch === 'biped' ? 0.69 : 0.55 }

  // ready(theme): обещание движку перед сценой — листы темы загружены (экран загрузки ждёт); выключено — сразу.
  function ready(T) {
    const names = namesFor(T)
    if (!names.length) return Promise.resolve(false)
    const p = preload(names).catch(() => false)
    return G.loading ? G.loading(p) : p
  }
  // Обычные люди (листы людей кодом): лицом к игроку, не враги.
  const PEOPLE = ['Man', 'Woman', 'Grandpa', 'Grandma', 'Kid', 'Girl']
  G.sprites2d = { ready, preload, has, props, prop, pick, namesFor, HEROES, outline, useFor, draw, normals, at, fill, cel, celCore, celKind, PEOPLE, MIRROR, get base() { return base }, _: state }
})(typeof window !== 'undefined' ? window : this)
