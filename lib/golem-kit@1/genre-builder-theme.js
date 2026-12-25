/*
 * genre-builder-theme.js: тема движка «стройка и управление» (genre-builder.js).
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, вид (view: 3d или 2d), карта,
 * ресурсы, постройки, события, цели, тексты, музыка, звуки. normalizeTheme(raw) никогда не бросает: битое и
 * пустое заменяет набором эпохи сеттинга и пишет замечания (warnings). checkTheme(raw) то же для тестов и проверки
 * агента. Без three и DOM: тесты гоняют на голом node (tests/golemGenreBuilder.test.mjs).
 *
 * Вид 2d (Дима 26.11.2026: человек выбрал 2D и просит город, ретро-стили 8 и 16 бит): та же механика, картинка
 * genre-builder-view2d.js. Свои постройки и налётчики в 2D пикселями строками и палитрой (px, pal), как в «три в
 * ряд» и «2D сбоку»: детали L.model рисует только 3D.
 */

import { cleanSounds } from './genre-sounds.js'
import { cleanCamera } from './genre-camera.js'

export const LANGS = ['ru', 'en', 'pt']
export const VIEWS = ['3d', '2d']
// Камера 3D-вида (genre-camera.js): three4 сверху в три четверти (как раньше), iso изометрия, top сверху.
export const CAMERAS = ['three4', 'iso', 'top']
export const STYLES = ['toon', 'lowpoly', 'voxel', 'minimal', 'pixel', '8bit', '16bit', '32bit', 'anime', 'clay', 'neon']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
// Роли построек: дорога, главное здание (одно, стоит с начала), жильё, работа, энергия, украшение, защита.
export const ROLES = ['road', 'hall', 'house', 'work', 'power', 'decor', 'defense']
// Готовые модели (genre-builder-models.js); вид по эпохе сеттинга.
export const MODELS = ['house', 'apartment', 'hall', 'farm', 'mine', 'lumber', 'factory', 'market', 'windmill', 'solar', 'plant', 'dock', 'park', 'well', 'tower', 'dome', 'greenhouse', 'warehouse', 'temple', 'road']
export const PLACES = ['land', 'coast', 'forest', 'rock']
export const EVENTS = ['order', 'influx', 'raid', 'disaster']
export const DISASTERS = ['storm', 'meteor', 'fire', 'quake', 'flood']
export const SIDES = ['north', 'south', 'east', 'west', 'none']
export const SOUND_KEYS = ['build', 'done', 'income', 'demolish', 'deny', 'event', 'raid', 'hit', 'win', 'lose']
export const ERA = { medieval: 'old', fantasy: 'old', nature: 'now', modern: 'now', desert: 'now', underwater: 'now', cyberpunk: 'future', retro: 'future', space: 'future' }
const SHAPES = ['ball', 'dome', 'cone', 'cyl', 'box', 'torus', 'oct', 'rock', 'star', 'half', 'flat', 'hex']
// Службы на улицах (genre-builder-life.js): полиция и армия едут к налётчикам, пожарные к пожару, скорая к раненым.
// Нет поля service: по id и имени постройки (Участок полиции, Госпиталь, Fire station), защита без слов — полиция.
export const SERVICES = ['police', 'army', 'fire', 'medic']
const SVC_WORDS = [['fire', /fire|пожар|bombeir/i], ['medic', /medic|hospital|clinic|ambul|госпит|больниц|клиник|скор|медпункт|врач|saúde/i],
  ['army', /army|military|soldier|barrack|militar|exérc|quartel|арм|воен|блокпост|казарм|солдат/i], ['police', /police|cop\b|sheriff|patrol|políc|delegac|полиц|милиц|шериф|патрул/i]]
export function serviceOf(b, role) {
  if (SERVICES.includes(b.service)) return b.service
  const s = String(b.id || '') + ' ' + String(b.name || '')
  for (const [k, re] of SVC_WORDS) if (re.test(s)) return k
  return role === 'defense' ? 'police' : ''
}

