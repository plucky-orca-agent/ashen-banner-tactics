// Ashen Banner — boot, screens, turn flow, animations and screenshot scenes.
import { COLS, DIFFICULTIES, ROWS, TILE, makeRng, tileKey, wait } from './config.js';
import { MISSIONS } from './missions.js';
import { createSquad } from './units.js';
import {
  addLog, checkOutcome, createBattle, forecastCombat, healUnit, livingUnits,
  pickMvp, resolveCombat, startPlayerPhase, tickEnemyCooldowns, unitAt,
} from './state.js';
import { canAttackFrom, chooseEnemyAction, computeAttackTiles, computeReachable } from './ai.js';
import { drawBattle } from './render.js';
import {
  hideBanner, hideForecast, setHint, showBanner, showForecast, showTerrainCard,
  showUnitCard, updateHud, updateLog, updateTurnOrder,
} from './ui.js';
import { eventToTile, keyAction } from './input.js';
import * as sfx from './audio.js';

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') ?? 1) || 1;

const campaign = {
  difficultyId: 'normal',
  missionIndex: 0,
  squad: createSquad(),
  attempts: 0, // retries reshuffle combat luck instead of replaying it
  snapshot: null, // squad as it entered the current mission (retry restores it)
  get difficultyLabel() { return DIFFICULTIES[this.difficultyId].label; },
};

let battle = null;
let screen = 'title'; // title | howto | intro | battle | between | result
let interaction = 'idle'; // idle | selected | moved | targeting
let selected = null;
let reachable = null;
let preMove = null;
let targeting = null; // { action, targets: Map<serial, unit>, forecastTarget }
let busy = false;
let howtoReturn = 'title';
let endTurnArmed = false; // first End Turn press with ready units asks, second confirms
let dangerCacheKey = null;
let bannerToken = 0;

const view = {
  selected: null,
  moveTiles: null,
  attackTiles: null,
  healTiles: null,
  dangerMoveTiles: null,
  dangerAttackTiles: null,
  pathPreview: null,
  pathCost: null,
  cursor: { x: 1, y: 7 },
  targetUnit: null,
  floaters: [],
  particles: [],
  projectiles: [],
  shake: 0,
};

/* ------------------------------------------------------------------ setup */

function freshBattle(missionIndex) {
  const rng = makeRng(seed * 7919 + missionIndex * 104729 + campaign.attempts * 9973);
  return createBattle(MISSIONS[missionIndex], campaign.squad, campaign.difficultyId, rng);
}

function snapshotSquad() {
  campaign.snapshot = campaign.squad.map((unit) => ({
    level: unit.level, xp: unit.xp, maxHp: unit.maxHp,
    atk: unit.atk, def: unit.def, spd: unit.spd,
    kills: unit.kills, damageDealt: unit.damageDealt, healingDone: unit.healingDone,
  }));
}

function restoreSquadSnapshot() {
  if (!campaign.snapshot) return;
  campaign.squad.forEach((unit, i) => Object.assign(unit, campaign.snapshot[i]));
}

function resetInteraction() {
  interaction = 'idle';
  selected = null;
  reachable = null;
  preMove = null;
  targeting = null;
  view.selected = null;
  view.moveTiles = null;
  view.attackTiles = null;
  view.healTiles = null;
  view.dangerMoveTiles = null;
  view.dangerAttackTiles = null;
  dangerCacheKey = null;
  view.pathPreview = null;
  view.pathCost = null;
  view.targetUnit = null;
  endTurnArmed = false;
  hideForecast();
  document.getElementById('action-menu').classList.add('hidden');
  document.getElementById('btn-undo').disabled = true;
}

function refreshUI() {
  if (!battle) return;
  updateHud(battle, campaign);
  updateTurnOrder(battle, selected);
  updateLog(battle);
  showUnitCard(targeting?.forecastTarget ?? selected ?? unitAt(battle, view.cursor.x, view.cursor.y), battle);
  showTerrainCard(battle, view.cursor.x, view.cursor.y);
  const endTurn = document.getElementById('btn-end-turn');
  endTurn.disabled = screen !== 'battle' || battle.phase !== 'player' || busy;
  endTurn.textContent = endTurnArmed ? '⚠ End Turn? Units still ready — press again' : 'End Turn (E)';
  endTurn.classList.toggle('armed', endTurnArmed);
  document.getElementById('btn-restart').disabled = screen !== 'battle' || busy;
  document.getElementById('btn-how').disabled = screen !== 'battle' || busy;
}

/* ---------------------------------------------------------------- screens */

function squadShowcaseHtml(mode = 'roster') {
  return `<div class="squad-showcase">${campaign.squad.map((unit) => {
    const range = unit.rangeMin === unit.rangeMax ? `${unit.rangeMax}` : `${unit.rangeMin}–${unit.rangeMax}`;
    const detail = mode === 'result'
      ? `<small>${unit.kills} kills · ${unit.damageDealt} dmg${unit.healingDone ? ` · ${unit.healingDone} healed` : ''}</small>`
      : `<small>HP ${unit.maxHp} · ATK ${unit.atk} · RNG ${range} · MOV ${unit.move}</small><small>★ ${unit.skill.name}</small>`;
    return `
    <div class="squad-card">
      <span class="unit-badge" style="background:${unit.color}">${unit.glyph}</span>
      <b>${unit.name}</b><span>Lv ${unit.level} ${unit.className}</span>
      ${detail}
    </div>`;
  }).join('')}</div>`;
}

function showOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
}
function hideOverlay() {
  overlay.classList.add('hidden');
  overlay.innerHTML = '';
}

