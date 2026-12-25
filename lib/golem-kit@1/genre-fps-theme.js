/*
 * genre-fps-theme.js: тема движка «шутер от первого лица» (genre-fps.js).
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, время суток и погода, цель уровня
 * (objective), уровень (level: форма, размер, крыша, укрытия, бочки, двери или свой план строками), герой, оружие,
 * враги и их смесь (mix), босс, тексты, музыка, звуки, баланс. normalizeTheme(raw) никогда не бросает: битое и
 * пустое заменяет значениями по умолчанию эпохи сеттинга и цели и пишет замечания (warnings). checkTheme(raw) то
 * же для тестов и проверки агента. parseMap(rows) разбирает план уровня строками.
 * Без three и DOM: тесты гоняют на голом node (tests/golemGenreFps.test.mjs). Вид персонажей, текст без тире и
 * свой вид из деталей берём у вида сверху (genre-topdown-theme.js, genre-topdown-hooks.js): правила одни.
 */
import { cleanLook, cleanText, STYLES, SETTINGS, MOODS, ERA } from './genre-topdown-theme.js'
import { cleanModel } from './genre-topdown-hooks.js'
import { cleanSounds } from './genre-sounds.js'
import { weaponName } from './genre-weapon-names.js'
import { SIGHT_NAMES } from './genre-guns.js'
import { tacOf, TAC_MAX_GUNS } from './genre-fps-tac-theme.js'

export { cleanText, cleanModel, STYLES, SETTINGS, MOODS }
// Стили шутера: стили набора и реализм (look3d-real.js: PBR, ночь с туманом и луной, лампы, зерно; по мотивам Lumina Zombies).
export const FPS_STYLES = [...STYLES, 'real']
export const LANGS = ['ru', 'en', 'pt']
// Цели: зачистить уровень, продержаться N секунд, ключ и выход, защитить объект от волн, победить босса.
export const GOALS = ['clear', 'survive', 'exit', 'defend', 'boss']
// Командные цели (genre-fps-team.js, общие модули team-*.js): командный бой до очков, удержание трёх точек, штурм базы.
// Свой список: одиночные цели и их проверки прежние.
export const TEAM_GOALS = ['tdm', 'domination', 'capture']
export const isTeamGoal = (type) => TEAM_GOALS.includes(type)
// Союзники героя: до 5; цвета сторон по умолчанию (свои синие, чужие красные, как в team-feed-hud.js).
export const MAX_ALLIES = 5
export const TEAM_COLORS = { us: '#4aa3ff', them: '#ff5a4a' }
// Форма уровня: комнаты с коридорами, один большой зал, кварталы города, лабиринт коридоров, пещеры.
export const LAYOUTS = ['rooms', 'arena', 'streets', 'maze', 'caves']
export const SIZES = ['small', 'medium', 'large']
export const TIMES = ['day', 'dawn', 'dusk', 'night']
export const WEATHERS = ['clear', 'rain', 'snow', 'fog', 'dust', 'storm']
export const ROLES = ['melee', 'shooter', 'runner', 'tank', 'bomber']
export const SHOT_LOOKS = ['bullet', 'arrow', 'orb', 'spit', 'fire']
// Приёмы босса: удар по земле (прыжок спасает), низкое кольцо снарядов (перепрыгнуть), таран, подмога, дождь меток.
export const MOVES = ['slam', 'volley', 'charge', 'summon', 'rain']
const GOAL_ALIAS = { kill: 'clear', purge: 'clear', sweep: 'clear', clean: 'clear', hold: 'survive', timer: 'survive', protect: 'defend', guard: 'defend', waves: 'defend', escape: 'exit', key: 'exit', reach: 'exit', bossfight: 'boss', bosses: 'boss' }
const LAYOUT_ALIAS = { room: 'rooms', station: 'rooms', bunker: 'rooms', base: 'rooms', mall: 'rooms', house: 'rooms', hall: 'arena', open: 'arena', field: 'arena', square: 'arena', city: 'streets', town: 'streets', street: 'streets', dungeon: 'maze', corridors: 'maze', labyrinth: 'maze', cave: 'caves', mine: 'caves', jungle: 'caves', grotto: 'caves' }
const GOAL_LAYOUT = { clear: 'rooms', survive: 'arena', exit: 'rooms', defend: 'arena', boss: 'rooms', tdm: 'arena', domination: 'arena', capture: 'arena' }
const ROOFED = { rooms: true, maze: true, caves: true, arena: false, streets: false }

