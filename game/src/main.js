// Ember Banner — main: game state, input, animation, panels, sound.
// Rules live in engine.js, painting in art.js, tables in data.js.
// A complete turn-based tactics game: two chapters, five heroes with
// skills, terrain that matters, forecasts before you commit, an enemy
// phase that hunts your soft targets, and a warlord holding the ford.
//
// Controls: mouse (click hero -> blue tile -> Attack/Skill/Wait), or
// arrows + Enter, E ends the turn, Esc cancels, M mutes.
// Screenshot scenes: ?shot=cover|battle|attack|boss (deterministic).

import { COLS, ROWS, TERRAIN, CLASSES, MAPS } from './data.js';
import {
  makeRng, makeUnit, terrainAt, unitAt, moveRange, pathTo, attackTiles,
  targetsInRange, forecast, exchange, useSkill, planEnemy, turnOrder,
  checkEnd, dist, key,
} from './engine.js';
import { TILE, drawTile, drawOverlay, drawUnit } from './art.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800;
const BX = 24, BY = 92;                 // board origin
const PX = 820, PW = 436;               // side panel
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261214);

// ---------------------------------------------------------------- state
let state, rng, chapter = 0;
let phase = 'title';        // title | player | anim | enemy | over
let mode = 'idle';          // idle | selected | menu | target | skilltarget
let selected = null, moveInfo = null, origin = null, movedTiles = 0;
let hover = { x: 2, y: 4 }, cursor = { x: 2, y: 4 };
let logLines = [], floaters = [], effects = [], buttons = [];
let banner = null, muted = false, audio = null, shake = 0;
let endResult = null;

function loadChapter(n, keepSeed) {
  chapter = n;
  const map = MAPS[n];
  rng = makeRng(keepSeed ? seed + n * 977 : (Date.now() % 100000) + n * 977);
  state = {
    grid: map.grid, title: map.title, objective: map.objective,
    turn: 1, units: map.units.map(([side, cls, name, x, y], i) =>
      makeUnit(side, cls, name, x, y, i)),
  };
  selected = null; mode = 'idle'; endResult = null;
  logLines = [map.title, map.objective];
  floaters = []; effects = [];
}
loadChapter(0, !!shot);
if (!shot) phase = 'title';

function log(msg) { logLines.push(msg); if (logLines.length > 30) logLines.shift(); }
const alive = side => state.units.filter(u => u.alive && u.side === side);
const heroReady = () => alive('P').filter(u => !u.acted);

// ---------------------------------------------------------------- sound
function beep(freq, dur = 0.09, type = 'triangle', gain = 0.05, slide = 0) {
  if (muted) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), audio.currentTime + dur);
    g.gain.setValueAtTime(gain, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
    o.connect(g).connect(audio.destination);
    o.start(); o.stop(audio.currentTime + dur);
  } catch { /* sound is decoration */ }
}
const sfx = {
  select: () => beep(660, 0.06),
  move: () => beep(440, 0.08, 'sine', 0.035, 160),
  hit: () => beep(180, 0.14, 'sawtooth', 0.06, -110),
  crit: () => { beep(220, 0.2, 'sawtooth', 0.08, -160); beep(880, 0.16, 'square', 0.04); },
  miss: () => beep(900, 0.09, 'sine', 0.03, -500),
  heal: () => { beep(620, 0.14, 'sine', 0.045, 240); },
  boom: () => beep(90, 0.35, 'sawtooth', 0.09, -50),
  turn: () => beep(523, 0.12, 'triangle', 0.05),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.25), i * 150)),
};

