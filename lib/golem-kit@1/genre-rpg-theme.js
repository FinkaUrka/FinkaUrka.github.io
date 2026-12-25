/*
 * genre-rpg-theme.js: тема движка «2D экшен-RPG, вид сверху» (genre-rpg.js): герой ходит в 8 сторон, бьёт серией,
 * перекатывается, собирает добычу с редкостью, растёт в уровне, главы с заданием, вожаком и сундуком.
 *
 * Тему пишет агент-модель (данные, а не код): название, язык, стиль и сеттинг, герой (вид, оружие, числа), враги по
 * ролям (melee runner shooter tank) и виду тела (human beast undead slime spider flyer robot), камера (three4 или
 * iso), бой (melee, shoot, both) и оружие стрельбы, включаемые добыча и уровни (loot, levels), главы (карта, время
 * суток, задание, вожак), имена добычи, тексты, музыка, звуки. normalizeTheme(raw) никогда не бросает: битое и пустое
 * заменяет значениями эпохи сеттинга и пишет замечания (warnings). checkTheme(raw) то же для тестов и проверки
 * агента. controlsOf(T): кнопки телефона и подсказки меню. Своя фигура героя, врага или вожака: px { pal, frames }
 * (пиксельный рисунок строками, как Golem.px; один вид на все стороны). Без Phaser и DOM: тесты гоняют на голом node.
 */
