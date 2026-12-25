// People of the open kit (open.js): a phrase («рыжая девочка в очках», "old wizard", «пирата») -> a person with a face, hair, clothes,
// a hat and a thing in the hand. The body and the face come from the app engine (genre-app-art-people.js), the costume from
// open-costume.js: one family for every game. figureSvg draws one pose as an SVG string.
import { personSvg, geo, ARM } from './genre-app-art-people.js'
import { shade } from './genre-app-look.js'
import { tokens, bestOf, fold } from './open-words.js'
import { HATS, MASKS, FRONT, messy, cape, wings, ears, beard, armor, vest } from './open-costume.js'

const CX = 60
// Game proportions: a big head and a short body read at 80 px of height; the age only picks the size.
const sizeAge = (a) => (a < 3 ? a : a < 13 ? 6 : a < 18 ? 10 : 15)
const headScale = (g) => (g.baby ? 1.12 : g.age < 3 ? 1.15 : g.age < 12 ? 1.36 : 1.5)
const longHair = (g, col) => { const { r, cy } = g; return '<path d="M' + (CX - r - 2) + ' ' + (cy - r * 0.5) + 'Q' + (CX - r - 8) + ' ' + (cy + r * 0.9) + ' ' + (CX - r - 4) + ' ' + (cy + r * 1.75) + 'Q' + CX + ' ' + (cy + r * 2.05) + ' ' + (CX + r + 4) + ' ' + (cy + r * 1.75) + 'Q' + (CX + r + 8) + ' ' + (cy + r * 0.9) + ' ' + (CX + r + 2) + ' ' + (cy - r * 0.5) + 'Z" fill="' + shade(col, 0.12) + '"/>' }
export const BOX = { x: -30, y: -32, w: 180, h: 236 } // viewBox of a figure, feet on y = 194
export const FEET = 194
const GROUND = FEET

