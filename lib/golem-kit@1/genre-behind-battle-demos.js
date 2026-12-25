/*
 * genre-behind-battle-demos.js: темы боя на технике (mode: 'battle') для стенда demo-genre-battle.html?theme=<ключ>.
 * Темы такие, какие пишет агент: данные, без кода. Тесты (tests/golemGenreBehindBattle.test.mjs) проверяют, что
 * каждая проходит checkTheme без замечаний, а бот выигрывает танковый бой и арену машин.
 * Цвета команд выдуманные, знаков и названий настоящих армий и машин нет.
 */
export const BATTLE_DEMOS = {
  // Танковый командный бой 5 на 5 по-русски: средний танк, поле с холмами и перелесками.
  steel: {
    mode: 'battle', title: 'Стальной рубеж', subtitle: 'Пять на пять: подбей всех', lang: 'ru', style: 'lowpoly', setting: 'nature', time: 'day', weather: 'clear',
    goal: { type: 'team', size: 5 },
    vehicle: { kind: 'tank', class: 'medium', gun: 'cannon', name: 'Гроза', seed: 12 },
    teams: { us: { name: 'Рыжие', color: '#e8742a' }, them: { name: 'Синие', color: '#2f7de1' } },
    arena: { kind: 'field', size: 'medium', cover: 0.6, hills: 0.45, buildings: 0.3 },
    difficulty: 'normal', pickups: ['repair', 'ammo', 'speed'],
    texts: { win: 'Рубеж наш!', lose: 'Рубеж потерян' },
  },
  // Арена машин в духе сборных броневиков: пулемётная легковушка и трое своих против четверых с вожаком, пустыня.
  scrap: {
    mode: 'arena', title: 'Ржавая арена', subtitle: 'Машины с пулемётами и ракетами, четыре на четыре', lang: 'ru', style: 'toon', setting: 'desert', time: 'dusk', weather: 'dust',
    goal: { type: 'team', size: 4 },
    vehicle: { kind: 'car', gun: 'mg', name: 'Шершень', color: '#e8742a' },
    allies: [{ kind: 'buggy', gun: 'mg', name: 'Оса' }, { kind: 'truck', gun: 'rockets', name: 'Бизон' }, { kind: 'car', gun: 'cannon', name: 'Кулак' }],
    enemies: [{ kind: 'buggy', gun: 'mg', name: 'Шакал' }, { kind: 'car', gun: 'rockets', name: 'Гарпия' }, { kind: 'truck', gun: 'cannon', name: 'Молот' }, { kind: 'car', gun: 'mg', name: 'Барон', boss: true }],
    arena: { kind: 'desert', size: 'medium', cover: 0.55, hills: 0.3, buildings: 0.2 },
    difficulty: 'normal', pickups: ['repair', 'ammo', 'speed'],
    texts: { win: 'Арена за нами!', lose: 'Разобрали на запчасти' },
  },
  // Захват базы в городе по-английски: тяжёлый танк с двумя союзниками.
  siege: {
    mode: 'battle', title: 'Iron Siege', subtitle: 'Take the enemy base', lang: 'en', style: 'lowpoly', setting: 'modern', time: 'dawn', weather: 'fog',
    goal: { type: 'capture', time: 30 },
    vehicle: { kind: 'tank', class: 'heavy', name: 'Bulwark', seed: 31 },
    allies: 2, enemies: 4,
    arena: { kind: 'town', size: 'medium', cover: 0.5, buildings: 0.7 },
    difficulty: 'normal',
  },
  // Волны на заводе по-португальски: грузовик с ракетами и двое своих, в последней волне вожак.
  onda: {
    mode: 'battle', title: 'Ondas de Aço', subtitle: 'Resista a três ondas', lang: 'pt', style: 'toon', setting: 'modern', time: 'dusk', weather: 'clear',
    goal: { type: 'waves', waves: 3 },
    vehicle: { kind: 'truck', gun: 'rockets', name: 'Trovão' },
    allies: 2, enemies: 3, boss: true,
    arena: { kind: 'industrial', size: 'medium', cover: 0.6 },
    difficulty: 'easy',
  },
  // Продержаться на снегу: истребитель с длинной пушкой и узкой дугой наводки.
  frost: {
    mode: 'battle', title: 'Белая застава', subtitle: 'Продержись две минуты', lang: 'ru', style: 'lowpoly', setting: 'nature', time: 'day', weather: 'snow',
    goal: { type: 'survive', time: 120 },
    vehicle: { kind: 'tank', class: 'destroyer', name: 'Клык' },
    allies: 2, enemies: 3,
    arena: { kind: 'snow', size: 'medium', hills: 0.4 },
    difficulty: 'easy',
  },
  // Превосходство по-английски осенью: три точки A, B, C, запас 150, возвращение через 8 с, ремонт на базе.
  hills: {
    mode: 'battle', title: 'Three Hills', subtitle: 'Hold the points A, B and C', lang: 'en', style: 'lowpoly', setting: 'nature', time: 'day', weather: 'clear', season: 'autumn',
    goal: { type: 'domination', points: 3, tickets: 150, repair: true },
    vehicle: { kind: 'tank', class: 'medium', name: 'Ember', seed: 44 },
    teams: { us: { name: 'Ember Company', color: '#e8742a' }, them: { name: 'Frost Company', color: '#2f7de1' } },
    allies: 4, enemies: 5,
    arena: { kind: 'field', size: 'medium', cover: 0.55, hills: 0.4, buildings: 0.2 },
    difficulty: 'normal', pickups: ['repair', 'ammo', 'speed'],
  },
  // Захват баз по-португальски в руинах: обе базы можно взять, попадание сбивает захват, возвращение с запасом,
  // 7 минут и овертайм, ремонт на своей базе.
  bastiao: {
    mode: 'battle', title: 'Bastião', subtitle: 'Tome a base inimiga e defenda a sua', lang: 'pt', style: 'lowpoly', setting: 'modern', time: 'day', weather: 'clear',
    goal: { type: 'capture', time: 30, both: true, hitReset: 0.35, radius: 14, respawn: 6, tickets: 30, limit: 420, overtime: true, repair: true },
    vehicle: { kind: 'tank', class: 'heavy', name: 'Muralha', seed: 57 },
    teams: { us: { name: 'Coral', color: '#e8742a' }, them: { name: 'Anil', color: '#2f7de1' } },
    allies: 4, enemies: 5,
    arena: { kind: 'ruins', size: 'medium', cover: 0.55, buildings: 0.5 },
    difficulty: 'normal', pickups: ['repair', 'ammo', 'speed'],
  },
}
