/*
 * genre-shop2d-theme.js: тема движка «мастерская, магазин, кухня» (genre-shop2d.js, задание 2d-engines, движок C,
 * 03.12.2026: «Мастерская роботов», магазины, кухни и кафе писались с нуля прямоугольниками). Набор лавки (kind:
 * бургерная, кофейня, пиццерия, мастерская роботов, лавка зелий, цветочная) задаёт ящики, станции и рецепты
 * (genre-shop2d-data.js); режимы: дни с целью по выручке и улучшениями между днями (mode: 'days') или бесконечная смена
 * на рекорд (mode: 'rush').
 *
 * Тему пишет агент-модель (данные, а не код). normalizeTheme(raw) никогда не бросает: битое и пустое заменяет значениями
 * набора и пишет замечания (warnings). checkTheme(raw) то же для тестов и агента. Без Phaser и DOM.
 */
import { cleanSounds } from './genre-sounds.js'
import { KITS, KIND_KEYS, WHO, PARTS, kitParts } from './genre-shop2d-data.js'

export { KIND_KEYS, WHO }
export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'real', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'modern', 'desert', 'cyberpunk', 'retro', 'medieval', 'fantasy', 'space', 'underwater']
export const MOODS = ['epic', 'hyper', 'retro', 'adventure', 'race', 'horror', 'space']
export const MODES = ['days', 'rush']
export const CURRENCIES = ['$', '€', '₽', 'R$', 'coins']
export const TIMES = ['day', 'evening', 'night']
export const LEVELS = ['low', 'normal', 'high']
export const UPGRADES = ['speed', 'plates', 'slots', 'patience', 'tips']
export const SOUND_KEYS = ['add', 'cook', 'ready', 'burnt', 'serve', 'pay', 'angry', 'nope', 'trash', 'bell', 'day', 'upgrade', 'win', 'lose', 'start']

