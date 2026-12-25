/*
 * genre-tanks2d-theme.js: тема движка «танки сверху» (genre-tanks2d.js, задание 2d-engines, движок B, 03.12.2026: «Танки
 * в тумане», «TANKI TACTICS» писались с нуля прямоугольниками). Четыре режима: бой волнами (mode: 'battle'), защита штаба
 * ('defend'), штурм вражеского штаба ('assault'), дуэль ('duel': двое на одной клавиатуре или ты против танка-бота).
 *
 * Тему пишет агент-модель (данные, а не код): режим, цель, этапы, арена (размер, укрытия, вода, кусты, сталь), туман
 * войны, рикошет, время суток и погода, свой танк и второй игрок, враги, подборы, тексты, музыка, звуки.
 * normalizeTheme(raw) никогда не бросает: битое и пустое заменяет значениями режима и сеттинга и пишет замечания
 * (warnings). checkTheme(raw) то же для тестов и агента. Без Phaser и DOM: тесты гоняют на голом node.
 */
import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
export const STYLES = ['toon', 'real', 'minimal', 'anime', 'neon', 'pixel', '8bit', '16bit', '32bit', 'lowpoly', 'voxel']
export const SETTINGS = ['nature', 'modern', 'desert', 'cyberpunk', 'retro', 'medieval', 'fantasy', 'space', 'underwater']
export const MOODS = ['epic', 'hyper', 'retro', 'adventure', 'race', 'horror', 'space']
export const MODES = ['battle', 'defend', 'assault', 'duel']
// Враги: лёгкий (быстрый, слабый), средний, тяжёлый (броня, крупный снаряд), босс (в конце последней волны этапа).
export const KINDS = ['light', 'medium', 'heavy', 'boss']
export const PICKUPS = ['repair', 'shield', 'rapid', 'power', 'speed']
export const SIZES = ['small', 'medium', 'large']
export const GROUNDS = ['grass', 'dirt', 'sand', 'snow', 'stone', 'asphalt']
export const TIMES = ['day', 'dusk', 'night']
export const WEATHERS = ['clear', 'rain', 'snow', 'dust']
export const LEVELS = ['low', 'normal', 'high']
export const SOUND_KEYS = ['shot', 'hit', 'explode', 'ricochet', 'wall', 'pickup', 'wave', 'boss', 'base', 'win', 'lose', 'start', 'respawn']

