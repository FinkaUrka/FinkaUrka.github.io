/*
 * genre-weapon-names.js: название оружия по умолчанию на языке игры (движки genre-fps и genre-topdown).
 *
 * Тема не дала оружию имя (`weapons: ['bow']`): раньше в счётчике патронов и в подсказке смены стоял сырой тип
 * движка («magic», «bow») на любом языке. Теперь имя берётся отсюда: сначала по слову, которым оружие назвала
 * тема (revolver, smg, katana), затем по типу движка. Без three и DOM: тесты зовут на node.
 *
 *   weaponName('revolver', 'pistol', 'ru') -> 'Револьвер'
 *   weaponName('', 'magic', 'pt')          -> 'Cajado mágico'
 *
 * Слова подобраны так, чтобы подбор модели ствола (genre-guns.js читает и тип, и имя) давал ту же модель, что и
 * по одному типу: сверяет tests/golemWeaponNames.test.mjs.
 */
export const WEAPON_NAMES = {
  // Типы движков.
  pistol: { ru: 'Пистолет', en: 'Pistol', pt: 'Pistola' },
  rifle: { ru: 'Автомат', en: 'Assault rifle', pt: 'Fuzil' },
  shotgun: { ru: 'Дробовик', en: 'Shotgun', pt: 'Escopeta' },
  sniper: { ru: 'Снайперская винтовка', en: 'Sniper rifle', pt: 'Rifle de precisão' },
  plasma: { ru: 'Плазмомёт', en: 'Plasma gun', pt: 'Arma de plasma' },
  laser: { ru: 'Лазер', en: 'Laser', pt: 'Laser' },
  launcher: { ru: 'Гранатомёт', en: 'Launcher', pt: 'Lançador' },
  musket: { ru: 'Мушкет', en: 'Musket', pt: 'Mosquete' },
  blunderbuss: { ru: 'Мушкетон', en: 'Blunderbuss', pt: 'Bacamarte' },
  bow: { ru: 'Лук', en: 'Bow', pt: 'Arco' },
  crossbow: { ru: 'Арбалет', en: 'Crossbow', pt: 'Besta' },
  magic: { ru: 'Магический посох', en: 'Magic staff', pt: 'Cajado mágico' },
  staff: { ru: 'Посох', en: 'Staff', pt: 'Cajado' },
  harpoon: { ru: 'Гарпун', en: 'Harpoon', pt: 'Arpão' },
  sword: { ru: 'Меч', en: 'Sword', pt: 'Espada' },
  axe: { ru: 'Топор', en: 'Axe', pt: 'Machado' },
  spear: { ru: 'Копьё', en: 'Spear', pt: 'Lança' },
  knife: { ru: 'Нож', en: 'Knife', pt: 'Faca' },
  club: { ru: 'Дубина', en: 'Club', pt: 'Porrete' },
  // Слова темы, которые движок сводит к своему типу.
  revolver: { ru: 'Револьвер', en: 'Revolver', pt: 'Revólver' },
  handgun: { ru: 'Пистолет', en: 'Handgun', pt: 'Pistola' },
  flintlock: { ru: 'Кремнёвый пистолет', en: 'Flintlock', pt: 'Pederneira' },
  smg: { ru: 'Пистолет-пулемёт', en: 'SMG', pt: 'Submetralhadora' },
  automat: { ru: 'Автомат', en: 'Assault rifle', pt: 'Fuzil' },
  ak: { ru: 'Автомат', en: 'AK', pt: 'AK' },
  assault: { ru: 'Штурмовая винтовка', en: 'Assault rifle', pt: 'Fuzil de assalto' },
  carbine: { ru: 'Карабин', en: 'Carbine', pt: 'Carabina' },
  machinegun: { ru: 'Пулемёт', en: 'Machine gun', pt: 'Metralhadora' },
  minigun: { ru: 'Миниган', en: 'Minigun', pt: 'Minigun' },
  sawnoff: { ru: 'Обрез', en: 'Sawn-off', pt: 'Escopeta serrada' },
  railgun: { ru: 'Рельсотрон', en: 'Railgun', pt: 'Canhão elétrico' },
  marksman: { ru: 'Винтовка стрелка', en: 'Marksman rifle', pt: 'Rifle de atirador' },
  blaster: { ru: 'Бластер', en: 'Blaster', pt: 'Blaster' },
  energy: { ru: 'Энергопушка', en: 'Energy gun', pt: 'Arma de energia' },
  longbow: { ru: 'Длинный лук', en: 'Longbow', pt: 'Arco longo' },
  speargun: { ru: 'Гарпунное ружьё', en: 'Speargun', pt: 'Arpão' },
  wand: { ru: 'Жезл', en: 'Wand', pt: 'Varinha' },
  spell: { ru: 'Заклинание', en: 'Spell', pt: 'Feitiço' },
  fireball: { ru: 'Огненный шар', en: 'Fireball', pt: 'Bola de fogo' },
  rocket: { ru: 'Ракетница', en: 'Rocket launcher', pt: 'Lança-foguetes' },
  bazooka: { ru: 'Базука', en: 'Bazooka', pt: 'Bazuca' },
  grenade: { ru: 'Гранатомёт', en: 'Grenade launcher', pt: 'Lança-granadas' },
  blade: { ru: 'Клинок', en: 'Blade', pt: 'Lâmina' },
  katana: { ru: 'Катана', en: 'Katana', pt: 'Katana' },
  saber: { ru: 'Сабля', en: 'Saber', pt: 'Sabre' },
  machete: { ru: 'Мачете', en: 'Machete', pt: 'Facão' },
  bat: { ru: 'Бита', en: 'Bat', pt: 'Taco' },
  hammer: { ru: 'Молот', en: 'Hammer', pt: 'Martelo' },
  mace: { ru: 'Булава', en: 'Mace', pt: 'Maça' },
  crowbar: { ru: 'Монтировка', en: 'Crowbar', pt: 'Pé de cabra' },
  pipe: { ru: 'Труба', en: 'Pipe', pt: 'Cano' },
  dagger: { ru: 'Кинжал', en: 'Dagger', pt: 'Adaga' },
  claws: { ru: 'Когти', en: 'Claws', pt: 'Garras' },
  fist: { ru: 'Кулаки', en: 'Fists', pt: 'Punhos' },
  halberd: { ru: 'Алебарда', en: 'Halberd', pt: 'Alabarda' },
  trident: { ru: 'Трезубец', en: 'Trident', pt: 'Tridente' },
  pike: { ru: 'Пика', en: 'Pike', pt: 'Pique' },
}
const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined)
const word = (v) => (typeof v === 'string' ? v.toLowerCase().replace(/[^a-z]/g, '') : '')

// Название оружия по умолчанию: ask — слово темы (тип, как она его написала), type — тип движка, lang — язык игры
// (ru, en, pt; другой — en). Нет ни слова, ни типа в таблице: тип с заглавной буквы.
export function weaponName(ask, type, lang) {
  const row = own(WEAPON_NAMES, word(ask)) || own(WEAPON_NAMES, word(type))
  if (row) return own(row, lang) || row.en
  const t = word(type) || word(ask)
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}
