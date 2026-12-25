/*
 * genre-learn-math.js: генераторы задач по математике для движка «учебная игра» (genre-learn.js).
 *
 * Тема не выписывает сотню примеров: она называет раздел и класс, а задачи с ответом, неверными вариантами (частые
 * ошибки) и коротким пояснением делает этот файл. Разделы: count (счёт), add и sub (сложение и вычитание), mul и div
 * (умножение и деление, таблица), fractions (дроби), percent (проценты), scale (масштаб карты и плана), equations
 * (уравнения). Сложность по классу 1–9. Тексты на трёх языках (ru, en, pt), числа пишутся по правилам языка.
 *
 *   mathTask({ topic, grade, table }, rng, lang) → { q, a, wrong: [..], why, keys, short? }
 *     a: число или строка-дробь 'n/d'; keys: 'int' | 'dec' | 'neg' (какие клавиши нужны для ввода) | 'none' (только выбор)
 *     short: короткая запись для карточек «пары» ('7 × 8'), когда она есть.
 *
 * Без DOM: тесты гоняют на голом node (tests/golemGenreLearn.test.mjs) и сверяют каждый ответ своим счётом.
 */
export const MATH_TOPICS = ['count', 'add', 'sub', 'mul', 'div', 'fractions', 'percent', 'scale', 'equations']
// Как раздел называют в теме: одно слово или привычное сочетание.
export const MATH_ALIAS = {
  counting: ['count'], addition: ['add'], plus: ['add'], subtraction: ['sub'], minus: ['sub'], addsub: ['add', 'sub'], arithmetic: ['add', 'sub', 'mul', 'div'],
  multiplication: ['mul'], multiply: ['mul'], times: ['mul'], table: ['mul'], division: ['div'], divide: ['div'], muldiv: ['mul', 'div'],
  fraction: ['fractions'], percents: ['percent'], percentage: ['percent'], scales: ['scale'], map: ['scale'], equation: ['equations'], algebra: ['equations'],
}
// Класс, с которого раздел обычно проходят: берётся, когда тема класс не назвала.
export const GRADE_DEFAULT = { count: 1, add: 2, sub: 2, mul: 3, div: 3, fractions: 5, percent: 6, scale: 6, equations: 5 }
export const GRADE_MIN = 1, GRADE_MAX = 9

// Генератор случайных чисел с зерном: одна и та же тема даёт те же задачи (проверка ботом повторяется).
export function mulberry(seed) {
  let a = (seed >>> 0) || 1
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const int = (rng, a, b) => a + Math.floor(rng() * (b - a + 1))
const pick = (rng, list) => list[Math.floor(rng() * list.length)]
export const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) { const t = a % b; a = b; b = t } return a || 1 }

// Число по правилам языка: разряды пробелом (en запятой) от 10 000, дробная часть через запятую (en точка).
export function fmt(n, lang) {
  if (typeof n !== 'number' || !isFinite(n)) return String(n)
  const neg = n < 0, v = Math.abs(Math.round(n * 1000) / 1000)
  let [i, f] = String(v).split('.')
  if (i.length > 4) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'en' ? ',' : ' ')
  return (neg ? '−' : '') + i + (f ? (lang === 'en' ? '.' : ',') + f : '')
}
export const frac = (n, d) => { const g = gcd(n, d); n /= g; d /= g; return d === 1 ? String(n) : n + '/' + d }
// Значение ответа числом: дробь 'n/d' и число; для сверки вариантов по значению.
export function valueOf(a) {
  if (typeof a === 'number') return a
  const m = /^(-?\d+)\/(\d+)$/.exec(String(a))
  return m ? +m[1] / +m[2] : parseFloat(String(a).replace(',', '.').replace('−', '-'))
}