// Тексты по умолчанию; {n} {name} подставляет движок. Без длинного тире.
export const TEXTS = {
  ru: {
    stage: 'Этап {n}', wave: 'Волна', enemies: 'Враги', score: 'Очки', best: 'Рекорд', lives: 'Жизни', base: 'Штаб', round: 'Раунд', p1: 'Игрок 1', p2: 'Игрок 2', bot: 'Бот',
    play: 'В бой', next: 'Дальше', retry: 'Ещё раз', menu: 'В меню',
    cleared: 'Этап пройден', destroyed: 'Танк подбит', baseLost: 'Штаб разрушен', win: 'Победа!', lose: 'Поражение', newRecord: 'Новый рекорд!', record: 'Рекорд: {n}',
    waveIn: 'Волна {n}', waveClear: 'Волна отбита!', boss: 'Тяжёлый босс!', hqHit: 'Штаб под огнём!', hqDown: 'Вражеский штаб разрушен!', go: 'В бой!',
    repairUp: 'Ремонт!', shieldUp: 'Щит!', rapidUp: 'Скорострел!', powerUp: 'Бронебой!', speedUp: 'Турбо!', ricochet: 'Рикошет!', kill: 'Подбит!',
    roundWin: '{name} берёт раунд', duelWin: '{name} победил!', draw: 'Ничья', lifeLost: 'Осталось жизней: {n}',
    intro_battle: 'Отбей все волны вражеских танков', intro_defend: 'Не дай врагу разрушить штаб', intro_assault: 'Прорвись и разрушь вражеский штаб', intro_duel: 'Танк на танк: кто первый подобьёт',
    g_battle: 'Отбей волн: {n}', g_defend: 'Защити штаб: волн {n}', g_assault: 'Разрушь вражеский штаб', g_duel: 'Побед в раундах: {n}',
  },
  en: {
    stage: 'Stage {n}', wave: 'Wave', enemies: 'Enemies', score: 'Score', best: 'Best', lives: 'Lives', base: 'HQ', round: 'Round', p1: 'Player 1', p2: 'Player 2', bot: 'Bot',
    play: 'Fight', next: 'Next', retry: 'Try again', menu: 'Menu',
    cleared: 'Stage complete', destroyed: 'Tank destroyed', baseLost: 'HQ destroyed', win: 'Victory!', lose: 'Defeat', newRecord: 'New record!', record: 'Best: {n}',
    waveIn: 'Wave {n}', waveClear: 'Wave cleared!', boss: 'Heavy boss!', hqHit: 'HQ under fire!', hqDown: 'Enemy HQ destroyed!', go: 'Fight!',
    repairUp: 'Repaired!', shieldUp: 'Shield!', rapidUp: 'Rapid fire!', powerUp: 'Armor piercing!', speedUp: 'Turbo!', ricochet: 'Ricochet!', kill: 'Destroyed!',
    roundWin: '{name} takes the round', duelWin: '{name} wins!', draw: 'Draw', lifeLost: 'Lives left: {n}',
    intro_battle: 'Beat every wave of enemy tanks', intro_defend: 'Do not let the enemy destroy your HQ', intro_assault: 'Break through and destroy the enemy HQ', intro_duel: 'Tank against tank: who hits first',
    g_battle: 'Beat waves: {n}', g_defend: 'Hold the HQ: {n} waves', g_assault: 'Destroy the enemy HQ', g_duel: 'Win rounds: {n}',
  },
  pt: {
    stage: 'Etapa {n}', wave: 'Onda', enemies: 'Inimigos', score: 'Pontos', best: 'Recorde', lives: 'Vidas', base: 'QG', round: 'Rodada', p1: 'Jogador 1', p2: 'Jogador 2', bot: 'Bot',
    play: 'Lutar', next: 'Próxima', retry: 'De novo', menu: 'Menu',
    cleared: 'Etapa concluída', destroyed: 'Tanque destruído', baseLost: 'QG destruído', win: 'Vitória!', lose: 'Derrota', newRecord: 'Novo recorde!', record: 'Recorde: {n}',
    waveIn: 'Onda {n}', waveClear: 'Onda vencida!', boss: 'Chefe blindado!', hqHit: 'QG sob ataque!', hqDown: 'QG inimigo destruído!', go: 'Lutar!',
    repairUp: 'Consertado!', shieldUp: 'Escudo!', rapidUp: 'Tiro rápido!', powerUp: 'Perfurante!', speedUp: 'Turbo!', ricochet: 'Ricochete!', kill: 'Destruído!',
    roundWin: '{name} vence a rodada', duelWin: '{name} venceu!', draw: 'Empate', lifeLost: 'Vidas restantes: {n}',
    intro_battle: 'Vença todas as ondas de tanques inimigos', intro_defend: 'Não deixe o inimigo destruir o seu QG', intro_assault: 'Avance e destrua o QG inimigo', intro_duel: 'Tanque contra tanque: quem acerta primeiro',
    g_battle: 'Vença ondas: {n}', g_defend: 'Defenda o QG: {n} ondas', g_assault: 'Destrua o QG inimigo', g_duel: 'Vença rodadas: {n}',
  },
}
// Подсказки управления (controlsOf собирает по теме).
export const CONTROLS = {
  ru: {
    one: 'WASD или стрелки: ехать туда, куда нажал, мышь: башня, щелчок или пробел: огонь', tank: 'W и S: вперёд и назад, A и D: поворот корпуса, мышь: башня, щелчок или пробел: огонь', auto: 'Без мыши башня сама ищет врага впереди',
    p1: 'Игрок 1: WASD, огонь пробел', p2: 'Игрок 2: стрелки, огонь Enter или правый Shift',
    stick: 'Джойстик слева: ехать', fire: 'Кнопка справа: огонь, башня наводится сама', fog: 'В тумане видно только рядом с тобой', ricochet: 'Снаряд отскакивает от стали',
  },
  en: {
    one: 'WASD or arrows: drive where you press, mouse: turret, click or Space: fire', tank: 'W and S: forward and back, A and D: turn the hull, mouse: turret, click or Space: fire', auto: 'Without a mouse the turret finds an enemy ahead',
    p1: 'Player 1: WASD, fire Space', p2: 'Player 2: arrows, fire Enter or right Shift',
    stick: 'Left stick: drive', fire: 'Right button: fire, the turret aims itself', fog: 'In the fog you see only near you', ricochet: 'Shells bounce off steel',
  },
  pt: {
    one: 'WASD ou setas: ir para onde apertar, mouse: torre, clique ou espaço: atirar', tank: 'W e S: frente e ré, A e D: girar o casco, mouse: torre, clique ou espaço: atirar', auto: 'Sem mouse a torre procura o inimigo à frente',
    p1: 'Jogador 1: WASD, tiro espaço', p2: 'Jogador 2: setas, tiro Enter ou Shift direito',
    stick: 'Controle à esquerda: dirigir', fire: 'Botão à direita: atirar, a torre mira sozinha', fog: 'Na névoa você só vê perto de você', ricochet: 'O projétil ricocheteia no aço',
  },
}