function showTitle() {
  screen = 'title';
  resetInteraction();
  const difficultyButtons = Object.entries(DIFFICULTIES).map(([id, diff]) => `
    <button data-difficulty="${id}" class="${campaign.difficultyId === id ? 'selected' : ''}"
      title="${diff.note}">${diff.label}</button>`).join('');
  showOverlay(`
    <div class="overlay-card">
      <p class="kicker">A TURN-BASED TACTICS CAMPAIGN</p>
      <h2 class="game-title">ASHEN<br>BANNER</h2>
      <p class="subtitle">Five banner-bearers. Three missions. Cover, high ground and nerve decide every fight.</p>
      ${squadShowcaseHtml()}
      <div class="difficulty-row">${difficultyButtons}</div>
      <p class="difficulty-note">${DIFFICULTIES[campaign.difficultyId].note}</p>
      <div class="overlay-actions">
        <button id="ov-start" class="primary">▶ Start Campaign</button>
        <button id="ov-how">How to Play</button>
      </div>
    </div>`);
  overlay.querySelectorAll('[data-difficulty]').forEach((button) => {
    button.addEventListener('click', () => {
      campaign.difficultyId = button.dataset.difficulty;
      sfx.playSelect();
      showTitle();
    });
  });
  document.getElementById('ov-start').addEventListener('click', () => {
    campaign.squad = createSquad();
    campaign.missionIndex = 0;
    campaign.attempts = 0;
    campaign.snapshot = null;
    sfx.playBanner();
    startMission(0, true);
  });
  document.getElementById('ov-how').addEventListener('click', () => showHowTo('title'));
  setHint('Choose a difficulty and start the campaign.');
  refreshUI();
}

function showHowTo(returnTo) {
  howtoReturn = returnTo;
  screen = 'howto';
  showOverlay(`
    <div class="overlay-card">
      <p class="kicker">FIELD MANUAL</p>
      <h2>How to Play</h2>
      <div class="how-grid">
        <p><b>Move:</b> click a blue unit — blue tiles are movement, hatched red tiles are attack reach, and the gold path shows its move cost. Click a blue tile to move (U undoes). Hover any foe to see where it can move and strike.</p>
        <p><b>Fight:</b> after moving, pick Attack, Skill, Heal or Wait (keys 1–4). The forecast shows damage, the HP bar before → after, hit %, crit damage, lethal blows and the counterattack. Clicking a foe already in range jumps straight to the forecast.</p>
        <p><b>Terrain:</b> forest and forts give DEF + evasion; high ground extends ranged units by +1 range and +10 hit; rivers block movement.</p>
        <p><b>Classes:</b> Knight tanks, Lancer charges, Archer shoots 2–3 (no close counter), Mage splashes with Ember Nova, Cleric heals.</p>
        <p><b>Grow:</b> hits, kills and heals earn XP. Level-ups raise stats and carry through all 3 missions; the squad heals between missions.</p>
        <p><b>Keys:</b> arrows/WASD cursor, Enter confirm, Tab next unit, 1–4 actions, Esc cancel, E end turn (press twice while units are ready), U undo, M mute.</p>
      </div>
      <div class="overlay-actions"><button id="ov-back" class="primary">Back</button></div>
    </div>`);
  document.getElementById('ov-back').addEventListener('click', () => {
    if (howtoReturn === 'title') showTitle();
    else { screen = 'battle'; hideOverlay(); refreshUI(); }
  });
}

function startMission(index, withIntro, restore = false) {
  campaign.missionIndex = index;
  if (restore) {
    // Restart / retry: the squad re-enters exactly as it first arrived —
    // no keeping levels farmed from a failed attempt.
    restoreSquadSnapshot();
    campaign.attempts += 1;
  } else if (withIntro) {
    snapshotSquad();
  }
  battle = freshBattle(index);
  resetInteraction();
  view.floaters = [];
  view.particles = [];
  view.projectiles = [];
  view.cursor = { ...battle.squad[0] };
  if (withIntro) {
    screen = 'intro';
    showOverlay(`
      <div class="overlay-card">
        <p class="kicker">${battle.mission.title.toUpperCase()}</p>
        <h2>${battle.mission.shortTitle}</h2>
        <p class="body">${battle.mission.intro}</p>
        <p class="body"><b>Objective:</b> ${battle.mission.objective} · <b>Foes:</b> ${battle.mission.enemies.length} · <b>Difficulty:</b> ${campaign.difficultyLabel}</p>
        ${squadShowcaseHtml()}
        <div class="overlay-actions"><button id="ov-begin" class="primary">⚑ Begin Mission</button></div>
      </div>`);
    document.getElementById('ov-begin').addEventListener('click', beginBattle);
    setHint(`${battle.mission.title} — ${battle.mission.objective}.`);
  } else {
    beginBattle();
  }
  refreshUI();
}

async function beginBattle() {
  screen = 'battle';
  hideOverlay();
  resetInteraction();
  setHint('Your move: select a blue unit (Tab cycles).');
  bannerToken += 1;
  showBanner('PLAYER PHASE', `${battle.mission.shortTitle} · Round ${battle.round}`);
  sfx.playBanner();
  refreshUI();
  await wait(1100);
  hideBanner();
}

function showBetweenMissions() {
  screen = 'between';
  const next = MISSIONS[campaign.missionIndex + 1];
  showOverlay(`
    <div class="overlay-card">
      <p class="kicker">THE BANNER MARCHES ON</p>
      <h2>Camp — Squad Recovered</h2>
      <p class="subtitle">Wounds are bound and levels kept. Next: ${next.title}.</p>
      ${squadShowcaseHtml()}
      <div class="overlay-actions"><button id="ov-next" class="primary">⚑ ${next.shortTitle}</button></div>
    </div>`);
  document.getElementById('ov-next').addEventListener('click', () => startMission(campaign.missionIndex + 1, true));
  refreshUI();
}

