/*
 * genre-learn-theme.js: тема движка «учебная игра» (genre-learn.js). Просьбы учителей и родителей: игра на масштаб,
 * таблица умножения, слова по английскому, путешествие по карте с заданиями.
 *
 * Тему пишет агент-модель (данные, а не код), и она маленькая: режим игры (mode), вид (look), содержание. Содержание:
 * math (раздел и класс: задачи делает genre-learn-math.js), words (слово=перевод: упражнения делает
 * genre-learn-tasks.js), questions (свои вопросы: выбор, число, верно или неверно, пропуск, порядок, пары). У режимов
 * «путешествие» и «прогулка» есть остановки (stops) со своим содержанием. Картинки человека (images: start, map, tasks,
 * finish) ложатся фоном экранов; файла нет: рисованный фон.
 *
 * normalizeTheme(raw) никогда не бросает: битое и пустое заменяет запасным и пишет замечания (warnings).
 * checkTheme(raw) то же для тестов и проверки агента. Без DOM: тесты гоняют на голом node.
 */
import { MATH_TOPICS, MATH_ALIAS, GRADE_DEFAULT, GRADE_MIN, GRADE_MAX } from './genre-learn-math.js'
import { cleanSounds } from './genre-sounds.js'

export const LANGS = ['ru', 'en', 'pt']
export const MODES = ['quiz', 'map', 'lanes', 'pairs', 'walk']
export const LOOKS = ['kids', 'calm']
// Мир фона: ключи набора (как у других движков) и два своих: библиотека и класс.
export const SETTINGS = ['nature', 'medieval', 'fantasy', 'cyberpunk', 'retro', 'modern', 'space', 'underwater', 'desert', 'library', 'school']
export const MOODS = ['hyper', 'adventure', 'epic', 'race', 'horror', 'retro', 'space', 'medieval']
export const KINDS = ['owl', 'fox', 'cat', 'bunny', 'bear', 'robot', 'kid']
export const REWARDS = ['chest', 'cup', 'diploma']
export const CAMERAS = ['front', 'iso']
export const PACES = ['calm', 'normal', 'fast']
export const ANSWERS = ['mix', 'choice', 'input']
export const ORIENTATIONS = ['any', 'portrait', 'landscape']
// Упражнения из списка слов: выбери перевод, выбери слово, собери по буквам, услышь и выбери, соедини пары, верно ли.
export const EXERCISES = ['choose', 'reverse', 'build', 'listen', 'match', 'truth']
export const IMAGE_KEYS = ['start', 'map', 'tasks', 'finish']
export const SOUND_KEYS = ['correct', 'wrong', 'star', 'win', 'lose', 'step', 'tap', 'flip', 'match', 'chest', 'hint']
export const MAX_STOPS = 8, MAX_WORDS = 60, MAX_QUESTIONS = 60
const DASH = /\s*[—–]\s*/g
const IMAGE = /^assets\/[\w\-./]+\.(png|jpe?g|webp|gif)$/i