// ------------------------------------------------------------ animation
const wait = ms => new Promise(r => setTimeout(r, shot ? 0 : ms));
let anims = []; // {unit, fromX,fromY,toX,toY,start,dur} in tile coords (float)
function unitPos(u, t) {
  const a = anims.find(a => a.unit === u);
  if (!a) return { x: u.x, y: u.y, flash: u._flashUntil > t ? 1 : 0 };
  const k = Math.min(1, (t - a.start) / a.dur);
  const e = k * k * (3 - 2 * k);
  return {
    x: a.fromX + (a.toX - a.fromX) * e,
    y: a.fromY + (a.toY - a.fromY) * e - Math.sin(k * Math.PI) * 0.12,
    flash: u._flashUntil > t ? 1 : 0,
  };
}
async function animateMove(unit, path) {
  for (const step of path) {
    const a = { unit, fromX: unit.x, fromY: unit.y, toX: step.x, toY: step.y, start: performance.now(), dur: 150 };
    anims.push(a);
    await wait(150);
    unit.x = step.x; unit.y = step.y;
    anims = anims.filter(x => x !== a);
  }
  if (path.length) sfx.move();
}
function floater(x, y, text, color = '#fff', big = false) {
  floaters.push({ x, y, text, color, big, start: performance.now() });
}
async function animateExchange(events) {
  for (const ev of events) {
    const a = ev.who, d = ev.target;
    const ranged = dist(a, d) > 1;
    if (ranged) {
      effects.push({ kind: 'shot', x1: a.x, y1: a.y, x2: d.x, y2: d.y, start: performance.now(), dur: 260,
                     color: a.cls === 'mage' || a.cls === 'hexer' ? '#ff9a3c' : '#ffe9a8' });
      await wait(270);
    } else {
      const dx = Math.sign(d.x - a.x) * 0.35, dy = Math.sign(d.y - a.y) * 0.35;
      const lunge = { unit: a, fromX: a.x, fromY: a.y, toX: a.x + dx, toY: a.y + dy, start: performance.now(), dur: 130 };
      anims.push(lunge); await wait(140);
      anims = anims.filter(x => x !== lunge);
    }
    if (ev.hit) {
      d._flashUntil = performance.now() + 220;
      shake = ev.crit ? 7 : 3.5;
      floater(d.x, d.y, (ev.crit ? 'CRIT ' : '') + '-' + ev.dmg, ev.crit ? '#ffd94d' : '#ff6b57', ev.crit);
      ev.crit ? sfx.crit() : sfx.hit();
      log(`${a.name} hits ${d.name} for ${ev.dmg}${ev.crit ? ' (critical!)' : ''}.`);
      if (ev.killed) { floater(d.x, d.y - 0.6, d.name + ' falls!', '#ffd94d', true); log(d.name + ' is defeated.'); }
    } else {
      floater(d.x, d.y, 'MISS', '#cfe3ff');
      sfx.miss();
      log(`${a.name} misses ${d.name}.`);
    }
    await wait(330);
  }
}

// ---------------------------------------------------------------- flow
function select(unit) {
  selected = unit;
  origin = { x: unit.x, y: unit.y };
  movedTiles = 0;
  moveInfo = moveRange(state, unit);
  mode = 'selected';
  cursor = { x: unit.x, y: unit.y };
  sfx.select();
}
function deselect() { selected = null; moveInfo = null; mode = 'idle'; }

async function finishUnit(unit) {
  unit.acted = true;
  deselect();
  if (checkEnd(state)) return endBattle();
  if (phase === 'player' && heroReady().length === 0) await enemyPhase();
}
function endBattle() {
  endResult = checkEnd(state);
  phase = 'over';
  banner = null;
  endResult === 'victory' ? sfx.win() : sfx.lose();
  log(endResult === 'victory' ? 'Victory! The banner still flies.' : 'Defeat. The ford is lost… this time.');
}

async function playerAttack(target) {
  const unit = selected;
  phase = 'anim'; mode = 'idle';
  const events = exchange(state, unit, target, rng);
  await animateExchange(events);
  phase = 'player';
  await finishUnit(unit);
}

async function playerSkillAt(tx, ty) {
  const unit = selected;
  const res = useSkill(state, unit, tx, ty, rng);
  if (!res.ok) { log(res.note); beep(220, 0.1, 'square', 0.04); return; }
  log(res.note);
  if (unit.cls === 'mage') {
    phase = 'anim'; mode = 'idle';
    effects.push({ kind: 'blast', x: tx, y: ty, start: performance.now(), dur: 520 });
    sfx.boom(); shake = 8;
    for (const ev of res.events) {
      ev.target._flashUntil = performance.now() + 260;
      floater(ev.target.x, ev.target.y, '-' + ev.dmg, '#ffb43a', true);
      if (ev.killed) log(ev.target.name + ' is defeated.');
    }
    await wait(560);
    phase = 'player';
    await finishUnit(unit);
  } else if (unit.cls === 'cleric') {
    for (const ev of res.events) floater(ev.target.x, ev.target.y, '+' + ev.heal, '#7fe87f', true);
    sfx.heal();
    await finishUnit(unit);
  } else if (unit.cls === 'archer') {
    mode = 'target'; // deadeye: attack right away
    log('Choose a target for the Deadeye shot.');
  } else { // knight shieldwall
    sfx.heal();
    await finishUnit(unit);
  }
}