// Тексты по умолчанию; {n} {name} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    day: 'День {n}', money: 'Выручка', goal: 'Цель', wallet: 'Касса', guests: 'Гости', combo: 'Серия', lives: 'Сердца', best: 'Рекорд',
    play: 'Открыть', next: 'Следующий день', retry: 'Ещё раз', menu: 'В меню', shop: 'Улучшения', buy: 'Купить', maxed: 'Макс.', level: 'ур. {n}',
    dayDone: 'День закрыт!', dayFail: 'Мало выручки', win: 'Победа!', lose: 'Смена окончена', newRecord: 'Новый рекорд!', record: 'Рекорд: {n}',
    go: 'Открываемся!', angry: 'Гость ушёл недовольным', perfect: 'Идеально!', tip: 'чаевые', nope: 'Такого никто не ждёт', burnt: 'Подгорело!', busy: 'Станция занята',
    earned: 'Выручка: {n}', goalDay: 'Заработай за день: {n}', goalRush: 'Обслужи как можно больше гостей', served: 'Обслужено: {n}', lifeLost: 'Осталось сердец: {n}',
    stars: 'Звёзды: {n} из 3', order: 'Заказ', last: 'Последний гость!', rushOn: 'Гости идут всё чаще',
    intro_days: 'Собирай заказы по рецептам, пока гости ждут', intro_rush: 'Бесконечная смена: успей обслужить всех',
    up_speed: 'Быстрые станции', up_plates: 'Ещё поднос', up_slots: 'Ещё место на станциях', up_patience: 'Уют: гости ждут дольше', up_tips: 'Больше чаевых',
  },
  en: {
    day: 'Day {n}', money: 'Earned', goal: 'Goal', wallet: 'Cash', guests: 'Guests', combo: 'Streak', lives: 'Hearts', best: 'Best',
    play: 'Open', next: 'Next day', retry: 'Try again', menu: 'Menu', shop: 'Upgrades', buy: 'Buy', maxed: 'Max', level: 'lv {n}',
    dayDone: 'Day closed!', dayFail: 'Not enough earned', win: 'Victory!', lose: 'Shift over', newRecord: 'New record!', record: 'Best: {n}',
    go: 'We are open!', angry: 'A guest left upset', perfect: 'Perfect!', tip: 'tip', nope: 'Nobody ordered this', burnt: 'Burnt!', busy: 'Station is busy',
    earned: 'Earned: {n}', goalDay: 'Earn in a day: {n}', goalRush: 'Serve as many guests as you can', served: 'Served: {n}', lifeLost: 'Hearts left: {n}',
    stars: 'Stars: {n} of 3', order: 'Order', last: 'Last guest!', rushOn: 'Guests come faster',
    intro_days: 'Make the orders by the recipes while guests wait', intro_rush: 'Endless shift: serve everyone in time',
    up_speed: 'Faster stations', up_plates: 'One more tray', up_slots: 'More room on stations', up_patience: 'Cozy: guests wait longer', up_tips: 'Bigger tips',
  },
  pt: {
    day: 'Dia {n}', money: 'Ganhos', goal: 'Meta', wallet: 'Caixa', guests: 'Clientes', combo: 'Sequência', lives: 'Corações', best: 'Recorde',
    play: 'Abrir', next: 'Próximo dia', retry: 'De novo', menu: 'Menu', shop: 'Melhorias', buy: 'Comprar', maxed: 'Máx.', level: 'nív. {n}',
    dayDone: 'Dia encerrado!', dayFail: 'Ganhos insuficientes', win: 'Vitória!', lose: 'Fim do turno', newRecord: 'Novo recorde!', record: 'Recorde: {n}',
    go: 'Estamos abertos!', angry: 'Um cliente saiu bravo', perfect: 'Perfeito!', tip: 'gorjeta', nope: 'Ninguém pediu isso', burnt: 'Queimou!', busy: 'Estação ocupada',
    earned: 'Ganhos: {n}', goalDay: 'Ganhe no dia: {n}', goalRush: 'Atenda o máximo de clientes', served: 'Atendidos: {n}', lifeLost: 'Corações restantes: {n}',
    stars: 'Estrelas: {n} de 3', order: 'Pedido', last: 'Último cliente!', rushOn: 'Os clientes vêm mais rápido',
    intro_days: 'Monte os pedidos pelas receitas enquanto os clientes esperam', intro_rush: 'Turno sem fim: atenda todos a tempo',
    up_speed: 'Estações rápidas', up_plates: 'Mais uma bandeja', up_slots: 'Mais espaço nas estações', up_patience: 'Conforto: clientes esperam mais', up_tips: 'Gorjetas maiores',
  },
}
export const CONTROLS = {
  ru: { mouse: 'Мышь: нажимай на ящики, станции и подносы', keys: 'Клавиши: 1-7 ящики, A S D F станции, Q W E R подносы, X мусор', serve: 'Готовый поднос: нажми на него или на гостя', touch: 'Нажимай на ящики, станции и подносы' },
  en: { mouse: 'Mouse: click crates, stations and trays', keys: 'Keys: 1-7 crates, A S D F stations, Q W E R trays, X trash', serve: 'A ready tray: click it or the guest', touch: 'Tap crates, stations and trays' },
  pt: { mouse: 'Mouse: clique nas caixas, estações e bandejas', keys: 'Teclas: 1-7 caixas, A S D F estações, Q W E R bandejas, X lixo', serve: 'Bandeja pronta: clique nela ou no cliente', touch: 'Toque nas caixas, estações e bandejas' },
}
export function controlsOf(T) {
  const C = CONTROLS[T.lang] || CONTROLS.en
  return { keys: [C.mouse, C.keys, C.serve], touch: [C.touch, C.serve] }
}

const TITLE = {
  burger: ['Бургерная', 'Burger Joint', 'Hamburgueria'], coffee: ['Кофейня', 'Coffee Corner', 'Cafeteria'], pizza: ['Пиццерия', 'Pizza Place', 'Pizzaria'],
  robots: ['Мастерская роботов', 'Robot Workshop', 'Oficina de Robôs'], potions: ['Лавка зелий', 'Potion Shop', 'Loja de Poções'], flowers: ['Цветочная лавка', 'Flower Shop', 'Floricultura'],
}
const LI = { ru: 0, en: 1, pt: 2 }
export const partName = (p, lang) => ((PARTS[p] && PARTS[p].name) || [p, p, p])[LI[lang] || 0]
const CUR = { ru: '₽', en: '$', pt: 'R$' }
// Множитель цен: рубли и реалы крупнее, чтобы цены читались как настоящие.
export const CUR_K = { '$': 1, '€': 1, '₽': 10, 'R$': 5, coins: 1 }

