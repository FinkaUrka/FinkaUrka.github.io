/*
 * genre-side-theme.js: тема движка «2D, вид сбоку» (genre-side.js): платформер (mode: 'platform'), бегущий раннер
 * ('run') и бег со стрельбой ('gun').
 *
 * Тему пишет агент-модель (данные, а не код): режим, цель, мир (сколько уровней, форма уровней, что внизу пропастей,
 * препятствия, сложность), герой (вид, способности, жизни), враги, босс, предмет сбора, оружие эпохи, свои уровни
 * строками, тексты, музыка, звуки. normalizeTheme(raw) никогда не бросает: битое и пустое заменяет значениями
 * сеттинга и режима и пишет замечания (warnings). checkTheme(raw) то же для тестов и проверки агента.
 * Свои фигуры героя, врагов и босса: px { rows, pal, frames } (пиксельный рисунок строками, как Golem.px) или
 * look.kit (рисунок look2d: hero enemy ship); свой вид монет coin { kind, px, color, name }; выход world.exit
 * (дверь, портал, флаг) и world.exitColor. Подсказки управления и кнопки телефона по способностям героя
 * (controlsOf). Без Phaser и DOM: тесты гоняют на голом node.
 */

import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
// real (04.12): листы героев и врагов как сняты, без обводки, приглушённый цвет
export const STYLES = ['toon', 'real', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert', 'hell']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const MODES = ['platform', 'run', 'gun']
export const GOALS = { platform: ['exit', 'collect', 'boss', 'time'], run: ['distance', 'collect', 'endless'], gun: ['boss', 'exit', 'kills'] }
// Форма уровней: смесь, холмы, острова над пропастью, пещеры с потолком, башни с лестницами и пружинами.
export const LAYOUTS = ['mixed', 'hills', 'islands', 'caves', 'towers']
// Что внизу пропастей: пустота, лава, вода, кислота, шипы. Касание стоит сердца и возвращает к контрольной точке.
export const HAZARDS = ['pit', 'lava', 'water', 'acid', 'spikes']
// Препятствия: шипы, движущиеся и падающие платформы, лестницы (лианы), кирпичи (разбить головой), пружины;
// раннер: барьеры (перепрыгнуть), перекладины (подкат), ускорители; бег со стрельбой: ящики-укрытия.
export const OBSTACLES = ['spikes', 'moving', 'falling', 'ladders', 'bricks', 'springs', 'hurdles', 'bars', 'boosts', 'crates']
export const ABILITIES = ['double', 'dash', 'attack', 'shoot']
export const HERO_KINDS = ['human', 'animal', 'robot', 'blob']
export const HELMETS = ['none', 'knight', 'cap', 'hood', 'mask', 'space', 'crown', 'horns', 'witch', 'band']
export const EARS = ['cat', 'fox', 'bunny', 'bear', 'mouse']
export const MELEE = ['sword', 'axe', 'spear', 'staff', 'hammer', 'claws', 'dagger', 'wand']
// Враги: ходит, прыгает, летает, стреляет, бросается, колючий (сверху не прыгнуть, только атакой или выстрелом).
export const FOES = ['walker', 'hopper', 'flyer', 'shooter', 'charger', 'spiky']
export const BODIES = ['blob', 'beast', 'bug', 'bird', 'fish', 'robot', 'drone', 'ghost', 'soldier', 'skeleton', 'plant', 'mouse', 'rat']
export const MOVES = ['charge', 'jump', 'shoot', 'summon', 'rain', 'fly']
export const ITEMS = ['gem', 'star', 'crystal', 'key', 'shell', 'apple', 'mushroom', 'orb', 'chip']
// Выход уровня (world.exit): дверь в стиле сеттинга, портал, флаг. Без поля как было: портал в космосе, киберпанке,
// ретро и фэнтези, дверь в остальных.
export const EXITS = ['door', 'portal', 'flag']
// Вид монет (coin.kind): монета набора или предмет из списка набора; своя картинка строками в coin.px.
export const COIN_KINDS = ['coin', ...ITEMS]
export const KITS = ['hero', 'enemy', 'ship']
export const SOUND_KEYS = ['jump', 'land', 'coin', 'item', 'stomp', 'attack', 'shoot', 'hit', 'kill', 'hurt', 'fall', 'checkpoint', 'brick', 'spring', 'dash', 'slide', 'enemyShot', 'boss', 'bossHit', 'explode', 'win', 'lose', 'step']

// Оружие бега со стрельбой (по образцу M.guns из blocks.js: темп по часам, обойма, перезарядка сама, когда пусто;
// числа как у genre-topdown). shot: вид выстрела juice2d (pistol rifle shotgun laser musket blunderbuss bow).
export const GUNS = {
  pistol: { shot: 'pistol', dmg: 22, rate: 4, mag: 12, reload: 0.9, speed: 22, spread: 0.03, pellets: 1 },
  rifle: { shot: 'rifle', dmg: 16, rate: 9, mag: 30, reload: 1.3, speed: 26, spread: 0.05, pellets: 1 },
  shotgun: { shot: 'shotgun', dmg: 13, rate: 1.4, mag: 6, reload: 1.4, speed: 20, spread: 0.2, pellets: 6 },
  laser: { shot: 'laser', dmg: 20, rate: 5.5, mag: 20, reload: 1.1, speed: 30, spread: 0.02, pellets: 1 },
  blaster: { shot: 'laser', dmg: 26, rate: 4.5, mag: 16, reload: 1, speed: 26, spread: 0.03, pellets: 1 },
  plasma: { shot: 'laser', dmg: 14, rate: 1.8, mag: 8, reload: 1.3, speed: 18, spread: 0.15, pellets: 5 },
  launcher: { shot: 'shotgun', dmg: 70, rate: 1.2, mag: 4, reload: 1.6, speed: 16, spread: 0.02, pellets: 1, blast: 2.2 },
  musket: { shot: 'musket', dmg: 60, rate: 1.6, mag: 1, reload: 0.6, speed: 24, spread: 0.02, pellets: 1 },
  bow: { shot: 'bow', dmg: 30, rate: 2.8, mag: 1, reload: 0.25, speed: 20, spread: 0.02, pellets: 1 },
  crossbow: { shot: 'bow', dmg: 48, rate: 1.6, mag: 1, reload: 0.5, speed: 24, spread: 0.01, pellets: 1 },
  harpoon: { shot: 'bow', dmg: 40, rate: 2, mag: 1, reload: 0.4, speed: 18, spread: 0.01, pellets: 1 },
  staff: { shot: 'laser', dmg: 32, rate: 2.6, mag: 8, reload: 1.1, speed: 18, spread: 0.02, pellets: 1, blast: 1.5 },
}
export const GUN_TYPES = Object.keys(GUNS)

// Тексты по умолчанию; {n} {name} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    level: 'Уровень {n}', lives: 'Жизни', coins: 'Монеты', distance: 'Метры', time: 'Время', kills: 'Враги', best: 'Рекорд', score: 'Очки',
    play: 'Играть', next: 'Дальше', retry: 'Ещё раз', menu: 'В меню',
    cleared: 'Уровень пройден', lost: 'Жизни кончились', outTime: 'Время вышло', win: 'Победа!', lose: 'Не вышло',
    checkpoint: 'Контрольная точка', boss: 'Босс!', bossDown: 'Босс повержен!', go: 'Вперёд!', need: 'Собери ещё: {n}', wave: 'Волна {n}', clear: 'Чисто! Вперёд',
    weapon: 'Новое оружие: {name}', reload: 'Перезарядка', record: 'Рекорд: {n} м', newRecord: 'Новый рекорд!', medal: 'Отметка {n} м!',
    intro_platform: 'Беги, прыгай, топчи врагов и доберись до цели', intro_run: 'Беги без остановки: прыгай и подкатывайся', intro_gun: 'Пробивайся вперёд с оружием в руках',
    g_exit: 'Дойди до выхода', g_collect: 'Собери {n}: {name}', g_boss: 'Победи босса: {name}', g_time: 'Дойди до выхода за {n} с', g_distance: 'Пробеги {n} м', g_endless: 'Беги как можно дальше', g_kills: 'Победи врагов: {n}',
    keys_platform: ['← → или A D: бег, пробел или ↑: прыжок (в воздухе ещё раз)', '↑ ↓ у лестницы: лезть, J: удар, Shift: рывок', 'Прыгай врагам на голову, колючих бей'],
    touch_platform: ['Джойстик слева: бег и лестницы', 'Кнопки справа: прыжок, удар, рывок', 'Прыгай врагам на голову'],
    keys_run: ['Бег сам', 'Пробел или ↑: прыжок, ↓ или S: подкат', 'Собирай монеты, не врезайся'],
    touch_run: ['Бег сам', 'Кнопка справа: прыжок, слева: подкат', 'Собирай монеты, не врезайся'],
    keys_gun: ['← → или A D: бег, пробел: прыжок', 'J или X: огонь, ↓: присесть за укрытием', 'Волны врагов идут навстречу'],
    touch_gun: ['Джойстик слева: бег, вниз: присесть', 'Кнопки справа: огонь и прыжок', 'Волны врагов идут навстречу'],
  },
  en: {
    level: 'Level {n}', lives: 'Lives', coins: 'Coins', distance: 'Meters', time: 'Time', kills: 'Enemies', best: 'Best', score: 'Score',
    play: 'Play', next: 'Next', retry: 'Try again', menu: 'Menu',
    cleared: 'Level complete', lost: 'Out of lives', outTime: 'Time is up', win: 'Victory!', lose: 'Not this time',
    checkpoint: 'Checkpoint', boss: 'Boss!', bossDown: 'Boss defeated!', go: 'Go!', need: 'Collect {n} more', wave: 'Wave {n}', clear: 'Clear! Move on',
    weapon: 'New weapon: {name}', reload: 'Reloading', record: 'Best: {n} m', newRecord: 'New record!', medal: '{n} m mark!',
    intro_platform: 'Run, jump, stomp enemies and reach the goal', intro_run: 'Keep running: jump and slide', intro_gun: 'Fight your way forward, weapon in hand',
    g_exit: 'Reach the exit', g_collect: 'Collect {n}: {name}', g_boss: 'Defeat the boss: {name}', g_time: 'Reach the exit in {n} s', g_distance: 'Run {n} m', g_endless: 'Run as far as you can', g_kills: 'Defeat enemies: {n}',
    keys_platform: ['← → or A D: run, Space or ↑: jump (again in the air)', '↑ ↓ at a ladder: climb, J: attack, Shift: dash', 'Stomp enemies, hit the spiky ones'],
    touch_platform: ['Left stick: run and climb', 'Right buttons: jump, attack, dash', 'Stomp enemies from above'],
    keys_run: ['You run by yourself', 'Space or ↑: jump, ↓ or S: slide', 'Grab coins, do not crash'],
    touch_run: ['You run by yourself', 'Right button: jump, left: slide', 'Grab coins, do not crash'],
    keys_gun: ['← → or A D: run, Space: jump', 'J or X: fire, ↓: duck behind cover', 'Waves of enemies come at you'],
    touch_gun: ['Left stick: run, down: duck', 'Right buttons: fire and jump', 'Waves of enemies come at you'],
  },
  pt: {
    level: 'Nível {n}', lives: 'Vidas', coins: 'Moedas', distance: 'Metros', time: 'Tempo', kills: 'Inimigos', best: 'Recorde', score: 'Pontos',
    play: 'Jogar', next: 'Próximo', retry: 'De novo', menu: 'Menu',
    cleared: 'Nível concluído', lost: 'Acabaram as vidas', outTime: 'O tempo acabou', win: 'Vitória!', lose: 'Não foi dessa vez',
    checkpoint: 'Ponto de controle', boss: 'Chefe!', bossDown: 'Chefe derrotado!', go: 'Vai!', need: 'Junte mais {n}', wave: 'Onda {n}', clear: 'Livre! Em frente',
    weapon: 'Arma nova: {name}', reload: 'Recarregando', record: 'Recorde: {n} m', newRecord: 'Novo recorde!', medal: 'Marca de {n} m!',
    intro_platform: 'Corra, pule, pise nos inimigos e chegue ao objetivo', intro_run: 'Corra sem parar: pule e deslize', intro_gun: 'Abra caminho com a arma na mão',
    g_exit: 'Chegue à saída', g_collect: 'Junte {n}: {name}', g_boss: 'Derrote o chefe: {name}', g_time: 'Chegue à saída em {n} s', g_distance: 'Corra {n} m', g_endless: 'Corra o mais longe possível', g_kills: 'Derrote inimigos: {n}',
    keys_platform: ['← → ou A D: correr, espaço ou ↑: pular (de novo no ar)', '↑ ↓ na escada: subir, J: golpe, Shift: avanço', 'Pise nos inimigos, golpeie os espinhosos'],
    touch_platform: ['Controle à esquerda: correr e subir', 'Botões à direita: pular, golpe, avanço', 'Pise nos inimigos por cima'],
    keys_run: ['Você corre sozinho', 'Espaço ou ↑: pular, ↓ ou S: deslizar', 'Pegue moedas, não bata'],
    touch_run: ['Você corre sozinho', 'Botão à direita: pular, à esquerda: deslizar', 'Pegue moedas, não bata'],
    keys_gun: ['← → ou A D: correr, espaço: pular', 'J ou X: atirar, ↓: abaixar atrás da cobertura', 'Ondas de inimigos vêm até você'],
    touch_gun: ['Controle à esquerda: correr, baixo: abaixar', 'Botões à direita: atirar e pular', 'Ondas de inimigos vêm até você'],
  },
}
// Подсказки управления по способностям героя (разбор игр 27.11: меню обещало «прыжок, удар, рывок», а у героя
// с can: ['double'] на телефоне одна кнопка прыжка). Из кусков собирает controlsOf; TEXTS.keys_* и touch_* выше:
// полный набор, как было, тема получает свои строки (texts.keys_<mode>, texts.touch_<mode>).
export const CONTROLS = {
  ru: {
    run: '← → или A D: бег', jump: 'пробел: прыжок', jumpUp: 'пробел или ↑: прыжок', again: ' (в воздухе ещё раз)', ladder: '↑ ↓ у лестницы: лезть', atk: 'J: удар', dash: 'Shift: рывок',
    stomp: 'Прыгай врагам на голову', hit: ', колючих бей', dodge: ', колючих обходи', stick: 'Джойстик слева: бег', stickL: 'Джойстик слева: бег и лестницы',
    one: 'Кнопка справа: ', many: 'Кнопки справа: ', and: ' и ', b: { jump: 'прыжок', attack: 'удар', dash: 'рывок', fire: 'огонь' },
    self: 'Бег сам', runJump: 'Пробел или ↑: прыжок', slide: '↓ или S: подкат', slideTouch: 'слева: подкат', grab: 'Собирай {c}, не врезайся', coinsWord: 'монеты',
    gunKeys: 'J или X: огонь, ↓: присесть за укрытием', stickDuck: 'Джойстик слева: бег, вниз: присесть', waves: 'Волны врагов идут навстречу',
  },
  en: {
    run: '← → or A D: run', jump: 'Space: jump', jumpUp: 'Space or ↑: jump', again: ' (again in the air)', ladder: '↑ ↓ at a ladder: climb', atk: 'J: attack', dash: 'Shift: dash',
    stomp: 'Stomp enemies from above', hit: ', hit the spiky ones', dodge: ', avoid the spiky ones', stick: 'Left stick: run', stickL: 'Left stick: run and climb',
    one: 'Right button: ', many: 'Right buttons: ', and: ' and ', b: { jump: 'jump', attack: 'attack', dash: 'dash', fire: 'fire' },
    self: 'You run by yourself', runJump: 'Space or ↑: jump', slide: '↓ or S: slide', slideTouch: 'left: slide', grab: 'Grab {c}, do not crash', coinsWord: 'coins',
    gunKeys: 'J or X: fire, ↓: duck behind cover', stickDuck: 'Left stick: run, down: duck', waves: 'Waves of enemies come at you',
  },
  pt: {
    run: '← → ou A D: correr', jump: 'espaço: pular', jumpUp: 'espaço ou ↑: pular', again: ' (de novo no ar)', ladder: '↑ ↓ na escada: subir', atk: 'J: golpe', dash: 'Shift: avanço',
    stomp: 'Pise nos inimigos por cima', hit: ', golpeie os espinhosos', dodge: ', desvie dos espinhosos', stick: 'Controle à esquerda: correr', stickL: 'Controle à esquerda: correr e subir',
    one: 'Botão à direita: ', many: 'Botões à direita: ', and: ' e ', b: { jump: 'pular', attack: 'golpe', dash: 'avanço', fire: 'atirar' },
    self: 'Você corre sozinho', runJump: 'Espaço ou ↑: pular', slide: '↓ ou S: deslizar', slideTouch: 'à esquerda: deslizar', grab: 'Pegue {c}, não bata', coinsWord: 'moedas',
    gunKeys: 'J ou X: atirar, ↓: abaixar atrás da cobertura', stickDuck: 'Controle à esquerda: correr, baixo: abaixar', waves: 'Ondas de inimigos vêm até você',
  },
}