import { cleanPx } from './genre-side-theme.js'
import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
// real (04.12): листы героев и врагов как сняты, без обводки, приглушённый цвет
export const STYLES = ['toon', 'real', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
// Карта главы: forest и cave поляны с неровным краем, dungeon station ruins комнаты и коридоры.
export const MAPS = ['forest', 'dungeon', 'cave', 'station', 'ruins']
// Время суток: сколько темноты лежит на мире (свет героя, факелов, ламп и добычи её пробивает).
export const TIMES = ['day', 'dusk', 'night', 'dark']
export const DARK = { day: 0, dusk: 0.34, night: 0.6, dark: 0.74 }
export const ROLES = ['melee', 'runner', 'shooter', 'tank']
export const BODIES = ['human', 'beast', 'undead', 'slime', 'spider', 'flyer', 'robot']
export const HELMETS = ['none', 'knight', 'hood', 'horned', 'crown', 'cap', 'visor', 'mask']
export const QUESTS = ['kill', 'find', 'boss']
export const MOVES = ['charge', 'slam', 'summon', 'volley', 'ring']
export const DIFFICULTY = { easy: 0.8, normal: 1, hard: 1.25 }
// Камера: three4 сверху в три четверти, iso изометрия (ромбы, глубина, управление относительно экрана).
export const CAMERAS = ['three4', 'iso']
// Бой: melee ближний, shoot стрельба (2D-шутер сверху), both и то и другое.
export const COMBATS = ['melee', 'shoot', 'both']
// Оружие стрельбы (числа в genre-rpg-guns.js): одиночные, очередь, дробь.
export const GUN_TYPES = ['pistol', 'rifle', 'shotgun']
const GUN_ALIAS = { revolver: 'pistol', handgun: 'pistol', blaster: 'pistol', crossbow: 'pistol', bow: 'pistol', smg: 'rifle', machinegun: 'rifle', minigun: 'rifle', laser: 'rifle', assault: 'rifle', carbine: 'rifle', scatter: 'shotgun', blunderbuss: 'shotgun', spread: 'shotgun' }
export const MAX_WEAPONS = 3
export const MAX_CHAPTERS = 5
export const MAX_ENEMIES = 6
export const ERA = { medieval: 'old', fantasy: 'old', nature: 'old', desert: 'old', modern: 'now', cyberpunk: 'future', retro: 'future', space: 'future', underwater: 'deep' }

// Оружие героя: урон (множитель), время удара, досягаемость (клеток), дуга (градусы), отброс.
export const WEAPONS = {
  sword: { dmg: 1, time: 0.3, range: 1.45, arc: 120, knock: 1 },
  axe: { dmg: 1.3, time: 0.4, range: 1.45, arc: 150, knock: 1.4 },
  spear: { dmg: 0.95, time: 0.32, range: 1.95, arc: 60, knock: 0.9 },
  dagger: { dmg: 0.72, time: 0.2, range: 1.15, arc: 110, knock: 0.6 },
  hammer: { dmg: 1.45, time: 0.46, range: 1.4, arc: 140, knock: 2 },
  staff: { dmg: 0.9, time: 0.3, range: 1.7, arc: 100, knock: 1.1 },
}
export const WEAPON_TYPES = Object.keys(WEAPONS)
const WEAPON_ALIAS = { blade: 'sword', katana: 'sword', saber: 'sword', sabre: 'sword', machete: 'sword', lightsaber: 'sword', club: 'hammer', mace: 'hammer', bat: 'hammer', wrench: 'hammer', halberd: 'spear', lance: 'spear', trident: 'spear', pike: 'spear', knife: 'dagger', claws: 'dagger', fists: 'dagger', wand: 'staff', scythe: 'axe', pickaxe: 'axe' }
// Что держит враг (только вид): оружие героя и стрелковое у стрелка.
export const HELD = WEAPON_TYPES.concat(['bow', 'blaster', 'none'])

// Роли врагов (как в genre-topdown): здоровье, скорость (клеток в секунду), урон, радиус, опыт и числа поведения.
export const ROLE_STATS = {
  melee: { hp: 46, speed: 2.5, damage: 11, r: 0.34, xp: 10, reach: 0.95, windup: 0.42, rest: 0.7 },
  runner: { hp: 34, speed: 3.3, damage: 13, r: 0.32, xp: 14, reach: 0.9, windup: 0.5, rest: 0.9, charge: 8.5, chargeDist: 5 },
  shooter: { hp: 30, speed: 2.2, damage: 10, r: 0.32, xp: 14, keep: 4.6, every: 2.3, windup: 0.55, bullet: 6 },
  tank: { hp: 150, speed: 1.7, damage: 20, r: 0.46, xp: 30, reach: 1.35, windup: 0.75, rest: 1.1, size: 1.4 },
}
export const BOSS_STATS = { hp: 620, speed: 2.3, damage: 20, r: 0.7, xp: 80, size: 2.1, reach: 1.7, windup: 0.8 }
export const HERO_STATS = { hp: 100, damage: 12, speed: 4.6 }

export const SOUND_KEYS = ['swing', 'hit', 'crit', 'kill', 'hurt', 'roll', 'potion', 'pickup', 'gold', 'item', 'levelup', 'equip', 'chest', 'gate', 'quest', 'boss', 'bossHit', 'bossDown', 'enemyShot', 'step', 'win', 'lose', 'shot', 'reload']

// Тексты по умолчанию на трёх языках; {n} {m} {name} подставляет движок.
export const TEXTS = {
  ru: {
    intro: 'Пройди главы, собери добычу, победи вожаков', chapter: 'Глава {n}', play: 'В путь', next: 'Дальше', retry: 'Ещё раз', menu: 'В меню', win: 'Победа!', lost: 'Герой пал', cleared: 'Глава пройдена',
    boss: 'Вожак!', bossDown: 'Вожак повержен', gate: 'Путь к вожаку открыт', locked: 'Сначала задание', qKill: 'Победи врагов: {n}/{m}', qFind: 'Найди: {name} {n}/{m}', qBoss: 'Победи вожака: {name}', qChest: 'Открой сундук',
    levelUp: 'Уровень {n}', lvl: 'Ур.', bag: 'Сумка', worn: 'Надето', equip: 'Надеть', sell: 'Продать', close: 'Закрыть', empty: 'Пусто', better: 'Лучше надетого', bagFull: 'Сумка полна: продано', equipped: 'Надето: {name}', buy: 'Зелье за {n}',
    dmg: 'Урон', armor: 'Броня', hp: 'Здоровье', crit: 'Крит', speed: 'Скорость', leech: 'Вампиризм', power: 'Сила',
    common: 'Обычная вещь', magic: 'Магическая вещь', rare: 'Редкая вещь', legendary: 'Легендарная вещь', weapon: 'Оружие', armorSlot: 'Броня', amulet: 'Амулет', potion: 'Зелье', gold: 'Золото', kills: 'Враги', loot: 'Добыча', noPotion: 'Зелий нет', ammo: 'Патроны', reloading: 'Перезарядка', noAmmo: 'Патронов нет',
  },
  en: {
    intro: 'Clear the chapters, gather loot, beat the leaders', chapter: 'Chapter {n}', play: 'Set out', next: 'Next', retry: 'Try again', menu: 'Menu', win: 'Victory!', lost: 'The hero has fallen', cleared: 'Chapter cleared',
    boss: 'The leader!', bossDown: 'The leader is down', gate: 'The way to the leader is open', locked: 'Finish the quest first', qKill: 'Defeat enemies: {n}/{m}', qFind: 'Find: {name} {n}/{m}', qBoss: 'Defeat the leader: {name}', qChest: 'Open the chest',
    levelUp: 'Level {n}', lvl: 'Lv.', bag: 'Bag', worn: 'Equipped', equip: 'Equip', sell: 'Sell', close: 'Close', empty: 'Empty', better: 'Better than equipped', bagFull: 'Bag is full: sold', equipped: 'Equipped: {name}', buy: 'Potion for {n}',
    dmg: 'Damage', armor: 'Armor', hp: 'Health', crit: 'Crit', speed: 'Speed', leech: 'Leech', power: 'Power',
    common: 'Common', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', weapon: 'Weapon', armorSlot: 'Armor', amulet: 'Amulet', potion: 'Potion', gold: 'Gold', kills: 'Enemies', loot: 'Loot', noPotion: 'No potions', ammo: 'Ammo', reloading: 'Reloading', noAmmo: 'Out of ammo',
  },
  pt: {
    intro: 'Passe os capítulos, junte o saque, vença os líderes', chapter: 'Capítulo {n}', play: 'Partir', next: 'Seguir', retry: 'De novo', menu: 'Menu', win: 'Vitória!', lost: 'O herói caiu', cleared: 'Capítulo vencido',
    boss: 'O líder!', bossDown: 'O líder caiu', gate: 'O caminho até o líder abriu', locked: 'Primeiro a missão', qKill: 'Vença inimigos: {n}/{m}', qFind: 'Ache: {name} {n}/{m}', qBoss: 'Vença o líder: {name}', qChest: 'Abra o baú',
    levelUp: 'Nível {n}', lvl: 'Nv.', bag: 'Bolsa', worn: 'Em uso', equip: 'Usar', sell: 'Vender', close: 'Fechar', empty: 'Vazio', better: 'Melhor que o atual', bagFull: 'Bolsa cheia: vendido', equipped: 'Em uso: {name}', buy: 'Poção por {n}',
    dmg: 'Dano', armor: 'Armadura', hp: 'Vida', crit: 'Crítico', speed: 'Velocidade', leech: 'Roubo de vida', power: 'Poder',
    common: 'Comum', magic: 'Mágico', rare: 'Raro', legendary: 'Lendário', weapon: 'Arma', armorSlot: 'Armadura', amulet: 'Amuleto', potion: 'Poção', gold: 'Ouro', kills: 'Inimigos', loot: 'Saque', noPotion: 'Sem poções', ammo: 'Munição', reloading: 'Recarregando', noAmmo: 'Sem munição',
  },
}
export const TEXT_KEYS = Object.keys(TEXTS.en)
// Тексты, что пишет тема (остальные слова экрана: по языку).
const THEME_TEXTS = ['intro', 'win', 'lost', 'cleared', 'boss', 'bossDown', 'gate']

export const CONTROLS = {
  ru: {
    keys: ['WASD или стрелки: ходьба', 'J: удар (трижды подряд: серия), пробел: перекат', 'Q: зелье, I: сумка'], touch: ['Джойстик слева: ходьба', 'Кнопки справа: удар, перекат, зелье, сумка', 'Три удара подряд: серия'],
    shootKeys: ['WASD или стрелки: ходьба', 'Мышь: прицел и огонь (или K: огонь по ближнему), пробел: перекат', 'R: перезарядка, E: сменить оружие, Q: зелье'], shootTouch: ['Джойстик слева: ходьба', 'Стик справа: тянешь, целишься и стреляешь', 'Кнопки: перекат, перезарядка, смена оружия, зелье'],
    melee: 'J: удар', meleeTouch: 'кулак: удар', bag: 'I: сумка', bagTouch: 'рюкзак: сумка',
  },
  en: {
    keys: ['WASD or arrows: move', 'J: attack (three in a row: combo), Space: roll', 'Q: potion, I: bag'], touch: ['Left stick: move', 'Right buttons: attack, roll, potion, bag', 'Three hits in a row: combo'],
    shootKeys: ['WASD or arrows: move', 'Mouse: aim and fire (or K: fire at the nearest), Space: roll', 'R: reload, E: next weapon, Q: potion'], shootTouch: ['Left stick: move', 'Right stick: drag to aim and fire', 'Buttons: roll, reload, next weapon, potion'],
    melee: 'J: attack', meleeTouch: 'fist: attack', bag: 'I: bag', bagTouch: 'backpack: bag',
  },
  pt: {
    keys: ['WASD ou setas: andar', 'J: golpe (três seguidos: combo), espaço: rolar', 'Q: poção, I: bolsa'], touch: ['Controle à esquerda: andar', 'Botões à direita: golpe, rolar, poção, bolsa', 'Três golpes seguidos: combo'],
    shootKeys: ['WASD ou setas: andar', 'Mouse: mirar e atirar (ou K: atirar no mais próximo), espaço: rolar', 'R: recarregar, E: trocar de arma, Q: poção'], shootTouch: ['Controle à esquerda: andar', 'Controle à direita: arraste para mirar e atirar', 'Botões: rolar, recarregar, trocar de arma, poção'],
    melee: 'J: golpe', meleeTouch: 'punho: golpe', bag: 'I: bolsa', bagTouch: 'mochila: bolsa',
  },
}
// Кнопки телефона (Golem.touch) и подсказки меню по виду боя: каждая кнопка есть в подсказке. В стрельбе огонь
// ведёт правый стик прицела (stick: true, его рисует экран движка), кнопки стоят над ним и левее.
export function controlsOf(T) {
  const C = CONTROLS[T.lang] || CONTROLS.en, bag = T.rpg.loot
  if (T.combat === 'melee') {
    const cut = (t) => t.slice(0, t.lastIndexOf(','))
    return { stick: false, buttons: [{ action: 'attack', icon: 'punch', size: 92 }, { action: 'roll', icon: 'dash' }, { action: 'potion', label: '🧪' }].concat(bag ? [{ action: 'bag', label: '🎒' }] : []), keys: bag ? C.keys.slice() : [C.keys[0], C.keys[1], cut(C.keys[2])], touch: bag ? C.touch.slice() : [C.touch[0], cut(C.touch[1]), C.touch[2]] }
  }
  const buttons = [{ action: 'roll', icon: 'dash', size: 64, at: { right: 186, bottom: 26 } }, { action: 'reload', icon: 'reload', size: 58, at: { right: 190, bottom: 104 } }, { action: 'swap', icon: 'swap', size: 58, at: { right: 124, bottom: 172 } }, { action: 'potion', label: '🧪', size: 58, at: { right: 50, bottom: 186 } }]
  if (T.combat === 'both') buttons.push({ action: 'attack', icon: 'punch', size: 58, at: { right: 262, bottom: 34 } })
  if (bag) buttons.push({ action: 'bag', label: '🎒', size: 52, at: { right: 262, bottom: 108 } })
  const more = (touch) => [].concat(T.combat === 'both' ? [touch ? C.meleeTouch : C.melee] : [], bag ? [touch ? C.bagTouch : C.bag] : []).join(', ')
  return { stick: true, buttons, keys: [C.shootKeys[0], C.shootKeys[1], C.shootKeys[2] + (more(false) ? ', ' + more(false) : '')], touch: [C.shootTouch[0], C.shootTouch[1], C.shootTouch[2] + (more(true) ? ', ' + more(true) : '')] }
}

// Набор эпохи по умолчанию: имена на языке игры, вид героя, враги (роль, тело), вожак, главы, добыча.
const KIT = {
  old: {
    hero: { weapon: 'sword', look: { body: 'human', color: '#3a6fd8', helmet: 'knight', cape: '#c73a44' } }, music: 'medieval',
    foes: [['melee', 'undead', '#e8e4d8', 'sword'], ['runner', 'beast', '#6b6f7a', 'none'], ['shooter', 'human', '#5a8a3a', 'bow'], ['tank', 'human', '#7a5a3a', 'hammer'], ['melee', 'slime', '#5fc45a', 'none'], ['runner', 'spider', '#4a3a5a', 'none']],
    boss: { body: 'human', color: '#7a1f2b', helmet: 'horned', weapon: 'axe', cape: '#3b0f15' }, maps: ['forest', 'ruins', 'dungeon'], times: ['day', 'dusk', 'dark'],
    names: {
      ru: { hero: 'Странник', foes: ['Скелет', 'Волк', 'Лучник', 'Огр', 'Слизень', 'Паук'], boss: ['Вожак стаи', 'Страж руин', 'Тёмный рыцарь'], maps: ['Тёмный лес', 'Старые руины', 'Глубокий склеп'], weapon: ['Меч', 'Клинок', 'Секира'], armor: ['Кольчуга', 'Кираса', 'Доспех'], amulet: ['Оберег', 'Амулет', 'Талисман'], quest: 'Руна', guns: ['Арбалет', 'Скорострел', 'Картечница'] },
      en: { hero: 'Wanderer', foes: ['Skeleton', 'Wolf', 'Archer', 'Ogre', 'Slime', 'Spider'], boss: ['Pack Leader', 'Ruin Warden', 'Dark Knight'], maps: ['Dark Forest', 'Old Ruins', 'Deep Crypt'], weapon: ['Sword', 'Blade', 'Axe'], armor: ['Chainmail', 'Cuirass', 'Plate'], amulet: ['Charm', 'Amulet', 'Talisman'], quest: 'Rune', guns: ['Crossbow', 'Repeater', 'Blunderbuss'] },
      pt: { hero: 'Andarilho', foes: ['Esqueleto', 'Lobo', 'Arqueiro', 'Ogro', 'Gosma', 'Aranha'], boss: ['Líder da matilha', 'Guardião das ruínas', 'Cavaleiro sombrio'], maps: ['Floresta escura', 'Ruínas antigas', 'Cripta funda'], weapon: ['Espada', 'Lâmina', 'Machado'], armor: ['Cota de malha', 'Couraça', 'Armadura'], amulet: ['Patuá', 'Amuleto', 'Talismã'], quest: 'Runa', guns: ['Besta', 'Repetidora', 'Bacamarte'] },
    },
  },
  now: {
    hero: { weapon: 'hammer', look: { body: 'human', color: '#3f6fb5', helmet: 'cap' } }, music: 'horror',
    foes: [['melee', 'undead', '#8fae7a', 'none'], ['runner', 'beast', '#5a4a3a', 'none'], ['shooter', 'human', '#3d4a5c', 'blaster'], ['tank', 'human', '#c9802f', 'hammer'], ['melee', 'slime', '#9be23c', 'none'], ['runner', 'spider', '#3a3a44', 'none']],
    boss: { body: 'human', color: '#2b2b33', helmet: 'mask', weapon: 'axe' }, maps: ['ruins', 'station', 'dungeon'], times: ['dusk', 'night', 'dark'],
    names: {
      ru: { hero: 'Выживший', foes: ['Заражённый', 'Пёс', 'Мародёр', 'Громила', 'Слизь', 'Паук'], boss: ['Главарь', 'Мясник', 'Нулевой'], maps: ['Окраина', 'Склад', 'Подвалы'], weapon: ['Труба', 'Топор', 'Лом'], armor: ['Куртка', 'Жилет', 'Броня'], amulet: ['Жетон', 'Часы', 'Брелок'], quest: 'Ключ-карта', guns: ['Пистолет', 'Автомат', 'Дробовик'] },
      en: { hero: 'Survivor', foes: ['Infected', 'Hound', 'Looter', 'Brute', 'Ooze', 'Spider'], boss: ['Kingpin', 'Butcher', 'Patient Zero'], maps: ['Outskirts', 'Warehouse', 'Basements'], weapon: ['Pipe', 'Axe', 'Crowbar'], armor: ['Jacket', 'Vest', 'Armor'], amulet: ['Tag', 'Watch', 'Keychain'], quest: 'Key card', guns: ['Pistol', 'Rifle', 'Shotgun'] },
      pt: { hero: 'Sobrevivente', foes: ['Infectado', 'Cão', 'Saqueador', 'Brutamontes', 'Gosma', 'Aranha'], boss: ['Chefão', 'Açougueiro', 'Paciente zero'], maps: ['Periferia', 'Armazém', 'Porões'], weapon: ['Cano', 'Machado', 'Pé de cabra'], armor: ['Jaqueta', 'Colete', 'Armadura'], amulet: ['Plaqueta', 'Relógio', 'Chaveiro'], quest: 'Cartão-chave', guns: ['Pistola', 'Fuzil', 'Escopeta'] },
    },
  },
  future: {
    hero: { weapon: 'sword', look: { body: 'human', color: '#2fa7d8', helmet: 'visor', accent: '#5ff3ff' } }, music: 'space',
    foes: [['melee', 'robot', '#8a93a8', 'none'], ['runner', 'spider', '#d8554a', 'none'], ['shooter', 'flyer', '#5a6fd8', 'blaster'], ['tank', 'robot', '#4a4f5c', 'hammer'], ['melee', 'slime', '#b45cf0', 'none'], ['runner', 'beast', '#3a8a8a', 'none']],
    boss: { body: 'robot', color: '#c43b5a', helmet: 'horned', weapon: 'hammer' }, maps: ['station', 'cave', 'station'], times: ['dusk', 'dark', 'night'],
    names: {
      ru: { hero: 'Десантник', foes: ['Дроид', 'Краулер', 'Дрон', 'Тяжёлый мех', 'Слизь', 'Гончая'], boss: ['Страж шлюза', 'Матка роя', 'Ядро станции'], maps: ['Жилой отсек', 'Ледяные пещеры', 'Реакторный зал'], weapon: ['Клинок', 'Резак', 'Сабля'], armor: ['Скафандр', 'Броня', 'Экзокостюм'], amulet: ['Модуль', 'Чип', 'Ядро'], quest: 'Ключ-карта', guns: ['Бластер', 'Импульсник', 'Разрядник'] },
      en: { hero: 'Marine', foes: ['Droid', 'Crawler', 'Drone', 'Heavy mech', 'Ooze', 'Hound'], boss: ['Gate Warden', 'Hive Mother', 'Station Core'], maps: ['Living deck', 'Ice caves', 'Reactor hall'], weapon: ['Blade', 'Cutter', 'Saber'], armor: ['Suit', 'Armor', 'Exosuit'], amulet: ['Module', 'Chip', 'Core'], quest: 'Key card', guns: ['Blaster', 'Pulse rifle', 'Scattergun'] },
      pt: { hero: 'Fuzileiro', foes: ['Droide', 'Rastejante', 'Drone', 'Mech pesado', 'Gosma', 'Cão'], boss: ['Guardião da comporta', 'Mãe do enxame', 'Núcleo da estação'], maps: ['Convés', 'Cavernas de gelo', 'Sala do reator'], weapon: ['Lâmina', 'Cortador', 'Sabre'], armor: ['Traje', 'Armadura', 'Exotraje'], amulet: ['Módulo', 'Chip', 'Núcleo'], quest: 'Cartão-chave', guns: ['Blaster', 'Rifle de pulso', 'Dispersor'] },
    },
  },
  deep: {
    hero: { weapon: 'spear', look: { body: 'human', color: '#2fc4b0', helmet: 'visor' } }, music: 'adventure',
    foes: [['melee', 'spider', '#e8644a', 'none'], ['runner', 'beast', '#6d7c90', 'none'], ['shooter', 'slime', '#b45cf0', 'none'], ['tank', 'beast', '#4f8a4a', 'none'], ['melee', 'flyer', '#3aa0c8', 'none'], ['runner', 'undead', '#c8d8d0', 'spear']],
    boss: { body: 'spider', color: '#7a2fd0', horns: true }, maps: ['cave', 'ruins', 'cave'], times: ['dusk', 'night', 'dark'],
    names: {
      ru: { hero: 'Ныряльщик', foes: ['Краб', 'Мурена', 'Медуза', 'Черепаха', 'Скат', 'Утопленник'], boss: ['Король крабов', 'Страж рифа', 'Кракен'], maps: ['Коралловый грот', 'Затонувший город', 'Бездна'], weapon: ['Гарпун', 'Трезубец', 'Острога'], armor: ['Панцирь', 'Чешуя', 'Скафандр'], amulet: ['Жемчужина', 'Ракушка', 'Коралл'], quest: 'Жемчужина', guns: ['Гарпун', 'Игломёт', 'Шрапнель'] },
      en: { hero: 'Diver', foes: ['Crab', 'Eel', 'Jelly', 'Turtle', 'Ray', 'Drowned'], boss: ['Crab King', 'Reef Warden', 'The Kraken'], maps: ['Coral grotto', 'Sunken city', 'The Abyss'], weapon: ['Harpoon', 'Trident', 'Gig'], armor: ['Shell', 'Scales', 'Suit'], amulet: ['Pearl', 'Seashell', 'Coral'], quest: 'Pearl', guns: ['Harpoon', 'Needler', 'Shrapnel'] },
      pt: { hero: 'Mergulhador', foes: ['Caranguejo', 'Moreia', 'Água-viva', 'Tartaruga', 'Arraia', 'Afogado'], boss: ['Rei caranguejo', 'Guardião do recife', 'O Kraken'], maps: ['Gruta de coral', 'Cidade submersa', 'O Abismo'], weapon: ['Arpão', 'Tridente', 'Fisga'], armor: ['Casco', 'Escamas', 'Traje'], amulet: ['Pérola', 'Concha', 'Coral'], quest: 'Pérola', guns: ['Arpão', 'Agulheiro', 'Estilhaço'] },
    },
  },
}
const BOSS_MOVES = [['charge', 'slam'], ['summon', 'slam', 'volley'], ['charge', 'ring', 'summon']]

const DASH = /\s*[—–]\s*/g
const own = (o, k) => (o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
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
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))

