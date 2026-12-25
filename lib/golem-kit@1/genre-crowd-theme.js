/*
 * genre-crowd-theme.js: тема движка «толпа» (genre-crowd.js): раннер с воротами, оборона линии, бой двух войск.
 *
 * Тему пишет агент-модель (данные, а не код): режим (mode), цель, цепочка уровней (число или свои строки), форма
 * трассы, набор ворот, препятствий и бонусов, свой отряд, командир, враги (до трёх видов), финал (армия, крепость,
 * великан), тексты, музыка, звуки, баланс. normalizeTheme(raw) никогда не бросает: битое и пустое заменяет
 * значениями по умолчанию эпохи сеттинга и режима и пишет замечания (warnings). checkTheme(raw) то же для тестов
 * и проверки агента. parseLevel(str, mode) разбирает свой уровень строкой. Без three и DOM: тесты на голом node.
 */
import { cleanModel } from './genre-topdown-hooks.js'
import { cleanLook, cleanText, STYLES, STYLES_REAL, REAL_TIMES, SETTINGS, MOODS, ERA } from './genre-topdown-theme.js'
import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
// Режимы: бег по дороге с воротами, оборона линии от волн, бой двух войск на поле.
export const MODES = ['run', 'defend', 'battle']
// Цели: дойти и победить в финале, сохранить N бойцов, разрушить крепость, продержать линию.
export const GOALS = ['finish', 'keep', 'fortress', 'hold']
// Форма трассы: дорога с окружением, мост над водой (провалы в настиле), край обрыва, ущелье (сужения), развилки.
export const SHAPES = ['road', 'bridge', 'cliff', 'canyon', 'forks']
// Ворота: действия и виды (пара ворот на выбор есть всегда; single: одни ворота сбоку, moving: ездят поперёк).
export const OPS = ['+', 'x', '-', '/']
export const GATE_KINDS = ['single', 'moving']
export const OBSTACLES = ['saw', 'pit', 'hammer', 'wall']
export const BONUSES = ['cannon', 'shield', 'hero', 'crate']
export const FINALS = ['army', 'fortress', 'giant']
export const FORMS = ['line', 'wedge', 'square']
export const SOUND_KEYS = ['gate', 'bad', 'grow', 'loss', 'clash', 'shot', 'boss', 'bonus', 'trap', 'wave', 'place', 'win', 'lose']
export { STYLES, SETTINGS, MOODS, cleanText }

// Бойцы эпохи: снаряжение толпы (L.crowd) и вид одиночной фигуры (L.character: командир, великан по умолчанию).
export const UNITS = {
  soldier: { crowd: { kind: 'soldier', helmet: 'helmet', weapon: 'rifle' }, hero: { kind: 'human', build: 'strong', helmet: 'steel', weapon: 'rifle' } },
  musketeer: { crowd: { kind: 'soldier', helmet: 'kettle', cape: true, weapon: 'musket' }, hero: { kind: 'human', build: 'strong', helmet: 'hat', cape: true, weapon: 'musket' } },
  guard: { crowd: { kind: 'soldier', helmet: 'cap', weapon: 'musket' }, hero: { kind: 'human', build: 'strong', helmet: 'cap', weapon: 'musket' } },
  knight: { crowd: { kind: 'knight', cape: true, weapon: 'sword' }, hero: { kind: 'armored', build: 'strong', helmet: 'knight', weapon: 'sword', shield: true, cape: true } },
  archer: { crowd: { kind: 'soldier', helmet: 'hood', weapon: 'bow' }, hero: { kind: 'human', helmet: 'hood', weapon: 'bow' } },
  viking: { crowd: { kind: 'soldier', helmet: 'horned', weapon: 'sword' }, hero: { kind: 'human', build: 'strong', helmet: 'horned', beard: true, weapon: 'axe' } },
  orc: { crowd: { kind: 'soldier', helmet: 'horned', weapon: 'sword', skin: '#6f9a3e' }, hero: { kind: 'human', build: 'heavy', skin: '#6f9a3e', helmet: 'horned', weapon: 'axe', angry: true } },
  zombie: { crowd: { kind: 'soldier', helmet: 'none', weapon: 'none', skin: '#8fbf6a' }, hero: { kind: 'human', build: 'heavy', skin: '#8fbf6a', hairStyle: 'bald', angry: true } },
  survivor: { crowd: { kind: 'soldier', helmet: 'cap', weapon: 'rifle' }, hero: { kind: 'human', build: 'strong', helmet: 'cap', weapon: 'rifle' } },
  robot: { crowd: { kind: 'soldier', helmet: 'visor', weapon: 'blaster', skin: '#aab4c6' }, hero: { kind: 'robot', build: 'strong', weapon: 'blaster' } },
  alien: { crowd: { kind: 'soldier', helmet: 'visor', weapon: 'blaster', skin: '#7fd39a' }, hero: { kind: 'creature', ears: 'pointy', weapon: 'blaster', angry: true } },
  slime: { crowd: { kind: 'blob' }, hero: { shape: 'blob', angry: true } },
}
const UNIT_ALIAS = { soldiers: 'soldier', army: 'soldier', musketeers: 'musketeer', musket: 'musketeer', guards: 'guard', redcoat: 'guard', grenadier: 'guard', knights: 'knight', archers: 'archer', vikings: 'viking', orcs: 'orc', zombies: 'zombie', undead: 'zombie', survivors: 'survivor', robots: 'robot', droid: 'robot', mech: 'robot', aliens: 'alien', blob: 'slime', slimes: 'slime' }

