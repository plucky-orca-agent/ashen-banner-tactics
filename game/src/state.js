// Battle state, combat maths and turn bookkeeping for Ashen Banner.
import { DIFFICULTIES, clamp, manhattan } from './config.js';
import { terrainAt } from './terrain.js';
import { createUnit, applyLevelUp } from './units.js';
import { canAttackFrom } from './ai.js';

/** Start a mission: place the persistent squad and spawn scaled enemies. */
export function createBattle(mission, squad, difficultyId, rng) {
  const difficulty = DIFFICULTIES[difficultyId] ?? DIFFICULTIES.normal;
  mission.playerSpawns.forEach(([x, y], index) => {
    const unit = squad[index];
    unit.x = x; unit.y = y;
    unit.displayX = x; unit.displayY = y;
    unit.alive = true;
    unit.hp = unit.maxHp;
    unit.acted = false;
    unit.guarding = false;
    unit.skill.readyIn = 0;
    unit.fade = 1;
  });
  const enemies = mission.enemies.map((spawn) => {
    const unit = createUnit({ ...spawn, side: 'enemy' });
    unit.maxHp = Math.round(unit.maxHp * difficulty.enemyHp);
    unit.hp = unit.maxHp;
    unit.atk = Math.max(1, unit.atk + difficulty.enemyAtk);
    return unit;
  });
  return {
    mission,
    map: mission.map,
    units: [...squad, ...enemies],
    squad,
    difficultyId,
    rng,
    round: 1,
    phase: 'player',
    log: [`${mission.title} — ${mission.objective}.`],
    stats: { unitsLost: 0, enemiesDefeated: 0, damageDealt: 0, healingDone: 0 },
    outcome: null,
  };
}

export const livingUnits = (battle, side) => battle.units.filter((u) => u.alive && u.side === side);
export const unitAt = (battle, x, y) => battle.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;

export function addLog(battle, text) {
  battle.log.unshift(text);
  battle.log = battle.log.slice(0, 7);
}

function strikeNumbers(battle, attacker, defender, options) {
  const defenderTerrain = terrainAt(battle.map, defender.x, defender.y);
  const attackerTerrain = terrainAt(battle.map, attacker.x, attacker.y);
  const terrainDefense = options.ignoreTerrain ? 0 : defenderTerrain.defense;
  const guardBonus = defender.guarding ? 4 : 0;
  const power = attacker.atk + (options.power ?? 0);
  const damage = Math.max(1, power - defender.def - terrainDefense - guardBonus);
  let hit = 82 + (attacker.spd - defender.spd) * 3 - defenderTerrain.evasion;
  if (attackerTerrain.highGround && attacker.rangeMax > 1) hit += 10;
  if (options.accuracy) hit += options.accuracy;
  hit = clamp(Math.round(hit), 35, 100);
  const crit = clamp(attacker.crit + Math.max(0, attacker.spd - defender.spd), 0, 45);
  return { damage, hit, crit, defenderTerrain, attackerTerrain };
}

/** The numbers shown in the forecast panel before a strike is confirmed. */
export function forecastCombat(battle, attacker, defender, options = {}) {
  const strike = strikeNumbers(battle, attacker, defender, options);
  let counterDamage = 0;
  let counterHit = 0;
  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const defenderCanCounter = defender.alive
    && dist >= defender.rangeMin
    && canAttackFrom(battle, defender, attacker);
  if (defenderCanCounter) {
    // A lethal-looking strike still draws a counter when it misses, so the
    // forecast reports the counter either way and flags the condition.
    const counter = strikeNumbers(battle, defender, attacker, {});
    counterDamage = counter.damage;
    counterHit = counter.hit;
  }
  return {
    ...strike,
    critDamage: Math.round(strike.damage * 1.6),
    lethal: strike.damage >= defender.hp,
    counterDamage,
    counterHit,
    counterLethal: counterDamage >= attacker.hp,
    counterOnlyIfSurvives: defenderCanCounter && strike.damage >= defender.hp,
    defenderCanCounter,
  };
}

/**
 * Resolve one strike (and a possible counter). Returns event records the
 * presentation layer turns into floating numbers, sounds and log lines.
 */