// Оружие. view: вид от первого лица L.juice.gun (pistol rifle shotgun laser bow), own: своя модель поверх него
// (sniper crossbow staff), held: оружие в руке персонажа. Поверх этих деталей вид ставит модель ствола библиотеки
// по типу, названию и эпохе (genre-guns.js); детали остаются запасом. Числа: урон, выстрелов в секунду, обойма, запас
// (Infinity бесконечный), перезарядка, each (по патрону), разброс (рад), дробин, дальность, множитель в голову,
// пробитие, отдача камеры (рад), blast: радиус взрыва в точке попадания.
export const GUNS = {
  pistol: { view: 'pistol', held: 'pistol', dmg: 26, rate: 3.2, mag: 12, reserve: Infinity, reload: 1, spread: 0.012, pellets: 1, range: 60, head: 2, pierce: 0, kick: 0.018, blast: 0 },
  rifle: { view: 'rifle', held: 'rifle', dmg: 17, rate: 9, mag: 30, reserve: 150, reload: 1.5, spread: 0.022, pellets: 1, range: 70, head: 1.8, pierce: 0, kick: 0.012, blast: 0 },
  shotgun: { view: 'shotgun', held: 'rifle', dmg: 13, rate: 1.25, mag: 6, reserve: 36, reload: 2.1, each: 0.32, spread: 0.075, pellets: 8, range: 26, head: 1.5, pierce: 0, kick: 0.05, blast: 0 },
  sniper: { view: 'rifle', own: 'sniper', held: 'rifle', dmg: 95, rate: 0.9, mag: 5, reserve: 30, reload: 2, spread: 0.002, pellets: 1, range: 120, head: 2.5, pierce: 1, kick: 0.06, blast: 0 },
  plasma: { view: 'laser', held: 'blaster', dmg: 17, rate: 7.5, mag: 40, reserve: Infinity, reload: 1.6, spread: 0.018, pellets: 1, range: 60, head: 1.6, pierce: 0, kick: 0.01, blast: 0.9 },
  bow: { view: 'bow', held: 'bow', dmg: 48, rate: 1.6, mag: 1, reserve: Infinity, reload: 0.35, spread: 0.004, pellets: 1, range: 70, head: 2.5, pierce: 0, kick: 0.01, blast: 0 },
  crossbow: { view: 'bow', own: 'crossbow', held: 'crossbow', dmg: 75, rate: 1, mag: 1, reserve: 40, reload: 0.85, spread: 0.002, pellets: 1, range: 80, head: 2.5, pierce: 1, kick: 0.03, blast: 0 },
  magic: { view: 'laser', own: 'staff', held: 'staff', dmg: 38, rate: 2.2, mag: 12, reserve: Infinity, reload: 1.3, spread: 0.008, pellets: 1, range: 55, head: 1.5, pierce: 0, kick: 0.02, blast: 2.2 },
}
export const GUN_ALIAS = { revolver: 'pistol', handgun: 'pistol', smg: 'rifle', automat: 'rifle', ak: 'rifle', machinegun: 'rifle', minigun: 'rifle', assault: 'rifle', carbine: 'rifle', shotgun: 'shotgun', sawnoff: 'shotgun', scatter: 'shotgun', railgun: 'sniper', marksman: 'sniper', musket: 'sniper', blaster: 'plasma', laser: 'plasma', energy: 'plasma', longbow: 'bow', arrow: 'bow', bolt: 'crossbow', harpoon: 'crossbow', speargun: 'crossbow', staff: 'magic', wand: 'magic', spell: 'magic', fireball: 'magic' }
// Самое большее оружия в теме и этапов, на которых его выдают (from: 1 сразу, 2-4 по ходу уровня).
export const MAX_GUNS = 4

// Роли врагов: здоровье, скорость (м/с), урон, рост (доля 1.75 м), очки и числа поведения (genre-fps-sim.js).
export const ROLE_STATS = {
  melee: { hp: 60, speed: 3.6, damage: 9, size: 1, score: 10, reach: 1.7, windup: 0.5, rest: 0.8 },
  shooter: { hp: 50, speed: 3, damage: 6, size: 1, score: 20, every: 2.4, windup: 0.6, burst: 2, keep: 11 },
  runner: { hp: 45, speed: 5.2, damage: 12, size: 0.92, score: 20, charge: 11, windup: 0.55, reach: 1.5 },
  tank: { hp: 240, speed: 2.2, damage: 16, size: 1.3, score: 50, reach: 2.6, windup: 0.75, every: 3.4 },
  bomber: { hp: 35, speed: 4.2, damage: 26, size: 0.95, score: 15, fuse: 0.9, blast: 3 },
}
export const BOSS_STATS = { hp: 1500, speed: 2.8, damage: 18, size: 2.1, score: 600 }
const CLASSIC_MOVES = ['volley', 'slam', 'summon', 'charge', 'rain']