// Набор эпохи: свой отряд, враг, громила, вид великана, музыка.
const ERA_KIT = {
  old: { squad: 'musketeer', foe: 'guard', brute: 'orc', boss: { kind: 'armored', build: 'heavy', color: '#7a1f2b', helmet: 'horned', weapon: 'axe', angry: true }, music: 'medieval' },
  now: { squad: 'soldier', foe: 'zombie', brute: 'zombie', boss: { kind: 'human', build: 'heavy', skin: '#86b061', color: '#6b1f1f', hairStyle: 'bald', angry: true }, music: 'hyper' },
  future: { squad: 'robot', foe: 'alien', brute: 'robot', boss: { kind: 'robot', build: 'heavy', color: '#c43b5a', weapon: 'blaster', horns: true }, music: 'space' },
  deep: { squad: 'soldier', foe: 'slime', brute: 'slime', boss: { kind: 'creature', color: '#7a2fd0', ears: 'none', horns: true, angry: true }, music: 'adventure' },
}
// Цвета сторон по умолчанию: свои синие, враги красные (второй и третий вид темнее).
const OUR_COLOR = '#3a6fd8', FOE_COLORS = ['#d8443a', '#8c2f6a', '#c9802f']

// Тексты по умолчанию на трёх языках; {n} {m} {name} {t} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    level: 'Уровень {n}', levelOf: 'Уровень {n} из {m}', cleared: 'Уровень пройден', next: 'Дальше: уровень {n}', win: 'Победа', lose: 'Поражение', units: 'Бойцы', score: 'Очки', coins: 'Монеты',
    introRun: 'Веди отряд через выгодные ворота', introDefend: 'Держи линию: веди поток бойцов через ворота', introBattle: 'Выбери строй и момент атаки',
    finish: 'Дойди до конца и победи', keep: 'Сохрани {n} бойцов', fortress: 'Разрушь крепость', hold: 'Продержи линию', holdT: 'Продержись {t}',
    army: 'Армия врага', fort: 'Крепость', giant: 'Великан', bossNear: 'Впереди: {name}', bossDown: '{name} повержен', fortDown: 'Крепость пала', armyDown: 'Армия разбита',
    cannon: 'Пушка', shield: 'Щит', hero: 'Командир', crate: 'Припасы', weapon: 'Новое оружие', clash: 'Схватка!', tooFew: 'Мало бойцов: нужно {n}',
    wave: 'Волна {n} из {m}', line: 'Линия', gate: 'Ворота', noCoins: 'Мало монет', breach: 'Прорыв!', lastWave: 'Последняя волна',
    formLine: 'Линия', formWedge: 'Клин', formSquare: 'Каре', attack: 'В атаку!', reinforce: 'Подкрепление', foeReinforce: 'К врагу подошли свои',
    keysRun: ['← → или A D: влево и вправо', 'Мышь: тяни влево и вправо', 'Отряд стреляет сам'], touchRun: ['Тяни пальцем влево и вправо', 'Отряд стреляет сам'],
    keysDefend: ['← → или мышь: куда стреляет пушка', 'G или 1: ворота ×2, C или 2: пушка', 'Монеты за каждого врага'], touchDefend: ['Тяни пальцем: куда стреляет пушка', 'Кнопки: ворота и пушка за монеты'],
    keysBattle: ['← → или мышь: куда идёт войско', 'Пробел: в атаку', '1 линия, 2 клин, 3 каре'], touchBattle: ['Тяни пальцем: куда идёт войско', 'Кнопки: атака и строй'],
  },
  en: {
    level: 'Level {n}', levelOf: 'Level {n} of {m}', cleared: 'Level cleared', next: 'Next: level {n}', win: 'Victory', lose: 'Defeat', units: 'Units', score: 'Score', coins: 'Coins',
    introRun: 'Lead your squad through the best gates', introDefend: 'Hold the line: send your troops through the gates', introBattle: 'Pick a formation and the moment to strike',
    finish: 'Reach the end and win', keep: 'Keep {n} units alive', fortress: 'Destroy the fortress', hold: 'Hold the line', holdT: 'Hold for {t}',
    army: 'Enemy army', fort: 'Fortress', giant: 'Giant', bossNear: 'Ahead: {name}', bossDown: '{name} is down', fortDown: 'The fortress has fallen', armyDown: 'The army is beaten',
    cannon: 'Cannon', shield: 'Shield', hero: 'Commander', crate: 'Supplies', weapon: 'New weapon', clash: 'Clash!', tooFew: 'Too few units: {n} needed',
    wave: 'Wave {n} of {m}', line: 'Line', gate: 'Gate', noCoins: 'Not enough coins', breach: 'Breach!', lastWave: 'Last wave',
    formLine: 'Line', formWedge: 'Wedge', formSquare: 'Square', attack: 'Charge!', reinforce: 'Reinforcements', foeReinforce: 'Enemy reinforcements',
    keysRun: ['← → or A D: left and right', 'Mouse: drag left and right', 'The squad shoots by itself'], touchRun: ['Drag left and right', 'The squad shoots by itself'],
    keysDefend: ['← → or mouse: where the cannon fires', 'G or 1: gate ×2, C or 2: cannon', 'Coins for every enemy'], touchDefend: ['Drag: where the cannon fires', 'Buttons: gate and cannon for coins'],
    keysBattle: ['← → or mouse: where the army goes', 'Space: charge', '1 line, 2 wedge, 3 square'], touchBattle: ['Drag: where the army goes', 'Buttons: charge and formation'],
  },
  pt: {
    level: 'Fase {n}', levelOf: 'Fase {n} de {m}', cleared: 'Fase concluída', next: 'Próxima: fase {n}', win: 'Vitória', lose: 'Derrota', units: 'Soldados', score: 'Pontos', coins: 'Moedas',
    introRun: 'Leve o pelotão pelos melhores portões', introDefend: 'Segure a linha: mande as tropas pelos portões', introBattle: 'Escolha a formação e a hora do ataque',
    finish: 'Chegue ao fim e vença', keep: 'Mantenha {n} soldados vivos', fortress: 'Destrua a fortaleza', hold: 'Segure a linha', holdT: 'Resista {t}',
    army: 'Exército inimigo', fort: 'Fortaleza', giant: 'Gigante', bossNear: 'À frente: {name}', bossDown: '{name} caiu', fortDown: 'A fortaleza caiu', armyDown: 'O exército foi vencido',
    cannon: 'Canhão', shield: 'Escudo', hero: 'Comandante', crate: 'Suprimentos', weapon: 'Nova arma', clash: 'Combate!', tooFew: 'Poucos soldados: precisa de {n}',
    wave: 'Onda {n} de {m}', line: 'Linha', gate: 'Portão', noCoins: 'Moedas insuficientes', breach: 'Invasão!', lastWave: 'Última onda',
    formLine: 'Linha', formWedge: 'Cunha', formSquare: 'Quadrado', attack: 'Ataque!', reinforce: 'Reforços', foeReinforce: 'Reforços inimigos',
    keysRun: ['← → ou A D: esquerda e direita', 'Mouse: arraste para os lados', 'O pelotão atira sozinho'], touchRun: ['Arraste para os lados', 'O pelotão atira sozinho'],
    keysDefend: ['← → ou mouse: para onde o canhão atira', 'G ou 1: portão ×2, C ou 2: canhão', 'Moedas por cada inimigo'], touchDefend: ['Arraste: para onde o canhão atira', 'Botões: portão e canhão por moedas'],
    keysBattle: ['← → ou mouse: para onde o exército vai', 'Espaço: ataque', '1 linha, 2 cunha, 3 quadrado'], touchBattle: ['Arraste: para onde o exército vai', 'Botões: ataque e formação'],
  },
}
// Ключи текстов, которые тема может заменить своими.
const TEXT_KEYS = ['cleared', 'win', 'lose', 'units', 'intro', 'finish', 'keep', 'fortress', 'hold', 'army', 'fort', 'giant', 'bossDown', 'fortDown', 'armyDown', 'cannon', 'shield', 'hero', 'crate', 'clash', 'breach', 'attack', 'reinforce']
const TITLES = { ru: ['Бегущий отряд', 'Держи линию', 'Поле битвы'], en: ['Crowd Rush', 'Hold the Line', 'Battlefield'], pt: ['Corrida da Tropa', 'Segure a Linha', 'Campo de Batalha'] }
const LENGTHS = { short: 120, medium: 160, long: 210 }

