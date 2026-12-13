// Pathfinding over terrain costs (Dijkstra) and the enemy decision maker.
import { COLS, ROWS, inBounds, manhattan, tileKey } from './config.js';
import { terrainAt, effectiveRangeMax } from './terrain.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Every tile `unit` can reach this turn, with the cheapest path to each.
 * Allies may be passed through; enemies block; nobody may stop on a unit.
 */
export function computeReachable(battle, unit) {
  const occupied = new Map();
  for (const other of battle.units) {
    if (other.alive && other !== unit) occupied.set(tileKey(other.x, other.y), other);
  }
  const best = new Map();
  const startKey = tileKey(unit.x, unit.y);
  best.set(startKey, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    const currentBest = best.get(tileKey(current.x, current.y));
    if (!currentBest || current.cost > currentBest.cost) continue;
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(battle.map, nx, ny);
      if (terrain.impassable) continue;
      const blocker = occupied.get(tileKey(nx, ny));
      if (blocker && blocker.side !== unit.side) continue;
      const cost = current.cost + terrain.moveCost;
      if (cost > unit.move) continue;
      const key = tileKey(nx, ny);
      const known = best.get(key);
      if (known && known.cost <= cost) continue;
      best.set(key, { x: nx, y: ny, cost, path: [...currentBest.path, { x: nx, y: ny }] });
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  // Tiles occupied by allies are pass-through only, never a stopping tile.
  for (const [key, other] of occupied) {
    if (other.side === unit.side) best.delete(key);
  }
  return best;
}

/** Tiles `unit` could attack from any reachable tile (the red overlay). */
export function computeAttackTiles(battle, unit, reachable) {
  const tiles = new Set();
  const rangeMax = unit.rangeMax + (unit.rangeMax > 1 ? 1 : 0); // hilltop bonus for ranged units
  for (const spot of reachable.values()) {
    for (let dx = -rangeMax; dx <= rangeMax; dx++) {
      for (let dy = -rangeMax; dy <= rangeMax; dy++) {
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist < unit.rangeMin || dist > rangeMax) continue;
        const x = spot.x + dx;
        const y = spot.y + dy;
        if (inBounds(x, y)) tiles.add(tileKey(x, y));
      }
    }
  }
  for (const key of reachable.keys()) tiles.delete(key);
  return tiles;
}

/** Can `attacker` strike `defender` from the attacker's current tile? */
export function canAttackFrom(battle, attacker, defender, fromX = attacker.x, fromY = attacker.y) {
  const dist = manhattan(fromX, fromY, defender.x, defender.y);
  const maxRange = effectiveRangeMax({ ...attacker, x: fromX, y: fromY }, battle.map);
  return dist >= attacker.rangeMin && dist <= maxRange;
}

function scoreAttackTile(battle, enemy, spot, target, forecastFn) {
  const ghost = { ...enemy, x: spot.x, y: spot.y };
  const forecast = forecastFn(battle, ghost, target, {});
  let score = forecast.damage * (forecast.hit / 100) * 2;
  if (forecast.damage >= target.hp) score += 60; // secure the kill
  score += (1 - target.hp / target.maxHp) * 18; // prefer the wounded
  if (target.classId === 'cleric') score += 16; // silence the healer
  if (target.classId === 'mage' || target.classId === 'archer') score += 8;
  score -= forecast.counterDamage * 0.9; // avoid painful counters
  const terrain = terrainAt(battle.map, spot.x, spot.y);
  score += terrain.defense * 3 + terrain.evasion / 8; // stand in cover
  score -= spot.cost * 0.4;
  return score;
}

/**
 * Pick one enemy's whole action: the best (tile, target) attack it can make,
 * or a move that closes on the nearest player while favouring cover.
 */
export function chooseEnemyAction(battle, enemy, forecastFn) {
  const reachable = computeReachable(battle, enemy);
  const players = battle.units.filter((u) => u.alive && u.side === 'player');
  let best = null;
  for (const spot of reachable.values()) {
    for (const target of players) {
      if (!canAttackFrom(battle, enemy, target, spot.x, spot.y)) continue;
      const score = scoreAttackTile(battle, enemy, spot, target, forecastFn);
      if (!best || score > best.score) best = { kind: 'attack', spot, target, score };
    }
  }
  if (best) return best;
  let bestMove = null;
  for (const spot of reachable.values()) {
    const nearest = Math.min(...players.map((p) => manhattan(spot.x, spot.y, p.x, p.y)));
    const terrain = terrainAt(battle.map, spot.x, spot.y);
    const score = -nearest * 10 + terrain.defense * 2 + terrain.evasion / 10 - spot.cost * 0.2;
    if (!bestMove || score > bestMove.score) bestMove = { kind: 'move', spot, score };
  }
  return bestMove ?? { kind: 'wait', spot: { x: enemy.x, y: enemy.y, path: [{ x: enemy.x, y: enemy.y }] } };
}

export { COLS, ROWS };
