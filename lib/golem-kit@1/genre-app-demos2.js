// More stand themes of the game-like app engine (genre-app), data only, the way the agent writes them.
// qazaq: first Kazakh words for a newcomer (Russian interface, adults): cards, typed answers on the Kazakh
//   keyboard, a chat, a chapter exam and the course exam. career: a life path into IT (teens): age in the
//   header, bars study, money and mood, events, a timeline and a chapter exam. klass: maths for the whole class
//   (kids, two teams on a projector): counting with pictures, sums, a day timeline. cozinha: a Portuguese
//   kitchen (pt interface): cards, typed words on the Portuguese keyboard, a chat in the market.

const W = (text, hint, why, pic) => ({ text, hint, why, pic: pic || '', pair: hint })

const qazaq = {
  lang: 'ru', title: 'Қазақша за 5 минут', tagline: 'Первые слова для жизни в Алматы', audience: 'adults', look: 'calm', font: 'clean', home: 'cover', nodes: 'stamp', rewards: 'page', music: 'none', seed: 12,
  hero: { name: 'Марина', gender: 'f', age: 28, hair: 'bun', hairColor: 'brown', skin: 'light', color: '#86bdea', bag: true },
  guide: { kind: 'panda', name: 'Бамбук', color: '#7fd0ad', scarf: true },
  cast: { apa: { name: 'Гүлнар апай', gender: 'f', age: 62, hair: 'bun', hairColor: 'grey', skin: 'tan', color: '#f29bb5' } },
  album: { name: 'Разговорник', item: 'страница' },
  story: {
    goal: 'Марина переехала в Алматы и хочет говорить с соседями по-казахски.', stakes: 'Пока она отвечает только «рахмет» и улыбается.',
    thread: { pic: 'letter', name: 'Записка от соседки' },
    finale: [['guide', 'Марина, теперь ты здороваешься, благодаришь и покупаешь хлеб по-казахски!', 'party'], ['hero', 'Рахмет, Бамбук! Сегодня соседка позвала меня на шай.', 'happy']],
  },
  chapters: [
    { title: 'Знакомство', sub: 'сәлем', place: 'city', color: 'sky', pic: 'idcard',
      intro: ['guide: Сәлем, Марина! Я Бамбук. Начнём с приветствий.', 'hero: Я знаю только «рахмет».', 'guide: Уже хорошо! Остальное запомним по карточкам.'],
      words: [W('сәлем', 'привет', 'Сәлем говорят друзьям и соседям.'), W('рахмет', 'спасибо', 'Рахмет знают все: с него и начнём.'), W('иә', 'да', 'Иә: короткое и вежливое «да».'), W('жоқ', 'нет', 'Жоқ значит «нет» и «нету».')],
      lessons: [
        { title: 'Привет и спасибо', steps: [
          { type: 'cards', q: 'Переверни карточку и проверь себя', cards: [['сәлем', 'привет'], ['рахмет', 'спасибо'], ['иә', 'да'], ['жоқ', 'нет']] },
          { type: 'type', q: 'Напиши по-казахски: «спасибо»', a: 'рахмет', why: 'Рахмет: «спасибо». Ответ «рахмет сізге» звучит ещё теплее.' },
          { type: 'choose', q: 'Как сказать «нет»?', a: 'жоқ', wrong: ['иә', 'сәлем'], why: 'Жоқ значит «нет», иә значит «да».' },
          { type: 'type', q: 'Напиши по-казахски: «привет»', a: 'сәлем', why: 'Буква ә звучит как мягкое «э».' }] },
        { title: 'В подъезде', steps: [
          { type: 'dialog', q: 'Соседка Гүлнар апай здоровается. Ответь ей', with: 'apa', lines: [
            ['Сәлеметсіз бе!', 'Сәлеметсіз бе!', ['Сау болыңыз!'], 'Сәлеметсіз бе: вежливое «здравствуйте». Сау болыңыз: «до свидания».'],
            ['Қалыңыз қалай?', 'Жақсы, рахмет!', ['Жоқ, рахмет.'], 'Қалыңыз қалай значит «как ваши дела?».']], end: 'Өте жақсы! Отлично!' },
          { type: 'truth', q: 'Сау болыңыз значит «здравствуйте».', a: false, why: 'Сау болыңыз говорят на прощание.' },
          { type: 'type', q: 'Напиши «да»', a: 'иә', why: 'Иә: короткое «да».' }] }],
      exam: { title: 'Экзамен главы', size: 5, pass: 0.6 },
      reward: { pic: 'idcard', name: 'Страница «Знакомство»', line: 'Пять слов, с которых начинается любой разговор.' } },
    { title: 'В гостях', sub: 'шай ішесіз бе?', place: 'kitchen', color: 'peach', pic: 'bowl',
      intro: ['hero: Соседка позвала меня на чай. Что там говорят?', 'guide: Сначала предложат шай. Выучим слова со стола.'],
      words: [W('нан', 'хлеб', 'Нан на столе всегда: его не кладут вверх дном.'), W('шай', 'чай', 'Шай пьют с молоком много раз за вечер.'), W('су', 'вода', 'Су: коротко и ясно.'), W('алма', 'яблоко', 'Алматы когда-то звался Алма-Ата: «отец яблок».', 'apple')],
      lessons: [
        { title: 'На столе', steps: [
          { type: 'cards', cards: [['нан', 'хлеб'], ['шай', 'чай'], ['су', 'вода'], ['алма', 'яблоко', 'apple']] },
          { type: 'type', q: 'Что это по-казахски?', pic: 'apple', a: 'алма', why: 'Алма: яблоко.' },
          { type: 'choose', q: 'Шай это ___', a: 'чай', wrong: ['хлеб', 'вода'], why: 'Шай: чай.' },
          { type: 'type', q: 'Напиши «хлеб»', a: 'нан', why: 'Нан: хлеб.' }] },
        { title: 'За чаем', steps: [
          { type: 'dialog', q: 'Гүлнар апай угощает. Ответь вежливо', with: 'apa', lines: [
            ['Шай ішесіз бе?', 'Иә, рахмет!', ['Жоқ, сәлем!'], 'Шай ішесіз бе: «будете чай?».'],
            ['Нан алыңыз!', 'Рахмет!', ['Сау болыңыз!'], 'Нан алыңыз: «берите хлеб».']], end: 'Қош келдіңіз! Добро пожаловать!' },
          { type: 'truth', q: 'Су значит «вода».', a: true, why: 'Су: вода.' }] }],
      reward: { pic: 'bowl', name: 'Страница «Дастархан»', line: 'Слова для стола и чая.' } },
    { title: 'На базаре', sub: 'бір, екі, үш', place: 'street', color: 'butter', pic: 'abacus',
      intro: ['guide: На базаре считают по-казахски. Выучим числа до пяти.', 'hero: Үш? Это три?', 'guide: Да! Ты уже угадываешь.'],
      words: [W('бір', 'один', 'Бір: один.'), W('екі', 'два', 'Екі: два.'), W('үш', 'три', 'Буква ү звучит как «ю» без «й».'), W('бес', 'пять', 'Бес: пять.')],
      lessons: [
        { title: 'Числа', steps: [
          { type: 'cards', cards: [['бір', '1'], ['екі', '2'], ['үш', '3'], ['бес', '5']] },
          { type: 'type', q: 'Напиши цифру 3 словом', a: 'үш', why: 'Үш: три.' },
          { type: 'choose', q: 'Екі это ___', a: '2', wrong: ['1', '5'], why: 'Екі: два.' },
          { type: 'type', q: 'Напиши «пять»', a: 'бес', why: 'Бес: пять.' }] }],
      reward: { pic: 'abacus', name: 'Страница «Счёт»', line: 'Теперь на базаре Марина понимает цену.' } },
  ],
  exam: { title: 'Итоговый экзамен', size: 8, pass: 0.7, place: 'hall', intro: ['guide: Марина, проверим всё сразу. Восемь вопросов без подсказок.'] },
}