// Вид героя, врага и вожака: тело, цвета, оружие в руке, шлем, плащ, рога, размер. Место под второй источник
// (лист кадров картинкой): look.sheet пока не читается, движок рисует кодом.
export function cleanLook(raw, def, warn, where) {
  const o = { body: def.body || 'human', color: def.color || '#8a93a8', weapon: def.weapon || 'none', helmet: def.helmet || 'none', horns: !!def.horns }
  for (const k of ['skin', 'hair', 'accent', 'cape']) if (def[k]) o[k] = def[k]
  if (raw === undefined) return o
  if (!isObj(raw)) { warn(where + ': look must be an object'); return o }
  const pick = (k, list, alias) => { const v = own(raw, k); if (v === undefined) return; const a = typeof v === 'string' ? (alias && own(alias, v.toLowerCase())) || v.toLowerCase() : v; if (list.includes(a)) o[k] = a; else warn(where + '.' + k + ': unknown "' + String(v).slice(0, 20) + '", use ' + list.join(' ')) }
  pick('body', BODIES, { skeleton: 'undead', zombie: 'undead', ghost: 'undead', wolf: 'beast', animal: 'beast', blob: 'slime', bug: 'spider', bat: 'flyer', bird: 'flyer', drone: 'flyer', droid: 'robot', mech: 'robot' })
  pick('weapon', HELD, WEAPON_ALIAS)
  pick('helmet', HELMETS, { horns: 'horned', space: 'visor', helmet: 'knight' })
  for (const k of ['color', 'skin', 'hair', 'accent']) { const v = own(raw, k); if (v === undefined) continue; const c = color(v); if (c) o[k] = c; else warn(where + '.' + k + ': not a #hex color') }
  const cape = own(raw, 'cape')
  if (cape !== undefined) { if (color(cape)) o.cape = color(cape); else if (cape === true) o.cape = '#c73a44'; else if (!cape) delete o.cape; else warn(where + '.cape: a #hex color or false') }
  if (own(raw, 'horns') !== undefined) o.horns = !!raw.horns
  return o
}

