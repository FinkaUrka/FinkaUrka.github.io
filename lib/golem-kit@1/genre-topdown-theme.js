/*
 * genre-topdown-theme.js: тема движка «экшен и шутер с видом сверху» (genre-topdown.js).
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, цель уровня (objective), вид
 * арены (arena.kind), герой, оружие, враги и их смесь (mix), босс или боссы подряд, волны с событиями, тексты,
 * музыка, звуки, баланс, сеть (online, по желанию). normalizeTheme(raw) никогда не бросает: битое и пустое заменяет значениями по
 * умолчанию эпохи сеттинга и цели и пишет замечания (warnings). checkTheme(raw) то же для тестов и проверки
 * агента. waveList(T) переводит волны темы (или боссов подряд) в формат M.waves (blocks.js).
 * Город с машинами (arena 'city', раздел city и задания missions): genre-topdown-city-theme.js; цель тогда 'city'.
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreTopdown.test.mjs).
 */
import { cleanModel } from './genre-topdown-hooks.js'
import { cleanBeast } from './genre-bestiary.js'
import { cleanSounds } from './genre-sounds.js'
import { weaponName } from './genre-weapon-names.js'
import { cityMode, cleanCity, cityFoes, addPolice, CITY_TEXTS, CITY_SOUND_KEYS } from './genre-topdown-city-theme.js'
import { citySize } from './genre-topdown-city-plan.js'
import { cleanCamera } from './genre-camera.js'

export const LANGS = ['ru', 'en', 'pt']
// Цели уровня: волны и босс, продержаться N секунд, защитить объект, довести груз, ключ и выход, боссы подряд.
export const GOALS = ['waves', 'survive', 'defend', 'escort', 'exit', 'bossrush']
// Вид арены: площадь, улицы (коридоры), двор за стеной с воротами, комнаты с дверями (палуба), мост над пропастью.
export const ARENAS = ['open', 'streets', 'yard', 'rooms', 'bridge']
// Камера (genre-camera.js): three4 сверху в три четверти (как раньше), top сверху отвесно, iso изометрия. Город: three4,
// top и behind (из-за спины, улица с уровня глаз: genre-topdown-city-eye.js).
export const CAMERAS = ['three4', 'top', 'iso']
// События волны: засада сзади, отряд элиты, громила (мини-босс).
export const EVENTS = ['ambush', 'elite', 'brute']
// Приёмы босса: удар по площади, кольцо снарядов, таран, подмога, веер выстрелов, дождь ударов по меткам.
export const MOVES = ['slam', 'ring', 'charge', 'summon', 'fan', 'rain']
const GOAL_ALIAS = { wave: 'waves', horde: 'waves', hold: 'survive', timer: 'survive', protect: 'defend', guard: 'defend', convoy: 'escort', payload: 'escort', escape: 'exit', key: 'exit', explore: 'exit', bosses: 'bossrush', boss: 'bossrush' }
const ARENA_ALIAS = { square: 'open', plaza: 'open', field: 'open', street: 'streets', city: 'streets', corridors: 'streets', corridor: 'streets', courtyard: 'yard', fort: 'yard', deck: 'rooms', room: 'rooms', halls: 'rooms', ship: 'rooms', pass: 'bridge', narrow: 'bridge', canyon: 'bridge' }
const GOAL_ARENA = { waves: 'open', survive: 'open', defend: 'yard', escort: 'streets', exit: 'rooms', bossrush: 'open' }
// Смесь ролей по цели (веса melee runner shooter bomber tank): стрелки держат точку под огнём, тараны бьют груз.
const GOAL_MIX = { waves: [6, 2, 2, 1, 0.5], survive: [6, 2, 2, 1.2, 0.6], defend: [5, 1.5, 4, 1.5, 0.6], escort: [5, 3.5, 1.5, 1, 0.8], exit: [4, 1.5, 3, 1, 0.5], bossrush: [1, 0, 0, 0, 0] }
const CLASSIC_MOVES = ['slam', 'ring', 'summon', 'charge']
// Боссы подряд без своих приёмов: у каждого свой набор.
const RUSH_MOVES = [['slam', 'charge', 'summon'], ['fan', 'ring', 'summon'], ['rain', 'slam', 'ring', 'charge']]
export const STYLES = ['toon', 'lowpoly', 'voxel', 'minimal', '8bit', '16bit', '32bit', 'anime', 'clay', 'neon']
// Реализм (look3d-real-stage.js) у вида сверху и города; время суток темы (time) читается только им.
export const STYLES_REAL = [...STYLES, 'real']
export const REAL_TIMES = ['day', 'dawn', 'dusk', 'night']
// Время по умолчанию у реализма: ночь у ужасов и ночных сеттингов, иначе день.
export const realTimeOf = (raw, setting, music, warn) => REAL_TIMES.includes(raw.time) ? raw.time : (raw.time !== undefined && warn('time: ' + REAL_TIMES.join(' ')), music === 'horror' || setting === 'cyberpunk' || setting === 'retro' || setting === 'space' ? 'night' : 'day')
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const ROLES = ['melee', 'runner', 'shooter', 'bomber', 'tank']
export const SHOT_LOOKS = ['bullet', 'arrow', 'orb', 'spit', 'fire']
const KINDS = ['human', 'armored', 'robot', 'creature', 'blob']
const BUILDS = ['slim', 'normal', 'strong', 'heavy', 'small']
const HAIR = ['short', 'long', 'ponytail', 'bun', 'spiky', 'bald']
const HELMETS = ['steel', 'knight', 'kettle', 'cap', 'hat', 'hood', 'visor', 'horned']
const HELD = ['sword', 'axe', 'staff', 'blaster', 'musket', 'pistol', 'rifle', 'bow', 'crossbow', 'spear']
const EARS = ['round', 'pointy', 'long', 'none']

// Эпоха сеттинга: оружие и враги по умолчанию.
export const ERA = { medieval: 'old', fantasy: 'old', nature: 'now', modern: 'now', desert: 'now', cyberpunk: 'future', retro: 'future', space: 'future', underwater: 'deep' }