// Слова задач. div: знак деления (в русской школе двоеточие).
const W = {
  ru: {
    div: ':', count: 'Сосчитай: {x}', countWhy: 'Считаем по одному: {x}', after: 'Какое число идёт после {a}?', before: 'Какое число стоит перед {a}?', afterWhy: 'После {a} идёт {b}', beforeWhy: 'Перед {a} стоит {b}',
    seq: 'Продолжи ряд: {x}, ?', seqWhy: 'Каждое число на {s} больше: {a} + {s} = {b}', bigger: 'Какое число больше: {a} или {b}?', smaller: 'Какое число меньше: {a} или {b}?', biggerWhy: '{a} больше, чем {b}',
    calc: 'Сколько будет {x}?', miss: 'Какое число пропущено: {x}?', bridge: 'сначала {a} + {b} = {c}, потом ещё {d}', split: '{a} × {b} = {c} × {b} + {d} × {b} = {e} + {f} = {g}', because: 'потому что {x}',
    partOf: 'Найди {f} от {n}', partWhy: '{n} {div} {d} = {q}, {q} × {k} = {a}', partWhy1: '{n} {div} {d} = {a}', fracBig: 'Какая дробь больше: {a} или {b}?', sameDen: 'Знаменатели равны: больше та дробь, у которой числитель больше',
    sameNum: 'Числители равны: больше та дробь, у которой знаменатель меньше', reduce: 'Сократи дробь {a}', reduceWhy: 'Делим числитель и знаменатель на {g}: {a}', common: 'Общий знаменатель {d}: {x}', fracMul: 'Числитель на числитель, знаменатель на знаменатель: {x}',
    whole: '{f} числа равны {n}. Найди число', wholeWhy: '{n} {div} {k} = {q}: это одна доля. {q} × {d} = {a}',
    pctOf: 'Сколько будет {p}% от {n}?', pctOfWhy: '1% от {n}: это {one}. {one} × {p} = {a}', pctHalf: '50%: это половина. {n} {div} 2 = {a}', pctQuarter: '25%: это четверть. {n} {div} 4 = {a}', pctTenth: '10%: это десятая часть. {n} {div} 10 = {a}',
    pctWhat: 'Сколько процентов составляет {a} от {b}?', pctWhatWhy: '{a} {div} {b} × 100 = {p}%', pctOff: 'Цена {n}. Скидка {p}%. Какая цена со скидкой?', pctOffWhy: 'Скидка: {p}% от {n} = {d}. {n} − {d} = {a}',
    pctUp: 'Было {n}, стало на {p}% больше. Сколько стало?', pctUpWhy: 'Прибавка: {p}% от {n} = {d}. {n} + {d} = {a}', pctWhole: '{p}% числа равны {n}. Найди число', pctWholeWhy: '1% числа: {n} {div} {p} = {one}. {one} × 100 = {a}',
    cm: 'см', m: 'м', km: 'км', sToGround: 'Масштаб {kind} 1 : {s}. На {on} отрезок {c} см. Сколько это {unit} на местности?', sToMap: 'Масштаб {kind} 1 : {s}. Расстояние на местности {g} {u}. Сколько сантиметров на {on}?',
    sFind: 'На {on} отрезок {c} см, а на местности это {g} {u}. Найди масштаб: 1 : ?', map: 'карты', plan: 'плана', onMap: 'карте', onPlan: 'плане', metres: 'метров', kms: 'километров',
    sOne: '1 см на {on}: это {s} см = {one} на местности', sGroundWhy: '{one1}. {c} × {v} = {a} {u}', sMapWhy: '{g} {u} = {gc} см. {gc} {div} {s} = {a} см', sFindWhy: '{g} {u} = {gc} см. {gc} {div} {c} = {a}. Масштаб 1 : {a}',
    eq: 'Реши уравнение: {x}', eqWhy: '{x}',
  },
  en: {
    div: '÷', count: 'Count: {x}', countWhy: 'Count one by one: {x}', after: 'Which number comes after {a}?', before: 'Which number comes before {a}?', afterWhy: '{b} comes after {a}', beforeWhy: '{b} comes before {a}',
    seq: 'Continue the pattern: {x}, ?', seqWhy: 'Each number is {s} more: {a} + {s} = {b}', bigger: 'Which number is greater: {a} or {b}?', smaller: 'Which number is smaller: {a} or {b}?', biggerWhy: '{a} is greater than {b}',
    calc: 'What is {x}?', miss: 'Which number is missing: {x}?', bridge: 'first {a} + {b} = {c}, then {d} more', split: '{a} × {b} = {c} × {b} + {d} × {b} = {e} + {f} = {g}', because: 'because {x}',
    partOf: 'Find {f} of {n}', partWhy: '{n} {div} {d} = {q}, {q} × {k} = {a}', partWhy1: '{n} {div} {d} = {a}', fracBig: 'Which fraction is greater: {a} or {b}?', sameDen: 'Same denominators: the greater numerator wins',
    sameNum: 'Same numerators: the smaller denominator gives the greater fraction', reduce: 'Simplify the fraction {a}', reduceWhy: 'Divide the top and the bottom by {g}: {a}', common: 'Common denominator {d}: {x}', fracMul: 'Top times top, bottom times bottom: {x}',
    whole: '{f} of a number is {n}. Find the number', wholeWhy: '{n} {div} {k} = {q}: that is one part. {q} × {d} = {a}',
    pctOf: 'What is {p}% of {n}?', pctOfWhy: '1% of {n} is {one}. {one} × {p} = {a}', pctHalf: '50% is a half. {n} {div} 2 = {a}', pctQuarter: '25% is a quarter. {n} {div} 4 = {a}', pctTenth: '10% is one tenth. {n} {div} 10 = {a}',
    pctWhat: 'What percent of {b} is {a}?', pctWhatWhy: '{a} {div} {b} × 100 = {p}%', pctOff: 'The price is {n}. The discount is {p}%. What is the new price?', pctOffWhy: 'Discount: {p}% of {n} = {d}. {n} − {d} = {a}',
    pctUp: 'It was {n} and grew by {p}%. How much is it now?', pctUpWhy: 'Growth: {p}% of {n} = {d}. {n} + {d} = {a}', pctWhole: '{p}% of a number is {n}. Find the number', pctWholeWhy: '1% of the number: {n} {div} {p} = {one}. {one} × 100 = {a}',
    cm: 'cm', m: 'm', km: 'km', sToGround: 'The {kind} scale is 1 : {s}. A line on the {on} is {c} cm. How many {unit} is it on the ground?', sToMap: 'The {kind} scale is 1 : {s}. The real distance is {g} {u}. How many centimetres is it on the {on}?',
    sFind: 'A line on the {on} is {c} cm, and on the ground it is {g} {u}. Find the scale: 1 : ?', map: 'map', plan: 'plan', onMap: 'map', onPlan: 'plan', metres: 'metres', kms: 'kilometres',
    sOne: '1 cm on the {on} is {s} cm = {one} on the ground', sGroundWhy: '{one1}. {c} × {v} = {a} {u}', sMapWhy: '{g} {u} = {gc} cm. {gc} {div} {s} = {a} cm', sFindWhy: '{g} {u} = {gc} cm. {gc} {div} {c} = {a}. The scale is 1 : {a}',
    eq: 'Solve the equation: {x}', eqWhy: '{x}',
  },
  pt: {
    div: '÷', count: 'Conte: {x}', countWhy: 'Contamos um por um: {x}', after: 'Qual número vem depois de {a}?', before: 'Qual número vem antes de {a}?', afterWhy: 'Depois de {a} vem {b}', beforeWhy: 'Antes de {a} vem {b}',
    seq: 'Continue a sequência: {x}, ?', seqWhy: 'Cada número é {s} a mais: {a} + {s} = {b}', bigger: 'Qual número é maior: {a} ou {b}?', smaller: 'Qual número é menor: {a} ou {b}?', biggerWhy: '{a} é maior que {b}',
    calc: 'Quanto é {x}?', miss: 'Qual número falta: {x}?', bridge: 'primeiro {a} + {b} = {c}, depois mais {d}', split: '{a} × {b} = {c} × {b} + {d} × {b} = {e} + {f} = {g}', because: 'porque {x}',
    partOf: 'Calcule {f} de {n}', partWhy: '{n} {div} {d} = {q}, {q} × {k} = {a}', partWhy1: '{n} {div} {d} = {a}', fracBig: 'Qual fração é maior: {a} ou {b}?', sameDen: 'Denominadores iguais: é maior a fração de maior numerador',
    sameNum: 'Numeradores iguais: é maior a fração de menor denominador', reduce: 'Simplifique a fração {a}', reduceWhy: 'Dividimos o numerador e o denominador por {g}: {a}', common: 'Denominador comum {d}: {x}', fracMul: 'Numerador vezes numerador, denominador vezes denominador: {x}',
    whole: '{f} de um número é {n}. Encontre o número', wholeWhy: '{n} {div} {k} = {q}: é uma parte. {q} × {d} = {a}',
    pctOf: 'Quanto é {p}% de {n}?', pctOfWhy: '1% de {n} é {one}. {one} × {p} = {a}', pctHalf: '50% é a metade. {n} {div} 2 = {a}', pctQuarter: '25% é um quarto. {n} {div} 4 = {a}', pctTenth: '10% é a décima parte. {n} {div} 10 = {a}',
    pctWhat: 'Que porcentagem de {b} é {a}?', pctWhatWhy: '{a} {div} {b} × 100 = {p}%', pctOff: 'O preço é {n}. O desconto é de {p}%. Qual é o novo preço?', pctOffWhy: 'Desconto: {p}% de {n} = {d}. {n} − {d} = {a}',
    pctUp: 'Era {n} e aumentou {p}%. Quanto ficou?', pctUpWhy: 'Aumento: {p}% de {n} = {d}. {n} + {d} = {a}', pctWhole: '{p}% de um número é {n}. Encontre o número', pctWholeWhy: '1% do número: {n} {div} {p} = {one}. {one} × 100 = {a}',
    cm: 'cm', m: 'm', km: 'km', sToGround: 'A escala {kind} é 1 : {s}. No {on} o trecho mede {c} cm. Quantos {unit} são no terreno?', sToMap: 'A escala {kind} é 1 : {s}. A distância real é de {g} {u}. Quantos centímetros são no {on}?',
    sFind: 'No {on} o trecho mede {c} cm e no terreno são {g} {u}. Encontre a escala: 1 : ?', map: 'do mapa', plan: 'da planta', onMap: 'mapa', onPlan: 'desenho', metres: 'metros', kms: 'quilômetros',
    sOne: '1 cm no {on} são {s} cm = {one} no terreno', sGroundWhy: '{one1}. {c} × {v} = {a} {u}', sMapWhy: '{g} {u} = {gc} cm. {gc} {div} {s} = {a} cm', sFindWhy: '{g} {u} = {gc} cm. {gc} {div} {c} = {a}. A escala é 1 : {a}',
    eq: 'Resolva a equação: {x}', eqWhy: '{x}',
  },
}
const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (m, k) => (o[k] !== undefined ? o[k] : m))

