/*
 * genre-rpg-demos.js: темы стенда demo-genre-rpg.html и тестов (tests/golemGenreRpg.test.mjs). Три темы на трёх
 * языках и в трёх видах рисунка (ретро 16 бит, пиксель-арт, гладкий toon): лесное фэнтези, склеп, станция. Каждая
 * проходит checkTheme без замечаний, бот проходит каждую до победы.
 */
export const DEMO_THEMES = {
  // Лесное фэнтези: волки, слизни, пауки, гоблины-лучники, тролль; лес днём, пещера, руины ночью.
  grove: {
    title: 'Тени Чащи', subtitle: 'Очисти чащу от тварей и найди вожаков', lang: 'ru', style: '16bit', setting: 'fantasy', music: 'adventure',
    hero: { name: 'Яра', weapon: 'sword', look: { color: '#3f8f5a', hair: '#c9772f', cape: '#7a3fb0', helmet: 'hood' } },
    enemies: [
      { role: 'runner', name: 'Волк', look: { body: 'beast', color: '#7a7f8c' } },
      { role: 'melee', name: 'Слизень', look: { body: 'slime', color: '#5fd07a' } },
      { role: 'melee', name: 'Паук', look: { body: 'spider', color: '#5a3f6a', accent: '#ff5c7a' } },
      { role: 'shooter', name: 'Гоблин-лучник', look: { body: 'human', color: '#6a8f3a', skin: '#8fc45a', helmet: 'hood', weapon: 'bow' } },
      { role: 'tank', name: 'Тролль', look: { body: 'human', color: '#6a5a4a', skin: '#8aa07a', weapon: 'hammer', horns: true } },
    ],
    chapters: [
      { name: 'Светлая опушка', map: 'forest', time: 'day', quest: { type: 'kill', count: 10 }, enemies: ['Волк', 'Слизень', 'Гоблин-лучник'], boss: { name: 'Вожак стаи', moves: ['charge', 'summon'], look: { body: 'beast', color: '#3a3f4c', horns: true } } },
      { name: 'Грибная пещера', map: 'cave', time: 'dark', quest: { type: 'find', count: 3, name: 'Светогриб' }, enemies: ['Слизень', 'Паук', 'Гоблин-лучник'], boss: { name: 'Мать пауков', moves: ['summon', 'volley', 'slam'], look: { body: 'spider', color: '#3a1f4a', accent: '#ff3b6b', helmet: 'crown' } } },
      { name: 'Руины под луной', map: 'ruins', time: 'night', quest: { type: 'boss' }, boss: { name: 'Король троллей', hp: 700, moves: ['slam', 'charge', 'ring'], look: { body: 'human', color: '#5a4a3a', skin: '#7a9a6a', helmet: 'crown', weapon: 'hammer', cape: '#7a1f2b' } } },
    ],
    loot: { weapon: ['Клинок чащи', 'Меч странника', 'Лунный клинок'], armor: ['Кожаный доспех', 'Плащ листвы', 'Кольчуга'], amulet: ['Оберег', 'Клык волка', 'Лунный камень'] },
    texts: { intro: 'Три главы: опушка, пещера и руины. Собирай добычу и расти' },
  },
  // Склеп: нежить разных видов, летучие мыши, каменный страж; пиксель-арт.
  crypt: {
    title: 'Hollow Crypt', subtitle: 'Break the seals and end the Lich', lang: 'en', style: 'pixel', setting: 'medieval', music: 'horror',
    hero: { name: 'Sir Bram', weapon: 'hammer', hp: 120, look: { color: '#c9ccd6', helmet: 'knight', cape: '#c73a44' } },
    enemies: [
      { role: 'melee', name: 'Skeleton', look: { body: 'undead', color: '#8a7a6a', weapon: 'sword' } },
      { role: 'runner', name: 'Ghoul', look: { body: 'undead', color: '#4a6a4a', skin: '#9fc49a', weapon: 'none' } },
      { role: 'shooter', name: 'Bone Archer', look: { body: 'undead', color: '#5a4a6a', weapon: 'bow', helmet: 'hood' } },
      { role: 'melee', name: 'Crypt Bat', look: { body: 'flyer', color: '#5a3a7a' } },
      { role: 'tank', name: 'Stone Warden', look: { body: 'robot', color: '#8a8f9c', accent: '#ffb347', weapon: 'hammer' } },
    ],
    chapters: [
      { name: 'Graveyard Gate', map: 'ruins', time: 'dusk', quest: { type: 'kill', count: 10 }, enemies: [0, 1, 3], boss: { name: 'Grave Keeper', moves: ['charge', 'slam'], look: { body: 'undead', color: '#3a3a4a', helmet: 'hood', weapon: 'axe' } } },
      { name: 'Hall of Seals', map: 'dungeon', time: 'dark', quest: { type: 'find', count: 3, name: 'Seal' }, boss: { name: 'Bone Colossus', size: 2.4, moves: ['slam', 'summon'], look: { body: 'undead', color: '#6a5a4a', helmet: 'horned', weapon: 'hammer' } } },
      { name: 'Throne of the Lich', map: 'dungeon', time: 'dark', quest: { type: 'kill', count: 14 }, boss: { name: 'The Lich', hp: 760, moves: ['volley', 'summon', 'ring'], look: { body: 'undead', color: '#4a2a7a', helmet: 'crown', cape: '#2a1040', weapon: 'staff' } } },
    ],
    texts: { boss: 'A guardian wakes!' },
  },
  // Станция: дроиды, краулеры, дроны, тяжёлый мех; гладкий рисунок.
  station: {
    title: 'Estação Órion', subtitle: 'Retome a estação das máquinas', lang: 'pt', style: 'toon', setting: 'space', music: 'space',
    hero: { name: 'Cabo Vega', weapon: 'sword', look: { color: '#2fa7d8', helmet: 'visor', accent: '#5ff3ff' } },
    enemies: [
      { role: 'melee', name: 'Droide', look: { body: 'robot', color: '#8a93a8', accent: '#ff7a3d' } },
      { role: 'runner', name: 'Rastejante', look: { body: 'spider', color: '#d8554a', accent: '#ffd23f' } },
      { role: 'shooter', name: 'Drone', look: { body: 'flyer', color: '#5a6fd8', accent: '#5ff3ff' } },
      { role: 'tank', name: 'Mech pesado', look: { body: 'robot', color: '#4a4f5c', accent: '#ff3b3b', weapon: 'hammer', helmet: 'horned' } },
      { role: 'melee', name: 'Gosma', look: { body: 'slime', color: '#b45cf0' } },
    ],
    boss: { name: 'Núcleo Órion', moves: ['volley', 'charge', 'ring', 'summon'], look: { body: 'robot', color: '#c43b5a', accent: '#ffe45c', helmet: 'horned', weapon: 'hammer' } },
    chapters: [
      { name: 'Convés de carga', map: 'station', time: 'dusk', quest: { type: 'find', count: 3, name: 'Cartão-chave' }, enemies: ['Droide', 'Rastejante', 'Gosma'], boss: { name: 'Guardião da comporta', moves: ['charge', 'slam'], look: { body: 'robot', color: '#5a6478', accent: '#5ff3ff', weapon: 'axe' } } },
      { name: 'Túneis de gelo', map: 'cave', time: 'dark', quest: { type: 'kill', count: 12 }, enemies: ['Rastejante', 'Gosma', 'Drone'], boss: { name: 'Mãe do enxame', moves: ['summon', 'volley'], look: { body: 'spider', color: '#7a2fd0', accent: '#5ff3ff', horns: true } } },
      { name: 'Sala do reator', map: 'station', time: 'night', quest: { type: 'kill', count: 14 } },
    ],
    loot: { weapon: ['Sabre de plasma', 'Lâmina tática', 'Cortador'], armor: ['Traje de combate', 'Colete blindado', 'Exotraje'], amulet: ['Módulo', 'Chip', 'Núcleo'] },
  },
}
