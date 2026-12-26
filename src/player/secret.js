// A word one types while riding, and that no help mentions. Its keys never reach the game (T, D, A and H all do something there).
// Pure but for listen(): test/secret.test.js.
import { t } from '../lang/index.js';
import { isTyping } from '../ui/dom.js';

const WORD = '!tdah';
const PAUSE = 2000; // ms between two of its keys, at most

export function createSecret(word = WORD) {
  let at = 0, last = -Infinity;
  /** A key goes down (event.key, ms, is it repeating) → 'no': not ours | 'part' of the word | 'done' */
  const press = (key, now, repeat = false) => {
    if (key.length !== 1) return 'no'; // Shift, for the !
    const c = key.toLowerCase();
    if (now - last > PAUSE) at = 0;
    if (repeat) return at > 0 && c === word[at - 1] ? 'part' : 'no'; // held, like W all the while
    at = c === word[at] ? at + 1 : c === word[0] ? 1 : 0;
    if (!at) return 'no';
    last = now;
    if (at < word.length) return 'part';
    at = 0;
    return 'done';
  };
  return { press };
}

/** The word switches the second gear of the e-assist on and off (bike-physics: turbo), until the page is closed. → stops listening */
export function listen(ctx, player, target = window) {
  const secret = createSecret();
  const onKey = (e) => {
    if (ctx.state !== 'ride' || e.ctrlKey || e.metaKey || typeof e.key !== 'string' || (typeof document !== 'undefined' && isTyping())) return;
    const heard = secret.press(e.key, e.timeStamp, e.repeat);
    if (heard === 'no') return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (heard !== 'done') return;
    player.turbo = !player.turbo;
    ctx.events.emit('toast', { text: t(player.turbo ? 'turbo.on' : 'turbo.off'), ms: 4500 });
  };
  target.addEventListener('keydown', onKey, true);
  return () => target.removeEventListener('keydown', onKey, true);
}