async function enemyPhase() {
  phase = 'enemy'; deselect();
  banner = { text: 'ENEMY PHASE', color: '#e84a3c', until: performance.now() + 1100 };
  sfx.turn();
  await wait(1150);
  for (const unit of alive('E')) {
    if (!unit.alive) continue;
    if (checkEnd(state)) break;
    const plan = planEnemy(state, unit);
    if (!plan) continue;
    selected = unit;
    await animateMove(unit, plan.path);
    unit.movedTiles = plan.path.length;
    if (plan.target && plan.target.alive) {
      const events = exchange(state, unit, plan.target, rng);
      await animateExchange(events);
    }
    unit.acted = true;
    await wait(160);
  }
  selected = null;
  if (checkEnd(state)) return endBattle();
  // New player turn: fort healing, shieldwall expires, acted resets.
  state.turn++;
  for (const u of state.units) {
    u.acted = false; u.movedTiles = 0;
    if (u.side === 'P') u.shieldwall = false;
    if (u.alive && state.grid[u.y][u.x] === 'F' && u.hp < u.maxHp) {
      const heal = Math.min(4, u.maxHp - u.hp);
      u.hp += heal;
      floater(u.x, u.y, '+' + heal, '#7fe87f');
    }
  }
  phase = 'player';
  banner = { text: 'TURN ' + state.turn + ' — YOUR MOVE', color: '#ffd94d', until: performance.now() + 1100 };
  sfx.turn();
  log('Turn ' + state.turn + '. ' + heroReady().length + ' heroes ready.');
}

// ---------------------------------------------------------------- input
function tileFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width;
  const my = (e.clientY - r.top) * H / r.height;
  return { mx, my, tx: Math.floor((mx - BX) / TILE), ty: Math.floor((my - BY) / TILE) };
}
canvas.addEventListener('mousemove', e => {
  const { tx, ty } = tileFromEvent(e);
  if (tx >= 0 && ty >= 0 && tx < COLS && ty < ROWS) { hover = { x: tx, y: ty }; cursor = hover; }
});
canvas.addEventListener('click', async e => {
  const { mx, my, tx, ty } = tileFromEvent(e);
  for (const b of buttons) {
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) { b.fn(); return; }
  }
  if (phase !== 'player') return;
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return;
  const clicked = unitAt(state, tx, ty);

  if (mode === 'idle') {
    if (clicked && clicked.side === 'P' && !clicked.acted) select(clicked);
    return;
  }
  if (mode === 'selected') {
    if (clicked === selected) { mode = 'menu'; return; }
    if (clicked && clicked.side === 'P' && !clicked.acted) { select(clicked); return; }
    if (moveInfo.stops.has(key(tx, ty))) {
      const unit = selected;
      const path = pathTo(moveInfo.prev, unit, tx, ty);
      movedTiles = moveInfo.stops.get(key(tx, ty));
      unit.movedTiles = movedTiles;
      phase = 'anim';
      await animateMove(unit, path);
      phase = 'player';
      mode = 'menu';
      return;
    }
    deselect();
    return;
  }
  if (mode === 'target') {
    if (clicked && clicked.side === 'E' &&
        targetsInRange(state, selected).includes(clicked)) {
      await playerAttack(clicked);
    }
    return;
  }
  if (mode === 'skilltarget') {
    await playerSkillAt(tx, ty);
    return;
  }
});
window.addEventListener('keydown', async e => {
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; return; }
  if (phase === 'title' && (k === 'enter' || k === ' ')) { startBattle(); return; }
  if (phase !== 'player') return;
  const move = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
  if (move) {
    cursor = { x: Math.max(0, Math.min(COLS - 1, cursor.x + move[0])),
               y: Math.max(0, Math.min(ROWS - 1, cursor.y + move[1])) };
    hover = cursor;
    e.preventDefault();
  } else if (k === 'enter' || k === ' ') {
    const r = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new MouseEvent('click', {
      clientX: r.left + (BX + cursor.x * TILE + TILE / 2) * r.width / W,
      clientY: r.top + (BY + cursor.y * TILE + TILE / 2) * r.height / H,
    }));
    e.preventDefault();
  } else if (k === 'escape') {
    if (mode === 'menu' && selected && origin) { // undo the move
      selected.x = origin.x; selected.y = origin.y; select(selected);
    } else if (mode === 'target' || mode === 'skilltarget') mode = 'menu';
    else deselect();
  } else if (k === 'e') {
    deselect(); await enemyPhase();
  }
});
function startBattle() {
  phase = 'player';
  banner = { text: 'TURN 1 — YOUR MOVE', color: '#ffd94d', until: performance.now() + 1300 };
  sfx.turn();
}