// Тексты по умолчанию; {n} {m} {t} {name} подставляет движок.
export const TEXTS = {
  ru: {
    hp: 'Здоровье', armor: 'Броня', ammo: 'Патроны', kills: 'Враги', score: 'Очки', left: 'Врагов осталось: {n}', timeLeft: 'Продержись {t}', defend: 'Защити: {name}', find: 'Найди: {name}', toExit: 'Беги к выходу',
    boss: 'Босс', bossDown: 'Босс повержен', phase: 'Он в ярости', wave: 'Волна {n} из {m}', cleared: 'Волна отбита', win: 'Победа', lose: 'Поражение', intro: 'Зачисти уровень', heal: 'Аптечка', ammoPick: 'Патроны',
    armorPick: 'Броня', newGun: 'Новое оружие', reload: 'Перезарядка', locked: 'Заперто. Найди: {name}', opened: 'Дверь открыта', got: 'Есть: {name}', headshot: 'В голову!', objLost: 'Потеряно: {name}', rush: 'Последний натиск',
    killBoss: 'Победи босса', lair: 'Логово босса', alert: 'Тебя заметили', nadePick: 'Граната', nadeKey: 'G: граната', nadeTouch: 'Кнопка с гранатой: бросок',
    double: 'Двойное', triple: 'Тройное', multi: 'Подряд: {n}', streak: 'Серия {n}', back: 'Вернёшься через {n}', draw: 'Ничья', overtime: 'Овертайм',
    us: 'Синие', them: 'Красные', tdm: 'Команда до {n} очков', domination: 'Держи точки, до {n} очков', capture: 'Захвати: {name}', hold: 'Не дай захватить: {name}',
    taken: 'Точка {name} наша', lostPoint: 'Потеряна точка {name}', capturing: 'Берут точку {name}', allyDown: 'Потерян: {name}', fight: 'В бой!', tab: 'Tab: таблица',
    cols: ['Боец', 'Уб', 'См', 'Пом', 'Урон', 'Очки'], allies: ['Альфа', 'Браво', 'Чарли', 'Дельта', 'Эхо'],
    keys: ['Мышь: обзор (щелчок захватывает)', 'Левая кнопка мыши: огонь, правая: прицел, R: перезарядка', 'WASD: ходьба, Shift: бег', 'Пробел: прыжок, C: присесть, Q: оружие'],
    touch: ['Левый стик: ходьба', 'Правая половина: обзор', 'Прицел на враге: огонь сам', 'Кнопка с кругом: прицел'],
  },
  en: {
    hp: 'Health', armor: 'Armor', ammo: 'Ammo', kills: 'Kills', score: 'Score', left: 'Enemies left: {n}', timeLeft: 'Survive {t}', defend: 'Defend: {name}', find: 'Find: {name}', toExit: 'Run to the exit',
    boss: 'Boss', bossDown: 'Boss down', phase: 'It is enraged', wave: 'Wave {n} of {m}', cleared: 'Wave cleared', win: 'Victory', lose: 'Defeat', intro: 'Clear the level', heal: 'Medkit', ammoPick: 'Ammo',
    armorPick: 'Armor', newGun: 'New weapon', reload: 'Reloading', locked: 'Locked. Find: {name}', opened: 'The door is open', got: 'Got: {name}', headshot: 'Headshot!', objLost: 'Lost: {name}', rush: 'Final onslaught',
    killBoss: 'Defeat the boss', lair: 'Boss lair', alert: 'You are spotted', nadePick: 'Grenade', nadeKey: 'G: grenade', nadeTouch: 'Grenade button: throw',
    double: 'Double', triple: 'Triple', multi: 'Multi {n}', streak: 'Streak {n}', back: 'Back in {n}', draw: 'Draw', overtime: 'Overtime',
    us: 'Blue', them: 'Red', tdm: 'Team to {n} points', domination: 'Hold the points, to {n}', capture: 'Capture: {name}', hold: 'Hold: {name}',
    taken: 'Point {name} is ours', lostPoint: 'Point {name} lost', capturing: 'They take point {name}', allyDown: 'Down: {name}', fight: 'Fight!', tab: 'Tab: scoreboard',
    cols: ['Player', 'K', 'D', 'A', 'DMG', 'PTS'], allies: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo'],
    keys: ['Mouse: look (click to capture)', 'Left mouse: fire, right mouse: aim, R: reload', 'WASD: move, Shift: run', 'Space: jump, C: crouch, Q: weapon'],
    touch: ['Left stick: move', 'Right half: look', 'Crosshair on a foe: auto fire', 'Circle button: aim'],
  },
  pt: {
    hp: 'Vida', armor: 'Armadura', ammo: 'Munição', kills: 'Abates', score: 'Pontos', left: 'Inimigos restantes: {n}', timeLeft: 'Sobreviva {t}', defend: 'Defenda: {name}', find: 'Encontre: {name}', toExit: 'Corra para a saída',
    boss: 'Chefe', bossDown: 'Chefe derrotado', phase: 'Ele está furioso', wave: 'Onda {n} de {m}', cleared: 'Onda vencida', win: 'Vitória', lose: 'Derrota', intro: 'Limpe o nível', heal: 'Kit médico', ammoPick: 'Munição',
    armorPick: 'Armadura', newGun: 'Nova arma', reload: 'Recarregando', locked: 'Trancado. Encontre: {name}', opened: 'A porta abriu', got: 'Pegou: {name}', headshot: 'Na cabeça!', objLost: 'Perdido: {name}', rush: 'Investida final',
    killBoss: 'Derrote o chefe', lair: 'Covil do chefe', alert: 'Você foi visto', nadePick: 'Granada', nadeKey: 'G: granada', nadeTouch: 'Botão da granada: lançar',
    double: 'Duplo', triple: 'Triplo', multi: 'Seguidos: {n}', streak: 'Sequência {n}', back: 'Volta em {n}', draw: 'Empate', overtime: 'Prorrogação',
    us: 'Azuis', them: 'Vermelhos', tdm: 'Equipe até {n} pontos', domination: 'Segure os pontos, até {n}', capture: 'Capture: {name}', hold: 'Defenda: {name}',
    taken: 'Ponto {name} é nosso', lostPoint: 'Ponto {name} perdido', capturing: 'Tomam o ponto {name}', allyDown: 'Caiu: {name}', fight: 'Ao combate!', tab: 'Tab: placar',
    cols: ['Jogador', 'Ab', 'M', 'As', 'Dano', 'Pts'], allies: ['Alfa', 'Bravo', 'Charlie', 'Delta', 'Eco'],
    keys: ['Mouse: olhar (clique para capturar)', 'Botão esquerdo: atirar, direito: mirar, R: recarregar', 'WASD: andar, Shift: correr', 'Espaço: pular, C: agachar, Q: arma'],
    touch: ['Analógico esquerdo: andar', 'Metade direita: olhar', 'Mira no inimigo: tiro automático', 'Botão de círculo: mirar'],
  },
}
// Ключи текстов, которые тема может заменить своими.
const TEXT_KEYS = ['intro', 'win', 'lose', 'boss', 'bossDown', 'phase', 'cleared', 'heal', 'ammoPick', 'armorPick', 'newGun', 'headshot', 'opened', 'rush', 'lair', 'alert', 'toExit', 'double', 'triple', 'streak', 'back', 'draw', 'fight']
// Звуки темы: событие игры -> файл из библиотеки записей assets/sfx/<slug>.mp3.
export const SOUND_KEYS = ['shot', 'hit', 'headshot', 'kill', 'hurt', 'pickup', 'reload', 'explode', 'door', 'boss', 'enemyShot', 'jump', 'win', 'lose']