const W = (words, spec) => ({ words: words.split(' '), spec })
const PEOPLE = [
  W('малыш младен baby bebê', { age: 1, color: '#86bdea' }),
  W('ребен дети детский kid child criança', { age: 8, hair: 'short', color: '#ffb84d' }),
  W('мальчик мальчиш мальч пацан boy menino garoto', { age: 9, hair: 'short', hairColor: '#5a3a24', color: '#4d9de0' }),
  W('девочк девчонк girl menina garota', { age: 9, hair: 'braids', hairColor: '#8a5a2c', outfit: 'dress', color: '#ff8fb1' }),
  W('парень парн юнош подрост teen teenager guy rapaz', { age: 18, hair: 'short', hairColor: '#4a3020', outfit: 'hoodie', color: '#5aa0d8' }),
  W('девушк подруг lady moça namorada', { age: 20, hair: 'long', hairColor: '#6b3f22', outfit: 'dress', color: '#e8668f' }),
  W('мужчин мужик дядя дядьк человек человеч чувак папа отец муж житель прохож man dad father human person homem pai pessoa', { age: 32, hair: 'short', hairColor: '#4a3020', outfit: 'shirt', color: '#5aa0d8' }),
  W('женщин тетя тетк мама мать жена woman mom mother wife mulher mãe', { age: 32, hair: 'bun', hairColor: '#7a4a2a', outfit: 'dress', color: '#b06fd0' }),
  W('бабушк бабул бабк бабулек старушк старух granny grandma grandmother vovó avó', { age: 74, hair: 'bun', hairColor: '#d9d5de', glasses: true, outfit: 'dress', color: '#a46bb8', scarf: true }),
  W('дед дедушк дедул старик старич старец grandpa grandfather vovô avô velho', { age: 74, hair: 'none', outfit: 'cardigan', color: '#7a8a5a', beard: '#e6e3ea' }),
  W('рыцар воин витяз паладин страж стражник knight warrior guard paladin cavaleiro guerreiro', { age: 26, outfit: 'uniform', color: '#5f7cb0', hat: 'helmet', armor: true, item: 'sword' }),
  W('король царь император князь king emperor rei', { age: 50, hair: 'short', hairColor: '#8a5a2c', outfit: 'suit', color: '#c9483f', hat: 'crown', cape: '#b3262b', beard: '#8a5a2c' }),
  W('королева царица queen rainha', { age: 34, hair: 'long', hairColor: '#5a2f1c', outfit: 'dress', gown: true, color: '#8a4fc9', hat: 'crown', cape: '#5a2f8a' }),
  W('принцесс princess princesa', { age: 16, hair: 'long', hairColor: '#f0c060', outfit: 'dress', gown: true, color: '#ff8fc4', hat: 'crown' }),
  W('принц prince príncipe', { age: 20, hair: 'short', hairColor: '#8a5a2c', outfit: 'uniform', color: '#3f6fd0', hat: 'crown', cape: '#c9483f' }),
  W('маг волшебник чародей колдун wizard mage sorcerer mago feiticeiro', { age: 68, hair: 'none', outfit: 'dress', gown: true, color: '#5a4fc0', pants: '#3a3480', hat: 'wizard', hatColor: '#4a3fb0', beard: '#f0eef4', longBeard: true, item: 'wand' }),
  W('ведьм колдунь волшебниц witch bruxa', { age: 30, hair: 'long', hairColor: '#e07a2c', outfit: 'dress', gown: true, color: '#5c3a86', pants: '#2c1f40', hat: 'wizard', hatColor: '#3a2458', item: 'broom' }),
  W('пират корсар pirate pirata', { age: 35, hair: 'none', outfit: 'jacket', color: '#f2f2f2', hat: 'pirate', mask: 'patch', front: 'patch', beard: '#3a2a24', item: 'sword' }),
  W('ниндзя ninja', { age: 22, hair: 'none', outfit: 'hoodie', color: '#34303f', pants: '#26222f', mask: 'ninja', item: 'sword' }),
  W('самурай samurai', { age: 30, hair: 'bun', hairColor: '#1c1820', outfit: 'uniform', color: '#a3303a', item: 'sword' }),
  W('вор ворюг грабител разбойник бандит преступник thief robber bandit burglar ladrão', { age: 30, hair: 'none', outfit: 'tee', color: '#4a4658', hat: 'beanie', mask: 'band', item: 'moneybag' }),
  W('зомби мертвец нежить zombie undead zumbi', { age: 28, hair: 'short', hairColor: '#39452c', messy: true, skin: '#9cc27a', outfit: 'tee', color: '#7a6a8c', mood: 'wow', pose: 'reach' }),
  W('вампир дракул vampire vampiro', { age: 32, hair: 'short', hairColor: '#1c1820', skin: '#e6dfea', outfit: 'suit', color: '#5a5068', cape: '#2a1420', front: 'fangs' }),
  W('демон черт чертик сатана дьявол demon devil demônio diabo', { age: 26, hair: 'none', skin: '#d9483f', outfit: 'tee', color: '#5a1c24', pants: '#3a1218', hat: 'horns', front: 'fangs', cape: '#3a1218', item: 'pitchfork', mood: 'angry' }),
  W('гоблин goblin duende', { age: 8, hair: 'none', skin: '#86b84e', ears: true, outfit: 'tee', color: '#8a6238', pants: '#5a4028', front: 'fangs', mood: 'angry', item: 'hammer' }),
  W('орк orc orque', { age: 30, hair: 'none', skin: '#6f9a48', ears: true, outfit: 'tee', color: '#6a4a34', pants: '#4a3628', front: 'fangs', armor: true, mood: 'angry', item: 'axe' }),
  W('эльф elf elfo', { age: 16, hair: 'long', hairColor: '#f0d070', outfit: 'tee', color: '#4fae5a', hat: 'elf', ears: true }),
  W('гном дворф карлик dwarf gnome anão', { age: 7, hair: 'none', outfit: 'shirt', color: '#a8683a', hat: 'viking', beard: '#c9702c', item: 'axe' }),
  W('викинг варвар viking barbarian bárbaro', { age: 30, hair: 'none', outfit: 'tee', color: '#8a5a3a', hat: 'viking', beard: '#c9702c', item: 'axe' }),
  W('лучник охотник робин archer hunter ranger arqueiro caçador', { age: 24, hair: 'short', hairColor: '#7a4a2a', outfit: 'tee', color: '#5a8a42', hat: 'hood', cape: '#3f6a30', item: 'bow' }),
  W('супергерой герой спасател superhero hero herói', { age: 24, hair: 'short', hairColor: '#2c2430', outfit: 'tee', color: '#2f6fe0', pants: '#234fa8', mask: 'band', maskColor: '#e0483f', cape: '#e0483f' }),
  W('полицейск полицай коп шериф police policeman cop officer policial', { age: 32, hair: 'short', hairColor: '#4a3020', outfit: 'uniform', color: '#34568f', pants: '#22365a', hat: 'police' }),
  W('солдат боец военный спецназ десантник снайпер стрелок soldier commando shooter sniper soldado', { age: 26, hair: 'short', outfit: 'uniform', color: '#75864a', pants: '#55633a', hat: 'army', item: 'rifle' }),
  W('ковбой cowboy vaqueiro caubói', { age: 30, hair: 'short', hairColor: '#8a5a2c', outfit: 'jacket', color: '#f0dcc0', hat: 'cowboy', item: 'pistol' }),
  W('строител рабоч прораб builder worker constructor construtor pedreiro', { age: 34, hair: 'short', outfit: 'tee', color: '#4d7fb8', hat: 'hard', vest: true, item: 'hammer' }),
  W('пожарный пожарник fireman firefighter bombeiro', { age: 30, hair: 'short', outfit: 'uniform', color: '#d9532f', pants: '#8a3420', hat: 'hard', hatColor: '#e0483f', item: 'extinguisher' }),
  W('фермер садовник farmer gardener fazendeiro', { age: 45, hair: 'short', hairColor: '#8a5a2c', outfit: 'shirt', color: '#4d9de0', hat: 'straw', item: 'sprout' }),
  W('шахтер miner mineiro', { age: 35, hair: 'short', outfit: 'shirt', color: '#8a6a4a', hat: 'hard', beard: '#5a3a24', item: 'pick' }),
  W('космонавт астронавт astronaut cosmonaut astronauta', { age: 30, hair: 'short', outfit: 'uniform', color: '#eef2f8', pants: '#dfe6f0', hat: 'space' }),
  W('повар шеф кухарк кулинар cook chef cozinheiro', { age: 35, hair: 'short', hairColor: '#4a3020', outfit: 'uniform', color: '#f4f4f8', role: 'chef', item: 'spoon' }),
  W('врач доктор медик лекар doctor medic médico', { age: 36, hair: 'short', outfit: 'coat', color: '#4fb0a0', role: 'doctor', glasses: true }),
  W('медсестр nurse enfermeira', { age: 28, hair: 'bun', hairColor: '#8a5a2c', outfit: 'coat', color: '#ff9fb8', role: 'doctor' }),
  W('ученый ученого профессор химик физик инженер оператор лаборант scientist professor engineer cientista engenheiro', { age: 46, hair: 'curly', hairColor: '#b8b2c0', outfit: 'coat', color: '#5aa0d8', role: 'scientist', glasses: true, item: 'flask' }),
  W('учител teacher professora', { age: 38, hair: 'bun', hairColor: '#5a3a24', outfit: 'cardigan', color: '#6a8ad0', glasses: true, item: 'book' }),
  W('студент школьник ученик student pupil aluno', { age: 13, hair: 'short', hairColor: '#4a3020', outfit: 'hoodie', color: '#ffb02e', role: 'student' }),
  W('бизнесмен босс директор начальник миллионер президент businessman boss manager empresário chefe', { age: 45, hair: 'short', hairColor: '#3a2a24', outfit: 'suit', color: '#5f6b86', item: 'briefcase' }),
  W('продавец продавц продавщ кассир бариста бармен seller cashier barista vendedor', { age: 26, hair: 'short', outfit: 'shirt', color: '#4fae7a', hat: 'hard', hatColor: '#4fae7a' }),
  W('покупател клиент гость посетител customer client guest cliente', { age: 30, hair: 'short', hairColor: '#5a3a24', outfit: 'jacket', color: '#ffb02e' }),
  W('хакер геймер программист hacker gamer programmer programador', { age: 22, hair: 'short', outfit: 'hoodie', color: '#4a4f6a', glasses: true, gear: 'phones' }),
  W('художник художниц artist pintor', { age: 30, hair: 'short', outfit: 'tee', color: '#f2f2f2', role: 'artist', item: 'brush' }),
  W('спортсмен футболист бегун athlete player runner atleta jogador', { age: 22, hair: 'short', outfit: 'tee', color: '#e0483f', role: 'athlete' }),
  W('боксер борец boxer fighter lutador', { age: 26, hair: 'short', outfit: 'tee', color: '#e0483f', role: 'athlete', item: 'boxing', mood: 'angry' }),
  W('санта дедмороз морозко santa papainoel', { age: 60, hair: 'none', outfit: 'uniform', color: '#d9403a', pants: '#b3302b', hat: 'santa', beard: '#ffffff', longBeard: true, item: 'gift' }),
  W('снегурочк snowmaiden', { age: 18, hair: 'braids', hairColor: '#f0d890', outfit: 'dress', color: '#5fb4ea', hat: 'beanie', hatColor: '#8fd0f5' }),
  W('клоун шут clown jester palhaço', { age: 30, hair: 'curly', hairColor: '#ff6a3a', skin: '#fff1ea', outfit: 'shirt', color: '#ffcf3a', front: 'nose' }),
  W('фокусник иллюзионист magician mágico', { age: 34, hair: 'short', outfit: 'suit', color: '#5a5068', hat: 'top', item: 'wand' }),
  W('ангел фея angel fairy anjo fada', { age: 12, hair: 'long', hairColor: '#f5d886', outfit: 'dress', gown: true, color: '#fdfdff', hat: 'halo', wings: true }),
  W('мумия мумии mummy múmia', { age: 30, hair: 'none', skin: '#e6dcc0', outfit: 'onesie', color: '#e0d4b4', mask: 'ninja', maskColor: '#e0d4b4', pose: 'reach' }),
  W('водител гонщик таксист пилот driver racer pilot motorista piloto', { age: 28, hair: 'short', outfit: 'jacket', color: '#e0483f', hat: 'hard', hatColor: '#e0483f' }),
  W('турист путешественник traveler tourist explorer viajante', { age: 28, hair: 'short', outfit: 'shirt', color: '#5aa06a', hat: 'cowboy', role: 'student' }),
]
const table = (rows) => rows.map(([w, v]) => ({ words: w.split(' '), v }))
const HAIR_COLOR = table([['рыж ginger redhead ruivo', '#d9702c'], ['блондин светловолос blond blonde loiro', '#f0cf7a'], ['брюнет темноволос черноволос brunette moreno', '#2c2028'], ['шатен каштанов русый русая brown', '#7a4a2a'], ['седой седая седов grey gray grisalho', '#cfcbd6']])
const HAIR_STYLE = table([['кудряв курчав curly cacheado', 'curly'], ['длинноволос longhaired', 'long'], ['хвостик ponytail', 'ponytail'], ['косичк косич braids tranças', 'braids'], ['лысый лысая лысого bald careca', 'none'], ['лохмат растрепан взъерошен непослушн messy shaggy bagunçado', 'messy']])
const CLOTH = table([['красн red vermelho', '#e0483f'], ['син blue azul', '#3f7fe0'], ['голуб', '#6fc0f0'], ['зелен green verde', '#4fae5a'], ['желт yellow amarelo', '#ffcf3a'], ['оранж orange laranja', '#ff9a3a'], ['розов pink rosa', '#ff8fb8'], ['фиолетов purple roxo', '#9a5fd0'], ['черн black preto', '#34303f'], ['бел white branco', '#f4f4f8']])
const SKINS = table([['смугл загорел tan', '#d9a37a'], ['темнокож чернокож', '#8a5a3c']])
const WEAR = table([['костюм пиджак suit terno', 'suit'], ['плать dress vestido', 'dress'], ['худи толстовк hoodie moletom', 'hoodie'], ['халат labcoat jaleco', 'coat'], ['рубашк shirt camisa', 'shirt'], ['куртк jacket jaqueta', 'jacket'], ['футболк майк tshirt camiseta', 'tee']])
const SHE = /(ая|ка|a)$/

