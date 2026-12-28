// Tastatura -> stanje komandi. Isto stanje popunjava i ekran na dodir (ui/touch.js).
const KEY_MAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  Space: 'handbrake', KeyC: 'lookBack', ShiftLeft: 'boost', ShiftRight: 'boost',
};

export function createInput({ onReset, onFlip }) {
  const input = { up: false, down: false, left: false, right: false, handbrake: false, boost: false, lookBack: false };
  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyR' && !e.repeat) { onReset(); return; }
    if (e.code === 'KeyF' && !e.repeat) { onFlip(); return; }
    const k = KEY_MAP[e.code];
    if (k) { input[k] = true; e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => { const k = KEY_MAP[e.code]; if (k) input[k] = false; });
  window.addEventListener('blur', () => clearInput(input));
  return input;
}

export function clearInput(input) { for (const k in input) input[k] = false; }
