// Canvas rendering: terrain, range overlays, units and battle effects.
import { BOARD_H, BOARD_W, COLS, PALETTE, ROWS, TILE, tileKey } from './config.js';
import { terrainCharAt } from './terrain.js';

function seededJitter(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177) >>> 0;
  return ((h ^ (h >> 16)) % 1000) / 1000;
}

function drawPlains(ctx, x, y, px, py, base) {
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = 'rgba(90,120,50,0.35)';
  for (let i = 0; i < 5; i++) {
    const gx = px + 6 + seededJitter(x, y, i) * (TILE - 12);
    const gy = py + 8 + seededJitter(y, x, i + 9) * (TILE - 16);
    ctx.fillRect(gx, gy, 2, 6);
    ctx.fillRect(gx + 3, gy + 2, 2, 4);
  }
}

function drawTree(ctx, cx, cy, scale) {
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(cx - 2 * scale, cy + 6 * scale, 4 * scale, 8 * scale);
  const greens = ['#2e6b34', '#3c8342', '#4c9a4e'];
  greens.forEach((green, i) => {
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(cx, cy - (20 - i * 6) * scale);
    ctx.lineTo(cx - (15 - i * 3) * scale, cy + (10 - i * 5) * scale);
    ctx.lineTo(cx + (15 - i * 3) * scale, cy + (10 - i * 5) * scale);
    ctx.closePath();
    ctx.fill();
  });
}

function drawHouse(ctx, cx, cy, scale, roof) {
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(cx - 14 * scale, cy - 2 * scale, 28 * scale, 18 * scale);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(cx - 17 * scale, cy - 2 * scale);
  ctx.lineTo(cx, cy - 18 * scale);
  ctx.lineTo(cx + 17 * scale, cy - 2 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(cx - 4 * scale, cy + 4 * scale, 8 * scale, 12 * scale);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(cx + 7 * scale, cy + 3 * scale, 5 * scale, 5 * scale);
}

function drawTerrainTile(ctx, battle, x, y, time) {
  const px = x * TILE;
  const py = y * TILE;
  const ch = terrainCharAt(battle.map, x, y);
  const checker = (x + y) % 2 === 0;
  if (ch === '~') {
    ctx.fillStyle = checker ? '#2e6fa8' : '#3378b5';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(200,235,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(time / 600 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 22, wy - 5, px + 34, wy);
      ctx.quadraticCurveTo(px + 46, wy + 5, px + 56, wy);
      ctx.stroke();
    }
    return;
  }
  if (ch === '=') {
    ctx.fillStyle = '#2e6fa8';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#9a6b3f';
    ctx.fillRect(px, py + 10, TILE, TILE - 20);
    ctx.fillStyle = '#7d552f';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 4 + i * 13, py + 10, 3, TILE - 20);
    ctx.fillStyle = '#5f4023';
    ctx.fillRect(px, py + 8, TILE, 4);
    ctx.fillRect(px, py + TILE - 12, TILE, 4);
    return;
  }
  drawPlains(ctx, x, y, px, py, checker ? '#82b758' : '#79ad50');
  if (ch === 'R') {
    ctx.fillStyle = '#cbb27f';
    ctx.fillRect(px, py + 14, TILE, TILE - 28);
    ctx.fillRect(px + 14, py, TILE - 28, TILE);
    ctx.fillStyle = 'rgba(140,110,70,0.5)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(px + 10 + seededJitter(x, y, i + 20) * 44, py + 18 + seededJitter(y, x, i + 30) * 28, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (ch === 'F') {
    drawTree(ctx, px + 20, py + 26, 1.05);
    drawTree(ctx, px + 44, py + 36, 0.9);
    drawTree(ctx, px + 32, py + 48, 0.75);
  } else if (ch === 'H') {
    ctx.fillStyle = '#b8a06a';
    ctx.beginPath();
    ctx.moveTo(px + 4, py + TILE - 8);
    ctx.lineTo(px + TILE / 2, py + 12);
    ctx.lineTo(px + TILE - 4, py + TILE - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d3bc85';
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 12);
    ctx.lineTo(px + TILE - 4, py + TILE - 8);
    ctx.lineTo(px + TILE / 2, py + TILE - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a7a52';
    ctx.beginPath();
    ctx.arc(px + 20, py + 44, 5, 0, Math.PI * 2);
    ctx.arc(px + 46, py + 50, 4, 0, Math.PI * 2);
    ctx.fill();
    // Gold chevron badge so high ground reads even under a unit.
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 16); ctx.lineTo(px + 13, py + 6); ctx.lineTo(px + 20, py + 16);
    ctx.lineTo(px + 13, py + 12); ctx.closePath(); ctx.fill();
  } else if (ch === 'V') {
    drawHouse(ctx, px + 32, py + 34, 1.15, '#a8502f');
  } else if (ch === 'T') {
    ctx.fillStyle = '#8d929c';
    ctx.fillRect(px + 6, py + 14, TILE - 12, TILE - 20);
    ctx.fillStyle = '#767c88';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 14, py + 6, 9, 12);
    ctx.fillStyle = '#4a3421';
    ctx.fillRect(px + 26, py + 36, 12, 20);
    ctx.fillStyle = '#c33b32';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 2);
    ctx.lineTo(px + 46, py + 7);
    ctx.lineTo(px + 32, py + 12);
    ctx.closePath();
    ctx.fill();
  } else if (ch === 'G') {
    ctx.fillStyle = '#6e6257';
    ctx.fillRect(px + 8, py + 8, 10, TILE - 16);
    ctx.fillRect(px + TILE - 18, py + 8, 10, TILE - 16);
    ctx.fillRect(px + 6, py + 4, TILE - 12, 10);
    const glow = 0.55 + Math.sin(time / 350) * 0.25;
    ctx.fillStyle = `rgba(255, 180, 70, ${glow})`;
    ctx.fillRect(px + 20, py + 16, TILE - 40, TILE - 24);
    ctx.fillStyle = '#fff3cf';
    ctx.font = 'bold 20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('GATE', px + TILE / 2, py + TILE - 2);
  }
}

