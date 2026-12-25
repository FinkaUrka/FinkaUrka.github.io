/*
 * genre-world-theme.js: проверка темы движка «3D-мир из-за спины» (genre-world.js). Никогда не бросает: неверное
 * поле заменяется значением по умолчанию с замечанием (warnings). Без three и DOM.
 *
 *   const { theme, warnings } = normalizeTheme(raw)
 *
 * Поля (все необязательны):
 *   title, subtitle, lang: ru | en | pt, style (стиль набора), music (настроение или assets/music/*.mp3)
 *   world: { kind: street | school | park | graveyard | village | camp | forest, size: small | medium | large, seed,
 *            time: day | morning | dusk | night, weather: clear | cloudy | rain | snow | fog }
 *   camera: behind (по умолчанию) | three4 | top | iso
 *   hero: { name, model: 'Woman' | 'Human' | имя бестиария, color, color2, skin, hp: 5, speed: 1, melee: true, gun: false | { name, ammo, damage } }
 *   people: [{ id, name, role, model, color, color2, skin, count, lines: [..], hp, speed, sight, size, at: 'spawn' | 'drop' | 'exit' | 'center' | 'far' }]
 *   items:  [{ id, name, kind, model, color, count, to: zone id | person id, opens: door id, gives: item id }]
 *   zones:  [{ id, name, at: 'drop' | 'exit' | 'center' | 'far' | 'quest', r }]   (зона «drop» и «exit» есть всегда)
 *   goals:  [{ type, item, who, zone, count, time, text }] до 6 шагов цепочкой
 *   timer: секунд на всю игру (0 — без таймера); lives: 3; alarm: { mode: chase | penalty | lose, sight: 1 }
 *   texts: { intro, win, lose, ... } — свои строки поверх TEXTS; sounds: { pick deliver spotted caught hurt hit talk door win lose step }
 */
import { KINDS, KIND_LIST, SIZES, TIMES, WEATHERS, CAMERAS, ROLES, ITEM_KINDS, GOAL_TYPES, ALARM_MODES, ITEM_MODEL, TEXTS, hashStr } from './genre-world-data.js'
import { cleanSounds } from './genre-sounds.js'

export const SOUND_KEYS = ['pick', 'deliver', 'spotted', 'caught', 'hurt', 'hit', 'talk', 'door', 'win', 'lose', 'step', 'goal']
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const HEX = /^#[0-9a-f]{6}$/i
const str = (v, d, max = 60) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : d)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const oneOf = (v, list, d, warn, key) => { if (v === undefined) return d; if (list.includes(v)) return v; warn(key + ': use ' + list.join(' | ')); return d }
const color = (v, d) => (typeof v === 'string' && HEX.test(v) ? v : d)
const idOf = (v, d) => (typeof v === 'string' && /^[\w-]{1,24}$/.test(v) ? v : d)
const SPOTS = ['spawn', 'drop', 'exit', 'center', 'far', 'quest']

// Одежда жителей по виду мира (верх, низ): спокойные городские цвета.
const CLOTHES = ['#e8e4da', '#3a4a6a', '#b0473a', '#6b7b4a', '#3f5f8f', '#d8c3a5', '#8a3a5a', '#7fa8c8', '#2a2d33', '#c9a46a']
const SKINS = ['#f1c39b', '#d9a37a', '#8a5a3a', '#e8b890', '#c58f6a', '#5a3a2a']

