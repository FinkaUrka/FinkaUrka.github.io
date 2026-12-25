/*
 * genre-td-theme.js: тема движка «защита башнями» (genre-td.js). Тему пишет агент-модель (данные, а не код):
 * название, язык, вид (2d или 3d), камера, стиль и сеттинг, карта (форма дороги, размер, пути, свой путь точками),
 * база, золото и жизни, число волн или свои волны, бесконечный режим, враги по ролям (модели бестиария), босс,
 * башни (какие и как названы), тексты, музыка, звуки, множители баланса.
 * normalizeTheme(raw) никогда не бросает: битое и пустое заменяет значениями по умолчанию эпохи сеттинга и пишет
 * замечания (warnings). checkTheme(raw) то же для тестов и проверки агента. Без three и DOM.
 */
import { cleanSounds } from './genre-sounds.js'
import { cleanCamera } from './genre-camera.js'
import { beastName } from './genre-bestiary.js'
import { cleanOwn } from './genre-monster.js'
import {
  LANGS, VIEWS, STYLES, SETTINGS, MOODS, ERAS, ERA, SHAPES, SIZES, SOUND_KEYS, TOWERS, TOWER_IDS, ROLES, ROLE_IDS,
  TD_ENEMIES, TOWER_NAMES, TEXTS, seedOf,
} from './genre-td-data.js'

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const num = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const HEX = /^#[0-9a-f]{6}$/i
const hex = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null)
export function cleanText(v, max = 80, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
const ROLE_ALIAS = { basic: 'normal', grunt: 'normal', walker: 'normal', melee: 'normal', runner: 'fast', rusher: 'fast', scout: 'fast', tank: 'armored', armor: 'armored', heavy: 'armored', brute: 'armored', flyer: 'flying', air: 'flying', fly: 'flying', medic: 'healer', heal: 'healer', shaman: 'healer', split: 'splitter', splits: 'splitter', slime: 'splitter', leader: 'boss' }
const TOWER_ALIAS = { archer: 'gun', archers: 'gun', arrow: 'gun', machinegun: 'gun', mg: 'gun', laser: 'gun', turret: 'gun', bow: 'gun', mortar: 'cannon', catapult: 'cannon', artillery: 'cannon', bomb: 'cannon', splash: 'cannon', ice: 'frost', slow: 'frost', freeze: 'frost', cryo: 'frost', ballista: 'sniper', rail: 'sniper', railgun: 'sniper', lightning: 'tesla', chain: 'tesla', storm: 'tesla', arc: 'tesla', gas: 'poison', acid: 'poison', venom: 'poison', toxic: 'poison', buff: 'support', banner: 'support', aura: 'support', radar: 'support', amplifier: 'support' }
const SHAPE_ALIAS = { random: 'wind', winding: 'wind', curvy: 'wind', serpentine: 'snake', zig: 'zigzag', stairs: 'zigzag', split: 'fork', forks: 'fork', branch: 'fork', double: 'two', '2': 'two', triple: 'three', '3': 'three', spiral: 'spiral', coil: 'spiral' }

// Путь точками [[x, y], ...] в клетках карты W x H: 2-24 точки, иначе null.
function cleanPoints(raw, W, H, warn, where) {
  if (!Array.isArray(raw)) return null
  const pts = []
  for (const p of raw.slice(0, 24)) {
    if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') pts.push([Math.round(num(p[0], 0, W - 1, 0)), Math.round(num(p[1], 0, H - 1, 0))])
    else if (isObj(p) && typeof p.x === 'number' && typeof p.y === 'number') pts.push([Math.round(num(p.x, 0, W - 1, 0)), Math.round(num(p.y, 0, H - 1, 0))])
  }
  if (pts.length < 2) { warn(where + ': 2-24 points [x, y] expected, generated road used'); return null }
  return pts
}

function cleanMap(raw, T, warn) {
  const m = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('map: object expected')
  let size = typeof m.size === 'string' && SIZES[m.size] ? SIZES[m.size] : SIZES.medium
  if (m.size !== undefined && !(typeof m.size === 'string' && SIZES[m.size])) warn('map.size: small | medium | large')
  if (Array.isArray(m.size) && m.size.length === 2) size = [Math.round(num(m.size[0], 10, 24, 16)), Math.round(num(m.size[1], 7, 14, 10))]
  const [W, H] = size
  let shape = typeof m.shape === 'string' ? m.shape.toLowerCase().trim() : ''
  shape = SHAPE_ALIAS[shape] || shape
  if (m.shape !== undefined && !SHAPES.includes(shape)) warn('map.shape: ' + SHAPES.join(' | '))
  if (!SHAPES.includes(shape)) shape = ['wind', 'snake', 'zigzag', 'fork'][T.seed % 4]
  let custom = null
  if (m.path !== undefined) { const p = cleanPoints(m.path, W, H, warn, 'map.path'); if (p) custom = [p] }
  if (Array.isArray(m.paths) && m.paths.length && Array.isArray(m.paths[0]) && Array.isArray(m.paths[0][0])) {
    const list = m.paths.slice(0, 3).map((p, i) => cleanPoints(p, W, H, warn, 'map.paths[' + i + ']')).filter(Boolean)
    if (list.length) custom = list
  }
  const decor = Array.isArray(m.decor) ? m.decor.filter((d) => typeof d === 'string').slice(0, 6) : null
  return { shape, size: [W, H], custom, seed: Math.round(num(m.seed, 1, 1e6, T.seed)), decor, ground: hex(m.ground), road: hex(m.road) }
}

// Враг темы: роль, имя, модель бестиария (по умолчанию модель роли сеттинга), цвета, множители силы.
function cleanEnemy(e, i, T, warn) {
  const where = 'enemies[' + i + ']'
  if (!isObj(e)) { warn(where + ': object expected'); return null }
  let role = typeof e.role === 'string' ? e.role.toLowerCase().trim() : 'normal'
  role = ROLE_ALIAS[role] || role
  if (!ROLE_IDS.includes(role)) { warn(where + '.role: ' + ROLE_IDS.join(' | ')); role = 'normal' }
  const look = isObj(e.look) ? e.look : {}
  const rawModel = typeof look.model === 'string' ? look.model : typeof e.model === 'string' ? e.model : null
  let model = rawModel && beastName(rawModel)
  if (rawModel && !model) warn(where + '.look.model: no library model "' + rawModel.slice(0, 24) + '"')
  if (!model) model = (TD_ENEMIES[T.setting] || TD_ENEMIES.medieval)[role]
  const name = cleanText(e.name, 28) || model.replace(/_/g, ' ')
  const id = (typeof e.id === 'string' && /^[\w-]{1,24}$/.test(e.id) ? e.id : '') || name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 24) || role + i
  const own = cleanOwn(look, warn, where + '.look')
  return {
    id, name, role, model, own, color: hex(look.color), color2: hex(look.color2), size: num(look.size, 0.5, 2.5, 1),
    hp: num(e.hp, 0.3, 4, 1), speed: num(e.speed, 0.4, 2.5, 1), gold: num(e.gold, 0.3, 4, 1),
  }
}