// Кнопки телефона и подсказки управления по режиму и способностям героя: { buttons (Golem.touch), keys, touch }.
// Каждая кнопка есть в подсказке и наоборот; лестницы в подсказке, только если они бывают в уровнях темы.
export function controlsOf(T) {
  const C = CONTROLS[T.lang] || CONTROLS.en, can = (a) => T.hero.can.includes(a), mode = T.mode
  const list = (a) => (a.length === 2 ? a[0] + C.and + a[1] : a.join(', '))
  // Одна кнопка прыжка: «(в воздухе ещё раз)» за ней; у нескольких кнопок строка без пояснения, как было.
  const btn = (acts) => (acts.length > 1 ? C.many + list(acts.map((a) => C.b[a])) : C.one + C.b[acts[0]] + (acts[0] === 'jump' && can('double') ? C.again : ''))
  const coins = T.coin && T.coin.name ? T.coin.name.charAt(0).toLowerCase() + T.coin.name.slice(1) : C.coinsWord
  if (mode === 'run') {
    const right = ['jump'].concat(can('attack') ? ['attack'] : [])
    return {
      buttons: [{ action: 'jump', icon: 'jump', size: 92 }, { action: 'down', icon: 'down', side: 'left', size: 84 }].concat(can('attack') ? [{ action: 'attack', icon: 'punch' }] : []),
      keys: [C.self, C.runJump + (can('double') ? C.again : '') + ', ' + C.slide + (can('attack') ? ', ' + C.atk : ''), fill(C.grab, { c: coins })],
      touch: [C.self, btn(right) + ', ' + C.slideTouch, fill(C.grab, { c: coins })],
    }
  }
  if (mode === 'gun') {
    const right = ['fire', 'jump'].concat(can('dash') ? ['dash'] : [])
    return {
      buttons: [{ action: 'fire', icon: 'fire', size: 88 }, { action: 'jump', icon: 'jump' }].concat(can('dash') ? [{ action: 'dash', icon: 'dash' }] : []),
      keys: [C.run + ', ' + C.jump + (can('double') ? C.again : ''), C.gunKeys + (can('dash') ? ', ' + C.dash : ''), C.waves],
      touch: [C.stickDuck, btn(right), C.waves],
    }
  }
  const ladders = T.world.obstacles.includes('ladders') || T.levels.some((l) => l && l.rows && l.rows.some((r) => r.includes('H')))
  const right = ['jump'].concat(can('attack') ? ['attack'] : [], can('dash') ? ['dash'] : [])
  const spiky = T.enemies.some((f) => f.kind === 'spiky') ? (can('attack') ? C.hit : C.dodge) : ''
  const second = [ladders ? C.ladder : '', can('attack') ? C.atk : '', can('dash') ? C.dash : ''].filter(Boolean).join(', ')
  return {
    buttons: [{ action: 'jump', icon: 'jump', size: 90 }].concat(can('attack') ? [{ action: 'attack', icon: T.hero.look.weapon === 'claws' ? 'punch' : 'special' }] : [], can('dash') ? [{ action: 'dash', icon: 'dash' }] : []),
    keys: [C.run + ', ' + C.jumpUp + (can('double') ? C.again : '')].concat(second ? [second] : [], [C.stomp + spiky]),
    touch: [ladders ? C.stickL : C.stick, btn(right), C.stomp + spiky],
  }
}