// Неверные варианты: кандидаты (частые ошибки) без ответа, без повторов и без отрицательных; не хватило: соседи ответа.
function wrongs(a, cands, rng, o = {}) {
  const out = [], seen = new Set([a]), r3 = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)
  const ok = (v) => typeof v === 'number' && isFinite(v) && (o.neg || v >= 0) && (o.dec || Number.isInteger(v)) && !seen.has(v)
  for (const c of cands) { const v = r3(c); if (ok(v)) { seen.add(v); out.push(v) } }
  const step = o.step || (Math.abs(a) >= 1000 ? 100 : Math.abs(a) >= 100 ? 10 : 1)
  for (let k = 1; out.length < 3 && k < 40; k++) for (const c of [a + k * step, a - k * step]) { const v = r3(c); if (out.length < 3 && ok(v)) { seen.add(v); out.push(v) } }
  // Порядок случайный, но ближние ошибки первыми не теряются: берём три из первых пяти.
  const head = out.slice(0, 5)
  for (let i = head.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [head[i], head[j]] = [head[j], head[i]] }
  return head.slice(0, 3)
}

const ITEMS = ['🍎', '⭐', '🐟', '🌸', '🚗', '🎈', '🍪', '🐞', '🍓', '⚽']

function genCount(g, rng, X, lang) {
  const kind = g <= 1 ? pick(rng, ['many', 'many', 'after', 'before', 'bigger', 'seq']) : pick(rng, ['many', 'after', 'before', 'bigger', 'smaller', 'seq', 'seq'])
  const top = g <= 1 ? 20 : 100
  if (kind === 'many') {
    const n = g <= 1 ? int(rng, 3, 9) : int(rng, 6, 14), it = pick(rng, ITEMS)
    return { q: fill(X.count, { x: it.repeat(n) }), a: n, wrong: wrongs(n, [n + 1, n - 1, n + 2], rng), why: fill(X.countWhy, { x: Array.from({ length: n }, (v, i) => i + 1).join(', ') }), keys: 'int' }
  }
  if (kind === 'after' || kind === 'before') {
    const a = int(rng, 2, top - 2), b = kind === 'after' ? a + 1 : a - 1
    return { q: fill(X[kind], { a }), a: b, wrong: wrongs(b, [kind === 'after' ? a - 1 : a + 1, a, b + (kind === 'after' ? 1 : -1)], rng), why: fill(X[kind + 'Why'], { a, b }), keys: 'int' }
  }
  if (kind === 'seq') {
    const s = pick(rng, g <= 1 ? [1, 2] : [2, 3, 5, 10]), a0 = int(rng, 1, g <= 1 ? 6 : 20), row = [a0, a0 + s, a0 + 2 * s, a0 + 3 * s], b = a0 + 4 * s
    return { q: fill(X.seq, { x: row.join(', ') }), a: b, wrong: wrongs(b, [b + 1, b - 1, b + s, row[3] + 1], rng), why: fill(X.seqWhy, { s, a: row[3], b }), keys: 'int' }
  }
  let a = int(rng, 1, top), b = int(rng, 1, top)
  if (a === b) b = a + 1
  const big = Math.max(a, b), small = Math.min(a, b), ans = kind === 'bigger' ? big : small
  return { q: fill(X[kind], { a, b }), a: ans, wrong: [ans === big ? small : big], why: fill(X.biggerWhy, { a: big, b: small }), keys: 'none' }
}