// Имена по эпохе на языке игры: герой, роли (melee shooter runner tank bomber), босс; ключ и объект защиты.
const NAMES = {
  old: { ru: ['Страж', 'Налётчик', 'Лучник', 'Берсерк', 'Громила', 'Поджигатель', 'Чёрный рыцарь'], en: ['Warden', 'Raider', 'Archer', 'Berserker', 'Brute', 'Firebrand', 'Black Knight'], pt: ['Guardião', 'Saqueador', 'Arqueiro', 'Berserker', 'Brutamontes', 'Incendiário', 'Cavaleiro Negro'] },
  now: { ru: ['Боец', 'Бандит', 'Стрелок', 'Псих', 'Громила', 'Подрывник', 'Главарь'], en: ['Ranger', 'Thug', 'Gunman', 'Maniac', 'Brute', 'Bomber', 'Kingpin'], pt: ['Patrulheiro', 'Bandido', 'Atirador', 'Maníaco', 'Brutamontes', 'Homem-bomba', 'Chefão'] },
  future: { ru: ['Пилот', 'Дроид', 'Стрелок', 'Рывун', 'Тяжёлый дроид', 'Мина', 'Ядро'], en: ['Pilot', 'Droid', 'Gunner', 'Dasher', 'Heavy droid', 'Mine', 'The Core'], pt: ['Piloto', 'Droide', 'Artilheiro', 'Investidor', 'Droide pesado', 'Mina', 'O Núcleo'] },
  deep: { ru: ['Ныряльщик', 'Краб', 'Медуза', 'Акула', 'Черепаха', 'Ёж', 'Кракен'], en: ['Diver', 'Crab', 'Jelly', 'Shark', 'Turtle', 'Urchin', 'The Kraken'], pt: ['Mergulhador', 'Caranguejo', 'Água-viva', 'Tubarão', 'Tartaruga', 'Ouriço', 'O Kraken'] },
}
const GOAL_NAMES = {
  old: { ru: ['Ключ', 'Знамя'], en: ['Key', 'Banner'], pt: ['Chave', 'Estandarte'] },
  now: { ru: ['Ключ-карта', 'Генератор'], en: ['Keycard', 'Generator'], pt: ['Cartão', 'Gerador'] },
  future: { ru: ['Ключ-карта', 'Реактор'], en: ['Keycard', 'Reactor'], pt: ['Cartão', 'Reator'] },
  deep: { ru: ['Ключ', 'Жемчужина'], en: ['Key', 'The Pearl'], pt: ['Chave', 'A Pérola'] },
}
// Набор эпохи: оружие, выстрел врагов, музыка, вид ролей (melee shooter runner tank bomber) и босса.
const ERA_KIT = {
  old: { guns: ['crossbow', 'bow'], shot: 'arrow', music: 'medieval',
    looks: [{ kind: 'human', color: '#7a5236', helmet: 'hood', weapon: 'sword', angry: true }, { kind: 'human', color: '#4f6b35', helmet: 'hood', weapon: 'bow' }, { kind: 'human', build: 'strong', color: '#8c2f2f', helmet: 'horned', weapon: 'axe', angry: true }, { kind: 'armored', build: 'heavy', color: '#5a3b6e', weapon: 'axe' }, { kind: 'human', build: 'heavy', color: '#b8452a', hairStyle: 'bald', angry: true }],
    boss: { kind: 'armored', build: 'heavy', color: '#2a2a33', helmet: 'horned', weapon: 'axe', cape: '#5a0f1a', angry: true } },
  now: { guns: ['pistol', 'shotgun', 'rifle'], shot: 'bullet', music: 'hyper',
    looks: [{ kind: 'human', color: '#6b5a4a', hairStyle: 'spiky', angry: true }, { kind: 'human', color: '#3d4a5c', helmet: 'cap', weapon: 'pistol' }, { kind: 'human', build: 'slim', color: '#a33a3a', hairStyle: 'bald', angry: true }, { kind: 'human', build: 'heavy', color: '#2f3340', hairStyle: 'bald', beard: true, angry: true }, { kind: 'human', build: 'heavy', color: '#c9802f', angry: true }],
    boss: { kind: 'human', build: 'heavy', color: '#2b2b33', hairStyle: 'bald', beard: true, weapon: 'rifle', angry: true } },
  future: { guns: ['plasma', 'shotgun', 'sniper'], shot: 'orb', music: 'space',
    looks: [{ kind: 'robot', color: '#8a93a8' }, { kind: 'robot', color: '#5a6fd8', weapon: 'blaster' }, { kind: 'robot', build: 'slim', color: '#d8554a' }, { kind: 'robot', build: 'heavy', color: '#4a4f5c' }, { kind: 'blob', color: '#ff8a2a' }],
    boss: { kind: 'robot', build: 'heavy', color: '#c43b5a', weapon: 'blaster', horns: true } },
  deep: { guns: ['crossbow', 'plasma'], shot: 'orb', music: 'adventure',
    looks: [{ kind: 'creature', color: '#e8644a', ears: 'none', angry: true }, { kind: 'blob', color: '#b45cf0' }, { kind: 'creature', color: '#6d7c90', ears: 'pointy', angry: true }, { kind: 'creature', build: 'heavy', color: '#4f8a4a', shape: 'round' }, { kind: 'blob', color: '#3a3f4f', horns: true }],
    boss: { kind: 'creature', color: '#7a2fd0', ears: 'none', horns: true, angry: true } },
}
// Фэнтези: магия первой (посох с бесконечной маной), потом лук и арбалет.
const SETTING_GUNS = { fantasy: ['magic', 'bow', 'crossbow'] }
const MAP_CHARS = '#.PcbDLKXOBhawremsutx123 '