// Оружие дальнего боя. shot: вид выстрела L.juice.shot (pistol rifle shotgun laser musket blunderbuss bow);
// held: что в руке героя (L.character weapon). Числа: урон, выстрелов в секунду, обойма, запас (Infinity
// бесконечный), перезарядка, разброс (радианы), дробин, пробитие, дальность, отброс, blast: радиус взрыва в конце.
export const GUNS = {
  pistol: { shot: 'pistol', held: 'pistol', dmg: 22, rate: 4, mag: 12, reserve: Infinity, reload: 0.9, spread: 0.03, pellets: 1, pierce: 0, range: 22, knock: 0.35 },
  rifle: { shot: 'rifle', held: 'rifle', dmg: 16, rate: 9, mag: 30, reserve: 90, reload: 1.4, spread: 0.06, pellets: 1, pierce: 1, range: 26, knock: 0.25 },
  shotgun: { shot: 'shotgun', held: 'rifle', dmg: 13, rate: 1.3, mag: 6, reserve: 30, reload: 1.6, spread: 0.24, pellets: 8, pierce: 0, range: 13, knock: 0.8 },
  laser: { shot: 'laser', held: 'blaster', dmg: 20, rate: 5.5, mag: 20, reserve: Infinity, reload: 1.1, spread: 0.02, pellets: 1, pierce: 0, range: 26, knock: 0.3 },
  plasma: { shot: 'laser', held: 'blaster', dmg: 14, rate: 1.6, mag: 8, reserve: 40, reload: 1.5, spread: 0.16, pellets: 7, pierce: 0, range: 14, knock: 0.7 },
  launcher: { shot: 'shotgun', held: 'rifle', dmg: 70, rate: 1.4, mag: 5, reserve: 20, reload: 1.6, spread: 0.02, pellets: 1, pierce: 0, range: 22, knock: 1.2, blast: 2.6 },
  musket: { shot: 'musket', held: 'musket', dmg: 70, rate: 1.4, mag: 1, reserve: Infinity, reload: 0.75, spread: 0.02, pellets: 1, pierce: 2, range: 26, knock: 1 },
  blunderbuss: { shot: 'blunderbuss', held: 'musket', dmg: 15, rate: 1.2, mag: 1, reserve: 24, reload: 0.9, spread: 0.26, pellets: 7, pierce: 0, range: 12, knock: 0.9 },
  bow: { shot: 'bow', held: 'bow', dmg: 30, rate: 2.6, mag: 1, reserve: Infinity, reload: 0.3, spread: 0.02, pellets: 1, pierce: 1, range: 24, knock: 0.5 },
  crossbow: { shot: 'bow', held: 'crossbow', dmg: 55, rate: 1.3, mag: 1, reserve: 30, reload: 0.7, spread: 0.01, pellets: 1, pierce: 2, range: 26, knock: 0.8 },
  staff: { shot: 'laser', held: 'staff', dmg: 30, rate: 2.4, mag: 8, reserve: Infinity, reload: 1.2, spread: 0.02, pellets: 1, pierce: 0, range: 22, knock: 0.6, blast: 1.8 },
  harpoon: { shot: 'bow', held: 'spear', dmg: 40, rate: 1.8, mag: 1, reserve: Infinity, reload: 0.45, spread: 0.01, pellets: 1, pierce: 2, range: 20, knock: 1 },
}
// Другие слова агента для тех же стволов.
const GUN_ALIAS = { blaster: 'laser', smg: 'rifle', minigun: 'rifle', machinegun: 'rifle', flintlock: 'pistol', revolver: 'pistol', rocket: 'launcher', bazooka: 'launcher', grenade: 'launcher', magic: 'staff', wand: 'staff', speargun: 'harpoon', railgun: 'laser' }
// Ближний бой: урон, ударов в секунду, досягаемость, дуга (градусы), отброс.
export const BLADES = {
  sword: { held: 'sword', dmg: 38, rate: 2.4, range: 2.3, arc: 130, knock: 1.4 },
  axe: { held: 'axe', dmg: 55, rate: 1.6, range: 2.4, arc: 150, knock: 1.8 },
  spear: { held: 'spear', dmg: 34, rate: 2.2, range: 3.1, arc: 60, knock: 1.2 },
  knife: { held: null, dmg: 30, rate: 3, range: 1.9, arc: 110, knock: 0.8 },
  club: { held: 'axe', dmg: 45, rate: 1.8, range: 2.2, arc: 140, knock: 2 },
}
const BLADE_ALIAS = { blade: 'sword', katana: 'sword', saber: 'sword', machete: 'sword', bat: 'club', hammer: 'club', mace: 'club', crowbar: 'club', pipe: 'club', dagger: 'knife', claws: 'knife', fist: 'knife', halberd: 'spear', trident: 'spear', pike: 'spear' }

// Роли врагов: здоровье, скорость, урон, радиус тела, очки и числа поведения (sim: genre-topdown-sim.js).
export const ROLE_STATS = {
  melee: { hp: 45, speed: 3.7, damage: 10, r: 0.45, score: 10, reach: 1.15, windup: 0.3, gap: 0.8 },
  runner: { hp: 50, speed: 4.6, damage: 14, r: 0.45, score: 20, reach: 1.1, windup: 0.3, gap: 0.8, aim: 0.65, charge: 12, chargeDist: 9 },
  shooter: { hp: 40, speed: 3, damage: 9, r: 0.45, score: 25, keep: 9, every: 2.1, windup: 0.5, bullet: 9 },
  bomber: { hp: 25, speed: 4, damage: 26, r: 0.5, score: 15, fuse: 0.7, blast: 2.8 },
  tank: { hp: 200, speed: 2.2, damage: 18, r: 0.55, score: 50, reach: 1.6, windup: 0.6, gap: 1.2, size: 1.45 },
}
export const BOSS_STATS = { hp: 1100, speed: 2.6, damage: 20, r: 1.2, score: 500, size: 2.3, reach: 3.6, windup: 0.9 }