// Тема по умолчанию для вида мира: кто живёт и что делать, если тема молчит.
function kindDefaults(kind) {
  const P = { model: 'Human' }
  switch (kind) {
    case 'graveyard': return { people: [{ id: 'keeper', name: 'Keeper', role: 'patrol', ...P, color: '#3a3a44', count: 2 }, { id: 'zombie', name: 'Zombie', role: 'enemy', model: 'Zombie', count: 3 }], items: [{ id: 'candle', name: 'Candle', kind: 'collect', model: 'lantern_hand', count: 6 }], goals: [{ type: 'collect', item: 'candle', count: 6 }, { type: 'exit' }] }
    case 'camp': return { people: [{ id: 'guard', name: 'Guard', role: 'patrol', ...P, color: '#5a6a3a', color2: '#3a4030', count: 3 }], items: [{ id: 'docs', name: 'Documents', kind: 'collect', model: 'box_small', count: 4 }], goals: [{ type: 'collect', item: 'docs', count: 4 }, { type: 'exit' }] }
    case 'forest': return { people: [{ id: 'wolf', name: 'Wolf', role: 'enemy', model: 'Wolf', count: 3 }], items: [{ id: 'mushroom', name: 'Mushroom', kind: 'collect', model: 'mushroom', count: 8 }], goals: [{ type: 'collect', item: 'mushroom', count: 8 }, { type: 'exit' }] }
    default: return { people: [{ id: 'local', name: 'Local', role: 'walk', ...P, count: 8 }, { id: 'friend', name: 'Friend', role: 'quest', model: 'Woman', lines: ['Hi!', 'Find the gifts for me.'] }], items: [{ id: 'gift', name: 'Gift', kind: 'collect', model: 'gift_cube', count: 6 }], goals: [{ type: 'talk', who: 'friend' }, { type: 'collect', item: 'gift', count: 6 }, { type: 'exit' }] }
  }
}

