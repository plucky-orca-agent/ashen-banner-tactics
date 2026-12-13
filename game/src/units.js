// Unit classes for the Ashen Banner squad and the enemies they face.
export const PLAYER_CLASSES = {
  knight: {
    className: 'Knight', glyph: 'K', color: '#3b78d6', trim: '#d9a441', weapon: 'sword',
    hp: 30, atk: 10, def: 7, spd: 5, move: 4, rangeMin: 1, rangeMax: 1, crit: 5,
    skill: { name: 'Shield Wall', kind: 'guard', cooldown: 3, blurb: '+4 DEF until your next turn.' },
    growth: { hp: 3, atk: 1, def: 1, spd: 0 },
    blurb: 'An armoured anchor who holds the line.',
  },
  lancer: {
    className: 'Lancer', glyph: 'L', color: '#2ea3a0', trim: '#f3e5c3', weapon: 'lance',
    hp: 24, atk: 11, def: 4, spd: 8, move: 6, rangeMin: 1, rangeMax: 1, crit: 10,
    skill: { name: 'Ashen Charge', kind: 'attack', cooldown: 3, power: 5, blurb: 'A strike at +5 power after the gallop.' },
    growth: { hp: 2, atk: 2, def: 0, spd: 1 },
    blurb: 'Fast cavalry; first to every fight.',
  },
  archer: {
    className: 'Archer', glyph: 'A', color: '#5da24a', trim: '#f3e5c3', weapon: 'bow',
    hp: 20, atk: 10, def: 3, spd: 9, move: 5, rangeMin: 2, rangeMax: 3, crit: 15,
    skill: { name: 'Piercing Shot', kind: 'attack', cooldown: 3, power: 3, ignoreTerrain: true, blurb: '+3 power and ignores terrain DEF.' },
    growth: { hp: 2, atk: 2, def: 0, spd: 1 },
    blurb: 'Range 2–3. Cannot counter up close.',
  },
  mage: {
    className: 'Mage', glyph: 'M', color: '#8a5fc0', trim: '#ffd76a', weapon: 'staff',
    hp: 19, atk: 12, def: 2, spd: 7, move: 4, rangeMin: 1, rangeMax: 2, crit: 10,
    skill: { name: 'Ember Nova', kind: 'nova', cooldown: 4, power: 2, blurb: 'Hits the target and every enemy beside it.' },
    growth: { hp: 1, atk: 2, def: 0, spd: 1 },
    blurb: 'Fragile, devastating ember magic.',
  },
  cleric: {
    className: 'Cleric', glyph: 'C', color: '#e8e2d2', trim: '#d9a441', weapon: 'mace',
    hp: 21, atk: 7, def: 4, spd: 6, move: 5, rangeMin: 1, rangeMax: 1, crit: 0,
    skill: { name: 'Renewal', kind: 'renewal', cooldown: 4, blurb: 'Heals every ally beside her for 8 HP.' },
    growth: { hp: 2, atk: 1, def: 1, spd: 0 },
    blurb: 'Mends allies for 10 HP. Keep her safe.',
  },
};

export const ENEMY_CLASSES = {
  raider: {
    className: 'Raider', glyph: 'R', color: '#b8493f', trim: '#2b2320', weapon: 'axe',
    hp: 22, atk: 9, def: 3, spd: 7, move: 5, rangeMin: 1, rangeMax: 1, crit: 8,
    skill: { name: 'Reckless Swing', kind: 'attack', cooldown: 3, power: 3 },
    blurb: 'A quick axe for hire.',
  },
  bowman: {
    className: 'Bowman', glyph: 'B', color: '#a05a2c', trim: '#2b2320', weapon: 'bow',
    hp: 18, atk: 9, def: 2, spd: 8, move: 5, rangeMin: 2, rangeMax: 3, crit: 10,
    skill: { name: 'Aimed Shot', kind: 'attack', cooldown: 3, power: 2 },
    blurb: 'Picks at your back line.',
  },
  brute: {
    className: 'Brute', glyph: 'U', color: '#7a3b4f', trim: '#d9a441', weapon: 'club',
    hp: 36, atk: 12, def: 6, spd: 3, move: 4, rangeMin: 1, rangeMax: 1, crit: 5,
    skill: { name: 'Crushing Blow', kind: 'attack', cooldown: 3, power: 4 },
    blurb: 'Slow, huge, hard to shift.',
  },
  hexer: {
    className: 'Hexer', glyph: 'X', color: '#4c3a6e', trim: '#9fe8c9', weapon: 'staff',
    hp: 18, atk: 11, def: 2, spd: 6, move: 4, rangeMin: 1, rangeMax: 2, crit: 10,
    skill: { name: 'Withering Hex', kind: 'attack', cooldown: 3, power: 3 },
    blurb: 'Curses from a safe distance.',
  },
  warden: {
    className: 'Ash Warden', glyph: 'W', color: '#3a3f4a', trim: '#ff7a4d', weapon: 'sword',
    hp: 46, atk: 13, def: 8, spd: 5, move: 4, rangeMin: 1, rangeMax: 1, crit: 10,
    skill: { name: 'Cinder Verdict', kind: 'attack', cooldown: 3, power: 5 },
    blurb: 'The boss of the burnt fort.',
  },
};

export const SQUAD_ROSTER = [
  { id: 'bram', name: 'Bram', classId: 'knight' },
  { id: 'sera', name: 'Sera', classId: 'lancer' },
  { id: 'finn', name: 'Finn', classId: 'archer' },
  { id: 'lyra', name: 'Lyra', classId: 'mage' },
  { id: 'mira', name: 'Mira', classId: 'cleric' },
];

let nextUnitSerial = 1;

/** Build one living unit instance from a class template. */
export function createUnit({ name, classId, side, x, y, level = 1, boss = false }) {
  const template = side === 'player' ? PLAYER_CLASSES[classId] : ENEMY_CLASSES[classId];
  return {
    serial: nextUnitSerial++,
    id: `${side}-${classId}-${nextUnitSerial}`,
    name, classId, side, x, y, boss,
    className: template.className, glyph: template.glyph,
    color: template.color, trim: template.trim, weapon: template.weapon,
    blurb: template.blurb,
    level, xp: 0,
    maxHp: template.hp, hp: template.hp,
    atk: template.atk, def: template.def, spd: template.spd,
    move: template.move, rangeMin: template.rangeMin, rangeMax: template.rangeMax,
    crit: template.crit,
    skill: { ...template.skill, readyIn: 0 },
    growth: template.growth ? { ...template.growth } : null,
    acted: false, alive: true, guarding: false,
    displayX: x, displayY: y, lungeX: 0, lungeY: 0, flash: 0, fade: 1,
    kills: 0, damageDealt: 0, healingDone: 0,
  };
}

export function createSquad() {
  return SQUAD_ROSTER.map((member) => createUnit({ ...member, side: 'player', x: 0, y: 0 }));
}

/** Apply level growth; returns a short summary for the banner. */
export function applyLevelUp(unit) {
  unit.level += 1;
  const g = unit.growth ?? { hp: 2, atk: 1, def: 0, spd: 0 };
  unit.maxHp += g.hp;
  unit.hp = Math.min(unit.maxHp, unit.hp + g.hp);
  unit.atk += g.atk;
  unit.def += g.def;
  unit.spd += g.spd;
  const parts = [`+${g.hp} HP`];
  if (g.atk) parts.push(`+${g.atk} ATK`);
  if (g.def) parts.push(`+${g.def} DEF`);
  if (g.spd) parts.push(`+${g.spd} SPD`);
  return parts.join('  ');
}