function cleanEnemies(raw, boss, T, warn) {
  const list = []
  if (raw !== undefined && !Array.isArray(raw)) warn('enemies: list expected')
  if (Array.isArray(raw)) for (const [i, e] of raw.slice(0, 8).entries()) { const c = cleanEnemy(e, i, T, warn); if (c && !list.some((x) => x.id === c.id)) list.push(c) }
  if (Array.isArray(raw) && raw.length > 8) warn('enemies: up to 8, the rest dropped')
  if (isObj(boss)) { const b = cleanEnemy({ ...boss, role: 'boss' }, 'boss', T, warn); if (b) { const k = list.findIndex((x) => x.role === 'boss'); if (k >= 0) list.splice(k, 1, b); else list.push(b) } }
  // Роли без врага темы: враг по умолчанию сеттинга (обычный и босс есть всегда, остальные только если темы нет совсем).
  const def = TD_ENEMIES[T.setting] || TD_ENEMIES.medieval
  const need = list.length ? ['normal', 'boss'] : ROLE_IDS
  for (const role of need) if (!list.some((x) => x.role === role)) list.push(cleanEnemy({ role, look: { model: def[role] } }, role, T, () => {}))
  return list
}

// Свои волны: [{ enemyId: count, ... }, ...]; ключи — id или роль врага темы.
function cleanWaves(raw, enemies, warn) {
  const out = []
  for (const [i, w] of raw.slice(0, 30).entries()) {
    if (!isObj(w)) { warn('waves[' + i + ']: object { enemyId: count } expected'); continue }
    const g = []
    for (const [k, v] of Object.entries(w)) {
      if (k === 'boss' && v === true) { g.push({ id: enemies.find((e) => e.role === 'boss').id, n: 1 }); continue }
      const e = enemies.find((x) => x.id === k) || enemies.find((x) => x.role === (ROLE_ALIAS[k] || k))
      if (!e) { warn('waves[' + i + '].' + k.slice(0, 20) + ': no such enemy id or role'); continue }
      const n = Math.round(num(v, 0, 80, 0))
      if (n > 0) g.push({ id: e.id, n })
    }
    if (g.length) out.push(g)
  }
  return out.length ? out : null
}