// Кнопки телефона и подсказки: { buttons (Golem.touch), keys, touch }. Двое на телефоне играют одним (второй бот).
export function controlsOf(T) {
  const C = CONTROLS[T.lang] || CONTROLS.en
  const tail = [].concat(T.fog.on ? [C.fog] : [], T.ricochet ? [C.ricochet] : [])
  return {
    buttons: [{ action: 'fire', icon: 'fire', size: 92 }],
    keys: (T.players === 2 ? [C.p1, C.p2] : [T.drive === 'tank' ? C.tank : C.one, C.auto]).concat(tail),
    touch: [C.stick, C.fire].concat(tail),
  }
}

const NAMES = {
  tank: { ru: 'Мой танк', en: 'My tank', pt: 'Meu tanque' },
  tank2: { ru: 'Второй танк', en: 'Second tank', pt: 'Segundo tanque' },
  rival: { ru: 'Танк-соперник', en: 'Rival tank', pt: 'Tanque rival' },
  kind: { light: ['лёгкий танк', 'light tank', 'tanque leve'], medium: ['средний танк', 'medium tank', 'tanque médio'], heavy: ['тяжёлый танк', 'heavy tank', 'tanque pesado'], boss: ['босс', 'boss', 'chefe'] },
}
const LI = { ru: 0, en: 1, pt: 2 }
export const kindName = (kind, lang) => (NAMES.kind[kind] || NAMES.kind.medium)[LI[lang] || 0]
// Набор сеттинга: земля, музыка, цвета танков (свой, второй, враги), погода по умолчанию.
const KIT = {
  nature: { ground: 'grass', music: 'epic', me: '#5d7f3a', two: '#3f6fb4', foe: '#9c4334' },
  modern: { ground: 'asphalt', music: 'epic', me: '#5f6f4a', two: '#3f6fb4', foe: '#8a3a33' },
  desert: { ground: 'sand', music: 'adventure', me: '#c49a52', two: '#4f7fb8', foe: '#7d5a3a' },
  cyberpunk: { ground: 'asphalt', music: 'hyper', me: '#2fd5ff', two: '#ffd23d', foe: '#ff3d8b' },
  retro: { ground: 'dirt', music: 'retro', me: '#d8b23a', two: '#3fae5a', foe: '#b9b9c4' },
  medieval: { ground: 'dirt', music: 'epic', me: '#7a6a4a', two: '#4a6fa0', foe: '#7a2f2f' },
  fantasy: { ground: 'grass', music: 'adventure', me: '#6a8f3a', two: '#7a5ac8', foe: '#9a3a6a' },
  space: { ground: 'stone', music: 'space', me: '#c8d2e0', two: '#59a8ff', foe: '#d85a3a' },
  underwater: { ground: 'sand', music: 'adventure', me: '#3aa0a0', two: '#f2c230', foe: '#c85a4a' },
}
const DEF_GOAL = { battle: { waves: 3 }, defend: { waves: 3 }, assault: {}, duel: { rounds: 3 } }
const DEF_STAGES = { battle: 3, defend: 3, assault: 2, duel: 1 }
const DEF_KINDS = { battle: ['light', 'medium', 'heavy'], defend: ['light', 'medium', 'heavy'], assault: ['medium', 'heavy'], duel: ['medium'] }
const TITLE = {
  battle: { ru: 'Танковый бой', en: 'Tank Battle', pt: 'Batalha de Tanques' }, defend: { ru: 'Оборона штаба', en: 'Hold the HQ', pt: 'Defenda o QG' },
  assault: { ru: 'Штурм', en: 'Assault', pt: 'Assalto' }, duel: { ru: 'Танковая дуэль', en: 'Tank Duel', pt: 'Duelo de Tanques' },
}