// Сложение и вычитание: пределы по классу; с 5 класса десятичные дроби с одним знаком.
function genAddSub(topic, g, rng, X, lang) {
  const dec = g >= 5 && rng() < 0.5, top = [0, 20, 100, 1000, 10000, 1000, 1000, 10000, 10000, 10000][g]
  const k = dec ? 10 : 1, F = (n) => fmt(n / k, lang)
  let a, b
  if (topic === 'add') { a = int(rng, g <= 1 ? 1 : Math.ceil(top / 20), Math.floor(top * 0.7)); b = int(rng, 1, Math.max(1, (g <= 1 && rng() < 0.5 ? 10 : top) - a)) } else { a = int(rng, g <= 1 ? 3 : Math.ceil(top / 10), top); b = int(rng, 1, a - (g <= 1 ? 0 : 1)) }
  if (dec) { a = int(rng, 11, 199); b = topic === 'add' ? int(rng, 11, 199) : int(rng, 5, a - 1) }
  const c = topic === 'add' ? a + b : a - b, sign = topic === 'add' ? '+' : '−'
  const expr = F(a) + ' ' + sign + ' ' + F(b), full = expr + ' = ' + F(c)
  const o = { dec, step: dec ? 0.1 : undefined }, val = (n) => Math.round(n) / k
  // Пропущенное число (со 2 класса, каждая четвёртая): ? + b = c.
  if (g >= 2 && !dec && rng() < 0.25) {
    const q = topic === 'add' ? '? + ' + F(b) + ' = ' + F(c) : '? − ' + F(b) + ' = ' + F(c)
    const why = topic === 'add' ? F(c) + ' − ' + F(b) + ' = ' + F(a) : F(c) + ' + ' + F(b) + ' = ' + F(a)
    return { q: fill(X.miss, { x: q }), a, wrong: wrongs(a, [topic === 'add' ? c + b : Math.abs(c - b), a + 1, a - 1, a + 10], rng), why, keys: 'int' }
  }
  let why = full
  // Переход через десяток у малышей: 8 + 5 это 8 + 2 = 10 и ещё 3.
  if (topic === 'add' && g <= 2 && a < 20 && b < 10 && (a % 10) + b > 10) { const to = 10 - (a % 10); why = full + ': ' + fill(X.bridge, { a, b: to, c: a + to, d: b - to }) }
  return { q: fill(X.calc, { x: expr }), a: val(c), wrong: wrongs(val(c), [val(c + k), val(c - k), val(c + 10 * k), val(c - 10 * k), val(topic === 'add' ? a - b : a + b)], rng, o), why, keys: dec ? 'dec' : 'int', short: expr }
}

