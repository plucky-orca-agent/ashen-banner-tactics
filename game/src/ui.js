// DOM side panels: HUD, unit card, terrain card, forecast and event log.
import { terrainAt } from './terrain.js';

const el = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export function updateHud(battle, campaign) {
  el('hud-mission').textContent = battle.mission.shortTitle;
  el('hud-objective').textContent = `Objective: ${battle.mission.objective}`;
  el('hud-round').textContent = `Round ${battle.round}`;
  const phase = el('hud-phase');
  phase.textContent = battle.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  phase.className = `phase-chip ${battle.phase}`;
  const foes = battle.units.filter((u) => u.alive && u.side === 'enemy').length;
  const ready = battle.squad.filter((u) => u.alive && !u.acted).length;
  const boss = battle.units.find((u) => u.boss && u.alive);
  const bossText = boss && battle.mission.objectiveKind === 'boss' ? ` · ${boss.name} HP ${boss.hp}/${boss.maxHp}` : '';
  el('hud-counts').textContent = `Foes left ${foes}${bossText} · Units ready ${ready} · ${campaign.difficultyLabel}`;
}

export function updateTurnOrder(battle, activeUnit) {
  // Squad first (ready before acted), then foes; speed breaks ties.
  const order = [...battle.units]
    .filter((u) => u.alive)
    .sort((a, b) => (a.side === b.side
      ? (a.acted - b.acted) || (b.spd - a.spd)
      : a.side === 'player' ? -1 : 1));
  el('turn-order').innerHTML = order.map((unit) => {
    const done = unit.acted && unit.side === 'player';
    const classes = ['order-chip', unit.side, done ? 'done' : '', unit === activeUnit ? 'active' : ''].join(' ');
    const mark = done ? ' ✓' : unit.side === 'player' ? ' ●' : '';
    const hpClass = unit.hp <= unit.maxHp * 0.3 ? ' low-hp' : '';
    return `<span class="${classes}${hpClass}" title="${escapeHtml(unit.name)} — HP ${unit.hp}/${unit.maxHp}, SPD ${unit.spd}"><b>${unit.glyph}</b>${escapeHtml(unit.name)}<i>${unit.hp}</i>${mark}</span>`;
  }).join('');
}