// Тексты по умолчанию; {n} {m} {r} {name} подставляет движок.
export const TEXTS = {
  ru: {
    day: 'День {n}', of: 'из {m}', pop: 'Жители', jobs: 'Работники', goals: 'Цели', demolish: 'Снести', rotate: 'Повернуть', speed: 'Скорость',
    intro: 'Построй поселение и выполни цели', win: 'Поселение процветает', lose: 'Срок вышел', score: 'Очки',
    noMoney: 'Не хватает: {r}', blocked: 'Сюда нельзя', coast: 'Только у воды', forest: 'Только у леса', rock: 'Только у скал',
    locked: 'Откроется при {n} жителях', max: 'Больше не построить', hall: 'Главное здание не снести', repair: 'Починено',
    noRoad: 'Нет дороги', noStaff: 'Нет работников', short: 'Не хватает: {r}', damaged: 'Повреждено',
    order: 'Заказ', orderDone: 'Заказ выполнен', orderFail: 'Заказ сорван', influx: 'Новые жители: {n}', influxLost: 'Не хватило домов: {n}',
    raid: 'Набег!', disaster: 'Бедствие!', calm: 'Опасность миновала', shield: 'Защита!', unlocked: 'Открыто: {name}', goalDone: 'Цель выполнена',
    makes: 'Даёт', uses: 'Тратит', needs: 'Нужно', road: 'дорога', people: 'жилья', guard: 'защита', joy: 'радость рядом', every: 'за {s} с',
    keys: ['Мышь: место, щелчок: построить', 'Перетаскивание: обзор, колесо: масштаб', 'R или правая кнопка: повернуть, X: снести', '1-9: здание, T: скорость'],
    touch: ['Выбери здание внизу и коснись клетки', 'Один палец: обзор, два: масштаб', '⟳ повернуть, 🧹 снести'],
  },
  en: {
    day: 'Day {n}', of: 'of {m}', pop: 'Residents', jobs: 'Workers', goals: 'Goals', demolish: 'Demolish', rotate: 'Rotate', speed: 'Speed',
    intro: 'Build a settlement and reach the goals', win: 'The settlement thrives', lose: 'Time is up', score: 'Score',
    noMoney: 'Not enough: {r}', blocked: 'Cannot build here', coast: 'Only by the water', forest: 'Only by the forest', rock: 'Only by the rocks',
    locked: 'Opens at {n} residents', max: 'No more of these', hall: 'The main building stays', repair: 'Repaired',
    noRoad: 'No road', noStaff: 'No workers', short: 'Short of: {r}', damaged: 'Damaged',
    order: 'Order', orderDone: 'Order delivered', orderFail: 'Order missed', influx: 'New residents: {n}', influxLost: 'No homes for {n}',
    raid: 'Raid!', disaster: 'Disaster!', calm: 'The danger is over', shield: 'Protected!', unlocked: 'Unlocked: {name}', goalDone: 'Goal reached',
    makes: 'Makes', uses: 'Uses', needs: 'Needs', road: 'road', people: 'homes', guard: 'guard', joy: 'joy nearby', every: 'per {s} s',
    keys: ['Mouse: spot, click: build', 'Drag: look around, wheel: zoom', 'R or right button: rotate, X: demolish', '1-9: building, T: speed'],
    touch: ['Pick a building below and tap a cell', 'One finger: look around, two: zoom', '⟳ rotate, 🧹 demolish'],
  },
  pt: {
    day: 'Dia {n}', of: 'de {m}', pop: 'Moradores', jobs: 'Trabalhadores', goals: 'Metas', demolish: 'Demolir', rotate: 'Girar', speed: 'Velocidade',
    intro: 'Construa um povoado e cumpra as metas', win: 'O povoado prospera', lose: 'O prazo acabou', score: 'Pontos',
    noMoney: 'Falta: {r}', blocked: 'Não dá para construir aqui', coast: 'Só junto à água', forest: 'Só junto à floresta', rock: 'Só junto às rochas',
    locked: 'Abre com {n} moradores', max: 'Não cabe mais', hall: 'O prédio principal fica', repair: 'Consertado',
    noRoad: 'Sem estrada', noStaff: 'Sem trabalhadores', short: 'Falta: {r}', damaged: 'Danificado',
    order: 'Pedido', orderDone: 'Pedido entregue', orderFail: 'Pedido perdido', influx: 'Novos moradores: {n}', influxLost: 'Sem casas para {n}',
    raid: 'Ataque!', disaster: 'Desastre!', calm: 'O perigo passou', shield: 'Protegido!', unlocked: 'Novo: {name}', goalDone: 'Meta cumprida',
    makes: 'Produz', uses: 'Gasta', needs: 'Precisa', road: 'estrada', people: 'casas', guard: 'defesa', joy: 'alegria por perto', every: 'a cada {s} s',
    keys: ['Mouse: lugar, clique: construir', 'Arrastar: olhar, roda: zoom', 'R ou botão direito: girar, X: demolir', '1-9: prédio, T: velocidade'],
    touch: ['Escolha um prédio embaixo e toque numa casa', 'Um dedo: olhar, dois: zoom', '⟳ girar, 🧹 demolir'],
  },
}
const TEXT_KEYS = ['intro', 'win', 'lose', 'raid', 'disaster', 'calm', 'order', 'orderDone', 'orderFail', 'influx', 'pop', 'jobs', 'goals', 'day']
const DISASTER_NAMES = {
  ru: { storm: 'Шторм', meteor: 'Метеоритный дождь', fire: 'Пожар', quake: 'Землетрясение', flood: 'Наводнение' },
  en: { storm: 'Storm', meteor: 'Meteor shower', fire: 'Fire', quake: 'Earthquake', flood: 'Flood' },
  pt: { storm: 'Tempestade', meteor: 'Chuva de meteoros', fire: 'Incêndio', quake: 'Terremoto', flood: 'Enchente' },
}