// Слова экрана. Тема может заменить intro, win, lose, finish, helper, review (ключи THEME_TEXTS).
export const TEXTS = {
  ru: {
    intro: { quiz: 'Отвечай на вопросы и собирай звёзды', map: 'Пройди все остановки и открой сундук', lanes: 'Беги к воротам с верным ответом', pairs: 'Открывай карточки и находи пары', walk: 'Подойди к каждому и выполни задание' },
    go: 'Начать', next: 'Дальше', check: 'Проверить', gotIt: 'Понятно', hint: 'Подсказка', listen: 'Послушать', yes: 'Верно', no: 'Неверно',
    praise: ['Верно!', 'Отлично!', 'Молодец!', 'Супер!', 'Так держать!'], praiseCalm: ['Верно', 'Точно', 'Правильно'], wrong: 'Не совсем', rightIs: 'Правильный ответ: {a}', timeUp: 'Время вышло',
    task: 'Задание {n} из {m}', stopN: 'Остановка {n} из {m}', stopName: 'Остановка {n}', stopDone: 'Остановка пройдена!', boardN: 'Поле {n} из {m}', boardDone: 'Все пары найдены!',
    review: 'Работа над ошибками', reviewText: 'Повторим задания, где была ошибка: {n}', win: 'Отличная работа!', lose: 'Жизни закончились', result: 'Результат', best: 'Лучший',
    score: 'Верно {n} из {m}', streak: 'Серия {n}', moves: 'Ходы: {n}', repeat: 'Стоит повторить:', finish: 'Сундук со звёздами', helper: 'Я рядом! Нажми «Подсказка», если трудно.',
    translate: 'Как переводится «{w}»?', reverse: 'Как будет «{t}»?', listenQ: 'Послушай и выбери', truth: 'Верно ли: {w} = {t}?', build: 'Собери слово: {t}', buildPhrase: 'Собери фразу: {t}', order: 'Расставь по порядку',
    match: 'Соедини пары', pairs: 'Найди пары', visit: 'Задания: {n} из {m}', talk: 'Задание', near: 'Подойди ближе', lane: 'Выбери ворота', hurry: 'Быстрее', points: 'Очки',
    name: 'Учебная игра', heroName: 'Герой', helperName: 'Совёнок',
  },
  en: {
    intro: { quiz: 'Answer the questions and collect stars', map: 'Pass every stop and open the chest', lanes: 'Run to the gate with the right answer', pairs: 'Flip the cards and find the pairs', walk: 'Walk up to everyone and do the task' },
    go: 'Start', next: 'Next', check: 'Check', gotIt: 'Got it', hint: 'Hint', listen: 'Listen', yes: 'True', no: 'False',
    praise: ['Correct!', 'Great!', 'Well done!', 'Super!', 'Keep it up!'], praiseCalm: ['Correct', 'Exactly', 'Right'], wrong: 'Not quite', rightIs: 'The right answer: {a}', timeUp: 'Time is up',
    task: 'Task {n} of {m}', stopN: 'Stop {n} of {m}', stopName: 'Stop {n}', stopDone: 'Stop cleared!', boardN: 'Board {n} of {m}', boardDone: 'All pairs found!',
    review: 'Fixing mistakes', reviewText: 'Let us repeat the tasks with a mistake: {n}', win: 'Great job!', lose: 'Out of lives', result: 'Result', best: 'Best',
    score: '{n} of {m} correct', streak: 'Streak {n}', moves: 'Moves: {n}', repeat: 'Worth repeating:', finish: 'Chest of stars', helper: 'I am here! Tap "Hint" if it gets hard.',
    translate: 'What does "{w}" mean?', reverse: 'How do you say "{t}"?', listenQ: 'Listen and choose', truth: 'Is it true: {w} = {t}?', build: 'Build the word: {t}', buildPhrase: 'Build the phrase: {t}', order: 'Put in order',
    match: 'Match the pairs', pairs: 'Find the pairs', visit: 'Tasks: {n} of {m}', talk: 'Task', near: 'Come closer', lane: 'Pick a gate', hurry: 'Faster', points: 'Points',
    name: 'Learning game', heroName: 'Hero', helperName: 'Owlet',
  },
  pt: {
    intro: { quiz: 'Responda às perguntas e ganhe estrelas', map: 'Passe por todas as paradas e abra o baú', lanes: 'Corra para o portão da resposta certa', pairs: 'Vire as cartas e encontre os pares', walk: 'Chegue perto de cada um e faça a tarefa' },
    go: 'Começar', next: 'Seguir', check: 'Conferir', gotIt: 'Entendi', hint: 'Dica', listen: 'Ouvir', yes: 'Verdadeiro', no: 'Falso',
    praise: ['Certo!', 'Ótimo!', 'Muito bem!', 'Show!', 'Continue assim!'], praiseCalm: ['Certo', 'Exato', 'Correto'], wrong: 'Quase', rightIs: 'Resposta certa: {a}', timeUp: 'O tempo acabou',
    task: 'Tarefa {n} de {m}', stopN: 'Parada {n} de {m}', stopName: 'Parada {n}', stopDone: 'Parada concluída!', boardN: 'Tabuleiro {n} de {m}', boardDone: 'Todos os pares encontrados!',
    review: 'Revisão dos erros', reviewText: 'Vamos repetir as tarefas com erro: {n}', win: 'Ótimo trabalho!', lose: 'As vidas acabaram', result: 'Resultado', best: 'Melhor',
    score: '{n} de {m} certas', streak: 'Sequência {n}', moves: 'Jogadas: {n}', repeat: 'Vale revisar:', finish: 'Baú de estrelas', helper: 'Estou aqui! Toque em "Dica" se ficar difícil.',
    translate: 'O que significa "{w}"?', reverse: 'Como se diz "{t}"?', listenQ: 'Ouça e escolha', truth: 'É verdade: {w} = {t}?', build: 'Monte a palavra: {t}', buildPhrase: 'Monte a frase: {t}', order: 'Coloque em ordem',
    match: 'Ligue os pares', pairs: 'Encontre os pares', visit: 'Tarefas: {n} de {m}', talk: 'Tarefa', near: 'Chegue mais perto', lane: 'Escolha o portão', hurry: 'Mais rápido', points: 'Pontos',
    name: 'Jogo educativo', heroName: 'Herói', helperName: 'Corujinha',
  },
}
export const TEXT_KEYS = Object.keys(TEXTS.en)
export const THEME_TEXTS = ['intro', 'win', 'lose', 'finish', 'helper', 'review']

