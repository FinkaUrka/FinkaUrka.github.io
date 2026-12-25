/*
 * genre-fps-tac-plans.js: layout plans of the tactical maps (genre-fps-tac-map.js builds the level from them).
 *
 * A plan is drawn on a grid of PLAN_W x PLAN_H cells (the medium map, a cell is 2 m): the attack base is at the
 * bottom (large z), the defence base at the top, site A top right, site B top left, three lanes between them.
 * Other map sizes scale the same plan, the seed mirrors it and moves doors, widths and cover.
 *
 *   areas   open ground: { id, key (place name in texts), type, r: [x0, z0, x1, z1], more: [rects], ground, roof, canopy }
 *           type: base site street alley market dock yard hall; ground: 0 asphalt, 1 concrete, 2 tile, 3 dirt;
 *           roof: a hall under a roof, canopy: a light roof on posts over the place
 *   rooms   buildings to walk into: { r (outer walls), h: 1 | 2, doors: [[side n|s|e|w, place 0..1, width]], sills,
 *           area: { id, key, type } when the inside is a place of its own (a hall, a site under a roof) }
 *   blocks  tall cover that cuts a sight line: { kind, r }
 *   marks   landmarks: { kind: tower | fountain | crane, r }
 *   sites   { id, area, enter: [lanes of the attack], back: [lane of the defence] }
 *   routes  ways of the attack to each site, retake: ways of the defence; lists of area ids
 */
export const PLAN_W = 56, PLAN_H = 52

const town = {
  areas: [
    { id: 'baseA', key: 'tacBaseA', type: 'base', r: [20, 40, 35, 45], ground: 1 },
    { id: 'baseD', key: 'tacBaseD', type: 'base', r: [23, 3, 32, 9], ground: 1 },
    { id: 'siteA', key: 'tacSiteA', type: 'site', r: [37, 3, 47, 12], ground: 0 },
    { id: 'siteB', key: 'tacSiteB', type: 'site', r: [8, 3, 18, 12], ground: 1, canopy: true },
    { id: 'mid', key: 'tacMarket', type: 'market', r: [21, 19, 34, 28], ground: 2 },
    { id: 'midS', key: 'tacMid', type: 'street', r: [24, 29, 26, 39], ground: 0 },
    { id: 'midN', key: 'tacTunnel', type: 'street', r: [28, 10, 30, 18], ground: 0 },
    { id: 'dA', key: 'tacBack', type: 'street', r: [33, 4, 36, 6], ground: 0 },
    { id: 'dB', key: 'tacBack', type: 'street', r: [19, 4, 22, 6], ground: 0 },
    { id: 'aMid', key: 'tacShort', type: 'street', r: [33, 10, 35, 21], more: [[36, 10, 36, 12]], ground: 0 },
    { id: 'bMid', key: 'tacGarage', type: 'street', r: [13, 13, 15, 23], more: [[16, 21, 20, 23]], ground: 0 },
    { id: 'longLow', key: 'tacLong', type: 'street', r: [36, 43, 52, 45], ground: 0 },
    { id: 'long', key: 'tacLong', type: 'street', r: [50, 17, 52, 42], ground: 0 },
    { id: 'aLong', key: 'tacLong', type: 'street', r: [43, 17, 49, 19], more: [[43, 13, 45, 16]], ground: 0 },
    { id: 'shortLow', key: 'tacShort', type: 'street', r: [9, 40, 19, 42], ground: 0 },
    { id: 'alley', key: 'tacAlley', type: 'alley', r: [9, 29, 10, 40], more: [[4, 27, 10, 28], [4, 8, 5, 26], [6, 8, 7, 9]], ground: 3 },
    { id: 'yardE', key: 'tacYard', type: 'yard', r: [38, 26, 47, 36], more: [[35, 25, 37, 26], [48, 31, 49, 32]], ground: 3 },
    { id: 'yardW', key: 'tacYard', type: 'yard', r: [12, 30, 21, 38], more: [[11, 34, 11, 35], [22, 33, 23, 34]], ground: 3 },
  ],
  rooms: [
    { r: [36, 14, 42, 20], h: 2, doors: [['w', 0.6], ['e', 0.2]], sills: 2 },
    { r: [6, 15, 12, 21], h: 1, doors: [['w', 0.6], ['e', 0.3]], sills: 2 },
    { r: [15, 24, 20, 29], h: 2, doors: [['e', 0.5], ['n', 0.4], ['s', 0.6]], sills: 1 },
    { r: [28, 30, 36, 37], h: 1, doors: [['w', 0.2], ['e', 0.8], ['n', 0.5]], sills: 2 },
    { r: [20, 11, 26, 17], h: 2, doors: [['e', 0.5], ['n', 0.7]], sills: 1 },
    { r: [38, 46, 46, 50], h: 1, doors: [['n', 0.15], ['n', 0.85]], sills: 2 },
  ],
  blocks: [{ kind: 'container', r: [27, 4, 28, 6] }],
  marks: [{ kind: 'tower', r: [46, 3, 47, 4] }, { kind: 'fountain', r: [27, 23, 28, 24] }],
  sites: [{ id: 'A', area: 'siteA', enter: ['aLong', 'aMid'], back: ['dA'] }, { id: 'B', area: 'siteB', enter: ['alley', 'bMid'], back: ['dB'] }],
  routes: {
    A: [['baseA', 'longLow', 'long', 'aLong', 'siteA'], ['baseA', 'midS', 'mid', 'aMid', 'siteA'], ['baseA', 'midS', 'mid', 'yardE', 'long', 'aLong', 'siteA']],
    B: [['baseA', 'shortLow', 'alley', 'siteB'], ['baseA', 'midS', 'mid', 'bMid', 'siteB'], ['baseA', 'midS', 'yardW', 'alley', 'siteB']],
  },
  retake: {
    A: [['baseD', 'dA', 'siteA'], ['siteB', 'dB', 'baseD', 'dA', 'siteA'], ['baseD', 'midN', 'mid', 'aMid', 'siteA']],
    B: [['baseD', 'dB', 'siteB'], ['siteA', 'dA', 'baseD', 'dB', 'siteB'], ['baseD', 'midN', 'mid', 'bMid', 'siteB']],
  },
  spawn: ['baseA', 'baseD'],
}