function showResult() {
  screen = 'result';
  resetInteraction();
  const victory = battle.outcome === 'victory';
  const isFinal = campaign.missionIndex >= MISSIONS.length - 1;
  const mvp = pickMvp(battle);
  const title = !victory ? 'DEFEAT' : isFinal ? 'CAMPAIGN COMPLETE!' : 'VICTORY!';
  const subtitle = !victory
    ? 'The banner falls… but embers can be rekindled.'
    : isFinal
      ? 'The Ashen Gate stands open. The banner flies again.'
      : `${battle.mission.shortTitle} is won. The road goes on.`;
  const actions = victory && !isFinal
    ? '<button id="ov-continue" class="primary">▶ March On</button><button id="ov-title">Title</button>'
    : victory
      ? '<button id="ov-again" class="primary">▶ Play Again</button><button id="ov-title">Title</button>'
      : '<button id="ov-retry" class="primary">↻ Retry Mission</button><button id="ov-title">Title</button>';
  showOverlay(`
    <div class="overlay-card">
      <p class="kicker">${battle.mission.title.toUpperCase()}</p>
      <h2>${title}</h2>
      <p class="subtitle">${subtitle}</p>
      <div class="result-stats">
        <div><span>Rounds</span><b>${battle.round}</b></div>
        <div><span>Foes Felled</span><b>${battle.stats.enemiesDefeated}</b></div>
        <div><span>Units Lost</span><b>${battle.stats.unitsLost}</b></div>
        <div><span>Damage Dealt</span><b>${battle.stats.damageDealt}</b></div>
      </div>
      <p class="mvp-line">★ MVP: ${mvp.name} the ${mvp.className} — ${mvp.kills} kills, ${mvp.damageDealt} damage, ${mvp.healingDone} healing</p>
      ${squadShowcaseHtml('result')}
      <div class="overlay-actions">${actions}</div>
    </div>`);
  document.getElementById('ov-continue')?.addEventListener('click', showBetweenMissions);
  document.getElementById('ov-retry')?.addEventListener('click', () => startMission(campaign.missionIndex, false, true));
  document.getElementById('ov-again')?.addEventListener('click', () => {
    campaign.squad = createSquad();
    campaign.attempts = 0;
    campaign.snapshot = null;
    battle = freshBattle(0);
    campaign.missionIndex = 0;
    arrangeBackdrop();
    showTitle();
  });
  document.getElementById('ov-title')?.addEventListener('click', () => {
    campaign.squad = createSquad();
    campaign.missionIndex = 0;
    campaign.attempts = 0;
    campaign.snapshot = null;
    battle = freshBattle(0);
    arrangeBackdrop();
    showTitle();
  });
  if (victory) sfx.playVictory();
  refreshUI();
}

/* ------------------------------------------------------------- selection */

function selectUnit(unit) {
  selected = unit;
  view.selected = unit;
  interaction = 'selected';
  endTurnArmed = false;
  preMove = { x: unit.x, y: unit.y };
  reachable = computeReachable(battle, unit);
  view.moveTiles = new Set(reachable.keys());
  view.attackTiles = computeAttackTiles(battle, unit, reachable);
  view.healTiles = null;
  view.dangerMoveTiles = null;
  view.dangerAttackTiles = null;
  dangerCacheKey = null;
  view.pathPreview = null;
  view.pathCost = null;
  view.cursor = { x: unit.x, y: unit.y };
  sfx.playSelect();
  setHint(`${unit.name}: click a blue tile to move, or click ${unit.name} again to act in place.`);
  refreshUI();
}

function clearSelection() {
  resetInteraction();
  setHint('Select a blue unit (Tab cycles to the next ready unit).');
  refreshUI();
}

function targetsFor(unit, action) {
  const targets = new Map();
  if (action === 'heal') {
    for (const ally of livingUnits(battle, 'player')) {
      const dist = Math.abs(ally.x - unit.x) + Math.abs(ally.y - unit.y);
      if (dist <= 1 && ally.hp < ally.maxHp) targets.set(ally.serial, ally);
    }
  } else {
    for (const enemy of livingUnits(battle, 'enemy')) {
      if (canAttackFrom(battle, unit, enemy)) targets.set(enemy.serial, enemy);
    }
  }
  return targets;
}

function openActionMenu() {
  interaction = 'moved';
  view.moveTiles = null;
  view.attackTiles = null;
  view.pathPreview = null;
  const unit = selected;
  const menu = document.getElementById('action-menu');
  const buttons = document.getElementById('action-buttons');
  document.getElementById('action-title').textContent = `${unit.name} — choose an action`;
  const attackTargets = targetsFor(unit, 'attack');
  const healTargets = unit.classId === 'cleric' ? targetsFor(unit, 'heal') : new Map();
  const skillReady = unit.skill.readyIn <= 0;
  const skillNeedsTarget = ['attack', 'nova'].includes(unit.skill.kind);
  const skillTargets = skillNeedsTarget ? targetsFor(unit, 'skill') : new Map();
  const choices = [];
  if (attackTargets.size) choices.push({ id: 'attack', label: '⚔ Attack', sub: `${attackTargets.size} target${attackTargets.size > 1 ? 's' : ''} in range` });
  if (healTargets.size) choices.push({ id: 'heal', label: '✚ Heal (10 HP)', sub: `${healTargets.size} wounded ${healTargets.size > 1 ? 'allies' : 'ally'} adjacent` });
  if (skillReady && (!skillNeedsTarget || skillTargets.size)) {
    choices.push({ id: 'skill', label: `★ ${unit.skill.name}`, sub: unit.skill.blurb });
  } else if (!skillReady) {
    choices.push({ id: 'skill-off', label: `★ ${unit.skill.name}`, sub: `Ready in ${unit.skill.readyIn} round${unit.skill.readyIn > 1 ? 's' : ''}`, disabled: true });
  }
  choices.push({ id: 'wait', label: '⏳ Wait', sub: 'End this unit’s turn here' });
  buttons.innerHTML = choices.map((choice, i) => `
    <button class="action-choice" data-action="${choice.id}" ${choice.disabled ? 'disabled' : ''}>
      <span class="action-key">${i + 1}</span> ${choice.label}<small>${choice.sub}</small>
    </button>`).join('');
  menu.classList.remove('hidden');
  buttons.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => chooseAction(button.dataset.action));
  });
  document.getElementById('btn-undo').disabled = !(preMove && (preMove.x !== unit.x || preMove.y !== unit.y));
  setHint(`${unit.name} moved. Choose an action, or Undo Move to take it back.`);
  refreshUI();
}

