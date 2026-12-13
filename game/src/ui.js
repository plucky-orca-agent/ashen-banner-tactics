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
  el('hud-counts').textContent = `Foes left ${foes} · Units ready ${ready} · ${campaign.difficultyLabel}`;
}

export function updateTurnOrder(battle, activeUnit) {
  const order = [...battle.units]
    .filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd);
  el('turn-order').innerHTML = order.map((unit) => {
    const classes = ['order-chip', unit.side, unit.acted && unit.side === 'player' ? 'done' : '', unit === activeUnit ? 'active' : ''].join(' ');
    return `<span class="${classes}" title="${escapeHtml(unit.name)} — SPD ${unit.spd}"><b>${unit.glyph}</b>${escapeHtml(unit.name)}</span>`;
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

export function showUnitCard(unit, battle) {
  const card = el('unit-card');
  if (!unit) {
    card.innerHTML = '<p class="muted">Select a blue unit to move. Hover any tile to inspect it.</p>';
    return;
  }
  const terrain = terrainAt(battle.map, unit.x, unit.y);
  const skillState = unit.skill.readyIn > 0 ? `ready in ${unit.skill.readyIn}` : 'READY';
  const xpBar = unit.side === 'player'
    ? `<div class="xp-row"><span>XP</span><div class="xp-bar"><i style="width:${unit.xp}%"></i></div><span>${unit.xp}/100</span></div>`
    : '';
  card.innerHTML = `
    <div class="unit-head">
      <span class="unit-badge" style="background:${unit.color}">${unit.glyph}</span>
      <div>
        <h3>${escapeHtml(unit.name)} <small>Lv ${unit.level} ${escapeHtml(unit.className)}${unit.boss ? ' · BOSS' : ''}</small></h3>
        <p>${escapeHtml(unit.blurb)}</p>
      </div>
    </div>
    ${statGrid(unit)}
    ${xpBar}
    <p class="skill-line"><b>${escapeHtml(unit.skill.name)}</b> (${skillState}) — ${escapeHtml(unit.skill.blurb ?? '')}</p>
    <p class="muted">Standing on ${terrain.name}: ${terrain.blurb}</p>`;
}

export function showTerrainCard(battle, x, y) {
  const terrain = terrainAt(battle.map, x, y);
  el('terrain-card').innerHTML = `<b>${terrain.name}</b> <span class="muted">(${x + 1}, ${y + 1})</span><br>${terrain.blurb}`;
}

export function showForecast(attacker, defender, forecast, skillName = null) {
  const panel = el('forecast-panel');
  panel.classList.remove('hidden');
  const counter = forecast.counterDamage > 0
    ? `<div class="forecast-row counter"><span>${escapeHtml(defender.name)} counters</span><b>${forecast.counterDamage} dmg · ${forecast.counterHit}%</b></div>`
    : '<div class="forecast-row counter"><span>Counterattack</span><b>None</b></div>';
  panel.innerHTML = `
    <h3>${skillName ? escapeHtml(skillName) : 'Attack'} forecast</h3>
    <div class="forecast-versus">
      <span class="unit-badge small" style="background:${attacker.color}">${attacker.glyph}</span>
      <b>${escapeHtml(attacker.name)}</b><span class="muted">HP ${attacker.hp}</span>
      <span class="versus">▶</span>
      <span class="unit-badge small" style="background:${defender.color}">${defender.glyph}</span>
      <b>${escapeHtml(defender.name)}</b><span class="muted">HP ${defender.hp}/${defender.maxHp}</span>
    </div>
    <div class="forecast-row"><span>Damage</span><b class="big-damage">${forecast.damage}</b></div>
    <div class="forecast-row"><span>Hit chance</span><b>${forecast.hit}%</b></div>
    <div class="forecast-row"><span>Critical</span><b>${forecast.crit}% (×1.6)</b></div>
    <div class="forecast-row"><span>Terrain</span><b>${forecast.defenderTerrain.name} (+${forecast.defenderTerrain.defense} DEF, +${forecast.defenderTerrain.evasion} evasion)</b></div>
    ${counter}
    <p class="muted forecast-hint">Click the target again to strike · Esc to cancel</p>`;
}

export function hideForecast() {
  el('forecast-panel').classList.add('hidden');
}

export function updateLog(battle) {
  el('event-log').innerHTML = battle.log.map((line) => `<li>${escapeHtml(line)}</li>`).join('');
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
