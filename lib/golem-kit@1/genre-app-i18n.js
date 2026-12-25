// Interface words of the game-like app engine (genre-app) in Kazakh, Russian, English and Portuguese.
// Every language has the same keys. Praise lists have 8 phrases each. No long dashes anywhere.

export const LANGS = ['kk', 'ru', 'en', 'pt']

const KK = {
  title: 'Сабақтар', start: 'Бастау', next: 'Әрі қарай', check: 'Тексеру', gotIt: 'Түсінікті', skip: 'Өткізу',
  right: 'Дұрыс!', wrong: 'Қате', wrongSoft: 'Сәл қалды', answerIs: 'Дұрыс жауап:', chapter: '{n}-тарау', lesson: 'Сабақ', talk: 'Әңгіме',
  choice: 'Таңдау', reward: 'Сыйлық', final: 'Мереке', locked: 'Әзірге жабық', go: 'Бастау', path: 'Жол', album: 'Альбом',
  sticker: 'жапсырма', streakDays: '{n} күн қатарынан', inARow: '{n} қатарынан!', lessonDone: 'Сабақ аяқталды!',
  accuracy: 'дәлдік', xp: 'ұпай', open: 'Ашу', tapToOpen: 'Сандықты аш', newPage: 'Жаңа бет!', newItem: 'Жаңа қазына!',
  grewF: '{name} өсті!', grewM: '{name} өсті!', grewN: 'Жаңа кезең', toPath: 'Жолға', restart: 'Басынан бастау',
  restartAsk: 'Бүкіл прогресс өшеді. Басынан бастаймыз ба?', yes: 'Иә', no: 'Жоқ', cancel: 'Болдырмау',
  posStart: 'басында', posMid: 'ортасында', posEnd: 'соңында', soundIn: '«{word}» сөзінде {label} дыбысы {pos}.',
  pickAnswer: 'Жауапты таңда', pickAll: 'Барлық дұрысын таңда', pickedOf: '{n} / {m} таңдалды', pickOdd: 'Артығын тап',
  buildWord: 'Сөзді құрастыр', putOrder: 'Ретімен қой', matchPairs: 'Жұптарды тап', sortThem: 'Үйлеріне апар',
  trueFalse: 'Дұрыс па?', isTrue: 'Дұрыс', isFalse: 'Қате', findLetter: 'Әріпті тап', wherePos: 'Дыбыс қайда?',
  hearIt: 'Дыбысты естисің бе?', newWord: 'Жаңа сөз', learnSay: 'Бұл сөзді есте сақта', hint: 'Көмек', shuffle: 'Араластыру', erase: 'Өшіру',
  traits: 'Мінез', words: 'Үйренген сөздер', rewards: 'Қазыналар', week: 'Апта', noLessons: 'Әзірге сабақ жоқ',
  finaleLine: 'Сен бүкіл жолды жүріп өттің!', interesting: 'Қызық екен!', tryAgain: 'Тағы ойлан',
  sound: 'Дыбыс', settings: 'Баптаулар', exit: 'Шығу', who: 'Кім?', you: 'Сен', storyBegins: 'Әңгіме басталады',
  goal: 'Мақсат', chaptersOf: '{n} тарау', starsLabel: 'жұлдыз', time: 'уақыт', continue: 'Жалғастыру', mood: 'Көңіл',
  pageOf: '{n}-бет', album2: 'Альбомға', thread: 'Жолдас', sub: '{n} сабақ',
  days: ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'],
  praise: ['Дұрыс!', 'Керемет!', 'Жарайсың!', 'Тамаша!', 'Өте жақсы!', 'Бәрекелді!', 'Дәл таптың!', 'Міне, осылай!'],
}