const DASH = /\s*[—–]\s*/g
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k)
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
function obj(raw, k, warn) {
  if (raw[k] !== undefined && !isObj(raw[k])) warn(k + ': an object is expected')
  return isObj(raw[k]) ? raw[k] : {}
}
const range = (v, a, b) => v === undefined || (typeof v === 'number' && v >= a && v <= b)

function cleanGoal(raw, mode, warn) {
  const g = isObj(raw) ? raw : {}
  if (raw !== undefined && !isObj(raw)) warn('goal: an object is expected')
  const d = DEF_GOAL[mode], out = {}
  if (mode === 'battle' || mode === 'defend') { out.waves = int(g.waves, d.waves, 1, 10); if (!range(g.waves, 1, 10)) warn('goal.waves: 1 to 10') }
  if (mode === 'duel') { out.rounds = int(g.rounds, d.rounds, 1, 9); if (!range(g.rounds, 1, 9)) warn('goal.rounds: 1 to 9') }
  if (mode === 'assault') { out.hq = int(g.hq, 8, 4, 40); if (!range(g.hq, 4, 40)) warn('goal.hq: 4 to 40') }
  for (const k of Object.keys(g)) if (!['waves', 'rounds', 'hq'].includes(k) || !own(out, k)) warn('goal.' + k.slice(0, 20) + ': not used in mode ' + mode)
  return out
}
function cleanTank(raw, warn, where, def) {
  const t = obj(raw, where, warn)
  const out = {
    color: color(t.color) || (t.color !== undefined && warn(where + '.color: #hex expected'), def.color),
    name: cleanText(t.name, 24) || def.name,
    hp: int(t.hp, def.hp, 1, 12), speed: num(t.speed, 1, 0.6, 1.6), reload: num(t.reload, 1, 0.5, 2), lives: int(t.lives, def.lives, 1, 9),
  }
  if (!range(t.hp, 1, 12)) warn(where + '.hp: 1 to 12')
  if (!range(t.speed, 0.6, 1.6)) warn(where + '.speed: 0.6 to 1.6')
  if (!range(t.reload, 0.5, 2)) warn(where + '.reload: 0.5 to 2')
  if (!range(t.lives, 1, 9)) warn(where + '.lives: 1 to 9')
  for (const k of Object.keys(t)) if (!['color', 'name', 'hp', 'speed', 'reload', 'lives'].includes(k)) warn(where + '.' + k.slice(0, 20) + ': unknown')
  return out
}