// Подсказки меню по режиму: клавиши компьютера и касания телефона.
export const CONTROLS = {
  ru: {
    keys: { task: 'Клавиши 1-4: ответ, Enter: дальше, H: подсказка', lanes: 'Стрелки влево и вправо: полоса, вверх: быстрее', pairs: 'Стрелки: карточка, Enter: открыть', walk: 'WASD или стрелки: ходьба, Enter: задание' },
    touch: { task: 'Нажимай на ответ', lanes: 'Свайп влево и вправо: полоса, вверх: быстрее', pairs: 'Нажимай на карточки', walk: 'Джойстик: ходьба, кнопка: задание' },
  },
  en: {
    keys: { task: 'Keys 1-4: answer, Enter: next, H: hint', lanes: 'Left and right arrows: lane, up: faster', pairs: 'Arrows: card, Enter: flip', walk: 'WASD or arrows: walk, Enter: task' },
    touch: { task: 'Tap the answer', lanes: 'Swipe left and right: lane, up: faster', pairs: 'Tap the cards', walk: 'Stick: walk, button: task' },
  },
  pt: {
    keys: { task: 'Teclas 1-4: resposta, Enter: seguir, H: dica', lanes: 'Setas para os lados: faixa, para cima: mais rápido', pairs: 'Setas: carta, Enter: virar', walk: 'WASD ou setas: andar, Enter: tarefa' },
    touch: { task: 'Toque na resposta', lanes: 'Deslize para os lados: faixa, para cima: mais rápido', pairs: 'Toque nas cartas', walk: 'Controle: andar, botão: tarefa' },
  },
}
export function controlsOf(T, touch) {
  const C = (CONTROLS[T.lang] || CONTROLS.en)[touch ? 'touch' : 'keys']
  return T.mode === 'lanes' ? [C.lanes] : T.mode === 'pairs' ? [C.pairs] : T.mode === 'walk' ? [C.walk, C.task] : [C.task]
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const own = (o, k) => (isObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const num = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
const color = (v) => (typeof v === 'string' && /^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v.trim()) ? v.trim() : undefined)
// Видимый текст: без длинного тире, без разметки, не длиннее max.
export function cleanText(v, max = 120, words = false) {
  if (typeof v === 'number' && isFinite(v)) v = String(v)
  if (typeof v !== 'string') return ''
  const s = v.replace(DASH, ': ').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim()
  if (!words || s.length <= max) return s.slice(0, max)
  // Название длиннее предела режем по целому слову (Дима 09.12.2026: «Кобальтового кор»).
  const cut = s.slice(0, max + 1).replace(/\s+\S*$/, '').replace(/[\s,.:;!?(-]+$/, '')
  return cut.length >= max * 0.5 && cut.length <= max ? cut : s.slice(0, max)
}
export const fill = (s, o) => String(s || '').replace(/\{(\w+)\}/g, (m, k) => (o && o[k] !== undefined ? o[k] : m))

// Раздел математики: 'scale' | { topic | topics, grade, table } | список таких. → [{ topic, grade, table }] или [].
export function cleanMath(raw, warn, where) {
  if (raw === undefined || raw === null || raw === false) return []
  const out = []
  for (const it of Array.isArray(raw) ? raw : [raw]) {
    const o = typeof it === 'string' ? { topic: it } : it
    if (!isObj(o)) { warn(where + ': a topic name or { topic, grade } is expected'); continue }
    const names = [].concat(own(o, 'topics') !== undefined ? o.topics : own(o, 'topic') !== undefined ? o.topic : [])
    const g = own(o, 'grade')
    if (g !== undefined && !(typeof g === 'number' && g >= GRADE_MIN && g <= GRADE_MAX)) warn(where + '.grade: 1-9 expected')
    let table = own(o, 'table')
    if (table !== undefined) { table = [].concat(table).filter((n) => Number.isInteger(n) && n >= 2 && n <= 12); if (!table.length) { warn(where + '.table: numbers 2-12 expected'); table = undefined } }
    if (!names.length && table) names.push('mul')
    if (!names.length) warn(where + ': topic is missing, use ' + MATH_TOPICS.join(' '))
    for (const n of names) {
      const key = typeof n === 'string' ? n.toLowerCase().trim() : ''
      const list = MATH_TOPICS.includes(key) ? [key] : own(MATH_ALIAS, key)
      if (!list) { warn(where + ': unknown topic "' + String(n).slice(0, 20) + '", use ' + MATH_TOPICS.join(' ')); continue }
      for (const topic of list) out.push({ topic, grade: Math.round(num(g, GRADE_DEFAULT[topic], GRADE_MIN, GRADE_MAX)), ...(table && (topic === 'mul' || topic === 'div') ? { table } : {}) })
    }
  }
  return out
}

// Слова: 'cat=кошка' | ['cat', 'кошка'] | { w, t }. → [{ w, t }] без повторов.
export function cleanWords(raw, warn, where) {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) { warn(where + ' must be a list of "word=translation"'); return [] }
  const out = [], seen = new Set()
  for (const it of raw.slice(0, MAX_WORDS)) {
    let w = '', t = ''
    if (typeof it === 'string') { const i = it.indexOf('='); if (i > 0) { w = it.slice(0, i); t = it.slice(i + 1) } } else if (Array.isArray(it)) { w = it[0]; t = it[1] } else if (isObj(it)) { w = own(it, 'w') !== undefined ? it.w : own(it, 'word'); t = own(it, 't') !== undefined ? it.t : own(it, 'translation') }
    w = cleanText(w, 40); t = cleanText(t, 60)
    if (!w || !t) { warn(where + ': "word=translation" expected, got "' + cleanText(typeof it === 'string' ? it : JSON.stringify(it), 24) + '"'); continue }
    if (seen.has(w.toLowerCase())) continue
    seen.add(w.toLowerCase()); out.push({ w, t })
  }
  return out
}

// Свой вопрос: вид по полям. → { kind: choice | tf | input | build | order | match, ... } или null.
export function cleanQuestion(raw, warn, where) {
  if (!isObj(raw)) { warn(where + ': a question object is expected'); return null }
  const q = cleanText(own(raw, 'q') !== undefined ? raw.q : own(raw, 'question'), 220)
  const why = cleanText(own(raw, 'why') !== undefined ? raw.why : own(raw, 'explain'), 240), hint = cleanText(own(raw, 'hint'), 160), say = cleanText(own(raw, 'say'), 120)
  const base = { q, ...(why ? { why } : {}), ...(hint ? { hint } : {}), ...(say ? { say } : {}) }
  const pairs = own(raw, 'pairs')
  if (pairs !== undefined) {
    const list = (Array.isArray(pairs) ? pairs : []).map((p) => (Array.isArray(p) ? [cleanText(p[0], 40), cleanText(p[1], 60)] : typeof p === 'string' && p.indexOf('=') > 0 ? [cleanText(p.slice(0, p.indexOf('=')), 40), cleanText(p.slice(p.indexOf('=') + 1), 60)] : ['', ''])).filter((p) => p[0] && p[1]).slice(0, 5)
    if (list.length < 2) { warn(where + '.pairs: at least 2 pairs [left, right] expected'); return null }
    return { kind: 'match', ...base, pairs: list }
  }
  const order = own(raw, 'order')
  if (order !== undefined) {
    const parts = (Array.isArray(order) ? order : typeof order === 'string' ? order.trim().split(/\s+/) : []).map((p) => cleanText(p, 30)).filter(Boolean).slice(0, 10)
    if (parts.length < 2) { warn(where + '.order: a list of 2-10 parts (or a phrase) expected'); return null }
    return { kind: 'order', ...base, parts }
  }
  const a = own(raw, 'a') !== undefined ? raw.a : own(raw, 'answer')
  const rawWrong = own(raw, 'wrong') !== undefined ? raw.wrong : own(raw, 'options')
  if (!q && !say) { warn(where + ': q is missing'); return null }
  if (typeof a === 'boolean') return { kind: 'tf', ...base, a }
  const wrong = (Array.isArray(rawWrong) ? rawWrong : []).map((w) => cleanText(w, 70)).filter(Boolean)
  const at = cleanText(a, 70)
  if (!at) { warn(where + ': a (the right answer) is missing'); return null }
  const others = [...new Set(wrong.filter((w) => w.toLowerCase() !== at.toLowerCase()))].slice(0, 3)
  if (others.length) return { kind: 'choice', ...base, a: at, wrong: others }
  if (typeof a === 'number' && isFinite(a)) { const unit = cleanText(own(raw, 'unit'), 12); return { kind: 'input', ...base, a, ...(unit ? { unit } : {}) } }
  // Ответ словом без неверных вариантов: слово собирают по буквам (фразу по словам).
  if (at.length < 2 || at.length > 28) { warn(where + ': add wrong: [..] options for this answer'); return null }
  return { kind: 'build', ...base, a: at }
}
function cleanQuestions(raw, warn, where) {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) { warn(where + ' must be a list'); return [] }
  return raw.slice(0, MAX_QUESTIONS).map((q, i) => cleanQuestion(q, warn, where + '[' + i + ']')).filter(Boolean)
}