function closeActionMenu() {
  document.getElementById('action-menu').classList.add('hidden');
  document.getElementById('btn-undo').disabled = true;
}

async function chooseAction(action) {
  if (busy || !selected) return;
  const unit = selected;
  if (action === 'wait') {
    addLog(battle, `${unit.name} waits.`);
    finishUnitAction(unit);
    return;
  }
  if (action === 'skill' && unit.skill.kind === 'guard') {
    unit.guarding = true;
    unit.skill.readyIn = unit.skill.cooldown;
    addLog(battle, `${unit.name} raises a Shield Wall (+4 DEF).`);
    addFloater(unit, 'SHIELD WALL', '#9cc4f5', 22);
    ringPulse(unit, 'rgba(140,200,255,0.9)');
    sfx.playBanner();
    finishUnitAction(unit);
    return;
  }
  if (action === 'skill' && unit.skill.kind === 'renewal') {
    const allies = livingUnits(battle, 'player').filter(
      (ally) => ally !== unit
        && Math.abs(ally.x - unit.x) + Math.abs(ally.y - unit.y) <= 1 && ally.hp < ally.maxHp,
    );
    if (!allies.length) { setHint('Renewal: no wounded ally beside Mira — skill not spent.'); return; }
    unit.skill.readyIn = unit.skill.cooldown;
    busy = true;
    closeActionMenu();
    for (const ally of allies) presentEvents(healUnit(battle, unit, ally, 8));
    sfx.playHeal();
    await wait(650);
    busy = false;
    finishUnitAction(unit);
    return;
  }
  beginTargeting(action);
}

function beginTargeting(action) {
  const unit = selected;
  const targets = targetsFor(unit, action === 'skill' ? 'skill' : action);
  if (!targets.size) return;
  interaction = 'targeting';
  targeting = { action, targets, forecastTarget: null };
  closeActionMenu();
  const tiles = new Set([...targets.values()].map((t) => tileKey(t.x, t.y)));
  if (action === 'heal') { view.healTiles = tiles; view.attackTiles = null; }
  else { view.attackTiles = tiles; view.healTiles = null; }
  const first = [...targets.values()][0];
  previewTarget(first);
  setHint(action === 'heal'
    ? 'Hover a wounded ally to preview, click to heal. Esc to go back.'
    : 'Hover a highlighted foe for the forecast, click to strike. Esc to go back.');
  refreshUI();
}

function skillOptions(unit, action) {
  if (action !== 'skill') return {};
  return {
    power: unit.skill.power ?? 0,
    ignoreTerrain: Boolean(unit.skill.ignoreTerrain),
    accuracy: unit.classId === 'archer' ? 15 : 0,
  };
}

function previewTarget(target) {
  if (!targeting || !selected) return;
  targeting.forecastTarget = target;
  view.targetUnit = target;
  view.cursor = { x: target.x, y: target.y };
  if (targeting.action === 'heal') {
    hideForecast();
    setHint(`Heal ${target.name} for ${Math.min(10, target.maxHp - target.hp)} HP — click again to confirm.`);
  } else {
    const forecast = forecastCombat(battle, selected, target, skillOptions(selected, targeting.action));
    showForecast(selected, target, forecast, targeting.action === 'skill' ? selected.skill.name : null);
  }
  showUnitCard(target, battle);
  updateTurnOrder(battle, selected);
}

async function confirmTarget(target) {
  const unit = selected;
  const action = targeting.action;
  busy = true;
  hideForecast();
  view.attackTiles = null;
  view.healTiles = null;
  view.targetUnit = null;
  if (action === 'heal') {
    presentEvents(healUnit(battle, unit, target, 10));
    sfx.playHeal();
    await wait(650);
  } else if (action === 'skill' && unit.skill.kind === 'nova') {
    unit.skill.readyIn = unit.skill.cooldown;
    addFloater(unit, 'EMBER NOVA', '#ffb35c', 24);
    await executeAttack(unit, target, skillOptions(unit, 'skill'));
    const splash = livingUnits(battle, 'enemy').filter(
      (enemy) => enemy !== target && Math.abs(enemy.x - target.x) + Math.abs(enemy.y - target.y) <= 1,
    );
    for (const enemy of splash) {
      if (!enemy.alive) continue;
      const events = resolveCombat(battle, unit, enemy, { power: -2, noCounter: true, accuracy: 30 });
      presentEvents(events);
      await wait(420);
    }
  } else {
    if (action === 'skill') unit.skill.readyIn = unit.skill.cooldown;
    await executeAttack(unit, target, skillOptions(unit, action));
  }
  busy = false;
  finishUnitAction(unit);
}

function finishUnitAction(unit) {
  unit.acted = true;
  closeActionMenu();
  resetInteraction();
  if (checkOutcome(battle)) { endBattleSoon(); return; }
  const ready = battle.squad.filter((u) => u.alive && !u.acted).length;
  setHint(ready ? `${ready} unit${ready > 1 ? 's' : ''} still ready. Select one, or End Turn.` : 'All units have acted — End Turn when ready.');
  refreshUI();
}

async function endBattleSoon() {
  busy = true;
  refreshUI();
  await wait(900);
  busy = false;
  showResult();
}

/* -------------------------------------------------------------- animation */

function addFloater(unit, text, color, size = 24) {
  view.floaters.push({
    x: (unit.displayX + 0.5) * TILE,
    y: unit.displayY * TILE + 6,
    text, color, size, age: 0, life: 1300,
  });
}

function burst(unit, color, count, { shape = 'dot', speed = 0.16, life = 520, size = 3 } = {}) {
  const cx = (unit.displayX + 0.5) * TILE;
  const cy = (unit.displayY + 0.5) * TILE;
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const velocity = speed * (0.4 + Math.random() * 0.9);
    view.particles.push({
      x: cx, y: cy,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity - 0.05,
      age: 0, life: life * (0.7 + Math.random() * 0.6),
      color, size: size * (0.7 + Math.random() * 0.7), shape,
    });
  }
}