// Набор эпохи по умолчанию: ресурсы [id, значок, старт, поток?], постройки [id, роль, модель, цена, свойства],
// события и цели. Имена на трёх языках в NAMES в том же порядке: ресурсы, потом постройки.
const KITS = {
  old: {
    res: [['gold', '🪙', 260], ['food', '🍞', 30]],
    b: [
      ['road', 'road', 'road', { gold: 4 }],
      ['hall', 'hall', 'hall', {}, { pop: 8, makes: { gold: 5 }, size: 2 }],
      ['house', 'house', 'house', { gold: 30 }, { pop: 5, makes: { gold: 2 }, uses: { food: 1 } }],
      ['farm', 'work', 'farm', { gold: 40 }, { jobs: 2, makes: { food: 5 } }],
      ['lumber', 'work', 'lumber', { gold: 55 }, { jobs: 3, makes: { gold: 9 }, place: 'forest' }],
      ['market', 'work', 'market', { gold: 90 }, { jobs: 3, makes: { gold: 14 }, uses: { food: 1 }, unlock: 15 }],
      ['garden', 'decor', 'park', { gold: 35 }, { joy: 2 }],
      ['tower', 'defense', 'tower', { gold: 80 }, { guard: 4, jobs: 1, unlock: 12 }],
    ],
    ev: [{ type: 'order', day: 3, ask: { food: 15 }, reward: { gold: 150 } }, { type: 'influx', day: 5, people: 10 }, { type: 'raid', day: 6, foes: 4, every: 4 }],
  },
  now: {
    res: [['money', '🪙', 300], ['goods', '📦', 20], ['power', '⚡', 0, 1]],
    b: [
      ['road', 'road', 'road', { money: 5 }],
      ['hall', 'hall', 'hall', {}, { pop: 8, makes: { money: 6 }, size: 2 }],
      ['house', 'house', 'house', { money: 35 }, { pop: 5, makes: { money: 3 }, needs: { power: 1 } }],
      ['plant', 'power', 'plant', { money: 90 }, { jobs: 2, makes: { power: 10 } }],
      ['factory', 'work', 'factory', { money: 70 }, { jobs: 3, makes: { goods: 5 }, needs: { power: 2 } }],
      ['shop', 'work', 'market', { money: 80 }, { jobs: 2, makes: { money: 16 }, uses: { goods: 2 }, unlock: 12 }],
      ['park', 'decor', 'park', { money: 40 }, { joy: 2 }],
      ['station', 'defense', 'tower', { money: 90 }, { guard: 4, jobs: 1, unlock: 12 }],
    ],
    ev: [{ type: 'order', day: 3, ask: { goods: 20 }, reward: { money: 180 } }, { type: 'influx', day: 5, people: 10 }, { type: 'disaster', kind: 'fire', day: 6, hits: 3, every: 4 }],
  },
  future: {
    res: [['credits', '💠', 300], ['ice', '🧊', 20], ['energy', '⚡', 0, 1]],
    b: [
      ['road', 'road', 'road', { credits: 5 }],
      ['hall', 'hall', 'hall', {}, { pop: 8, makes: { credits: 6 }, size: 2 }],
      ['dome', 'house', 'dome', { credits: 40 }, { pop: 6, makes: { credits: 3 }, uses: { ice: 1 }, needs: { energy: 1 } }],
      ['solar', 'power', 'solar', { credits: 60 }, { jobs: 1, makes: { energy: 8 } }],
      ['drill', 'work', 'mine', { credits: 50 }, { jobs: 2, makes: { ice: 5 }, needs: { energy: 2 } }],
      ['lab', 'work', 'factory', { credits: 90 }, { jobs: 3, makes: { credits: 16 }, needs: { energy: 2 }, unlock: 12 }],
      ['garden', 'decor', 'greenhouse', { credits: 45 }, { joy: 2 }],
      ['shield', 'defense', 'tower', { credits: 90 }, { guard: 4, jobs: 1, unlock: 12 }],
    ],
    ev: [{ type: 'order', day: 3, ask: { ice: 15 }, reward: { credits: 180 } }, { type: 'influx', day: 5, people: 12 }, { type: 'disaster', kind: 'meteor', day: 6, hits: 3, every: 4 }],
  },
}
const NAMES = {
  old: { ru: 'Золото,Еда,Дорога,Ратуша,Дом,Ферма,Лесопилка,Рынок,Сад,Башня', en: 'Gold,Food,Road,Town hall,House,Farm,Lumber mill,Market,Garden,Tower', pt: 'Ouro,Comida,Estrada,Prefeitura,Casa,Fazenda,Serraria,Mercado,Jardim,Torre' },
  now: { ru: 'Деньги,Товары,Энергия,Дорога,Мэрия,Дом,Электростанция,Фабрика,Магазин,Парк,Пожарная часть', en: 'Money,Goods,Power,Road,City hall,House,Power plant,Factory,Shop,Park,Fire station', pt: 'Dinheiro,Produtos,Energia,Estrada,Prefeitura,Casa,Usina,Fábrica,Loja,Parque,Bombeiros' },
  future: { ru: 'Кредиты,Лёд,Энергия,Дорога,База,Жилой купол,Солнечная станция,Бур,Лаборатория,Оранжерея,Щит', en: 'Credits,Ice,Energy,Road,Base,Habitat,Solar array,Drill,Lab,Greenhouse,Shield', pt: 'Créditos,Gelo,Energia,Estrada,Base,Habitat,Painéis solares,Broca,Laboratório,Estufa,Escudo' },
}
const FOES = {
  old: { ru: 'Разбойники', en: 'Raiders', pt: 'Saqueadores', look: { kind: 'human', color: '#6b3a2a', helmet: 'hood', weapon: 'axe', angry: true } },
  now: { ru: 'Хулиганы', en: 'Vandals', pt: 'Vândalos', look: { kind: 'human', color: '#3a3f4f', hairStyle: 'spiky', angry: true } },
  future: { ru: 'Дроны', en: 'Drones', pt: 'Drones', look: { kind: 'robot', color: '#c43b5a' } },
}
const ICONS = { money: '🪙', gold: '🪙', coins: '🪙', credits: '💠', food: '🍞', fish: '🐟', wood: '🪵', stone: '🪨', ore: '⛏', iron: '⛓', goods: '📦', power: '⚡', energy: '⚡', water: '💧', ice: '🧊', oxygen: '🫧', crystal: '💎', gems: '💎', science: '🔬', grain: '🌾', meat: '🍖', wool: '🧶', tools: '🔨', fuel: '🛢' }
const SIZE = { small: [10, 10], medium: [13, 13], large: [16, 16] }