// Ключи, которые тема может переписать своими словами.
const TEXT_KEYS = ['intro', 'win', 'lose', 'cleared', 'lost', 'checkpoint', 'boss', 'bossDown', 'go', 'clear']
const NAMES = {
  hero: { ru: 'Герой', en: 'Hero', pt: 'Herói' },
  boss: { ru: 'Главарь', en: 'Warlord', pt: 'Chefão' },
  item: { gem: ['кристаллы', 'gems', 'gemas'], star: ['звёзды', 'stars', 'estrelas'], crystal: ['кристаллы', 'crystals', 'cristais'], key: ['ключи', 'keys', 'chaves'], shell: ['ракушки', 'shells', 'conchas'], apple: ['яблоки', 'apples', 'maçãs'], mushroom: ['грибы', 'mushrooms', 'cogumelos'], orb: ['сферы', 'orbs', 'orbes'], chip: ['чипы', 'chips', 'chips'] },
  foe: {
    walker: ['Бродяга', 'Walker', 'Andarilho'], hopper: ['Прыгун', 'Hopper', 'Saltador'], flyer: ['Летун', 'Flyer', 'Voador'],
    shooter: ['Стрелок', 'Shooter', 'Atirador'], charger: ['Таран', 'Charger', 'Investidor'], spiky: ['Колючка', 'Spiky', 'Espinhoso'],
  },
  gun: {
    pistol: ['Пистолет', 'Pistol', 'Pistola'], rifle: ['Винтовка', 'Rifle', 'Rifle'], shotgun: ['Дробовик', 'Shotgun', 'Escopeta'], laser: ['Лазер', 'Laser', 'Laser'],
    blaster: ['Бластер', 'Blaster', 'Blaster'], plasma: ['Плазмомёт', 'Plasma gun', 'Plasma'], launcher: ['Ракетница', 'Launcher', 'Lança-foguetes'], musket: ['Мушкет', 'Musket', 'Mosquete'],
    bow: ['Лук', 'Bow', 'Arco'], crossbow: ['Арбалет', 'Crossbow', 'Besta'], harpoon: ['Гарпун', 'Harpoon', 'Arpão'], staff: ['Посох', 'Staff', 'Cajado'],
  },
}
const LI = { ru: 0, en: 1, pt: 2 }