function ringPulse(unit, color) {
  view.particles.push({
    x: (unit.displayX + 0.5) * TILE,
    y: (unit.displayY + 0.5) * TILE + 16,
    vx: 0, vy: 0, age: 0, life: 480, color, size: 8, shape: 'ring',
  });
}

function presentEvents(events) {
  for (const event of events) {
    if (event.type === 'hit') {
      addFloater(event.unit, `-${event.amount}`, '#ffffff', 27);
      burst(event.unit, '#ffd76a', 9, { shape: 'spark' });
      sfx.playHit();
    } else if (event.type === 'crit') {
      addFloater(event.unit, `CRIT -${event.amount}!`, '#ffd76a', 32);
      burst(event.unit, '#ffb35c', 18, { shape: 'spark', speed: 0.24, life: 650 });
      ringPulse(event.unit, 'rgba(255,215,106,0.9)');
      view.shake = 9;
      sfx.playCrit();
    } else if (event.type === 'counter') {
      addFloater(event.unit, `-${event.amount}`, '#ffb35c', 24);
      burst(event.unit, '#ffb35c', 7, { shape: 'spark' });
      sfx.playHit();
    } else if (event.type === 'miss') {
      addFloater(event.unit, event.text, '#cfe3ff', 19);
      sfx.playMiss();
    } else if (event.type === 'heal') {
      addFloater(event.unit, `+${event.amount} HP`, '#7be495', 25);
      for (let i = 0; i < 7; i++) {
        view.particles.push({
          x: (event.unit.displayX + 0.5) * TILE + (Math.random() - 0.5) * 36,
          y: (event.unit.displayY + 0.5) * TILE + 14,
          vx: 0, vy: -0.07 - Math.random() * 0.05,
          age: 0, life: 750, color: '#7be495', size: 3, shape: 'cross',
        });
      }
    } else if (event.type === 'death') {
      addFloater(event.unit, 'FALLEN', '#ff8a7a', 24);
      burst(event.unit, '#c9ced6', 16, { speed: 0.13, life: 800, size: 3.4 });
      sfx.playDeath();
    } else if (event.type === 'levelup') {
      addFloater(event.unit, `LEVEL ${event.unit.level}!`, '#ffd76a', 28);
      burst(event.unit, '#ffd76a', 20, { speed: 0.11, life: 900, size: 3.2 });
      ringPulse(event.unit, 'rgba(255,215,106,0.95)');
      showBanner('LEVEL UP!', event.text);
      const token = ++bannerToken;
      sfx.playLevelUp();
      setTimeout(() => { if (bannerToken === token) hideBanner(); }, 1300);
    }
  }
  updateLog(battle);
}

const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

function tween(duration, apply) {
  return new Promise((resolve) => {
    const started = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - started) / duration);
      apply(easeInOut(t), t);
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

async function animatePath(unit, path, msPerTile = 145) {
  if (!path || path.length < 2) { unit.displayX = unit.x; unit.displayY = unit.y; return; }
  sfx.playMove();
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    await tween(msPerTile, (eased, t) => {
      unit.displayX = from.x + (to.x - from.x) * eased;
      unit.displayY = from.y + (to.y - from.y) * eased;
      unit.hop = Math.sin(t * Math.PI) * 5; // little step-hop between tiles
    });
    unit.hop = 0;
    // Dust puff where the foot lands.
    view.particles.push({
      x: (to.x + 0.5) * TILE, y: (to.y + 0.5) * TILE + 20,
      vx: (Math.random() - 0.5) * 0.04, vy: -0.02,
      age: 0, life: 380, color: 'rgba(220,205,170,0.8)', size: 4.5, shape: 'dot',
    });
  }
  unit.displayX = unit.x;
  unit.displayY = unit.y;
}

async function executeAttack(attacker, defender, options = {}) {
  const dist = Math.abs(defender.x - attacker.x) + Math.abs(defender.y - attacker.y);
  if (dist > 1) {
    // Ranged: an arrow / ember / hex arcs over before the numbers land.
    const kind = attacker.weapon === 'bow' ? 'arrow' : attacker.classId === 'hexer' ? 'hex' : 'ember';
    view.projectiles.push({
      x: (attacker.displayX + 0.5) * TILE,
      y: (attacker.displayY + 0.5) * TILE - 14,
      tx: (defender.displayX + 0.5) * TILE,
      ty: (defender.displayY + 0.5) * TILE - 8,
      age: 0, dur: 300, kind,
    });
    sfx.playShoot();
    await wait(320);
  } else {
    // Melee: wind up, lunge in, then settle back.
    const dx = Math.sign(defender.x - attacker.x) * 17;
    const dy = Math.sign(defender.y - attacker.y) * 17;
    await tween(110, (eased) => { attacker.lungeX = -dx * 0.3 * eased; attacker.lungeY = -dy * 0.3 * eased; });
    await tween(120, (eased) => {
      attacker.lungeX = -dx * 0.3 + dx * 1.3 * eased;
      attacker.lungeY = -dy * 0.3 + dy * 1.3 * eased;
    });
  }
  const events = resolveCombat(battle, attacker, defender, options);
  presentEvents(events);
  // The struck unit recoils; frame loop eases the offset back to zero.
  const struck = events.find((e) => e.type === 'hit' || e.type === 'crit');
  if (struck) {
    defender.knockX = Math.sign(defender.x - attacker.x) * 7;
    defender.knockY = Math.sign(defender.y - attacker.y) * 7;
    if (view.shake < 3) view.shake = 3;
  }
  if (dist <= 1) {
    const dx = attacker.lungeX;
    const dy = attacker.lungeY;
    await tween(170, (eased) => { attacker.lungeX = dx * (1 - eased); attacker.lungeY = dy * (1 - eased); });
  }
  attacker.lungeX = 0;
  attacker.lungeY = 0;
  refreshUI();
  await wait(560);
  return events;
}