const RU = {
  title: 'Уроки', start: 'Начать', next: 'Дальше', check: 'Проверить', gotIt: 'Понятно', skip: 'Пропустить',
  right: 'Верно!', wrong: 'Ошибка', wrongSoft: 'Почти получилось', answerIs: 'Правильный ответ:', chapter: 'Глава {n}', lesson: 'Урок', talk: 'История',
  choice: 'Выбор', reward: 'Награда', final: 'Праздник', locked: 'Пока закрыто', go: 'Начать', path: 'Путь', album: 'Альбом',
  sticker: 'наклейка', streakDays: '{n} дн. подряд', inARow: '{n} подряд!', lessonDone: 'Урок пройден!',
  accuracy: 'точность', xp: 'очков', open: 'Открыть', tapToOpen: 'Открой сундук', newPage: 'Новая страница!', newItem: 'Новая находка!',
  grewF: '{name} выросла!', grewM: '{name} вырос!', grewN: 'Новый этап', toPath: 'К пути', restart: 'Начать заново',
  restartAsk: 'Весь прогресс сотрётся. Начать сначала?', yes: 'Да', no: 'Нет', cancel: 'Отмена',
  posStart: 'в начале', posMid: 'в середине', posEnd: 'в конце', soundIn: 'В слове «{word}» звук {label} {pos}.',
  pickAnswer: 'Выбери ответ', pickAll: 'Выбери все верные', pickedOf: 'выбрано {n} из {m}', pickOdd: 'Найди лишнее',
  buildWord: 'Собери слово', putOrder: 'Расставь по порядку', matchPairs: 'Найди пары', sortThem: 'Отведи по домикам',
  trueFalse: 'Верно или нет?', isTrue: 'Верно', isFalse: 'Неверно', findLetter: 'Найди букву', wherePos: 'Где звук?',
  hearIt: 'Слышишь звук?', newWord: 'Новое слово', learnSay: 'Запомни это слово', hint: 'Подсказка', shuffle: 'Перемешать', erase: 'Стереть',
  traits: 'Характер', words: 'Выученные слова', rewards: 'Находки', week: 'Неделя', noLessons: 'Уроков пока нет',
  finaleLine: 'Ты прошёл весь путь!', interesting: 'Интересно!', tryAgain: 'Подумай ещё',
  sound: 'Звук', settings: 'Настройки', exit: 'Выйти', who: 'Кто?', you: 'Ты', storyBegins: 'История начинается',
  goal: 'Цель', chaptersOf: '{n} {n:глава,главы,глав}', starsLabel: 'звёзды', time: 'время', continue: 'Продолжить', mood: 'Настроение',
  pageOf: 'Страница {n}', album2: 'В альбом', thread: 'Спутник', sub: '{n} {n:урок,урока,уроков}',
  days: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'],
  praise: ['Верно!', 'Отлично!', 'Умница!', 'Здорово!', 'Так держать!', 'Супер!', 'В точку!', 'Именно так!'],
}

const EN = {
  title: 'Lessons', start: 'Start', next: 'Continue', check: 'Check', gotIt: 'Got it', skip: 'Skip',
  right: 'Correct!', wrong: 'Not quite', wrongSoft: 'Almost', answerIs: 'Correct answer:', chapter: 'Chapter {n}', lesson: 'Lesson', talk: 'Story',
  choice: 'Choice', reward: 'Reward', final: 'Party', locked: 'Locked for now', go: 'Start', path: 'Path', album: 'Album',
  sticker: 'sticker', streakDays: '{n}-day streak', inARow: '{n} in a row!', lessonDone: 'Lesson complete!',
  accuracy: 'accuracy', xp: 'points', open: 'Open', tapToOpen: 'Open the chest', newPage: 'New page!', newItem: 'New find!',
  grewF: '{name} grew up!', grewM: '{name} grew up!', grewN: 'A new stage', toPath: 'To the path', restart: 'Start over',
  restartAsk: 'All progress will be erased. Start over?', yes: 'Yes', no: 'No', cancel: 'Cancel',
  posStart: 'at the start', posMid: 'in the middle', posEnd: 'at the end', soundIn: 'In “{word}” the sound {label} is {pos}.',
  pickAnswer: 'Choose the answer', pickAll: 'Choose all correct', pickedOf: '{n} of {m} chosen', pickOdd: 'Find the odd one',
  buildWord: 'Build the word', putOrder: 'Put in order', matchPairs: 'Match the pairs', sortThem: 'Take them home',
  trueFalse: 'True or false?', isTrue: 'True', isFalse: 'False', findLetter: 'Find the letter', wherePos: 'Where is the sound?',
  hearIt: 'Do you hear the sound?', newWord: 'New word', learnSay: 'Remember this word', hint: 'Hint', shuffle: 'Shuffle', erase: 'Erase',
  traits: 'Character', words: 'Words learned', rewards: 'Finds', week: 'Week', noLessons: 'No lessons yet',
  finaleLine: 'You walked the whole path!', interesting: 'Interesting!', tryAgain: 'Think again',
  sound: 'Sound', settings: 'Settings', exit: 'Exit', who: 'Who?', you: 'You', storyBegins: 'The story begins',
  goal: 'Goal', chaptersOf: '{n} {n:chapter,chapters}', starsLabel: 'stars', time: 'time', continue: 'Continue', mood: 'Mood',
  pageOf: 'Page {n}', album2: 'To the album', thread: 'Companion', sub: '{n} {n:lesson,lessons}',
  days: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  praise: ['Correct!', 'Great!', 'Nice one!', 'Brilliant!', 'Keep it up!', 'Super!', 'Spot on!', 'Exactly!'],
}

