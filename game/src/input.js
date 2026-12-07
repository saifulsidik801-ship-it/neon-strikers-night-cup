// Input: keyboard + mouse, plus the single shared input state the demo bot
// writes into. The bot drives the SAME object a human does, so bot play is
// real play through real inputs, not a scripted replay.
export function createInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    passPressed: false, // edge-triggered by the consumer
    shootPressed: false, // edge-triggered by the consumer
    shootTarget: null, // {x, z} pitch point the mouse aimed at, or null
    paused: false,
    restartPressed: false,
    muted: false,
    anyKey: false,
  };
}

export function bindKeyboard(input, onAction) {
  const keys = {};
  const down = (e) => {
    keys[e.code] = true;
    input.anyKey = true;
    if (e.code === 'Space') { input.passPressed = true; e.preventDefault(); onAction('pass'); }
    if (e.code === 'KeyX' || e.code === 'KeyK') { input.shootPressed = true; onAction('shoot'); }
    if (e.code === 'KeyP') { input.paused = !input.paused; onAction('pause'); }
    if (e.code === 'KeyR') { input.restartPressed = true; onAction('restart'); }
    if (e.code === 'KeyM') { input.muted = !input.muted; onAction('mute'); }
    sync(input, keys);
  };
  const up = (e) => { keys[e.code] = false; sync(input, keys); };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
  };
}

function sync(input, keys) {
  input.up = !!(keys.KeyW || keys.ArrowUp);
  input.down = !!(keys.KeyS || keys.ArrowDown);
  input.left = !!(keys.KeyA || keys.ArrowLeft);
  input.right = !!(keys.KeyD || keys.ArrowRight);
  input.sprint = !!(keys.ShiftLeft || keys.ShiftRight);
}

// Mouse: a click aims a shot at the pitch point under the cursor.
export function bindMouse(canvas, input, pickPoint) {
  const click = (e) => {
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const point = pickPoint(nx, ny);
    if (point) {
      input.shootTarget = point;
      input.shootPressed = true;
    }
  };
  canvas.addEventListener('click', click);
  return () => canvas.removeEventListener('click', click);
}

// The bot writes movement + actions into the same state object.
export function botDrive(input, move, action) {
  input.up = move.y < -0.25;
  input.down = move.y > 0.25;
  input.left = move.x < -0.25;
  input.right = move.x > 0.25;
  input.sprint = !!move.sprint;
  if (action === 'pass') input.passPressed = true;
  if (action === 'shoot') input.shootPressed = true;
  if (action && action.shootAt) {
    input.shootTarget = action.shootAt;
    input.shootPressed = true;
  }
}