function cleanTowers(raw, T, warn) {
  const names = TOWER_NAMES[T.era], li = LANGS.indexOf(T.lang)
  const base = (id) => ({ id, name: names[id][li], color: null })
  if (raw === undefined) return TOWER_IDS.map(base)
  const out = []
  const add = (v, extra, i) => {
    let id = typeof v === 'string' ? v.toLowerCase().trim() : ''
    id = TOWER_ALIAS[id] || id
    if (!TOWERS[id]) { warn('towers[' + i + ']: type ' + TOWER_IDS.join(' | ')); return }
    if (out.some((t) => t.id === id)) return
    const t = base(id)
    if (extra) { const n = cleanText(extra.name, 22); if (n) t.name = n; t.color = hex(extra.color) }
    out.push(t)
  }
  if (Array.isArray(raw)) raw.slice(0, 7).forEach((v, i) => (isObj(v) ? add(v.type || v.id, v, i) : add(v, null, i)))
  else if (isObj(raw)) Object.entries(raw).slice(0, 7).forEach(([k, v], i) => add(k, isObj(v) ? v : typeof v === 'string' ? { name: v } : null, i))
  else warn('towers: list of types or { type: { name } } expected')
  if (out.length < 3) { if (raw !== undefined) warn('towers: at least 3 types, defaults added'); for (const id of TOWER_IDS) if (out.length < 3 && !out.some((t) => t.id === id)) out.push(base(id)) }
  // Без пулемёта или снайпера летающих не сбить: добавляем лёгкую башню против воздуха.
  if (!out.some((t) => TOWERS[t.id].air && TOWERS[t.id].dmg > 0)) out.unshift(base('gun'))
  return out
}

