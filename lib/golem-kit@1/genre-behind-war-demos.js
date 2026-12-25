/*
 * genre-behind-war-demos.js: темы боевой гонки для стенда demo-genre-behind.html?theme=<ключ> (поле weapons,
 * genre-behind-war-theme.js). Темы такие, какие пишет агент: данные, без кода. Их же проверяют тесты
 * (tests/golemGenreBehindWar.test.mjs): каждая проходит checkTheme без замечаний, бот доезжает до победы.
 * rumble: неоновая боевая гонка в изометрии (ru); scrap: грузовики в пустыне, камера за спиной (en);
 * fuga: погоня на мотоцикле, мины и щит против полиции (pt).
 */
export const WAR_DEMOS = {
  // Ночное неоновое кольцо в изометрии, по-русски: четыре соперника, все четыре вида оружия.
  rumble: {
    mode: 'race', camera: 'iso', title: 'Неоновая битва', subtitle: 'Ракеты, мины и три круга по ночному кольцу', lang: 'ru', style: 'neon', setting: 'cyberpunk', time: 'night', weather: 'clear', music: 'race',
    goal: { type: 'race', laps: 3, place: 1 },
    vehicle: { kind: 'car', color: '#ff2e93', name: 'Комета' },
    track: { shape: 'wild', size: 'medium', width: 15, hills: 0.15, ramps: 1, boosts: 3, obstacles: 0.2, surface: 'neon' },
    rivals: [{ name: 'Вольт', color: '#3ad1ff', kind: 'car' }, { name: 'Гроза', color: '#ffe45c', kind: 'car' }, { name: 'Призрак', color: '#9b6bff', kind: 'car' }, { name: 'Шип', color: '#7cf27a', kind: 'car' }],
    difficulty: 'normal', pickups: ['boost', 'coin'],
    weapons: true,
    texts: { win: 'Трасса твоя!', lose: 'Тебя обошли', hitRival: 'В цель!' },
  },
  // Пыльный каньон на закате, по-английски: вооружённые грузовики, камера за спиной, свои названия оружия.
  scrap: {
    mode: 'race', title: 'Scrapyard Fury', subtitle: 'Armed trucks in a dusty canyon', lang: 'en', style: 'lowpoly', setting: 'desert', time: 'dusk', weather: 'dust', music: 'epic',
    goal: { type: 'race', laps: 3, place: 1 },
    vehicle: { kind: 'truck', color: '#c94f2a', name: 'Rustfang' },
    track: { shape: 'oval', size: 'medium', width: 15, hills: 0.5, ramps: 2, boosts: 2, obstacles: 0.35, surface: 'dirt' },
    rivals: [{ name: 'Grinder', color: '#3a8dff', kind: 'truck' }, { name: 'Bolt', color: '#ffc93c', kind: 'car' }, { name: 'Vulture', color: '#2ec4b6', kind: 'truck' }],
    difficulty: 'normal', pickups: ['boost', 'coin'],
    weapons: { kinds: ['rocket', 'mine', 'gun'], names: { rocket: 'Harpoon', gun: 'Rivet gun' } },
    texts: { win: 'King of the scrapyard!', hitYou: 'They got you!' },
  },
  // Город днём, по-португальски: уйти от полиции на мотоцикле, оружие только у игрока (мины и щит).
  fuga: {
    mode: 'race', title: 'Fuga Explosiva', subtitle: 'Minas e escudo contra a patrulha', lang: 'pt', style: 'toon', setting: 'modern', time: 'day', weather: 'clear', music: 'hyper',
    goal: { type: 'escape', laps: 2, chasers: 2, hits: 3 },
    vehicle: { kind: 'bike', color: '#ffb400' },
    track: { shape: 'circuit', size: 'medium', width: 14, hills: 0.2, ramps: 1, boosts: 2, obstacles: 0.2, surface: 'asphalt' },
    rivals: [{ name: 'Táxi', color: '#ffe45c', kind: 'car' }, { name: 'Furgão', color: '#e9ecf2', kind: 'truck' }],
    chaser: { name: 'Patrulha', kind: 'car', color: '#2b3a8f', siren: true },
    pickups: ['boost', 'coin', 'repair'],
    weapons: ['mine', 'shield'],
    texts: { caught: 'Pegaram você!', escaped: 'Fuga perfeita!' },
  },
}