/* -------------------------------------------------------------- enemy AI */

async function runEnemyPhase() {
  if (busy || screen !== 'battle' || battle.phase !== 'player') return;
  // Guard against an accidental End Turn while units can still act.
  const ready = battle.squad.filter((u) => u.alive && !u.acted).length;
  if (ready > 0 && !endTurnArmed) {
    endTurnArmed = true;
    setHint(`${ready} unit${ready > 1 ? 's are' : ' is'} still ready — press End Turn again to confirm, or keep playing.`);
    sfx.playSelect();
    refreshUI();
    return;
  }
  busy = true;
  resetInteraction();
  battle.phase = 'enemy';
  tickEnemyCooldowns(battle);
  bannerToken += 1;
  showBanner('ENEMY PHASE', `Round ${battle.round}`);
  sfx.playBanner();
  refreshUI();
  await wait(900);
  hideBanner();
  for (const enemy of livingUnits(battle, 'enemy')) {
    if (!enemy.alive || battle.outcome) continue;
    if (!livingUnits(battle, 'player').length) break;
    const action = chooseEnemyAction(battle, enemy, forecastCombat);
    selected = enemy;
    view.selected = enemy;
    refreshUI();
    if (action.spot && (action.spot.x !== enemy.x || action.spot.y !== enemy.y)) {
      enemy.x = action.spot.x;
      enemy.y = action.spot.y;
      await animatePath(enemy, action.spot.path, 105);
    }
    if (action.kind === 'attack' && action.target?.alive) {
      // Spend the skill when it changes the outcome, not on an already-dead target.
      const plain = forecastCombat(battle, enemy, action.target, {});
      const skilled = forecastCombat(battle, enemy, action.target, { power: enemy.skill.power ?? 0 });
      const useSkill = enemy.skill.readyIn <= 0
        && plain.damage < action.target.hp
        && (skilled.damage >= action.target.hp || battle.rng() < 0.45);
      if (useSkill) {
        enemy.skill.readyIn = enemy.skill.cooldown;
        addFloater(enemy, enemy.skill.name.toUpperCase(), '#ff8a7a', 19);
        addLog(battle, `${enemy.name} uses ${enemy.skill.name}!`);
      }
      await executeAttack(enemy, action.target, useSkill ? { power: enemy.skill.power ?? 0 } : {});
    } else {
      addLog(battle, `${enemy.name} advances.`);
      await wait(170);
    }
    enemy.acted = true;
    checkOutcome(battle);
    refreshUI();
    await wait(150);
  }
  selected = null;
  view.selected = null;
  busy = false;
  if (checkOutcome(battle)) { endBattleSoon(); return; }
  battle.round += 1;
  startPlayerPhase(battle);
  bannerToken += 1;
  showBanner('PLAYER PHASE', `Round ${battle.round} — ${battle.mission.objective}`);
  sfx.playBanner();
  setHint(`Round ${battle.round}: select a blue unit.`);
  refreshUI();
  await wait(1000);
  hideBanner();
}

/* ----------------------------------------------------------------- input */