const career = {
  lang: 'ru', title: 'Путь в IT', tagline: 'От первой программы до первой работы', audience: 'teens', look: 'pastel', font: 'bold', home: 'ages', nodes: 'pebble', rewards: 'chest', music: 'adventure', seed: 23,
  hero: { name: 'Даня', gender: 'm', age: 15, role: 'student', hair: 'curly', hairColor: 'dark', skin: 'tan', color: '#a998e4', bag: true },
  guide: { kind: 'dog', name: 'Байт', color: '#d9a46c', scarf: true },
  life: { bars: [{ key: 'study', name: 'Знания', start: 50 }, { key: 'money', name: 'Деньги', start: 30 }, { key: 'mood', name: 'Настроение', start: 60 }] },
  story: {
    goal: 'Даня хочет стать программистом. Решения о времени и деньгах ему предстоит принимать самому.', stakes: 'Можно выгореть, а можно забросить учёбу.',
    thread: { pic: 'phone', name: 'Старый телефон, на котором всё началось' },
    finale: [['guide', 'Даня, первая работа! Помнишь, как ты писал программы на старом телефоне?', 'party'], ['hero', 'Помню. Каждое решение было моим, и я ни о чём не жалею.', 'happy']],
  },
  chapters: [
    { title: 'Школа', sub: '15 лет', age: 15, place: 'school', color: 'lavender', pic: 'pencil',
      intro: ['guide: Гав! Я Байт. Буду рядом, пока ты учишься программировать.', 'hero: Мне 15, и я хочу сделать свою игру!'],
      events: [
        { who: 'guide', say: 'Друзья зовут в кино, а завтра контрольная по информатике.', options: [
          { text: 'Пойти в кино', change: { mood: 15, study: -10 }, reply: 'Фильм отличный, а контрольная далась тяжело.' },
          { text: 'books:Готовиться', change: { study: 15, mood: -5 }, reply: 'Пятёрка! Учитель предложил кружок программирования.', trait: 'Усердие' }] },
        { who: 'guide', say: 'Соседка просит настроить ей компьютер за 500 рублей.', options: [
          { text: 'Взяться за дело', change: { money: 15, study: 5 }, reply: 'Получилось! Первые заработанные деньги.' },
          { text: 'Отказаться: некогда', change: { mood: 5 }, reply: 'Вечер свободен.' }] }],
      lessons: [{ title: 'Первые слова программиста', steps: [
        { type: 'choose', q: 'Что такое баг?', a: 'Ошибка в программе', wrong: ['Новая функция', 'Название клавиши'], why: 'В 1947 году в компьютере нашли настоящего мотылька, и ошибки стали звать «жучками».' },
        { type: 'type', q: 'Язык разметки веб-страниц из четырёх букв', a: 'HTML', why: 'HTML: язык, которым размечают страницы сайтов.' },
        { type: 'truth', q: 'Язык Python назван в честь змеи.', a: false, why: 'Его назвали в честь комедийного шоу «Летающий цирк Монти Пайтона».' }] }],
      reward: { pic: 'pencil', name: 'Тетрадь с первой программой', line: 'Десять строк, которые всё изменили.' } },
    { title: 'Кружок', sub: '17 лет', age: 17, place: 'lab', color: 'mint', pic: 'microscope',
      intro: ['hero: Я в кружке робототехники. Тут пахнет паяльником!', 'guide: И историей! Давай узнаем, как всё начиналось.'],
      events: [
        { who: 'guide', say: 'Кружок платный, а летом можно подработать курьером.', options: [
          { text: 'Ходить в кружок', change: { study: 15, money: -10 }, reply: 'Твой робот проехал по линии с первого раза!' },
          { text: 'bike:Подработать курьером', change: { money: 20, mood: -5 }, reply: 'Деньги есть, но ноги гудят.' }] },
        { who: 'guide', say: 'Тебя зовут на городскую олимпиаду по программированию.', options: [
          { text: 'trophy:Участвовать', need: { study: 60 }, change: { study: 10, mood: 10 }, reply: 'Третье место! Тебя заметили.', trait: 'Упорство' },
          { text: 'Не в этот раз', change: { mood: 5 }, reply: 'Олимпиада будет и в следующем году.' }] }],
      lessons: [{ title: 'История компьютеров', steps: [
        { type: 'timeline', q: 'Расставь события по годам', items: [['1946', 'Электронный компьютер ENIAC'], ['1971', 'Первое письмо по электронной почте'], ['1991', 'Первый сайт в интернете'], ['2008', 'Магазин приложений для телефонов']], why: 'ENIAC весил около 27 тонн и занимал целую комнату.' },
        { type: 'choose', q: 'Что делает компилятор?', a: 'Переводит код в команды для машины', wrong: ['Рисует интерфейс', 'Чинит интернет'], why: 'Компилятор переводит понятный человеку код в машинные команды.' },
        { type: 'truth', q: 'Первый сайт в интернете работает до сих пор.', a: true, why: 'Его восстановили, и страницу 1991 года можно открыть и сегодня.' }] }],
      exam: { title: 'Зачёт по истории IT', size: 3, pass: 0.6 },
      reward: { pic: 'trophy', name: 'Грамота олимпиады', line: 'Висит над столом и напоминает: можно.' } },
    { title: 'Стажировка', sub: '20 лет', age: 20, place: 'city', color: 'sky', pic: 'idcard',
      intro: ['guide: Даня, тебе 20! Пора на первую стажировку.', 'hero: Страшно, но интересно.'],
      events: [
        { who: 'guide', say: 'Стажировка без зарплаты или работа в кафе?', options: [
          { text: 'idcard:Стажировка', change: { study: 20, money: -10 }, reply: 'Твой код впервые попал в настоящий продукт!', trait: 'Смелость' },
          { text: 'Работа в кафе', change: { money: 15, mood: 5 }, reply: 'Платят сразу, но код подождёт.' }] }],
      lessons: [{ title: 'Команда', steps: [
        { type: 'choose', q: 'Зачем программистам Git?', a: 'Хранить историю изменений кода', wrong: ['Рисовать макеты', 'Писать письма'], why: 'Git помнит каждое изменение и помогает работать вместе.' },
        { type: 'type', q: 'Как по-английски «ошибка»? Три буквы', a: 'bug', why: 'Bug: жук, а у программистов ошибка.' },
        { type: 'truth', q: 'Код-ревью: когда коллега читает твой код перед выпуском.', a: true, why: 'Так ловят ошибки до того, как их увидят люди.' }] }],
      reward: { pic: 'idcard', name: 'Пропуск стажёра', line: 'С фотографией, где Даня улыбается.' } },
  ],
}

