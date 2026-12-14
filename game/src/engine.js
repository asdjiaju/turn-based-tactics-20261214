// Ember Banner — engine: pure tactics rules, no DOM.
// Movement (Dijkstra over terrain costs), combat forecasts, damage,
// counterattacks, skills, and the enemy AI. main.js drives presentation;
// every rule that decides a number lives here so it can be reasoned about
// (and unit-checked) without a browser.

import { COLS, ROWS, TERRAIN, CLASSES } from './data.js';

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// Deterministic RNG (mulberry32) so a seed replays the same battle —
// screenshots and bug reports are reproducible.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeUnit(side, cls, name, x, y, id) {
  const c = CLASSES[cls];
  return {
    id, side, cls, name, x, y,
    hp: c.hp, maxHp: c.hp, atk: c.atk, def: c.def, spd: c.spd,
    mov: c.mov, range: c.range, crit: c.crit,
    acted: false, movedTiles: 0, shieldwall: false, deadeye: false,
    alive: true,
  };
}

export const terrainAt = (state, x, y) => TERRAIN[state.grid[y][x]];
export const unitAt = (state, x, y) =>
  state.units.find(u => u.alive && u.x === x && u.y === y) || null;

// Tiles a unit can end its move on, with the cheapest path cost to each.
// Allies can be passed through, enemies block, nobody may stop on a unit.
export function moveRange(state, unit) {
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!isFinite(step)) continue;
      const blocker = unitAt(state, nx, ny);
      if (blocker && blocker.side !== unit.side) continue;
      const nc = c + step;
      if (nc > unit.mov) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        queue.push([nc, nx, ny]);
      }
    }
  }
  const stops = new Map();
  for (const [k, c] of cost) {
    const [x, y] = k.split(',').map(Number);
    if (!unitAt(state, x, y) || (x === unit.x && y === unit.y)) stops.set(k, c);
  }
  return { stops, prev };
}

// Rebuild the tile-by-tile path to a stop tile for the move animation.
export function pathTo(prev, unit, tx, ty) {
  const path = [];
  let k = key(tx, ty);
  while (k && k !== key(unit.x, unit.y)) {
    const [x, y] = k.split(',').map(Number);
    path.unshift({ x, y });
    k = prev.get(k);
  }
  return path;
}

// Every tile the unit could attack from where it stands (red overlay),
// and every enemy currently in weapon range.
export function attackTiles(state, unit, fromX = unit.x, fromY = unit.y) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= unit.range[0] && d <= unit.range[1]) tiles.push({ x, y });
  }
  return tiles;
}

export const targetsInRange = (state, unit, fromX = unit.x, fromY = unit.y) =>
  state.units.filter(u => u.alive && u.side !== unit.side &&
    dist({ x: fromX, y: fromY }, u) >= unit.range[0] &&
    dist({ x: fromX, y: fromY }, u) <= unit.range[1]);

// Combat forecast shown before the player commits: damage if it hits,
// hit chance, crit chance — for the strike and the counterstrike.
export function forecast(state, attacker, defender, movedTiles = attacker.movedTiles) {
  const strike = (a, d, moved) => {
    const terr = terrainAt(state, d.x, d.y);
    let atk = a.atk;
    if (a.cls === 'rider' && moved >= 4) atk += 4; // Charge
    let dmg = Math.max(1, atk - d.def - terr.def);
    if (d.shieldwall) dmg = Math.max(1, Math.floor(dmg / 2));
    const hit = a.deadeye ? 100
      : Math.max(35, Math.min(100, 88 + (a.spd - d.spd) * 3 - terr.evade));
    const crit = a.deadeye ? Math.min(80, a.crit + 45) : a.crit;
    return { dmg, hit, crit };
  };
  const mine = strike(attacker, defender, movedTiles);
  const canCounter = defender.alive &&
    dist(attacker, defender) >= defender.range[0] &&
    dist(attacker, defender) <= defender.range[1];
  return { mine, counter: canCounter ? strike(defender, attacker, 0) : null };
}

// Resolve one strike. Returns an event the UI animates: hit/miss/crit,
// damage dealt, whether the defender fell.
export function strike(state, attacker, defender, rng) {
  const f = forecast(state, attacker, defender).mine;
  const roll = rng() * 100;
  if (roll >= f.hit) return { hit: false, dmg: 0, crit: false, killed: false };
  const crit = rng() * 100 < f.crit;
  const dmg = crit ? f.dmg * 2 : f.dmg;
  defender.hp = Math.max(0, defender.hp - dmg);
  defender.alive = defender.hp > 0;
  return { hit: true, dmg, crit, killed: !defender.alive };
}