export function resolveCombat(battle, attacker, defender, options = {}) {
  const events = [];
  const forecast = forecastCombat(battle, attacker, defender, options);
  const roll = battle.rng() * 100;
  if (roll > forecast.hit) {
    const reason = forecast.defenderTerrain.evasion >= 15
      ? `Miss — ${forecast.defenderTerrain.name.toLowerCase()} cover!`
      : 'Miss!';
    events.push({ type: 'miss', unit: defender, text: reason, attacker });
    addLog(battle, `${attacker.name} missed ${defender.name} (${forecast.hit}% hit).`);
  } else {
    const isCrit = battle.rng() * 100 < forecast.crit;
    const damage = isCrit ? Math.round(forecast.damage * 1.6) : forecast.damage;
    defender.hp = Math.max(0, defender.hp - damage);
    defender.flash = 1;
    attacker.damageDealt += damage;
    if (attacker.side === 'player') battle.stats.damageDealt += damage;
    events.push({ type: isCrit ? 'crit' : 'hit', unit: defender, amount: damage, attacker });
    addLog(battle, `${attacker.name} hit ${defender.name} for ${damage}${isCrit ? ' — CRITICAL!' : ''}.`);
    awardXp(battle, attacker, defender.hp <= 0 ? 34 : 14, events);
    if (defender.hp <= 0) killUnit(battle, defender, attacker, events);
  }
  if (defender.alive && forecast.defenderCanCounter && !options.noCounter) {
    const counter = forecastCombat(battle, defender, attacker, {});
    if (battle.rng() * 100 <= counter.hit) {
      const damage = counter.damage;
      attacker.hp = Math.max(0, attacker.hp - damage);
      attacker.flash = 1;
      defender.damageDealt += damage;
      events.push({ type: 'counter', unit: attacker, amount: damage, attacker: defender });
      addLog(battle, `${defender.name} countered ${attacker.name} for ${damage}.`);
      awardXp(battle, defender, attacker.hp <= 0 ? 34 : 10, events);
      if (attacker.hp <= 0) killUnit(battle, attacker, defender, events);
    } else {
      events.push({ type: 'miss', unit: attacker, text: 'Counter missed!', attacker: defender });
      addLog(battle, `${defender.name}'s counter missed ${attacker.name}.`);
    }
  }
  checkOutcome(battle);
  return events;
}

export function healUnit(battle, healer, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  healer.healingDone += healed;
  battle.stats.healingDone += healed;
  addLog(battle, `${healer.name} healed ${target.name} for ${healed} HP.`);
  const events = [{ type: 'heal', unit: target, amount: healed, attacker: healer }];
  awardXp(battle, healer, 16, events);
  return events;
}

export function awardXp(battle, unit, amount, events) {
  if (unit.side !== 'player' || !unit.alive) return;
  unit.xp += amount;
  while (unit.xp >= 100) {
    unit.xp -= 100;
    const summary = applyLevelUp(unit);
    events.push({ type: 'levelup', unit, text: `${unit.name} reached Lv ${unit.level}! ${summary}` });
    addLog(battle, `${unit.name} reached level ${unit.level} (${summary}).`);
  }
}

function killUnit(battle, unit, killer, events) {
  unit.alive = false;
  unit.hp = 0;
  killer.kills += 1;
  if (unit.side === 'player') battle.stats.unitsLost += 1;
  else battle.stats.enemiesDefeated += 1;
  events.push({ type: 'death', unit, attacker: killer });
  addLog(battle, `${unit.name} has fallen.`);
}

/** Victory / defeat checks for the three objective kinds. */
export function checkOutcome(battle) {
  if (battle.outcome) return battle.outcome;
  const playersAlive = livingUnits(battle, 'player').length;
  const enemiesAlive = livingUnits(battle, 'enemy').length;
  if (playersAlive === 0) battle.outcome = 'defeat';
  else if (battle.mission.objectiveKind === 'boss') {
    const boss = battle.units.find((u) => u.boss);
    if (boss && !boss.alive) battle.outcome = 'victory';
  } else if (enemiesAlive === 0) battle.outcome = 'victory';
  if (!battle.outcome && battle.mission.objectiveKind === 'reach') {
    const gateReached = livingUnits(battle, 'player').some(
      (u) => terrainAt(battle.map, u.x, u.y).gate,
    );
    if (gateReached) battle.outcome = 'victory';
  }
  return battle.outcome;
}

/** Begin a fresh player phase: refresh actions, tick skill cooldowns. */
export function startPlayerPhase(battle) {
  battle.phase = 'player';
  for (const unit of battle.units) {
    if (!unit.alive) continue;
    unit.acted = false;
    if (unit.side === 'player') {
      unit.guarding = false;
      unit.skill.readyIn = Math.max(0, unit.skill.readyIn - 1);
    }
  }
}

export function tickEnemyCooldowns(battle) {
  for (const unit of livingUnits(battle, 'enemy')) {
    unit.guarding = false;
    unit.skill.readyIn = Math.max(0, unit.skill.readyIn - 1);
  }
}

/** The squad member with the strongest contribution, for the result screen. */
export function pickMvp(battle) {
  return [...battle.squad].sort(
    (a, b) => (b.damageDealt + b.healingDone + b.kills * 12)
      - (a.damageDealt + a.healingDone + a.kills * 12),
  )[0];
}