const DASH = /\s*[—–]\s*/g
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined)
const range = (v, a, b) => v === undefined || (typeof v === 'number' && v >= a && v <= b)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
function obj(raw, k, warn) {
  if (raw[k] !== undefined && !isObj(raw[k])) warn(k + ': an object is expected')
  return isObj(raw[k]) ? raw[k] : {}
}

// Свои рецепты темы: детали только из набора, 1-6 деталей, цена 1-99; меньше двух годных: рецепты набора.
function cleanRecipes(raw, kit, lang, warn) {
  const parts = kitParts(kit), out = []
  if (raw === undefined) return kit.recipes.map((r) => ({ id: r.id, parts: r.parts.slice(), price: r.price, side: !!r.side, name: r.name[LI[lang]] }))
  if (!Array.isArray(raw)) { warn('recipes: a list is expected'); return cleanRecipes(undefined, kit, lang, warn) }
  raw.slice(0, 8).forEach((r, i) => {
    if (!isObj(r)) { warn('recipes[' + i + ']: an object is expected'); return }
    const ps = Array.isArray(r.parts) ? r.parts.filter((p) => parts.includes(p)) : []
    if (!Array.isArray(r.parts) || ps.length !== r.parts.length) warn('recipes[' + i + '].parts: only ' + parts.join(' '))
    if (!ps.length || ps.length > 6) { warn('recipes[' + i + ']: 1 to 6 parts'); return }
    if (!range(r.price, 1, 99)) warn('recipes[' + i + '].price: 1 to 99')
    for (const k of Object.keys(r)) if (!['name', 'parts', 'price', 'side'].includes(k)) warn('recipes[' + i + '].' + k.slice(0, 20) + ': unknown')
    const key = ps.slice().sort().join('+')
    if (out.some((o) => o.parts.slice().sort().join('+') === key)) { warn('recipes[' + i + ']: the same parts as another recipe'); return }
    out.push({ id: 'r' + i, parts: ps.slice(0, 6), price: int(r.price, 6 + ps.length * 3, 1, 99), side: r.side === true || (r.side === undefined && ps.length === 1 && out.length > 0), name: cleanText(r.name, 28) || ps.map((p) => partName(p, lang)).join(' + ') })
  })
  if (raw.length > 8) warn('recipes: 8 at most')
  if (out.filter((r) => !r.side).length < 1 || out.length < 2) { warn('recipes: at least 2 good recipes, kit recipes are used'); return cleanRecipes(undefined, kit, lang, warn) }
  return out
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const kind = pick(raw.kind, KIND_KEYS) || (raw.kind !== undefined && warn('kind: ' + KIND_KEYS.join(' ')), 'burger')
  const kit = KITS[kind]
  const mode = pick(raw.mode, MODES) || (raw.mode !== undefined && warn('mode: days or rush'), 'days')
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: ' + STYLES.join(' ')), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: ' + SETTINGS.join(' ')), style === 'neon' ? 'cyberpunk' : kit.setting)
  const days = mode === 'rush' ? 1 : int(raw.days, 5, 1, 10)
  if (!range(raw.days, 1, 10)) warn('days: 1 to 10')
  const lives = int(raw.lives, 3, 1, 5)
  if (!range(raw.lives, 1, 5)) warn('lives: 1 to 5 (rush)')

  const cr = obj(raw, 'customers', warn)
  let who = Array.isArray(cr.who) ? cr.who.filter((w) => WHO.includes(w)) : kit.who.slice()
  if (cr.who !== undefined && (!Array.isArray(cr.who) || who.length !== cr.who.length)) warn('customers.who: ' + WHO.join(' '))
  if (!who.length) who = kit.who.slice()
  const customers = {
    who: [...new Set(who)],
    patience: pick(cr.patience, LEVELS) || (cr.patience !== undefined && warn('customers.patience: low normal high'), 'normal'),
  }
  for (const k of Object.keys(cr)) if (!['who', 'patience'].includes(k)) warn('customers.' + k.slice(0, 20) + ': unknown')

  const recipes = cleanRecipes(raw.recipes, kit, lang, warn)
  const currency = pick(raw.currency, CURRENCIES) || (raw.currency !== undefined && warn('currency: ' + CURRENCIES.join(' ')), CUR[lang])
  const upgrades = raw.upgrades === undefined ? mode === 'days' : raw.upgrades === true
  if (raw.upgrades !== undefined && typeof raw.upgrades !== 'boolean') warn('upgrades: true or false')
  const time = pick(raw.time, TIMES) || (raw.time !== undefined && warn('time: day evening night'), style === 'neon' || setting === 'cyberpunk' ? 'evening' : 'day')
  const difficulty = pick(raw.difficulty, ['easy', 'normal', 'hard']) || (raw.difficulty !== undefined && warn('difficulty: easy normal hard'), 'normal')

  const sr = obj(raw, 'shop', warn)
  const shop = { name: cleanText(sr.name, 28), wall: color(sr.wall), floor: color(sr.floor), accent: color(sr.accent) }
  for (const k of ['wall', 'floor', 'accent']) if (sr[k] !== undefined && !shop[k]) warn('shop.' + k + ': #hex expected')
  for (const k of Object.keys(sr)) if (!['name', 'wall', 'floor', 'accent'].includes(k)) warn('shop.' + k.slice(0, 20) + ': unknown')

  const texts = { ...TEXTS[lang], intro: TEXTS[lang]['intro_' + mode] }
  const tx = obj(raw, 'texts', warn)
  const OWN = ['intro', 'win', 'lose', 'dayDone', 'dayFail', 'go', 'angry', 'perfect', 'nope', 'burnt', 'last']
  for (const k of Object.keys(tx)) { if (OWN.includes(k)) texts[k] = cleanText(tx[k], 120) || texts[k]; else warn('texts.' + k.slice(0, 20) + ': unknown') }
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music))
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (raw.sounds !== undefined && !isObj(raw.sounds)) warn('sounds: an object is expected')
  const known = ['kind', 'mode', 'title', 'subtitle', 'lang', 'style', 'setting', 'music', 'days', 'lives', 'customers', 'recipes', 'currency', 'upgrades', 'time', 'difficulty', 'shop', 'texts', 'sounds', 'seed', 'menu', 'light', 'post', 'noise', 'sprites']
  for (const k of Object.keys(raw)) if (!known.includes(k)) warn(k.slice(0, 20) + ': unknown field')
  const theme = {
    kind, mode, title: cleanText(raw.title, 60, true) || TITLE[kind][LI[lang]], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, music, sounds,
    days, lives, customers, recipes, currency, upgrades, time, difficulty, shop, texts, seed: int(raw.seed, 7, 1, 1e6),
    kit: { look: kit.look, plate: kit.plate, burnt: kit.burnt, sources: kit.sources.slice(), stations: kit.stations.map((s) => ({ ...s })) },
  }
  // Ящики и станции только те, что нужны рецептам темы (свои рецепты могут обойтись без части набора).
  const need = new Set(recipes.flatMap((r) => r.parts))
  theme.kit.stations = theme.kit.stations.filter((s) => need.has(s.out))
  for (const s of theme.kit.stations) need.add(s.in)
  theme.kit.sources = theme.kit.sources.filter((p) => need.has(p))
  const ctl = controlsOf(theme)
  texts.keys = ctl.keys
  texts.touch = ctl.touch
  return { theme, warnings }
}

export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))
// Цена с валютой: 12 -> «120 ₽», «$12», «R$ 60», «12».
export function money(T, v) {
  const n = Math.round(v), c = T.currency
  return c === '$' ? '$' + n : c === '€' ? n + ' €' : c === 'R$' ? 'R$ ' + n : c === '₽' ? n + ' ₽' : String(n)
}
