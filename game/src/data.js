// Static game data: terrain, unit classes, abilities and the three battles.
// Pure data only — state.js builds live units from these templates.

export const GRID_W = 12;
export const GRID_H = 9;

// Terrain legend used by the map strings below.
//   .  plain      f  forest (cover, slow)   h  hill (high ground, slow)
//   ~  river      =  bridge                 #  standing stone (blocks sight)
//   r  rubble (cover, slow)
export const TERRAIN = {
  '.': { name: 'Plain', cost: 1, cover: 0, high: false, blocksMove: false, blocksSight: false },
  'f': { name: 'Thornwood', cost: 2, cover: 20, high: false, blocksMove: false, blocksSight: false },
  'h': { name: 'Hill', cost: 2, cover: 0, high: true, blocksMove: false, blocksSight: false },
  '~': { name: 'River', cost: 99, cover: 0, high: false, blocksMove: true, blocksSight: false },
  '=': { name: 'Bridge', cost: 1, cover: 0, high: false, blocksMove: false, blocksSight: false },
  '#': { name: 'Standing Stone', cost: 99, cover: 0, high: false, blocksMove: true, blocksSight: true },
  'r': { name: 'Rubble', cost: 2, cover: 15, high: false, blocksMove: false, blocksSight: false },
};

// Ability kinds: 'strike' single target, 'blast' area around a tile,
// 'mend' heal an ally, 'step' teleport self, 'nova' area around self.
export const CLASSES = {
  knight: {
    name: 'Knight', title: 'Bram the Bulwark', hp: 39, move: 4, atk: 9, def: 3,
    rangeMin: 1, rangeMax: 1, speed: 5, crit: 10, magic: false, glyph: 'K',
    color: '#7fb2e5', dark: '#2c4a73', blurb: 'Armoured wall of the banner. Stuns with his shield.',
    ability: { id: 'slam', name: 'Shield Slam', kind: 'strike', power: 6, range: 1, cooldown: 3,
      desc: '6 damage and Stun the target for a turn.' },
  },
  ranger: {
    name: 'Ranger', title: 'Wren of the Ford', hp: 23, move: 5, atk: 8, def: 1,
    rangeMin: 2, rangeMax: 5, speed: 8, crit: 15, magic: false, glyph: 'R',
    color: '#9fd67a', dark: '#3d5c26', blurb: 'Longbow of the thornwood. Loves high ground.',
    ability: { id: 'volley', name: 'Thorn Volley', kind: 'blast', power: 6, range: 5, radius: 1, cooldown: 3,
      desc: 'Rain arrows on a 3x3 area for 6 damage.' },
  },
  pyro: {
    name: 'Pyromancer', title: 'Sella Emberhand', hp: 23, move: 4, atk: 7, def: 0,
    rangeMin: 2, rangeMax: 4, speed: 6, crit: 10, magic: true, glyph: 'P',
    color: '#ffb056', dark: '#7a3c14', blurb: 'Fire that ignores half of armour, and keeps burning.',
    ability: { id: 'fireball', name: 'Fireball', kind: 'blast', power: 9, range: 4, radius: 1, cooldown: 4,
      desc: '9 fire damage in a 3x3 area and Burn.' },
  },
  cleric: {
    name: 'Cleric', title: 'Odile the Lantern', hp: 25, move: 4, atk: 6, def: 1,
    rangeMin: 1, rangeMax: 2, speed: 6, crit: 5, magic: true, glyph: 'C',
    color: '#ffe9a8', dark: '#8a6d2f', blurb: 'Keeps the banner standing. Mends wounds at range.',
    ability: { id: 'mend', name: 'Mend', kind: 'mend', power: 14, range: 3, cooldown: 2,
      desc: 'Restore 14 health to an ally.' },
  },
  rogue: {
    name: 'Rogue', title: 'Finn Quickstep', hp: 25, move: 6, atk: 8, def: 1,
    rangeMin: 1, rangeMax: 1, speed: 9, crit: 25, magic: false, glyph: 'F',
    color: '#c9a7eb', dark: '#4b3266', blurb: 'Strikes hardest against flanked foes. Vanishes, reappears.',
    ability: { id: 'step', name: 'Shadowstep', kind: 'step', power: 0, range: 4, cooldown: 3,
      desc: 'Teleport up to 4 tiles, then still attack.' },
  },
  imp: {
    name: 'Cinder Imp', title: 'Cinder Imp', hp: 14, move: 5, atk: 6, def: 0,
    rangeMin: 1, rangeMax: 1, speed: 7, crit: 10, magic: false, glyph: 'i',
    color: '#ff8a5c', dark: '#6e2a12', blurb: 'Quick, spiteful, flammable.',
    ability: null,
  },
  brute: {
    name: 'Rust Brute', title: 'Rust Brute', hp: 38, move: 3, atk: 10, def: 3,
    rangeMin: 1, rangeMax: 1, speed: 3, crit: 5, magic: false, glyph: 'B',
    color: '#d97b6c', dark: '#5e2a20', blurb: 'A walking siege engine in rusted plate.',
    ability: { id: 'quake', name: 'Quake Slam', kind: 'nova', power: 7, range: 0, radius: 1, cooldown: 3,
      desc: '7 damage to every adjacent foe.' },
  },
  hexarcher: {
    name: 'Hex Archer', title: 'Hex Archer', hp: 20, move: 4, atk: 6, def: 0,
    rangeMin: 2, rangeMax: 5, speed: 7, crit: 15, magic: false, glyph: 'H',
    color: '#e58ac2', dark: '#5e2447', blurb: 'Cursed arrows from the treeline.',
    ability: null,
  },
  acolyte: {
    name: 'Grave Acolyte', title: 'Grave Acolyte', hp: 23, move: 4, atk: 6, def: 0,
    rangeMin: 2, rangeMax: 4, speed: 6, crit: 5, magic: true, glyph: 'A',
    color: '#9ad6c9', dark: '#27544c', blurb: 'Mends the Hollow Court and withers the living.',
    ability: { id: 'darkmend', name: 'Dark Mend', kind: 'mend', power: 8, range: 3, cooldown: 2,
      desc: 'Restore 8 health to an ally.' },
  },
  king: {
    name: 'The Hollow King', title: 'The Hollow King', hp: 48, move: 4, atk: 11, def: 3,
    rangeMin: 1, rangeMax: 1, speed: 6, crit: 10, magic: false, glyph: '♛',
    color: '#f2d38a', dark: '#4a3510', blurb: 'The crown that would not stay buried.',
    ability: { id: 'nova', name: 'Grave Nova', kind: 'nova', power: 7, range: 0, radius: 2, cooldown: 4,
      desc: '7 damage to foes within 2 tiles.' },
  },
};