// Тема -> полная проверенная тема движка. Не бросает. { theme, warnings }.
export function normalizeTheme(raw) {
  const warnings = []
  const warn = (s) => { if (warnings.length < 60) warnings.push(s) }
  if (!isObj(raw)) { if (raw !== undefined) warn('theme must be an object'); raw = {} }
  const mode = pick(raw.mode, MODES) || (raw.mode !== undefined && warn('mode: battle defend assault duel'), 'battle')
  const lang = pick(raw.lang, LANGS) || (raw.lang !== undefined && warn('lang: ru, en or pt'), 'en')
  const style = pick(raw.style, STYLES) || (raw.style !== undefined && warn('style: ' + STYLES.join(' ')), 'toon')
  const setting = pick(raw.setting, SETTINGS) || (raw.setting !== undefined && warn('setting: ' + SETTINGS.join(' ')), style === 'neon' ? 'cyberpunk' : 'nature')
  const kit = KIT[setting]
  const goal = cleanGoal(raw.goal, mode, warn)
  const stages = mode === 'duel' ? 1 : int(raw.stages, DEF_STAGES[mode], 1, 6)
  if (!range(raw.stages, 1, 6)) warn('stages: 1 to 6')
  const players = raw.players === 2 ? 2 : 1
  if (raw.players !== undefined && raw.players !== 1 && raw.players !== 2) warn('players: 1 or 2')

  const ar = obj(raw, 'arena', warn)
  const arena = {
    size: pick(ar.size, SIZES) || (ar.size !== undefined && warn('arena.size: small medium large'), mode === 'duel' ? 'small' : 'medium'),
    cover: pick(ar.cover, LEVELS) || (ar.cover !== undefined && warn('arena.cover: low normal high'), 'normal'),
    ground: pick(ar.ground, GROUNDS) || (ar.ground !== undefined && warn('arena.ground: ' + GROUNDS.join(' ')), kit.ground),
    water: ar.water === undefined ? setting !== 'desert' && setting !== 'space' : !!ar.water,
    bushes: ar.bushes === undefined ? setting !== 'space' && setting !== 'cyberpunk' : !!ar.bushes,
    steel: ar.steel === undefined ? true : !!ar.steel,
  }
  for (const k of ['water', 'bushes', 'steel']) if (ar[k] !== undefined && typeof ar[k] !== 'boolean') { warn('arena.' + k + ': true or false'); arena[k] = ar[k] !== 'none' && ar[k] !== 'no' && ar[k] !== 0 }
  for (const k of Object.keys(ar)) if (!['size', 'cover', 'ground', 'water', 'bushes', 'steel'].includes(k)) warn('arena.' + k.slice(0, 20) + ': unknown')
  // Туман войны: видно только вокруг своих танков (и штаба); radius в клетках.
  const fr = raw.fog
  const fog = { on: fr === true || (isObj(fr) && fr.on !== false), radius: int(isObj(fr) ? fr.radius : undefined, 5, 3, 9) }
  if (fr !== undefined && typeof fr !== 'boolean' && !isObj(fr)) warn('fog: true, false or { radius: 3-9 }')
  const ricochet = raw.ricochet === undefined ? mode === 'duel' : !!raw.ricochet
  if (raw.ricochet !== undefined && typeof raw.ricochet !== 'boolean') warn('ricochet: true or false')
  const time = pick(raw.time, TIMES) || (raw.time !== undefined && warn('time: day dusk night'), style === 'neon' || setting === 'cyberpunk' ? 'night' : 'day')
  const weather = pick(raw.weather, WEATHERS) || (raw.weather !== undefined && warn('weather: clear rain snow dust'), setting === 'desert' ? 'dust' : 'clear')

  const NM = (k) => NAMES[k][lang]
  const tank = cleanTank(raw, warn, 'tank', { color: kit.me, name: players === 2 ? TEXTS[lang].p1 : NM('tank'), hp: 5, lives: mode === 'duel' ? 1 : 3 })
  const tank2 = cleanTank(raw, warn, 'tank2', { color: kit.two, name: mode === 'duel' ? (players === 2 ? TEXTS[lang].p2 : NM('rival')) : TEXTS[lang].p2, hp: tank.hp, lives: tank.lives })
  if (mode === 'duel') { tank.lives = 1; tank2.lives = 1; tank2.hp = tank.hp }

  const er = obj(raw, 'enemies', warn)
  const enemies = {
    kinds: keyList(er.kinds, KINDS, DEF_KINDS[mode], warn, 'enemies.kinds'),
    color: color(er.color) || (er.color !== undefined && warn('enemies.color: #hex expected'), kit.foe),
    count: int(er.count, mode === 'assault' ? 5 : 4, 1, 12),
    boss: er.boss === undefined ? mode !== 'duel' : !!er.boss,
  }
  if (!range(er.count, 1, 12)) warn('enemies.count: 1 to 12 (per wave)')
  for (const k of Object.keys(er)) if (!['kinds', 'color', 'count', 'boss'].includes(k)) warn('enemies.' + k.slice(0, 20) + ': unknown')
  enemies.kinds = enemies.kinds.filter((k) => k !== 'boss')
  if (!enemies.kinds.length) enemies.kinds = DEF_KINDS[mode].slice()
  const pickups = keyList(raw.pickups, PICKUPS, mode === 'duel' ? ['repair', 'rapid', 'shield'] : ['repair', 'shield', 'rapid', 'power'], warn, 'pickups')
  // Управление: 'screen' (по умолчанию: вверх = ехать вверх экрана) или 'tank' (вперёд-назад по корпусу, поворот корпуса).
  const drive = pick(raw.drive, ['screen', 'tank']) || (raw.drive !== undefined && warn('drive: screen or tank'), 'screen')
  const difficulty = pick(raw.difficulty, ['easy', 'normal', 'hard']) || (raw.difficulty !== undefined && warn('difficulty: easy normal hard'), 'normal')

  const texts = { ...TEXTS[lang], intro: TEXTS[lang]['intro_' + mode] }
  const tx = obj(raw, 'texts', warn)
  const OWN = ['intro', 'win', 'lose', 'cleared', 'destroyed', 'baseLost', 'go', 'waveClear', 'boss', 'hqHit', 'hqDown', 'kill']
  for (const k of Object.keys(tx)) { if (OWN.includes(k)) texts[k] = cleanText(tx[k], 120) || texts[k]; else warn('texts.' + k.slice(0, 20) + ': unknown') }
  const music = pick(raw.music, MOODS) || (/^assets\/music\/[\w-]+\.(mp3|ogg)$/i.test(String(raw.music)) ? raw.music : (raw.music !== undefined && warn('music: a mood or assets/music/<name>.mp3'), kit.music))
  const sounds = cleanSounds(raw.sounds, SOUND_KEYS, warn)
  if (raw.sounds !== undefined && !isObj(raw.sounds)) warn('sounds: an object is expected')
  const known = ['mode', 'title', 'subtitle', 'lang', 'style', 'setting', 'music', 'goal', 'stages', 'players', 'arena', 'fog', 'ricochet', 'time', 'weather', 'tank', 'tank2', 'enemies', 'pickups', 'difficulty', 'drive', 'texts', 'sounds', 'seed', 'menu', 'light', 'post', 'noise', 'sprites', 'trees2d']
  for (const k of Object.keys(raw)) if (!known.includes(k)) warn(k.slice(0, 20) + ': unknown field')
  const theme = {
    mode, title: cleanText(raw.title, 60, true) || TITLE[mode][lang], subtitle: cleanText(raw.subtitle, 90), lang, style, setting, music, sounds,
    goal, stages, players, arena, fog, ricochet, time, weather, tank, tank2, enemies, pickups, difficulty, drive, texts, seed: int(raw.seed, 7, 1, 1e6),
  }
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
// Цель этапа i: волн больше, у штаба врага больше прочности (на 2 за этап, было 4: баланс 04.12).
export function stageGoal(T, i) {
  const g = T.goal
  return { waves: g.waves ? g.waves + Math.floor(i / 2) : 0, rounds: g.rounds || 0, hq: g.hq ? g.hq + i * 2 : 0 }
}
export function goalLine(T, i) {
  const s = stageGoal(T, i || 0), X = T.texts
  return fill(X['g_' + T.mode], { n: T.mode === 'duel' ? s.rounds : s.waves })
}