const PT = {
  title: 'Lições', start: 'Começar', next: 'Continuar', check: 'Verificar', gotIt: 'Entendi', skip: 'Pular',
  right: 'Certo!', wrong: 'Quase', wrongSoft: 'Quase lá', answerIs: 'Resposta certa:', chapter: 'Capítulo {n}', lesson: 'Lição', talk: 'História',
  choice: 'Escolha', reward: 'Prêmio', final: 'Festa', locked: 'Bloqueado por enquanto', go: 'Começar', path: 'Trilha', album: 'Álbum',
  sticker: 'figurinha', streakDays: '{n} dias seguidos', inARow: '{n} seguidas!', lessonDone: 'Lição concluída!',
  accuracy: 'precisão', xp: 'pontos', open: 'Abrir', tapToOpen: 'Abra o baú', newPage: 'Nova página!', newItem: 'Novo achado!',
  grewF: '{name} cresceu!', grewM: '{name} cresceu!', grewN: 'Uma nova fase', toPath: 'Para a trilha', restart: 'Recomeçar',
  restartAsk: 'Todo o progresso será apagado. Recomeçar?', yes: 'Sim', no: 'Não', cancel: 'Cancelar',
  posStart: 'no início', posMid: 'no meio', posEnd: 'no fim', soundIn: 'Em “{word}” o som {label} está {pos}.',
  pickAnswer: 'Escolha a resposta', pickAll: 'Escolha todas as certas', pickedOf: '{n} de {m} escolhidas', pickOdd: 'Ache o diferente',
  buildWord: 'Monte a palavra', putOrder: 'Coloque em ordem', matchPairs: 'Ligue os pares', sortThem: 'Leve para casa',
  trueFalse: 'Verdadeiro ou falso?', isTrue: 'Verdadeiro', isFalse: 'Falso', findLetter: 'Ache a letra', wherePos: 'Onde está o som?',
  hearIt: 'Você ouve o som?', newWord: 'Palavra nova', learnSay: 'Guarde esta palavra', hint: 'Dica', shuffle: 'Misturar', erase: 'Apagar',
  traits: 'Caráter', words: 'Palavras aprendidas', rewards: 'Achados', week: 'Semana', noLessons: 'Ainda não há lições',
  finaleLine: 'Você percorreu toda a trilha!', interesting: 'Interessante!', tryAgain: 'Pense de novo',
  sound: 'Som', settings: 'Ajustes', exit: 'Sair', who: 'Quem?', you: 'Você', storyBegins: 'A história começa',
  goal: 'Objetivo', chaptersOf: '{n} {n:capítulo,capítulos}', starsLabel: 'estrelas', time: 'tempo', continue: 'Continuar', mood: 'Humor',
  pageOf: 'Página {n}', album2: 'Para o álbum', thread: 'Companheiro', sub: '{n} {n:lição,lições}',
  days: ['Se', 'Te', 'Qa', 'Qi', 'Sx', 'Sá', 'Do'],
  praise: ['Certo!', 'Ótimo!', 'Muito bem!', 'Incrível!', 'Continue assim!', 'Super!', 'Na mosca!', 'Exatamente!'],
}