const DASH = /\s*[—–]\s*/g
const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const RESERVED = new Set(['constructor', '__proto__', 'prototype', 'none'])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
const idOf = (v) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) : '')
// Значок: короткая строка (эмодзи, знак), без разметки.
const iconOf = (v) => (typeof v === 'string' && v.trim() && v.trim().length <= 4 && !/[<>]/.test(v) ? v.trim() : '')

// Своя модель из деталей L.model: [форма, цвет, полуразмер, место, поворот?, свечение?], до 32 деталей.
export function cleanParts(raw, warn, where) {
  if (raw === undefined) return null
  if (!Array.isArray(raw)) { warn(where + ': parts must be a list'); return null }
  const v3 = (a, d) => (Array.isArray(a) && a.length === 3 && a.every((x) => typeof x === 'number' && isFinite(x)) ? a.map((x) => Math.max(-6, Math.min(6, x))) : d)
  const out = []
  for (const p of raw.slice(0, 32)) {
    if (!Array.isArray(p) || !SHAPES.includes(p[0]) || !color(p[1]) || !v3(p[2], null)) { warn(where + ': bad part skipped'); continue }
    out.push([p[0], color(p[1]), v3(p[2]).map(Math.abs), v3(p[3], [0, 0, 0]), v3(p[4], null), num(p[5], 0, 0, 1)])
  }
  return out.length ? out : null
}
// Свой рисунок 2D (постройка, налётчик, game.add): строки пикселей (. и пробел пусто, остальное буквы палитры) и pal
// { буква: '#hex' }; можно и { rows, pal } одним полем. 4-32 строки по 4-32 пикселя. Битый: null и замечание, тогда
// вид по умолчанию. { rows, pal, w, h, main } (main: самый частый цвет, для искр).
export function cleanPx(raw, pal, warn, where) {
  if (raw === undefined || raw === null) return null
  if (isObj(raw) && Array.isArray(raw.rows)) return cleanPx(raw.rows, raw.pal, warn, where)
  if (!Array.isArray(raw) || raw.length < 4 || raw.length > 32 || !raw.every((r) => typeof r === 'string')) { warn(where + ': 4 to 32 rows of pixels'); return null }
  const w = Math.max(...raw.map((r) => r.length))
  if (w < 4 || w > 32) { warn(where + ': rows 4 to 32 pixels wide'); return null }
  const p = {}
  if (isObj(pal)) {
    for (const [k, v] of Object.entries(pal).slice(0, 24)) {
      if (k.length === 1 && k !== '.' && k !== ' ' && color(v)) p[k] = color(v)
      else warn(where + '.pal.' + String(k).slice(0, 4) + ': one letter to a #hex colour')
    }
  } else warn(where + ': pal { letter: #hex } expected')
  const n = {}, unknown = new Set()
  const rows = raw.map((r) => r.padEnd(w, '.').split('').map((ch) => {
    if (ch === '.' || ch === ' ') return '.'
    if (own(p, ch)) { n[ch] = (n[ch] || 0) + 1; return ch }
    unknown.add(ch)
    return '.'
  }).join(''))
  if (unknown.size) warn(where + ': no colour in pal for "' + [...unknown].slice(0, 6).join('') + '"')
  if (Object.values(n).reduce((a, k) => a + k, 0) < 6) { warn(where + ': too few coloured pixels'); return null }
  return { rows, pal: p, w, h: rows.length, main: p[Object.keys(n).sort((a, b) => n[b] - n[a])[0]] }
}
// { ресурс: число } только по известным ресурсам; flowOk: можно ли поток (энергия) в этом поле.
function amounts(raw, R, warn, where, flowOk) {
  const out = {}
  if (raw === undefined) return out
  if (!isObj(raw)) { warn(where + ': { resource: number } expected'); return out }
  for (const [k, v] of Object.entries(raw)) {
    const r = R.find((x) => x.id === idOf(k))
    if (!r) { warn(where + '.' + String(k).slice(0, 20) + ': no such resource'); continue }
    if (r.flow && !flowOk) { warn(where + '.' + r.id + ': ' + r.id + ' is a flow (needs and makes only)'); continue }
    const n = num(v, 0, 0, 100000)
    if (n > 0) out[r.id] = Math.round(n * 100) / 100
  }
  return out
}

