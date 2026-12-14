// Ember Banner — art: every pixel is drawn with canvas paths at runtime.
// No image assets. Terrain tiles get hand-placed detail (trees, waves,
// crags, fort walls) from a per-tile hash so the map looks painted but
// never changes between frames. Units are little banner-knights: a
// coloured tabard, a class silhouette (shield, lance, bow, staff, mace),
// a face, and a team pennant.

export const TILE = 64;

const hash = (x, y, n) => {
  let h = (x * 374761393 + y * 668265263 + n * 974634211) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
};

const GRASS = ['#7fae56', '#86b45c', '#79a652', '#8db964'];
const TEAM = {
  P: { main: '#2e6fd8', dark: '#1d4b96', light: '#7fb0f2', pennant: '#ffb43a' },
  E: { main: '#c03a30', dark: '#7e211b', light: '#e87a6d', pennant: '#2b2b33' },
};
const SKIN = ['#f2c79b', '#e0a878', '#c98a5e', '#f6d7b8'];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function tree(ctx, cx, cy, s, tone) {
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(cx - 2 * s, cy + 6 * s, 4 * s, 8 * s);
  const greens = ['#2f6b35', '#38793e', '#2a5f30'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[(i + tone) % 3];
    ctx.beginPath();
    ctx.moveTo(cx, cy - (20 - i * 6) * s);
    ctx.lineTo(cx - (13 - i * 3) * s, cy + (8 - i * 5) * s);
    ctx.lineTo(cx + (13 - i * 3) * s, cy + (8 - i * 5) * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,220,0.25)';
  ctx.beginPath(); ctx.arc(cx - 4 * s, cy - 10 * s, 3 * s, 0, 7); ctx.fill();
}

export function drawTile(ctx, ch, x, y, t) {
  const px = x * TILE, py = y * TILE;
  const v = hash(x, y, 1);
  // Base grass with a soft checker and speckle.
  ctx.fillStyle = GRASS[Math.floor(v * 4)];
  ctx.fillRect(px, py, TILE, TILE);
  if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,240,0.05)'; ctx.fillRect(px, py, TILE, TILE); }
  ctx.fillStyle = 'rgba(60,90,40,0.35)';
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + hash(x, y, 10 + i) * 52, gy = py + 8 + hash(x, y, 20 + i) * 48;
    ctx.fillRect(gx, gy, 2, 5); ctx.fillRect(gx + 3, gy + 2, 2, 4);
  }
  if (hash(x, y, 30) > 0.82) { // wildflowers
    ctx.fillStyle = ['#ffd94d', '#ff9ecb', '#ffffff'][Math.floor(hash(x, y, 31) * 3)];
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 10 + hash(x, y, 32 + i) * 44, py + 10 + hash(x, y, 36 + i) * 44, 2.4, 0, 7);
      ctx.fill();
    }
  }

  if (ch === 'r') { // road: worn sandy tile
    ctx.fillStyle = '#c9a86a'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(255,240,200,0.25)'; ctx.fillRect(px, py, TILE, 6);
    ctx.fillStyle = 'rgba(120,90,50,0.55)';
    for (let i = 0; i < 8; i++) ctx.fillRect(px + hash(x, y, 40 + i) * 54, py + 6 + hash(x, y, 46 + i) * 50, 6, 3);
    ctx.strokeStyle = 'rgba(110,80,45,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px, py + 20); ctx.lineTo(px + TILE, py + 20);
    ctx.moveTo(px, py + 44); ctx.lineTo(px + TILE, py + 44); ctx.stroke();
  }
  if (ch === 'b') { // bridge over the river
    const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    grad.addColorStop(0, '#3d7fc4'); grad.addColorStop(1, '#2b5f9e');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#a4744a'; ctx.fillRect(px, py + 12, TILE, TILE - 24);
    ctx.fillStyle = 'rgba(70,45,25,0.7)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + i * 16 + 7, py + 12, 2, TILE - 24);
    ctx.fillStyle = '#7c5433';
    ctx.fillRect(px, py + 8, TILE, 6); ctx.fillRect(px, py + TILE - 14, TILE, 6);
    ctx.fillStyle = '#5d3d26';
    for (const rx of [4, 30, 56]) { ctx.fillRect(px + rx, py + 4, 5, 12); ctx.fillRect(px + rx, py + TILE - 16, 5, 12); }
  }
  if (ch === 'w') { // river
    const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    grad.addColorStop(0, '#3d7fc4'); grad.addColorStop(1, '#2b5f9e');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(200,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(t / 700 + x + i) * 2;
      ctx.beginPath();
      for (let s = 0; s <= 4; s++) {
        const wx = px + 6 + s * 13;
        const yy = wy + Math.sin(s * 1.7 + t / 500 + y) * 2.5;
        s === 0 ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(px, py, 3, TILE);
  }
  if (ch === 'f') {
    tree(ctx, px + 18, py + 30, 1.05, x % 3);
    tree(ctx, px + 44, py + 24, 0.9, y % 3);
    tree(ctx, px + 32, py + 44, 1.15, (x + y) % 3);
  }
  if (ch === 'h' || ch === 'm') {
    const big = ch === 'm';
    const peaks = big ? [[32, 8, 30], [14, 22, 20], [50, 22, 20]] : [[32, 18, 24], [16, 30, 15]];
    for (const [cx, top, half] of peaks) {
      ctx.fillStyle = big ? '#6d6a78' : '#8a9a5b';
      ctx.beginPath();
      ctx.moveTo(px + cx, py + top);
      ctx.lineTo(px + cx - half, py + 56);
      ctx.lineTo(px + cx + half, py + 56);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = big ? '#8b8898' : '#a3b46e';
      ctx.beginPath();
      ctx.moveTo(px + cx, py + top);
      ctx.lineTo(px + cx, py + 56);
      ctx.lineTo(px + cx + half, py + 56);
      ctx.closePath(); ctx.fill();
      if (big) {
        ctx.fillStyle = '#f4f6fb';
        ctx.beginPath();
        ctx.moveTo(px + cx, py + top);
        ctx.lineTo(px + cx - 8, py + top + 13);
        ctx.lineTo(px + cx - 2, py + top + 9);
        ctx.lineTo(px + cx + 3, py + top + 14);
        ctx.lineTo(px + cx + 8, py + top + 13);
        ctx.closePath(); ctx.fill();
      }
    }
  }
  if (ch === 'F') { // fort: stone keep with battlements and a banner
    ctx.fillStyle = '#9aa0ab'; rr(ctx, px + 8, py + 16, 48, 42, 4); ctx.fill();
    ctx.fillStyle = '#7e8592'; rr(ctx, px + 8, py + 42, 48, 16, 4); ctx.fill();
    ctx.fillStyle = '#aeb4bf';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + i * 12, py + 8, 8, 10);
    ctx.strokeStyle = 'rgba(70,76,88,0.6)'; ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 10, py + 28 + i * 10); ctx.lineTo(px + 54, py + 28 + i * 10); ctx.stroke();
    }
    ctx.fillStyle = '#4a4038';
    rr(ctx, px + 26, py + 38, 12, 20, 5); ctx.fill();
    ctx.fillStyle = '#5d4a33'; ctx.fillRect(px + 30, py - 2, 3, 16);
    ctx.fillStyle = '#c03a30';
    ctx.beginPath();
    ctx.moveTo(px + 33, py - 2); ctx.lineTo(px + 48, py + 3); ctx.lineTo(px + 33, py + 9);
    ctx.closePath(); ctx.fill();
  }
  // Tile edge, faint.
  ctx.strokeStyle = 'rgba(40,60,30,0.18)'; ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