// Full exchange: attacker strikes, defender counters if still standing
// and in range. Deadeye is spent by the attempt, hit or miss.
export function exchange(state, attacker, defender, rng) {
  const events = [{ who: attacker, target: defender, ...strike(state, attacker, defender, rng) }];
  attacker.deadeye = false;
  if (defender.alive && forecast(state, attacker, defender).counter) {
    events.push({ who: defender, target: attacker, ...strike(state, defender, attacker, rng) });
  }
  return events;
}

// --- Skills -------------------------------------------------------------
// Each returns { ok, events:[{target, dmg|heal, killed}] } or { ok:false }.
export function useSkill(state, unit, tx, ty, rng) {
  const target = unitAt(state, tx, ty);
  switch (unit.cls) {
    case 'knight':
      unit.shieldwall = true;
      return { ok: true, events: [], note: unit.name + ' raises Shieldwall.' };
    case 'rider':
      return { ok: false, note: 'Charge is passive: move 4+ tiles, then attack.' };
    case 'archer':
      unit.deadeye = true;
      return { ok: true, events: [], note: unit.name + ' takes Deadeye aim. Attack now!' };
    case 'mage': { // Emberfall: 3x3 blast, friendly fire included.
      const events = [];
      for (const u of state.units) {
        if (!u.alive || Math.abs(u.x - tx) > 1 || Math.abs(u.y - ty) > 1) continue;
        const dmg = Math.max(1, 7 - terrainAt(state, u.x, u.y).def);
        u.hp = Math.max(0, u.hp - dmg);
        u.alive = u.hp > 0;
        events.push({ target: u, dmg, killed: !u.alive });
      }
      return { ok: true, events, note: 'Emberfall!' };
    }
    case 'cleric': {
      if (!target || target.side !== unit.side || target === unit)
        return { ok: false, note: 'Mend needs a wounded ally in range.' };
      const heal = Math.min(12, target.maxHp - target.hp);
      target.hp += heal;
      return { ok: true, events: [{ target, heal }], note: unit.name + ' mends ' + target.name + ' +' + heal + '.' };
    }
    default:
      return { ok: false, note: 'No skill.' };
  }
}

// --- Enemy AI -----------------------------------------------------------
// For each enemy: consider every stop tile x every target in range from
// there, score by expected damage (kill >> damage >> closing distance),
// prefer defensive terrain, then take the best. The warlord holds his
// fort until a hero comes within 5 tiles, so the bridge fight matters.
export function planEnemy(state, unit) {
  const { stops, prev } = moveRange(state, unit);
  const heroes = state.units.filter(u => u.alive && u.side === 'P');
  if (!heroes.length) return null;
  const nearest = Math.min(...heroes.map(h => dist(unit, h)));
  if (unit.cls === 'warlord' && nearest > 5) {
    const inRange = targetsInRange(state, unit);
    if (!inRange.length) return { moveTo: { x: unit.x, y: unit.y }, path: [], target: null };
  }
  let best = null;
  for (const k of stops.keys()) {
    const [x, y] = k.split(',').map(Number);
    const terr = terrainAt(state, x, y);
    const targets = targetsInRange(state, unit, x, y);
    if (targets.length) {
      for (const t of targets) {
        const ghost = { ...unit, x, y };
        const f = forecast(state, ghost, t, stops.get(k));
        let score = 100 + f.mine.dmg * (f.mine.hit / 100) * 4;
        if (f.mine.dmg >= t.hp) score += 120;              // secure the kill
        if (t.cls === 'cleric' || t.cls === 'mage') score += 18; // hunt soft targets
        if (f.counter) score -= f.counter.dmg * (f.counter.hit / 100) * 2.2;
        score += terr.def * 3 + terr.evade * 0.15;
        if (!best || score > best.score)
          best = { score, moveTo: { x, y }, path: pathTo(prev, unit, x, y), target: t };
      }
    } else {
      const close = Math.min(...heroes.map(h => Math.abs(h.x - x) + Math.abs(h.y - y)));
      const score = -close * 6 + terr.def * 3 + terr.evade * 0.15;
      if (!best || score > best.score)
        best = { score, moveTo: { x, y }, path: pathTo(prev, unit, x, y), target: null };
    }
  }
  return best;
}

// Turn order strip: living units by speed, heroes first on ties.
export const turnOrder = state =>
  state.units.filter(u => u.alive)
    .slice().sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'P' ? -1 : 1));

export function checkEnd(state) {
  const heroes = state.units.some(u => u.alive && u.side === 'P');
  const warlord = state.units.some(u => u.alive && u.cls === 'warlord');
  if (!warlord) return 'victory';
  if (!heroes) return 'defeat';
  return null;
}
