// Interface words of the newer parts of the game-like app engine (genre-app): typed answers, cards, dialog,
// timeline, exams, the life screen and the class mode. Merged into WORDS of genre-app-i18n.js at load, so every
// language keeps the same keys. No long dashes anywhere.
import { WORDS } from './genre-app-i18n.js'

const MORE = {
  kk: {
    typeIt: 'Жауапты жаз', flipCards: 'Карточкалар', chatIt: 'Әңгімелес', putDates: 'Уақыт сызығы', cardsSay: 'Карточканы аудар да, білесің бе, айт',
    chatSay: '{name} сенімен сөйлескісі келеді. Жауап таңда.', tapToFlip: 'Аудару үшін бас', repeat: 'Қайталау', iKnow: 'Білемін',
    cardsKnown: 'Бірден білдің: {n} / {m}', typoNote: 'Қатемен жазылды, дұрысы: «{word}».',
    exam: 'Емтихан', courseExam: 'Қорытынды емтихан', examLead: '{n} сұрақ. Қателер қайталанбайды. Өту үшін {k} дұрыс жауап керек.',
    examGo: 'Емтиханды бастау', examPassed: 'Емтихан тапсырылды!', examFailed: 'Сәл жетпеді', examNeed: 'Тағы {n} дұрыс жауап керек еді.',
    examAgain: 'Қайта тапсыру', examScore: '{n} / {m} дұрыс',
    ageN: '{n} жас', life: 'Өмір', event: 'Оқиға', needBar: '{bar} жетпейді: {n} керек', barMoney: 'Ақша', barHealth: 'Денсаулық', barMood: 'Көңіл-күй',
    barEnergy: 'Күш', barStudy: 'Білім', barFriends: 'Достар', barFame: 'Атақ', barSkill: 'Шеберлік', barLove: 'Отбасы',
    team: 'Команда', turnOf: '{team} кезегі', passPhone: 'Телефонды «{team}» командасына бер', ready: 'Дайынбыз', score: 'Есеп',
    winner: '«{team}» жеңді!', drawGame: 'Тең түсті!', teamsResult: 'Командалар есебі',
    leaveAsk: 'Сабақтан шығасың ба? Бұл сабақтағы жауаптар сақталмайды.', stay: 'Жалғастыру',
    yearsGone: 'Жылдар өтті', wasNow: 'Бұрын', nowIs: 'Қазір', sayWord: 'Сөзді тыңда',
  },
  ru: {
    typeIt: 'Напиши ответ', flipCards: 'Карточки', chatIt: 'Поговори', putDates: 'Лента времени', cardsSay: 'Переверни карточку и честно скажи, знаешь ли ты её',
    chatSay: '{name} хочет поговорить. Выбери ответ.', tapToFlip: 'Нажми, чтобы перевернуть', repeat: 'Повторить', iKnow: 'Знаю',
    cardsKnown: 'Сразу знал: {n} из {m}', typoNote: 'Засчитано с опечаткой, правильно: «{word}».',
    exam: 'Экзамен', courseExam: 'Итоговый экзамен', examLead: '{n} {n:вопрос,вопроса,вопросов}. Ошибки не повторяются. Чтобы сдать, нужно {k} {k:верный ответ,верных ответа,верных ответов}.',
    examGo: 'Начать экзамен', examPassed: 'Экзамен сдан!', examFailed: 'Чуть-чуть не хватило', examNeed: 'Не хватило {n} {n:верного ответа,верных ответов,верных ответов}.',
    examAgain: 'Пересдать', examScore: '{n} из {m} верно',
    ageN: '{n}', life: 'Жизнь', event: 'Событие', needBar: 'Мало: {bar}, нужно {n}', barMoney: 'Деньги', barHealth: 'Здоровье', barMood: 'Настроение',
    barEnergy: 'Силы', barStudy: 'Знания', barFriends: 'Друзья', barFame: 'Слава', barSkill: 'Мастерство', barLove: 'Семья',
    team: 'Команда', turnOf: 'Ход: {team}', passPhone: 'Передай телефон команде «{team}»', ready: 'Мы готовы', score: 'Счёт',
    winner: 'Победа команды «{team}»!', drawGame: 'Ничья!', teamsResult: 'Счёт команд',
    leaveAsk: 'Выйти из урока? Ответы этого урока не сохранятся.', stay: 'Остаться',
    yearsGone: 'Прошли годы', wasNow: 'Было', nowIs: 'Стало', sayWord: 'Послушать слово',
  },
  en: {
    typeIt: 'Type the answer', flipCards: 'Cards', chatIt: 'Talk', putDates: 'Timeline', cardsSay: 'Flip the card and say honestly if you know it',
    chatSay: '{name} wants to talk. Pick your reply.', tapToFlip: 'Tap to flip', repeat: 'Repeat', iKnow: 'I know',
    cardsKnown: 'Known at once: {n} of {m}', typoNote: 'Counted with a typo, the spelling is “{word}”.',
    exam: 'Exam', courseExam: 'Final exam', examLead: '{n} {n:question,questions}. Mistakes do not come back. You need {k} right to pass.',
    examGo: 'Start the exam', examPassed: 'Exam passed!', examFailed: 'Almost there', examNeed: 'You needed {n} more right.',
    examAgain: 'Try again', examScore: '{n} of {m} right',
    ageN: 'Age {n}', life: 'Life', event: 'Event', needBar: 'Not enough {bar}: need {n}', barMoney: 'Money', barHealth: 'Health', barMood: 'Mood',
    barEnergy: 'Energy', barStudy: 'Knowledge', barFriends: 'Friends', barFame: 'Fame', barSkill: 'Skill', barLove: 'Family',
    team: 'Team', turnOf: 'Turn: {team}', passPhone: 'Pass the phone to team “{team}”', ready: 'We are ready', score: 'Score',
    winner: 'Team “{team}” wins!', drawGame: 'A draw!', teamsResult: 'Team score',
    leaveAsk: 'Leave the lesson? Your answers in it will not be saved.', stay: 'Stay',
    yearsGone: 'Years went by', wasNow: 'Then', nowIs: 'Now', sayWord: 'Hear the word',
  },
  pt: {
    typeIt: 'Escreva a resposta', flipCards: 'Cartões', chatIt: 'Converse', putDates: 'Linha do tempo', cardsSay: 'Vire o cartão e diga com sinceridade se você sabe',
    chatSay: '{name} quer conversar. Escolha a resposta.', tapToFlip: 'Toque para virar', repeat: 'Repetir', iKnow: 'Eu sei',
    cardsKnown: 'Sabia de primeira: {n} de {m}', typoNote: 'Valeu com um erro de digitação, o certo é “{word}”.',
    exam: 'Prova', courseExam: 'Prova final', examLead: '{n} {n:pergunta,perguntas}. Os erros não voltam. Para passar, {k} {k:certa,certas}.',
    examGo: 'Começar a prova', examPassed: 'Prova aprovada!', examFailed: 'Faltou pouco', examNeed: 'Faltaram {n} {n:certa,certas}.',
    examAgain: 'Tentar de novo', examScore: '{n} de {m} certas',
    ageN: '{n} anos', life: 'Vida', event: 'Acontecimento', needBar: 'Falta {bar}: precisa de {n}', barMoney: 'Dinheiro', barHealth: 'Saúde', barMood: 'Humor',
    barEnergy: 'Energia', barStudy: 'Saber', barFriends: 'Amigos', barFame: 'Fama', barSkill: 'Habilidade', barLove: 'Família',
    team: 'Equipe', turnOf: 'Vez: {team}', passPhone: 'Passe o celular para a equipe “{team}”', ready: 'Estamos prontos', score: 'Placar',
    winner: 'A equipe “{team}” venceu!', drawGame: 'Empate!', teamsResult: 'Placar das equipes',
    leaveAsk: 'Sair da lição? As respostas dela não serão salvas.', stay: 'Ficar',
    yearsGone: 'Os anos passaram', wasNow: 'Antes', nowIs: 'Agora', sayWord: 'Ouvir a palavra',
  },
}
Object.keys(MORE).forEach((l) => Object.assign(WORDS[l], MORE[l]))

/** Age in words: Russian needs the plural form (1 год, 2 года, 5 лет); other languages use the ageN pattern. */
export function ageText(n, lang, t) {
  const v = Math.round(Number(n) || 0)
  if (lang !== 'ru') return t('ageN', { n: v })
  const d = v % 10, h = v % 100
  const word = d === 1 && h !== 11 ? 'год' : d >= 2 && d <= 4 && (h < 12 || h > 14) ? 'года' : 'лет'
  return v + ' ' + word
}
export const MORE_KEYS = Object.keys(MORE.ru)