// Герой и помощник: вид из набора или эмодзи, имя, цвет.
function cleanWho(raw, def, warn, where) {
  const o = { kind: def.kind, name: def.name, color: def.color }
  if (raw === undefined) return o
  if (typeof raw === 'string') raw = { kind: raw }
  if (!isObj(raw)) { warn(where + ' must be an object'); return o }
  const k = own(raw, 'kind')
  if (k !== undefined) { if (KINDS.includes(String(k).toLowerCase())) o.kind = String(k).toLowerCase(); else warn(where + '.kind: unknown "' + String(k).slice(0, 20) + '", use ' + KINDS.join(' ')) }
  const e = own(raw, 'emoji')
  if (typeof e === 'string' && e.trim() && [...e.trim()].length <= 4) o.emoji = e.trim()
  const n = cleanText(own(raw, 'name'), 24); if (n) o.name = n
  const c = own(raw, 'color'); if (c !== undefined) { if (color(c)) o.color = color(c); else warn(where + '.color: not a #hex color') }
  return o
}

export function normalizeTheme(raw) {
  const warnings = []
  const warn = (w) => { if (warnings.length < 40) warnings.push(w) }
  if (!isObj(raw)) { if (raw !== undefined && raw !== null) warn('theme must be an object'); raw = {} }
  const one = (k, list, d, alias) => { let v = own(raw, k); if (v === undefined) return d; if (typeof v === 'string') { v = v.toLowerCase(); if (alias && own(alias, v)) v = alias[v] } if (list.includes(v)) return v; warn(k + ': unknown "' + String(v).slice(0, 20) + '", use ' + list.join(' ')); return d }
  const lang = one('lang', LANGS, 'en'), X0 = TEXTS[lang]
  const mode = one('mode', MODES, 'quiz', { journey: 'map', path: 'map', runner: 'lanes', run: 'lanes', gates: 'lanes', test: 'quiz', memory: 'pairs', cards: 'pairs', explore: 'walk', campus: 'walk' })
  const look = one('look', LOOKS, 'kids', { kid: 'kids', child: 'kids', adult: 'calm', minimal: 'calm' })
  const T = { lang, mode, look, title: cleanText(own(raw, 'title'), 44) || X0.name, subtitle: cleanText(own(raw, 'subtitle'), 90) }
  // Язык содержания (для озвучки и чисел задач): код из двух букв, по умолчанию язык интерфейса.
  const cl = own(raw, 'contentLang')
  T.contentLang = typeof cl === 'string' && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(cl.trim()) ? cl.trim().toLowerCase() : lang
  if (cl !== undefined && T.contentLang !== String(cl).trim().toLowerCase()) warn('contentLang: a language code like en, ru, pt, de expected')
  T.setting = one('setting', SETTINGS, look === 'calm' ? 'modern' : mode === 'map' ? 'fantasy' : 'nature', { forest: 'nature', sea: 'underwater', ocean: 'underwater', city: 'modern', campus: 'modern', university: 'modern', castle: 'medieval', class: 'school', classroom: 'school', books: 'library' })
  T.music = one('music', MOODS.concat(['none']), look === 'calm' ? 'none' : 'adventure')
  const acc = own(raw, 'color'); if (acc !== undefined && !color(acc)) warn('color: not a #hex color')
  T.color = color(acc) || ''
  T.seed = Math.round(num(own(raw, 'seed'), 1, 1, 99999))
  T.camera = one('camera', CAMERAS, 'front', { behind: 'front', three4: 'front', top: 'front', isometric: 'iso' })
  T.pace = one('pace', PACES, 'calm', { slow: 'calm', easy: 'calm', hard: 'fast' })
  T.answer = one('answer', ANSWERS, 'mix')
  T.orientation = one('orientation', ORIENTATIONS, 'any', { vertical: 'portrait', horizontal: 'landscape' })
  T.reward = one('reward', REWARDS, look === 'calm' ? 'cup' : 'chest', { trophy: 'cup', medal: 'cup', certificate: 'diploma' })
  const numOf = (k, d, a, b) => { const v = own(raw, k); if (v === undefined) return d; if (typeof v !== 'number' || !isFinite(v)) { warn(k + ': a number ' + a + '-' + b + ' expected'); return d } return Math.round(num(v, d, a, b)) }
  T.lives = numOf('lives', mode === 'quiz' ? 3 : 0, 0, 9)
  T.timer = numOf('timer', 0, 0, 180)
  if (T.timer && T.timer < 5) T.timer = 5
  // count и perStop: 0 значит «сколько есть в содержании» (считает колода).
  T.count = numOf('count', 0, 3, 40)
  T.perStop = numOf('perStop', 0, 1, 8)
  T.pairs = numOf('pairs', 6, 3, 8)
  T.rounds = numOf('rounds', 2, 1, 5)
  const flag = (k, d) => { const v = own(raw, k); return v === undefined ? d : !!v }
  T.review = flag('review', true); T.shuffle = flag('shuffle', true); T.hints = flag('hints', mode !== 'lanes' && mode !== 'pairs'); T.speech = flag('speech', true)
  T.hero = cleanWho(own(raw, 'hero'), { kind: look === 'calm' ? 'kid' : 'fox', name: X0.heroName, color: look === 'calm' ? '#3f6fb5' : '#ff8a3d' }, warn, 'hero')
  T.helper = cleanWho(own(raw, 'helper'), { kind: look === 'calm' ? 'robot' : 'owl', name: X0.helperName, color: look === 'calm' ? '#6b7a90' : '#8a5cf0' }, warn, 'helper')

  // Упражнения из слов: список темы или все; listen уходит сам, если браузер не умеет говорить.
  const ex = own(raw, 'exercises')
  T.exercises = Array.isArray(ex) ? [...new Set(ex.filter((e) => EXERCISES.includes(e)))] : []
  if (ex !== undefined && !T.exercises.length) warn('exercises: a list of ' + EXERCISES.join(' ') + ' expected')
  if (!T.exercises.length) T.exercises = EXERCISES.slice()

  // Содержание: общее и по остановкам.
  T.math = cleanMath(own(raw, 'math'), warn, 'math')
  T.words = cleanWords(own(raw, 'words'), warn, 'words')
  T.questions = cleanQuestions(own(raw, 'questions'), warn, 'questions')
  let stops = own(raw, 'stops')
  if (stops !== undefined && !Array.isArray(stops)) { warn('stops must be a list'); stops = undefined }
  if (stops && stops.length > MAX_STOPS) warn('stops: at most ' + MAX_STOPS)
  const staged = mode === 'map' || mode === 'walk'
  if (stops && !staged) warn('stops: only for mode map or walk')
  const list = staged ? (stops || []).slice(0, MAX_STOPS) : []
  T.stops = list.map((s, i) => {
    const where = 'stops[' + i + ']'
    if (typeof s === 'string') s = { name: s }
    if (!isObj(s)) { warn(where + ' must be an object'); s = {} }
    const st = { name: cleanText(own(s, 'name'), 32) || fill(X0.stopName, { n: i + 1 }), icon: '', text: cleanText(own(s, 'text'), 140), math: cleanMath(own(s, 'math'), warn, where + '.math'), words: cleanWords(own(s, 'words'), warn, where + '.words'), questions: cleanQuestions(own(s, 'questions'), warn, where + '.questions') }
    const ic = own(s, 'icon'); if (typeof ic === 'string' && ic.trim() && [...ic.trim()].length <= 4) st.icon = ic.trim()
    const at = own(s, 'at')
    if (at !== undefined) { if (Array.isArray(at) && at.length === 2 && at.every((v) => typeof v === 'number' && isFinite(v))) st.at = [num(at[0], 50, 0, 100), num(at[1], 50, 0, 100)]; else warn(where + '.at: [x, y] in percent 0-100 expected') }
    const img = own(s, 'image'); if (img !== undefined) { if (typeof img === 'string' && IMAGE.test(img) && !img.includes('..')) st.image = img; else warn(where + '.image: assets/<name>.png expected') }
    return st
  })
  if (staged && T.stops.length < 2) {
    if (stops && stops.length) warn('stops: at least 2 expected, default stops added')
    const n = Math.round(num(own(raw, 'stopCount'), 5, 2, MAX_STOPS))
    while (T.stops.length < n) T.stops.push({ name: fill(X0.stopName, { n: T.stops.length + 1 }), icon: '', text: '', math: [], words: [], questions: [] })
  }
  const has = (o) => o.math.length || o.words.length || o.questions.length
  if (!has(T) && !T.stops.some(has)) { warn('no content: set math, words or questions; addition for grade 2 is used'); T.math = cleanMath('add', warn, 'math') }

  // Картинки человека: фон экранов. Битый путь: рисованный фон и замечание.
  T.images = {}
  const im = own(raw, 'images')
  if (im !== undefined && !isObj(im)) warn('images must be an object { start, map, tasks, finish }')
  if (isObj(im)) for (const k of Object.keys(im)) { if (!IMAGE_KEYS.includes(k)) { warn('images.' + k.slice(0, 20) + ': unknown key, use ' + IMAGE_KEYS.join(' ')); continue } const v = im[k]; if (typeof v === 'string' && IMAGE.test(v) && !v.includes('..')) T.images[k] = v; else warn('images.' + k + ': assets/<name>.png expected') }

  // Тексты: тема пишет свои строки, слова экрана по языку.
  const X = { ...X0, intro: X0.intro[mode] }, rt = own(raw, 'texts')
  if (rt !== undefined && !isObj(rt)) warn('texts must be an object')
  if (isObj(rt)) for (const k of Object.keys(rt)) { if (!THEME_TEXTS.includes(k)) { warn('texts.' + k.slice(0, 20) + ': unknown key, use ' + THEME_TEXTS.join(' ')); continue } const t = cleanText(rt[k], 110); if (t) X[k] = t }
  T.texts = X
  const rs = own(raw, 'sounds')
  if (rs !== undefined && !isObj(rs)) warn('sounds must be an object')
  T.sounds = cleanSounds(rs, SOUND_KEYS, warn)
  return { theme: T, warnings }
}

export function checkTheme(raw) {
  const { theme, warnings } = normalizeTheme(raw)
  return { ok: warnings.length === 0, theme, warnings }
}