const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const RESERVED_ID = new Set(['boss', 'constructor', '__proto__', 'prototype'])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const idOf = (v) => (typeof v === 'string' ? v.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) : '')
const orDefault = (look, def) => (Object.keys(look).length ? look : { ...def })
// Время для надписей: 95 -> «1:35».
export const clock = (s) => { const v = Math.max(0, Math.ceil(s)); return Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0') }

function cleanGun(raw, era, setting, i, warn, lang) {
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  if (!isObj(raw) && typeof raw !== 'string') warn('weapons[' + i + ']: a type or { type, name } expected')
  let type = String(r.type || r.kind || '').toLowerCase().replace(/[^a-z]/g, '')
  // ask: тип, как его написала тема (revolver, smg, sawnoff): по нему вид от первого лица подбирает модель ствола.
  const ask = type.slice(0, 20)
  type = own(GUN_ALIAS, type) || type
  const kit = SETTING_GUNS[setting] || ERA_KIT[era].guns
  if (!own(GUNS, type)) { warn('weapons[' + i + '].type: unknown "' + type.slice(0, 20) + '", ' + kit[0] + ' used'); type = kit[Math.min(i, kit.length - 1)] }
  const b = GUNS[type]
  return {
    id: 'g' + i, type, ask, name: cleanText(r.name, 24) || weaponName(ask, type, lang), view: b.view, own: b.own || '', held: b.held, from: Math.round(num(r.from, i === 0 ? 1 : i + 1, 1, 4)),
    dmg: num(r.damage, b.dmg, 1, 500), rate: num(r.rate, b.rate, 0.3, 20), mag: Math.round(num(r.mag, b.mag, 1, 200)), reserve: r.reserve === undefined ? b.reserve : Math.round(num(r.reserve, 60, 0, 999)),
    reload: num(r.reload, b.reload, 0.1, 5), each: b.each || 0, spread: b.spread, pellets: b.pellets, range: b.range, head: b.head, pierce: b.pierce, kick: b.kick, blast: b.blast,
    model: cleanModel(r.model, warn, 'weapons[' + i + '].model'),
    // прицел ствола в руке (genre-guns.js sightOf): без поля — по названию оружия и модели
    sight: cleanSight(r.sight, i, warn),
  }
}
function cleanSight(v, i, warn) {
  if (v === undefined || v === null || v === '') return ''
  const s = String(v).toLowerCase().trim()
  if (SIGHT_NAMES.includes(s)) return s
  warn('weapons[' + i + '].sight: unknown "' + s.slice(0, 20) + '", one of ' + SIGHT_NAMES.join(' ') + ' expected')
  return ''
}

// Цель: строка ('survive') или { type, time, name, hp, waves, item }.
function cleanGoal(raw, era, lang, warn) {
  const r = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('objective: a type or { type, ... } expected')
  let type = String(r.type || 'clear').toLowerCase()
  type = own(GOAL_ALIAS, type) || type
  if (!GOALS.includes(type) && !TEAM_GOALS.includes(type)) { warn('objective.type: ' + GOALS.concat(TEAM_GOALS).join(' ')); type = 'clear' }
  const nm = GOAL_NAMES[era][lang], g = { type }
  if (TEAM_GOALS.includes(type)) return teamGoal(r, g, nm, warn)
  if (type === 'survive') g.time = Math.round(num(r.time, 120, 45, 300))
  if (type === 'exit') g.name = cleanText(r.name, 24) || nm[0]
  if (type === 'defend') {
    g.name = cleanText(r.name, 24) || nm[1]
    g.hp = Math.round(num(r.hp, 800, 100, 5000))
    g.waves = Math.round(num(r.waves, 4, 2, 6))
    g.model = cleanModel(r.model, warn, 'objective.model')
  }
  return g
}

// Командная цель: size бойцов в стороне (2..6, со стороны героя он сам и союзники), очки и время матча, возвращение
// выбитых через respawn секунд или волнами (wave секунд, 0 — каждый сам). Штурм: time — сколько секунд один боец берёт
// круг базы; защитники по умолчанию волнами раз в 10 с, матч 5 минут.
function teamGoal(r, g, nm, warn) {
  g.size = Math.round(num(r.size, 4, 2, 6))
  if (g.type === 'tdm') { g.score = Math.round(num(r.score, 30, 20, 100)); g.time = Math.round(num(r.time, 300, 180, 600)) }
  if (g.type === 'domination') {
    if (r.points !== undefined && r.points !== 3) warn('objective.points: 3')
    g.points = 3; g.score = Math.round(num(r.score, 150, 100, 300)); g.time = Math.round(num(r.time, 300, 180, 600))
  }
  if (g.type === 'capture') { g.time = Math.round(num(r.time, 30, 20, 60)); g.name = cleanText(r.name, 24) || nm[1]; g.limit = 300 }
  g.respawn = Math.round(num(r.respawn, 5, 3, 15))
  g.wave = Math.round(num(r.wave, g.type === 'capture' ? 10 : 0, 0, 20))
  return g
}

// Союзники героя: число 0..5 или список { name, look, weapon, model } (до 5). Без поля: у командной цели size − 1, у
// прочих нет. Оружие союзника — тип оружия темы (по умолчанию первое оружие героя), вид по умолчанию — человек в цвете
// своей стороны с шлемом эпохи.
const ALLY_HELMET = { old: 'hood', now: 'cap', future: 'visor', deep: 'visor' }
const ALLY_HELD = { pistol: 'pistol', rifle: 'rifle', shotgun: 'rifle', sniper: 'rifle', plasma: 'blaster', bow: 'bow', crossbow: 'bow', magic: 'staff' }
function cleanAllies(raw, goal, era, texts, color0, weapons, warn) {
  let list = []
  if (raw === undefined || raw === null) list = Array(TEAM_GOALS.includes(goal.type) ? goal.size - 1 : 0).fill({})
  else if (typeof raw === 'number' && isFinite(raw)) list = Array(Math.round(num(raw, 0, 0, MAX_ALLIES))).fill({})
  else if (Array.isArray(raw)) { if (raw.length > MAX_ALLIES) warn('allies: up to ' + MAX_ALLIES); list = raw.slice(0, MAX_ALLIES).map((a) => (isObj(a) ? a : (warn('allies: { name, look, weapon } expected'), {}))) }
  else warn('allies: a number 0-5 or a list of { name, look, weapon }')
  return list.map((a, i) => {
    let w = String(a.weapon || '').toLowerCase().replace(/[^a-z]/g, '')
    w = own(GUN_ALIAS, w) || w
    if (a.weapon !== undefined && !own(GUNS, w)) warn('allies[' + i + '].weapon: ' + Object.keys(GUNS).join(' '))
    if (!own(GUNS, w)) w = (weapons.find((g) => g.type === 'rifle') || weapons[weapons.length - 1]).type
    const look = cleanLook(a.look || {}, warn, 'allies[' + i + '].look')
    return {
      id: 'ally' + i, role: 'shooter', name: cleanText(a.name, 24) || texts.allies[i % texts.allies.length], weapon: w,
      look: Object.keys(look).length ? look : { kind: 'human', color: color0, helmet: ALLY_HELMET[era], weapon: ALLY_HELD[w] },
      model: cleanModel(a.model, warn, 'allies[' + i + '].model'),
    }
  })
}
// Стороны: { us: { name, color }, them: { name, color } }; без поля — синие и красные на языке игры.
function cleanTeams(raw, texts, warn) {
  const r = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('teams: { us: { name, color }, them: { name, color } } expected')
  const side = (k) => { const o = isObj(r[k]) ? r[k] : {}; return { name: cleanText(o.name, 20) || texts[k], color: color(o.color) || TEAM_COLORS[k] } }
  return { us: side('us'), them: side('them') }
}

// Уровень: строка формы ('caves') или { layout, size, roof, crates, barrels, doors, pickups, ramps, map }.
function cleanLevel(raw, goal, warn) {
  const r = typeof raw === 'string' ? { layout: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('level: a layout or { layout, size, ... } expected')
  let layout = String(r.layout || r.kind || '').toLowerCase()
  layout = own(LAYOUT_ALIAS, layout) || layout
  if (!LAYOUTS.includes(layout)) { if (r.layout !== undefined || r.kind !== undefined) warn('level.layout: ' + LAYOUTS.join(' ')); layout = GOAL_LAYOUT[goal] }
  const size = SIZES.includes(r.size) ? r.size : (r.size !== undefined && warn('level.size: small, medium or large'), goal === 'survive' || goal === 'defend' ? 'small' : 'medium')
  const roof = layout === 'streets' ? false : typeof r.roof === 'boolean' ? r.roof : ROOFED[layout]
  if (r.roof !== undefined && typeof r.roof !== 'boolean') warn('level.roof: true or false')
  const L = {
    layout, size, roof, crates: num(r.crates, 0.5, 0, 1), barrels: num(r.barrels, 0.5, 0, 1), doors: r.doors === undefined ? true : !!r.doors, pickups: num(r.pickups, 1, 0, 3),
    // Лестницы и пандусы к ящикам (genre-fps-level.js rampsOf, рисует и ходит по ним genre-fps-solid.js): 0 нет, 1 обычно, 2 чаще.
    ramps: num(r.ramps, 1, 0, 2),
    // Бьющиеся предметы у стен (genre-fps-break.js): 0 нет, 1 обычно, 2 больше.
    props: num(r.props, 1, 0, 2),
    color: color(r.color) || null, floor: color(r.floor) || null, map: null,
  }
  if (r.map !== undefined) {
    const m = parseMap(r.map, goal)
    for (const w of m.warnings) warn('level.map: ' + w)
    if (m.ok) { L.map = m; L.roof = typeof r.roof === 'boolean' ? r.roof : true; if (r.layout === undefined && r.kind === undefined) L.layout = 'rooms' }
  }
  return L
}

// План уровня строками: # стена, . пол, P старт, c ящик, b бочка, D дверь, L запертая дверь, K ключ, X выход,
// O объект защиты, B босс, h аптечка, a патроны, r броня, w оружие, e враг из смеси, m s u t x враг роли
// (melee shooter runner tank bomber). Края плана всегда стена. { ok, rows, w, h, warnings }.
export function parseMap(raw, goal) {
  const warnings = []
  if (!Array.isArray(raw) || raw.length < 5 || !raw.every((s) => typeof s === 'string')) return { ok: false, warnings: ['a list of at least 5 strings expected, generated level used'] }
  const h = Math.min(48, raw.length), w = Math.min(48, Math.max(...raw.slice(0, h).map((s) => s.length)))
  if (w < 5) return { ok: false, warnings: ['rows of at least 5 cells expected, generated level used'] }
  if (raw.length > 48 || raw.some((s) => s.length > 48)) warnings.push('up to 48x48 cells, the rest cut')
  let bad = 0
  const rows = []
  for (let z = 0; z < h; z++) {
    let row = ''
    for (let x = 0; x < w; x++) {
      let ch = raw[z][x] === undefined ? '#' : raw[z][x]
      if (!MAP_CHARS.includes(ch)) { bad++; ch = '.' }
      if (ch === ' ') ch = '.'
      if (x === 0 || z === 0 || x === w - 1 || z === h - 1) ch = ch === '#' ? '#' : '#'
      row += ch
    }
    rows.push(row)
  }
  if (bad) warnings.push(bad + ' unknown cells became floor (' + MAP_CHARS.trim() + ')')
  const count = (c) => rows.reduce((s, r) => s + r.split(c).length - 1, 0)
  if (!count('P')) {
    const z = rows.findIndex((r) => r.includes('.'))
    if (z < 0) return { ok: false, warnings: warnings.concat('no floor, generated level used') }
    rows[z] = rows[z].replace('.', 'P'); warnings.push('no P (start), the first floor cell used')
  }
  // Связность: от старта (двери проходимы) до всех особых клеток; иначе свой план не годится.
  const start = (() => { for (let z = 0; z < h; z++) { const x = rows[z].indexOf('P'); if (x >= 0) return [x, z] } return [1, 1] })()
  const seen = new Uint8Array(w * h), q = [start], open = (x, z) => x > 0 && z > 0 && x < w - 1 && z < h - 1 && !'#c'.includes(rows[z][x])
  seen[start[1] * w + start[0]] = 1
  while (q.length) { const [x, z] = q.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, nz = z + dz; if (open(nx, nz) && !seen[nz * w + nx]) { seen[nz * w + nx] = 1; q.push([nx, nz]) } } }
  let lost = 0
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if ('KXOBDLhawremsutx123'.includes(rows[z][x]) && !seen[z * w + x]) lost++
  if (lost) return { ok: false, warnings: warnings.concat(lost + ' special cells unreachable from P, generated level used') }
  if (goal === 'exit' && (!count('K') || !count('X'))) warnings.push('objective exit needs K (key) and X (exit); the engine adds the missing ones')
  if (goal === 'defend' && !count('O')) warnings.push('objective defend needs O; the engine places it')
  if (goal === 'capture' && !count('O')) warnings.push('objective capture needs O (the base circle); the engine places it')
  if (goal === 'domination' && !(count('1') && count('2') && count('3'))) warnings.push('objective domination needs points 1 2 3; the engine adds the missing ones')
  return { ok: true, rows, w, h, warnings }
}

// Босс: вид, числа, приёмы.
function cleanBoss(br, def, enemies, kit, warn) {
  const moves = Array.isArray(br.moves) ? br.moves.filter((m) => MOVES.includes(m) || (warn('boss.moves: ' + MOVES.join(' ')), false)) : []
  if (br.moves !== undefined && !Array.isArray(br.moves)) warn('boss.moves: a list expected')
  return {
    name: cleanText(br.name, 28) || def.name, look: orDefault(cleanLook(br.look || {}, warn, 'boss.look'), def.look), model: cleanModel(br.model, warn, 'boss.model'), blood: color(br.blood),
    hp: num(br.hp, BOSS_STATS.hp, 100, 20000), speed: num(br.speed, BOSS_STATS.speed, 1, 7), damage: num(br.damage, BOSS_STATS.damage, 1, 100), size: num(br.size, BOSS_STATS.size, 1.2, 3.5),
    shot: SHOT_LOOKS.includes(br.shot) ? br.shot : 'orb', minion: own(enemies, idOf(br.minion)) ? idOf(br.minion) : Object.keys(enemies)[0], moves: moves.length ? [...new Set(moves)] : CLASSIC_MOVES.slice(),
  }
}

// Гранаты героя (genre-fps-nade.js, Дима 04.12): только у героя (враги не кидают) и только при огнестреле или плазме
// в списке оружия; без них гранат нет даже по числу темы. По умолчанию 2 у военных и тактических тем: реализм, люди
// кодом (humans: true) или наше время и будущее (кроме природы); 0 у старых эпох (луки, магия), под водой и на природе.
// Тема ставит своё число 0..9 (0 — гранат нет) или true / false.
export const NADES_DEFAULT = 2
const FIREARMS = new Set(['pistol', 'rifle', 'shotgun', 'sniper', 'plasma'])
const hasFirearm = (weapons) => (weapons || []).some((g) => FIREARMS.has(g.type))
export function nadesByDefault(t) {
  if (!hasFirearm(t.weapons)) return false
  if (t.style === 'real' || t.humans === true || t.humans === 'on') return true
  if (t.era !== 'now' && t.era !== 'future') return false
  return t.setting !== 'nature'
}
function cleanNades(v, def, guns, warn) {
  if (!guns) { if (v) warn('hero.grenades: needs a firearm in weapons, none given'); return 0 }
  if (v === undefined) return def ? NADES_DEFAULT : 0
  if (typeof v === 'boolean') return v ? NADES_DEFAULT : 0
  if (typeof v !== 'number' || !isFinite(v)) { warn('hero.grenades: a number 0-9'); return def ? NADES_DEFAULT : 0 }
  return Math.round(num(v, 0, 0, 9))
}

// Строка цели на языке игры: заставка и верх экрана.
export function goalLine(T) {
  const g = T.objective, X = T.texts
  if (g.type === 'tdm' || g.type === 'domination') return X[g.type].replace('{n}', g.score)
  if (g.type === 'capture') return X.capture.replace('{name}', g.name)
  if (g.type === 'tac') return T.tac && T.tac.side === 'defend' ? X.tacGoalDefend : X.tacGoalAttack
  return g.type === 'survive' ? X.timeLeft.replace('{t}', clock(g.time)) : g.type === 'defend' ? X.defend.replace('{name}', g.name) : g.type === 'exit' ? X.find.replace('{name}', g.name) : g.type === 'boss' ? X.killBoss : X.intro
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const lang = LANGS.includes(raw.lang) ? raw.lang : (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = FPS_STYLES.includes(raw.style) ? raw.style : (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = SETTINGS.includes(raw.setting) ? raw.setting : (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'modern')
  const era = ERA[setting], kit = ERA_KIT[era], names = NAMES[era][lang]
  // Реализм по умолчанию ночью (как у Lumina Zombies); день и сумерки по просьбе темы.
  const time = TIMES.includes(raw.time) ? raw.time : (raw.time !== undefined && warn('time: ' + TIMES.join(' ')), style === 'real' ? 'night' : 'day')
  const weather = WEATHERS.includes(raw.weather) ? raw.weather : (raw.weather !== undefined && warn('weather: ' + WEATHERS.join(' ')), 'clear')
  const objective = cleanGoal(raw.objective, era, lang, warn)
  const level = cleanLevel(raw.level, objective.type, warn)
  const hr = isObj(raw.hero) ? raw.hero : {}
  if (raw.hero !== undefined && !isObj(raw.hero)) warn('hero: an object expected')
  const hero = { name: cleanText(hr.name, 24) || names[0], hp: Math.round(num(hr.hp, 100, 30, 500)), armor: Math.round(num(hr.armor, 0, 0, 100)), speed: num(hr.speed, 5.2, 3, 9) }

  // Тактический режим (поле tactical): оружие темы это каталог магазина, до 12 записей.
  const gunMax = raw.tactical ? TAC_MAX_GUNS : MAX_GUNS
  const list = Array.isArray(raw.weapons) && raw.weapons.length ? raw.weapons.slice(0, gunMax) : SETTING_GUNS[setting] || kit.guns
  if (raw.weapons !== undefined && !(Array.isArray(raw.weapons) && raw.weapons.length)) warn('weapons: a list expected, era weapons used')
  if (Array.isArray(raw.weapons) && raw.weapons.length > gunMax) warn('weapons: up to ' + gunMax)
  const weapons = list.map((g, i) => cleanGun(g, era, setting, i, warn, lang)).map((g, i) => ({ ...g, from: i === 0 ? 1 : Math.max(2, g.from) }))
  hero.grenades = cleanNades(hr.grenades, nadesByDefault({ style, setting, era, humans: raw.humans, weapons }), hasFirearm(weapons), warn)

  const enemies = {}
  // Командная цель без своих врагов: другая сторона — стрелки эпохи (бойцы, как союзники героя).
  const team = TEAM_GOALS.includes(objective.type)
  const elist = Array.isArray(raw.enemies) && raw.enemies.length ? raw.enemies.slice(0, 6) : team ? [{ id: 'shooter', role: 'shooter', name: names[2], look: kit.looks[1] }] : ROLES.map((role, i) => ({ id: role, role, name: names[i + 1], look: kit.looks[i] }))
  if (raw.enemies !== undefined && !(Array.isArray(raw.enemies) && raw.enemies.length)) warn('enemies: a list is expected, default enemies used')
  elist.forEach((e, i) => {
    if (!isObj(e)) return warn('enemies[' + i + ']: skipped')
    const role = ROLES.includes(e.role) ? e.role : (warn('enemies[' + i + '].role: ' + ROLES.join(' ')), 'melee')
    let id = idOf(e.id || e.name) || role + i
    if (RESERVED_ID.has(id)) id += '_' + i
    if (own(enemies, id)) id += i
    const st = ROLE_STATS[role]
    enemies[id] = {
      id, role, name: cleanText(e.name, 24) || names[1 + ROLES.indexOf(role)],
      look: cleanLook(e.look || {}, warn, 'enemies[' + i + '].look'), model: cleanModel(e.model, warn, 'enemies[' + i + '].model'),
      hp: num(e.hp, st.hp, 1, 3000), speed: num(e.speed, st.speed, 0.8, 9), damage: num(e.damage, st.damage, 1, 80), size: num(e.size, st.size, 0.5, 2),
      shot: SHOT_LOOKS.includes(e.shot) ? e.shot : kit.shot, blood: color(e.blood) || undefined,
    }
    if (!Object.keys(enemies[id].look).length && !enemies[id].model) enemies[id].look = { ...kit.looks[ROLES.indexOf(role)] }
  })
  if (!Object.keys(enemies).length) enemies.melee = { id: 'melee', role: 'melee', name: names[1], look: { ...kit.looks[0] }, model: null, hp: 60, speed: 3.6, damage: 12, size: 1, shot: kit.shot }
  // Смесь врагов по id (вес); без своей смеси рядовые чаще, громилы и подрывники реже.
  const mix = {}
  if (isObj(raw.mix)) for (const [k, v] of Object.entries(raw.mix)) { const id = idOf(k); if (!own(enemies, id)) { warn('mix.' + k.slice(0, 20) + ': no such enemy'); continue } const n = num(v, 0, 0, 100); if (n > 0) mix[id] = n }
  else if (raw.mix !== undefined) warn('mix: { enemy id: weight } expected')
  if (!Object.keys(mix).length) for (const e of Object.values(enemies)) mix[e.id] = { melee: 5, shooter: 3, runner: 2, tank: 0.7, bomber: 1 }[e.role]
  // Босс: объект, false (без босса) или по умолчанию цели (у выхода без босса).
  let boss = null
  if (raw.boss === false || raw.boss === null) boss = null
  else if (raw.boss !== undefined && !isObj(raw.boss)) { warn('boss: an object or false expected'); boss = objective.type === 'exit' || team ? null : {} }
  else if (isObj(raw.boss) || (objective.type !== 'exit' && !team)) boss = isObj(raw.boss) ? raw.boss : {}
  if (objective.type === 'boss' && !boss) { warn('boss: objective boss needs a boss'); boss = {} }
  if (boss) boss = cleanBoss(boss, { name: names[6], look: kit.boss }, enemies, kit, warn)

  const tx = isObj(raw.texts) ? raw.texts : {}
  const texts = { ...TEXTS[lang] }
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 140) || texts[k]
  const music = MOODS.includes(raw.music) || /^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music)
  // Звук события: путь, список вариантов или таблица по типу оружия у shot (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn, { shot: Object.keys(GUNS) })
  const b = isObj(raw.balance) ? raw.balance : {}
  const balance = { enemyHp: num(b.enemyHp, 1, 0.3, 3), enemyDamage: num(b.enemyDamage, 1, 0.3, 3), enemySpeed: num(b.enemySpeed, 1, 0.6, 1.6), count: num(b.count, 1, 0.3, 2.5), bossHp: num(b.bossHp, 1, 0.3, 3), drops: num(b.drops, 1, 0, 3) }
  // Союзники и стороны (genre-fps-team.js): у старых тем союзников нет, всё как было.
  const teams = cleanTeams(raw.teams, TEXTS[lang], warn)
  const allies = cleanAllies(raw.allies, objective, era, TEXTS[lang], teams.us.color, weapons, warn)
  const theme = {
    title: cleanText(raw.title, 60, true) || { ru: 'Последний рубеж', en: 'Last Stand', pt: 'Última Defesa' }[lang],
    subtitle: cleanText(raw.subtitle, 90), lang, style, setting, era, time, weather, objective, level, hero, weapons, enemies, mix, boss, texts, music, sounds, balance, allies, teams,
    seed: Math.round(num(raw.seed, 7, 1, 1e6)),
    // Люди кодом (genre-humans.js): true — все враги кодом (взрослые и реалистичные игры); без поля — зомби и звери кодом,
    // остальные прежние (Дима 01.12); false — всё прежнее (genre-beasts.js castMode).
    humans: raw.humans === true || raw.humans === 'on' ? true : raw.humans === false || raw.humans === 'off' ? false : undefined,
    // Кровь на зомби кодом только по просьбе игрока (Дима 01.12 вечером): gore: true; без поля поля в теме нет.
    ...(raw.gore === true ? { gore: true } : {}),
    tac: null,
  }
  // Тактический командный режим (genre-fps-tac-theme.js): поле tactical заменяет оружие, стороны, цель и тексты.
  const tp = tacOf(raw, { lang, era, warn, gun: (g, i) => cleanGun(g, era, setting, i, warn, lang), cleanLook, cleanText, teams, weapons, allies, enemies, hero, humans: theme.humans, texts })
  if (tp) Object.assign(theme, tp)
  if (tx.intro === undefined) theme.texts.intro = goalLine({ ...theme, texts: { ...theme.texts, intro: TEXTS[lang].intro } })
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}
