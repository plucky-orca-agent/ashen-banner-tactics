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

/**
 * Tiles `unit` could attack from any reachable tile (the red overlay).
 * The hilltop +1 range only counts from reachable high-ground tiles, so the
 * overlay never promises reach the unit does not actually have.
 */
export function computeAttackTiles(battle, unit, reachable) {
  const tiles = new Set();
  for (const spot of reachable.values()) {
    const rangeMax = effectiveRangeMax({ ...unit, x: spot.x, y: spot.y }, battle.map);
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

/**
 * How many living players could plausibly strike each tile next turn
 * (move + range reach). Enemies use it to avoid ending their turn in the
 * middle of the whole squad when a safer tile deals the same damage.
 */
function threatMap(battle) {
  const threat = new Map();
  for (const player of battle.units) {
    if (!player.alive || player.side !== 'player') continue;
    const reach = player.move + player.rangeMax + (player.rangeMax > 1 ? 1 : 0);
    for (let dx = -reach; dx <= reach; dx++) {
      for (let dy = -reach; dy <= reach; dy++) {
        if (Math.abs(dx) + Math.abs(dy) > reach) continue;
        const x = player.x + dx;
        const y = player.y + dy;
        if (inBounds(x, y)) threat.set(tileKey(x, y), (threat.get(tileKey(x, y)) ?? 0) + 1);
      }
    }
  }
  return threat;
}

/**
 * True walking distance (terrain costs, rivers blocked) from the nearest
 * player to every tile, so advancing enemies route over bridges and around
 * rivers instead of pacing on the wrong bank.
 */
function distanceField(battle, players) {
  const dist = new Map();
  const frontier = [];
  for (const player of players) {
    dist.set(tileKey(player.x, player.y), 0);
    frontier.push({ x: player.x, y: player.y, cost: 0 });
  }
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const current = frontier.shift();
    if (current.cost > (dist.get(tileKey(current.x, current.y)) ?? Infinity)) continue;
    for (const [dx, dy] of DIRS) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = terrainAt(battle.map, nx, ny);
      if (terrain.impassable) continue;
      const cost = current.cost + terrain.moveCost;
      const key = tileKey(nx, ny);
      if (cost >= (dist.get(key) ?? Infinity)) continue;
      dist.set(key, cost);
      frontier.push({ x: nx, y: ny, cost });
    }
  }
  return dist;
}

function scoreAttackTile(battle, enemy, spot, target, forecastFn, threat) {
  const ghost = { ...enemy, x: spot.x, y: spot.y };
  const forecast = forecastFn(battle, ghost, target, {});
  let score = forecast.damage * (forecast.hit / 100) * 2;
  if (forecast.damage >= target.hp) score += 60; // secure the kill
  score += (1 - target.hp / target.maxHp) * 18; // prefer the wounded
  if (target.classId === 'cleric') score += 16; // silence the healer
  if (target.classId === 'mage' || target.classId === 'archer') score += 8;
  // Expected counter pain; a killing blow only draws one when it misses.
  const counterChance = forecast.damage >= target.hp ? 1 - forecast.hit / 100 : 1;
  score -= forecast.counterDamage * (forecast.counterHit / 100) * counterChance * 1.1;
  if (forecast.counterDamage >= enemy.hp && counterChance > 0.5) score -= 35; // do not trade your life cheaply
  const terrain = terrainAt(battle.map, spot.x, spot.y);
  score += terrain.defense * 3 + terrain.evasion / 8; // stand in cover
  if (terrain.highGround && enemy.rangeMax > 1) score += 5; // shoot farther, hit harder
  // Ranged enemies keep their distance instead of stepping into counter range.
  const dist = manhattan(spot.x, spot.y, target.x, target.y);
  if (enemy.rangeMax > 1) score += Math.min(dist, 3) * 2.5;
  // Ending the turn where the whole squad can hit back is a bad trade.
  score -= Math.min(threat.get(tileKey(spot.x, spot.y)) ?? 0, 4) * 2.2;
  score -= spot.cost * 0.4;
  return score;
}

/**
 * Pick one enemy's whole action: the best (tile, target) attack it can make,
 * a retreat to cover when badly wounded with no kill on offer, or a move
 * that closes on the squad along real paths while favouring cover.
 */
export function chooseEnemyAction(battle, enemy, forecastFn) {
  const reachable = computeReachable(battle, enemy);
  const players = battle.units.filter((u) => u.alive && u.side === 'player');
  const threat = threatMap(battle);
  let best = null;
  for (const spot of reachable.values()) {
    for (const target of players) {
      if (!canAttackFrom(battle, enemy, target, spot.x, spot.y)) continue;
      const score = scoreAttackTile(battle, enemy, spot, target, forecastFn, threat);
      if (!best || score > best.score) best = { kind: 'attack', spot, target, score };
    }
  }
  const field = distanceField(battle, players);
  const coverScore = (spot) => {
    const terrain = terrainAt(battle.map, spot.x, spot.y);
    return terrain.defense * 3 + terrain.evasion / 8
      - Math.min(threat.get(tileKey(spot.x, spot.y)) ?? 0, 4) * 2.5;
  };
  // Badly wounded and nothing worth dying for: fall back to cover.
  const wounded = enemy.hp <= enemy.maxHp * 0.35;
  const bestIsKill = best && forecastFn(battle, { ...enemy, x: best.spot.x, y: best.spot.y }, best.target, {}).damage >= best.target.hp;
  if (wounded && !enemy.boss && (!best || (best.score < 6 && !bestIsKill))) {
    let retreat = null;
    for (const spot of reachable.values()) {
      const away = Math.min(field.get(tileKey(spot.x, spot.y)) ?? 12, 12);
      const score = away * 3 + coverScore(spot) - spot.cost * 0.2;
      if (!retreat || score > retreat.score) retreat = { kind: 'move', spot, score };
    }
    if (retreat && (retreat.spot.x !== enemy.x || retreat.spot.y !== enemy.y)) return retreat;
  }
  if (best) return best;
  let bestMove = null;
  for (const spot of reachable.values()) {
    const walk = field.get(tileKey(spot.x, spot.y)) ?? 99;
    // The boss anchors on strong ground instead of chasing across the map.
    const anchor = enemy.boss ? coverScore(spot) * 1.6 : 0;
    const score = -walk * 10 + coverScore(spot) + anchor - spot.cost * 0.2;
    if (!bestMove || score > bestMove.score) bestMove = { kind: 'move', spot, score };
  }
  return bestMove ?? { kind: 'wait', spot: { x: enemy.x, y: enemy.y, path: [{ x: enemy.x, y: enemy.y }] } };
}

export { COLS, ROWS };
