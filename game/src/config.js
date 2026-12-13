// Ashen Banner — shared constants, palette and the seeded random generator.
export const COLS = 13;
export const ROWS = 10;
export const TILE = 64;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

export const PALETTE = {
  ink: '#1c1710',
  parchment: '#f3e5c3',
  gold: '#d9a441',
  player: '#2f6fd0',
  playerDark: '#1d4e96',
  enemy: '#c33b32',
  enemyDark: '#8c2721',
  moveFill: 'rgba(30, 110, 255, 0.38)',
  moveEdge: 'rgba(150, 205, 255, 0.95)',
  attackFill: 'rgba(225, 40, 60, 0.34)',
  attackEdge: 'rgba(255, 130, 130, 0.95)',
  healFill: 'rgba(80, 220, 140, 0.34)',
};

export const DIFFICULTIES = {
  story: { label: 'Story', enemyHp: 0.85, enemyAtk: -1, note: 'Gentler foes, learn the ropes.' },
  normal: { label: 'Normal', enemyHp: 1.0, enemyAtk: 0, note: 'The intended campaign.' },
  hard: { label: 'Hard', enemyHp: 1.18, enemyAtk: 2, note: 'Tougher, harder-hitting enemies.' },
};

/** Deterministic RNG so screenshot scenes and replays are stable. */
export function makeRng(seed = 1) {
  let a = (seed >>> 0) || 1;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const tileKey = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