// Набор сеттинга: герой, враги (вид тела по роли), босс, предмет, низ пропастей, оружие эпохи, музыка.
const KIT = {
  nature: { hero: { kind: 'human', color: '#3f9b4a', helmet: 'cap', weapon: 'sword' }, body: { walker: 'blob', hopper: 'blob', flyer: 'bird', shooter: 'plant', charger: 'beast', spiky: 'bug' }, boss: 'beast', item: 'apple', hazard: 'water', guns: ['bow', 'crossbow'], music: 'adventure' },
  medieval: { hero: { kind: 'human', color: '#3a6fd8', helmet: 'knight', weapon: 'sword', cape: '#c73a44' }, body: { walker: 'skeleton', hopper: 'blob', flyer: 'bird', shooter: 'soldier', charger: 'beast', spiky: 'bug' }, boss: 'soldier', item: 'gem', hazard: 'spikes', guns: ['crossbow', 'musket'], music: 'medieval' },
  fantasy: { hero: { kind: 'human', color: '#8a5ad8', helmet: 'witch', weapon: 'wand' }, body: { walker: 'blob', hopper: 'blob', flyer: 'ghost', shooter: 'plant', charger: 'beast', spiky: 'bug' }, boss: 'ghost', item: 'crystal', hazard: 'acid', guns: ['staff', 'bow'], music: 'adventure' },
  cyberpunk: { hero: { kind: 'human', color: '#22c8e8', helmet: 'mask', weapon: 'dagger' }, body: { walker: 'robot', hopper: 'robot', flyer: 'drone', shooter: 'soldier', charger: 'beast', spiky: 'robot' }, boss: 'robot', item: 'chip', hazard: 'acid', guns: ['blaster', 'plasma', 'laser'], music: 'race' },
  retro: { hero: { kind: 'robot', color: '#ff8fb1', helmet: 'none', weapon: 'hammer' }, body: { walker: 'robot', hopper: 'blob', flyer: 'drone', shooter: 'robot', charger: 'robot', spiky: 'bug' }, boss: 'robot', item: 'star', hazard: 'pit', guns: ['laser', 'blaster'], music: 'retro' },
  modern: { hero: { kind: 'human', color: '#e0772f', helmet: 'cap', weapon: 'hammer' }, body: { walker: 'soldier', hopper: 'beast', flyer: 'drone', shooter: 'soldier', charger: 'beast', spiky: 'robot' }, boss: 'robot', item: 'star', hazard: 'pit', guns: ['pistol', 'rifle', 'shotgun'], music: 'hyper' },
  space: { hero: { kind: 'human', color: '#e8eef8', helmet: 'space', weapon: 'sword' }, body: { walker: 'bug', hopper: 'blob', flyer: 'drone', shooter: 'robot', charger: 'bug', spiky: 'bug' }, boss: 'bug', item: 'crystal', hazard: 'acid', guns: ['laser', 'plasma', 'launcher'], music: 'space' },
  underwater: { hero: { kind: 'human', color: '#ff9a3c', helmet: 'space', weapon: 'spear' }, body: { walker: 'bug', hopper: 'blob', flyer: 'fish', shooter: 'plant', charger: 'fish', spiky: 'blob' }, boss: 'fish', item: 'shell', hazard: 'spikes', guns: ['harpoon'], music: 'adventure' },
  desert: { hero: { kind: 'human', color: '#d9a441', helmet: 'hood', weapon: 'sword' }, body: { walker: 'skeleton', hopper: 'bug', flyer: 'bird', shooter: 'soldier', charger: 'beast', spiky: 'bug' }, boss: 'bug', item: 'gem', hazard: 'pit', guns: ['musket', 'rifle'], music: 'adventure' },
  hell: { hero: { kind: 'human', color: '#a3242c', skin: '#b5382f', helmet: 'horns', weapon: 'sword', cape: '#2a0e16' }, body: { walker: 'beast', hopper: 'blob', flyer: 'ghost', shooter: 'skeleton', charger: 'beast', spiky: 'bug' }, boss: 'beast', item: 'crystal', hazard: 'lava', guns: ['staff', 'crossbow'], music: 'horror' },
}
const FOE_COLORS = { walker: '#6bbf3a', hopper: '#4fb0e8', flyer: '#9b6bff', shooter: '#e85a4f', charger: '#c9733a', spiky: '#8a8fa0' }
const RODENT = { mouse: '#a7a7b6', rat: '#6f6773' }
// Состав врагов по режиму, если тема не дала своих.
const DEF_FOES = { platform: ['walker', 'hopper', 'flyer', 'spiky'], run: ['walker', 'flyer', 'spiky'], gun: ['shooter', 'charger', 'flyer', 'walker'] }
const DEF_MOVES = { platform: ['charge', 'jump', 'summon'], run: ['charge', 'jump'], gun: ['shoot', 'charge', 'rain', 'summon'] }
const DEF_GOAL = { platform: 'exit', run: 'distance', gun: 'boss' }
const DEF_LEVELS = { platform: 4, run: 3, gun: 3 }
const DEF_OBST = { platform: ['spikes', 'moving', 'falling', 'ladders', 'bricks', 'springs'], run: ['hurdles', 'bars', 'spikes', 'springs', 'boosts'], gun: ['crates', 'spikes', 'moving', 'ladders'] }
const DEF_CAN = { platform: ['double', 'attack'], run: ['double'], gun: ['shoot'] }
const TITLE = { platform: { ru: 'Прыг-скок', en: 'Jump Quest', pt: 'Salto Aventura' }, run: { ru: 'Бегом!', en: 'Dash Run', pt: 'Corrida' }, gun: { ru: 'Огонь и бег', en: 'Run and Gun', pt: 'Corre e Atira' } }