function cleanRes(raw, kit, names, warn) {
  const list = Array.isArray(raw) && raw.length ? raw.slice(0, 5) : kit.res.map(([id, icon, start, flow], i) => ({ id, icon, start, flow: !!flow, name: names[i] }))
  if (raw !== undefined && !(Array.isArray(raw) && raw.length)) warn('resources: a list is expected, defaults used')
  const out = []
  list.forEach((r, i) => {
    if (!isObj(r)) return warn('resources[' + i + ']: skipped')
    let id = idOf(r.id || r.name) || 'res' + i
    if (RESERVED.has(id) || out.some((x) => x.id === id)) id += i
    out.push({ id, name: cleanText(r.name, 20) || id, icon: iconOf(r.icon) || own(ICONS, id) || '●', start: int(r.start, 0, 0, 1e6), flow: !!r.flow })
  })
  if (!out.some((r) => !r.flow)) out.unshift({ id: 'money', name: names[0], icon: '🪙', start: 300, flow: false })
  return out
}

function cleanDef(b, i, R, era, warn, view) {
  const w = 'buildings[' + i + ']'
  let role = ROLES.includes(b.role) ? b.role : null
  if (!role) {
    if (b.role !== undefined) warn(w + '.role: road hall house work power decor defense')
    role = b.pop ? 'house' : b.guard ? 'defense' : b.joy ? 'decor' : 'work'
  }
  const makes = amounts(b.makes, R, warn, w + '.makes', role === 'power' || role === 'work' || role === 'hall')
  const needs = { road: role !== 'road' && role !== 'hall' && b.needs?.road !== false }
  if (isObj(b.needs)) for (const [k, v] of Object.entries(b.needs)) {
    if (k === 'road') continue
    const r = R.find((x) => x.id === idOf(k))
    if (!r || !r.flow) { warn(w + '.needs.' + String(k).slice(0, 20) + ': only road or a flow resource'); continue }
    needs[r.id] = num(v, 1, 0, 1000)
  } else if (b.needs !== undefined) warn(w + '.needs: an object is expected')
  // model: готовая по имени или своя из деталей L.model (список); битая: модель роли по умолчанию.
  const mine = Array.isArray(b.model) ? cleanParts(b.model, warn, w + '.model') : null
  if (Array.isArray(b.model) && !mine) warn(w + '.model: no good parts, default look used')
  let model = MODELS.includes(b.model) ? b.model : null
  if (!model && b.model !== undefined && !Array.isArray(b.model)) warn(w + '.model: unknown "' + String(b.model).slice(0, 20) + '"')
  if (!model) model = { road: 'road', hall: 'hall', house: era === 'future' ? 'dome' : 'house', power: era === 'old' ? 'windmill' : era === 'future' ? 'solar' : 'plant', decor: 'park', defense: 'tower' }[role] || 'factory'
  const place = PLACES.includes(b.place) ? b.place : (b.place !== undefined && warn(w + '.place: land coast forest rock'), 'land')
  // Свой вид 2D: пиксели px и палитра pal; детали model в 2D не рисуются (вид роли), об этом замечание.
  const px = cleanPx(b.px, b.pal, warn, w + '.px')
  if (b.px !== undefined && !px) warn(w + '.px: default look used')
  if (view === '2d' && mine && !px) warn(w + '.model: parts draw in 3d only, in 2d give px rows and pal')
  return {
    id: '', name: cleanText(b.name, 24), icon: iconOf(b.icon), role, model, px, parts: mine || cleanParts(b.parts, warn, w + '.parts'),
    color: color(b.color), roof: color(b.roof), size: role === 'road' ? 1 : int(b.size, role === 'hall' ? 2 : 1, 1, 2), place,
    cost: role === 'hall' ? {} : amounts(b.cost, R, warn, w + '.cost', false), makes, uses: amounts(b.uses, R, warn, w + '.uses', false), needs,
    jobs: int(b.jobs, 0, 0, 50), pop: int(b.pop, 0, 0, 200), joy: int(b.joy, role === 'decor' ? 2 : 0, 0, 6), guard: int(b.guard, role === 'defense' ? 4 : 0, 0, 8),
    every: num(b.every, 4, 1, 60), time: num(b.time, role === 'road' ? 0.3 : 2.5, 0.2, 30), unlock: int(b.unlock, 0, 0, 5000), max: int(b.max, 0, 0, 99),
    service: role === 'road' || role === 'hall' ? '' : (b.service !== undefined && !SERVICES.includes(b.service) && warn(w + '.service: police army fire medic'), serviceOf(b, role)),
  }
}