async function handleTileClick(x, y) {
  if (screen !== 'battle' || busy || battle.phase !== 'player') return;
  view.cursor = { x, y };
  const clicked = unitAt(battle, x, y);
  if (interaction === 'targeting' && targeting) {
    if (clicked && targeting.targets.has(clicked.serial)) {
      if (targeting.forecastTarget === clicked) { await confirmTarget(clicked); return; }
      previewTarget(clicked);
      return;
    }
    setHint('Pick a highlighted target, or press Esc to go back.');
    return;
  }
  if (interaction === 'moved') {
    setHint('Choose an action from the menu, or Undo Move.');
    return;
  }
  if (interaction === 'selected' && selected) {
    if (clicked === selected) { openActionMenu(); return; }
    // Clicking a foe already in range goes straight to the forecast.
    if (clicked?.side === 'enemy' && canAttackFrom(battle, selected, clicked)) {
      openActionMenu();
      beginTargeting('attack');
      previewTarget(clicked);
      return;
    }
    if (clicked?.side === 'enemy') {
      setHint(`${clicked.name} is out of ${selected.name}’s reach from here — move closer (red tiles show attack reach), or pick another unit.`);
      showUnitCard(clicked, battle);
      return;
    }
    const spot = reachable?.get(tileKey(x, y));
    if (spot && !clicked) {
      busy = true;
      view.moveTiles = null;
      view.attackTiles = null;
      view.pathPreview = null;
      view.pathCost = null;
      selected.x = spot.x;
      selected.y = spot.y;
      await animatePath(selected, spot.path);
      busy = false;
      checkOutcome(battle);
      if (battle.outcome) { finishUnitAction(selected); return; }
      openActionMenu();
      return;
    }
    if (clicked?.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
    clearSelection();
    return;
  }
  if (clicked?.side === 'player' && !clicked.acted) selectUnit(clicked);
  else if (clicked) {
    showUnitCard(clicked, battle);
    showTerrainCard(battle, x, y);
    setHint(clicked.side === 'enemy'
      ? `${clicked.name}: ATK ${clicked.atk}, DEF ${clicked.def}, range ${clicked.rangeMin}–${clicked.rangeMax}.`
      : `${clicked.name} has already acted this round.`);
  } else {
    showTerrainCard(battle, x, y);
    refreshUI();
  }
}

function handleHover(x, y) {
  if (screen !== 'battle' || busy) return;
  view.cursor = { x, y };
  showTerrainCard(battle, x, y);
  const hovered = unitAt(battle, x, y);
  if (interaction === 'selected' && selected && reachable) {
    const spot = reachable.get(tileKey(x, y));
    view.pathPreview = spot && !hovered ? spot.path : null;
    view.pathCost = spot && !hovered && spot.cost > 0 ? spot.cost : null;
    showUnitCard(hovered ?? selected, battle);
  } else if (interaction === 'targeting' && targeting) {
    if (hovered && targeting.targets.has(hovered.serial)) previewTarget(hovered);
  } else if (hovered) {
    showUnitCard(hovered, battle);
    // Hovering a foe reveals where it can move and strike next turn.
    if (hovered.side === 'enemy' && interaction === 'idle') {
      const key = `${hovered.serial}:${hovered.x},${hovered.y}:${battle.round}`;
      if (dangerCacheKey !== key) {
        dangerCacheKey = key;
        const enemyReachable = computeReachable(battle, hovered);
        view.dangerMoveTiles = new Set(enemyReachable.keys());
        view.dangerAttackTiles = computeAttackTiles(battle, hovered, enemyReachable);
      }
      setHint(`${hovered.name}: pale red is where it can move, hatched red is where it can strike.`);
    }
  } else {
    view.dangerMoveTiles = null;
    view.dangerAttackTiles = null;
    dangerCacheKey = null;
    if (!selected) showUnitCard(null, battle);
  }
}

function undoMove() {
  if (interaction !== 'moved' || !selected || !preMove || busy) return;
  selected.x = preMove.x;
  selected.y = preMove.y;
  selected.displayX = preMove.x;
  selected.displayY = preMove.y;
  closeActionMenu();
  selectUnit(selected);
  setHint(`${selected.name} steps back. Choose a different move.`);
}

function cycleUnit() {
  if (screen !== 'battle' || busy || battle.phase !== 'player') return;
  const ready = battle.squad.filter((u) => u.alive && !u.acted);
  if (!ready.length) { setHint('Every unit has acted — End Turn (E).'); return; }
  const index = selected ? ready.indexOf(selected) : -1;
  selectUnit(ready[(index + 1) % ready.length]);
}

canvas.addEventListener('click', (event) => {
  const tile = eventToTile(event, canvas, TILE, COLS, ROWS);
  if (tile) handleTileClick(tile.x, tile.y);
});
canvas.addEventListener('mousemove', (event) => {
  const tile = eventToTile(event, canvas, TILE, COLS, ROWS);
  if (tile && (tile.x !== view.cursor.x || tile.y !== view.cursor.y)) handleHover(tile.x, tile.y);
});

document.addEventListener('keydown', (event) => {
  const action = keyAction(event);
  if (!action) return;
  // Overlay screens: Enter/Space presses the primary button, Esc goes back.
  if (screen !== 'battle') {
    if (action.type === 'confirm') {
      event.preventDefault();
      overlay.querySelector('.overlay-actions .primary')?.click();
    } else if (action.type === 'cancel' && screen === 'howto') {
      document.getElementById('ov-back')?.click();
    } else if (action.type === 'mute') toggleSound();
    return;
  }
  if (action.type === 'actionIndex') {
    if (interaction === 'moved' && !busy) {
      const buttons = [...document.querySelectorAll('#action-buttons .action-choice:not(:disabled)')];
      buttons[action.index]?.click();
    }
    return;
  }
  if (action.type === 'cursor') {
    event.preventDefault();
    const x = Math.max(0, Math.min(COLS - 1, view.cursor.x + action.dx));
    const y = Math.max(0, Math.min(ROWS - 1, view.cursor.y + action.dy));
    handleHover(x, y);
  } else if (action.type === 'confirm') {
    event.preventDefault();
    handleTileClick(view.cursor.x, view.cursor.y);
  } else if (action.type === 'cancel') {
    if (interaction === 'targeting') {
      targeting = null;
      view.targetUnit = null;
      view.attackTiles = null;
      view.healTiles = null;
      hideForecast();
      openActionMenu();
    } else if (interaction === 'moved') undoMove();
    else if (interaction === 'selected') clearSelection();
  } else if (action.type === 'cycle') {
    event.preventDefault();
    cycleUnit();
  } else if (action.type === 'endTurn') runEnemyPhase();
  else if (action.type === 'undo') undoMove();
  else if (action.type === 'mute') toggleSound();
});

function toggleSound() {
  sfx.setMuted(!sfx.isMuted());
  document.getElementById('btn-sound').textContent = sfx.isMuted() ? 'Sound: Off' : 'Sound: On';
}
document.getElementById('btn-end-turn').addEventListener('click', runEnemyPhase);
document.getElementById('btn-undo').addEventListener('click', undoMove);
document.getElementById('btn-sound').addEventListener('click', toggleSound);
document.getElementById('btn-restart').addEventListener('click', () => {
  if (screen === 'battle' && !busy) startMission(campaign.missionIndex, false, true);
});
document.getElementById('btn-how').addEventListener('click', () => {
  if (screen === 'battle' && !busy) showHowTo('battle');
});

/* --------------------------------------------------------- render loop */

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastFrame);
  lastFrame = now;
  view.floaters = view.floaters.filter((floater) => (floater.age += dt) < floater.life);
  view.particles = view.particles.filter((p) => {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.shape === 'dot') p.vy += dt * 0.00012; // gentle gravity on debris
    return p.age < p.life;
  });
  view.projectiles = view.projectiles.filter((shot) => (shot.age += dt) < shot.dur + 40);
  view.shake = Math.max(0, view.shake - dt * 0.03);
  if (battle) {
    for (const unit of battle.units) {
      unit.flash = Math.max(0, unit.flash - dt / 280);
      unit.knockX = (unit.knockX ?? 0) * Math.max(0, 1 - dt / 90);
      unit.knockY = (unit.knockY ?? 0) * Math.max(0, 1 - dt / 90);
      if (!unit.alive) unit.fade = Math.max(0, unit.fade - dt / 700);
    }
    drawBattle(ctx, battle, view, now);
  }
  requestAnimationFrame(frame);
}

/* ------------------------------------------------------- screenshot scenes */