const klass = {
  lang: 'ru', title: 'Считаем всем классом', tagline: 'Две команды, одна доска', audience: 'kids', look: 'bright', font: 'rounded', home: 'cover', nodes: 'page', rewards: 'chest', music: 'bells', seed: 41,
  hero: { name: 'Вика', gender: 'f', age: 7, hair: 'ponytail', hairColor: 'blond', skin: 'light', color: '#f29bb5', bow: '#e0645f' },
  guide: { kind: 'cat', name: 'Мурзик', color: '#f2b872', hat: 'cap' },
  class: { teams: ['Лисята', 'Совята'], mode: 'teams' },
  story: {
    goal: 'Класс Вики готовится к ярмарке. Надо всё сосчитать!', stakes: 'Без счёта на ярмарке перепутают шарики и яблоки.',
    finale: [['guide', 'Ярмарка готова! Обе команды считали здорово.', 'party'], ['hero', 'Ура! Можно идти на праздник!', 'party']],
  },
  chapters: [
    { title: 'Шарики', sub: 'считаем', place: 'school', color: 'butter', pic: 'balloon',
      intro: ['guide: Мяу! Команды готовы? Отвечаем по очереди.', 'hero: Первыми будут Лисята!'],
      lessons: [{ title: 'Считаем шарики', steps: [
        { type: 'math', topic: 'count', n: 2 },
        { type: 'math', topic: 'add', n: 2 },
        { type: 'truth', q: '5 больше, чем 3.', a: true, why: 'Пять: это три и ещё два.' }] }],
      reward: { pic: 'balloon', name: 'Шарик ярмарки', line: 'Его повесят над входом.' } },
    { title: 'День ярмарки', sub: 'по порядку', place: 'park', color: 'mint', pic: 'clock',
      intro: ['guide: Что делаем сначала, а что потом?', 'hero: Сначала завтрак, конечно!'],
      lessons: [{ title: 'Наш день', steps: [
        { type: 'timeline', q: 'Расставь дела по часам', items: [['8:00', 'Завтрак'], ['10:00', 'Открываем ярмарку'], ['13:00', 'Обед'], ['16:00', 'Концерт']], why: 'Утро, день, вечер: так и идут часы.' },
        { type: 'math', topic: 'sub', n: 2 },
        { type: 'choose', q: 'Сколько ног у двух котов?', a: '8', wrong: ['4', '6'], why: 'У каждого кота 4 ноги: 4 и 4 будет 8.' }] }],
      reward: { pic: 'clock', name: 'Часы ярмарки', line: 'Чтобы никто не опоздал.' } },
  ],
}