function cleanDefs(raw, R, kit, era, names, warn, view) {
  const given = Array.isArray(raw) && raw.length
  if (raw !== undefined && !given) warn('buildings: a list is expected, defaults used')
  // Набор эпохи: цены и выпуск переводятся на первые ресурсы темы (свои ресурсы с набором по умолчанию).
  const map = {}
  kit.res.forEach(([id, , , flow], i) => { const r = R.filter((x) => !!x.flow === !!flow)[flow ? 0 : i] || R.find((x) => !!x.flow === !!flow); if (r) map[id] = r.id })
  const moved = (o) => { const out = {}; for (const [k, v] of Object.entries(o || {})) if (map[k]) out[map[k]] = v; return out }
  const kitDef = (i) => { const [id, role, model, cost, x = {}] = kit.b[i]; return { id, role, model, name: names[kit.res.length + i], ...x, cost: moved(cost), makes: moved(x.makes), uses: moved(x.uses), needs: x.needs ? moved(x.needs) : undefined } }
  const list = given ? raw.slice(0, 12) : kit.b.map((_, i) => kitDef(i))
  const defs = []
  list.forEach((b, i) => {
    if (!isObj(b)) return warn('buildings[' + i + ']: skipped')
    const d = cleanDef(b, i, R, era, warn, view)
    let id = idOf(b.id || b.name) || d.role + i
    if (RESERVED.has(id) || defs.some((x) => x.id === id)) id += '_' + i
    d.id = id
    d.name = d.name || id
    defs.push(d)
  })
  // Одно главное здание (стоит с начала) и одна дорога; нет их в теме: из набора эпохи.
  const halls = defs.filter((d) => d.role === 'hall')
  if (halls.length > 1) { warn('buildings: one hall only, others became work'); halls.slice(1).forEach((d) => { d.role = 'work' }) }
  const extra = (role) => { const d = cleanDef(kitDef(kit.b.findIndex((b) => b[1] === role)), 0, R, era, warn); d.id = defs.some((x) => x.id === role) ? role + '_' : role; return d }
  if (!halls.length) defs.unshift(extra('hall'))
  if (defs.filter((d) => d.role === 'road').length > 1) { warn('buildings: one road only'); defs.filter((d) => d.role === 'road').slice(1).forEach((d) => { d.role = 'decor'; d.needs.road = true }) }
  if (!defs.some((d) => d.role === 'road')) defs.splice(1, 0, extra('road'))
  if (!defs.some((d) => d.pop > 0 && d.role !== 'hall')) warn('buildings: no house (role house with pop), the population will not grow')
  return defs
}