const DASH = /[—–]/
const own = (o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const idOf = (v) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) : '')
const RESERVED_ID = new Set(['constructor', '__proto__', 'prototype', 'army', 'fortress', 'giant'])
const lower = (v) => String(v === undefined || v === null ? '' : v).trim().toLowerCase()

// Вид бойца толпы из параметров L.character (look): вид тела, шлем, оружие, плащ, кожа.
const HELM = { steel: 'helmet', knight: 'knight', kettle: 'kettle', cap: 'cap', hat: 'hat', hood: 'hood', visor: 'visor', horned: 'horned' }
const ARM = { musket: 'musket', pistol: 'pistol', rifle: 'rifle', bow: 'bow', crossbow: 'crossbow', spear: 'spear', sword: 'sword', blaster: 'blaster', axe: 'sword', staff: 'spear' }
function crowdOf(base, look) {
  const c = { ...base }
  if (!look) return c
  if (look.shape === 'blob') return { kind: 'blob' }
  if (look.kind === 'armored') { c.kind = 'knight'; if (!look.helmet) c.helmet = undefined }
  if (look.kind === 'robot') { c.kind = 'soldier'; c.helmet = 'visor'; c.skin = c.skin || '#aab4c6' }
  if (look.kind === 'human' || look.kind === 'creature') c.kind = 'soldier'
  if (typeof look.helmet === 'string' && HELM[look.helmet]) c.helmet = HELM[look.helmet]
  if (look.helmet === false) c.helmet = 'none'
  if (look.weapon && ARM[look.weapon]) c.weapon = ARM[look.weapon]
  if (look.cape !== undefined) c.cape = look.cape
  if (look.skin) c.skin = look.skin
  return c
}

