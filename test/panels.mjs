// Closing a panel gives control back at once, even though its picture is still fading; reopening cancels the fade.
import assert from 'node:assert';
const names = new Set(), p = { style: {}, onpointerup: null, kids: 0, replaceChildren(...k) { this.kids = k.length; },
  classList: { add: (...a) => a.forEach(n => names.add(n)), remove: (...a) => a.forEach(n => names.delete(n)), contains: n => names.has(n) } };
Object.defineProperty(p, 'className', { set() { names.clear(); } });
globalThis.document = { getElementById: () => p };
const { showPanel, hidePanel, panelOpen } = await import('../mp/src/ui/dom.js');
const node = () => ({ classList: { add() {} } }), wait = () => new Promise(r => setTimeout(r, 200));
showPanel(node()); assert(panelOpen());
hidePanel(); assert(!panelOpen(), 'closed at once'); assert.equal(p.kids, 1, 'still drawn while it fades');
showPanel(node()); await wait(); assert(panelOpen() && p.kids === 1, 'the old fade must not empty a new panel');
hidePanel(); await wait(); assert.equal(p.style.display, 'none'); assert.equal(p.kids, 0);
console.log('panels ok');