const cozinha = {
  lang: 'pt', title: 'Cozinha da Vovó', tagline: 'Palavras gostosas para cozinhar', audience: 'all', look: 'night', font: 'book', home: 'cover', nodes: 'stamp', rewards: 'page', music: 'pizzicato', seed: 58,
  hero: { name: 'Lia', gender: 'f', age: 10, hair: 'curly', hairColor: 'dark', skin: 'brown', color: '#ffd166' },
  guide: { kind: 'dog', name: 'Biscoito', color: '#c98b5a', bow: '#e0645f' },
  album: { name: 'Caderno de receitas', item: 'receita' },
  story: {
    goal: 'Lia quer fazer o bolo da vovó sozinha.', stakes: 'Sem os nomes certos, ela vai trocar o açúcar pelo sal!',
    finale: [['guide', 'Au! O bolo ficou perfeito, Lia!', 'party'], ['hero', 'Agora sei o nome de tudo na cozinha.', 'happy']],
  },
  chapters: [
    { title: 'A cozinha', sub: 'ingredientes', place: 'kitchen', color: 'peach', pic: 'bowl',
      intro: ['guide: Oi, Lia! Eu sou o Biscoito. Vamos ver o que temos aqui.', 'hero: Quero aprender tudo!'],
      lessons: [{ title: 'Na mesa', steps: [
        { type: 'cards', cards: [['maçã', 'fruta vermelha ou verde', 'apple'], ['queijo', 'feito de leite', 'cheese'], ['abacaxi', 'fruta com coroa', 'pineapple'], ['suco', 'bebida de frutas', 'juice']] },
        { type: 'type', q: 'Que fruta é esta?', pic: 'apple', a: 'maçã', why: 'Maçã tem til no a: ã.' },
        { type: 'type', q: 'Feito de leite, amarelo e com buracos', pic: 'cheese', a: 'queijo', why: 'Queijo: o rato adora!' },
        { type: 'choose', q: 'Qual fruta tem uma coroa?', a: 'pineapple:abacaxi', wrong: ['apple:maçã', 'juice:suco'], why: 'O abacaxi tem folhas no alto, como uma coroa.' }] }],
      reward: { pic: 'bowl', name: 'Receita do bolo', line: 'Escrita pela vovó, com uma mancha de chocolate.' } },
    { title: 'A feira', sub: 'comprar', place: 'city', color: 'rose', pic: 'pineapple',
      intro: ['hero: Falta o abacaxi! Vamos à feira.', 'guide: Lembre de pedir com educação.'],
      lessons: [{ title: 'Na barraca', steps: [
        { type: 'dialog', with: 'guide', lines: [
          ['Bom dia! O que você quer?', 'Um abacaxi, por favor.', ['Me dá logo isso.'], 'Por favor deixa o pedido educado.'],
          ['Custa cinco reais.', 'Aqui está. Obrigada!', ['Não quero pagar.'], 'Obrigada: quem fala é uma menina.']], end: 'Volte sempre!' },
        { type: 'type', q: 'Bebida feita de frutas', pic: 'juice', a: 'suco', why: 'Suco de laranja, de uva, de abacaxi...' },
        { type: 'truth', q: 'Abacaxi é um legume.', a: false, why: 'Abacaxi é uma fruta.' }] }],
      reward: { pic: 'pineapple', name: 'Abacaxi da feira', line: 'O mais doce da barraca.' } },
  ],
}

export const MORE_DEMOS = { qazaq, career, klass, cozinha }