const depot = {
  areas: [
    { id: 'baseA', key: 'tacBaseA', type: 'base', r: [20, 39, 35, 44], ground: 0 },
    { id: 'baseD', key: 'tacBaseD', type: 'base', r: [23, 3, 32, 8], ground: 1 },
    { id: 'siteB', key: 'tacSiteB', type: 'site', r: [8, 3, 19, 13], ground: 0, stacks: true },
    { id: 'mid', key: 'tacRamp', type: 'dock', r: [24, 18, 32, 30], ground: 1 },
    { id: 'midS', key: 'tacMid', type: 'street', r: [29, 31, 32, 38], ground: 0 },
    { id: 'midN', key: 'tacTunnel', type: 'street', r: [24, 9, 26, 17], ground: 0 },
    { id: 'dA', key: 'tacBack', type: 'street', r: [33, 4, 34, 6], ground: 1 },
    { id: 'dB', key: 'tacBack', type: 'street', r: [20, 4, 22, 6], ground: 1 },
    { id: 'hall', key: 'tacHall', type: 'hall', r: [34, 17, 42, 24], more: [[33, 20, 33, 21]], ground: 1, roof: true },
    { id: 'garage', key: 'tacGarage', type: 'hall', r: [14, 17, 22, 24], more: [[23, 20, 23, 21], [16, 14, 18, 16]], ground: 1, roof: true },
    { id: 'longLow', key: 'tacLong', type: 'street', r: [36, 42, 52, 44], ground: 0 },
    { id: 'long', key: 'tacLong', type: 'street', r: [50, 20, 52, 41], ground: 0 },
    { id: 'aLong', key: 'tacLong', type: 'street', r: [44, 17, 52, 19], more: [[44, 15, 48, 16]], ground: 0 },
    { id: 'shortLow', key: 'tacShort', type: 'street', r: [6, 39, 19, 41], ground: 0 },
    { id: 'alley', key: 'tacAlley', type: 'street', r: [6, 30, 8, 38], more: [[6, 27, 12, 29], [10, 14, 12, 26]], ground: 0 },
    { id: 'yardE', key: 'tacYard', type: 'yard', r: [36, 28, 47, 38], more: [[33, 28, 35, 29], [48, 32, 49, 33]], ground: 0 },
    { id: 'yardW', key: 'tacYard', type: 'yard', r: [11, 31, 23, 37], more: [[9, 34, 10, 35], [24, 33, 28, 34]], ground: 3 },
  ],
  rooms: [
    { r: [35, 2, 48, 14], h: 2, hall: true, area: { id: 'siteA', key: 'tacSiteA', type: 'site' }, doors: [['w', 0.25, 3], ['s', 0.25, 3], ['s', 0.9, 3]], sills: 0 },
    { r: [5, 15, 9, 21], h: 1, doors: [['e', 0.5], ['n', 0.9]], sills: 1 },
    { r: [28, 10, 33, 16], h: 1, doors: [['w', 0.5], ['n', 0.4]], sills: 1 },
    { r: [18, 9, 23, 15], h: 1, doors: [['e', 0.5], ['n', 0.5]], sills: 1 },
    { r: [14, 27, 20, 31], h: 1, doors: [['w', 0.5], ['s', 0.5]], sills: 1 },
    { r: [38, 45, 46, 49], h: 1, doors: [['n', 0.15], ['n', 0.85]], sills: 2 },
  ],
  blocks: [{ kind: 'container', r: [28, 4, 28, 6] }],
  marks: [{ kind: 'tower', r: [30, 20, 31, 21] }, { kind: 'crane', r: [9, 4, 9, 4] }],
  sites: [{ id: 'A', area: 'siteA', enter: ['aLong', 'hall'], back: ['dA'] }, { id: 'B', area: 'siteB', enter: ['alley', 'garage'], back: ['dB'] }],
  routes: {
    A: [['baseA', 'longLow', 'long', 'aLong', 'siteA'], ['baseA', 'midS', 'mid', 'hall', 'siteA'], ['baseA', 'midS', 'mid', 'yardE', 'long', 'aLong', 'siteA']],
    B: [['baseA', 'shortLow', 'alley', 'siteB'], ['baseA', 'midS', 'mid', 'garage', 'siteB'], ['baseA', 'midS', 'yardW', 'alley', 'siteB']],
  },
  retake: {
    A: [['baseD', 'dA', 'siteA'], ['siteB', 'dB', 'baseD', 'dA', 'siteA'], ['baseD', 'midN', 'mid', 'hall', 'siteA']],
    B: [['baseD', 'dB', 'siteB'], ['siteA', 'dA', 'baseD', 'dB', 'siteB'], ['baseD', 'midN', 'mid', 'garage', 'siteB']],
  },
  spawn: ['baseA', 'baseD'],
}