const DASH = /\s*[—–]\s*/g
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const int = (v, d, a, b) => Math.round(num(v, d, a, b))
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
const pick = (v, list) => (typeof v === 'string' && list.includes(v) ? v : undefined)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
function keyList(raw, list, def, warn, where) {
  if (raw === undefined) return def.slice()
  if (!Array.isArray(raw)) { warn(where + ': a list is expected'); return def.slice() }
  const out = []
  for (const k of raw) { if (list.includes(k)) { if (!out.includes(k)) out.push(k) } else warn(where + ': unknown "' + String(k).slice(0, 20) + '"') }
  return out
}

// Своя фигура: пиксельный рисунок строками { rows, pal, frames? } (как Golem.px.sprite): строки одной длины до 48,
// «.» и пробел пусто, остальные знаки из pal ('#hex'). frames: до 4 кадров (шаг, полёт). Битое: null и замечание.
export function cleanPx(raw, warn, where) {
  if (raw === undefined || raw === null) return null
  if (!isObj(raw)) { warn(where + ': { rows, pal } expected'); return null }
  const pal = {}
  if (isObj(raw.pal)) for (const [k, v] of Object.entries(raw.pal)) { if (k.length === 1 && k !== '.' && k !== ' ' && color(v)) pal[k] = color(v); else warn(where + '.pal.' + k.slice(0, 4) + ': one char to #hex') }
  const okRows = (rows) => Array.isArray(rows) && rows.length >= 4 && rows.length <= 48 && rows.every((r) => typeof r === 'string' && r.length >= 3 && r.length <= 48 && r.length === rows[0].length) && rows.every((r) => [...r].every((ch) => ch === '.' || ch === ' ' || pal[ch]))
  const frames = (Array.isArray(raw.frames) ? raw.frames : [raw.rows]).slice(0, 4).filter((f, i) => { if (okRows(f)) return true; warn(where + (Array.isArray(raw.frames) ? '.frames[' + i + ']' : '.rows') + ': 4 to 48 rows of equal length (3 to 48), chars from pal or .'); return false })
  if (!frames.length || !Object.keys(pal).length) { if (frames.length) warn(where + '.pal: empty'); return null }
  if (frames.some((f) => f.length !== frames[0].length || f[0].length !== frames[0][0].length)) { warn(where + '.frames: all frames of one size'); return null }
  return { frames, pal }
}