function genMulDiv(topic, g, rng, X, lang, table) {
  let a, b
  if (table && table.length) { a = pick(rng, table); b = int(rng, 1, 10) } else if (g <= 2) { a = int(rng, 2, 5); b = int(rng, 1, 10) } else if (g === 3) { a = int(rng, 2, 9); b = int(rng, 2, 9) } else if (g === 4) { a = int(rng, 11, 99); b = int(rng, 2, 9) } else { a = int(rng, 11, 30); b = int(rng, 11, 20) }
  const c = a * b, F = (n) => fmt(n, lang)
  if (topic === 'mul') {
    const swap = rng() < 0.5 && !(table && table.length), x = swap ? b : a, y = swap ? a : b, expr = F(x) + ' × ' + F(y)
    let why = expr + ' = ' + F(c)
    if (a >= 11 && b <= 9 && a % 10) { const t = a - (a % 10), u = a % 10; why = fill(X.split, { a, b, c: t, d: u, e: t * b, f: u * b, g: F(c) }) }
    return { q: fill(X.calc, { x: expr }), a: c, wrong: wrongs(c, [a * (b + 1), a * (b - 1), (a + 1) * b, c + 10, c - 10, a + b], rng), why, keys: 'int', short: expr }
  }
  const expr = F(c) + ' ' + X.div + ' ' + F(a)
  return { q: fill(X.calc, { x: expr }), a: b, wrong: wrongs(b, [b + 1, b - 1, b + 2, a, b * 10], rng), why: expr + ' = ' + F(b) + ', ' + fill(X.because, { x: F(b) + ' × ' + F(a) + ' = ' + F(c) }), keys: 'int', short: expr }
}

// Дроби: до 4 класса доля числа и сравнение, 5 класс одинаковые знаменатели и сокращение, с 6 разные знаменатели.
function genFractions(g, rng, X, lang) {
  const kinds = g <= 4 ? ['part1', 'part1', 'cmpSame'] : g === 5 ? ['part', 'addSame', 'subSame', 'reduce', 'cmpNum'] : ['addDiff', 'subDiff', 'mul', 'part', 'whole', 'reduce']
  const kind = pick(rng, kinds), F = (n) => fmt(n, lang)
  const fw = (a, list) => { const va = valueOf(a), out = []; for (const w of list) if (w && Math.abs(valueOf(w) - va) > 1e-9 && !out.some((x) => Math.abs(valueOf(x) - valueOf(w)) < 1e-9) && valueOf(w) > 0) out.push(w); return out.slice(0, 3) }
  if (kind === 'part1' || kind === 'part') {
    const d = pick(rng, kind === 'part1' ? [2, 3, 4, 5, 10] : [3, 4, 5, 6, 8, 10]), k = kind === 'part1' ? 1 : int(rng, 2, d - 1), q = int(rng, 2, 12), n = d * q, a = q * k
    if (gcd(k, d) !== 1) return genFractions(g, rng, X, lang)
    return { q: fill(X.partOf, { f: k + '/' + d, n: F(n) }), a, wrong: wrongs(a, [n - k, q, n / k, a + d, q * (k + 1)], rng), why: fill(k === 1 ? X.partWhy1 : X.partWhy, { n: F(n), d, q, k, a, div: X.div }), keys: 'int', short: fill(X.partOf, { f: k + '/' + d, n: F(n) }) }
  }
  if (kind === 'whole') {
    const d = pick(rng, [3, 4, 5, 6, 8]), k = int(rng, 2, d - 1), q = int(rng, 2, 9), n = q * k, a = q * d
    if (gcd(k, d) !== 1) return genFractions(g, rng, X, lang)
    return { q: fill(X.whole, { f: k + '/' + d, n }), a, wrong: wrongs(a, [n * k, n + d, q * k, n * d], rng), why: fill(X.wholeWhy, { n, k, q, d, a, div: X.div }), keys: 'int' }
  }
  if (kind === 'cmpSame' || kind === 'cmpNum') {
    let p, q, why
    if (kind === 'cmpSame') { const d = int(rng, 3, 9), a = int(rng, 1, d - 2), b = int(rng, a + 1, d - 1); p = b + '/' + d; q = a + '/' + d; why = X.sameDen } else { const n = int(rng, 1, 3), a = int(rng, n + 1, 6), b = int(rng, a + 1, 9); p = n + '/' + a; q = n + '/' + b; why = X.sameNum }
    const first = rng() < 0.5
    return { q: fill(X.fracBig, { a: first ? p : q, b: first ? q : p }), a: p, wrong: [q], why, keys: 'none' }
  }
  if (kind === 'reduce') {
    const d0 = pick(rng, [2, 3, 4, 5, 7]), n0 = int(rng, 1, d0 - 1), m = int(rng, 2, 5)
    if (gcd(n0, d0) !== 1) return genFractions(g, rng, X, lang)
    const a = n0 + '/' + d0, src = n0 * m + '/' + d0 * m
    return { q: fill(X.reduce, { a: src }), a, wrong: fw(a, [n0 + 1 + '/' + d0, n0 + '/' + (d0 + 1), n0 * m + '/' + d0, n0 + '/' + d0 * m, d0 + '/' + n0]), why: fill(X.reduceWhy, { g: m, a }), keys: 'none' }
  }
  if (kind === 'addSame' || kind === 'subSame') {
    const d = pick(rng, [4, 5, 6, 7, 8, 9, 10]), add = kind === 'addSame'
    let x = int(rng, 1, d - 2), y = int(rng, 1, d - 1 - x)
    if (!add) { x = int(rng, 2, d - 1); y = int(rng, 1, x - 1) }
    const n = add ? x + y : x - y, a = frac(n, d), sign = add ? '+' : '−', expr = x + '/' + d + ' ' + sign + ' ' + y + '/' + d
    return { q: fill(X.calc, { x: expr }), a, wrong: fw(a, [frac(n, d * 2), n + 1 + '/' + d, frac(Math.max(1, n - 1), d), (add ? x + y : x) + '/' + (d + d), frac(n, d + 1)]), why: expr + ' = ' + n + '/' + d + (a !== n + '/' + d ? ' = ' + a : ''), keys: 'none', short: expr }
  }
  if (kind === 'mul') {
    const b = pick(rng, [2, 3, 4, 5]), d = pick(rng, [3, 4, 5, 6]), a0 = int(rng, 1, b - 1), c = int(rng, 1, d - 1), a = frac(a0 * c, b * d), expr = a0 + '/' + b + ' × ' + c + '/' + d
    return { q: fill(X.calc, { x: expr }), a, wrong: fw(a, [frac(a0 + c, b + d), frac(a0 * d, b * c), frac(a0 * c, b + d), frac(a0 + c, b * d), frac(a0 * c + 1, b * d)]), why: fill(X.fracMul, { x: a0 * c + '/' + b * d + (a !== a0 * c + '/' + b * d ? ' = ' + a : '') }), keys: 'none', short: expr }
  }
  // Разные знаменатели: сумма меньше единицы, разность положительная.
  const [b, d] = pick(rng, [[2, 3], [2, 4], [3, 4], [2, 5], [3, 6], [4, 6], [2, 6], [3, 5], [4, 8], [5, 10], [2, 8]]), add = kind === 'addDiff', l = (b * d) / gcd(b, d)
  let x = 1, y = int(rng, 1, d - 1)
  if (add) { if (x / b + y / d >= 1) y = 1 } else if (x / b <= y / d) { x = b - 1; y = 1; if (x / b <= y / d) return genFractions(g, rng, X, lang) }
  const nx = x * (l / b), ny = y * (l / d), n = add ? nx + ny : nx - ny, a = frac(n, l), sign = add ? '+' : '−', expr = x + '/' + b + ' ' + sign + ' ' + y + '/' + d
  return { q: fill(X.calc, { x: expr }), a, wrong: fw(a, [frac(add ? x + y : Math.abs(x - y) || 1, add ? b + d : Math.abs(b - d) || 1), frac(n + 1, l), frac(Math.max(1, n - 1), l), frac(x + y, l), frac(n, l * 2)]), why: fill(X.common, { d: l, x: nx + '/' + l + ' ' + sign + ' ' + ny + '/' + l + ' = ' + n + '/' + l + (a !== n + '/' + l ? ' = ' + a : '') }), keys: 'none', short: expr }
}