// Тексты по умолчанию на трёх языках; {n} и {m} подставляет движок.
export const TEXTS = {
  ru: {
    wave: 'Волна {n}', of: 'из {m}', cleared: 'Волна отбита', rest: 'Передышка', boss: 'Босс', bossDown: 'Босс повержен', hp: 'Здоровье', ammo: 'Патроны',
    kills: 'Враги', score: 'Очки', intro: 'Выстой против всех волн', win: 'Победа', lose: 'Поражение', heal: 'Аптечка', newGun: 'Новое оружие', reload: 'Перезарядка', supply: 'Припасы', phase: 'Он в ярости',
    keys: ['WASD: бег, мышь: прицел', 'Кнопка мыши или J: огонь', 'Пробел: рывок, Q: оружие, R: перезарядка'], melee: 'F: удар вблизи', touch: ['Левый стик: бег', 'Огонь сам целится в ближайшего', 'Молния: рывок'],
    timeLeft: 'Продержись {t}', defend: 'Защити: {name}', escort: 'Доведи: {name}', find: 'Найди: {name}', toExit: 'Беги к выходу', bossOf: 'Босс {n} из {m}', zone: 'Зона {n} из {m}',
    stopped: 'Стоит: враги рядом', locked: 'Заперто. Найди: {name}', opened: 'Путь открыт', ambush: 'Засада сзади!', elite: 'Элита', brute: 'Громила', rush: 'Последний натиск', objLost: 'Цель потеряна',
  },
  en: {
    wave: 'Wave {n}', of: 'of {m}', cleared: 'Wave cleared', rest: 'Breather', boss: 'Boss', bossDown: 'Boss down', hp: 'Health', ammo: 'Ammo',
    kills: 'Kills', score: 'Score', intro: 'Survive every wave', win: 'Victory', lose: 'Defeat', heal: 'Medkit', newGun: 'New weapon', reload: 'Reloading', supply: 'Supplies', phase: 'It is enraged',
    keys: ['WASD: run, mouse: aim', 'Mouse button or J: fire', 'Space: dash, Q: weapon, R: reload'], melee: 'F: melee strike', touch: ['Left stick: run', 'Fire aims at the nearest foe', 'Bolt: dash'],
    timeLeft: 'Survive {t}', defend: 'Defend: {name}', escort: 'Escort: {name}', find: 'Find: {name}', toExit: 'Run to the exit', bossOf: 'Boss {n} of {m}', zone: 'Zone {n} of {m}',
    stopped: 'Stopped: enemies near', locked: 'Locked. Find: {name}', opened: 'The way is open', ambush: 'Ambush from behind!', elite: 'Elite', brute: 'Brute', rush: 'Final onslaught', objLost: 'Objective lost',
  },
  pt: {
    wave: 'Onda {n}', of: 'de {m}', cleared: 'Onda vencida', rest: 'Respiro', boss: 'Chefe', bossDown: 'Chefe derrotado', hp: 'Vida', ammo: 'Munição',
    kills: 'Abates', score: 'Pontos', intro: 'Sobreviva a todas as ondas', win: 'Vitória', lose: 'Derrota', heal: 'Kit médico', newGun: 'Nova arma', reload: 'Recarregando', supply: 'Suprimentos', phase: 'Ele está furioso',
    keys: ['WASD: correr, mouse: mirar', 'Botão do mouse ou J: atirar', 'Espaço: avanço, Q: arma, R: recarregar'], melee: 'F: golpe corpo a corpo', touch: ['Analógico esquerdo: correr', 'O tiro mira no inimigo mais próximo', 'Raio: avanço'],
    timeLeft: 'Sobreviva {t}', defend: 'Defenda: {name}', escort: 'Escolte: {name}', find: 'Encontre: {name}', toExit: 'Corra para a saída', bossOf: 'Chefe {n} de {m}', zone: 'Zona {n} de {m}',
    stopped: 'Parado: inimigos perto', locked: 'Trancado. Encontre: {name}', opened: 'Caminho aberto', ambush: 'Emboscada pelas costas!', elite: 'Elite', brute: 'Brutamontes', rush: 'Investida final', objLost: 'Objetivo perdido',
  },
}
// Ключи текстов, которые тема может заменить своими.
const TEXT_KEYS = ['wave', 'cleared', 'rest', 'boss', 'bossDown', 'hp', 'ammo', 'kills', 'score', 'intro', 'win', 'lose', 'heal', 'newGun', 'reload', 'supply', 'phase',
  'stopped', 'opened', 'ambush', 'elite', 'brute', 'rush', 'objLost', 'toExit']
// Имена целей по эпохе на языке игры: защищаемое, груз, ключ, рычаг.
const GOAL_NAMES = {
  old: { ru: ['Знамя', 'Обоз', 'Ключ', 'Рычаг'], en: ['Banner', 'Wagon', 'Key', 'Lever'], pt: ['Estandarte', 'Carroça', 'Chave', 'Alavanca'] },
  now: { ru: ['Генератор', 'Грузовик', 'Ключ-карта', 'Рубильник'], en: ['Generator', 'Truck', 'Keycard', 'Switch'], pt: ['Gerador', 'Caminhão', 'Cartão', 'Interruptor'] },
  future: { ru: ['Реактор', 'Тягач', 'Ключ-карта', 'Рубильник'], en: ['Reactor', 'Hauler', 'Keycard', 'Switch'], pt: ['Reator', 'Cargueiro', 'Cartão', 'Interruptor'] },
  deep: { ru: ['Жемчужина', 'Батискаф', 'Ключ', 'Рычаг'], en: ['The Pearl', 'Bathyscaphe', 'Key', 'Lever'], pt: ['A Pérola', 'Batiscafo', 'Chave', 'Alavanca'] },
}
// Звуки темы: событие игры -> файл из библиотеки записей assets/sfx/<slug>.mp3.
export const SOUND_KEYS = ['shot', 'melee', 'hit', 'kill', 'hurt', 'pickup', 'explode', 'dash', 'boss', 'wave', 'enemyShot', 'win', 'lose']

