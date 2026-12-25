/*
 * genre-shop2d-data.js: наборы лавок движка «мастерская, магазин, кухня» (genre-shop2d.js, задание 2d-engines, движок C,
 * 03.12.2026). Рецепты таблицей данных: ящики дают исходные детали, станция превращает деталь в другую за время (и может
 * передержать: подгорело, перегрелось), заказ это набор деталей на подносе. Движок рисует по этим таблицам ящики,
 * станции, подносы, облачка заказов и доску; тема выбирает набор (kind) и может дать свои рецепты из деталей набора.
 *
 *   KITS[kind] = { setting, music, look, sources: [деталь], stations: [{ look, in, out, time, burn, slots }],
 *                  recipes: [{ id, parts: [детали], price, side, name: [ru, en, pt] }], who: [посетители], burnt }
 *   PARTS[деталь] = { name: [ru, en, pt], color }   цвет нужен смеси (зелье) и искрам
 *
 * Без Phaser и DOM: тесты гоняют на голом node.
 */
export const KIND_KEYS = ['burger', 'coffee', 'pizza', 'robots', 'potions', 'flowers']
// Обычные люди (04.12.2026, листы людей кодом golem-sprites@1): мужчина, женщина, дедушка, бабушка, мальчик, девушка.
export const PEOPLE = ['Man', 'Woman', 'Grandpa', 'Grandma', 'Kid', 'Girl']
export const WHO = [...PEOPLE, 'Human', 'Ninja_2', 'Orc', 'Wolf', 'Green_Blob']

// Детали всех наборов: имя на трёх языках и основной цвет.
export const PARTS = {
  bun: { name: ['булка', 'bun', 'pão'], color: '#e0a352' },
  meat: { name: ['сырая котлета', 'raw patty', 'carne crua'], color: '#d8707a' },
  patty: { name: ['котлета', 'patty', 'hambúrguer'], color: '#7a4a2e' },
  cheese: { name: ['сыр', 'cheese', 'queijo'], color: '#ffc93c' },
  lettuce: { name: ['салат', 'lettuce', 'alface'], color: '#6cc04a' },
  tomato: { name: ['помидор', 'tomato', 'tomate'], color: '#e8453c' },
  potato: { name: ['картошка', 'potato', 'batata'], color: '#c99a5b' },
  fries: { name: ['картошка фри', 'fries', 'batata frita'], color: '#ffd24a' },
  cup: { name: ['стакан', 'cup', 'copo'], color: '#f4efe6' },
  soda: { name: ['газировка', 'soda', 'refrigerante'], color: '#e8453c' },
  coffee: { name: ['кофе', 'coffee', 'café'], color: '#6b3f24' },
  milk: { name: ['молоко', 'milk', 'leite'], color: '#f6f6f2' },
  foam: { name: ['пенка', 'foam', 'espuma'], color: '#fbf3e4' },
  choco: { name: ['шоколад', 'chocolate', 'chocolate'], color: '#5a3320' },
  dough: { name: ['тесто', 'dough', 'massa'], color: '#f1dfb8' },
  croissant: { name: ['круассан', 'croissant', 'croissant'], color: '#e3a54e' },
  base: { name: ['корж', 'crust', 'massa assada'], color: '#e8b866' },
  sauce: { name: ['соус', 'sauce', 'molho'], color: '#d23a2a' },
  salami: { name: ['колбаса', 'salami', 'salame'], color: '#b8323a' },
  mushroom: { name: ['грибы', 'mushrooms', 'cogumelos'], color: '#c9a27a' },
  sheet: { name: ['лист металла', 'metal sheet', 'chapa'], color: '#a9b4c2' },
  body: { name: ['корпус', 'body', 'corpo'], color: '#5a8fd8' },
  bar: { name: ['пруток', 'metal rod', 'barra'], color: '#9aa3ad' },
  arm: { name: ['рука', 'arm', 'braço'], color: '#8a95a5' },
  chip: { name: ['чип', 'chip', 'chip'], color: '#2fae6a' },
  head: { name: ['голова', 'head', 'cabeça'], color: '#d8dee8' },
  wheel: { name: ['колесо', 'wheel', 'roda'], color: '#34373d' },
  battery: { name: ['батарея', 'battery', 'bateria'], color: '#ffd23d' },
  flask: { name: ['колба', 'flask', 'frasco'], color: '#cfe8f6' },
  brew: { name: ['отвар', 'brew', 'caldo'], color: '#6ab8e8' },
  herb: { name: ['трава', 'herb', 'erva'], color: '#4caf50' },
  crystal: { name: ['кристалл', 'crystal', 'cristal'], color: '#8a6bff' },
  dust: { name: ['пыльца', 'crystal dust', 'pó mágico'], color: '#c56bff' },
  shroom: { name: ['мухомор', 'toadstool', 'cogumelo'], color: '#e8453c' },
  rose: { name: ['роза', 'rose', 'rosa'], color: '#e0314f' },
  tulip: { name: ['тюльпан', 'tulip', 'tulipa'], color: '#ff7ab6' },
  sunflower: { name: ['подсолнух', 'sunflower', 'girassol'], color: '#ffc928' },
  fern: { name: ['папоротник', 'fern', 'samambaia'], color: '#3f9a46' },
  paper: { name: ['бумага', 'paper', 'papel'], color: '#e9d8b4' },
  wrap: { name: ['обёртка', 'wrapping', 'embrulho'], color: '#d9b98a' },
  twine: { name: ['лента', 'ribbon', 'fita'], color: '#ff5a8a' },
  bow: { name: ['бант', 'bow', 'laço'], color: '#ff3d7a' },
  burnt: { name: ['подгорело', 'burnt', 'queimado'], color: '#2a2220' },
  scrap: { name: ['брак', 'scrap', 'sucata'], color: '#4a4d52' },
  sludge: { name: ['жижа', 'sludge', 'gosma'], color: '#4a5a2a' },
}