export function drawOverlay(ctx, x, y, kind, t) {
  const px = x * TILE, py = y * TILE;
  const pulse = 0.5 + 0.5 * Math.sin(t / 260);
  if (kind === 'move') {
    ctx.fillStyle = `rgba(45,110,240,${0.48 + pulse * 0.14})`;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(180,215,255,0.9)'; ctx.lineWidth = 2;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
  } else if (kind === 'attack') {
    ctx.fillStyle = `rgba(240,55,40,${0.50 + pulse * 0.16})`;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,170,0.95)'; ctx.lineWidth = 2;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
  } else if (kind === 'skill') {
    ctx.fillStyle = `rgba(255,180,60,${0.34 + pulse * 0.14})`;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,230,170,0.95)'; ctx.lineWidth = 2;
    rr(ctx, px + 3, py + 3, TILE - 6, TILE - 6, 8); ctx.stroke();
  } else if (kind === 'cursor') {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    const c = 13, o = 4;
    for (const [cx, cy, sx, sy] of [[px + o, py + o, 1, 1], [px + TILE - o, py + o, -1, 1],
                                    [px + o, py + TILE - o, 1, -1], [px + TILE - o, py + TILE - o, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * c);
      ctx.stroke();
    }
  }
}

// One unit, centred on (cx, cy) with feet at cy+24. `opts`: selected,
// acted (greyed), flash (hit), bob phase.
export function drawUnit(ctx, unit, cx, cy, t, opts = {}) {
  const team = TEAM[unit.side];
  const bob = opts.acted ? 0 : Math.sin(t / 420 + unit.id * 1.7) * 1.6;
  const y = cy + bob;
  ctx.save();
  if (opts.acted) ctx.globalAlpha = 0.55;

  // Ground shadow + selection ring.
  ctx.fillStyle = 'rgba(30,40,20,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 25, 17, 6, 0, 0, 7); ctx.fill();
  if (opts.selected) {
    ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 25, 21, 8, 0, 0, 7); ctx.stroke();
  }
  if (unit.shieldwall) {
    ctx.strokeStyle = 'rgba(150,210,255,0.85)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, y + 2, 27, Math.PI * 0.9, Math.PI * 2.1); ctx.stroke();
  }

  const skin = SKIN[unit.id % SKIN.length];
  const flash = opts.flash > 0;

  // Mount for the rider.
  if (unit.cls === 'rider') {
    ctx.fillStyle = flash ? '#fff' : '#8a5a3b';
    rr(ctx, cx - 22, y + 8, 40, 15, 7); ctx.fill();               // body
    ctx.beginPath();                                              // neck+head
    ctx.moveTo(cx + 12, y + 12); ctx.lineTo(cx + 24, y - 4);
    ctx.lineTo(cx + 30, y - 2); ctx.lineTo(cx + 20, y + 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d3d26';
    for (const lx of [-18, -8, 8, 16]) ctx.fillRect(cx + lx, y + 20, 5, 9);
    ctx.fillRect(cx - 26, y + 6, 5, 16);                          // tail
    ctx.fillStyle = team.main;
    rr(ctx, cx - 10, y + 6, 20, 10, 3); ctx.fill();               // saddle cloth
  }

  const lift = unit.cls === 'rider' ? -12 : 0;
  const by = y + lift;

  // Cloak behind.
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.moveTo(cx - 11, by - 8); ctx.lineTo(cx + 11, by - 8);
  ctx.lineTo(cx + 15, by + 24); ctx.lineTo(cx - 15, by + 24);
  ctx.closePath(); ctx.fill();

  // Legs / robe.
  if (unit.cls === 'mage' || unit.cls === 'cleric' || unit.cls === 'hexer') {
    ctx.fillStyle = flash ? '#fff' : team.main;
    ctx.beginPath();
    ctx.moveTo(cx - 8, by - 4); ctx.lineTo(cx + 8, by - 4);
    ctx.lineTo(cx + 14, by + 24); ctx.lineTo(cx - 14, by + 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(cx - 2, by - 2, 4, 24);
  } else {
    ctx.fillStyle = flash ? '#fff' : '#4c4f57';
    ctx.fillRect(cx - 9, by + 8, 7, 15);
    ctx.fillRect(cx + 2, by + 8, 7, 15);
    ctx.fillStyle = '#33363d';
    ctx.fillRect(cx - 10, by + 21, 9, 4);
    ctx.fillRect(cx + 1, by + 21, 9, 4);
    // Tabard torso.
    ctx.fillStyle = flash ? '#fff' : team.main;
    rr(ctx, cx - 11, by - 10, 22, 21, 5); ctx.fill();
    ctx.fillStyle = team.light;
    ctx.fillRect(cx - 2, by - 10, 4, 21);
    // Belt.
    ctx.fillStyle = '#5d4a33'; ctx.fillRect(cx - 11, by + 6, 22, 4);
    ctx.fillStyle = '#ffd94d'; ctx.fillRect(cx - 3, by + 6, 6, 4);
  }
  if (unit.cls === 'brute' || unit.cls === 'warlord') {
    ctx.fillStyle = flash ? '#fff' : '#6d6a78';                   // pauldrons
    ctx.beginPath(); ctx.arc(cx - 13, by - 8, 7, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 13, by - 8, 7, 0, 7); ctx.fill();
  }

  // Head.
  ctx.fillStyle = flash ? '#fff' : skin;
  ctx.beginPath(); ctx.arc(cx, by - 18, 9, 0, 7); ctx.fill();
  ctx.fillStyle = '#2b2b33';
  ctx.beginPath(); ctx.arc(cx - 3.2, by - 18, 1.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.2, by - 18, 1.4, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(90,50,30,0.8)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(cx, by - 14.5, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

  // Headgear per class.
  ctx.fillStyle = flash ? '#fff' : team.dark;
  if (unit.cls === 'knight' || unit.cls === 'warlord') {
    ctx.beginPath(); ctx.arc(cx, by - 19, 10, Math.PI, 0); ctx.fill();
    ctx.fillRect(cx - 10, by - 20, 20, 3);
    ctx.fillStyle = team.pennant;
    ctx.beginPath(); // plume
    ctx.moveTo(cx, by - 29); ctx.quadraticCurveTo(cx + 12, by - 30, cx + 13, by - 20);
    ctx.quadraticCurveTo(cx + 6, by - 24, cx, by - 24);
    ctx.closePath(); ctx.fill();
    if (unit.cls === 'warlord') { // horns
      ctx.strokeStyle = '#e8dcc3'; ctx.lineWidth = 3.5;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx + s * 9, by - 24);
        ctx.quadraticCurveTo(cx + s * 17, by - 30, cx + s * 16, by - 38);
        ctx.stroke();
      }
    }
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    ctx.beginPath(); // pointed hat
    ctx.moveTo(cx - 11, by - 23); ctx.lineTo(cx + 11, by - 23);
    ctx.lineTo(cx + 3, by - 44); ctx.closePath(); ctx.fill();
    ctx.fillStyle = team.pennant; ctx.fillRect(cx - 11, by - 25, 22, 3);
  } else if (unit.cls === 'cleric') {
    ctx.beginPath(); ctx.arc(cx, by - 19, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = '#fff7e0'; ctx.fillRect(cx - 10, by - 24, 20, 4);
  } else if (unit.cls === 'archer' || unit.cls === 'raider') {
    ctx.beginPath(); ctx.arc(cx, by - 20, 9.5, Math.PI, 0); ctx.fill(); // hood
    ctx.beginPath();
    ctx.moveTo(cx - 9, by - 20); ctx.lineTo(cx - 13, by - 6); ctx.lineTo(cx - 5, by - 8);
    ctx.closePath(); ctx.fill();
  } else { // rider / brute: circlet or bare with headband
    ctx.fillStyle = team.pennant; ctx.fillRect(cx - 9, by - 25, 18, 4);
  }

  // Weapons.
  ctx.strokeStyle = '#8a8f99'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  const wx = cx + 14, wy = by + 2;
  if (unit.cls === 'knight' || unit.cls === 'warlord' || unit.cls === 'raider') {
    ctx.beginPath(); ctx.moveTo(wx, wy + 8); ctx.lineTo(wx + 7, wy - 16); ctx.stroke();
    ctx.strokeStyle = '#5d4a33'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(wx - 3, wy + 3); ctx.lineTo(wx + 5, wy + 8); ctx.stroke();
    if (unit.cls !== 'raider') { // shield
      ctx.fillStyle = flash ? '#fff' : team.main;
      ctx.beginPath();
      ctx.moveTo(cx - 20, by - 8); ctx.lineTo(cx - 8, by - 8);
      ctx.lineTo(cx - 8, by + 8); ctx.quadraticCurveTo(cx - 14, by + 16, cx - 20, by + 8);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(cx - 14, by, 3, 0, 7); ctx.fill();
    }
  } else if (unit.cls === 'rider') {
    ctx.strokeStyle = '#7c5433'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 6, by + 10); ctx.lineTo(cx + 30, by - 14); ctx.stroke();
    ctx.fillStyle = '#cfd6e2';
    ctx.beginPath();
    ctx.moveTo(cx + 30, by - 14); ctx.lineTo(cx + 36, by - 20); ctx.lineTo(cx + 33, by - 11);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = team.pennant; // lance pennant
    ctx.beginPath();
    ctx.moveTo(cx + 27, by - 11); ctx.lineTo(cx + 16, by - 6); ctx.lineTo(cx + 25, by - 4);
    ctx.closePath(); ctx.fill();
  } else if (unit.cls === 'archer') {
    ctx.strokeStyle = '#7c5433'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx + 15, by - 2, 15, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.2;
    const a = Math.PI * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx + 15 + 15 * Math.cos(a), by - 2 - 15 * Math.sin(a));
    ctx.lineTo(cx + 15 + 15 * Math.cos(a), by - 2 + 15 * Math.sin(a));
    ctx.stroke();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer' || unit.cls === 'cleric') {
    ctx.strokeStyle = '#7c5433'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(wx, by + 20); ctx.lineTo(wx + 2, by - 22); ctx.stroke();
    const orb = unit.cls === 'cleric' ? '#ffe9a8' : unit.cls === 'mage' ? '#ff9a3c' : '#b07fe8';
    const glow = ctx.createRadialGradient(wx + 2, by - 26, 1, wx + 2, by - 26, 13);
    glow.addColorStop(0, orb); glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(wx + 2, by - 26, 13, 0, 7); ctx.fill();
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(wx + 2, by - 26, 5, 0, 7); ctx.fill();
  } else if (unit.cls === 'brute') {
    ctx.strokeStyle = '#7c5433'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(wx, wy + 10); ctx.lineTo(wx + 8, wy - 10); ctx.stroke();
    ctx.fillStyle = '#6d6a78';
    ctx.beginPath(); ctx.arc(wx + 10, wy - 14, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#8b8898';
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(wx + 10 + Math.cos(a) * 8, wy - 14 + Math.sin(a) * 8, 2.2, 0, 7);
      ctx.fill();
    }
  }

  ctx.restore();

  // HP bar (never greyed).
  const bw = 40, bx = cx - bw / 2, byy = cy + 29;
  ctx.fillStyle = 'rgba(20,24,18,0.75)';
  rr(ctx, bx - 1.5, byy - 1.5, bw + 3, 8, 3); ctx.fill();
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#57c84d' : frac > 0.25 ? '#ffb43a' : '#e84a3c';
  if (frac > 0) { rr(ctx, bx, byy, bw * frac, 5, 2.5); ctx.fill(); }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(unit.hp), cx, byy - 4);
}