function drawOverlays(ctx, view) {
  const paint = (tiles, fill, edge) => {
    if (!tiles) return;
    for (const key of tiles) {
      const [x, y] = key.split(',').map(Number);
      ctx.fillStyle = fill;
      ctx.fillRect(x * TILE + 1, y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x * TILE + 1.5, y * TILE + 1.5, TILE - 3, TILE - 3);
    }
  };
  paint(view.attackTiles, PALETTE.attackFill, PALETTE.attackEdge);
  paint(view.moveTiles, PALETTE.moveFill, PALETTE.moveEdge);
  paint(view.healTiles, PALETTE.healFill, 'rgba(140,255,190,0.9)');
  if (view.pathPreview?.length > 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    view.pathPreview.forEach((step, i) => {
      const cx = step.x * TILE + TILE / 2;
      const cy = step.y * TILE + TILE / 2;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const end = view.pathPreview[view.pathPreview.length - 1];
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(end.x * TILE + TILE / 2, end.y * TILE + TILE / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWeapon(ctx, unit, cx, cy) {
  ctx.strokeStyle = '#e9edf2';
  ctx.fillStyle = '#e9edf2';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (unit.weapon === 'sword') {
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 4); ctx.lineTo(cx + 24, cy - 16); ctx.stroke();
    ctx.strokeStyle = unit.trim;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy - 2); ctx.lineTo(cx + 17, cy + 3); ctx.stroke();
  } else if (unit.weapon === 'lance') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 10, cy + 14); ctx.lineTo(cx + 22, cy - 22); ctx.stroke();
    ctx.fillStyle = '#e9edf2';
    ctx.beginPath(); ctx.moveTo(cx + 22, cy - 28); ctx.lineTo(cx + 18, cy - 18); ctx.lineTo(cx + 26, cy - 18); ctx.closePath(); ctx.fill();
  } else if (unit.weapon === 'bow') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.arc(cx + 16, cy - 4, 15, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + 16 + Math.cos(-1.2) * 15, cy - 4 + Math.sin(-1.2) * 15);
    ctx.lineTo(cx + 16 + Math.cos(1.2) * 15, cy - 4 + Math.sin(1.2) * 15);
    ctx.stroke();
  } else if (unit.weapon === 'staff') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 14, cy + 14); ctx.lineTo(cx + 18, cy - 18); ctx.stroke();
    ctx.fillStyle = unit.trim;
    ctx.beginPath(); ctx.arc(cx + 19, cy - 21, 6, 0, Math.PI * 2); ctx.fill();
  } else if (unit.weapon === 'axe') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 20, cy - 14); ctx.stroke();
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.moveTo(cx + 20, cy - 18); ctx.quadraticCurveTo(cx + 32, cy - 10, cx + 24, cy - 2); ctx.lineTo(cx + 19, cy - 6); ctx.closePath(); ctx.fill();
  } else if (unit.weapon === 'club') {
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 10); ctx.lineTo(cx + 22, cy - 14); ctx.stroke();
  } else { // mace
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 20, cy - 10); ctx.stroke();
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.arc(cx + 21, cy - 14, 7, 0, Math.PI * 2); ctx.fill();
  }
}