export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 40) warnings.push(s) }
  const r = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('theme: object expected')
  const T = {}
  T.lang = LANGS.includes(r.lang) ? r.lang : 'en'
  if (r.lang !== undefined && !LANGS.includes(r.lang)) warn('lang: ru | en | pt')
  T.title = cleanText(r.title, 60) || (T.lang === 'ru' ? 'Защита башнями' : T.lang === 'pt' ? 'Defesa de Torres' : 'Tower Defense') // golem-ru-ok
  T.subtitle = cleanText(r.subtitle, 100)
  T.view = VIEWS.includes(r.view) ? r.view : '3d'
  if (r.view !== undefined && !VIEWS.includes(r.view)) warn('view: 2d | 3d')
  T.camera = cleanCamera(r.camera, ['iso', 'top'], 'iso', warn, { three4: 'iso' })
  T.style = STYLES.includes(r.style) ? r.style : T.view === '2d' ? 'toon' : 'toon'
  // Реализм (look3d-real-stage.js) только у вида 3d; время суток (time) читает только он, по умолчанию день.
  if (r.style === 'real' && T.view === '3d') {
    T.style = 'real'
    T.time = ['day', 'dawn', 'dusk', 'night'].includes(r.time) ? r.time : 'day'
    if (r.time !== undefined && T.time !== r.time) warn('time: day | dawn | dusk | night')
  } else if (r.style === 'real') warn('style real: view 3d only')
  else if (r.style !== undefined && !STYLES.includes(r.style)) warn('style: ' + STYLES.join(' | ') + ' | real')
  T.setting = SETTINGS.includes(r.setting) ? r.setting : 'medieval'
  if (r.setting !== undefined && !SETTINGS.includes(r.setting)) warn('setting: ' + SETTINGS.join(' | '))
  T.era = ERAS.includes(r.era) ? r.era : ERA[T.setting]
  if (r.era !== undefined && !ERAS.includes(r.era)) warn('era: old | now | future')
  T.music = typeof r.music === 'string' && (MOODS.includes(r.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/.test(r.music)) ? r.music : T.era === 'future' ? 'space' : T.era === 'old' ? 'medieval' : 'epic'
  if (r.music !== undefined && T.music !== r.music) warn('music: mood or assets/music/<name>.mp3')
  T.seed = Math.round(num(r.seed, 1, 1e6, seedOf(T.title)))
  T.map = cleanMap(r.map, T, warn)
  T.base = { name: cleanText(isObj(r.base) ? r.base.name : r.base, 30) || '' }
  T.gold = Math.round(num(r.gold, 60, 2000, 160))
  T.lives = Math.round(num(r.lives, 1, 100, 20))
  T.enemies = cleanEnemies(r.enemies, r.boss, T, warn)
  T.waveList = Array.isArray(r.waves) ? cleanWaves(r.waves, T.enemies, warn) : null
  if (r.waves !== undefined && !Array.isArray(r.waves) && typeof r.waves !== 'number') warn('waves: number 10-30 or list of waves')
  T.waves = T.waveList ? T.waveList.length : Math.round(num(r.waves, 5, 30, 15))
  if (typeof r.waves === 'number' && (r.waves < 5 || r.waves > 30)) warn('waves: 5-30')
  T.endless = r.endless === true
  T.perfect = r.perfect === true
  T.towers = cleanTowers(r.towers, T, warn)
  const bal = isObj(r.balance) ? r.balance : {}
  T.balance = { hp: num(bal.hp, 0.4, 3, 1), count: num(bal.count, 0.5, 2.5, 1), speed: num(bal.speed, 0.6, 1.6, 1), gold: num(bal.gold, 0.5, 2.5, 1) }
  const tx = isObj(r.texts) ? r.texts : {}
  T.texts = { ...TEXTS[T.lang] }
  for (const [k, v] of Object.entries(tx)) {
    if (!(k in T.texts) || Array.isArray(T.texts[k])) { warn('texts.' + k.slice(0, 20) + ': unknown key'); continue }
    const s = cleanText(v, 90)
    if (s) T.texts[k] = s
  }
  if (T.subtitle) T.texts.intro = T.subtitle
  T.sounds = cleanSounds(r.sounds, SOUND_KEYS, warn)
  return { theme: T, warnings }
}

export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  return { ok: warnings.length === 0, warnings, theme }
}

export const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m))
export const enemyOf = (T, id) => T.enemies.find((e) => e.id === id) || T.enemies[0]
export const roleStats = (role) => ROLES[role] || ROLES.normal
