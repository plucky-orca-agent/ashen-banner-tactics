// Keyboard mapping for Ashen Banner (mouse handling lives in main.js).

/** Translate a keydown event into a game action, or null. */
export function keyAction(event) {
  const key = event.key.toLowerCase();
  if (key === 'arrowup' || key === 'w') return { type: 'cursor', dx: 0, dy: -1 };
  if (key === 'arrowdown' || key === 's') return { type: 'cursor', dx: 0, dy: 1 };
  if (key === 'arrowleft' || key === 'a') return { type: 'cursor', dx: -1, dy: 0 };
  if (key === 'arrowright' || key === 'd') return { type: 'cursor', dx: 1, dy: 0 };
  if (key === 'enter' || key === ' ') return { type: 'confirm' };
  if (key === 'escape') return { type: 'cancel' };
  if (key === 'tab') return { type: 'cycle' };
  if (key === 'e') return { type: 'endTurn' };
  if (key === 'u') return { type: 'undo' };
  if (key === 'm') return { type: 'mute' };
  if (/^[1-9]$/.test(key)) return { type: 'actionIndex', index: Number(key) - 1 };
  return null;
}

/** Convert a mouse event on the canvas into board tile coordinates. */
export function eventToTile(event, canvas, tileSize, cols, rows) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const px = (event.clientX - rect.left) * scaleX;
  const py = (event.clientY - rect.top) * scaleY;
  const x = Math.floor(px / tileSize);
  const y = Math.floor(py / tileSize);
  if (x < 0 || y < 0 || x >= cols || y >= rows) return null;
  return { x, y };
}