// Набор эпохи по умолчанию: имена на языке игры, вид героя, оружие, враги и босс.
const NAMES = {
  old: { ru: ['Страж', 'Налётчик', 'Берсерк', 'Лучник', 'Поджигатель', 'Громила', 'Вождь'], en: ['Warden', 'Raider', 'Berserker', 'Archer', 'Firebrand', 'Brute', 'Warlord'], pt: ['Guardião', 'Saqueador', 'Berserker', 'Arqueiro', 'Incendiário', 'Brutamontes', 'Senhor da Guerra'] },
  now: { ru: ['Боец', 'Бандит', 'Псих', 'Стрелок', 'Подрывник', 'Громила', 'Главарь'], en: ['Ranger', 'Thug', 'Maniac', 'Gunman', 'Bomber', 'Brute', 'Kingpin'], pt: ['Patrulheiro', 'Bandido', 'Maníaco', 'Atirador', 'Homem-bomba', 'Brutamontes', 'Chefão'] },
  future: { ru: ['Пилот', 'Дроид', 'Рывун', 'Стрелок', 'Мина', 'Тяжёлый дроид', 'Ядро'], en: ['Pilot', 'Droid', 'Dasher', 'Gunner', 'Mine', 'Heavy droid', 'The Core'], pt: ['Piloto', 'Droide', 'Investidor', 'Artilheiro', 'Mina', 'Droide pesado', 'O Núcleo'] },
  deep: { ru: ['Ныряльщик', 'Краб', 'Акула', 'Медуза', 'Ёж', 'Черепаха', 'Кракен'], en: ['Diver', 'Crab', 'Shark', 'Jelly', 'Urchin', 'Turtle', 'The Kraken'], pt: ['Mergulhador', 'Caranguejo', 'Tubarão', 'Água-viva', 'Ouriço', 'Tartaruga', 'O Kraken'] },
}
const ERA_KIT = {
  old: { hero: { kind: 'armored', build: 'strong', color: '#3a6fd8', cape: true }, guns: ['bow', 'crossbow'], melee: 'sword', shot: 'arrow', music: 'medieval',
    looks: [{ kind: 'human', color: '#7a5236', helmet: 'hood', weapon: 'sword', angry: true }, { kind: 'human', build: 'strong', color: '#8c2f2f', helmet: 'horned', weapon: 'axe', angry: true }, { kind: 'human', color: '#4f6b35', helmet: 'hood', weapon: 'bow' }, { kind: 'human', build: 'heavy', color: '#b8452a', hairStyle: 'bald', angry: true }, { kind: 'armored', build: 'heavy', color: '#5a3b6e', weapon: 'axe' }],
    boss: { kind: 'armored', build: 'heavy', color: '#7a1f2b', helmet: 'horned', weapon: 'axe', cape: '#3b0f15', angry: true } },
  now: { hero: { kind: 'human', build: 'strong', color: '#3f6fb5', helmet: 'cap', hairStyle: 'short' }, guns: ['pistol', 'shotgun', 'rifle'], melee: 'knife', shot: 'bullet', music: 'hyper',
    looks: [{ kind: 'human', color: '#6b5a4a', hairStyle: 'spiky', angry: true }, { kind: 'human', build: 'slim', color: '#a33a3a', hairStyle: 'bald', angry: true }, { kind: 'human', color: '#3d4a5c', helmet: 'cap', weapon: 'pistol' }, { kind: 'human', build: 'heavy', color: '#c9802f', angry: true }, { kind: 'human', build: 'heavy', color: '#2f3340', hairStyle: 'bald', beard: true, angry: true }],
    boss: { kind: 'human', build: 'heavy', color: '#2b2b33', hairStyle: 'bald', beard: true, weapon: 'axe', angry: true } },
  future: { hero: { kind: 'armored', build: 'strong', color: '#2fa7d8' }, guns: ['laser', 'plasma', 'launcher'], melee: 'knife', shot: 'orb', music: 'space',
    looks: [{ kind: 'robot', color: '#8a93a8' }, { kind: 'robot', build: 'slim', color: '#d8554a' }, { kind: 'robot', color: '#5a6fd8', weapon: 'blaster' }, { kind: 'blob', color: '#ff8a2a' }, { kind: 'robot', build: 'heavy', color: '#4a4f5c' }],
    boss: { kind: 'robot', build: 'heavy', color: '#c43b5a', weapon: 'blaster', horns: true } },
  deep: { hero: { kind: 'armored', build: 'normal', color: '#2fc4b0' }, guns: ['harpoon', 'plasma'], melee: 'spear', shot: 'orb', music: 'adventure',
    looks: [{ kind: 'creature', color: '#e8644a', ears: 'none', angry: true }, { kind: 'creature', color: '#6d7c90', ears: 'pointy', angry: true }, { kind: 'blob', color: '#b45cf0' }, { kind: 'blob', color: '#3a3f4f', horns: true }, { kind: 'creature', build: 'heavy', color: '#4f8a4a', shape: 'round' }],
    boss: { kind: 'creature', color: '#7a2fd0', ears: 'none', horns: true, angry: true } },
}

const DASH = /\s*[—–]\s*/g
// Свой ключ объекта: тема от модели может назвать ствол или врага «constructor» или «__proto__».
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
// id врагов, которые нельзя брать как есть: пул босса в виде и ключи прототипа.
const RESERVED_ID = new Set(['boss', 'constructor', '__proto__', 'prototype'])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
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