// ------------------------------------------------------------- painting
function panel(x, y, w, h, fill = 'rgba(24,30,48,0.92)') {
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,110,0.28)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke();
}
function text(str, x, y, size = 15, color = '#e8e2d2', bold = false, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = (bold ? 'bold ' : '') + size + 'px system-ui, sans-serif';
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}
function wrap(str, x, y, maxW, size = 14, color = '#cfc8b4', lh = 19) {
  ctx.font = size + 'px system-ui, sans-serif';
  const words = str.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      text(line.trim(), x, yy, size, color); yy += lh; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) text(line.trim(), x, yy, size, color);
  return yy + lh;
}
function button(x, y, w, h, label, fn, opts = {}) {
  const hot = opts.hot, disabled = opts.disabled;
  ctx.fillStyle = disabled ? 'rgba(70,76,92,0.5)' : hot ? '#b7791f' : 'rgba(52,64,96,0.95)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = hot ? '#ffd94d' : 'rgba(255,200,110,0.4)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 9); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 6, opts.size || 16, disabled ? '#8b93a5' : '#fff7e0', true, 'center');
  if (!disabled) buttons.push({ x, y, w, h, fn });
}

function drawBoard(t) {
  // Frame + coordinates.
  ctx.fillStyle = '#232b42';
  ctx.beginPath(); ctx.roundRect(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,110,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 14); ctx.stroke();
  ctx.save();
  ctx.translate(BX, BY);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    drawTile(ctx, state.grid[y][x], x, y, t);

  // Overlays.
  if (phase === 'player' && selected && mode === 'selected' && moveInfo) {
    for (const k of moveInfo.stops.keys()) {
      const [x, y] = k.split(',').map(Number);
      drawOverlay(ctx, x, y, 'move', t);
    }
    // Red threat preview from the hovered stop tile.
    if (moveInfo.stops.has(key(hover.x, hover.y))) {
      for (const tile of attackTiles(state, selected, hover.x, hover.y)) {
        const foe = unitAt(state, tile.x, tile.y);
        if (!moveInfo.stops.has(key(tile.x, tile.y)) || (foe && foe.side === 'E'))
          drawOverlay(ctx, tile.x, tile.y, 'attack', t);
      }
    }
  }
  if (phase === 'player' && selected && (mode === 'menu' || mode === 'target')) {
    for (const tile of attackTiles(state, selected))
      drawOverlay(ctx, tile.x, tile.y, 'attack', t);
  }
  if (phase === 'player' && selected && mode === 'skilltarget') {
    const r = selected.cls === 'mage' ? 2 : 2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
      if (Math.abs(x - selected.x) + Math.abs(y - selected.y) <= r && !(x === selected.x && y === selected.y))
        drawOverlay(ctx, x, y, 'skill', t);
    if (selected.cls === 'mage') // blast footprint on hover
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = hover.x + dx, y = hover.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) drawOverlay(ctx, x, y, 'attack', t);
      }
  }

  // Units, back row first so front units overlap naturally.
  const sorted = state.units.filter(u => u.alive)
    .sort((a, b) => unitPos(a, t).y - unitPos(b, t).y);
  for (const u of sorted) {
    const p = unitPos(u, t);
    drawUnit(ctx, u, p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, t, {
      selected: u === selected,
      acted: u.side === 'P' && u.acted && phase === 'player',
      flash: p.flash,
    });
    if (u.side === 'P' && !u.acted && phase === 'player' && u !== selected) {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      const bobY = Math.sin(t / 300 + u.id) * 3;
      ctx.moveTo(u.x * TILE + 32, u.y * TILE + 2 + bobY);
      ctx.lineTo(u.x * TILE + 26, u.y * TILE - 6 + bobY);
      ctx.lineTo(u.x * TILE + 38, u.y * TILE - 6 + bobY);
      ctx.closePath(); ctx.fill();
    }
  }

  // Effects.
  effects = effects.filter(fx => t - fx.start < fx.dur);
  for (const fx of effects) {
    const k = (t - fx.start) / fx.dur;
    if (fx.kind === 'shot') {
      const x = (fx.x1 + (fx.x2 - fx.x1) * k) * TILE + 32;
      const y = (fx.y1 + (fx.y2 - fx.y1) * k) * TILE + 20 - Math.sin(k * Math.PI) * 26;
      ctx.fillStyle = fx.color;
      ctx.shadowColor = fx.color; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(x, y, 6, 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    } else if (fx.kind === 'blast') {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = (fx.x + dx) * TILE + 32, cy = (fx.y + dy) * TILE + 32;
        const r = 12 + k * 30;
        const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
        g.addColorStop(0, `rgba(255,240,190,${0.95 * (1 - k)})`);
        g.addColorStop(0.5, `rgba(255,140,50,${0.8 * (1 - k)})`);
        g.addColorStop(1, 'rgba(200,60,30,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      }
    }
  }

  if (phase === 'player') drawOverlay(ctx, cursor.x, cursor.y, 'cursor', t);

  // Floating combat text.
  floaters = floaters.filter(f => t - f.start < 1150);
  for (const f of floaters) {
    const k = (t - f.start) / 1150;
    ctx.globalAlpha = 1 - k * k;
    ctx.font = 'bold ' + (f.big ? 27 : 21) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,16,8,0.85)';
    const fx = f.x * TILE + 32, fy = f.y * TILE + 6 - k * 42;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawPanel(t) {
  panel(PX, BY - 10, PW, ROWS * TILE + 20);
  let y = BY + 22;
  text(state.title, PX + 20, y, 21, '#ffd94d', true); y += 26;
  const phaseLabel = phase === 'enemy' ? 'ENEMY PHASE' : phase === 'over' ? 'BATTLE OVER'
    : 'TURN ' + state.turn + ' · YOUR PHASE';
  text(phaseLabel, PX + 20, y, 15, phase === 'enemy' ? '#ff8a7a' : '#9fd49a', true);
  text('Heroes ' + alive('P').length + '/5 · Foes ' + alive('E').length,
       PX + PW - 20, y, 15, '#cfc8b4', false, 'right');
  y += 10;
  y = wrap(state.objective, PX + 20, y + 14, PW - 40, 13.5, '#b9b29c', 18) + 4;

  // Turn order strip.
  text('TURN ORDER', PX + 20, y + 6, 11.5, '#8b93a5', true); y += 14;
  const order = turnOrder(state);
  order.forEach((u, i) => {
    const cx = PX + 34 + i * 34;
    ctx.fillStyle = u.side === 'P' ? 'rgba(46,111,216,0.35)' : 'rgba(192,58,48,0.35)';
    if (u === selected) { ctx.fillStyle = 'rgba(255,217,77,0.5)'; }
    ctx.beginPath(); ctx.roundRect(cx - 15, y, 30, 34, 7); ctx.fill();
    ctx.save();
    ctx.translate(cx, y + 20); ctx.scale(0.42, 0.42); ctx.translate(-cx, -(y + 20));
    drawUnit(ctx, u, cx, y + 20, t, { acted: u.acted && u.side === 'P' });
    ctx.restore();
  });
  y += 48;

  // Focus card: selected unit, else hovered unit, else terrain help.
  const focus = selected || unitAt(state, hover.x, hover.y);
  panel(PX + 14, y, PW - 28, 196, 'rgba(16,21,36,0.85)');
  if (focus) {
    const c = CLASSES[focus.cls];
    ctx.save();
    ctx.translate(PX + 62, y + 74); ctx.scale(1.25, 1.25); ctx.translate(-(PX + 62), -(y + 74));
    drawUnit(ctx, focus, PX + 62, y + 74, t, {});
    ctx.restore();
    text(focus.name + ' — ' + c.name, PX + 118, y + 36, 20,
         focus.side === 'P' ? '#a9c8ff' : '#ffb0a4', true);
    text('HP ' + focus.hp + '/' + focus.maxHp + '   ATK ' + focus.atk + '   DEF ' + focus.def,
         PX + 118, y + 62, 15.5, '#e8e2d2', true);
    text('SPD ' + focus.spd + '   MOV ' + focus.mov + '   Range ' +
         (focus.range[0] === focus.range[1] ? focus.range[0] : focus.range[0] + '–' + focus.range[1]) +
         '   Crit ' + focus.crit + '%', PX + 118, y + 84, 14.5, '#cfc8b4');
    const terr = terrainAt(state, focus.x, focus.y);
    text('On ' + terr.name + (terr.def ? ' (+' + terr.def + ' DEF)' : ''), PX + 118, y + 106, 14, '#9fd49a');
    let yy = wrap(c.blurb, PX + 20, y + 138, PW - 40, 13.5, '#b9b29c', 17);
    if (c.skill !== '—')
      wrap('★ ' + c.skill + ': ' + c.skillText, PX + 20, yy + 2, PW - 40, 13.5, '#ffd94d', 17);
  } else {
    const terr = TERRAIN[state.grid[hover.y][hover.x]];
    text(terr.name, PX + 20, y + 38, 20, '#ffd94d', true);
    wrap(terr.blurb, PX + 20, y + 66, PW - 40, 14.5, '#cfc8b4', 20);
    wrap('Click a hero (gold arrow) to move. Blue = move, red = attack reach. ' +
         'Forest, hills and forts protect whoever stands on them.',
         PX + 20, y + 118, PW - 40, 14, '#b9b29c', 19);
  }
  y += 210;

  // Forecast / action area.
  const hovered = unitAt(state, hover.x, hover.y);
  if (phase === 'player' && selected && mode === 'target' && hovered && hovered.side === 'E' &&
      targetsInRange(state, selected).includes(hovered)) {
    const f = forecast(state, selected, hovered);
    panel(PX + 14, y, PW - 28, 92, 'rgba(60,26,22,0.9)');
    text('⚔ ' + selected.name + ' → ' + hovered.name, PX + 28, y + 30, 17, '#ffd94d', true);
    text('Damage ' + f.mine.dmg + ' · Hit ' + f.mine.hit + '% · Crit ' + f.mine.crit + '%',
         PX + 28, y + 56, 15.5, '#fff');
    text(f.counter
      ? 'Counter: ' + f.counter.dmg + ' dmg · ' + f.counter.hit + '% hit'
      : 'No counterattack.', PX + 28, y + 79, 14.5, '#ffb0a4');
    y += 104;
  } else if (phase === 'player' && selected && mode === 'menu') {
    const targets = targetsInRange(state, selected);
    const c = CLASSES[selected.cls];
    button(PX + 14, y, 128, 46, '⚔ Attack', () => { mode = 'target'; },
           { hot: targets.length > 0, disabled: targets.length === 0 });
    button(PX + 152, y, 138, 46, '★ ' + c.skill, async () => {
      if (selected.cls === 'mage' || selected.cls === 'cleric') mode = 'skilltarget';
      else await playerSkillAt(selected.x, selected.y);
    }, { disabled: c.skill === '—' || selected.cls === 'rider' });
    button(PX + 300, y, 122, 46, 'Wait', async () => { await finishUnit(selected); });
    y += 58;
    button(PX + 14, y, 200, 38, '↩ Undo move', () => {
      selected.x = origin.x; selected.y = origin.y; select(selected);
    }, { size: 14 });
    text(targets.length ? targets.length + ' foe(s) in range' : 'No foe in range',
         PX + PW - 20, y + 25, 14, '#cfc8b4', false, 'right');
    y += 50;
  } else if (phase === 'player' && mode === 'target') {
    text('Click a red foe to attack. Esc to go back.', PX + 20, y + 24, 15, '#ffb0a4', true);
    y += 40;
  } else if (phase === 'player' && mode === 'skilltarget') {
    text(selected.cls === 'mage' ? 'Click a tile: Emberfall blasts 3×3 (allies too!).'
                                 : 'Click a wounded ally to Mend +12.',
         PX + 20, y + 24, 15, '#ffd94d', true);
    y += 40;
  } else if (phase === 'player' && mode === 'selected') {
    text('Blue tiles: move. Hover shows red attack reach.', PX + 20, y + 24, 15, '#a9c8ff', true);
    y += 40;
  }

  // Log.
  const logY = BY + ROWS * TILE - 96;
  panel(PX + 14, logY, PW - 28, 84, 'rgba(16,21,36,0.7)');
  logLines.slice(-4).forEach((line, i) =>
    text(line.length > 58 ? line.slice(0, 57) + '…' : line, PX + 26, logY + 24 + i * 18, 13, '#b9b29c'));
}

function drawTopBar() {
  ctx.fillStyle = 'rgba(18,23,38,0.95)';
  ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 30px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('⚑ EMBER BANNER', 24, 46);
  text('turn-based tactics · two chapters · offline', 330, 46, 15, '#8b93a5');
  buttons = buttons.filter(b => b.top);
  const mk = (x, w, label, fn) => { button(x, 14, w, 44, label, fn, { size: 15 }); buttons[buttons.length - 1].top = true; };
  if (phase === 'player')
    mk(880, 150, 'End Turn ⏭', async () => { deselect(); await enemyPhase(); });
  mk(1044, 104, muted ? '🔇 Muted' : '🔊 Sound', () => { muted = !muted; });
  mk(1158, 100, '↻ Restart', () => { loadChapter(chapter); phase = 'player'; banner = null; });
}

function drawBanner(t) {
  if (!banner || t > banner.until) return;
  const k = Math.min(1, (banner.until - t) / 300);
  ctx.globalAlpha = Math.min(1, k + 0.2);
  ctx.fillStyle = 'rgba(13,16,25,0.78)';
  ctx.fillRect(0, H / 2 - 52, W, 104);
  ctx.fillStyle = banner.color;
  ctx.font = 'bold 52px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(banner.text, W / 2, H / 2 + 18);
  ctx.globalAlpha = 1;
}

function drawTitle(t) {
  ctx.fillStyle = 'rgba(10,13,22,0.88)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 92px Georgia, serif';
  ctx.fillText('EMBER BANNER', W / 2, 190);
  text('A turn-based tactics game in two chapters', W / 2, 232, 24, '#e8e2d2', false, 'center');
  text('Five heroes. One bridge. Varg the Warlord holds the far bank — take it back.',
       W / 2, 268, 19, '#b9b29c', false, 'center');
  // Hero lineup.
  const heroes = state.units.filter(u => u.side === 'P');
  heroes.forEach((u, i) => {
    const cx = W / 2 + (i - 2) * 150;
    ctx.save();
    ctx.translate(cx, 392); ctx.scale(1.7, 1.7); ctx.translate(-cx, -392);
    drawUnit(ctx, u, cx, 392, t, {});
    ctx.restore();
    text(u.name, cx, 478, 18, '#a9c8ff', true, 'center');
    text(CLASSES[u.cls].name + ' · ★' + CLASSES[u.cls].skill, cx, 502, 14, '#cfc8b4', false, 'center');
  });
  button(W / 2 - 170, 540, 340, 64, '⚑  BEGIN THE BATTLE', startBattle, { hot: true, size: 21 });
  text('Click a hero → blue tiles move, red tiles attack · forecast before you commit',
       W / 2, 648, 16.5, '#e8e2d2', false, 'center');
  text('Forest +2 DEF · Fort heals · Archer range 2–3 · Mage Emberfall blasts 3×3 · Keys: arrows, Enter, E, Esc, M',
       W / 2, 678, 15, '#8b93a5', false, 'center');
}

function drawOver(t) {
  ctx.fillStyle = 'rgba(10,13,22,0.74)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  const win = endResult === 'victory';
  ctx.fillStyle = win ? '#ffd94d' : '#ff8a7a';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText(win ? 'VICTORY' : 'DEFEAT', W / 2, 270);
  text(win
    ? (chapter === 0 ? 'The ford is yours. But Varg crawls back to his keep…' : 'The keep is silent. The Ember Banner flies.')
    : 'The banner falls at the ford. Study the terrain and try again.',
    W / 2, 322, 21, '#e8e2d2', false, 'center');
  text('Finished on turn ' + state.turn + ' · Heroes standing: ' + alive('P').length + '/5',
       W / 2, 360, 18, '#b9b29c', false, 'center');
  const survivors = alive('P');
  survivors.forEach((u, i) => {
    const cx = W / 2 + (i - (survivors.length - 1) / 2) * 140;
    ctx.save();
    ctx.translate(cx, 470); ctx.scale(1.6, 1.6); ctx.translate(-cx, -470);
    drawUnit(ctx, u, cx, 470, t, {});
    ctx.restore();
    text(u.name + ' ' + u.hp + 'HP', cx, 548, 16, '#a9c8ff', true, 'center');
  });
  if (win && chapter === 0) {
    button(W / 2 - 330, 596, 320, 60, 'Chapter II — The Keep →', () => {
      loadChapter(1); phase = 'player';
      banner = { text: 'CHAPTER II', color: '#ffd94d', until: performance.now() + 1300 };
    }, { hot: true, size: 19 });
    button(W / 2 + 10, 596, 320, 60, '↻ Replay Chapter I', () => { loadChapter(0); phase = 'player'; }, { size: 19 });
  } else {
    button(W / 2 - 170, 596, 340, 60, win ? '↻ Play Again' : '↻ Try Again', () => {
      loadChapter(win ? 0 : chapter); phase = 'player';
    }, { hot: true, size: 20 });
  }
}

function frame(t) {
  buttons = [];
  // Backdrop.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c2438'); g.addColorStop(1, '#12172a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  if (shake > 0.2) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.82;
  }
  drawBoard(t);
  drawPanel(t);
  ctx.restore();
  drawTopBar();
  // Bottom help strip.
  text('Mouse: click hero → move → Attack / Skill / Wait · Arrows+Enter also work · E end turn · Esc cancel · M mute',
       24, H - 22, 14.5, '#8b93a5');
  text('Original game, art and sound — no assets, no network.', W - 24, H - 22, 14.5, '#8b93a5', false, 'right');
  if (phase === 'title') drawTitle(t);
  if (phase === 'over') drawOver(t);
  drawBanner(t);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------- screenshot scenes
// Deterministic staged states so screenshots are real renders of the game.
if (shot === 'cover') {
  phase = 'title';
} else if (shot === 'battle') {
  phase = 'player';
  const sella = state.units.find(u => u.name === 'Sella');
  sella.x = 6; sella.y = 4;
  select(sella);
  hover = { x: 8, y: 4 }; cursor = hover;
  log('Sella the Rider eyes the bridge — Charge needs 4+ tiles.');
} else if (shot === 'attack') {
  phase = 'player';
  state.turn = 3;
  const isolde = state.units.find(u => u.name === 'Isolde');
  const ogma = state.units.find(u => u.name === 'Ogma');
  isolde.x = 7; isolde.y = 4; ogma.hp = 19;
  state.units.find(u => u.name === 'Bram').hp = 22;
  select(isolde);
  mode = 'skilltarget';
  hover = { x: 9, y: 4 }; cursor = hover;
  log('Isolde channels Emberfall over the bridgehead.');
} else if (shot === 'boss') {
  loadChapter(1, true);
  phase = 'player';
  state.turn = 6;
  const set = (name, x, y, hp) => { const u = state.units.find(u => u.name === name); u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
  set('Bram', 5, 4, 18); set('Sella', 3, 4, 24); set('Wren', 4, 6, 13);
  set('Isolde', 6, 5, 17); set('Maren', 5, 6, 20);
  set('Varg', 6, 4, 27); set('Ogma', 4, 3, 21); set('Hald', 7, 3, 34);
  const bram = state.units.find(u => u.name === 'Bram');
  select(bram);
  mode = 'target';
  hover = { x: 6, y: 4 }; cursor = hover;
  log('Bram faces Varg in the keep yard. Forecast looks grim.');
}
requestAnimationFrame(frame);
