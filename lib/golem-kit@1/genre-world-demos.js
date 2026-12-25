/*
 * genre-world-demos.js: темы стенда demo-genre-world.html и теста tests/golemGenreWorld.test.mjs (бот проходит их
 * до победы). Образцы для Golem: стелс во дворе школы, кладбище с переноской, деревенский квест с разговорами,
 * база с охраной; ещё парк, лес и улица (каждый вид мира).
 */
export const DEMOS = {
  school: {
    title: 'Школьная тайна', lang: 'ru', subtitle: 'Собери подарки и тайком отнеси их сэмпаю — дежурные не должны тебя заметить',
    world: { kind: 'school', time: 'day', weather: 'clear', seed: 11 },
    hero: { name: 'Юки', model: 'Woman', color: '#f4f1ea', color2: '#24305a', skin: '#f1c9a5' },
    people: [
      { id: 'senpai', name: 'Сэмпай', role: 'quest', model: 'Human', color: '#2a2f3a', color2: '#1f2430', lines: ['О, это ты? Я жду на скамейке у главного корпуса.', 'Спасибо… Это правда мне?'], at: 'drop' },
      { id: 'friend', name: 'Мика', role: 'talk', model: 'Woman', color: '#f4f1ea', color2: '#7a2a3a', lines: ['Подарки спрятаны по всему двору!', 'Дежурные ходят кругами — пригнись в кустах.'] },
      { id: 'duty', name: 'Дежурный', role: 'patrol', model: 'Human', color: '#c83a3a', color2: '#2a2f3a', count: 3 },
      { id: 'kids', name: 'Ученики', role: 'group', model: 'Woman', color: '#f4f1ea', color2: '#24305a', count: 4 },
      { id: 'boys', name: 'Ученики', role: 'group', model: 'Human', color: '#f4f1ea', color2: '#2a2f3a', count: 3 },
      { id: 'walker', name: 'Школьник', role: 'walk', model: 'Human', color: '#e8e4da', color2: '#24305a', count: 5 },
    ],
    items: [{ id: 'gift', name: 'подарок', kind: 'carry', model: 'gift_round', count: 3, to: 'senpai' }, { id: 'note', name: 'записка', kind: 'collect', model: 'box_small', count: 3 }],
    goals: [{ type: 'talk', who: 'friend' }, { type: 'collect', item: 'note', count: 3 }, { type: 'deliver', item: 'gift', count: 3, to: 'senpai' }, { type: 'sneak', zone: 'exit' }],
    alarm: { mode: 'chase' }, lives: 3, music: 'adventure',
    texts: { win: 'Сэмпай всё понял!', lose: 'Тебя раскрыли…' },
  },
  graveyard: {
    title: 'Ragdoll Graveyard: Chaos & Care', lang: 'en', subtitle: 'Carry the poor ragdolls to their graves and keep the zombies off',
    world: { kind: 'graveyard', time: 'dusk', weather: 'fog', seed: 7 },
    hero: { name: 'Caretaker', model: 'Human', color: '#5a4a3a', color2: '#2a2a30', hp: 6 },
    people: [
      { id: 'keeper', name: 'Old Keeper', role: 'quest', model: 'Human', color: '#3a3a44', color2: '#2a2a30', lines: ['The ragdolls fell all over the cemetery again.', 'Drag them to the fresh graves by the east path.', 'Mind the zombies near the crypts!'], at: 'quest' },
      { id: 'mourner', name: 'Mourner', role: 'walk', model: 'Woman', color: '#2a2a33', color2: '#1f1f26', count: 4 },
      { id: 'zombie', name: 'Zombie', role: 'enemy', model: 'Zombie', count: 3, hp: 3 },
    ],
    items: [{ id: 'body', name: 'ragdoll', kind: 'drag', model: 'body', count: 4, to: 'drop' }],
    zones: [{ id: 'drop', name: 'fresh graves', at: 'drop', r: 4 }],
    goals: [{ type: 'talk', who: 'keeper' }, { type: 'deliver', item: 'body', count: 4, to: 'drop' }, { type: 'defeat', who: 'zombie', count: 3 }, { type: 'exit' }],
    lives: 3, music: 'horror',
    texts: { win: 'Everyone rests in peace', lose: 'The cemetery fell into chaos' },
  },
  village: {
    title: 'Пирог для старосты', lang: 'ru', subtitle: 'Помоги деревне: травы, письмо кузнецу и старый сундук',
    world: { kind: 'village', time: 'morning', weather: 'clear', seed: 3 },
    hero: { name: 'Ваня', model: 'Human', color: '#b0473a', color2: '#4a3a2a' },
    people: [
      { id: 'elder', name: 'Староста', role: 'quest', model: 'Human', color: '#d8c3a5', color2: '#5a4a3a', lines: ['Здравствуй! Собери травы у полей — пять пучков.', 'Отнеси письмо кузнецу, он ждёт.', 'Ключ от сундука потерялся где-то в деревне.'] },
      { id: 'smith', name: 'Кузнец', role: 'talk', model: 'Human', color: '#3a3a3a', color2: '#2a2a2a', lines: ['Письмо? Давай сюда!', 'Спасибо, теперь подкую коня.'], at: 'far' },
      { id: 'baker', name: 'Пекарша', role: 'talk', model: 'Woman', color: '#e8e4da', color2: '#c97f5f', lines: ['Пирог будет, когда соберёшь травы!'] },
      { id: 'folk', name: 'Селянин', role: 'walk', model: 'Human', count: 5 },
      { id: 'girls', name: 'Селянки', role: 'group', model: 'Woman', count: 3 },
      { id: 'hen', name: 'Курица', role: 'flee', model: 'Chicken', count: 4, size: 0.9 },
    ],
    items: [
      { id: 'herb', name: 'травы', kind: 'collect', model: 'flower_yellow', count: 5 },
      { id: 'letter', name: 'письмо', kind: 'carry', model: 'box_small', count: 1, to: 'smith' },
      { id: 'key', name: 'ключ', kind: 'key', model: 'key', count: 1, opens: 'chest' },
      { id: 'chest', name: 'сундук', kind: 'use', model: 'chest', count: 1 },
    ],
    goals: [{ type: 'talk', who: 'elder' }, { type: 'collect', item: 'herb', count: 5 }, { type: 'deliver', item: 'letter', to: 'smith' }, { type: 'collect', item: 'key', count: 1 }, { type: 'use', item: 'chest' }, { type: 'talk', who: 'elder', text: 'Вернись к старосте' }],
    music: 'medieval', lives: 3,
  },
  camp: {
    title: 'Base Secreta', lang: 'pt', subtitle: 'Entre na base à noite, pegue os documentos e abra o cofre',
    world: { kind: 'camp', time: 'night', weather: 'clear', seed: 5 },
    hero: { name: 'Agente', model: 'Woman', color: '#2a2d33', color2: '#1f2226' },
    people: [
      { id: 'guard', name: 'Guarda', role: 'patrol', model: 'Human', color: '#5a6a3a', color2: '#3a4030', count: 4 },
      { id: 'dog', name: 'Cão de guarda', role: 'chase', model: 'Husky', count: 1, at: 'far' },
      { id: 'soldiers', name: 'Soldados', role: 'group', model: 'Human', color: '#5a6a3a', color2: '#3a4030', count: 3 },
    ],
    items: [
      { id: 'docs', name: 'documentos', kind: 'collect', model: 'box_small', count: 3 },
      { id: 'card', name: 'cartão', kind: 'key', model: 'key', count: 1, opens: 'safe' },
      { id: 'safe', name: 'cofre', kind: 'use', model: 'chest', count: 1 },
    ],
    goals: [{ type: 'collect', item: 'docs', count: 3 }, { type: 'collect', item: 'card', count: 1 }, { type: 'use', item: 'safe' }, { type: 'sneak', zone: 'exit' }],
    alarm: { mode: 'chase' }, lives: 3, music: 'epic', timer: 0,
  },
  park: {
    title: 'Park Day', lang: 'en', world: { kind: 'park', time: 'day', weather: 'cloudy', seed: 21 },
    people: [{ id: 'walker', role: 'walk', model: 'Woman', count: 6 }, { id: 'pigeon', name: 'Pigeon', role: 'flee', model: 'Pigeon', count: 5, size: 0.7 }, { id: 'kid', name: 'Kid', role: 'follow', model: 'Human', size: 0.75 }, { id: 'vendor', name: 'Vendor', role: 'quest', model: 'Human', lines: ['Find my lost coins in the park, please!'], at: 'drop' }],
    items: [{ id: 'coin', name: 'coin', kind: 'collect', model: 'chalice', count: 6 }],
    goals: [{ type: 'talk', who: 'vendor' }, { type: 'collect', item: 'coin', count: 6 }, { type: 'talk', who: 'vendor' }], timer: 300,
  },
  forest: {
    title: 'Лесной поход', lang: 'ru', world: { kind: 'forest', time: 'dusk', weather: 'clear', seed: 9 },
    hero: { model: 'Human', color: '#3a6a4a', color2: '#3a3a30' },
    people: [{ id: 'wolf', name: 'Волк', role: 'enemy', model: 'Wolf', count: 3, hp: 2 }, { id: 'ranger', name: 'Лесник', role: 'quest', model: 'Human', color: '#4a5a3a', lines: ['Принеси дров к костру, а то замёрзнем.'] }],
    items: [{ id: 'wood', name: 'дрова', kind: 'carry', model: 'log_stack', count: 2, to: 'drop' }, { id: 'mush', name: 'гриб', kind: 'collect', model: 'mushroom', count: 5 }],
    goals: [{ type: 'talk', who: 'ranger' }, { type: 'collect', item: 'mush', count: 5 }, { type: 'deliver', item: 'wood', count: 2 }, { type: 'defeat', who: 'wolf', count: 3 }],
  },
  street: {
    title: 'Курьер', lang: 'ru', world: { kind: 'street', time: 'day', weather: 'clear', seed: 4 },
    people: [{ id: 'folk', role: 'walk', count: 9 }, { id: 'crowd', role: 'group', count: 4 }, { id: 'boss', name: 'Диспетчер', role: 'quest', lines: ['Три посылки ждут — отнеси их в сквер.'] }],
    items: [{ id: 'parcel', name: 'посылка', kind: 'carry', model: 'box_small', count: 3, to: 'drop' }],
    goals: [{ type: 'talk', who: 'boss' }, { type: 'deliver', item: 'parcel', count: 3 }, { type: 'exit' }],
  },
}
export const DEMO_LIST = Object.keys(DEMOS)