// Вид персонажа L.character: только известные ключи с проверенными значениями. Модель бестиария: model — имя
// из библиотеки (genre-bestiary.js), color красит её главный материал, color2 второй, size — множитель роста.
export function cleanLook(raw, warn, where) {
  const o = {}
  if (!isObj(raw)) { if (raw !== undefined) warn(where + ': look must be an object'); return o }
  const pick = (k, list) => { if (raw[k] === undefined) return; if (list.includes(raw[k])) o[k] = raw[k]; else warn(where + '.' + k + ': unknown "' + String(raw[k]).slice(0, 20) + '"') }
  pick('kind', KINDS); pick('build', BUILDS); pick('hairStyle', HAIR); pick('weapon', HELD); pick('ears', EARS)
  if (raw.kind === 'blob') { delete o.kind; o.shape = 'blob' }
  if (raw.shape === 'round' || raw.shape === 'blob') o.shape = raw.shape
  for (const k of ['color', 'skin', 'hair', 'pants', 'boot', 'accent']) { if (raw[k] === undefined) continue; const c = color(raw[k]); if (c) o[k] = c; else warn(where + '.' + k + ': not a #hex color') }
  if (raw.helmet !== undefined) { if (raw.helmet === true || raw.helmet === false || HELMETS.includes(raw.helmet)) o.helmet = raw.helmet; else if (color(raw.helmet)) o.helmet = color(raw.helmet); else warn(where + '.helmet: unknown') }
  for (const k of ['cape', 'shield', 'beard']) if (raw[k] !== undefined) o[k] = color(raw[k]) || !!raw[k]
  for (const k of ['horns', 'crown', 'angry']) if (raw[k] !== undefined) o[k] = !!raw[k]
  if (raw.tail === 'long') o.tail = 'long'
  return Object.assign(o, cleanBeast(raw, warn, where))
}
// Свой вид из деталей L.model: cleanModel в genre-topdown-hooks.js (общий у 3D-движков жанров).
export { cleanModel }

function cleanGun(raw, era, i, warn, lang) {
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  let type = String(r.type || r.kind || '').toLowerCase()
  type = own(GUN_ALIAS, type) || type
  if (!own(GUNS, type)) { if (own(BLADES, type) || own(BLADE_ALIAS, type)) return null; warn('weapons[' + i + '].type: unknown "' + type.slice(0, 20) + '", ' + ERA_KIT[era].guns[0] + ' used'); type = ERA_KIT[era].guns[Math.min(i, ERA_KIT[era].guns.length - 1)] }
  const base = GUNS[type]
  return {
    id: 'g' + i, type, name: cleanText(r.name, 24) || weaponName(r.type || r.kind, type, lang), shot: base.shot, held: base.held, from: Math.round(num(r.from, i === 0 ? 1 : i + 1, 1, 10)),
    dmg: num(r.damage, base.dmg, 1, 400), rate: num(r.rate, base.rate, 0.3, 20), mag: Math.round(num(r.mag, base.mag, 1, 200)), reserve: r.reserve === undefined ? base.reserve : Math.round(num(r.reserve, 60, 0, 999)),
    reload: num(r.reload, base.reload, 0.1, 5), spread: base.spread, pellets: base.pellets, pierce: base.pierce, range: base.range, knock: base.knock, blast: base.blast || 0,
  }
}
function cleanBlade(raw, era, warn, lang) {
  if (raw === false || raw === null) return null
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  let type = String(r.type || r.kind || ERA_KIT[era].melee).toLowerCase()
  type = own(BLADE_ALIAS, type) || type
  if (!own(BLADES, type)) { warn('melee.type: unknown "' + type.slice(0, 20) + '", ' + ERA_KIT[era].melee + ' used'); type = ERA_KIT[era].melee }
  const b = BLADES[type]
  return { type, name: cleanText(r.name, 24) || weaponName(r.type || r.kind, type, lang), held: b.held, dmg: num(r.damage, b.dmg, 1, 400), rate: num(r.rate, b.rate, 0.4, 6), range: b.range, arc: b.arc, knock: b.knock }
}