function cleanLook(raw, def, warn, where, hero) {
  const lk = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn(where + ': an object is expected')
  const out = {}
  if (lk.kit !== undefined) { const k = pick(lk.kit, KITS); if (k) out.kit = k; else warn(where + '.kit: hero enemy ship') }
  if (hero) {
    out.kind = pick(lk.kind, HERO_KINDS) || (lk.kind !== undefined && warn(where + '.kind: human animal robot blob'), def.kind)
    out.helmet = pick(lk.helmet, HELMETS) || (lk.helmet !== undefined && warn(where + '.helmet: unknown'), def.helmet || 'none')
    out.weapon = pick(lk.weapon, MELEE) || (lk.weapon !== undefined && warn(where + '.weapon: ' + MELEE.join(' ')), def.weapon || 'sword')
    if (lk.ears !== undefined || out.kind === 'animal') out.ears = pick(lk.ears, EARS) || (lk.ears !== undefined && warn(where + '.ears: ' + EARS.join(' ')), 'cat')
    const cape = lk.cape === true ? '#c73a44' : color(lk.cape) || (lk.cape === undefined ? def.cape : undefined)
    if (cape) out.cape = cape
  } else {
    out.body = pick(lk.body, BODIES) || (lk.body !== undefined && warn(where + '.body: ' + BODIES.join(' ')), def.body)
  }
  // Грызун без своего цвета серый, а не цвета роли врага.
  out.color = color(lk.color) || (lk.color !== undefined && warn(where + '.color: #hex expected'), (!hero && RODENT[out.body]) || def.color)
  for (const k of ['skin', 'hair', 'accent']) { const c = color(lk[k]); if (c) out[k] = c; else if (lk[k] !== undefined) warn(where + '.' + k + ': #hex expected') }
  if (lk.horns) out.horns = true
  return out
}

function cleanGoal(raw, mode, warn) {
  const g = typeof raw === 'string' ? { type: raw } : isObj(raw) ? raw : {}
  if (raw !== undefined && typeof raw !== 'string' && !isObj(raw)) warn('goal: an object { type } is expected')
  const type = pick(g.type, GOALS[mode]) || (g.type !== undefined && warn('goal.type: ' + GOALS[mode].join(' ') + ' for mode ' + mode), DEF_GOAL[mode])
  const out = { type }
  if (type === 'collect') out.count = int(g.count, mode === 'run' ? 12 : 8, 3, 40)
  if (type === 'time') out.time = int(g.time, 70, 30, 300)
  if (type === 'distance') out.distance = int(g.distance, 300, 100, 2000)
  if (type === 'endless') out.distance = int(g.distance, 600, 100, 5000)
  if (type === 'kills') out.count = int(g.count, 20, 5, 120)
  return out
}