function genPercent(g, rng, X, lang) {
  const kind = pick(rng, g <= 5 ? ['of', 'of', 'what'] : ['of', 'what', 'off', 'up', 'whole']), F = (n) => fmt(n, lang)
  const p = pick(rng, g <= 5 ? [10, 20, 25, 50] : [5, 10, 15, 20, 25, 30, 40, 50, 60, 75])
  // Число, от которого процент выходит целым и «1%» тоже удобный.
  const base = (100 / gcd(p, 100)) * int(rng, 1, 9) * pick(rng, [1, 5, 10])
  const part = (base * p) / 100
  if (kind === 'of') {
    const why = p === 50 ? fill(X.pctHalf, { n: F(base), a: F(part), div: X.div }) : p === 25 ? fill(X.pctQuarter, { n: F(base), a: F(part), div: X.div }) : p === 10 ? fill(X.pctTenth, { n: F(base), a: F(part), div: X.div }) : fill(X.pctOfWhy, { n: F(base), one: F(base / 100), p, a: F(part) })
    return { q: fill(X.pctOf, { p, n: F(base) }), a: part, wrong: wrongs(part, [base - part, part * 10, part / 10, base / p, p], rng), why, keys: 'int', short: p + '% · ' + F(base) }
  }
  if (kind === 'what') return { q: fill(X.pctWhat, { a: F(part), b: F(base) }), a: p, wrong: wrongs(p, [100 - p, p + 10, p - 5, p * 2, p / 2], rng), why: fill(X.pctWhatWhy, { a: F(part), b: F(base), p, div: X.div }), keys: 'int' }
  if (kind === 'off' || kind === 'up') {
    const a = kind === 'off' ? base - part : base + part
    return { q: fill(kind === 'off' ? X.pctOff : X.pctUp, { n: F(base), p }), a, wrong: wrongs(a, [part, kind === 'off' ? base + part : base - part, kind === 'off' ? base - p : base + p, a + 10], rng), why: fill(kind === 'off' ? X.pctOffWhy : X.pctUpWhy, { p, n: F(base), d: F(part), a: F(a) }), keys: 'int' }
  }
  const one = part / p
  if (!Number.isInteger(one * 10)) return genPercent(g, rng, X, lang)
  return { q: fill(X.pctWhole, { p, n: F(part) }), a: base, wrong: wrongs(base, [part * p, part + p, (part * p) / 10, base * 10, base / 10], rng), why: fill(X.pctWholeWhy, { n: F(part), p, one: F(one), a: F(base), div: X.div }), keys: 'int' }
}