function cleanEvents(raw, kit, R, defs, days, lang, warn) {
  const list = Array.isArray(raw) ? raw.slice(0, 12) : kit.ev
  if (raw !== undefined && !Array.isArray(raw)) warn('events: a list is expected, defaults used')
  const money = R.find((r) => !r.flow).id, out = []
  const stock = (o, def) => { const a = amounts(o, R, warn, 'events.ask', false); return Object.keys(a).length ? a : def }
  list.forEach((e, i) => {
    if (!isObj(e) || !EVENTS.includes(e.type)) return warn('events[' + i + '].type: order influx raid disaster')
    const ev = { type: e.type, day: int(e.day, 3, 1, days), every: int(e.every, 0, 0, 30), text: cleanText(e.text, 90) }
    if (ev.every === 1) ev.every = 2
    if (e.type === 'order') {
      const made = R.filter((r) => !r.flow && r.id !== money && defs.some((d) => d.makes[r.id]))
      ev.ask = stock(e.ask, made.length ? { [made[0].id]: 15 } : { [money]: 100 })
      ev.reward = stock(e.reward, { [money]: 150 })
      ev.days = int(e.days, 3, 1, 10)
    } else if (e.type === 'influx') ev.people = int(e.people, 10, 1, 200)
    else if (e.type === 'raid') { ev.foes = int(e.foes, 4, 1, 16); ev.hp = int(e.hp, 2, 1, 10) } else {
      ev.kind = DISASTERS.includes(e.kind) ? e.kind : (e.kind !== undefined && warn('events[' + i + '].kind: storm meteor fire quake flood'), 'storm')
      ev.hits = int(e.hits, 3, 1, 12)
    }
    if (!ev.text) ev.text = e.type === 'disaster' ? DISASTER_NAMES[lang][ev.kind] : ''
    out.push(ev)
  })
  return out.sort((a, b) => a.day - b.day)
}