function cleanFoes(raw, mode, kit, lang, warn) {
  const def = DEF_FOES[mode].map((kind) => ({ kind }))
  let list = def
  if (raw !== undefined) {
    if (!Array.isArray(raw) || !raw.length) warn('enemies: a list of 1 to 5 is expected')
    else list = raw.slice(0, 5)
  }
  const out = []
  list.forEach((f, i) => {
    const o = typeof f === 'string' ? { kind: f } : isObj(f) ? f : null
    if (!o) return warn('enemies[' + i + ']: skipped')
    const kind = pick(o.kind, FOES) || (o.kind !== undefined && warn('enemies[' + i + '].kind: ' + FOES.join(' ')), FOES[i % 4])
    out.push({
      kind, name: cleanText(o.name, 24) || NAMES.foe[kind][LI[lang]],
      look: cleanLook(o.look, { body: kit.body[kind], color: FOE_COLORS[kind] }, warn, 'enemies[' + i + '].look', false),
      px: cleanPx(o.px, warn, 'enemies[' + i + '].px'), hp: num(o.hp, 1, 0.3, 5), speed: num(o.speed, 1, 0.4, 2),
    })
  })
  if (!out.length) return def.map((d) => ({ kind: d.kind, name: NAMES.foe[d.kind][LI[lang]], look: { body: kit.body[d.kind], color: FOE_COLORS[d.kind] }, px: null, hp: 1, speed: 1 }))
  // Бег со стрельбой без стрелков скучен: стрелок добавляется сам.
  if (mode === 'gun' && !out.some((f) => f.kind === 'shooter')) out.push({ kind: 'shooter', name: NAMES.foe.shooter[LI[lang]], look: { body: kit.body.shooter, color: FOE_COLORS.shooter }, px: null, hp: 1, speed: 1 })
  return out
}