export const PLAYER_SQUAD = ['knight', 'ranger', 'pyro', 'cleric', 'rogue'];

// Each battle: 9 rows of 12 terrain chars, spawn tiles per side.
// Player spawns are listed in PLAYER_SQUAD order.
export const BATTLES = [
  {
    name: 'Battle I — The Ember Ford',
    objective: 'Defeat the raiding party holding the bridge.',
    map: [
      '....f..~..f.',
      '..h....~....',
      '.....f.~.h..',
      '.f.....~....',
      '.......=..#.',
      '..r....~....',
      '....f..~.f..',
      '.h.....~....',
      '....f..~..h.',
    ],
    playerSpawns: [[2, 4], [1, 2], [1, 6], [0, 4], [2, 6]],
    enemies: [
      { cls: 'imp', x: 9, y: 3 }, { cls: 'imp', x: 9, y: 5 },
      { cls: 'brute', x: 8, y: 4 }, { cls: 'hexarcher', x: 10, y: 2 },
    ],
  },
  {
    name: 'Battle II — Thornwood Ambush',
    objective: 'Break the ambush. Forest gives cover — use it.',
    map: [
      'f.f...##..f.',
      '.f..h....f..',
      '...ff..r....',
      'h....ff...h.',
      '..r......r..',
      '....ff....f.',
      '.f....h..ff.',
      '..f..r....f.',
      '.f...##...f.',
    ],
    playerSpawns: [[1, 4], [0, 2], [0, 6], [1, 6], [2, 4]],
    enemies: [
      { cls: 'imp', x: 9, y: 2 }, { cls: 'imp', x: 9, y: 6 },
      { cls: 'brute', x: 8, y: 4 }, { cls: 'hexarcher', x: 10, y: 1 },
      { cls: 'hexarcher', x: 10, y: 7 }, { cls: 'acolyte', x: 11, y: 4 },
    ],
  },
  {
    name: 'Battle III — The Hollow Throne',
    objective: 'Destroy the Hollow King and his court.',
    map: [
      '#...r....r.#',
      '....h..h....',
      '..#......#..',
      '....f..f....',
      '.r........r.',
      '....f..f....',
      '..#......#..',
      '....h..h....',
      '#...r....r.#',
    ],
    playerSpawns: [[2, 4], [1, 2], [1, 6], [0, 4], [2, 6]],
    enemies: [
      { cls: 'king', x: 9, y: 4 }, { cls: 'imp', x: 8, y: 2 },
      { cls: 'hexarcher', x: 10, y: 1 }, { cls: 'hexarcher', x: 10, y: 7 },
      { cls: 'acolyte', x: 11, y: 4 }, { cls: 'imp', x: 8, y: 6 },
    ],
  },
];

export const STATUS_INFO = {
  burn: { name: 'Burn', desc: 'Takes 3 damage at the start of its turn.' },
  stun: { name: 'Stunned', desc: 'Loses its next turn.' },
};