// Масштаб: план (1 : 50…500) и карта (1 : 1000…1 000 000); три вида задач: на местность, на карту, найти масштаб.
export const SCALES = { plan: [100, 200, 500], easy: [1000, 10000, 100000], hard: [5000, 20000, 25000, 50000, 200000, 500000, 1000000] }
function genScale(g, rng, X, lang) {
  const F = (n) => fmt(n, lang), isPlan = rng() < 0.3
  const s = pick(rng, isPlan ? SCALES.plan : g <= 5 ? SCALES.easy : SCALES.easy.concat(SCALES.hard))
  let c = int(rng, 1, 9)
  let gm = (c * s) / 100 // метров на местности
  // Километры, когда выходит ровно; иначе метры (и подбираем отрезок, чтобы метров было целое число).
  let km = gm >= 1000 && gm % 500 === 0
  if (km && gm % 1000) { c *= 2; gm *= 2 }
  if (!Number.isInteger(gm)) { c *= 2; gm *= 2 }
  const gv = km ? gm / 1000 : gm, u = km ? X.km : X.m, gc = gm * 100
  const kindW = isPlan ? X.plan : X.map, on = isPlan ? X.onPlan : X.onMap
  const oneV = km ? s / 100000 : s / 100, one = F(oneV) + ' ' + u
  const kind = pick(rng, ['ground', 'ground', 'map', 'find'])
  if (kind === 'ground') {
    return { q: fill(X.sToGround, { kind: kindW, s: F(s), on, c, unit: km ? X.kms : X.metres }), a: gv, unit: u, wrong: wrongs(gv, [gv * 10, gv / 10, c * 10, gv * 100, c, gv * 2], rng, { dec: !Number.isInteger(gv) }),
      why: fill(X.sGroundWhy, { one1: fill(X.sOne, { on, s: F(s), one }), c, v: one, a: F(gv), u }), keys: Number.isInteger(gv) ? 'int' : 'dec' }
  }
  if (kind === 'map') {
    return { q: fill(X.sToMap, { kind: kindW, s: F(s), g: F(gv), u, on }), a: c, unit: X.cm, wrong: wrongs(c, [c * 10, c + 1, c - 1, c * 2, c + 5], rng),
      why: fill(X.sMapWhy, { g: F(gv), u, gc: F(gc), s: F(s), a: c, div: X.div }), keys: 'int' }
  }
  return { q: fill(X.sFind, { on, c, g: F(gv), u }), a: s, wrong: wrongs(s, [s * 10, s / 10, s * 100, s / 100, gv * 100, s * 2], rng, { step: s }), why: fill(X.sFindWhy, { g: F(gv), u, gc: F(gc), c, a: F(s), div: X.div }), keys: 'int' }
}