const first = (rows, words) => { for (const w of words) { const b = bestOf(rows, w); if (b) return b.row.v } return null }

/** A person from a phrase, or null when no word names a person. .at is the number of the word. */
export function personOf(raw) {
  const words = tokens(raw)
  let hit = null, at = -1, score = 0
  for (let i = 0; i < words.length && !hit; i++) {
    const two = i + 1 < words.length ? bestOf(PEOPLE, words[i] + words[i + 1]) : null, one = bestOf(PEOPLE, words[i])
    const b = two && two.score > words[i].length + 1 ? two : one
    if (b) { hit = b.row.spec; at = i; score = b.score }
  }
  const hair = first(HAIR_STYLE, words), hc = first(HAIR_COLOR, words)
  if (!hit && (hair || hc)) {
    at = words.findIndex((w) => bestOf(HAIR_COLOR, w) || bestOf(HAIR_STYLE, w))
    hit = Object.assign({ guess: true }, PEOPLE[SHE.test(words[at]) ? 5 : 4].spec) // only the hair is named: an animal in the phrase wins
  }
  if (!hit) return null
  const text = fold(raw), cloth = first(CLOTH, words), skin = first(SKINS, words)
  const s = Object.assign({ kind: 'person' }, hit, { at, score })
  if (hair === 'messy') { s.hair = 'short'; s.messy = true } else if (hair) s.hair = hair
  if (hc) { s.hairColor = hc; if (s.hair === 'none' && !s.mask) s.hair = 'short' }
  if (cloth) s.color = cloth
  const wear = first(WEAR, words)
  if (wear) { s.outfit = wear; if (wear === 'suit' && !cloth) s.color = '#5f6b86' }
  if (skin) s.skin = skin
  if (/(^|[^а-я])очк|glasses|óculos/.test(text)) s.glasses = true
  if (/бородат|с бородой|beard|barba/.test(text) && !s.beard) s.beard = s.hair === 'none' ? '#5a3a24' : s.hairColor || '#5a3a24'
  return s
}
export const peopleWords = () => PEOPLE.map((r) => r.words[0])