function place(unit, x, y, hp = null) {
  unit.x = x; unit.y = y;
  unit.displayX = x; unit.displayY = y;
  if (hp !== null) unit.hp = hp;
}

function arrangeBackdrop() {
  const [bram, sera, finn, lyra, mira] = battle.squad;
  place(bram, 4, 5); place(sera, 5, 6); place(finn, 3, 7); place(lyra, 4, 8); place(mira, 3, 6);
  const foes = livingUnits(battle, 'enemy');
  place(foes[0], 8, 4); place(foes[1], 9, 5); place(foes[2], 10, 3);
  place(foes[3], 8, 6); place(foes[4], 10, 6); place(foes[5], 9, 7);
}

function setupShotBattle() {
  battle = freshBattle(0);
  screen = 'battle';
  hideOverlay();
  arrangeBackdrop();
  const [bram, sera, finn, lyra, mira] = battle.squad;
  place(bram, 5, 4, 24); place(sera, 6, 6, 21); place(finn, 3, 6, 20);
  place(lyra, 5, 7, 15); place(mira, 4, 5, 18);
  bram.level = 2; bram.xp = 40; sera.xp = 65; lyra.acted = true;
  const foes = livingUnits(battle, 'enemy');
  place(foes[0], 8, 4, 14); place(foes[1], 9, 6, 22); place(foes[2], 10, 3, 18);
  place(foes[3], 8, 6, 9); place(foes[4], 10, 7, 18); place(foes[5], 9, 8, 30);
  battle.round = 3;
  battle.log = [
    'Sera hit Raider for 8 — CRITICAL!',
    'Lyra’s Ember Nova scorched two foes.',
    'Mira healed Bram for 10 HP.',
    'Enemy Bowman missed Finn — forest cover!',
  ];
  selectUnit(bram);
  const spot = reachable.get(tileKey(7, 4));
  if (spot) { view.pathPreview = spot.path; view.pathCost = spot.cost; view.cursor = { x: 7, y: 4 }; }
  setHint('Bram: blue tiles move, red tiles are attack reach. Click a blue tile to move.');
  refreshUI();
  showUnitCard(bram, battle);
}

function setupShotForecast() {
  battle = freshBattle(0);
  screen = 'battle';
  hideOverlay();
  arrangeBackdrop();
  const [bram, sera, finn, lyra, mira] = battle.squad;
  place(bram, 6, 4, 26); place(sera, 6, 6, 24); place(finn, 8, 1, 20);
  place(lyra, 5, 7, 19); place(mira, 5, 5, 21);
  finn.level = 2; finn.xp = 30;
  const foes = livingUnits(battle, 'enemy');
  place(foes[0], 8, 4, 16); place(foes[1], 9, 6, 22); place(foes[2], 11, 1, 13);
  place(foes[3], 8, 6, 22); place(foes[4], 10, 7, 18); place(foes[5], 9, 8, 32);
  battle.round = 2;
  battle.log = ['Finn takes the high ground — +1 range, +10 hit.', 'Bram holds the road in Shield Wall.'];
  bram.guarding = true;
  selected = finn;
  view.selected = finn;
  interaction = 'targeting';
  const targets = targetsFor(finn, 'attack');
  targeting = { action: 'attack', targets, forecastTarget: null };
  view.attackTiles = new Set([...targets.values()].map((t) => tileKey(t.x, t.y)));
  previewTarget(foes[2]);
  setHint('Finn on high ground: range 2–4. Click the Bowman to strike.');
  refreshUI();
  previewTarget(foes[2]);
}

function setupShotResult() {
  battle = freshBattle(1);
  arrangeBackdrop();
  const [bram, sera, finn, lyra, mira] = battle.squad;
  bram.level = 3; sera.level = 3; finn.level = 2; lyra.level = 3; mira.level = 2;
  sera.kills = 3; sera.damageDealt = 58;
  bram.kills = 2; bram.damageDealt = 41;
  lyra.kills = 2; lyra.damageDealt = 47;
  mira.healingDone = 34;
  finn.kills = 1; finn.damageDealt = 29;
  for (const foe of livingUnits(battle, 'enemy')) { foe.alive = false; foe.hp = 0; foe.fade = 0; }
  battle.round = 7;
  battle.stats = { unitsLost: 0, enemiesDefeated: 7, damageDealt: 175, healingDone: 34 };
  battle.outcome = 'victory';
  battle.log = ['Ash Warden has fallen.', 'Sera hit Ash Warden for 9 — CRITICAL!', 'Mira healed Bram for 10 HP.'];
  campaign.missionIndex = 1;
  showResult();
}

async function runCombatSelfTest() {
  // Headless verification hook: ?test=combat exercises combat + enemy AI.
  battle = freshBattle(0);
  screen = 'battle';
  hideOverlay();
  arrangeBackdrop();
  const [bram, , finn] = battle.squad;
  const foes = livingUnits(battle, 'enemy');
  place(bram, 7, 4); place(foes[0], 8, 4);
  const forecast = forecastCombat(battle, bram, foes[0], {});
  const events = resolveCombat(battle, bram, foes[0], {});
  const aiAction = chooseEnemyAction(battle, foes[1], forecastCombat);
  const reachableCount = computeReachable(battle, finn).size;
  const report = `SELFTEST forecast dmg=${forecast.damage} hit=${forecast.hit} `
    + `events=${events.map((e) => e.type).join(',')} ai=${aiAction.kind} `
    + `reachable=${reachableCount} outcome=${battle.outcome ?? 'none'}`;
  document.title = report;
  setHint(report);
  console.log(report);
  refreshUI();
}

function boot() {
  battle = freshBattle(0);
  arrangeBackdrop();
  const shot = params.get('shot');
  if (params.get('test') === 'combat') runCombatSelfTest();
  else if (shot === 'battle') setupShotBattle();
  else if (shot === 'forecast') setupShotForecast();
  else if (shot === 'result') setupShotResult();
  else if (shot === 'title') showTitle();
  else showTitle();
  requestAnimationFrame(frame);
}

boot();