// look станции: как её рисовать (genre-shop2d-art.js). time и burn в секундах, slots: сколько деталей сразу.
export const KITS = {
  burger: {
    setting: 'modern', music: 'hyper', look: 'diner', burnt: 'burnt', plate: 'plate', who: ['Man', 'Woman', 'Kid', 'Girl', 'Grandpa'],
    sources: ['bun', 'meat', 'cheese', 'lettuce', 'tomato', 'potato', 'cup'],
    stations: [
      { look: 'grill', in: 'meat', out: 'patty', time: 4, burn: 7, slots: 2 },
      { look: 'fryer', in: 'potato', out: 'fries', time: 4.5, burn: 8, slots: 1 },
      { look: 'soda', in: 'cup', out: 'soda', time: 2.5, burn: 0, slots: 1 },
    ],
    recipes: [
      { id: 'burger', parts: ['bun', 'patty'], price: 8, name: ['Бургер', 'Burger', 'Hambúrguer'] },
      { id: 'cheese', parts: ['bun', 'patty', 'cheese'], price: 11, name: ['Чизбургер', 'Cheeseburger', 'X-burguer'] },
      { id: 'fries', parts: ['fries'], price: 5, side: true, name: ['Картошка фри', 'Fries', 'Batata frita'] },
      { id: 'soda', parts: ['soda'], price: 4, side: true, name: ['Газировка', 'Soda', 'Refrigerante'] },
      { id: 'fresh', parts: ['bun', 'patty', 'lettuce', 'tomato'], price: 14, name: ['Овощной бургер', 'Garden Burger', 'X-salada'] },
      { id: 'big', parts: ['bun', 'patty', 'cheese', 'lettuce', 'tomato'], price: 18, name: ['Большой бургер', 'Big Burger', 'X-tudo'] },
    ],
  },
  coffee: {
    setting: 'modern', music: 'adventure', look: 'cafe', burnt: 'burnt', plate: 'saucer', who: ['Woman', 'Man', 'Girl', 'Grandma', 'Grandpa'],
    sources: ['cup', 'milk', 'choco', 'dough'],
    stations: [
      { look: 'espresso', in: 'cup', out: 'coffee', time: 3, burn: 0, slots: 2 },
      { look: 'steamer', in: 'milk', out: 'foam', time: 2.5, burn: 0, slots: 1 },
      { look: 'oven', in: 'dough', out: 'croissant', time: 5, burn: 8, slots: 2 },
    ],
    recipes: [
      { id: 'espresso', parts: ['coffee'], price: 5, name: ['Эспрессо', 'Espresso', 'Espresso'] },
      { id: 'latte', parts: ['coffee', 'foam'], price: 8, name: ['Латте', 'Latte', 'Latte'] },
      { id: 'croissant', parts: ['croissant'], price: 5, side: true, name: ['Круассан', 'Croissant', 'Croissant'] },
      { id: 'mocha', parts: ['coffee', 'foam', 'choco'], price: 11, name: ['Мокко', 'Mocha', 'Mocha'] },
      { id: 'choco', parts: ['coffee', 'choco'], price: 8, name: ['Кофе с шоколадом', 'Choco Coffee', 'Café com chocolate'] },
    ],
  },
  pizza: {
    setting: 'modern', music: 'adventure', look: 'pizzeria', burnt: 'burnt', plate: 'board', who: ['Kid', 'Man', 'Woman', 'Girl', 'Grandpa'],
    sources: ['dough', 'sauce', 'cheese', 'salami', 'mushroom', 'cup'],
    stations: [
      { look: 'oven', in: 'dough', out: 'base', time: 5, burn: 8, slots: 2 },
      { look: 'soda', in: 'cup', out: 'soda', time: 2.5, burn: 0, slots: 1 },
    ],
    recipes: [
      { id: 'marg', parts: ['base', 'sauce', 'cheese'], price: 10, name: ['Маргарита', 'Margherita', 'Marguerita'] },
      { id: 'salami', parts: ['base', 'sauce', 'cheese', 'salami'], price: 14, name: ['С колбасой', 'Salami', 'Calabresa'] },
      { id: 'soda', parts: ['soda'], price: 4, side: true, name: ['Газировка', 'Soda', 'Refrigerante'] },
      { id: 'funghi', parts: ['base', 'sauce', 'cheese', 'mushroom'], price: 14, name: ['Грибная', 'Funghi', 'Funghi'] },
      { id: 'mix', parts: ['base', 'sauce', 'cheese', 'salami', 'mushroom'], price: 19, name: ['Ассорти', 'Supreme', 'Portuguesa'] },
    ],
  },
  robots: {
    setting: 'cyberpunk', music: 'hyper', look: 'workshop', burnt: 'scrap', plate: 'stand', who: ['Man', 'Woman', 'Grandpa', 'Grandma', 'Kid', 'Girl'],
    sources: ['sheet', 'bar', 'chip', 'wheel', 'battery'],
    stations: [
      { look: 'press', in: 'sheet', out: 'body', time: 3.5, burn: 0, slots: 1 },
      { look: 'lathe', in: 'bar', out: 'arm', time: 3, burn: 0, slots: 2 },
      { look: 'solder', in: 'chip', out: 'head', time: 4, burn: 8, slots: 1 },
    ],
    recipes: [
      { id: 'rover', parts: ['body', 'wheel'], price: 9, name: ['Робо-тележка', 'Rover Bot', 'Robô carrinho'] },
      { id: 'helper', parts: ['body', 'head', 'wheel'], price: 13, name: ['Робот-помощник', 'Helper Bot', 'Robô ajudante'] },
      { id: 'worker', parts: ['body', 'head', 'arm', 'wheel'], price: 17, name: ['Робот-работник', 'Worker Bot', 'Robô operário'] },
      { id: 'cell', parts: ['battery'], price: 4, side: true, name: ['Батарейка', 'Battery', 'Bateria'] },
      { id: 'mega', parts: ['body', 'head', 'arm', 'wheel', 'battery'], price: 22, name: ['Мега-робот', 'Mega Bot', 'Mega robô'] },
    ],
  },
  potions: {
    setting: 'fantasy', music: 'adventure', look: 'alchemy', burnt: 'sludge', plate: 'stand', who: ['Grandma', 'Man', 'Orc', 'Woman', 'Grandpa', 'Green_Blob', 'Girl'],
    sources: ['flask', 'herb', 'crystal', 'shroom'],
    stations: [
      { look: 'cauldron', in: 'flask', out: 'brew', time: 3.5, burn: 8, slots: 2 },
      { look: 'mortar', in: 'crystal', out: 'dust', time: 2.5, burn: 0, slots: 1 },
    ],
    recipes: [
      { id: 'heal', parts: ['brew', 'herb'], price: 8, name: ['Зелье лечения', 'Healing Potion', 'Poção de cura'] },
      { id: 'mana', parts: ['brew', 'dust'], price: 10, name: ['Зелье маны', 'Mana Potion', 'Poção de mana'] },
      { id: 'power', parts: ['brew', 'shroom'], price: 10, name: ['Зелье силы', 'Strength Potion', 'Poção de força'] },
      { id: 'elixir', parts: ['brew', 'herb', 'dust'], price: 15, name: ['Эликсир', 'Elixir', 'Elixir'] },
      { id: 'grand', parts: ['brew', 'herb', 'dust', 'shroom'], price: 20, name: ['Великое зелье', 'Grand Potion', 'Grande poção'] },
    ],
  },
  flowers: {
    setting: 'nature', music: 'adventure', look: 'florist', burnt: 'scrap', plate: 'table', who: ['Grandma', 'Woman', 'Girl', 'Man'],
    sources: ['rose', 'tulip', 'sunflower', 'fern', 'paper', 'twine'],
    stations: [
      { look: 'wrapper', in: 'paper', out: 'wrap', time: 2.5, burn: 0, slots: 2 },
      { look: 'ribbon', in: 'twine', out: 'bow', time: 2, burn: 0, slots: 1 },
    ],
    recipes: [
      { id: 'one', parts: ['wrap', 'rose'], price: 6, name: ['Одна роза', 'Single Rose', 'Uma rosa'] },
      { id: 'spring', parts: ['wrap', 'tulip', 'tulip', 'bow'], price: 11, name: ['Весенний', 'Spring', 'Primavera'] },
      { id: 'sunny', parts: ['wrap', 'sunflower', 'fern', 'bow'], price: 12, name: ['Солнечный', 'Sunny', 'Ensolarado'] },
      { id: 'love', parts: ['wrap', 'rose', 'rose', 'fern', 'bow'], price: 16, name: ['Романтика', 'Romance', 'Romance'] },
      { id: 'mix', parts: ['wrap', 'rose', 'tulip', 'sunflower', 'bow'], price: 18, name: ['Ассорти', 'Garden Mix', 'Mix do jardim'] },
    ],
  },
}

// Как собирать картинку готового (genre-shop2d-art.js): по детали, которая есть в рецепте.
export function productLook(parts) {
  const has = (p) => parts.includes(p)
  if (has('bun') || (has('patty') && parts.length > 1)) return 'burger'
  if (has('base') || has('sauce')) return 'pizza'
  if (has('coffee') || has('foam')) return 'cup'
  if (has('body')) return 'robot'
  if (has('brew')) return 'flask'
  if (has('wrap')) return 'bouquet'
  return 'single'
}

// Все детали набора: из ящиков и со станций.
export function kitParts(kit) {
  return [...new Set(kit.sources.concat(kit.stations.map((s) => s.out)))]
}