/** Where the hand of the +x side is, in the units of the body. */
function handOf(g, arms, mood) {
  const pose = (ARM[arms] || ARM[mood] || ARM.idle)[1], len = (g.hip - g.sh) * 1.05, y0 = g.sh + 5
  let x = CX + g.w + pose[0], y = y0 + len * pose[1]
  if (pose[1] < 0) {
    const sx = CX + g.w - 3, vx = x - sx, vy = y - y0, d = Math.hypot(vx, vy), max = len * 0.8
    if (d > max) { x = sx + (vx * max) / d; y = y0 + (vy * max) / d }
  }
  return { x, y }
}

/**
 * One pose of a person. o: { mood, arms: 'walkA' | 'walkB' | 'attack', step: -1 | 0 | 1, turn: 0..1 (a look to +x), shadow: false }.
 * Returns { svg, hand: { x, y }, head: { x, y, r }, top } in the units of BOX.
 */
export function figureSvg(spec, o) {
  o = o || {}
  const age = sizeAge(spec.age == null ? 30 : spec.age), g = Object.assign({}, geo(age)), k = headScale(g), chin = g.cy + g.r
  g.top = g.cy - g.r
  const s = Object.assign({}, spec, { skin: spec.skin || '#f6d2bd', color: spec.color || '#86bdea' })
  const turn = o.turn == null ? 1 : o.turn, mood = o.mood || spec.mood || 'idle', arms = o.arms || (s.pose === 'reach' ? 'attack' : undefined)
  const helmet = s.hat === 'helmet', long = s.hair === 'long', hc = s.hairColor || '#3a2a2a'
  const inner = Object.assign({}, s, { age, hair: long ? 'short' : helmet ? 'none' : s.hair, hat: undefined, item: undefined, turn, step: o.step || 0, arms, mask: MASKS[s.mask] ? MASKS[s.mask](g, s) : '' })
  const big = 'transform="translate(' + CX + ' ' + chin + ') scale(' + k + ') translate(' + -CX + ' ' + -chin + ')"'
  const back = (long ? '<g ' + big + '>' + longHair(g, hc) + '</g>' : '') + (s.cape ? cape(g, s.cape) : '') + (s.wings ? wings(g) : ''), body = (s.armor ? armor(g) : '') + (s.vest ? vest(g) : '')
  const face = (s.beard ? '<g transform="translate(' + (turn * g.r * 0.12).toFixed(1) + ' 0)">' + beard(g, s.beard, s.longBeard) + '</g>' : '') + (FRONT[s.front] ? FRONT[s.front](g, s) : '')
  const hat = (s.messy ? messy(g, s) : '') + (HATS[s.hat] ? HATS[s.hat](g, s) : '')
  let art = personSvg(inner, mood, { accent: s.accent || shade(s.color, 0.25) }).replace(/^<svg [^>]*>/, '').replace(/<\/svg>$/, '')
  if (o.shadow === false) art = art.replace(/^<ellipse [^>]*\/>/, '')
  art = art.replace('<g class="ga-breathe">', '<g class="ga-breathe">' + back)
    .replace('<g class="ga-head">', body + '<g class="ga-head" ' + big + '>' + (s.ears ? ears(g, s) : ''))
    .replace(/<\/g><\/g>$/, face + hat + '</g></g>')
  // A mascot (an animal or monster head on this body): the head is a picture, open-art.js puts it on.
  if (o.head === false) art = art.slice(0, art.indexOf('<g class="ga-head"')) + '</g>'
  return {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + BOX.x + ' ' + BOX.y + ' ' + BOX.w + ' ' + BOX.h + '">' + art + '</svg>',
    hand: handOf(g, arms, mood), head: { x: CX, y: chin - g.r * k, r: g.r * k }, top: chin - (chin - g.top + (HATS[s.hat] ? 12 : 3)) * k, height: GROUND - chin + 2 * g.r * k, item: s.item || null,
  }
}
