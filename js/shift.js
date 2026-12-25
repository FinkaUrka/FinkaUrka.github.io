// Касса, смены и мебель
const ITEMS = [
  { name: 'Бургер', icon: '🍔', price: 150 },
  { name: 'Чизбургер', icon: '🧀', price: 180 },
  { name: 'Картошка', icon: '🍟', price: 90 },
  { name: 'Кола', icon: '🥤', price: 70 },
  { name: 'Кофе', icon: '☕', price: 80 }
]
// menu: какие позиции есть; size: блюд в заказе; look: секунд на запоминание сверх 1 с за блюдо
// goal: какую долю суммы всех заказов смены надо заработать
const DAYS = [
  { menu: [0, 2, 3], guests: 4, size: [2, 2], look: 3, patience: 36, change: 0, goal: 0.65 },
  { menu: [0, 1, 2, 3], guests: 5, size: [2, 3], look: 2.5, patience: 32, change: 0, goal: 0.7 },
  { menu: [0, 1, 2, 3, 4], guests: 6, size: [3, 4], look: 2, patience: 31, change: 0, goal: 0.75 },
  { menu: [0, 1, 2, 3, 4], guests: 7, size: [3, 5], look: 1.5, patience: 29, change: 0.35, goal: 0.8 },
  { menu: [0, 1, 2, 3, 4], guests: 8, size: [4, 5], look: 1.2, patience: 28, change: 0.5, goal: 0.85 }
]
// секунд готовки по позициям ITEMS; одновременно готовится SLOTS + уровень лотков
const COOK = [2.4, 2.8, 1.8, 0.7, 1.2]
const SLOTS = 2
const UPGRADES = [
  { id: 'note', name: 'Блокнот', price: 500, max: 3, bonus: '+1 повтор заказа за смену (R)' },
  { id: 'grill', name: 'Быстрый гриль', price: 600, max: 2, bonus: 'готовка быстрее на 25%' },
  { id: 'trays', name: 'Ещё лоток', price: 700, max: 2, bonus: '+1 блюдо готовится сразу' },
  { id: 'calm', name: 'Диванчик в зале', price: 650, max: 3, bonus: 'гости ждут на 3 с дольше' }
]
// ужин действует на одну следующую смену
const DINNERS = [
  { id: 'noodles', name: 'Лапша', price: 120, energy: 20 },
  { id: 'steak', name: 'Горячий ужин', price: 300, energy: 40 }
]
// бодрость после сна: без ужина и на старой кровати
const SLEEP = { base: 55, bed: 15, poster: 5 }
const DAY_NEWS = ['', 'В меню появился чизбургер', 'В меню появился кофе, заказы больше', 'Гости начинают передумывать', 'Пятница: полный зал']
const FURNITURE = [
  { id: 'rug', name: 'Ковёр', price: 400, bonus: 'гости ждут на 3 с дольше' },
  { id: 'plant', name: 'Растение', price: 600, bonus: '+1 с на запоминание' },
  { id: 'lamp', name: 'Торшер', price: 800, bonus: '+1 с на запоминание' },
  { id: 'coffee', name: 'Кофеварка', price: 1200, bonus: 'гости ждут на 5 с дольше' },
  { id: 'bed', name: 'Новая кровать', price: 1500, bonus: '+1 репутация, +15 бодрости' },
  { id: 'tv', name: 'Телевизор', price: 2500, bonus: 'выручка +15%' },
  { id: 'poster', name: 'Картина', price: 350, bonus: '+5 бодрости после сна' }
]
// fav: любимый заказ; wait: множитель терпения
const CALLS = [
  { kind: 'wolf', name: 'Волк', text: 'Долгая ночь… Мне вот это.', fav: [0, 0, 3], wait: 1.1 },
  { kind: 'rabbit', name: 'Крольчиха', text: 'Побыстрее, пожалуйста!', fav: [2, 2, 3], wait: 0.75 },
  { kind: 'bear', name: 'Медведь', text: 'Голоден как после спячки.', fav: [1, 0, 2, 0], wait: 1.25 },
  { kind: 'cat', name: 'Кошка', text: 'Мрр. Запоминай.', fav: [4, 1, 3], wait: 0.9 },
  { kind: 'raccoon', name: 'Енот', text: 'Всё это с собой.', fav: [0, 2, 3], wait: 1 }
]
const FAV_CHANCE = 0.55
// чаевые: доля от чека по остатку терпения; быстрый верный заказ растит комбо
const TIPS = { fast: 0.6, mid: 0.3, rates: [0.3, 0.15, 0.05], comboStep: 0.25, comboMax: 4 }
// бодрость: тратится за каждый заказ; ниже low заказ виден на 1 с меньше
const ENERGY = { max: 100, perOrder: 15, perItem: 2, low: 40, coffee: 60 }
function makeGuest (d, n) {
  const c = CALLS[n % CALLS.length], size = Golem.randInt(d.size[0], d.size[1])
  const fav = c.fav.filter((i) => d.menu.includes(i)).slice(0, d.size[1])
  const usual = fav.length >= d.size[0] && Math.random() < FAV_CHANCE
  const order = usual ? fav : Array.from({ length: size }, () => Golem.pick(d.menu))
  return Object.assign({}, c, { order, usual })
}
// порядок блюд на подносе не важен: сравниваются отсортированные списки
const sameOrder = (a, b) => a.slice().sort().join() === b.slice().sort().join()
const icon = (i) => window.GOLEM_ART['food-' + i] ? '<img src="' + window.GOLEM_ART['food-' + i] + '" alt="">' : ITEMS[i].icon
const orderText = (list) => list.map((i) => icon(i) + ' ' + ITEMS[i].name).join(', ')
