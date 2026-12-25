/*
 * genre-world-data.js: справочник движка «3D-мир из-за спины» (genre-world.js): виды мира, роли жителей, виды
 * предметов и целей, время суток и погода, тексты экрана на ru, en, pt. Без three и DOM: тесты на голом node.
 */

// Виды мира: размер по умолчанию малый; setting — палитра набора (Golem.looks), surf — покрытие земли по умолчанию,
// mood — музыка, amb — звук окружения (genre-world-sound.js), drop — что служит зоной доставки по умолчанию.
export const KINDS = {
  street: { setting: 'modern', ground: '#7fb05a', surf: 'grass', mood: 'adventure', amb: 'street', packs: ['nature', 'yard', 'items'], city: ['houses', 'props', 'cars'] },
  school: { setting: 'modern', ground: '#79ad57', surf: 'grass', mood: 'adventure', amb: 'school', packs: ['nature', 'yard', 'items'], city: ['houses', 'props'] },
  park: { setting: 'nature', ground: '#74b052', surf: 'grass', mood: 'adventure', amb: 'park', packs: ['nature', 'yard', 'items'], city: ['props'] },
  graveyard: { setting: 'medieval', ground: '#5f7a45', surf: 'grass', mood: 'horror', amb: 'graveyard', packs: ['nature', 'yard', 'grave', 'items'], city: [] },
  village: { setting: 'medieval', ground: '#7aa851', surf: 'grass', mood: 'medieval', amb: 'village', packs: ['nature', 'yard', 'village', 'items'], city: [] },
  camp: { setting: 'nature', ground: '#8a9a62', surf: 'grass', mood: 'epic', amb: 'camp', packs: ['nature', 'camp', 'items', 'yard'], city: ['props'] },
  forest: { setting: 'nature', ground: '#5f9444', surf: 'grass', mood: 'adventure', amb: 'forest', packs: ['nature', 'camp', 'items'], city: [] },
}
export const KIND_LIST = Object.keys(KINDS)
// Модели предметов из паков другого вида мира: пак грузится, если тема их назвала (копия в server/utils/golemWorldLib.ts).
export const ITEM_PACKS = { coffin: 'grave', pumpkin: 'grave', urn: 'grave', candles: 'grave', shovel_dirt: 'grave', crate: 'camp', crate_large: 'camp', barrel: 'camp', hay: 'village', hay_bundle: 'village', corn: 'village' }
// Размер мира: половина стороны в метрах.
export const SIZES = { small: 34, medium: 48, large: 64 }
export const TIMES = ['day', 'morning', 'dusk', 'night']
export const WEATHERS = ['clear', 'cloudy', 'rain', 'snow', 'fog']
export const CAMERAS = ['behind', 'three4', 'top', 'iso']

// Роли жителей.
//   walk — гуляет по дорожкам; stand — стоит на месте; group — стоят кучкой и болтают; patrol — обходит маршрут,
//   смотрит конусом и замечает героя; chase — гонится, если видит; flee — убегает от героя; follow — спутник, идёт
//   следом; quest — даёт задание и говорит; talk — говорит репликами; enemy — нападает (урон по сердцам).
export const ROLES = ['walk', 'stand', 'group', 'patrol', 'chase', 'flee', 'follow', 'quest', 'talk', 'enemy']
// Виды предметов: collect — подобрать касанием; carry — нести в руках (медленнее); drag — волочь (ещё медленнее,
// без бега: тела, мешки); key — ключ к двери; use — рычаг, сундук, дверь (действие рядом); weapon — оружие; find — найти.
export const ITEM_KINDS = ['collect', 'carry', 'drag', 'key', 'use', 'weapon', 'find']
export const GOAL_TYPES = ['collect', 'deliver', 'talk', 'find', 'sneak', 'survive', 'defeat', 'exit', 'use']
export const ALARM_MODES = ['chase', 'penalty', 'lose']

// Модель предмета по умолчанию (golem-world@1 или golem-city@1; body — лежачий человек бестиария).
export const ITEM_MODEL = { collect: 'gift_cube', carry: 'box_small', drag: 'body', key: 'key', use: 'chest', weapon: 'axe', find: 'chest' }
// Скорость героя: шаг, бег, присед (м/с); доля скорости с ношей.
export const HERO = { walk: 3.1, run: 5.8, crouch: 1.7, carry: 0.78, drag: 0.55, jump: 5.2, gravity: 15, r: 0.38 }
// Жители: скорость шага и бега, обзор.
export const PEOPLE = { walk: 1.25, run: 4.6, patrol: 1.5, chase: 4.9, flee: 4.4, follow: 3.6, enemy: 3.3, sight: 12, cone: 0.62, hear: 3.2, r: 0.36 }

