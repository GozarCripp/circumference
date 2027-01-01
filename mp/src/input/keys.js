// input/keys.js — which key does what in the 3D view. Every action keeps one canonical name (the key it had from the start, which is what
// the rest of the code listens for); the player's own choice only says which real key stands for it. Keys are named by where they sit (e.code), so Shift changes nothing.
import { G, saveOpts } from '../core/state.js';

/** [canonical name, what the Menu calls it, its key unless the player picked another] */
export const ACTIONS = [
  ['attack', 'Attack', 'Shift'], [' ', 'Dodge roll', 'Space'], ['sprint', 'Sprint (hold)', 'E'], ['q', 'Drink healing potion', 'Q'], ['f', 'Use, talk, fish', 'F'], ['Tab', 'Next enemy', 'Tab'],
  ['w', 'Forward', 'W'], ['s', 'Back', 'S'], ['a', 'Left', 'A'], ['d', 'Right', 'D'], ['ArrowLeft', 'Turn left', 'ArrowLeft'], ['ArrowRight', 'Turn right', 'ArrowRight'], ['c', 'Swap shoulder', 'C'],
  ['1', 'Spell 1', '1'], ['2', 'Spell 2', '2'], ['3', 'Spell 3', '3'], ['4', 'Spell 4', '4'],
  ['g', 'Gear', 'G'], ['j', 'Journal', 'J'], ['b', 'Bestiary', 'B'], ['r', 'Rest', 'R'], ['k', 'Make camp', 'K'], ['m', 'Menu', 'M'], ['p', 'Pause', 'P'],
];
/** The real key's name: 'W', '1', 'Shift' (either one), 'Space', 'ArrowLeft'. */
export const codeOf = e => (e.code || (e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key)).replace(/^(Key|Digit)/, '').replace(/^Shift(Left|Right)$/, 'Shift');
const mine = () => (G.opts && G.opts.keys) || {};
const bound = a => mine()[a[0]] || a[2];
/** The key an action sits on, to show to the player. */
export const keyFor = id => bound(ACTIONS.find(a => a[0] === id)).replace(/^Arrow(.*)/, '$1 arrow').replace(/([a-z])([A-Z])/g, '$1 $2');
/** What a key press means: an action's canonical name, or the plain key if nobody claims it ('' if its own action has moved away). */
export function actionOf(e) {
  const code = codeOf(e), a = ACTIONS.find(q => bound(q) === code);
  if (a) return a[0];
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  return ACTIONS.some(q => q[0] === key) ? '' : key;
}
/** Keys the browser or the game keeps for itself. */
export const free = code => !!code && !/^(Escape|CapsLock|F\d+|(Control|Alt|Meta|OS).*|ContextMenu|Unidentified|Dead|Process)$/.test(code);
/** Give an action a key. Whoever had that key gets this one's old key, so nothing is ever left without one. */
export function bind(id, code) {
  const a = ACTIONS.find(q => q[0] === id), other = ACTIONS.find(q => bound(q) === code), old = bound(a);
  G.opts.keys = { ...mine(), [id]: code, ...(other && other !== a ? { [other[0]]: old } : {}) }; saveOpts();
}
export function resetKeys() { delete G.opts.keys; saveOpts(); }