export const TAC_PLANS = { town, depot }

// Cover by the type of the place: [kind, weight]. Kinds and how they stand on the grid are in genre-fps-tac-map.js.
export const TAC_COVER = {
  town: {
    street: [['car', 4], ['dumpster', 2], ['crate', 2], ['barrier', 2], ['planter', 2], ['tree', 3], ['bench', 2], ['sandbag', 1]],
    alley: [['dumpster', 3], ['crate', 3], ['barrel', 2], ['pallet', 2]],
    yard: [['car', 3], ['tree', 3], ['bench', 2], ['crate', 2], ['planter', 2], ['lowwall', 2]],
    site: [['crate', 3], ['car', 2], ['sandbag', 2], ['barrel', 1], ['lowwall', 2], ['dumpster', 1]],
    base: [['sandbag', 2], ['crate', 2], ['car', 1], ['barrier', 1]],
    market: [['stall', 5], ['crate', 2], ['table', 2], ['planter', 1]],
    room: [['table', 3], ['crate', 2], ['shelf', 2]],
    tall: 'container', cut: 'stall',
  },
  depot: {
    street: [['crate', 3], ['pallet', 2], ['barrel', 2], ['barrier', 3], ['car', 2], ['sandbag', 1], ['dumpster', 1]],
    alley: [['crate', 3], ['barrel', 3], ['pallet', 2]],
    yard: [['car', 2], ['crate', 3], ['container', 3], ['barrel', 2], ['pallet', 2], ['lowwall', 1]],
    site: [['crate', 4], ['barrel', 2], ['sandbag', 2], ['pallet', 1], ['lowwall', 2]],
    base: [['sandbag', 2], ['crate', 2], ['car', 1], ['barrier', 1]],
    dock: [['container', 3], ['crate', 3], ['pallet', 2], ['barrel', 2]],
    hall: [['shelf', 4], ['crate', 4], ['pallet', 2], ['barrel', 1], ['table', 1]],
    room: [['table', 3], ['crate', 2], ['shelf', 2]],
    tall: 'container', cut: 'shelf',
  },
}
