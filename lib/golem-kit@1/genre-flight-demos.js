/*
 * genre-flight-demos.js: готовые темы для стенда demo-genre-flight.html (?theme=имя&lang=ru|en|pt) и для тестов:
 * каждая проходит checkTheme без замечаний. Названия и описание на трёх языках, остальное данные.
 *
 *   ocean   реактивные истребители над океаном с островами, в меню выбор из трёх машин (ангар)
 *   fields  винтовые самолёты над полями и лесами, утро
 *   heli    вертолёт бьёт наземные цели в пустыне (зенитки, ракетные установки)
 *   space   звёздные истребители у планеты среди астероидов
 *   canyon  гонка по кольцам через каньон
 *   team    командный воздушный бой 5 на 5 с возвратом в бой
 *   carrier взлёт с авианосца, бой и посадка на палубу
 *   escort  прикрытие двух бомбардировщиков
 */
import { LANGS } from './genre-flight-theme.js'

const W3 = (ru, en, pt) => ({ ru, en, pt })
const SIDES = (lang) => ({
  us: { name: W3('Синие', 'Blue', 'Azuis')[lang], color: '#2f7de1' },
  them: { name: W3('Красные', 'Red', 'Vermelhos')[lang], color: '#e8542a' },
})

const DEMOS = {
  ocean: (lang) => ({
    title: W3('Небо над рифами', 'Sky Over the Reefs', 'Céu Sobre os Recifes')[lang],
    subtitle: W3('Собьёшь пятерых, острова твои', 'Down five and the islands are yours', 'Derrube cinco e as ilhas são suas')[lang],
    style: 'real', setting: 'modern', time: 'day', weather: 'clear', music: 'epic', seed: 11,
    goal: { type: 'dogfight', kills: 5 },
    crafts: [
      { kind: 'jet', seed: 3, camo: 'sea', name: W3('Стриж', 'Swift', 'Andorinha')[lang] },
      { kind: 'jet', seed: 17, camo: 'splinter', name: W3('Кречет', 'Gyrfalcon', 'Gerifalte')[lang], hp: 170, speed: 0.9, missiles: 8 },
      { kind: 'jet', seed: 29, camo: 'stripes', name: W3('Оса', 'Hornet', 'Vespa')[lang], hp: 100, speed: 1.15, missiles: 4 },
    ],
    allies: 1, enemies: 5, ground: { aa: 2, sam: 0 },
    world: { kind: 'islands', islands: 0.7, trees: 0.6, clouds: 0.5 },
    teams: SIDES(lang), difficulty: 'normal', lives: 2,
  }),
  fields: (lang) => ({
    title: W3('Над полями', 'Over the Fields', 'Sobre os Campos')[lang],
    subtitle: W3('Винтовые машины, пушки и ни одной ракеты', 'Propellers, guns and not a single missile', 'Hélices, canhões e nenhum míssil')[lang],
    style: 'real', setting: 'nature', time: 'dawn', weather: 'clear', music: 'adventure', seed: 23,
    goal: { type: 'dogfight', kills: 6 },
    craft: { kind: 'prop', seed: 8, camo: 'forest', missiles: 0, bombs: 2 },
    allies: 2, enemies: 6, ground: { aa: 3 },
    world: { kind: 'fields', trees: 0.8, city: 0.3, clouds: 0.6 },
    teams: SIDES(lang), difficulty: 'normal', lives: 3,
  }),
  heli: (lang) => ({
    title: W3('Песчаная буря', 'Sandstorm Strike', 'Ataque na Tempestade')[lang],
    subtitle: W3('Разбей склады и пусковые у оазиса', 'Wreck the depots and launchers by the oasis', 'Destrua os depósitos e lançadores do oásis')[lang],
    style: 'real', setting: 'desert', time: 'day', weather: 'dust', music: 'epic', seed: 31,
    goal: { type: 'strike', targets: 8 },
    craft: { kind: 'heli', seed: 5, camo: 'desert', bombs: 12, missiles: 6 },
    allies: 0, enemies: 1, ground: { aa: 4, sam: 1 },
    world: { kind: 'desert', city: 0.4, clouds: 0.2 },
    teams: SIDES(lang), difficulty: 'normal', lives: 3,
  }),
  space: (lang) => ({
    title: W3('Кольца Гелиона', 'Rings of Helion', 'Anéis de Hélion')[lang],
    subtitle: W3('Звёздные истребители у газового гиганта', 'Starfighters at a gas giant', 'Caças estelares junto a um gigante gasoso')[lang],
    style: 'real', setting: 'space', time: 'night', weather: 'clear', music: 'space', seed: 41,
    goal: { type: 'dogfight', kills: 8 },
    craft: { kind: 'ship', seed: 12, camo: 'night', color: '#d8dde6', accent: '#38c8ff' },
    allies: 2, enemies: 8,
    world: { kind: 'space' },
    teams: { us: { name: W3('Лазурь', 'Azure', 'Azul')[lang], color: '#38c8ff' }, them: { name: W3('Рой', 'Swarm', 'Enxame')[lang], color: '#ff5a3c' } },
    difficulty: 'normal', lives: 3,
  }),
  canyon: (lang) => ({
    title: W3('Красный каньон', 'Red Canyon Run', 'Corrida do Cânion')[lang],
    subtitle: W3('Пройди все кольца и не задень скалы', 'Thread every ring and miss the rocks', 'Passe por todos os anéis sem bater nas rochas')[lang],
    style: 'real', setting: 'desert', time: 'dusk', weather: 'clear', music: 'race', seed: 53,
    goal: { type: 'race', rings: 16, laps: 1, time: 150 },
    craft: { kind: 'prop', seed: 21, camo: 'stripes', color: '#e8c33a', missiles: 0, bombs: 0 },
    allies: 0, enemies: 0,
    world: { kind: 'canyon', clouds: 0.3 },
    teams: SIDES(lang), difficulty: 'easy', lives: 3,
  }),
  team: (lang) => ({
    title: W3('Пятеро на пятеро', 'Five on Five', 'Cinco Contra Cinco')[lang],
    subtitle: W3('Команда, которая первой собьёт пятнадцать', 'First team to fifteen kills wins', 'Vence a equipe que derrubar quinze primeiro')[lang],
    style: 'real', setting: 'modern', time: 'day', weather: 'clear', music: 'epic', seed: 67,
    goal: { type: 'team', size: 5, score: 15, respawn: 5, time: 360 },
    craft: { kind: 'jet', seed: 9, camo: 'plain' },
    ground: { aa: 0, sam: 0 },
    world: { kind: 'mountains', trees: 0.6, clouds: 0.6 },
    teams: SIDES(lang), difficulty: 'normal',
  }),
  carrier: (lang) => ({
    title: W3('Палуба', 'Flight Deck', 'Convés de Voo')[lang],
    subtitle: W3('Отбей налёт и посади машину на авианосец', 'Beat the raid, then land back on the carrier', 'Repela o ataque e pouse no porta-aviões')[lang],
    style: 'real', setting: 'modern', time: 'dusk', weather: 'clear', music: 'adventure', seed: 79,
    goal: { type: 'carrier' },
    crafts: [
      { kind: 'jet', seed: 44, camo: 'sea', name: W3('Альбатрос', 'Albatross', 'Albatroz')[lang] },
      { kind: 'prop', seed: 46, camo: 'sea', name: W3('Буревестник', 'Petrel', 'Petrel')[lang] },
    ],
    allies: 1, enemies: 3,
    world: { kind: 'ocean', islands: 0.3, clouds: 0.5, carrier: true },
    teams: SIDES(lang), difficulty: 'easy', lives: 3,
  }),
  escort: (lang) => ({
    title: W3('Прикрытие', 'Top Cover', 'Cobertura')[lang],
    subtitle: W3('Доведи бомбардировщики до цели', 'Get the bombers to the target', 'Leve os bombardeiros até o alvo')[lang],
    style: 'real', setting: 'nature', time: 'day', weather: 'clear', music: 'epic', seed: 83,
    goal: { type: 'escort', escort: 'bomber', count: 2, time: 150 },
    craft: { kind: 'prop', seed: 14, camo: 'forest', missiles: 0 },
    allies: 1, enemies: 6,
    world: { kind: 'fields', trees: 0.7, city: 0.2, clouds: 0.7 },
    teams: SIDES(lang), difficulty: 'normal', lives: 2,
  }),
}

export const FLIGHT_DEMO_NAMES = Object.keys(DEMOS)
// Тема демо по имени и языку (незнакомое имя: ocean, язык: ru).
export function flightDemo(name, lang) {
  const l = LANGS.includes(lang) ? lang : 'ru'
  return { lang: l, ...(DEMOS[name] || DEMOS.ocean)(l) }
}
// Подписи для выбора демо на стенде.
export const FLIGHT_DEMO_LABELS = {
  ocean: W3('Реактивные над океаном', 'Jets over the ocean', 'Jatos sobre o oceano'),
  fields: W3('Винтовые над полями', 'Prop planes over fields', 'Hélices sobre os campos'),
  heli: W3('Вертолёт: удар', 'Helicopter strike', 'Helicóptero: ataque'),
  space: W3('Космос у планеты', 'Space near a planet', 'Espaço junto ao planeta'),
  canyon: W3('Гонка в каньоне', 'Canyon ring race', 'Corrida no cânion'),
  team: W3('Команды 5 на 5', 'Team 5 v 5', 'Equipes 5 x 5'),
  carrier: W3('Авианосец', 'Carrier landing', 'Porta-aviões'),
  escort: W3('Прикрытие', 'Bomber escort', 'Escolta'),
}
