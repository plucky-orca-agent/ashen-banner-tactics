// Terrain definitions: movement cost, cover and high-ground bonuses.
export const TERRAIN = {
  '.': { name: 'Plains', moveCost: 1, defense: 0, evasion: 0, blurb: 'Open ground. No bonus.' },
  R: { name: 'Road', moveCost: 1, defense: 0, evasion: 0, blurb: 'Fast, exposed ground.' },
  F: { name: 'Forest', moveCost: 2, defense: 1, evasion: 20, blurb: '+1 DEF, +20 evasion. Costs 2 to enter.' },
  H: { name: 'High Ground', moveCost: 2, defense: 1, evasion: 10, highGround: true, blurb: '+1 DEF, +10 evasion. Ranged units gain +1 range and +10 hit.' },
  '~': { name: 'River', moveCost: 99, defense: 0, evasion: 0, impassable: true, blurb: 'Impassable. Cross at a bridge.' },
  '=': { name: 'Bridge', moveCost: 1, defense: 0, evasion: 0, blurb: 'A narrow crossing over the river.' },
  V: { name: 'Village', moveCost: 1, defense: 2, evasion: 10, blurb: '+2 DEF, +10 evasion. Shelter among the houses.' },
  T: { name: 'Fort', moveCost: 1, defense: 3, evasion: 15, blurb: '+3 DEF, +15 evasion. Strong walls.' },
  G: { name: 'Ashen Gate', moveCost: 1, defense: 1, evasion: 0, gate: true, blurb: 'Reach this gate to win the mission.' },
};

export function terrainAt(mapRows, x, y) {
  const ch = mapRows[y]?.[x] ?? '.';
  return TERRAIN[ch] ?? TERRAIN['.'];
}

export function terrainCharAt(mapRows, x, y) {
  return mapRows[y]?.[x] ?? '.';
}

/** Extra reach a ranged unit gets while standing on high ground. */
export function highGroundRangeBonus(unit, mapRows) {
  if (!unit || unit.rangeMax <= 1) return 0;
  return terrainAt(mapRows, unit.x, unit.y).highGround ? 1 : 0;
}

export function effectiveRangeMax(unit, mapRows) {
  return unit.rangeMax + highGroundRangeBonus(unit, mapRows);
}