// Боец стороны: { name, unit, color, look?, model?, power?, speed? } -> вид толпы, фигура, числа.
function cleanFighter(raw, defUnit, defColor, defName, warn, where) {
  const r = typeof raw === 'string' ? { unit: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn(where + ': an object expected')
  let unit = lower(r.unit || r.kind || r.type)
  unit = own(UNIT_ALIAS, unit) || unit
  if (unit && !own(UNITS, unit)) { warn(where + '.unit: ' + Object.keys(UNITS).join(' ')); unit = '' }
  unit = unit || defUnit
  const U = UNITS[unit]
  if (r.color !== undefined && !color(r.color)) warn(where + '.color: not a #hex color')
  const col = color(r.color) || defColor
  const look = r.look !== undefined ? cleanLook(r.look, warn, where + '.look') : null
  const model = cleanModel(r.model, warn, where + '.model')
  return {
    name: cleanText(r.name, 24) || defName, unit, color: col,
    crowd: crowdOf(U.crowd, look && Object.keys(look).length ? look : null),
    look: look && Object.keys(look).length ? { ...look, color: look.color || col } : { ...U.hero, color: col },
    model,
  }
}

// Свой уровень строкой: слова через пробел. Режим run: x2|-5 (пара ворот), +10 (одни ворота сбоку), ~x2 (ездят),
// 12 или orc:12 (отряд врагов), saw pit hammer wall, cannon shield hero crate, narrow (сужение), последнее слово
// финал: army, army:80, fortress, fortress:900, giant, giant:600. defend: ворота как в run, числа: волны, финал.
// battle: числа или orc:30: полки врага, +20: подкрепление своим, финал. Битое слово пропускается с замечанием.
const GATE_RE = /^([+x*\-/÷×−])(\d{1,4})$/
export function gateOf(s) {
  const m = GATE_RE.exec(String(s).trim())
  if (!m) return null
  const op = { '*': 'x', '×': 'x', '÷': '/', '−': '-' }[m[1]] || m[1], v = +m[2]
  if (v <= 0 || (op === 'x' && v > 9) || (op === '/' && v > 9)) return null
  return { op, v }
}
export function parseLevel(str, mode, enemyIds, warn, where) {
  const out = { items: [], final: null, finalN: null }
  if (typeof str !== 'string') return null
  const words = str.trim().split(/[\s,;]+/).filter(Boolean).slice(0, 40)
  const enemyOf = (w) => {
    const m = /^([a-z0-9_]+):(\d{1,4})$/.exec(w)
    if (m && enemyIds.includes(m[1])) return { e: m[1], n: +m[2] }
    if (/^\d{1,4}$/.test(w)) return { e: enemyIds[0], n: +w }
    return null
  }
  for (const [i, w0] of words.entries()) {
    const w = w0.toLowerCase()
    const fin = /^(army|fortress|giant)(?::(\d{1,5}))?$/.exec(w)
    if (fin) { out.final = fin[1]; out.finalN = fin[2] ? +fin[2] : null; continue }
    if (w.includes('|') && mode !== 'battle') {
      const [a, b] = w.split('|').map(gateOf)
      if (a && b) out.items.push({ kind: 'gate', left: a, right: b }); else warn(where + ': bad gate pair "' + w.slice(0, 12) + '"')
      continue
    }
    if (w[0] === '~' && mode === 'run') { const g = gateOf(w.slice(1)); if (g) out.items.push({ kind: 'moving', g }); else warn(where + ': bad moving gate "' + w.slice(0, 12) + '"'); continue }
    if (mode === 'battle' && /^\+\d{1,4}$/.test(w)) { out.items.push({ kind: 'reinforce', n: Math.min(300, +w.slice(1)) }); continue }
    const g = mode !== 'battle' ? gateOf(w) : null
    if (g) { out.items.push({ kind: 'single', g }); continue }
    const e = enemyOf(w)
    if (e && e.n > 0) { out.items.push({ kind: mode === 'run' ? 'enemies' : mode === 'defend' ? 'wave' : 'regiment', e: e.e, n: Math.min(mode === 'run' ? 400 : 300, e.n) }); continue }
    if (mode === 'run' && OBSTACLES.includes(w)) { out.items.push({ kind: w }); continue }
    if (mode === 'run' && BONUSES.includes(w)) { out.items.push({ kind: w }); continue }
    if (mode === 'run' && w === 'narrow') { out.items.push({ kind: 'narrow' }); continue }
    warn(where + ': unknown word "' + w0.slice(0, 16) + '" (#' + (i + 1) + ')')
  }
  if (mode === 'defend' && !out.items.some((x) => x.kind === 'wave')) { warn(where + ': no waves (numbers), default level used'); return null }
  if (mode === 'battle' && !out.items.some((x) => x.kind === 'regiment')) { warn(where + ': no enemy regiments (numbers), default level used'); return null }
  if (mode === 'run' && !out.items.length) { warn(where + ': empty, default level used'); return null }
  return out
}

// Список из темы: строка или список слов из allowed; пусто или битое: по умолчанию с замечанием.
function pickList(raw, allowed, def, warn, where) {
  if (raw === undefined) return def.slice()
  const list = (Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\s,]+/) : []).map(lower).filter(Boolean)
  const ok = [...new Set(list.map((w) => ({ '*': 'x', '×': 'x', '÷': '/', '−': '-' }[w] || w)).filter((w) => allowed.includes(w) || (warn(where + ': ' + allowed.join(' ')), false)))]
  if (!Array.isArray(raw) && typeof raw !== 'string') warn(where + ': a list expected')
  return ok
}