export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 40) warnings.push(s) }
  const r = isObj(raw) ? raw : (raw !== undefined && warn('theme: an object is expected'), {})
  const lang = oneOf(r.lang, ['ru', 'en', 'pt'], 'ru', warn, 'lang')
  const T = { lang, title: str(r.title, lang === 'ru' ? 'Мир' : lang === 'pt' ? 'Mundo' : 'World', 80), subtitle: str(r.subtitle, '', 160) }
  // Стиль по умолчанию без чёрной обводки: люди и модели вблизи не выглядят игрушечными.
  T.style = str(r.style, 'minimal', 20)
  // Мир
  const w = isObj(r.world) ? r.world : (r.world !== undefined && warn('world: an object { kind, size, time, weather } is expected'), {})
  const kind = oneOf(w.kind, KIND_LIST, 'street', warn, 'world.kind')
  T.world = {
    kind, size: oneOf(w.size, Object.keys(SIZES), 'small', warn, 'world.size'),
    seed: typeof w.seed === 'number' && isFinite(w.seed) ? Math.abs(Math.floor(w.seed)) % 1e9 : hashStr(T.title + kind) % 1e9,
    time: oneOf(w.time, TIMES, kind === 'graveyard' ? 'night' : 'day', warn, 'world.time'),
    weather: oneOf(w.weather, WEATHERS, kind === 'graveyard' ? 'fog' : 'clear', warn, 'world.weather'),
  }
  T.seed = T.world.seed
  T.kind = KINDS[kind]
  T.setting = T.kind.setting
  T.camera = oneOf(r.camera, CAMERAS, 'behind', warn, 'camera')
  T.music = typeof r.music === 'string' && r.music ? r.music.slice(0, 80) : T.kind.mood
  // Герой
  const h = isObj(r.hero) ? r.hero : {}
  const gun = isObj(h.gun) ? { name: str(h.gun.name, 'Gun', 30), ammo: num(h.gun.ammo, 30, 1, 999), damage: num(h.gun.damage, 1, 0.2, 10) } : h.gun === true ? { name: 'Gun', ammo: 30, damage: 1 } : null
  T.hero = {
    name: str(h.name, lang === 'ru' ? 'Герой' : 'Hero', 30), model: str(h.model, 'Woman', 30), color: color(h.color, '#d8574a'), color2: color(h.color2, '#2f3340'), skin: color(h.skin, '#f1c39b'),
    hp: num(h.hp, 5, 1, 20), speed: num(h.speed, 1, 0.5, 2), melee: h.melee !== false, gun, size: num(h.size, 1, 0.6, 1.6),
  }
  const def = kindDefaults(kind)
  // Жители
  const ids = new Set()
  const uniq = (id, base) => { let k = id || base, n = 2; while (ids.has(k)) k = (id || base) + n++; ids.add(k); return k }
  const peopleRaw = Array.isArray(r.people) ? r.people : (r.people !== undefined && warn('people: a list is expected'), def.people)
  T.people = peopleRaw.slice(0, 12).filter(isObj).map((p, i) => {
    const role = oneOf(p.role, ROLES, 'walk', warn, 'people[' + i + '].role')
    const many = role === 'walk' || role === 'group' || role === 'enemy' || role === 'patrol' || role === 'flee' || role === 'stand'
    return {
      id: uniq(idOf(p.id, null), role), name: str(p.name, role, 30), role, model: str(p.model, i % 2 ? 'Woman' : 'Human', 30),
      color: color(p.color, CLOTHES[(i * 3) % CLOTHES.length]), color2: color(p.color2, CLOTHES[(i * 3 + 1) % CLOTHES.length]), skin: color(p.skin, SKINS[i % SKINS.length]),
      count: Math.round(num(p.count, role === 'walk' ? 6 : role === 'group' ? 4 : many ? 2 : 1, 1, many ? 24 : 4)),
      lines: Array.isArray(p.lines) ? p.lines.filter((s) => typeof s === 'string' && s.trim()).slice(0, 8).map((s) => s.trim().slice(0, 140)) : [],
      hp: num(p.hp, role === 'enemy' ? 3 : 2, 1, 50), speed: num(p.speed, 1, 0.3, 2.5), sight: num(p.sight, 1, 0.3, 2.5), size: num(p.size, 1, 0.5, 2),
      at: oneOf(p.at, SPOTS, null, warn, 'people[' + i + '].at'), damage: num(p.damage, 1, 0, 5),
    }
  })
  // Предметы
  const itemsRaw = Array.isArray(r.items) ? r.items : (r.items !== undefined && warn('items: a list is expected'), def.items)
  T.items = itemsRaw.slice(0, 10).filter(isObj).map((it, i) => {
    const k = oneOf(it.kind, ITEM_KINDS, 'collect', warn, 'items[' + i + '].kind')
    return {
      id: uniq(idOf(it.id, null), k), name: str(it.name, k, 30), kind: k, model: str(it.model, ITEM_MODEL[k], 30), color: color(it.color, null),
      count: Math.round(num(it.count, k === 'collect' ? 5 : 1, 1, 30)), to: idOf(it.to, null), opens: idOf(it.opens, null), gives: idOf(it.gives, null),
    }
  })
  // Зоны: drop и exit есть всегда.
  const zonesRaw = Array.isArray(r.zones) ? r.zones : []
  T.zones = zonesRaw.slice(0, 6).filter(isObj).map((z, i) => ({ id: uniq(idOf(z.id, null), 'zone' + i), name: str(z.name, 'zone', 30), at: oneOf(z.at, SPOTS, 'drop', warn, 'zones[' + i + '].at'), r: num(z.r, 3, 1.5, 8) }))
  if (!T.zones.some((z) => z.id === 'drop')) { ids.add('drop'); T.zones.push({ id: 'drop', name: str(r.dropName, lang === 'ru' ? 'место' : 'spot', 30), at: 'drop', r: 3 }) }
  if (!T.zones.some((z) => z.id === 'exit')) { ids.add('exit'); T.zones.push({ id: 'exit', name: TEXTS[lang].exitName, at: 'exit', r: 2.6 }) }
  // Цели
  const goalsRaw = Array.isArray(r.goals) && r.goals.length ? r.goals : (r.goals !== undefined && warn('goals: a list of steps is expected'), Array.isArray(r.items) || Array.isArray(r.people) ? autoGoals(T) : def.goals)
  const has = (list, id) => list.some((x) => x.id === id)
  T.goals = goalsRaw.slice(0, 6).filter(isObj).map((g, i) => {
    const type = oneOf(g.type, GOAL_TYPES, null, warn, 'goals[' + i + '].type')
    if (!type) return null
    const out = { type, text: str(g.text, '', 120), count: Math.round(num(g.count, 1, 1, 60)), time: num(g.time, 60, 5, 900) }
    if (type === 'collect' || type === 'deliver' || type === 'find' || type === 'use') {
      out.item = idOf(g.item, null)
      if (!out.item || !has(T.items, out.item)) { const k = { collect: ['collect', 'key'], deliver: ['carry', 'drag', 'collect'], find: ['find', 'collect', 'key'], use: ['use'] }[type]; const f = T.items.find((it) => k.includes(it.kind)); if (out.item) warn('goals[' + i + '].item: no item ' + out.item); out.item = f ? f.id : null }
      if (!out.item) { warn('goals[' + i + ']: ' + type + ' needs an item'); return null }
      const it = T.items.find((x) => x.id === out.item)
      if (type === 'collect' || type === 'deliver') out.count = Math.min(Math.round(num(g.count, it.count, 1, 60)), it.count)
      if (type === 'deliver') { out.to = idOf(g.to || g.zone || g.who || it.to, 'drop'); if (!has(T.zones, out.to) && !has(T.people, out.to)) { warn('goals[' + i + '].to: no zone or person ' + out.to); out.to = 'drop' } it.to = out.to }
    }
    if (type === 'talk' || type === 'defeat') {
      out.who = idOf(g.who, null)
      if (!out.who || !has(T.people, out.who)) { const f = T.people.find((p) => (type === 'talk' ? p.role === 'quest' || p.role === 'talk' || p.lines.length : p.role === 'enemy')); if (out.who) warn('goals[' + i + '].who: no person ' + out.who); out.who = f ? f.id : null }
      if (!out.who) { warn('goals[' + i + ']: ' + type + ' needs a person'); return null }
      if (type === 'defeat') { const p = T.people.find((x) => x.id === out.who); out.count = Math.min(Math.round(num(g.count, p.count, 1, 60)), p.count) }
    }
    if (type === 'sneak' || type === 'exit') out.zone = has(T.zones, g.zone) ? g.zone : 'exit'
    return out
  }).filter(Boolean)
  if (!T.goals.length) T.goals = [{ type: 'exit', zone: 'exit', text: '', count: 1, time: 60 }]
  T.timer = num(r.timer, 0, 0, 3600)
  T.lives = Math.round(num(r.lives, 3, 1, 9))
  const al = isObj(r.alarm) ? r.alarm : {}
  T.alarm = { mode: oneOf(al.mode, ALARM_MODES, 'chase', warn, 'alarm.mode'), sight: num(al.sight, 1, 0.3, 2) }
  T.texts = { ...TEXTS[lang] }
  if (isObj(r.texts)) for (const [k, v] of Object.entries(r.texts)) if (typeof v === 'string' && v.trim()) T.texts[k] = v.trim().slice(0, 200)
  if (!isObj(r.texts) || !r.texts.intro) T.texts.intro = T.subtitle || T.texts.intro
  T.sounds = cleanSounds(r.sounds, SOUND_KEYS, warn)
  return { theme: T, warnings }
}