export function normalizeTheme(raw) {
  const warnings = []
  const warn = (w) => { if (warnings.length < 40) warnings.push(w) }
  if (!isObj(raw)) { if (raw !== undefined && raw !== null) warn('theme must be an object'); raw = {} }
  const one = (k, list, d) => { const v = own(raw, k); if (v === undefined) return d; if (list.includes(v)) return v; warn(k + ': unknown "' + String(v).slice(0, 20) + '", use ' + list.join(' ')); return d }
  const lang = one('lang', LANGS, 'en'), style = one('style', STYLES, '16bit'), setting = one('setting', SETTINGS, 'medieval')
  const era = ERA[setting], K = KIT[era], N = K.names[lang]
  const T = { lang, style, setting, era, title: cleanText(own(raw, 'title'), 60, true) || N.maps[0], subtitle: cleanText(own(raw, 'subtitle'), 80) }
  T.music = one('music', MOODS, K.music)
  T.seed = Math.round(num(own(raw, 'seed'), 1, 1, 99999))
  T.difficulty = one('difficulty', Object.keys(DIFFICULTY), 'normal')
  const alias = (k, list, al, d) => { const v = own(raw, k); if (v === undefined) return d; const q = typeof v === 'string' ? own(al, v.toLowerCase()) || v.toLowerCase() : v; if (list.includes(q)) return q; warn(k + ': unknown "' + String(v).slice(0, 20) + '", use ' + list.join(' ')); return d }
  T.camera = alias('camera', CAMERAS, { isometric: 'iso', isometria: 'iso', top: 'three4', topdown: 'three4', 'top-down': 'three4', '3/4': 'three4' }, 'three4')
  T.combat = alias('combat', COMBATS, { shooter: 'shoot', guns: 'shoot', gun: 'shoot', sword: 'melee', mixed: 'both' }, 'melee')
  // Добыча (вещи, сумка) и уровни героя включаются: шутеру по умолчанию выключены, чтобы он был простым.
  const flag = (k, d) => { const v = own(raw, k); if (v === undefined) return d; if (v === false || v === true) return v; if (k === 'loot' && isObj(v)) return true; warn(k + ': true or false'); return d }
  T.rpg = { loot: flag('loot', T.combat !== 'shoot'), levels: flag('levels', T.combat !== 'shoot') }
  // Оружие стрельбы: до трёх, первое в руках с начала, остальные лежат в главах.
  let rawW = own(raw, 'weapons')
  if (rawW !== undefined && !Array.isArray(rawW)) { warn('weapons must be a list'); rawW = undefined }
  if (rawW && rawW.length > MAX_WEAPONS) warn('weapons: at most ' + MAX_WEAPONS)
  const wl = (rawW || []).slice(0, MAX_WEAPONS).map((g, i) => {
    if (!isObj(g)) { warn('weapons[' + i + '] must be an object'); return null }
    let type = typeof own(g, 'type') === 'string' ? g.type.toLowerCase() : ''
    type = own(GUN_ALIAS, type) || type
    if (!GUN_TYPES.includes(type)) { warn('weapons[' + i + '].type: unknown "' + String(own(g, 'type')).slice(0, 20) + '", use ' + GUN_TYPES.join(' ')); return null }
    return { type, name: cleanText(own(g, 'name'), 22) || N.guns[GUN_TYPES.indexOf(type)] }
  }).filter((g, i, l) => g && l.findIndex((q) => q && q.type === g.type) === i)
  T.weapons = T.combat === 'melee' ? [] : wl.length ? wl : GUN_TYPES.map((type, i) => ({ type, name: N.guns[i] }))

  // Герой.
  const h = isObj(own(raw, 'hero')) ? raw.hero : (own(raw, 'hero') !== undefined && warn('hero must be an object'), {})
  let weapon = typeof own(h, 'weapon') === 'string' ? h.weapon.toLowerCase() : isObj(own(h, 'look')) && typeof own(h.look, 'weapon') === 'string' ? h.look.weapon.toLowerCase() : K.hero.weapon
  weapon = own(WEAPON_ALIAS, weapon) || weapon
  if (!WEAPON_TYPES.includes(weapon)) { warn('hero.weapon: unknown "' + String(weapon).slice(0, 20) + '", use ' + WEAPON_TYPES.join(' ')); weapon = K.hero.weapon }
  T.hero = {
    name: cleanText(own(h, 'name'), 24) || N.hero, weapon,
    hp: Math.round(num(own(h, 'hp'), HERO_STATS.hp, 40, 400)), damage: Math.round(num(own(h, 'damage'), HERO_STATS.damage, 4, 60)), speed: num(own(h, 'speed'), HERO_STATS.speed, 3, 7),
    look: cleanLook(own(h, 'look'), { ...K.hero.look, weapon }, warn, 'hero.look'),
  }
  // В руках на рисунке героя: оружие ближнего боя. У шутера руки пустые: ствол рисует вид отдельным спрайтом
  // (свой у пистолета, автомата и дробовика, смотрит в сторону прицела).
  T.hero.look.weapon = T.combat === 'shoot' ? 'none' : weapon
  const heroPx = own(h, 'px') !== undefined ? cleanPx(h.px, warn, 'hero.px') : null
  if (heroPx) T.hero.px = heroPx
  if (T.hero.look.body !== 'human' && T.hero.look.body !== 'undead' && T.hero.look.body !== 'robot') { warn('hero.look.body: the hero is human, undead or robot'); T.hero.look.body = 'human' }

  // Враги: до шести, каждый своей роли и тела; пусто или битое: набор эпохи.
  const cleanFoe = (f, i, where) => {
    const d = K.foes[i % K.foes.length]
    if (!isObj(f)) { warn(where + ' must be an object'); f = {} }
    let role = own(f, 'role')
    if (role === undefined) role = d[0]; else if (!ROLES.includes(role)) { warn(where + '.role: unknown "' + String(role).slice(0, 20) + '", use ' + ROLES.join(' ')); role = d[0] }
    const st = ROLE_STATS[role], px = (() => { const ws = []; const v = own(f, 'px') !== undefined ? cleanPx(f.px, (w) => ws.push(w), where + '.px') : null; ws.forEach(warn); return v })()
    return {
      ...(px ? { px } : {}), role, name: cleanText(own(f, 'name'), 24) || N.foes[i % N.foes.length],
      hp: Math.round(num(own(f, 'hp'), st.hp, 8, 600)), speed: num(own(f, 'speed'), st.speed, 0.8, 6), damage: Math.round(num(own(f, 'damage'), st.damage, 2, 60)),
      look: cleanLook(own(f, 'look'), { body: d[1], color: d[2], weapon: role === 'shooter' && d[3] === 'none' ? 'none' : d[3] }, warn, where + '.look'),
    }
  }
  const rawFoes = own(raw, 'enemies')
  if (rawFoes !== undefined && !Array.isArray(rawFoes)) warn('enemies must be a list')
  const listed = Array.isArray(rawFoes) ? rawFoes.slice(0, MAX_ENEMIES) : []
  if (Array.isArray(rawFoes) && rawFoes.length > MAX_ENEMIES) warn('enemies: at most ' + MAX_ENEMIES)
  T.enemies = listed.length ? listed.map((f, i) => cleanFoe(f, i, 'enemies[' + i + ']')) : K.foes.slice(0, 4).map((d, i) => cleanFoe({}, i, 'enemies[' + i + ']'))

  // Вожак: общий (boss) и свой у главы (chapters[i].boss).
  const cleanBoss = (b, i, where) => {
    if (!isObj(b)) { if (b !== undefined) warn(where + ' must be an object'); b = {} }
    let moves = own(b, 'moves')
    if (moves !== undefined && !Array.isArray(moves)) { warn(where + '.moves must be a list'); moves = undefined }
    if (moves) { const bad = moves.filter((m) => !MOVES.includes(m)); if (bad.length) warn(where + '.moves: unknown "' + String(bad[0]).slice(0, 20) + '", use ' + MOVES.join(' ')); moves = [...new Set(moves.filter((m) => MOVES.includes(m)))] }
    const px = (() => { const ws = []; const v = own(b, 'px') !== undefined ? cleanPx(b.px, (w) => ws.push(w), where + '.px') : null; ws.forEach(warn); return v })()
    return {
      ...(px ? { px } : {}), name: cleanText(own(b, 'name'), 28) || N.boss[i % N.boss.length], hp: Math.round(num(own(b, 'hp'), BOSS_STATS.hp, 80, 4000)), damage: Math.round(num(own(b, 'damage'), BOSS_STATS.damage, 4, 80)),
      size: num(own(b, 'size'), BOSS_STATS.size, 1.4, 3), moves: moves && moves.length ? moves : BOSS_MOVES[i % BOSS_MOVES.length].slice(),
      look: cleanLook(own(b, 'look'), K.boss, warn, where + '.look'),
    }
  }
  const boss0 = own(raw, 'boss')

  // Главы.
  let rawCh = own(raw, 'chapters')
  if (rawCh !== undefined && !Array.isArray(rawCh)) { if (typeof rawCh === 'number') rawCh = Array.from({ length: Math.round(num(rawCh, 3, 1, MAX_CHAPTERS)) }, () => ({})); else { warn('chapters must be a list'); rawCh = undefined } }
  if (Array.isArray(rawCh) && rawCh.length > MAX_CHAPTERS) { warn('chapters: at most ' + MAX_CHAPTERS); rawCh = rawCh.slice(0, MAX_CHAPTERS) }
  const chs = Array.isArray(rawCh) && rawCh.length ? rawCh : [{}, {}, {}]
  T.chapters = chs.map((c, i) => {
    const where = 'chapters[' + i + ']'
    if (!isObj(c)) { warn(where + ' must be an object'); c = {} }
    const pick = (k, list, d) => { const v = own(c, k); if (v === undefined) return d; if (list.includes(v)) return v; warn(where + '.' + k + ': unknown "' + String(v).slice(0, 20) + '", use ' + list.join(' ')); return d }
    const map = pick('map', MAPS, K.maps[i % K.maps.length]), time = pick('time', TIMES, K.times[i % K.times.length])
    // Задание: kill N врагов, find N предметов, boss сразу к вожаку.
    const q = isObj(own(c, 'quest')) ? c.quest : (own(c, 'quest') !== undefined && warn(where + '.quest must be an object'), {})
    let type = own(q, 'type')
    if (type === undefined) type = QUESTS[i % 2]; else if (!QUESTS.includes(type)) { warn(where + '.quest.type: unknown "' + String(type).slice(0, 20) + '", use ' + QUESTS.join(' ')); type = 'kill' }
    const quest = { type, count: type === 'boss' ? 0 : Math.round(num(own(q, 'count'), type === 'kill' ? 12 + i * 3 : 3, 1, type === 'kill' ? 40 : 6)), name: cleanText(own(q, 'name'), 24) || (type === 'find' ? N.quest : '') }
    // Какие враги темы живут в главе: индексы или имена; пусто: все, в первой главе без громилы, если врагов хватает.
    let foes = own(c, 'enemies')
    if (foes !== undefined && !Array.isArray(foes)) { warn(where + '.enemies must be a list of indexes or names'); foes = undefined }
    let ids = (foes || []).map((v) => (typeof v === 'number' ? v | 0 : T.enemies.findIndex((e) => e.name === v))).filter((k) => k >= 0 && k < T.enemies.length)
    if (foes && foes.length && !ids.length) warn(where + '.enemies: no such enemies')
    if (!ids.length) { ids = T.enemies.map((e, k) => k); if (i === 0 && chs.length > 1) { const soft = ids.filter((k) => T.enemies[k].role !== 'tank'); if (soft.length >= 2) ids = soft } }
    const b = own(c, 'boss') !== undefined ? own(c, 'boss') : boss0
    return { name: cleanText(own(c, 'name'), 32) || N.maps[i % N.maps.length], map, time, quest, enemies: [...new Set(ids)], boss: cleanBoss(b, i, own(c, 'boss') !== undefined ? where + '.boss' : 'boss') }
  })

  // Имена добычи на языке игры.
  const L0 = isObj(own(raw, 'loot')) ? raw.loot : {}
  const names = (k) => { const v = own(L0, k); if (v === undefined) return N[k].slice(); if (!Array.isArray(v)) { warn('loot.' + k + ' must be a list of names'); return N[k].slice() } const out = v.map((s) => cleanText(s, 22)).filter(Boolean).slice(0, 6); return out.length ? out : N[k].slice() }
  T.loot = { weapon: names('weapon'), armor: names('armor'), amulet: names('amulet') }

  // Тексты: тема пишет свои строки сюжета, слова экрана по языку.
  const X = { ...TEXTS[lang] }, rt = own(raw, 'texts')
  if (rt !== undefined && !isObj(rt)) warn('texts must be an object')
  if (isObj(rt)) for (const k of Object.keys(rt)) { if (!THEME_TEXTS.includes(k)) { warn('texts.' + k.slice(0, 20) + ': unknown key, use ' + THEME_TEXTS.join(' ')); continue } const t = cleanText(rt[k], 90); if (t) X[k] = t }
  T.texts = X
  // Звук события: путь, список вариантов или, у shot, таблица по типу оружия (genre-sounds.js).
  const rs = own(raw, 'sounds')
  if (rs !== undefined && !isObj(rs)) warn('sounds must be an object')
  T.sounds = cleanSounds(rs, SOUND_KEYS, warn, { shot: GUN_TYPES })
  return { theme: T, warnings }
}

export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  return { ok: warnings.length === 0, theme, warnings }
}

// Строка задания главы для экрана: по этапу (задание, вожак, сундук).
export function goalLine(T, ch, stage, have, need) {
  const X = T.texts, C = T.chapters[ch] || T.chapters[0]
  if (stage === 'chest') return X.qChest
  if (stage === 'boss' || C.quest.type === 'boss') return fill(X.qBoss, { name: C.boss.name })
  return C.quest.type === 'find' ? fill(X.qFind, { name: C.quest.name, n: have | 0, m: need == null ? C.quest.count : need }) : fill(X.qKill, { n: have | 0, m: need == null ? C.quest.count : need })
}
