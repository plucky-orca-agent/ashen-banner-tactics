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
  // Soft meadow patches so the field is not one flat colour.
  ctx.fillStyle = 'rgba(255,244,190,0.10)';
  ctx.beginPath();
  ctx.ellipse(px + 14 + seededJitter(x, y, 41) * 36, py + 16 + seededJitter(y, x, 42) * 32, 20, 11, seededJitter(x, y, 43) * 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(70,110,45,0.16)';
  ctx.beginPath();
  ctx.ellipse(px + 10 + seededJitter(x, y, 44) * 44, py + 12 + seededJitter(y, x, 45) * 40, 15, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  // Grass tufts: three blades leaning together.
  ctx.strokeStyle = 'rgba(62,105,40,0.55)';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const gx = px + 7 + seededJitter(x, y, i) * (TILE - 14);
    const gy = py + 12 + seededJitter(y, x, i + 9) * (TILE - 18);
    ctx.beginPath();
    ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 6);
    ctx.moveTo(gx + 2.5, gy); ctx.lineTo(gx + 2.5, gy - 7.5);
    ctx.moveTo(gx + 5, gy); ctx.lineTo(gx + 7.5, gy - 5.5);
    ctx.stroke();
  }
  // Occasional wildflowers.
  if (seededJitter(x, y, 77) > 0.72) {
    const fx = px + 12 + seededJitter(x, y, 78) * 40;
    const fy = py + 14 + seededJitter(y, x, 79) * 36;
    ctx.fillStyle = seededJitter(x, y, 80) > 0.5 ? '#fff3cf' : '#f5b8c8';
    for (const [ox, oy] of [[0, -3], [3, 0], [0, 3], [-3, 0]]) {
      ctx.beginPath(); ctx.arc(fx + ox, fy + oy, 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
  }
}

function drawTree(ctx, cx, cy, scale) {
  ctx.fillStyle = 'rgba(40,70,35,0.30)';
  ctx.beginPath(); ctx.ellipse(cx + 3 * scale, cy + 15 * scale, 15 * scale, 5 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(cx - 2 * scale, cy + 6 * scale, 4 * scale, 9 * scale);
  const greens = ['#26592e', '#2e6b34', '#3c8342', '#4c9a4e'];
  greens.forEach((green, i) => {
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(cx, cy - (22 - i * 5.5) * scale);
    ctx.lineTo(cx - (16 - i * 3) * scale, cy + (11 - i * 4.5) * scale);
    ctx.lineTo(cx + (16 - i * 3) * scale, cy + (11 - i * 4.5) * scale);
    ctx.closePath();
    ctx.fill();
  });
  ctx.fillStyle = 'rgba(190,240,170,0.5)';
  ctx.beginPath(); ctx.arc(cx - 4 * scale, cy - 13 * scale, 2.4 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 5 * scale, cy - 6 * scale, 2 * scale, 0, Math.PI * 2); ctx.fill();
}

function drawHouse(ctx, cx, cy, scale, roof) {
  ctx.fillStyle = 'rgba(60,45,25,0.28)';
  ctx.beginPath(); ctx.ellipse(cx + 3 * scale, cy + 17 * scale, 17 * scale, 5 * scale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(cx - 14 * scale, cy - 2 * scale, 28 * scale, 18 * scale);
  ctx.fillStyle = 'rgba(120,90,55,0.35)';
  ctx.fillRect(cx + 6 * scale, cy - 2 * scale, 8 * scale, 18 * scale);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(cx - 17 * scale, cy - 2 * scale);
  ctx.lineTo(cx, cy - 18 * scale);
  ctx.lineTo(cx + 17 * scale, cy - 2 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(70,35,20,0.45)';
  ctx.lineWidth = 1.4 * scale;
  ctx.beginPath(); ctx.moveTo(cx - 11 * scale, cy - 7 * scale); ctx.lineTo(cx + 11 * scale, cy - 7 * scale); ctx.stroke();
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(cx - 4 * scale, cy + 4 * scale, 8 * scale, 12 * scale);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(cx + 7 * scale, cy + 3 * scale, 5 * scale, 5 * scale);
  ctx.strokeStyle = '#7d552f';
  ctx.lineWidth = 1.2 * scale;
  ctx.strokeRect(cx + 7 * scale, cy + 3 * scale, 5 * scale, 5 * scale);
}

const ROAD_LIKE = new Set(['R', '=', 'V', 'T', 'G']);

function drawRoad(ctx, battle, x, y, px, py) {
  const cx = px + TILE / 2;
  const cy = py + TILE / 2;
  const links = {
    left: ROAD_LIKE.has(terrainCharAt(battle.map, x - 1, y)),
    right: ROAD_LIKE.has(terrainCharAt(battle.map, x + 1, y)),
    up: ROAD_LIKE.has(terrainCharAt(battle.map, x, y - 1)),
    down: ROAD_LIKE.has(terrainCharAt(battle.map, x, y + 1)),
  };
  if (!links.left && !links.right && !links.up && !links.down) links.left = links.right = true;
  const half = 17;
  ctx.fillStyle = '#c9ae7c';
  ctx.fillRect(cx - half, cy - half, half * 2, half * 2);
  if (links.left) ctx.fillRect(px, cy - half, TILE / 2, half * 2);
  if (links.right) ctx.fillRect(cx, cy - half, TILE / 2, half * 2);
  if (links.up) ctx.fillRect(cx - half, py, half * 2, TILE / 2);
  if (links.down) ctx.fillRect(cx - half, cy, half * 2, TILE / 2);
  // Wheel ruts along the travelled direction.
  ctx.strokeStyle = 'rgba(140,110,70,0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (links.left || links.right) {
    for (const off of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(links.left ? px : cx, cy + off);
      ctx.lineTo(links.right ? px + TILE : cx, cy + off);
      ctx.stroke();
    }
  }
  if (links.up || links.down) {
    for (const off of [-8, 8]) {
      ctx.beginPath();
      ctx.moveTo(cx + off, links.up ? py : cy);
      ctx.lineTo(cx + off, links.down ? py + TILE : cy);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(120,95,60,0.5)';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(px + 10 + seededJitter(x, y, i + 20) * 44, py + 18 + seededJitter(y, x, i + 30) * 28, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTerrainTile(ctx, battle, x, y, time) {
  const px = x * TILE;
  const py = y * TILE;
  const ch = terrainCharAt(battle.map, x, y);
  const checker = (x + y) % 2 === 0;
  if (ch === '~') {
    const grad = ctx.createLinearGradient(px, py, px + TILE, py + TILE);
    grad.addColorStop(0, checker ? '#2c6aa5' : '#3276b3');
    grad.addColorStop(1, checker ? '#357cb8' : '#2e6fa8');
    ctx.fillStyle = grad;
    ctx.fillRect(px, py, TILE, TILE);
    // Foam where water meets land.
    ctx.fillStyle = 'rgba(220,242,255,0.55)';
    if (terrainCharAt(battle.map, x - 1, y) !== '~' && terrainCharAt(battle.map, x - 1, y) !== '=') ctx.fillRect(px, py, 4, TILE);
    if (terrainCharAt(battle.map, x + 1, y) !== '~' && terrainCharAt(battle.map, x + 1, y) !== '=') ctx.fillRect(px + TILE - 4, py, 4, TILE);
    if (terrainCharAt(battle.map, x, y - 1) !== '~' && terrainCharAt(battle.map, x, y - 1) !== '=') ctx.fillRect(px, py, TILE, 4);
    if (terrainCharAt(battle.map, x, y + 1) !== '~' && terrainCharAt(battle.map, x, y + 1) !== '=') ctx.fillRect(px, py + TILE - 4, TILE, 4);
    ctx.strokeStyle = 'rgba(200,235,255,0.65)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(time / 600 + x * 1.7 + y + i * 2.1) * 2;
      const drift = Math.sin(time / 900 + y + i) * 3;
      ctx.beginPath();
      ctx.moveTo(px + 8 + drift, wy);
      ctx.quadraticCurveTo(px + 22 + drift, wy - 5, px + 34 + drift, wy);
      ctx.quadraticCurveTo(px + 46 + drift, wy + 5, px + 56 + drift, wy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const sparkle = seededJitter(x, y, Math.floor(time / 700) % 5);
    ctx.beginPath(); ctx.arc(px + 12 + sparkle * 40, py + 12 + seededJitter(y, x, 3) * 40, 1.8, 0, Math.PI * 2); ctx.fill();
    return;
  }
  if (ch === '=') {
    ctx.fillStyle = '#2e6fa8';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(220,242,255,0.5)';
    ctx.fillRect(px, py + 6, TILE, 3);
    ctx.fillRect(px, py + TILE - 9, TILE, 3);
    // Plank deck with rails and posts.
    ctx.fillStyle = '#9a6b3f';
    ctx.fillRect(px, py + 10, TILE, TILE - 20);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#a5764a' : '#8f6238';
      ctx.fillRect(px + 3 + i * 13, py + 10, 11, TILE - 20);
      ctx.fillStyle = 'rgba(60,40,20,0.8)';
      ctx.beginPath(); ctx.arc(px + 8 + i * 13, py + 16, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 8 + i * 13, py + TILE - 16, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#5f4023';
    ctx.fillRect(px, py + 7, TILE, 5);
    ctx.fillRect(px, py + TILE - 12, TILE, 5);
    for (const postX of [6, 30, 54]) {
      ctx.fillRect(px + postX, py + 3, 5, 12);
      ctx.fillRect(px + postX, py + TILE - 15, 5, 12);
    }
    return;
  }
  drawPlains(ctx, x, y, px, py, checker ? '#84ba59' : '#7ab052');
  if (ch === 'R') {
    drawRoad(ctx, battle, x, y, px, py);
  } else if (ch === 'F') {
    ctx.fillStyle = 'rgba(45,90,45,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 32, py + 40, 27, 17, 0, 0, Math.PI * 2); ctx.fill();
    drawTree(ctx, px + 19, py + 25, 1.05);
    drawTree(ctx, px + 45, py + 33, 0.92);
    drawTree(ctx, px + 31, py + 47, 0.78);
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(120,100,60,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 34, py + 55, 27, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b3a06e';
    ctx.beginPath();
    ctx.moveTo(px + 3, py + TILE - 7);
    ctx.quadraticCurveTo(px + 20, py + 22, px + TILE / 2, py + 10);
    ctx.quadraticCurveTo(px + 46, py + 22, px + TILE - 3, py + TILE - 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cdb47e';
    ctx.beginPath();
    ctx.moveTo(px + TILE / 2, py + 10);
    ctx.quadraticCurveTo(px + 46, py + 22, px + TILE - 3, py + TILE - 7);
    ctx.lineTo(px + TILE / 2, py + TILE - 7);
    ctx.closePath();
    ctx.fill();
    // Contour lines read as elevation at a glance.
    ctx.strokeStyle = 'rgba(120,100,60,0.55)';
    ctx.lineWidth = 1.8;
    for (const [w, yy] of [[38, 44], [26, 34], [15, 25]]) {
      ctx.beginPath();
      ctx.moveTo(px + TILE / 2 - w / 2, py + yy);
      ctx.quadraticCurveTo(px + TILE / 2, py + yy - 7, px + TILE / 2 + w / 2, py + yy);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a7a52';
    ctx.beginPath();
    ctx.arc(px + 17, py + 47, 5, 0, Math.PI * 2);
    ctx.arc(px + 48, py + 51, 4, 0, Math.PI * 2);
    ctx.fill();
    // Gold chevron badge so high ground reads even under a unit.
    ctx.fillStyle = '#d9a441';
    ctx.strokeStyle = 'rgba(90,60,20,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + 5, py + 17); ctx.lineTo(px + 13, py + 6); ctx.lineTo(px + 21, py + 17);
    ctx.lineTo(px + 13, py + 12.5); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else if (ch === 'V') {
    drawHouse(ctx, px + 23, py + 30, 0.92, '#a8502f');
    drawHouse(ctx, px + 45, py + 44, 0.72, '#7d6a9a');
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(px + 5, py + 55); ctx.lineTo(px + 59, py + 55); ctx.stroke();
    for (let i = 0; i < 5; i++) ctx.fillRect(px + 7 + i * 13, py + 50, 3, 9);
  } else if (ch === 'T') {
    ctx.fillStyle = 'rgba(60,60,70,0.35)';
    ctx.beginPath(); ctx.ellipse(px + 34, py + 57, 26, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9298a4';
    ctx.fillRect(px + 6, py + 15, TILE - 12, TILE - 21);
    ctx.fillStyle = '#7d838f';
    ctx.fillRect(px + TILE / 2, py + 15, TILE / 2 - 6, TILE - 21);
    // Stone courses.
    ctx.strokeStyle = 'rgba(70,76,88,0.65)';
    ctx.lineWidth = 1.4;
    for (const yy of [26, 37, 48]) {
      ctx.beginPath(); ctx.moveTo(px + 6, py + yy); ctx.lineTo(px + TILE - 6, py + yy); ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#a7adb8';
      ctx.fillRect(px + 7 + i * 14, py + 6, 9, 13);
      ctx.fillStyle = 'rgba(70,76,88,0.5)';
      ctx.fillRect(px + 7 + i * 14, py + 16, 9, 3);
    }
    ctx.fillStyle = '#3d2c1c';
    ctx.beginPath();
    ctx.moveTo(px + 25, py + TILE - 6);
    ctx.lineTo(px + 25, py + 40);
    ctx.quadraticCurveTo(px + 32, py + 32, px + 39, py + 40);
    ctx.lineTo(px + 39, py + TILE - 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(px + 13, py + 29, 5, 7);
    ctx.fillRect(px + 47, py + 29, 5, 7);
    // Banner pole with a waving pennant.
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 32, py + 1); ctx.stroke();
    const wave = Math.sin(time / 280 + x) * 2.5;
    ctx.fillStyle = '#c33b32';
    ctx.beginPath();
    ctx.moveTo(px + 32, py + 1);
    ctx.quadraticCurveTo(px + 40, py + 3 + wave, px + 47, py + 6 + wave);
    ctx.quadraticCurveTo(px + 40, py + 8 + wave, px + 32, py + 11);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'G') {
    ctx.fillStyle = '#7a6e60';
    ctx.fillRect(px + 7, py + 9, 11, TILE - 15);
    ctx.fillRect(px + TILE - 18, py + 9, 11, TILE - 15);
    ctx.fillStyle = '#665c4f';
    ctx.fillRect(px + 5, py + 3, TILE - 10, 11);
    ctx.strokeStyle = 'rgba(50,42,34,0.6)';
    ctx.lineWidth = 1.4;
    for (const yy of [24, 38, 50]) {
      ctx.beginPath(); ctx.moveTo(px + 7, py + yy); ctx.lineTo(px + 18, py + yy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + TILE - 18, py + yy); ctx.lineTo(px + TILE - 7, py + yy); ctx.stroke();
    }
    const glow = 0.55 + Math.sin(time / 350) * 0.22;
    const portal = ctx.createLinearGradient(px, py + 14, px, py + TILE - 6);
    portal.addColorStop(0, `rgba(255, 214, 120, ${glow})`);
    portal.addColorStop(1, `rgba(255, 140, 60, ${glow * 0.75})`);
    ctx.fillStyle = portal;
    ctx.fillRect(px + 19, py + 15, TILE - 38, TILE - 21);
    // Rising embers inside the gate.
    ctx.fillStyle = 'rgba(255,243,207,0.9)';
    for (let i = 0; i < 5; i++) {
      const rise = ((time / 14 + i * 23 + seededJitter(x, y, i) * 40) % 42);
      ctx.beginPath();
      ctx.arc(px + 24 + seededJitter(y, x, i + 4) * 16, py + TILE - 8 - rise, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(40,28,16,0.85)';
    ctx.strokeText('GATE', px + TILE / 2, py + TILE - 1);
    ctx.fillStyle = '#fff3cf';
    ctx.fillText('GATE', px + TILE / 2, py + TILE - 1);
  }
}

/**
 * Paint a tile set as one clean region: translucent fill, a bright edge only
 * on the region boundary, optional diagonal hatching. Terrain stays readable
 * underneath instead of being washed out tile by tile.
 */
function paintRegion(ctx, tiles, fill, edge, { hatch = false, pulse = 0 } = {}) {
  if (!tiles?.size) return;
  ctx.save();
  if (pulse) ctx.globalAlpha = 0.82 + Math.sin(pulse / 240) * 0.18;
  ctx.fillStyle = fill;
  for (const key of tiles) {
    const [x, y] = key.split(',').map(Number);
    ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  if (hatch) {
    ctx.strokeStyle = 'rgba(255,120,110,0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const key of tiles) {
      const [x, y] = key.split(',').map(Number);
      const px = x * TILE;
      const py = y * TILE;
      ctx.moveTo(px + 6, py + TILE - 6); ctx.lineTo(px + TILE - 6, py + 6);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'square';
  ctx.beginPath();
  for (const key of tiles) {
    const [x, y] = key.split(',').map(Number);
    const px = x * TILE;
    const py = y * TILE;
    if (!tiles.has(tileKey(x, y - 1))) { ctx.moveTo(px, py + 1.3); ctx.lineTo(px + TILE, py + 1.3); }
    if (!tiles.has(tileKey(x, y + 1))) { ctx.moveTo(px, py + TILE - 1.3); ctx.lineTo(px + TILE, py + TILE - 1.3); }
    if (!tiles.has(tileKey(x - 1, y))) { ctx.moveTo(px + 1.3, py); ctx.lineTo(px + 1.3, py + TILE); }
    if (!tiles.has(tileKey(x + 1, y))) { ctx.moveTo(px + TILE - 1.3, py); ctx.lineTo(px + TILE - 1.3, py + TILE); }
  }
  ctx.stroke();
  ctx.restore();
}

function drawOverlays(ctx, view, time) {
  // Hovered enemy's threat reach first, under everything else.
  paintRegion(ctx, view.dangerMoveTiles, 'rgba(225,60,50,0.13)', 'rgba(255,130,120,0.45)');
  paintRegion(ctx, view.dangerAttackTiles, 'rgba(225,40,60,0.20)', 'rgba(255,130,130,0.65)', { hatch: true });
  paintRegion(ctx, view.attackTiles, PALETTE.attackFill, PALETTE.attackEdge, { hatch: true, pulse: time });
  paintRegion(ctx, view.moveTiles, PALETTE.moveFill, PALETTE.moveEdge);
  paintRegion(ctx, view.healTiles, PALETTE.healFill, 'rgba(140,255,190,0.95)', { pulse: time });
  if (view.pathPreview?.length > 1) {
    const points = view.pathPreview.map((step) => ({
      x: step.x * TILE + TILE / 2,
      y: step.y * TILE + TILE / 2,
    }));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(30,45,80,0.75)';
    ctx.lineWidth = 9;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -(time / 28) % 17;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    ctx.setLineDash([]);
    // Destination ring + movement cost badge.
    const end = points[points.length - 1];
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(end.x, end.y, 13 + Math.sin(time / 200) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(end.x, end.y, 4.5, 0, Math.PI * 2); ctx.fill();
    if (view.pathCost != null) {
      const label = `${view.pathCost} move`;
      ctx.font = 'bold 11px system-ui, sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = 'rgba(20,32,60,0.88)';
      ctx.beginPath(); ctx.roundRect(end.x - w / 2, end.y - 34, w, 17, 5); ctx.fill();
      ctx.fillStyle = '#cfe3ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, end.x, end.y - 25);
    }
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
    // Pennant under the lance head.
    ctx.fillStyle = unit.trim;
    ctx.beginPath();
    ctx.moveTo(cx + 20, cy - 17); ctx.lineTo(cx + 30, cy - 13); ctx.lineTo(cx + 20, cy - 9);
    ctx.closePath(); ctx.fill();
  } else if (unit.weapon === 'bow') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.arc(cx + 16, cy - 4, 15, -1.2, 1.2); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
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
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(cx + 17, cy - 23, 2, 0, Math.PI * 2); ctx.fill();
  } else if (unit.weapon === 'axe') {
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 20, cy - 14); ctx.stroke();
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath(); ctx.moveTo(cx + 20, cy - 18); ctx.quadraticCurveTo(cx + 32, cy - 10, cx + 24, cy - 2); ctx.lineTo(cx + 19, cy - 6); ctx.closePath(); ctx.fill();
  } else if (unit.weapon === 'club') {
    ctx.strokeStyle = '#6e4a2a';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 10); ctx.lineTo(cx + 22, cy - 14); ctx.stroke();
    ctx.fillStyle = '#54381e';
    ctx.beginPath(); ctx.arc(cx + 22, cy - 15, 5, 0, Math.PI * 2); ctx.fill();
  } else { // mace
    ctx.strokeStyle = '#7d552f';
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 12); ctx.lineTo(cx + 20, cy - 10); ctx.stroke();
    ctx.fillStyle = '#d9a441';
    ctx.beginPath(); ctx.arc(cx + 21, cy - 14, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3cf';
    ctx.beginPath(); ctx.arc(cx + 19, cy - 16, 2.2, 0, Math.PI * 2); ctx.fill();
  }
}

/** Class headgear / gear so silhouettes differ, not just colours. */
function drawClassGear(ctx, unit, cx, cy, grey) {
  const body = grey ? '#6f7378' : unit.color;
  if (unit.classId === 'knight') {
    // Plume + tower shield.
    ctx.strokeStyle = '#e0483c';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 2, cy - 28); ctx.quadraticCurveTo(cx + 6, cy - 34, cx + 12, cy - 30); ctx.stroke();
    ctx.fillStyle = grey ? '#9aa0a6' : '#4a6ea8';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 8); ctx.lineTo(cx - 11, cy - 8); ctx.lineTo(cx - 11, cy + 8);
    ctx.quadraticCurveTo(cx - 17, cy + 16, cx - 24, cy + 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 17.5, cy - 6); ctx.lineTo(cx - 17.5, cy + 11); ctx.stroke();
  } else if (unit.classId === 'mage' || unit.classId === 'hexer') {
    // Pointed hat.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 23); ctx.lineTo(cx + 3, cy - 42); ctx.lineTo(cx + 11, cy - 23);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(cx - 13, cy - 25, 26, 4);
    ctx.fillStyle = unit.trim;
    ctx.beginPath(); ctx.arc(cx + 3, cy - 42, 3, 0, Math.PI * 2); ctx.fill();
  } else if (unit.classId === 'archer' || unit.classId === 'bowman') {
    // Hood peak + quiver.
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy - 20); ctx.quadraticCurveTo(cx, cy - 34, cx + 10, cy - 20);
    ctx.lineTo(cx + 4, cy - 24); ctx.lineTo(cx - 4, cy - 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7d552f';
    ctx.save();
    ctx.translate(cx - 14, cy + 2);
    ctx.rotate(0.5);
    ctx.fillRect(-3, -12, 6, 18);
    ctx.restore();
  } else if (unit.classId === 'cleric') {
    // White hood + gold circlet.
    ctx.fillStyle = grey ? '#a8adb3' : '#f5efe0';
    ctx.beginPath(); ctx.arc(cx, cy - 20, 11.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(cx, cy - 20, 9.5, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  } else if (unit.classId === 'lancer') {
    // Winged helm fins.
    ctx.fillStyle = unit.trim;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 24); ctx.lineTo(cx - 18, cy - 31); ctx.lineTo(cx - 8, cy - 18);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + 9, cy - 24); ctx.lineTo(cx + 18, cy - 31); ctx.lineTo(cx + 8, cy - 18);
    ctx.closePath(); ctx.fill();
  } else if (unit.classId === 'brute') {
    // Horns.
    ctx.strokeStyle = '#e8dcc0';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - 8, cy - 25); ctx.quadraticCurveTo(cx - 16, cy - 28, cx - 17, cy - 35); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 8, cy - 25); ctx.quadraticCurveTo(cx + 16, cy - 28, cx + 17, cy - 35); ctx.stroke();
  } else if (unit.classId === 'raider') {
    // Bandana knot.
    ctx.fillStyle = '#2b2320';
    ctx.fillRect(cx - 10, cy - 27, 20, 5);
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy - 25); ctx.lineTo(cx + 17, cy - 20); ctx.lineTo(cx + 10, cy - 19);
    ctx.closePath(); ctx.fill();
  }
  if (unit.boss) {
    // Ember crown + dark cape.
    ctx.fillStyle = 'rgba(30,28,38,0.85)';
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy - 10); ctx.lineTo(cx - 21, cy + 22); ctx.lineTo(cx - 8, cy + 22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a4d';
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy - 27); ctx.lineTo(cx - 4, cy - 39); ctx.lineTo(cx, cy - 29);
    ctx.lineTo(cx + 5, cy - 39); ctx.lineTo(cx + 9, cy - 26); ctx.closePath(); ctx.fill();
  }
}

function drawUnit(ctx, unit, view, time) {
  if (!unit.alive && unit.fade <= 0) return;
  const bob = unit.alive && !unit.acted ? Math.sin(time / 420 + unit.serial * 1.7) * 1.6 : 0;
  const scale = unit.boss ? 1.14 : unit.classId === 'brute' ? 1.1 : 1;
  const cx = (unit.displayX + 0.5) * TILE + (unit.lungeX ?? 0) + (unit.knockX ?? 0);
  const cy = (unit.displayY + 0.5) * TILE + (unit.lungeY ?? 0) + (unit.knockY ?? 0) + bob - (unit.hop ?? 0);
  ctx.save();
  ctx.globalAlpha = unit.alive ? 1 : Math.max(0, unit.fade);
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  // Ground shadow + side ring: blue for the squad, red for enemies.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  const actedPlayer = unit.acted && unit.side === 'player';
  ctx.strokeStyle = actedPlayer ? 'rgba(150,155,160,0.9)' : unit.side === 'player' ? PALETTE.player : PALETTE.enemy;
  ctx.lineWidth = unit.boss ? 5 : 3.5;
  if (actedPlayer) ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.ellipse(cx, cy + 22, 21, 8, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Ready squad members breathe a soft ring; wounded units pulse red.
  if (unit.alive && unit.side === 'player' && !unit.acted && view.selected !== unit) {
    ctx.strokeStyle = `rgba(140,200,255,${0.35 + Math.sin(time / 380 + unit.serial) * 0.2})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, 25, 10, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (unit.alive && unit.hp <= unit.maxHp * 0.3) {
    ctx.strokeStyle = `rgba(255,70,55,${0.55 + Math.sin(time / 190) * 0.35})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 22, 26, 10.5, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (view.selected === unit) {
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -(time / 45) % 14;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 29, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // Bouncing marker above the selected unit.
    const my = cy - 56 + Math.sin(time / 240) * 3;
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = 'rgba(90,60,20,0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - 7, my); ctx.lineTo(cx + 7, my); ctx.lineTo(cx, my + 9);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  const grey = actedPlayer;
  const body = grey ? '#8b8f94' : unit.color;
  // Cloak / body with a dark outline so units pop from any terrain.
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 21);
  ctx.quadraticCurveTo(cx - 16, cy - 6, cx - 8, cy - 13);
  ctx.lineTo(cx + 8, cy - 13);
  ctx.quadraticCurveTo(cx + 16, cy - 6, cx + 15, cy + 21);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = 'rgba(25,18,12,0.55)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 8, cy - 13);
  ctx.quadraticCurveTo(cx + 16, cy - 6, cx + 15, cy + 21);
  ctx.lineTo(cx, cy + 21); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy + 18);
  ctx.quadraticCurveTo(cx - 14, cy - 4, cx - 7, cy - 11);
  ctx.lineTo(cx - 2, cy - 11);
  ctx.quadraticCurveTo(cx - 7, cy + 2, cx - 6, cy + 18);
  ctx.closePath(); ctx.fill();
  // Trim sash + belt.
  ctx.strokeStyle = grey ? '#c9ced6' : unit.trim;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx - 10, cy + 1); ctx.lineTo(cx + 10, cy + 9); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,28,16,0.7)';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(cx - 13, cy + 15); ctx.lineTo(cx + 13, cy + 15); ctx.stroke();
  ctx.fillStyle = '#d9a441';
  ctx.fillRect(cx - 3, cy + 12.5, 6, 5);
  // Class glyph badge.
  ctx.fillStyle = unit.side === 'player' ? PALETTE.playerDark : PALETTE.enemyDark;
  ctx.beginPath(); ctx.arc(cx - 14, cy + 13, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(unit.glyph, cx - 14, cy + 13.5);
  // Head, eyes, helm/hood, class gear.
  ctx.fillStyle = '#f0c8a0';
  ctx.beginPath(); ctx.arc(cx, cy - 19, 9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(25,18,12,0.4)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#2b2018';
  ctx.beginPath(); ctx.arc(cx - 3.2, cy - 18.5, 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.2, cy - 18.5, 1.35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = grey ? '#6f7378' : unit.color;
  ctx.beginPath(); ctx.arc(cx, cy - 21, 10, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(cx - 10, cy - 22, 20, 4);
  drawClassGear(ctx, unit, cx, cy, grey);
  drawWeapon(ctx, unit, cx, cy);
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${unit.flash * 0.75})`;
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
  }
  if (unit.guarding) {
    ctx.strokeStyle = 'rgba(140,200,255,0.95)';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(cx, cy, 25, -0.7, 2.3); ctx.stroke();
    ctx.fillStyle = '#9cc4f5';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText('⛨', cx + 22, cy - 18);
  }
  // Acted check / skill-ready star.
  if (actedPlayer) {
    ctx.fillStyle = 'rgba(40,44,50,0.85)';
    ctx.beginPath(); ctx.arc(cx + 17, cy - 24, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9ced6';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + 13, cy - 24); ctx.lineTo(cx + 16, cy - 21); ctx.lineTo(cx + 21.5, cy - 28);
    ctx.stroke();
  } else if (unit.side === 'player' && unit.alive && unit.skill.readyIn <= 0) {
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = 'rgba(90,60,20,0.75)';
    ctx.lineWidth = 1;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.strokeText('★', cx + 19, cy - 25);
    ctx.fillText('★', cx + 19, cy - 25);
  }
  // Name label.
  ctx.font = 'bold 11px system-ui, sans-serif';
  const label = unit.boss ? `${unit.name} ★` : unit.name;
  const width = ctx.measureText(label).width + 11;
  ctx.fillStyle = 'rgba(20,16,10,0.78)';
  ctx.beginPath(); ctx.roundRect(cx - width / 2, cy - 47, width, 15, 4); ctx.fill();
  ctx.strokeStyle = unit.side === 'player' ? 'rgba(120,180,255,0.55)' : 'rgba(255,130,120,0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = unit.boss ? '#ffd76a' : '#ffffff';
  ctx.fillText(label, cx, cy - 39);
  // HP bar with 10-HP segment ticks and the number beside it.
  const ratio = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(20,16,10,0.85)';
  ctx.beginPath(); ctx.roundRect(cx - 23, cy + 25, 46, 8, 3); ctx.fill();
  ctx.fillStyle = ratio > 0.5 ? '#57c84c' : ratio > 0.25 ? '#e8b93e' : '#e0483c';
  if (ratio > 0) {
    ctx.beginPath(); ctx.roundRect(cx - 22, cy + 26, 44 * ratio, 6, 2.5); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,16,10,0.55)';
  ctx.lineWidth = 1;
  for (let hp = 10; hp < unit.maxHp; hp += 10) {
    const tx = cx - 22 + 44 * (hp / unit.maxHp);
    ctx.beginPath(); ctx.moveTo(tx, cy + 26); ctx.lineTo(tx, cy + 32); ctx.stroke();
  }
  ctx.font = '900 10.5px system-ui, sans-serif';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(20,16,10,0.9)';
  ctx.strokeText(`${unit.hp}`, cx, cy + 29.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${unit.hp}`, cx, cy + 29.5);
  ctx.restore();
}

function drawParticles(ctx, view) {
  for (const p of view.particles ?? []) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    if (p.shape === 'spark') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
      ctx.stroke();
    } else if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size + p.age * 0.06, 0, Math.PI * 2); ctx.stroke();
    } else if (p.shape === 'cross') {
      ctx.fillRect(p.x - 1.6, p.y - 5, 3.2, 10);
      ctx.fillRect(p.x - 5, p.y - 1.6, 10, 3.2);
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawProjectiles(ctx, view) {
  for (const shot of view.projectiles ?? []) {
    const t = Math.min(1, shot.age / shot.dur);
    const x = shot.x + (shot.tx - shot.x) * t;
    const y = shot.y + (shot.ty - shot.y) * t - Math.sin(t * Math.PI) * 34;
    ctx.save();
    if (shot.kind === 'ember') {
      const grad = ctx.createRadialGradient(x, y, 1, x, y, 11);
      grad.addColorStop(0, 'rgba(255,240,200,0.95)');
      grad.addColorStop(0.45, 'rgba(255,150,60,0.85)');
      grad.addColorStop(1, 'rgba(255,90,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill();
    } else if (shot.kind === 'hex') {
      ctx.fillStyle = '#9fe8c9';
      ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,230,190,0.7)';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x, y, 9, t * 9, t * 9 + 4.2); ctx.stroke();
    } else {
      // Arrow aligned to its arc.
      const ahead = Math.min(1, t + 0.04);
      const ax = shot.x + (shot.tx - shot.x) * ahead;
      const ay = shot.y + (shot.ty - shot.y) * ahead - Math.sin(ahead * Math.PI) * 34;
      const angle = Math.atan2(ay - y, ax - x);
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = '#7d552f';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#e9edf2';
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(7, -3.4); ctx.lineTo(7, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e0483c';
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-18, -4.5); ctx.lineTo(-15, 0); ctx.lineTo(-18, 4.5); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloaters(ctx, view) {
  for (const floater of view.floaters) {
    const alpha = Math.max(0, 1 - floater.age / floater.life);
    // Pop in with a slight overshoot, then rise and fade.
    const pop = floater.age < 160 ? 0.6 + (floater.age / 160) * 0.55 : 1.15 - Math.min(0.15, (floater.age - 160) / 900);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `900 ${Math.round(floater.size * pop)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(20,16,10,0.88)';
    ctx.lineJoin = 'round';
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
  ctx.strokeStyle = 'rgba(60,80,40,0.22)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * TILE, 0); ctx.lineTo(x * TILE, BOARD_H); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * TILE); ctx.lineTo(BOARD_W, y * TILE); ctx.stroke(); }
  drawOverlays(ctx, view, time);
  // Hover / keyboard cursor: corner brackets that breathe.
  if (view.cursor) {
    const px = view.cursor.x * TILE;
    const py = view.cursor.y * TILE;
    const inset = 3 + Math.sin(time / 260) * 1.4;
    const len = 15;
    ctx.strokeStyle = 'rgba(20,16,10,0.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const cornerX = px + inset + sx * (TILE - inset * 2);
      const cornerY = py + inset + sy * (TILE - inset * 2);
      ctx.beginPath();
      ctx.moveTo(cornerX + (sx ? -len : len), cornerY);
      ctx.lineTo(cornerX, cornerY);
      ctx.lineTo(cornerX, cornerY + (sy ? -len : len));
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.8;
    for (const [sx, sy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const cornerX = px + inset + sx * (TILE - inset * 2);
      const cornerY = py + inset + sy * (TILE - inset * 2);
      ctx.beginPath();
      ctx.moveTo(cornerX + (sx ? -len : len), cornerY);
      ctx.lineTo(cornerX, cornerY);
      ctx.lineTo(cornerX, cornerY + (sy ? -len : len));
      ctx.stroke();
    }
  }
  if (view.targetUnit?.alive) {
    const cx = (view.targetUnit.displayX + 0.5) * TILE;
    const cy = (view.targetUnit.displayY + 0.5) * TILE;
    ctx.strokeStyle = '#ff5040';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    const r = 30 + Math.sin(time / 180) * 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * r, cy + sy * (r - 13));
      ctx.lineTo(cx + sx * r, cy + sy * r);
      ctx.lineTo(cx + sx * (r - 13), cy + sy * r);
      ctx.stroke();
    }
  }
  const sorted = [...battle.units].sort((a, b) => a.displayY - b.displayY);
  for (const unit of sorted) drawUnit(ctx, unit, view, time);
  drawProjectiles(ctx, view);
  drawParticles(ctx, view);
  drawFloaters(ctx, view);
  ctx.restore();
  // Soft vignette + double frame.
  const vignette = ctx.createRadialGradient(BOARD_W / 2, BOARD_H / 2, BOARD_H * 0.42, BOARD_W / 2, BOARD_H / 2, BOARD_W * 0.72);
  vignette.addColorStop(0, 'rgba(20,14,8,0)');
  vignette.addColorStop(1, 'rgba(20,14,8,0.20)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  ctx.strokeStyle = '#3a2c1c';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, BOARD_W - 6, BOARD_H - 6);
  ctx.strokeStyle = 'rgba(217,164,65,0.55)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(7.5, 7.5, BOARD_W - 15, BOARD_H - 15);
}

export { tileKey };