// Цели по предметам и жителям, когда тема дала их без goals.
function autoGoals(T) {
  const g = []
  const q = T.people.find((p) => p.role === 'quest')
  if (q) g.push({ type: 'talk', who: q.id })
  for (const it of T.items) {
    if (g.length >= 4) break
    if (it.kind === 'collect') g.push({ type: 'collect', item: it.id, count: it.count })
    else if (it.kind === 'carry' || it.kind === 'drag') g.push({ type: 'deliver', item: it.id, count: it.count, to: it.to || 'drop' })
    else if (it.kind === 'use') g.push({ type: 'use', item: it.id })
    else if (it.kind === 'find') g.push({ type: 'find', item: it.id })
  }
  const e = T.people.find((p) => p.role === 'enemy')
  if (e && g.length < 5) g.push({ type: 'defeat', who: e.id, count: e.count })
  g.push({ type: 'exit' })
  return g
}

/** Строка цели для экрана: шаг и счёт. */
export function goalText(T, g, n) {
  const X = T.texts, it = g.item && T.items.find((x) => x.id === g.item), who = g.who && T.people.find((x) => x.id === g.who)
  if (g.text) return g.text.replace('{n}', n).replace('{m}', g.count)
  const to = g.to && (T.people.find((x) => x.id === g.to) || T.zones.find((x) => x.id === g.to))
  const o = { n, m: g.count, item: it ? it.name : '', who: who ? who.name : to ? to.name : '' }
  switch (g.type) {
    case 'collect': return fillT(X.gCollect, o)
    case 'deliver': return fillT(to && g.to !== 'drop' ? X.gDeliverTo : X.gDeliver, { ...o, who: to ? to.name : '' })
    case 'talk': return fillT(X.gTalk, o)
    case 'find': return fillT(X.gFind, o)
    case 'sneak': return X.gSneak
    case 'survive': return fillT(X.gSurvive, { n: Math.max(0, Math.ceil(g.time - n)) })
    case 'defeat': return fillT(X.gDefeat, o)
    case 'use': return fillT(X.gUse, o)
    default: return X.gExit
  }
}
const fillT = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] != null ? String(o[k]) : ''))