function statGrid(unit) {
  const range = unit.rangeMin === unit.rangeMax ? `${unit.rangeMax}` : `${unit.rangeMin}–${unit.rangeMax}`;
  const cells = [
    ['HP', `${unit.hp}/${unit.maxHp}`], ['ATK', unit.atk], ['DEF', unit.def],
    ['SPD', unit.spd], ['MOVE', unit.move], ['RANGE', range],
  ];
  return `<div class="stat-grid">${cells.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
}

function hpBar(unit, damage = 0) {
  const ratio = Math.max(0, unit.hp / unit.maxHp) * 100;
  const after = Math.max(0, (unit.hp - damage) / unit.maxHp) * 100;
  const tone = ratio > 50 ? 'good' : ratio > 25 ? 'warn' : 'bad';
  const ghost = damage > 0 ? `<i class="hp-ghost" style="left:${after}%;width:${ratio - after}%"></i>` : '';
  return `<div class="hp-bar"><i class="hp-fill ${tone}" style="width:${ratio}%"></i>${ghost}</div>`;
}

export function showUnitCard(unit, battle) {
  const card = el('unit-card');
  if (!unit) {
    card.innerHTML = '<p class="muted">Select a blue unit to move. Hover a foe to see its danger range, or any tile to inspect it.</p>';
    return;
  }
  const terrain = terrainAt(battle.map, unit.x, unit.y);
  const skillReady = unit.skill.readyIn <= 0;
  const skillState = skillReady ? 'READY' : `ready in ${unit.skill.readyIn}`;
  const xpBar = unit.side === 'player'
    ? `<div class="xp-row"><span>XP</span><div class="xp-bar"><i style="width:${unit.xp}%"></i></div><span>${unit.xp}/100</span></div>`
    : '';
  const chips = [];
  if (unit.side === 'player') chips.push(unit.acted ? '<span class="chip done">✓ Acted</span>' : '<span class="chip ready">● Ready</span>');
  if (unit.guarding) chips.push('<span class="chip guard">⛨ Shield Wall +4 DEF</span>');
  chips.push(`<span class="chip ${skillReady ? 'skill-ready' : ''}">★ ${escapeHtml(unit.skill.name)} ${skillState}</span>`);
  if (unit.boss) chips.push('<span class="chip boss">BOSS</span>');
  card.innerHTML = `
    <div class="unit-head">
      <span class="unit-badge" style="background:${unit.color}">${unit.glyph}</span>
      <div>
        <h3>${escapeHtml(unit.name)} <small>Lv ${unit.level} ${escapeHtml(unit.className)}</small></h3>
        <p>${escapeHtml(unit.blurb)}</p>
      </div>
    </div>
    <div class="unit-hp-row"><span>HP ${unit.hp}/${unit.maxHp}</span>${hpBar(unit)}</div>
    ${statGrid(unit)}
    ${xpBar}
    <p class="skill-line"><b>${escapeHtml(unit.skill.name)}</b> — ${escapeHtml(unit.skill.blurb ?? '')}</p>
    <div class="chip-row">${chips.join('')}</div>
    <p class="muted">Standing on ${terrain.name}: ${terrain.blurb}</p>`;
}

export function showTerrainCard(battle, x, y) {
  const terrain = terrainAt(battle.map, x, y);
  const chips = [];
  if (terrain.defense) chips.push(`<span class="chip">+${terrain.defense} DEF</span>`);
  if (terrain.evasion) chips.push(`<span class="chip">+${terrain.evasion} evasion</span>`);
  if (terrain.highGround) chips.push('<span class="chip skill-ready">▲ ranged +1 range, +10 hit</span>');
  if (terrain.impassable) chips.push('<span class="chip boss">impassable</span>');
  else if (terrain.moveCost > 1) chips.push(`<span class="chip">move cost ${terrain.moveCost}</span>`);
  if (terrain.gate) chips.push('<span class="chip skill-ready">⚑ objective</span>');
  el('terrain-card').innerHTML = `<b>${terrain.name}</b> <span class="muted">(${x + 1}, ${y + 1})</span>`
    + (chips.length ? `<div class="chip-row">${chips.join('')}</div>` : '')
    + `<div class="terrain-blurb">${terrain.blurb}</div>`;
}

export function showForecast(attacker, defender, forecast, skillName = null) {
  const panel = el('forecast-panel');
  panel.classList.remove('hidden');
  el('terrain-card').classList.add('hidden'); // forecast takes its space
  const afterHp = Math.max(0, defender.hp - forecast.damage);
  const lethalTag = forecast.lethal ? '<span class="lethal-tag">LETHAL if it hits</span>' : '';
  let counter;
  if (forecast.counterDamage > 0) {
    const note = forecast.counterOnlyIfSurvives ? ' (if they survive / on a miss)' : '';
    const warn = forecast.counterLethal ? ' <span class="lethal-tag">⚠ could fell you</span>' : '';
    counter = `<div class="forecast-row counter"><span>${escapeHtml(defender.name)} counters${note}</span><b>${forecast.counterDamage} dmg · ${forecast.counterHit}%</b></div>${warn ? `<div class="forecast-warn">${warn}</div>` : ''}`;
  } else {
    counter = '<div class="forecast-row counter"><span>Counterattack</span><b>None — out of their range</b></div>';
  }
  const terrainBits = [
    forecast.defenderTerrain.defense ? `+${forecast.defenderTerrain.defense} DEF` : null,
    forecast.defenderTerrain.evasion ? `+${forecast.defenderTerrain.evasion} evasion` : null,
  ].filter(Boolean).join(', ') || 'no cover';
  panel.innerHTML = `
    <h3>${skillName ? escapeHtml(skillName) : 'Attack'} forecast</h3>
    <div class="forecast-versus">
      <span class="unit-badge small" style="background:${attacker.color}">${attacker.glyph}</span>
      <b>${escapeHtml(attacker.name)}</b><span class="muted">HP ${attacker.hp}</span>
      <span class="versus">▶</span>
      <span class="unit-badge small" style="background:${defender.color}">${defender.glyph}</span>
      <b>${escapeHtml(defender.name)}</b><span class="muted">HP ${defender.hp}/${defender.maxHp}</span>
    </div>
    <div class="forecast-hp">${hpBar(defender, forecast.damage)}<span>${defender.hp} → <b>${afterHp}</b> HP</span>${lethalTag}</div>
    <div class="forecast-row"><span>Damage</span><b class="big-damage">${forecast.damage}</b></div>
    <div class="forecast-row"><span>Hit chance</span><b>${forecast.hit}%</b></div>
    <div class="forecast-row"><span>Critical</span><b>${forecast.crit}% · ${forecast.critDamage} dmg (×1.6)</b></div>
    <div class="forecast-row"><span>Terrain</span><b>${forecast.defenderTerrain.name} (${terrainBits})</b></div>
    ${counter}
    <p class="muted forecast-hint">Click the target to strike · Esc to go back</p>`;
}

export function hideForecast() {
  el('forecast-panel').classList.add('hidden');
  el('terrain-card').classList.remove('hidden');
}

function logClass(line) {
  if (/CRITICAL|level/i.test(line)) return 'log-crit';
  if (/fallen|fell/i.test(line)) return 'log-death';
  if (/healed/i.test(line)) return 'log-heal';
  if (/missed/i.test(line)) return 'log-miss';
  if (/countered/i.test(line)) return 'log-counter';
  return '';
}

export function updateLog(battle) {
  el('event-log').innerHTML = battle.log
    .map((line) => `<li class="${logClass(line)}">${escapeHtml(line)}</li>`)
    .join('');
}

export function showBanner(text, subtext = '') {
  const banner = el('phase-banner');
  banner.innerHTML = `<div>${escapeHtml(text)}</div>${subtext ? `<small>${escapeHtml(subtext)}</small>` : ''}`;
  banner.classList.remove('hidden');
  banner.classList.remove('banner-pop');
  void banner.offsetWidth;
  banner.classList.add('banner-pop');
}

export function hideBanner() {
  el('phase-banner').classList.add('hidden');
}

export function setHint(text) {
  el('action-hint').textContent = text;
}