// Свой уровень строками: # земля, = платформа, B кирпич, H лестница, ^ шипы, ~ низ пропасти, X ящик, o монета,
// * предмет, + сердце, C контрольная точка, E выход, P старт, e враг темы (по кругу), a летун, M движущаяся
// платформа, F падающая, T пружина, K босс. 8-18 строк, ширина 24-400.
export const ROW_CHARS = '.#=BH^~Xo*+CEPeaMFTK'
function cleanLevels(raw, warn) {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) { warn('levels: a list is expected'); return [] }
  return raw.slice(0, 8).map((l, i) => {
    if (l === null || l === undefined) return null
    if (!isObj(l)) { warn('levels[' + i + ']: skipped'); return null }
    const out = {}
    const name = cleanText(l.name, 40)
    if (name) out.name = name
    if (l.rows !== undefined) {
      const rows = l.rows
      const ok = Array.isArray(rows) && rows.length >= 8 && rows.length <= 18 && rows.every((r) => typeof r === 'string')
      const w = ok ? Math.max(...rows.map((r) => r.length)) : 0
      if (!ok || w < 24 || w > 400) warn('levels[' + i + '].rows: 8 to 18 strings, 24 to 400 wide')
      else if (!rows.every((r) => [...r].every((ch) => ROW_CHARS.includes(ch) || ch === ' '))) warn('levels[' + i + '].rows: chars from ' + ROW_CHARS)
      else out.rows = rows.map((r) => r.replace(/ /g, '.').padEnd(w, '.'))
    }
    return Object.keys(out).length ? out : null
  })
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const mode = pick(raw.mode, MODES) || (raw.mode !== undefined && warn('mode: platform run gun'), 'platform')
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: unknown'), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: unknown'), style === 'neon' ? 'cyberpunk' : 'nature')
  const kit = KIT[setting]
  const goal = cleanGoal(raw.goal, mode, warn)

  const wr = isObj(raw.world) ? raw.world : {}
  if (raw.world !== undefined && !isObj(raw.world)) warn('world: an object is expected')
  const world = {
    levels: int(wr.levels, goal.type === 'endless' ? 1 : DEF_LEVELS[mode], 1, 8),
    layout: pick(wr.layout, LAYOUTS) || (wr.layout !== undefined && warn('world.layout: ' + LAYOUTS.join(' ')), 'mixed'),
    length: pick(wr.length, ['short', 'medium', 'long']) || (wr.length !== undefined && warn('world.length: short medium long'), 'medium'),
    hazard: pick(wr.hazard, HAZARDS) || (wr.hazard !== undefined && warn('world.hazard: ' + HAZARDS.join(' ')), kit.hazard),
    obstacles: keyList(wr.obstacles, OBSTACLES, DEF_OBST[mode], warn, 'world.obstacles'),
    difficulty: pick(wr.difficulty, ['easy', 'normal', 'hard']) || (wr.difficulty !== undefined && warn('world.difficulty: easy normal hard'), 'normal'),
    // Выход уровня и его цвет (дверь, портал, флаг); null: как было по сеттингу.
    exit: pick(wr.exit, EXITS) || (wr.exit !== undefined && warn('world.exit: ' + EXITS.join(' ')), null),
    exitColor: color(wr.exitColor) || (wr.exitColor !== undefined && warn('world.exitColor: #hex expected'), null),
  }
  if (wr.levels !== undefined && (typeof wr.levels !== 'number' || wr.levels < 1 || wr.levels > 8)) warn('world.levels: 1 to 8')
  if (goal.type === 'endless') world.levels = 1

  const hr = isObj(raw.hero) ? raw.hero : {}
  if (raw.hero !== undefined && !isObj(raw.hero)) warn('hero: an object is expected')
  let can = keyList(hr.can, ABILITIES, DEF_CAN[mode], warn, 'hero.can')
  if (mode === 'gun' && !can.includes('shoot')) can = can.concat('shoot')
  if (mode !== 'gun') can = can.filter((c) => c !== 'shoot')
  const hero = {
    name: cleanText(hr.name, 24) || NAMES.hero[lang],
    look: cleanLook(hr.look, kit.hero, warn, 'hero.look', true),
    px: cleanPx(hr.px, warn, 'hero.px'), can, lives: int(hr.lives, 3, 1, 6),
  }

  const enemies = cleanFoes(raw.enemies, mode, kit, lang, warn)
  // Босс: по цели boss, в бою со стрельбой и по объекту темы; boss: false убирает.
  let boss = null
  const wantBoss = raw.boss !== false && (goal.type === 'boss' || mode === 'gun' && goal.type !== 'kills' || isObj(raw.boss))
  if (raw.boss !== undefined && raw.boss !== false && !isObj(raw.boss)) warn('boss: an object or false')
  if (wantBoss && mode !== 'run') {
    const b = isObj(raw.boss) ? raw.boss : {}
    const moves = keyList(b.moves, MOVES, DEF_MOVES[mode], warn, 'boss.moves')
    boss = {
      name: cleanText(b.name, 30) || NAMES.boss[lang], look: cleanLook(b.look, { body: kit.boss, color: '#7a2f4f' }, warn, 'boss.look', false),
      px: cleanPx(b.px, warn, 'boss.px'), hp: num(b.hp, 1, 0.4, 3), moves: moves.length ? moves : DEF_MOVES[mode].slice(), size: num(b.size, 1, 0.7, 1.4),
    }
  }

  const ir = isObj(raw.item) ? raw.item : {}
  if (raw.item !== undefined && !isObj(raw.item)) warn('item: an object is expected')
  const itemKind = pick(ir.kind, ITEMS) || (ir.kind !== undefined && warn('item.kind: ' + ITEMS.join(' ')), kit.item)
  const item = { kind: itemKind, name: cleanText(ir.name, 24) || NAMES.item[itemKind][LI[lang]], color: color(ir.color) || null }
  // Свой вид монет (разбор игр 27.11: просили «монеты в виде сигарет», а вышли голубые монеты и рядом микросхемы
  // предмета, две валюты): вид из списка набора (kind) или своя картинка строками (px, как у героя), цвет и имя
  // для счёта (подпись «Монеты» в окнах). Без поля null: монеты как были.
  let coin = null
  if (raw.coin !== undefined && raw.coin !== null) {
    const cr = raw.coin
    if (!isObj(cr)) warn('coin: an object { kind, px, name, color } is expected')
    else {
      coin = {
        kind: pick(cr.kind, COIN_KINDS) || (cr.kind !== undefined && warn('coin.kind: ' + COIN_KINDS.join(' ')), 'coin'),
        name: cleanText(cr.name, 24), color: color(cr.color) || (cr.color !== undefined && warn('coin.color: #hex expected'), null),
        px: cleanPx(cr.px, warn, 'coin.px'),
      }
    }
  }

  let weapons = []
  if (mode === 'gun') {
    const wl = raw.weapons === undefined ? kit.guns.map((type) => ({ type })) : Array.isArray(raw.weapons) ? raw.weapons.slice(0, 3) : (warn('weapons: a list of up to 3'), kit.guns.map((type) => ({ type })))
    wl.forEach((w, i) => {
      const o = typeof w === 'string' ? { type: w } : isObj(w) ? w : null
      const type = o && pick(o.type, GUN_TYPES)
      if (!type) return warn('weapons[' + i + '].type: ' + GUN_TYPES.join(' '))
      weapons.push({ type, name: cleanText(o.name, 24) || NAMES.gun[type][LI[lang]] })
    })
    if (!weapons.length) weapons = kit.guns.map((type) => ({ type, name: NAMES.gun[type][LI[lang]] }))
  }

  const texts = { ...TEXTS[lang], intro: TEXTS[lang]['intro_' + mode] }
  const tx = isObj(raw.texts) ? raw.texts : {}
  if (raw.texts !== undefined && !isObj(raw.texts)) warn('texts: an object is expected')
  for (const k of TEXT_KEYS) if (tx[k] !== undefined) texts[k] = cleanText(tx[k], 120) || texts[k]
  for (const k of Object.keys(tx)) if (!TEXT_KEYS.includes(k)) warn('texts.' + k.slice(0, 20) + ': unknown')
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music))
  // Звук события: путь, список вариантов (genre-sounds.js).
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (!isObj(raw.sounds) && raw.sounds !== undefined) warn('sounds: an object is expected')
  if (coin && coin.name) texts.coins = coin.name.charAt(0).toUpperCase() + coin.name.slice(1)
  const theme = {
    mode, title: cleanText(raw.title, 60, true) || TITLE[mode][lang], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, music, sounds,
    goal, world, hero, enemies, boss, item, coin, weapons, texts, levels: cleanLevels(raw.levels, warn), seed: int(raw.seed, 7, 1, 1e6),
  }
  // Подсказки управления по способностям героя (меню Golem.flow: texts.keys_<mode> на компьютере, touch_<mode> на телефоне).
  const ctl = controlsOf(theme)
  texts['keys_' + mode] = ctl.keys
  texts['touch_' + mode] = ctl.touch
  return { theme, warnings }
}

// Проверка для агента и тестов: ok, если тема объект и движок её понял без подстановок.
export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  const errors = isObj(raw) ? [] : ['theme must be an object']
  return { ok: !errors.length && !warnings.length, errors, warnings, theme }
}

// Подстановка {n} {name} в текст.
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))
// Строка цели уровня на языке игры.
export function goalLine(T, need) {
  const g = T.goal, X = T.texts
  if (g.type === 'collect') return fill(X.g_collect, { n: need || g.count, name: T.item.name })
  if (g.type === 'time') return fill(X.g_time, { n: g.time })
  if (g.type === 'distance') return fill(X.g_distance, { n: need || g.distance })
  if (g.type === 'kills') return fill(X.g_kills, { n: need || g.count })
  if (g.type === 'boss') return fill(X.g_boss, { name: T.boss ? T.boss.name : '' })
  return X['g_' + g.type] || X.g_exit
}