function cleanGoals(raw, R, defs, warn) {
  const g = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('goals: an object is expected')
  const money = R.find((r) => !r.flow).id
  const goals = { pop: int(g.pop, 0, 0, 5000), stock: amounts(g.stock, R, warn, 'goals.stock', false), have: {}, days: int(g.days, 14, 3, 60) }
  if (g.money !== undefined) goals.stock[money] = int(g.money, 0, 0, 1e7)
  if (isObj(g.have)) for (const [k, v] of Object.entries(g.have)) {
    const d = defs.find((x) => x.id === idOf(k) && x.role !== 'hall' && x.role !== 'road')
    if (!d) { warn('goals.have.' + String(k).slice(0, 20) + ': no such building'); continue }
    goals.have[d.id] = int(v, 1, 1, 50)
  }
  if (!goals.pop && !Object.keys(goals.stock).length && !Object.keys(goals.have).length) goals.pop = 40
  return goals
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const view = VIEWS.includes(raw.view) ? raw.view : (raw.view !== undefined && warn('view: 3d or 2d'), '3d')
  // Реализм (look3d-real-stage.js) только у вида 3d: в 2d откат на toon с замечанием.
  const style = STYLES.includes(raw.style) || (raw.style === 'real' && view === '3d') ? raw.style : (raw.style !== undefined && warn(raw.style === 'real' ? 'style real: view 3d only' : 'style: unknown'), 'toon')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'modern')
  // Эпоха построек по сеттингу; своя (Марс в пустыне: future) полем era.
  const era = own(KITS, raw.era) ? raw.era : (raw.era !== undefined && warn('era: old now future'), ERA[setting]), kit = KITS[era], names = NAMES[era][lang].split(',')
  const res = cleanRes(raw.resources, kit, names, warn)
  const defs = cleanDefs(raw.buildings, res, kit, era, names, warn, view)
  const goals = cleanGoals(raw.goals, res, defs, warn)
  const events = cleanEvents(raw.events, kit, res, defs, goals.days, lang, warn)
  const mp = isObj(raw.map) ? raw.map : {}
  const size = own(SIZE, mp.size) || SIZE.medium
  if (mp.size !== undefined && !own(SIZE, mp.size)) warn('map.size: small medium large')
  let water = SIDES.includes(mp.water) ? mp.water : (mp.water !== undefined && warn('map.water: north south east west none'), setting === 'underwater' || setting === 'modern' ? 'south' : 'none')
  const map = { w: size[0], h: size[1], water: water === 'none' ? null : water, trees: num(mp.trees, era === 'future' ? 0 : 0.08, 0, 0.3), rocks: num(mp.rocks, era === 'future' ? 0.08 : 0.04, 0, 0.25), ground: color(mp.ground) || null, sky: color(mp.sky) || null }
  // Место постройки должно найтись на карте: у воды нужна вода, у леса лес, у скал скалы.
  if (defs.some((d) => d.place === 'coast') && !map.water) { map.water = 'south'; warn('map.water: a coast building needs water, south used') }
  if (defs.some((d) => d.place === 'forest') && map.trees < 0.05) map.trees = 0.08
  if (defs.some((d) => d.place === 'rock') && map.rocks < 0.04) map.rocks = 0.06
  const tx = isObj(raw.texts) ? raw.texts : {}
  const texts = { ...TEXTS[lang] }
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 140) || texts[k]
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), { old: 'medieval', now: 'adventure', future: 'space' }[era])
  // Звук события: путь, список вариантов (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  const fr = isObj(raw.foe) ? raw.foe : {}
  const foe = { name: cleanText(fr.name, 24) || FOES[era][lang], look: isObj(fr.look) ? { ...FOES[era].look, ...pickLook(fr.look) } : { ...FOES[era].look }, model: cleanParts(fr.model, warn, 'foe.model'), px: cleanPx(fr.px, fr.pal, warn, 'foe.px') }
  if (fr.model !== undefined && !foe.model) warn('foe.model: no good parts, default look used')
  if (fr.px !== undefined && !foe.px) warn('foe.px: default look used')
  if (view === '2d' && foe.model && !foe.px) warn('foe.model: parts draw in 3d only, in 2d give px rows and pal')
  const theme = {
    title: cleanText(raw.title, 60, true) || { ru: 'Новое поселение', en: 'New Settlement', pt: 'Novo Povoado' }[lang],
    ...(style === 'real' ? { time: ['day', 'dawn', 'dusk', 'night'].includes(raw.time) ? raw.time : (raw.time !== undefined && warn('time: day dawn dusk night'), 'day') } : {}),
    subtitle: cleanText(raw.subtitle, 90), lang, view, style, setting, era, map, res, money: res.find((r) => !r.flow).id, defs, goals, events, texts, music, sounds, foe,
    day: num(raw.dayLength, 20, 8, 90), seed: int(raw.seed, 7, 1, 1e6),
    camera: cleanCamera(raw.camera, CAMERAS, 'three4', warn),
    // Жизнь на улицах, стартовый посёлок (genre-builder-life.js, genre-builder-town.js), деревья и дома 2D со спрайтов с 3D: включены, false — нет.
    // Кровь (gore) наоборот: только по просьбе игрока, gore: true (Дима 01.12 вечером).
    ...Object.fromEntries(['life', 'gore', 'town', 'trees2d'].map((k) => { const d = k !== 'gore'; return [k, raw[k] === undefined ? d : typeof raw[k] === 'boolean' ? raw[k] : (warn(k + ': true or false'), d)] })),
  }
  return { theme, warnings }
}
// Вид разбойника L.character: только простые ключи и цвета.
function pickLook(l) {
  const o = {}
  for (const k of ['kind', 'build', 'hairStyle', 'helmet', 'weapon']) if (typeof l[k] === 'string' && /^[a-z]{2,10}$/.test(l[k])) o[k] = l[k]
  for (const k of ['color', 'skin', 'hair', 'pants']) if (color(l[k])) o[k] = color(l[k])
  for (const k of ['angry', 'horns', 'cape', 'beard']) if (l[k] !== undefined) o[k] = color(l[k]) || !!l[k]
  return o
}

// Событие темы для своего кода (game.act.event): та же проверка, что у events темы; битое: null и замечание.
export function eventOf(raw, T, warn = () => {}) {
  if (!isObj(raw) || !EVENTS.includes(raw.type)) { warn('event.type: order influx raid disaster'); return null }
  const ev = cleanEvents([{ day: 1, ...raw }], KITS[T.era] || KITS.now, T.res, T.defs, T.goals.days, T.lang, warn)[0] || null
  if (ev) ev.every = 0
  return ev
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Подпись количества: «🪙 40 · 🍞 2».
export const costText = (o, T) => Object.entries(o || {}).map(([k, v]) => (T.res.find((r) => r.id === k) || {}).icon + ' ' + v).join(' · ')