// Тексты экрана; {n} {m} {name} {item} {who} — подстановки.
export const TEXTS = {
  ru: {
    play: 'Играть', intro: 'Выполни задания', win: 'Победа!', lose: 'Не вышло', goals: 'Задания', time: 'Время', lives: 'Жизни',
    take: 'взять', drop: 'положить', talk: 'поговорить', use: 'открыть', hit: 'удар', spotted: 'Тебя заметили!', caught: 'Поймали!', lost: 'Потеряли из виду',
    delivered: 'Доставлено: {item}', picked: '{item}', door: 'Нужен ключ', opened: 'Открыто', hurt: 'Больно!', down: 'Повержен: {who}', stepDone: 'Готово!',
    timeUp: 'Время вышло', sneakFail: 'Заметили — начни этот шаг заново', hidden: 'Ты в укрытии',
    gCollect: 'Собери {item}: {n}/{m}', gDeliver: 'Отнеси {item}: {n}/{m}', gDeliverTo: 'Отнеси {item} — {who}: {n}/{m}', gTalk: 'Поговори: {who}', gFind: 'Найди: {item}',
    gSneak: 'Проберись незамеченным', gSurvive: 'Продержись: {n} с', gDefeat: 'Победи: {who} {n}/{m}', gExit: 'Дойди до выхода', gUse: 'Открой: {item}',
    keys: 'WASD — идти, мышь — смотреть, Shift — бег, C — присесть, Пробел — прыжок, E — действие, F или щелчок — удар',
    touch: 'Стик — идти, палец справа — смотреть, кнопки: действие, удар, присесть, прыжок', exitName: 'выход', stars: 'Звёзды',
  },
  en: {
    play: 'Play', intro: 'Complete the goals', win: 'You win!', lose: 'Failed', goals: 'Goals', time: 'Time', lives: 'Lives',
    take: 'take', drop: 'drop', talk: 'talk', use: 'open', hit: 'hit', spotted: 'You were spotted!', caught: 'Caught!', lost: 'They lost you',
    delivered: 'Delivered: {item}', picked: '{item}', door: 'A key is needed', opened: 'Opened', hurt: 'Ouch!', down: 'Down: {who}', stepDone: 'Done!',
    timeUp: 'Time is up', sneakFail: 'Spotted — try this step again', hidden: 'You are hidden',
    gCollect: 'Collect {item}: {n}/{m}', gDeliver: 'Bring {item}: {n}/{m}', gDeliverTo: 'Bring {item} to {who}: {n}/{m}', gTalk: 'Talk to {who}', gFind: 'Find: {item}',
    gSneak: 'Sneak in unseen', gSurvive: 'Hold out: {n} s', gDefeat: 'Defeat {who}: {n}/{m}', gExit: 'Reach the exit', gUse: 'Open: {item}',
    keys: 'WASD move, mouse look, Shift run, C crouch, Space jump, E action, F or click hit',
    touch: 'Stick to move, drag on the right to look, buttons: action, hit, crouch, jump', exitName: 'exit', stars: 'Stars',
  },
  pt: {
    play: 'Jogar', intro: 'Cumpra as missões', win: 'Vitória!', lose: 'Não deu', goals: 'Missões', time: 'Tempo', lives: 'Vidas',
    take: 'pegar', drop: 'soltar', talk: 'falar', use: 'abrir', hit: 'golpe', spotted: 'Você foi visto!', caught: 'Pego!', lost: 'Perderam você',
    delivered: 'Entregue: {item}', picked: '{item}', door: 'Precisa de uma chave', opened: 'Aberto', hurt: 'Ai!', down: 'Derrotado: {who}', stepDone: 'Feito!',
    timeUp: 'O tempo acabou', sneakFail: 'Visto — tente este passo de novo', hidden: 'Você está escondido',
    gCollect: 'Colete {item}: {n}/{m}', gDeliver: 'Leve {item}: {n}/{m}', gDeliverTo: 'Leve {item} para {who}: {n}/{m}', gTalk: 'Fale com {who}', gFind: 'Encontre: {item}',
    gSneak: 'Passe sem ser visto', gSurvive: 'Resista: {n} s', gDefeat: 'Derrote {who}: {n}/{m}', gExit: 'Chegue à saída', gUse: 'Abra: {item}',
    keys: 'WASD andar, mouse olhar, Shift correr, C agachar, Espaço pular, E ação, F ou clique golpe',
    touch: 'Analógico para andar, arraste à direita para olhar, botões: ação, golpe, agachar, pular', exitName: 'saída', stars: 'Estrelas',
  },
}

/** Подстановка {k} в строку текста. */
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (_, k) => (o && o[k] != null ? String(o[k]) : ''))

/** Зерно-генератор: mulberry32. */
export function rnd(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** Строка -> число (зерно по названию игры). */
export function hashStr(s) { let h = 2166136261; for (const ch of String(s || '')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
