/*
 * genre-learn-demos.js: темы стенда demo-genre-learn.html и тестов (tests/golemGenreLearn.test.mjs). Написаны так,
 * как их написал бы агент по настоящим просьбам людей: игра на масштаб (телефон вертикально, свайпы между полосами,
 * изометрия), «Волшебная библиотека» (путешествие по пяти стеллажам с Совёнком и сундуком звёзд, свои картинки
 * экранов), английский в университете (телефон горизонтально, джойстик, без спешки, почти всё по-английски), детская
 * таблица умножения и «пары» на португальском. Каждая проходит checkTheme без замечаний, бот проходит её до финала.
 */
export const DEMO_THEMES = {
  // «Математическая игра на масштаб»: телефон вертикально, свайпы переводят героя на соседнюю полосу, изометрия.
  scale: {
    title: 'Масштаб: бег картографа', subtitle: 'Беги к воротам с верным ответом', lang: 'ru', mode: 'lanes', camera: 'iso', orientation: 'portrait', look: 'kids', setting: 'nature',
    hero: { name: 'Картограф', kind: 'fox' }, math: { topic: 'scale', grade: 6 }, count: 10,
    texts: { win: 'Карта составлена!', finish: 'Сундук картографа' },
  },
  // «Волшебная библиотека: путешествие»: карта с пятью арочными стеллажами, задания с Совёнком, в конце сундук звёзд.
  library: {
    title: 'Волшебная библиотека', subtitle: 'Пройди пять стеллажей и открой сундук со звёздами', lang: 'ru', mode: 'map', look: 'kids', setting: 'library',
    hero: { name: 'Читатель', kind: 'kid', color: '#3f8fd8' }, helper: { name: 'Совёнок', kind: 'owl' }, reward: 'chest',
    stops: [
      { name: 'Стеллаж сказок', icon: '🧚', text: 'Вспомним героев сказок!', questions: [
        { q: 'Кто съел Колобка?', a: 'Лиса', wrong: ['Волк', 'Медведь', 'Заяц'], why: 'От зайца, волка и медведя Колобок ушёл, а лиса его перехитрила.' },
        { q: 'Золушка потеряла на балу хрустальную туфельку', a: true },
        { q: 'Деревянный мальчик с длинным носом', a: 'Буратино', hint: 'Его вырезал из полена папа Карло.' }] },
      { name: 'Стеллаж загадок', icon: '🔮', text: 'Отгадай мои загадки!', questions: [
        { q: 'Зимой и летом одним цветом', a: 'Ёлка', wrong: ['Берёза', 'Клён', 'Рябина'], why: 'Ёлка всегда зелёная: у неё не листья, а хвоя.' },
        { q: 'Не лает, не кусает, а в дом не пускает', a: 'Замок', wrong: ['Собака', 'Забор', 'Кошка'] },
        { q: 'Сто одёжек, и все без застёжек', a: 'Капуста', wrong: ['Лук', 'Морковь', 'Репа'] }] },
      { name: 'Стеллаж букв', icon: '🔤', text: 'Буквы рассыпались, собери их!', questions: [
        { q: 'Собери пословицу', order: 'Книга лучший друг' },
        { q: 'Сколько букв в русском алфавите?', a: 33, why: 'В русском алфавите 33 буквы: 10 гласных, 21 согласная и два знака.' },
        { q: 'Кто что пишет?', pairs: [['Поэт', 'стихи'], ['Сказочник', 'сказки'], ['Учёный', 'учебники']] }] },
      { name: 'Стеллаж чисел', icon: '🔢', text: 'Посчитаем книги на полках!', math: { topic: ['add', 'sub'], grade: 2 } },
      { name: 'Стеллаж природы', icon: '🌿', text: 'Последний стеллаж: про зверей и птиц.', questions: [
        { q: 'Кто где живёт?', pairs: [['Медведь', 'берлога'], ['Птица', 'гнездо'], ['Лиса', 'нора'], ['Пчела', 'улей']] },
        { q: 'Какая птица не умеет летать?', a: 'Пингвин', wrong: ['Ласточка', 'Сова', 'Орёл'], why: 'Пингвин плавает и ныряет, а крылья у него как ласты.' },
        { q: 'У паука шесть ног', a: false, why: 'У паука восемь ног. Шесть ног у насекомых.' }] },
    ],
    texts: { win: 'Библиотека открыта!', finish: 'Сундук с золотыми звёздами', helper: 'Я Совёнок! Нажми «Подсказка», если трудно.' },
  },
  // «Английский в университет, в основном всё на английском»: телефон горизонтально, джойстик, без спешки.
  campus: {
    title: 'Campus English', subtitle: 'Walk around the campus and talk to everyone', lang: 'en', mode: 'walk', look: 'calm', setting: 'modern', orientation: 'landscape',
    hero: { name: 'Student', kind: 'kid', color: '#3f6fb5' },
    stops: [
      { name: 'Library', icon: '📚', text: 'Hi! Help me sort the library cards.', words: ['library=библиотека', 'bookshelf=книжная полка', 'librarian=библиотекарь', 'to borrow=брать на время', 'deadline=крайний срок'] },
      { name: 'Dean\'s office', icon: '🗂️', text: 'Welcome! A few questions for the form.', questions: [
        { q: 'I ___ a first-year student.', a: 'am', wrong: ['is', 'are'], why: 'I am, you are, he or she is.' },
        { q: 'Where ___ the dean\'s office?', a: 'is', wrong: ['are', 'am'], why: 'The office is one thing: is.' },
        { q: 'Put the words in order', order: 'Could you help me please' }] },
      { name: 'Canteen', icon: '☕', text: 'Hungry? Order in English!', words: ['canteen=столовая', 'tray=поднос', 'receipt=чек', 'tea=чай', 'soup=суп'] },
      { name: 'Lecture hall', icon: '🎓', text: 'The lecture starts soon. Ready?', questions: [
        { q: 'A lecture is a talk given by a professor', a: true },
        { q: 'The opposite of "to pass an exam"', a: 'to fail', wrong: ['to take', 'to miss', 'to skip'], why: 'To pass: сдать, to fail: провалить.' },
        { q: 'Match the word and its meaning', pairs: [['schedule', 'расписание'], ['semester', 'семестр'], ['grade', 'оценка']] }] },
      { name: 'Dormitory', icon: '🏠', text: 'Your new room! Name the things.', words: ['roommate=сосед по комнате', 'key=ключ', 'laundry=стирка', 'floor=этаж', 'neighbour=сосед'] },
    ],
    texts: { win: 'Welcome to the university!', finish: 'Student card' }, reward: 'diploma',
  },
  // Детская таблица умножения: викторина с жизнями и серией верных ответов, космос.
  times: {
    title: 'Космическая таблица умножения', subtitle: 'Реши примеры и заправь ракету звёздами', lang: 'ru', mode: 'quiz', look: 'kids', setting: 'space',
    hero: { name: 'Пилот', kind: 'bunny', color: '#f2f2f7' }, helper: { name: 'Бип', kind: 'robot', color: '#4aa8e8' },
    math: { topic: ['mul', 'div'], table: [2, 3, 4, 5] }, count: 12, lives: 3, texts: { win: 'Ракета заправлена!', helper: 'Я Бип! Жми «Подсказка», если трудно.' },
  },
  // «Пары» на португальском: английские слова про животных.
  memory: {
    title: 'Memória: animais em inglês', subtitle: 'Vire as cartas e encontre a palavra e a tradução', lang: 'pt', contentLang: 'en', mode: 'pairs', look: 'kids', setting: 'underwater', pairs: 6, rounds: 2,
    words: ['cat=gato', 'dog=cachorro', 'fish=peixe', 'bird=pássaro', 'horse=cavalo', 'cow=vaca', 'frog=sapo', 'bear=urso', 'duck=pato', 'bee=abelha', 'lion=leão', 'whale=baleia'],
  },
}
// Картинки человека для «Волшебной библиотеки» (стенд с &images=1): файлы лежат в assets/ рядом с игрой.
export const LIBRARY_IMAGES = { start: 'assets/start.png', map: 'assets/map.png', tasks: 'assets/tasks.png', finish: 'assets/finish.png' }
// Места стеллажей на картинке карты, в процентах её ширины и высоты.
export const LIBRARY_SPOTS = [[14, 62], [32, 62], [50, 62], [68, 62], [86, 62]]