// Строка цели на языке игры.
export const clock = (s) => { const v = Math.max(0, Math.ceil(s)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') }
export function goalLine(T, keepN, left) {
  const X = T.texts, g = T.goal
  if (g.type === 'keep') return X.keep.replace('{n}', keepN || g.count || 10)
  if (g.type === 'fortress') return X.fortress
  if (g.type === 'hold') return left !== undefined && T.mode === 'battle' ? X.holdT.replace('{t}', clock(left)) : X.hold
  return X.finish
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const mode = MODES.includes(raw.mode) ? raw.mode : (raw.mode !== undefined && warn('mode: run, defend or battle'), 'run')
  const style = STYLES_REAL.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'medieval')
  const era = ERA[setting], kit = ERA_KIT[era], X0 = TEXTS[lang]

  // Цель: строка или { type, count, time }.
  const gr = typeof raw.goal === 'string' ? { type: raw.goal } : isObj(raw.goal) ? raw.goal : {}
  if (raw.goal !== undefined && typeof raw.goal !== 'string' && !isObj(raw.goal)) warn('goal: a type or { type, ... } expected')
  let gtype = lower(gr.type || (mode === 'defend' ? 'hold' : 'finish'))
  gtype = own({ win: 'finish', end: 'finish', boss: 'finish', save: 'keep', survive: 'hold', defend: 'hold', siege: 'fortress', castle: 'fortress', destroy: 'fortress' }, gtype) || gtype
  if (!GOALS.includes(gtype)) { warn('goal.type: ' + GOALS.join(' ')); gtype = mode === 'defend' ? 'hold' : 'finish' }
  const goal = { type: gtype }
  if (gtype === 'keep') goal.count = Math.round(num(gr.count, 0, 0, 500)) || null
  if (gtype === 'hold' && mode === 'battle') goal.time = Math.round(num(gr.time, 75, 40, 240))

  // Уровни: число (3-8) или список строк (свой уровень строкой, null: по зерну).
  const enemyRaw = Array.isArray(raw.enemies) && raw.enemies.length ? raw.enemies.slice(0, 3) : null
  if (raw.enemies !== undefined && !enemyRaw) warn('enemies: a list of 1-3 is expected, default enemies used')
  const enemies = {}
  ;(enemyRaw || [{ unit: kit.foe }, ...(mode === 'battle' ? [{ unit: kit.brute, power: 2 }] : [])]).forEach((e0, i) => {
    const e = typeof e0 === 'string' ? { unit: e0 } : isObj(e0) ? e0 : (warn('enemies[' + i + ']: skipped'), null)
    if (!e) return
    const f = cleanFighter(e, kit.foe, FOE_COLORS[i], X0.army, warn, 'enemies[' + i + ']')
    let id = idOf(e.id || e.name || f.unit) || 'foe' + i
    if (RESERVED_ID.has(id)) id += '_' + i
    if (own(enemies, id)) id += i
    enemies[id] = { id, ...f, power: num(e.power, 1, 0.5, 4), speed: num(e.speed, 1, 0.5, 2) }
  })
  if (!Object.keys(enemies).length) enemies.foe = { id: 'foe', ...cleanFighter({ unit: kit.foe }, kit.foe, FOE_COLORS[0], X0.army, () => {}, 'enemies'), power: 1, speed: 1 }
  const ids = Object.keys(enemies)

  const lv = raw.levels
  let count = 5, custom = []
  if (typeof lv === 'number') count = Math.round(num(lv, 5, 3, 8))
  else if (Array.isArray(lv)) {
    custom = lv.slice(0, 8).map((s, i) => (s === null || s === '' ? null : typeof s === 'string' ? parseLevel(s, mode, ids, warn, 'levels[' + i + ']') : (warn('levels[' + i + ']: a string or null'), null)))
    count = Math.max(3, custom.length)
  } else if (lv !== undefined) warn('levels: a number 3-8 or a list of strings')
  if (typeof lv === 'number' && (lv < 3 || lv > 8)) warn('levels: 3-8')

  const tr = typeof raw.track === 'string' ? { shape: raw.track } : isObj(raw.track) ? raw.track : {}
  if (raw.track !== undefined && typeof raw.track !== 'string' && !isObj(raw.track)) warn('track: a shape or { shape, length } expected')
  let shapes = pickList(tr.shape, SHAPES, [mode === 'run' ? 'road' : 'road'], warn, 'track.shape')
  if (!shapes.length) shapes = ['road']
  const length = own(LENGTHS, tr.length) ? tr.length : (tr.length !== undefined && warn('track.length: short medium long'), 'medium')
  const track = { shapes, length, len: LENGTHS[length] }

  const gates = pickList(raw.gates, [...OPS, ...GATE_KINDS], [...OPS, ...GATE_KINDS], warn, 'gates')
  if (!gates.some((g) => g === '+' || g === 'x')) gates.push('+', 'x')
  const obstacles = pickList(raw.obstacles, OBSTACLES, OBSTACLES, warn, 'obstacles')
  const bonuses = pickList(raw.bonuses, BONUSES, BONUSES, warn, 'bonuses')

  let final = lower(raw.final)
  final = own({ boss: 'giant', titan: 'giant', castle: 'fortress', tower: 'fortress', horde: 'army' }, final) || final
  if (!FINALS.includes(final)) { if (raw.final !== undefined) warn('final: army fortress giant'); final = mode === 'defend' ? 'giant' : 'army' }
  if (gtype === 'fortress') final = 'fortress'

  const sq = isObj(raw.squad) || typeof raw.squad === 'string' ? raw.squad : {}
  if (raw.squad !== undefined && !isObj(raw.squad) && typeof raw.squad !== 'string') warn('squad: an object expected')
  const squad = { ...cleanFighter(sq, kit.squad, OUR_COLOR, X0.units, warn, 'squad'), start: Math.round(num(isObj(sq) ? sq.start : undefined, mode === 'battle' ? 40 : 5, 1, mode === 'battle' ? 200 : 40)) }
  const cm = isObj(raw.commander) ? raw.commander : {}
  if (raw.commander !== undefined && !isObj(raw.commander)) warn('commander: an object expected')
  const cl = cm.look !== undefined ? cleanLook(cm.look, warn, 'commander.look') : null
  const commander = { name: cleanText(cm.name, 24) || X0.hero, look: cl && Object.keys(cl).length ? cl : { ...UNITS[squad.unit].hero, color: squad.color, crown: true, cape: '#e8c547' }, model: cleanModel(cm.model, warn, 'commander.model') }
  const br = isObj(raw.boss) ? raw.boss : {}
  if (raw.boss !== undefined && !isObj(raw.boss)) warn('boss: an object expected')
  const bl = br.look !== undefined ? cleanLook(br.look, warn, 'boss.look') : null
  const boss = { name: cleanText(br.name, 28) || X0.giant, look: bl && Object.keys(bl).length ? bl : { ...kit.boss }, model: cleanModel(br.model, warn, 'boss.model'), size: num(br.size, 3, 2, 5) }
  const fr = isObj(raw.fortress) ? raw.fortress : {}
  if (raw.fortress !== undefined && !isObj(raw.fortress)) warn('fortress: an object expected')
  const fortress = { name: cleanText(fr.name, 28) || X0.fort, color: color(fr.color) }

  const tx = isObj(raw.texts) ? raw.texts : {}
  const texts = { ...X0 }
  texts.intro = mode === 'run' ? X0.introRun : mode === 'defend' ? X0.introDefend : X0.introBattle
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 140) || texts[k]
  for (const k of Object.keys(tx)) if (!TEXT_KEYS.includes(k)) warn('texts.' + String(k).slice(0, 20) + ': unknown key')
  if (texts.army === X0.army && enemies[ids[0]].name && enemyRaw && enemyRaw[0] && enemyRaw[0].name) texts.army = enemies[ids[0]].name
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music)
  // Звук события: путь, список вариантов (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (!isObj(raw.sounds) && raw.sounds !== undefined) warn('sounds: { event: path } expected')
  const b = isObj(raw.balance) ? raw.balance : {}
  const balance = { growth: num(b.growth, 1, 0.5, 2), enemies: num(b.enemies, 1, 0.5, 2), speed: num(b.speed, 1, 0.6, 1.6), boss: num(b.boss, 1, 0.5, 2) }

  const theme = {
    title: cleanText(raw.title, 60, true) || TITLES[lang][MODES.indexOf(mode)], subtitle: cleanText(raw.subtitle, 90),
    // Реализм: время суток (time), по умолчанию день.
    ...(style === 'real' ? { time: REAL_TIMES.includes(raw.time) ? raw.time : (raw.time !== undefined && warn('time: ' + REAL_TIMES.join(' ')), 'day') } : {}),
    mode, goal, lang, style, setting, era, levels: count, custom, track, gates, obstacles, bonuses, final,
    squad, commander, enemies, boss, fortress, texts, music, sounds, balance, seed: Math.round(num(raw.seed, 7, 1, 1e6)),
  }
  if (DASH.test(JSON.stringify(theme.texts))) for (const k of Object.keys(texts)) if (typeof texts[k] === 'string') texts[k] = cleanText(texts[k], 140)
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}