function drawUnit(ctx, unit, view, time) {
  if (!unit.alive && unit.fade <= 0) return;
  const bob = unit.alive && !unit.acted ? Math.sin(time / 420 + unit.serial) * 1.6 : 0;
  const cx = (unit.displayX + 0.5) * TILE + (unit.lungeX ?? 0);
  const cy = (unit.displayY + 0.5) * TILE + (unit.lungeY ?? 0) + bob;
  ctx.save();
  ctx.globalAlpha = unit.alive ? 1 : Math.max(0, unit.fade);
  // Ground ring: blue for the squad, red for enemies.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
  ctx.lineWidth = unit.boss ? 5 : 3.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
  if (view.selected === unit) {
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.arc(cx, cy + 2, 29, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  const grey = unit.acted && unit.side === 'player';
  const body = grey ? '#8b8f94' : unit.color;
  // Cloak / body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 21);
  ctx.quadraticCurveTo(cx - 16, cy - 6, cx - 8, cy - 13);
  ctx.lineTo(cx + 8, cy - 13);
  ctx.quadraticCurveTo(cx + 16, cy - 6, cx + 15, cy + 21);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 8, cy - 13);
  ctx.quadraticCurveTo(cx + 16, cy - 6, cx + 15, cy + 21);
  ctx.lineTo(cx, cy + 21); ctx.closePath(); ctx.fill();
  // Trim sash + class glyph badge
  ctx.strokeStyle = grey ? '#c9ced6' : unit.trim;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - 10, cy + 2); ctx.lineTo(cx + 10, cy + 10); ctx.stroke();
  ctx.fillStyle = unit.side === 'player' ? PALETTE.playerDark : PALETTE.enemyDark;
  ctx.beginPath(); ctx.arc(cx - 13, cy + 14, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, cx - 13, cy + 14.5);
  // Head + helm/hood
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(cx, cy - 19, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grey ? '#6f7378' : unit.color;
  ctx.beginPath(); ctx.arc(cx, cy - 21, 10, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 10, cy - 22, 20, 4);
  if (unit.boss) {
    ctx.fillStyle = '#ff7a4d';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy - 28); ctx.lineTo(cx - 3, cy - 38); ctx.lineTo(cx + 1, cy - 29);
    ctx.lineTo(cx + 6, cy - 38); ctx.lineTo(cx + 9, cy - 27); ctx.closePath(); ctx.fill();
  }
  drawWeapon(ctx, unit, cx, cy);
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${unit.flash * 0.75})`;
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
  }
  if (unit.guarding) {
    ctx.strokeStyle = 'rgba(140,200,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 25, -0.6, 2.2); ctx.stroke();
  }
  // Name label
  ctx.font = 'bold 11px system-ui, sans-serif';
  const label = unit.boss ? `${unit.name} ★` : unit.name;
  const width = ctx.measureText(label).width + 10;
  ctx.fillStyle = 'rgba(20,16,10,0.72)';
  ctx.beginPath(); ctx.roundRect(cx - width / 2, cy - 46, width, 15, 4); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, cx, cy - 38);
  // HP bar
  const ratio = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(20,16,10,0.8)';
  ctx.fillRect(cx - 20, cy + 26, 40, 7);
  ctx.fillStyle = ratio > 0.5 ? '#57c84c' : ratio > 0.25 ? '#e8b93e' : '#e0483c';
  ctx.fillRect(cx - 19, cy + 27, 38 * ratio, 5);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.fillText(`${unit.hp}`, cx, cy + 29.5);
  ctx.restore();
}

function drawFloaters(ctx, view) {
  for (const floater of view.floaters) {
    const alpha = Math.max(0, 1 - floater.age / floater.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${floater.size}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(20,16,10,0.85)';
    const y = floater.y - floater.age * 0.045;
    ctx.strokeText(floater.text, floater.x, y);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, floater.x, y);
    ctx.restore();
  }
}

/** Draw the whole battlefield for one frame. */
export function drawBattle(ctx, battle, view, time) {
  ctx.save();
  if (view.shake > 0) {
    ctx.translate((Math.random() - 0.5) * view.shake, (Math.random() - 0.5) * view.shake);
  }
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, battle, x, y, time);
  }
  ctx.strokeStyle = 'rgba(60,80,40,0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, BOARD_H); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(BOARD_W, y * TILE); ctx.stroke(); }
  drawOverlays(ctx, view);
  // Hover / keyboard cursor
  if (view.cursor) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(view.cursor.x * TILE + 2, view.cursor.y * TILE + 2, TILE - 4, TILE - 4);
    ctx.strokeStyle = 'rgba(20,16,10,0.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(view.cursor.x * TILE + 5, view.cursor.y * TILE + 5, TILE - 10, TILE - 10);
  }
  if (view.targetUnit?.alive) {
    const cx = (view.targetUnit.displayX + 0.5) * TILE;
    const cy = (view.targetUnit.displayY + 0.5) * TILE;
    ctx.strokeStyle = '#ff5040';
    ctx.lineWidth = 3.5;
    const r = 30 + Math.sin(time / 180) * 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * r, cy + sy * (r - 12));
      ctx.lineTo(cx + sx * r, cy + sy * r);
      ctx.lineTo(cx + sx * (r - 12), cy + sy * r);
      ctx.stroke();
    }
  }
  const sorted = [...battle.units].sort((a, b) => a.displayY - b.displayY);
  for (const unit of sorted) drawUnit(ctx, unit, view, time);
  drawFloaters(ctx, view);
  ctx.restore();
  // Vignette frame
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, BOARD_W - 6, BOARD_H - 6);
}

export { tileKey };
