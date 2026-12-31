// Keyboard → bike input. Uses KeyboardEvent.code (layout-independent: WASD stays WASD on AZERTY/QWERTZ).
//   KeyW / ArrowUp      pedal            KeyS / ArrowDown   brake, then walk backwards when stopped
//   KeyA / ArrowLeft    steer left       KeyD / ArrowRight  steer right
//   ShiftLeft/Right     e-assist         Space              hop (edge-triggered: one press, one hop)
//   KeyR                respawn at the last safe position (edge-triggered, see consume())
// Keys are ignored while an <input>/<textarea>/<select>/contenteditable has focus, and when a
// browser/OS modifier (Ctrl/Cmd/Alt) is held, so Cmd+R etc. keep working.

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'ShiftLeft', 'ShiftRight', 'Space', 'KeyR',
]);

function isTyping() {
  const el = typeof document !== 'undefined' ? document.activeElement : null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

/** The rider is held where they are: no key moves the bike, the brake is on. → true when they want to ride */
export function stay(input) {
  const wants = input.throttle !== 0;
  input.throttle = input.steer = 0; input.boost = false; input.brake = true;
  return wants;
}

export function createKeyboard(target = window) {
  const down = new Set();
  const pressed = new Set(); // keydown edges not yet consumed

  const onDown = (e) => {
    if (!GAME_KEYS.has(e.code) || isTyping() || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); // no page scroll on Space / arrows
    if (!e.repeat) pressed.add(e.code);
    down.add(e.code);
  };
  const onUp = (e) => { down.delete(e.code); };
  const clear = () => { down.clear(); pressed.clear(); };
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', clear);
  const onVis = () => { if (document.hidden) clear(); };
  document.addEventListener('visibilitychange', onVis);

  const has = (a, b) => down.has(a) || down.has(b);
  return {
    down,
    /** Fill a bike input object { throttle, steer, brake, boost } from the held keys (no key is `brake`: S and ↓ do it). */
    read(input) {
      if (isTyping()) { down.clear(); }
      input.throttle = (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0);
      input.steer = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0);
      input.brake = false;
      input.boost = has('ShiftLeft', 'ShiftRight');
      return input;
    },
    /** True once per physical key press (consume('KeyR'), consume('Space')). */
    consume(code) { const p = pressed.has(code); pressed.delete(code); return p; },
    clear,
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
