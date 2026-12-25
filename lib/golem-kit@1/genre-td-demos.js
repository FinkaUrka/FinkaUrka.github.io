/*
 * genre-td-demos.js: темы стенда движка «защита башнями» (demo-genre-td.html) и тестов: средневековье, научная
 * фантастика, зомби в городе, мультяшная. Каждая проходит checkTheme без замечаний, бот проходит её до победы.
 */
export const DEMO_THEMES = {
  castle: {
    title: 'Оборона Вейлграда', lang: 'ru', style: 'toon', setting: 'medieval', music: 'medieval', view: '3d',
    map: { shape: 'wind', size: 'medium' }, base: { name: 'Замок' }, gold: 170, lives: 20, waves: 15,
    enemies: [
      { id: 'goblin', name: 'Гоблин', role: 'normal', look: { model: 'Goblin' } },
      { id: 'wolf', name: 'Волк', role: 'fast', look: { model: 'Wolf', color: '#6a6f7c' } },
      { id: 'orc', name: 'Орк в латах', role: 'armored', look: { model: 'Orc', color2: '#7a7f8c' } },
      { id: 'bat', name: 'Нетопырь', role: 'flying', look: { model: 'Bat' } },
      { id: 'shaman', name: 'Шаман', role: 'healer', look: { model: 'Wizard', color: '#4a7a3a' } },
      { id: 'slime', name: 'Слизень', role: 'splitter', look: { model: 'Green_Blob' } },
    ],
    boss: { name: 'Каменный великан', look: { model: 'Giant', color: '#8a8478', eyes: '#ff5a2a' } },
    texts: { intro: 'Гоблины идут на замок. Ставь башни у дороги!', win: 'Вейлград устоял!', lose: 'Замок пал' },
  },
  galaxy: {
    title: 'Orbital Bastion', lang: 'en', style: 'lowpoly', setting: 'space', music: 'space', view: '3d', camera: 'iso',
    map: { shape: 'fork', size: 'large' }, base: { name: 'Core' }, gold: 200, lives: 15, waves: 20,
    enemies: [
      { id: 'drone', name: 'Grunt', role: 'normal', look: { model: 'Alien_2' } },
      { id: 'skitter', name: 'Skitter', role: 'fast', look: { model: 'Spider', color: '#4a3a6a', eyes: '#5ff3ff' } },
      { id: 'mech', name: 'Siege Mech', role: 'armored', look: { model: 'Robot_Large' } },
      { id: 'wasp', name: 'Void Wasp', role: 'flying', look: { model: 'Armabee', color: '#a070ff' } },
      { id: 'medic', name: 'Bio-Medic', role: 'healer', look: { model: 'Alien' } },
      { id: 'goo', name: 'Goo', role: 'splitter', look: { model: 'Pink_Slime', color: '#7affd0' } },
    ],
    boss: { name: 'Hive Overlord', look: { model: 'Demon_2', color: '#5a2a8a', add: ['horns', 'spikes'] } },
    towers: [{ type: 'gun', name: 'Pulse Laser' }, { type: 'cannon', name: 'Plasma Mortar' }, 'frost', 'sniper', 'tesla', 'poison', 'support'],
    texts: { intro: 'Hold the orbital core against the swarm', win: 'The core is safe', lose: 'The core is lost' },
  },
  zombie: {
    title: 'Город мёртвых', lang: 'ru', style: 'toon', setting: 'modern', music: 'horror', view: '3d', camera: 'top',
    map: { shape: 'two', size: 'medium' }, base: { name: 'Убежище' }, gold: 160, lives: 20, waves: 12,
    enemies: [
      { id: 'walker', name: 'Ходячий', role: 'normal', look: { model: 'Zombie' } },
      { id: 'dog', name: 'Зомби-пёс', role: 'fast', look: { model: 'Husky', color: '#7a8a6a' } },
      { id: 'brute', name: 'Громила', role: 'armored', look: { model: 'Giant', color: '#6a8a5a' } },
      { id: 'crow', name: 'Вороньё', role: 'flying', look: { model: 'Bat', color: '#2a2a3a' } },
      { id: 'blob', name: 'Мутант', role: 'splitter', look: { model: 'Green_Spiky_Blob' } },
    ],
    boss: { name: 'Нулевой пациент', look: { model: 'Yeti_2', color: '#5a7a4a', eyes: '#ff3a3a' } },
    texts: { intro: 'Орда идёт к убежищу. Строй турели!', win: 'Убежище выстояло', lose: 'Орда прорвалась' },
  },
  candy: {
    title: 'Reino Doce', lang: 'pt', style: 'anime', setting: 'fantasy', music: 'adventure', view: '2d',
    map: { shape: 'spiral', size: 'medium', ground: '#f6c6e0', road: '#fff2c8' }, base: { name: 'Castelo de Bolo' }, gold: 160, lives: 20, waves: 10,
    enemies: [
      { id: 'jelly', name: 'Geleia', role: 'normal', look: { model: 'Pink_Slime' } },
      { id: 'bunny', name: 'Coelho Doido', role: 'fast', look: { model: 'Bunny', color: '#ffffff' } },
      { id: 'shroom', name: 'Cogumelo', role: 'armored', look: { model: 'Mushnub_Evolved' } },
      { id: 'bee', name: 'Abelha', role: 'flying', look: { model: 'Wasp' } },
      { id: 'frog', name: 'Sapo Curador', role: 'healer', look: { model: 'Frog' } },
    ],
    boss: { name: 'Rei Cogumelo', look: { model: 'Mushroom_King' } },
    towers: [{ type: 'gun', name: 'Pirulito' }, { type: 'cannon', name: 'Bomba de Chiclete' }, { type: 'frost', name: 'Sorvete' }, { type: 'tesla', name: 'Bala Elétrica' }, { type: 'support', name: 'Cereja Mágica' }],
    texts: { intro: 'Proteja o castelo de bolo!', win: 'O reino está salvo!', lose: 'Comeram o castelo!' },
  },
}
export const DEMOS_2D = { candy: 1 }