// Уравнения: один шаг (2–4 класс), два шага (5–6), неизвестное с обеих сторон и отрицательные корни (с 7).
function genEquations(g, rng, X, lang) {
  const F = (n) => fmt(n, lang), top = g <= 2 ? 20 : g === 3 ? 100 : 200
  const kinds = g <= 3 ? ['x+a', 'a+x', 'x-a', 'a-x'] : g === 4 ? ['ax', 'x:a', 'x+a', 'a-x', 'b:x'] : g <= 6 ? ['ax+b', 'ax-b', '(x+a)b', 'ax'] : ['ax+b=cx+d', 'a(x-b)', 'ax+b', 'ax-b']
  const kind = pick(rng, kinds), D = X.div
  let x, eq, why, cands
  if (kind === 'x+a' || kind === 'a+x') { x = int(rng, 1, top - 2); const a = int(rng, 1, top - x), b = x + a; eq = kind === 'x+a' ? 'x + ' + a + ' = ' + b : a + ' + x = ' + b; why = 'x = ' + b + ' − ' + a + ' = ' + x; cands = [b + a, x + 1, x - 1, b] }
  else if (kind === 'x-a') { const a = int(rng, 1, Math.floor(top / 2)), b = int(rng, 1, Math.floor(top / 2)); x = a + b; eq = 'x − ' + a + ' = ' + b; why = 'x = ' + b + ' + ' + a + ' = ' + x; cands = [Math.abs(b - a), x + 1, x - 1, a] }
  else if (kind === 'a-x') { const a = int(rng, 3, top); x = int(rng, 1, a - 1); const b = a - x; eq = a + ' − x = ' + b; why = 'x = ' + a + ' − ' + b + ' = ' + x; cands = [a + b, x + 1, x - 1, b] }
  else if (kind === 'ax') { const a = int(rng, 2, 9); x = int(rng, 2, g <= 4 ? 12 : 25); const b = a * x; eq = a + ' · x = ' + b; why = 'x = ' + b + ' ' + D + ' ' + a + ' = ' + x; cands = [b - a, b * a, x + 1, x - 1] }
  else if (kind === 'x:a') { const a = int(rng, 2, 9), b = int(rng, 2, 12); x = a * b; eq = 'x ' + D + ' ' + a + ' = ' + b; why = 'x = ' + b + ' × ' + a + ' = ' + x; cands = [b, a + b, x + a, x - a] }
  else if (kind === 'b:x') { x = int(rng, 2, 9); const a = int(rng, 2, 12), b = a * x; eq = b + ' ' + D + ' x = ' + a; why = 'x = ' + b + ' ' + D + ' ' + a + ' = ' + x; cands = [b * a, b - a, x + 1, x - 1] }
  else if (kind === 'ax+b' || kind === 'ax-b') {
    const a = int(rng, 2, 9), plus = kind === 'ax+b'; x = g >= 7 && rng() < 0.3 ? -int(rng, 1, 9) : int(rng, 1, 12); const b = int(rng, 1, plus || g >= 7 ? 20 : Math.max(1, a * x - 1)), c = plus ? a * x + b : a * x - b, mid = a * x
    eq = a + 'x ' + (plus ? '+' : '−') + ' ' + b + ' = ' + F(c); why = a + 'x = ' + F(c) + ' ' + (plus ? '−' : '+') + ' ' + b + ' = ' + F(mid) + '; x = ' + F(mid) + ' ' + D + ' ' + a + ' = ' + F(x)
    cands = [plus ? (c + b) / a : (c - b) / a, x + 1, x - 1, mid, -x].map((v) => (Number.isInteger(v) ? v : Math.round(v) + 2))
  } else if (kind === '(x+a)b') { const a = int(rng, 1, 9), b = int(rng, 2, 6); x = int(rng, 1, 12); const c = (x + a) * b; eq = '(x + ' + a + ') · ' + b + ' = ' + c; why = 'x + ' + a + ' = ' + c + ' ' + D + ' ' + b + ' = ' + (x + a) + '; x = ' + (x + a) + ' − ' + a + ' = ' + x; cands = [x + a, c / b + a, x + 1, x - 1] }
  else if (kind === 'a(x-b)') { const a = int(rng, 2, 6), b = int(rng, 1, 9); x = int(rng, -5, 12); if (x === 0) x = 3; const c = a * (x - b); eq = a + '(x − ' + b + ') = ' + F(c); why = 'x − ' + b + ' = ' + F(c) + ' ' + D + ' ' + a + ' = ' + F(x - b) + '; x = ' + F(x - b) + ' + ' + b + ' = ' + F(x); cands = [x - b, x - 2 * b, x + 1, x - 1, -x] }
  else { const c0 = int(rng, 1, 4), a = c0 + int(rng, 1, 5); x = int(rng, -6, 9); if (x === 0) x = 2; const b = int(rng, 1, 15), d = (a - c0) * x + b; eq = a + 'x + ' + b + ' = ' + c0 + 'x ' + (d < 0 ? '− ' + -d : '+ ' + d); why = (a - c0) + 'x = ' + F(d) + ' − ' + b + ' = ' + F(d - b) + '; x = ' + F(d - b) + ' ' + D + ' ' + (a - c0) + ' = ' + F(x); cands = [x + 1, x - 1, -x, x + 2, d - b] }
  const neg = g >= 7
  return { q: fill(X.eq, { x: eq }), a: x, wrong: wrongs(x, cands, rng, { neg }), why, keys: neg ? 'neg' : 'int', short: eq }
}

/**
 * Одна задача раздела. spec: { topic, grade, table }; rng: функция 0..1; lang: ru | en | pt (иначе en).
 * Возвращает { q, a, wrong, why, keys, unit?, short?, topic, grade }. Никогда не бросает: незнакомый раздел считается сложением.
 */
export function mathTask(spec, rng, lang) {
  const topic = MATH_TOPICS.includes(spec && spec.topic) ? spec.topic : 'add'
  const g = Math.max(GRADE_MIN, Math.min(GRADE_MAX, Math.round((spec && spec.grade) || GRADE_DEFAULT[topic])))
  const X = W[lang] || W.en, L = W[lang] ? lang : 'en'
  let t
  for (let tries = 0; tries < 8; tries++) {
    t = topic === 'count' ? genCount(g, rng, X, L) : topic === 'add' || topic === 'sub' ? genAddSub(topic, g, rng, X, L) : topic === 'mul' || topic === 'div' ? genMulDiv(topic, g, rng, X, L, spec && spec.table)
      : topic === 'fractions' ? genFractions(g, rng, X, L) : topic === 'percent' ? genPercent(g, rng, X, L) : topic === 'scale' ? genScale(g, rng, X, L) : genEquations(g, rng, X, L)
    if (t && t.wrong.length) break
  }
  t.topic = topic; t.grade = g
  return t
}

// Ответ строкой для экрана: число по правилам языка, дробь как есть, с единицей измерения.
export function answerText(t, lang) {
  return (typeof t.a === 'number' ? fmt(t.a, W[lang] ? lang : 'en') : String(t.a)) + (t.unit ? ' ' + t.unit : '')
}