// Prompts of generated exercises. A theme may override them by exercise name through `say`.
const ASK = {
  kk: { sort: 'Бұл кімнің қонағы? Үйіне апар.', pickSound: '{name} {label} дыбысы бар қонақты күтіп тұр. Бұл кім?',
    oddSound: 'Бір қонақ көшені шатастырды. Ол кім?', letters: '«{word}» сөзінде {label} әрпі қайда? Соны бас.',
    hear: '«{word}» сөзінде {label} дыбысын естисің бе?', where: '«{word}» сөзінде {label} дыбысы қайда жасырынды?',
    pickPic: 'Қайсысы «{word}»?', pickHint: '{hint}', reverse: '«{word}» деген не?', build: '{hint}',
    pairs: 'Жұптарын тап', truth: '{word}: {hint}', odd: 'Қайсысы артық?', oddWhy: '{rest} бір топтан: {group}.' },
  ru: { sort: 'Чей это гость? Отведи его в домик.', pickSound: '{name} ждёт гостя со звуком {label}. Кто это?',
    oddSound: 'Один гость перепутал улицу. Кто?', letters: 'Где в слове «{word}» буква {label}? Нажми на неё.',
    hear: 'Слышишь звук {label} в слове «{word}»?', where: 'Где прячется звук {label} в слове «{word}»?',
    pickPic: 'Где «{word}»?', pickHint: '{hint}', reverse: 'Что такое «{word}»?', build: '{hint}',
    pairs: 'Найди пары', truth: '{word}: {hint}', odd: 'Что здесь лишнее?', oddWhy: '{rest} из одной группы: {group}.' },
  en: { sort: 'Whose guest is this? Take it home.', pickSound: '{name} is waiting for a guest with the sound {label}. Who is it?',
    oddSound: 'One guest is on the wrong street. Who?', letters: 'Where is the letter {label} in “{word}”? Tap it.',
    hear: 'Do you hear the sound {label} in “{word}”?', where: 'Where does the sound {label} hide in “{word}”?',
    pickPic: 'Which one is “{word}”?', pickHint: '{hint}', reverse: 'What is “{word}”?', build: '{hint}',
    pairs: 'Match the pairs', truth: '{word}: {hint}', odd: 'Which one does not belong?', oddWhy: '{rest} are one group: {group}.' },
  pt: { sort: 'De quem é este convidado? Leve-o para casa.', pickSound: '{name} espera um convidado com o som {label}. Quem é?',
    oddSound: 'Um convidado errou a rua. Quem?', letters: 'Onde está a letra {label} em “{word}”? Toque nela.',
    hear: 'Você ouve o som {label} em “{word}”?', where: 'Onde se esconde o som {label} em “{word}”?',
    pickPic: 'Qual é “{word}”?', pickHint: '{hint}', reverse: 'O que é “{word}”?', build: '{hint}',
    pairs: 'Ligue os pares', truth: '{word}: {hint}', odd: 'Qual não combina?', oddWhy: '{rest} são de um grupo: {group}.' },
}
Object.keys(ASK).forEach((l) => Object.keys(ASK[l]).forEach((k) => { ({ kk: KK, ru: RU, en: EN, pt: PT })[l]['ask_' + k] = ASK[l][k] }))

export const WORDS = { kk: KK, ru: RU, en: EN, pt: PT }

/** Word form for a number: forms 'one,few,many' use the Russian rule (1 глава, 3 главы, 5 глав), 'one,other' the
 *  one-or-more rule (1 chapter, 2 chapters). */
export function pluralOf(n, forms) {
  const f = String(forms).split(','), v = Math.abs(Math.round(Number(n) || 0))
  if (f.length >= 3) { const d = v % 10, h = v % 100; return d === 1 && h !== 11 ? f[0] : d >= 2 && d <= 4 && (h < 12 || h > 14) ? f[1] : f[2] }
  return v === 1 ? f[0] : f[f.length - 1]
}
/** Fill {name}-style slots and {n:form,forms} number forms. Unknown slots stay as they are (the theme layer warns). */
export function fillSlots(text, vars) {
  return String(text == null ? '' : text)
    .replace(/\{(\w+):([^{}]+)\}/g, (m, k, forms) => (vars && vars[k] != null ? pluralOf(vars[k], forms) : m))
    .replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m))
}

/** Word lookup for one language with theme overrides (say). Returns t(key, vars) with t.list(key). */
export function makeT(lang, overrides) {
  const base = WORDS[lang] || WORDS.ru
  const extra = overrides && typeof overrides === 'object' ? overrides : {}
  const t = (key, vars) => {
    const raw = typeof extra[key] === 'string' ? extra[key] : base[key]
    if (typeof raw !== 'string') return key
    return fillSlots(raw, vars)
  }
  t.list = (key) => (Array.isArray(base[key]) ? base[key].slice() : [])
  t.lang = WORDS[lang] ? lang : 'ru'
  return t
}