// Волны темы: [{ walker: 10, runner: 2, event: 'ambush' }, ..., { walker: 8, boss: true }] (или { enemies: {...}, boss }).
// У цели waves последняя волна с боссом; у defend босс по желанию темы.
function cleanWaves(raw, enemies, warn, goal) {
  const ids = Object.keys(enemies)
  if (!Array.isArray(raw) || !raw.length) { if (raw !== undefined) warn('waves: a list of waves is expected, default waves used'); return defaultWaves(enemies, goal) }
  const out = []
  for (const [i, w0] of raw.slice(0, 10).entries()) {
    const w = isObj(w0) && isObj(w0.enemies) ? { ...w0.enemies, boss: w0.boss, event: w0.event } : w0
    if (!isObj(w)) { warn('waves[' + i + ']: skipped'); continue }
    const counts = {}
    for (const [k, v] of Object.entries(w)) {
      if (k === 'boss' || k === 'event') continue
      const id = idOf(k)
      if (!own(enemies, id)) { warn('waves[' + i + '].' + k.slice(0, 20) + ': no such enemy'); continue }
      const n = Math.round(num(v, 0, 0, 80))
      if (n > 0) counts[id] = n
    }
    const event = w.event === undefined ? null : EVENTS.includes(w.event) ? w.event : (warn('waves[' + i + '].event: ambush, elite or brute'), null)
    if (Object.keys(counts).length || w.boss) out.push(event ? { counts, boss: !!w.boss, event } : { counts, boss: !!w.boss })
  }
  if (!out.length) return defaultWaves(enemies, goal)
  if (goal === 'waves' && !out.some((w) => w.boss)) out[out.length - 1].boss = true
  // Босс только в последней волне: волны после неё не нужны.
  const b = out.findIndex((w) => w.boss)
  if (b < 0) return out
  if (b < out.length - 1) warn('waves: the boss wave ends the level, later waves dropped')
  if (!out[b].counts[ids[0]] && !Object.keys(out[b].counts).length) out[b].counts[ids[0]] = 6
  return out.slice(0, b + 1)
}
// Волны по ролям врагов темы: новые роли входят по одной; у defend больше стрелков и громила в конце.
function defaultWaves(enemies, goal) {
  const by = (role) => Object.values(enemies).find((e) => e.role === role)
  const first = Object.values(enemies)[0].id, has = (role, n) => (by(role) ? { [by(role).id]: n } : {})
  if (goal === 'defend') return [
    { counts: { [first]: 12, ...has('shooter', 3) }, boss: false },
    { counts: { [first]: 14, ...has('shooter', 4), ...has('runner', 2) }, boss: false, event: 'ambush' },
    { counts: { [first]: 16, ...has('shooter', 5), ...has('bomber', 3) }, boss: false, event: 'elite' },
    { counts: { [first]: 18, ...has('shooter', 5), ...has('runner', 3), ...has('tank', 1) }, boss: false, event: 'brute' },
  ]
  const plan = [
    { [first]: 16 },
    { [first]: 20, ...has('runner', 4) },
    { [first]: 22, ...has('shooter', 5), ...has('bomber', 3) },
    { [first]: 26, ...has('runner', 4), ...has('shooter', 4), ...has('bomber', 4), ...has('tank', 2) },
  ]
  return [...plan.map((counts, i) => (i === 2 ? { counts, boss: false, event: 'ambush' } : { counts, boss: false })), { counts: { [first]: 8, ...has('runner', 2), ...has('shooter', 2) }, boss: true }]
}
// Смесь врагов для целей без волн (survive, escort, exit): { id: вес }; без своей смеси роли по цели.
function cleanMix(raw, enemies, goal, warn) {
  const mix = {}, es = Object.values(enemies)
  if (isObj(raw)) {
    for (const [k, v] of Object.entries(raw)) { const id = idOf(k); if (!own(enemies, id)) { warn('mix.' + k.slice(0, 20) + ': no such enemy'); continue } const n = num(v, 0, 0, 100); if (n > 0) mix[id] = n }
  } else if (raw !== undefined) warn('mix: { enemy id: weight } expected')
  if (Object.keys(mix).length) return mix
  const W = GOAL_MIX[goal] || GOAL_MIX.waves
  for (const e of es) { const w = W[ROLES.indexOf(e.role)] / es.filter((o) => o.role === e.role).length; if (w > 0) mix[e.id] = Math.round(w * 100) / 100 }
  if (!Object.keys(mix).length) mix[es[0].id] = 1
  return mix
}
// Цель уровня: строка ('survive') или { type, name, hp, time, zones, item, speed, look, model }.
function cleanGoal(raw, era, lang, warn) {
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('objective: a type or { type, ... } expected')
  let type = String(r.type || 'waves').toLowerCase()
  type = own(GOAL_ALIAS, type) || type
  if (!GOALS.includes(type)) { warn('objective.type: ' + GOALS.join(' ')); type = 'waves' }
  const nm = GOAL_NAMES[era][lang], g = { type }
  if (type === 'survive') g.time = Math.round(num(r.time, 120, 45, 300))
  if (type === 'defend' || type === 'escort') {
    g.name = cleanText(r.name, 24) || nm[type === 'defend' ? 0 : 1]
    g.hp = Math.round(num(r.hp, 600, 100, 5000))
    g.model = cleanModel(r.model, warn, 'objective.model')
    if (type === 'escort') { g.speed = num(r.speed, 1.2, 0.6, 3); g.look = r.look !== undefined ? cleanLook(r.look, warn, 'objective.look') : null }
  }
  if (type === 'exit') {
    g.zones = Math.round(num(r.zones, 3, 2, 4))
    g.item = r.item === 'lever' ? 'lever' : (r.item !== undefined && r.item !== 'key' && warn('objective.item: key or lever'), 'key')
    g.name = cleanText(r.name, 24) || nm[g.item === 'lever' ? 3 : 2]
  }
  return g
}
// Босс темы: вид, числа, приёмы (moves); боссы подряд получают свои наборы приёмов по порядку.
function cleanBoss(br, where, def, enemies, kit, warn) {
  const moves = Array.isArray(br.moves) ? br.moves.filter((m) => MOVES.includes(m) || (warn(where + '.moves: ' + MOVES.join(' ')), false)) : []
  if (br.moves !== undefined && !Array.isArray(br.moves)) warn(where + '.moves: a list expected')
  return {
    name: cleanText(br.name, 28) || def.name, look: orDefault(cleanLook(br.look || {}, warn, where + '.look'), def.look), model: cleanModel(br.model, warn, where + '.model') || (br.look ? null : def.model || null), blood: color(br.blood),
    hp: num(br.hp, def.hp, 100, 20000), speed: num(br.speed, BOSS_STATS.speed, 1, 7), damage: num(br.damage, BOSS_STATS.damage, 1, 100), size: num(br.size, def.size, 1.2, 4),
    shot: SHOT_LOOKS.includes(br.shot) ? br.shot : kit.shot, minion: own(enemies, idOf(br.minion)) ? idOf(br.minion) : Object.keys(enemies)[0], moves: [...new Set(moves)].length ? [...new Set(moves)] : def.moves,
  }
}
// Время для надписей: 95 -> «1:35».
export const clock = (s) => { const v = Math.max(0, Math.ceil(s)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') }
// Строка цели на языке игры: заставка, верх экрана и итог.
export function goalLine(T) {
  const g = T.objective, X = T.texts
  return g.type === 'survive' ? X.timeLeft.replace('{t}', clock(g.time)) : g.type === 'defend' ? X.defend.replace('{name}', g.name) : g.type === 'escort' ? X.escort.replace('{name}', g.name)
    : g.type === 'exit' ? X.find.replace('{name}', g.name) : g.type === 'bossrush' ? X.bossOf.replace('{n}', 1).replace('{m}', T.bosses.length) : X.intro
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = STYLES_REAL.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'modern')
  const era = ERA[setting], kit = ERA_KIT[era], names = NAMES[era][lang]
  // Город с машинами: цель и раздел city разбирает cleanCity ниже, враги по умолчанию свои и с полицией.
  const CM = cityMode(raw)
  const objective = CM ? { type: 'city' } : cleanGoal(raw.objective, era, lang, warn)
  const hr = isObj(raw.hero) ? raw.hero : {}
  const hero = {
    name: cleanText(hr.name, 24) || names[0],
    look: orDefault(cleanLook(hr.look || hr, warn, 'hero'), kit.hero),
    model: cleanModel(hr.model, warn, 'hero.model'),
    hp: num(hr.hp, 100, 30, 500), speed: num(hr.speed, 6.2, 3, 10),
  }
  let weapons = (Array.isArray(raw.weapons) ? raw.weapons : kit.guns).slice(0, 3).map((g, i) => cleanGun(g, era, i, warn, lang)).filter(Boolean)
  if (Array.isArray(raw.weapons) && raw.weapons.length && !weapons.length) warn('weapons: no ranged weapon, melee only')
  weapons = weapons.map((g, i) => ({ ...g, id: 'g' + i, from: i === 0 ? 1 : Math.max(2, g.from) }))
  // Клинок из списка оружия переезжает в ближний бой.
  const bladeIn = Array.isArray(raw.weapons) ? raw.weapons.find((g) => { const t = String((isObj(g) ? g.type || g.kind : g) || '').toLowerCase(); return own(BLADES, t) || own(BLADE_ALIAS, t) }) : null
  const melee = cleanBlade(raw.melee !== undefined ? raw.melee : bladeIn || kit.melee, era, warn, lang)
  if (!weapons.length && !melee) weapons.push(cleanGun(kit.guns[0], era, 0, warn, lang))
  if (!hr.look?.weapon && !hr.weapon) hero.look.weapon = weapons[0] ? weapons[0].held : melee && melee.held ? melee.held : undefined

  const enemies = {}
  const list = Array.isArray(raw.enemies) && raw.enemies.length ? raw.enemies.slice(0, 6) : CM ? cityFoes(names, kit.looks) : ROLES.map((role, i) => ({ id: role, role, name: names[i + 1], look: kit.looks[i] }))
  if (raw.enemies !== undefined && !(Array.isArray(raw.enemies) && raw.enemies.length)) warn('enemies: a list is expected, default enemies used')
  list.forEach((e, i) => {
    if (!isObj(e)) return warn('enemies[' + i + ']: skipped')
    const role = ROLES.includes(e.role) ? e.role : (warn('enemies[' + i + '].role: melee runner shooter bomber tank'), 'melee')
    let id = idOf(e.id || e.name) || role + i
    if (RESERVED_ID.has(id)) id += '_' + i
    if (own(enemies, id)) id += i
    const st = ROLE_STATS[role]
    enemies[id] = {
      id, role, name: cleanText(e.name, 24) || names[1 + ROLES.indexOf(role)],
      look: cleanLook(e.look || {}, warn, 'enemies[' + i + '].look'), model: cleanModel(e.model, warn, 'enemies[' + i + '].model'),
      hp: num(e.hp, st.hp, 1, 2000), speed: num(e.speed, st.speed, 0.8, 9), damage: num(e.damage, st.damage, 1, 80), size: num(e.size, st.size || 1, 0.5, 2.5),
      shot: SHOT_LOOKS.includes(e.shot) ? e.shot : kit.shot, blood: color(e.blood) || undefined,
    }
    if (!Object.keys(enemies[id].look).length && !enemies[id].model) enemies[id].look = { ...kit.looks[ROLES.indexOf(role)] }
  })
  if (!Object.keys(enemies).length) enemies.melee = { id: 'melee', role: 'melee', name: names[1], look: { ...kit.looks[0] }, model: null, ...pickStats(ROLE_STATS.melee), size: 1, shot: kit.shot }
  if (CM) addPolice(enemies, CITY_TEXTS[lang], kit.shot)
  const br = isObj(raw.boss) ? raw.boss : {}
  const rush = objective.type === 'bossrush'
  const fin = { name: names[6], look: kit.boss, model: null, size: BOSS_STATS.size, hp: BOSS_STATS.hp }
  let bosses
  if (rush) {
    // Боссы подряд: свои из темы (2-3) или крупные громила и стрелок темы перед её боссом.
    const es = Object.values(enemies), of = (role, i) => es.find((e) => e.role === role) || es[i % es.length]
    const pre = [of('tank', 0), of('shooter', 1)].map((e, i) => ({ name: e.name, look: Object.keys(e.look).length ? e.look : kit.looks[4 - i * 2], model: e.model, size: 2, hp: 700 + 200 * i, moves: RUSH_MOVES[i] }))
    let list = Array.isArray(raw.bosses) ? raw.bosses.slice(0, 3) : []
    if (raw.bosses !== undefined && list.length < 2) warn('bosses: a list of 2 or 3 bosses expected')
    if (!list.length) list = [{}, {}, br]
    while (list.length < 2) list.unshift({})
    bosses = list.map((b, i) => cleanBoss(isObj(b) ? b : {}, 'bosses[' + i + ']', i === list.length - 1 ? { ...fin, moves: RUSH_MOVES[2] } : pre[i], enemies, kit, warn))
  } else {
    if (raw.bosses !== undefined) warn('bosses: only for objective bossrush, boss used')
    bosses = [cleanBoss(br, 'boss', { ...fin, moves: CLASSIC_MOVES }, enemies, kit, warn)]
  }
  const boss = bosses[bosses.length - 1]
  const waves = cleanWaves(raw.waves, enemies, warn, objective.type)
  const mix = cleanMix(raw.mix, enemies, objective.type, warn)

  const tx = isObj(raw.texts) ? raw.texts : {}
  const texts = { ...TEXTS[lang] }
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 140) || texts[k]
  const pk = isObj(raw.pickups) ? raw.pickups : {}
  texts.heal = cleanText(pk.heal, 24) || texts.heal
  texts.ammo = cleanText(pk.ammo, 24) || texts.ammo
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music)
  // Звук события: путь, список вариантов или таблица по типу оружия у shot (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, CM ? SOUND_KEYS.concat(CITY_SOUND_KEYS) : SOUND_KEYS, warn, { shot: Object.keys(GUNS) })
  const b = isObj(raw.balance) ? raw.balance : {}
  const balance = {
    enemyHp: num(b.enemyHp, 1, 0.3, 3), enemyDamage: num(b.enemyDamage, 1, 0.3, 3), enemySpeed: num(b.enemySpeed, 1, 0.6, 1.6), count: num(b.count, 1, 0.3, 2.5),
    alive: Math.round(num(b.alive, 22, 6, 30)), bossHp: num(b.bossHp, 1, 0.3, 3), drops: num(b.drops, 1, 0, 3), rest: num(b.rest, 6, 2, 20),
  }
  // Арена: строка вида ('streets') или { kind, size, covers, barrels }; без вида по цели.
  const ar = typeof raw.arena === 'string' ? { kind: raw.arena } : isObj(raw.arena) ? raw.arena : {}
  if (raw.arena !== undefined && typeof raw.arena !== 'string' && !isObj(raw.arena)) warn('arena: a kind or { kind, size } expected')
  let kind = String(ar.kind || '').toLowerCase()
  kind = own(ARENA_ALIAS, kind) || kind
  if (!ARENAS.includes(kind)) { if (ar.kind !== undefined) warn('arena.kind: ' + ARENAS.join(' ')); kind = GOAL_ARENA[objective.type] }
  const size = own({ small: [13, 9], medium: [17, 12], large: [21, 15] }, ar.size) || [17, 12]
  const arena = { kind, w: size[0], d: size[1], covers: Math.round(num(ar.covers, 4, 0, 8)), barrels: Math.round(num(ar.barrels, 4, 0, 8)) }
  const theme = {
    title: cleanText(raw.title, 60, true) || { ru: 'Последний рубеж', en: 'Last Stand', pt: 'Última Defesa' }[lang],
    subtitle: cleanText(raw.subtitle, 90), lang, style, setting, era, objective, hero, weapons, melee, enemies, boss, bosses, waves, mix, texts, music, sounds, balance, arena,
    seed: Math.round(num(raw.seed, 7, 1, 1e6)),
    camera: cleanCamera(raw.camera, CM ? CAMERAS.concat('behind') : CAMERAS, 'three4', warn),
    // humans: false — враги и герой прежними фигурами и моделями (по умолчанию на аренах кодом, genre-beasts.js castMode)
    ...(raw.humans === false || raw.humans === 'off' ? { humans: false } : {}),
    // Кровь на зомби кодом только по просьбе игрока (Дима 01.12 вечером): gore: true; без поля поля в теме нет.
    ...(raw.gore === true ? { gore: true } : {}),
    ...(style === 'real' ? { time: realTimeOf(raw, setting, music, warn) } : {}),
  }
  // Заставка цели без своего intro: строка цели (у волн прежняя «выстой против всех волн»).
  if (tx.intro === undefined && objective.type !== 'waves') texts.intro = goalLine(theme)
  if (CM) {
    const cc = cleanCity(raw, { lang, setting, enemies, text: cleanText, warn, texts: tx, camera: theme.camera }), [cw, cd] = citySize(cc.city.nx, cc.city.nz)
    Object.assign(theme, { city: cc.city, objective: cc.objective, arena: { kind: 'city', w: cw, d: cd, covers: 0, barrels: 0 } })
    Object.assign(texts, cc.texts, { keys: texts.keys.concat(cc.texts.keys), touch: texts.touch.concat(cc.texts.touch), intro: tx.intro !== undefined ? texts.intro : cc.texts.intro })
    if (raw.online) warn('online: not in arena city')
    // Город построен под камеру с юга (фасады, вывески и высота домов): изометрию заменяет вид в три четверти.
    if (theme.camera === 'iso') { theme.camera = 'three4'; warn('camera: iso is not for arena city, use three4 or top') }
    return { theme, warnings }
  }
  // Сеть (по желанию): { max: 2..4 } игроков в комнате, совместная игра (genre-topdown-net.js). Без поля игра
  // одиночная, как раньше, и поля в теме нет.
  const on = cleanOnline(raw.online, warn)
  if (on) theme.online = on
  return { theme, warnings }
}
export const ONLINE_MAX = 4
function cleanOnline(raw, warn) {
  if (raw === undefined || raw === null || raw === false) return null
  const o = raw === true ? {} : typeof raw === 'number' ? { max: raw } : isObj(raw) ? raw : null
  if (!o) { warn('online: { max: 2-' + ONLINE_MAX + ' } expected'); return null }
  if (o.max !== undefined && !(typeof o.max === 'number' && o.max >= 2 && o.max <= ONLINE_MAX)) warn('online.max: 2-' + ONLINE_MAX)
  return { max: Math.round(num(o.max, ONLINE_MAX, 2, ONLINE_MAX)) }
}
const pickStats = (s) => ({ hp: s.hp, speed: s.speed, damage: s.damage })
// Свой вид темы целиком или вид эпохи, если тема его не дала (смешивать нельзя: плащ рыцаря у крестьянина).
const orDefault = (look, def) => (Object.keys(look).length ? look : { ...def })

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Волны темы -> M.waves: группы [секунда, вид, сколько]; рядовые тремя частями, особые двумя; волна босса
// держится (hold), её группы повторяются, пока босс жив. Боссы подряд: волна на босса с его подмогой,
// держится только последняя.
export function waveList(T) {
  if (T.objective.type === 'bossrush') return T.bosses.map((b, i, a) => ({ name: 'B' + (i + 1), groups: [[1, b.minion, 3 + i], [14, b.minion, 3]], boss: { at: 2.5, hp: 1, size: 1, kind: 'boss' }, hold: i === a.length - 1, loop: 18 }))
  const k = T.balance.count
  return T.waves.map((w, i) => {
    const groups = []
    for (const [id, n0] of Object.entries(w.counts)) {
      const n = Math.max(1, Math.round(n0 * (w.boss ? 1 : k))), grunt = T.enemies[id].role === 'melee'
      const parts = grunt ? [[0, 0.5], [6, 0.3], [12, 0.2]] : [[4, 0.5], [12, 0.5]]
      let left = n
      parts.forEach(([t, f], j) => { const c = j === parts.length - 1 ? left : Math.min(left, Math.ceil(n * f)); left -= c; if (c > 0) groups.push([t, id, c]) })
    }
    const out = { name: String(i + 1), groups }
    if (w.boss) Object.assign(out, { boss: { at: 3, hp: 1, size: 1, kind: 'boss' }, hold: true, loop: 18 })
    return out
  })
}
