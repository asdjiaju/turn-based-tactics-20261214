// Ember Banner — data: terrain, unit classes, the two battle maps.
// Everything here is original: names, numbers and maps were written for
// this game. The engine reads these tables; art.js paints from them.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter (Infinity = impassable), defence bonus added
// to a defender standing on it, evade = hit-chance penalty for attackers.
export const TERRAIN = {
  '.': { name: 'Plain',  cost: 1,        def: 0, evade: 0,  blurb: 'Open ground.' },
  'r': { name: 'Road',   cost: 1,        def: 0, evade: 0,  blurb: 'Fast going, no cover.' },
  'f': { name: 'Forest', cost: 2,        def: 2, evade: 15, blurb: '+2 DEF, attackers -15% hit. Costs 2 to enter.' },
  'h': { name: 'Hill',   cost: 2,        def: 1, evade: 10, blurb: '+1 DEF, attackers -10% hit. Costs 2 to enter.' },
  'F': { name: 'Fort',   cost: 1,        def: 3, evade: 20, blurb: '+3 DEF, attackers -20% hit, heals 4 HP each turn.' },
  'w': { name: 'River',  cost: Infinity, def: 0, evade: 0,  blurb: 'Impassable. Cross at the bridge.' },
  'b': { name: 'Bridge', cost: 1,        def: 0, evade: 0,  blurb: 'The only way over the Ashen Ford.' },
  'm': { name: 'Crag',   cost: Infinity, def: 0, evade: 0,  blurb: 'Impassable rock.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. skill is the
// once-per-turn special each class carries (see engine.js for effects).
export const CLASSES = {
  knight: { name: 'Knight', hp: 34, atk: 12, def: 6, spd: 5, mov: 4, range: [1, 1], crit: 5,
            skill: 'Shieldwall', skillText: 'Take half damage until your next turn.',
            blurb: 'A wall with a sword. Holds the bridge.' },
  rider:  { name: 'Rider',  hp: 26, atk: 11, def: 4, spd: 9, mov: 7, range: [1, 1], crit: 12,
            skill: 'Charge', skillText: '+4 ATK if you moved 4+ tiles this turn.',
            blurb: 'Fast lance, faster temper.' },
  archer: { name: 'Archer', hp: 20, atk: 11, def: 3, spd: 8, mov: 4, range: [2, 3], crit: 15,
            skill: 'Deadeye', skillText: 'Next shot cannot miss and crits often.',
            blurb: 'Kills from the treeline. Helpless up close.' },
  mage:   { name: 'Mage',   hp: 18, atk: 14, def: 2, spd: 6, mov: 4, range: [1, 2], crit: 8,
            skill: 'Emberfall', skillText: 'Blast a 3x3 area for 7 damage.',
            blurb: 'Glass cannon. The banner is named for her.' },
  cleric: { name: 'Cleric', hp: 22, atk: 8,  def: 3, spd: 7, mov: 5, range: [1, 2], crit: 0,
            skill: 'Mend', skillText: 'Heal an ally in range for 12 HP.',
            blurb: 'Keeps the banner standing.' },
  brute:  { name: 'Brute',  hp: 30, atk: 11, def: 4, spd: 3, mov: 3, range: [1, 1], crit: 5,
            skill: '—', skillText: '', blurb: 'Slow, enormous, in the way.' },
  raider: { name: 'Raider', hp: 21, atk: 9, def: 3, spd: 8, mov: 6, range: [1, 1], crit: 10,
            skill: '—', skillText: '', blurb: 'Hit, run, brag.' },
  hexer:  { name: 'Hexer',  hp: 16, atk: 11, def: 2, spd: 6, mov: 4, range: [1, 2], crit: 8,
            skill: '—', skillText: '', blurb: 'Curses first, asks never.' },
  warlord:{ name: 'Warlord',hp: 36, atk: 13, def: 5, spd: 6, mov: 4, range: [1, 1], crit: 10,
            skill: '—', skillText: '', blurb: 'Varg the Ashen. Defeat him to win.' },
};

// Two maps. `grid` rows are terrain chars, 12 wide x 9 tall.
// `units` are [side, class, name, x, y]; side 'P' is the player banner.
export const MAPS = [
  {
    title: 'Chapter I — The Ashen Ford',
    objective: 'Defeat Varg the Warlord. Your banner falls if every hero dies.',
    grid: [
      '..f....ww.h.',
      '.f...f.ww...',
      '....h..ww.f.',
      '..f....bb...',
      'rr.rrrrbbrF.',
      '....f..ww...',
      '.h.....ww.f.',
      '...f.F.ww...',
      '..f....ww.h.',
    ],
    units: [
      ['P', 'knight', 'Bram',  2, 4],
      ['P', 'rider',  'Sella', 1, 3],
      ['P', 'archer', 'Wren',  1, 5],
      ['P', 'mage',   'Isolde',2, 6],
      ['P', 'cleric', 'Maren', 1, 4],
      ['E', 'raider', 'Kett',  9, 2],
      ['E', 'brute',  'Ogma',  9, 4],
      ['E', 'hexer',  'Vess', 10, 3],
      ['E', 'raider', 'Rusk',  9, 6],
      ['E', 'brute',  'Hald', 10, 5],
      ['E', 'archer', 'Yara', 10, 1],
      ['E', 'warlord','Varg', 10, 4],
    ],
  },
  {
    title: 'Chapter II — Cinders of the Keep',
    objective: 'Storm the ruined keep. Defeat Varg again — he remembers you.',
    grid: [
      'm..f....f..m',
      '.f..hh..ff..',
      '..f....F....',
      '.hh..rr..hh.',
      '....rrrr....',
      '.f..r..r..f.',
      '..h.rFFr.h..',
      '.f..rrrr..f.',
      'm....rr....m',
    ],
    units: [
      ['P', 'knight', 'Bram',  5, 8],
      ['P', 'rider',  'Sella', 4, 7],
      ['P', 'archer', 'Wren',  3, 8],
      ['P', 'mage',   'Isolde',6, 8],
      ['P', 'cleric', 'Maren', 5, 7],
      ['E', 'raider', 'Kett',  2, 3],
      ['E', 'raider', 'Rusk',  9, 3],
      ['E', 'brute',  'Ogma',  4, 2],
      ['E', 'brute',  'Hald',  7, 2],
      ['E', 'hexer',  'Vess',  5, 1],
      ['E', 'archer', 'Yara',  8, 1],
      ['E', 'warlord','Varg',  6, 2],
    ],
  },
];
