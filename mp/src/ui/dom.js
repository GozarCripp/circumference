// ui/dom.js — tiny DOM helpers shared by every UI module.
export { esc } from '../core/util.js';

/** document.getElementById */
export const $ = id => document.getElementById(id);

/** Create an element: el('button', {class:'btn', 'data-a':'go', onclick: fn}, 'Walk here' | [children]) */
export function el(tag, attrs = {}, kids = null) {
  const e = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k === 'html') e.innerHTML = v;                 // only with esc()'d content
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  if (kids != null) for (const c of [].concat(kids)) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

/** Inject a module's CSS once. id keeps it idempotent: css('hud', `#hud .row{…}`) */
export function css(id, text) {
  const sid = 'css-' + id;
  if (document.getElementById(sid)) return;
  const s = document.createElement('style');
  s.id = sid; s.textContent = text;
  document.head.appendChild(s);
}

/** Pointer-safe click: fires on pointerup without the 300ms delay and stops the tap reaching the world canvas.
 *  The browser still synthesises a 'click' after the pointerup, aimed at whatever is under the finger BY THEN — which,
 *  if fn just opened a panel, can be a control that did not exist when the finger went down. Nothing in the UI acts
 *  on 'click', and one capture-phase guard swallows the click that trails a handled tap, so it cannot follow a link. */
let lastTap = -1e9, guarded = false;
export function tap(node, fn) {
  if (!guarded) {
    guarded = true;
    document.addEventListener('click', e => { if (performance.now() - lastTap < 500) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  node.addEventListener('pointerup', e => { e.stopPropagation(); e.preventDefault(); lastTap = performance.now(); fn(e); });
  node.addEventListener('pointerdown', e => e.stopPropagation());
  node.addEventListener('click', e => e.stopPropagation());
}

// ---- the shared modal host (#panel). Gear, Bestiary, Journal, Menu, NPC dialog and the death screen all live here. ----
/** Show a modal: content is a DOM node (usually el('div', {class:'panel'}, …)). Replaces whatever was open. */
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let gone = 0;
export function showPanel(node) {
  const p = $('panel'); if (!p) return;
  const fresh = !panelOpen(); clearTimeout(gone); p.onpointerup = null; p.classList.remove('out', 'dying');
  if (fresh) { p.classList.add('in'); node.classList.add('pn-in'); }                  // a re-render of an open panel must not slide again
  p.replaceChildren(node); p.style.display = 'flex';
}
/** Closed at once as far as the game knows (panelOpen, taps pass through); only the picture lingers to fade. */
export function hidePanel() {
  const p = $('panel'); if (!p || !panelOpen()) return;
  const done = () => { p.style.display = 'none'; p.className = ''; p.replaceChildren(); };
  p.onpointerup = null; if (calm()) return done();
  p.classList.add('out'); gone = setTimeout(done, 150);
}
export const panelOpen = () => { const p = $('panel'); return !!p && p.style.display === 'flex' && !p.classList.contains('out'); };

let dark = null;
/** A new place comes up out of the dark instead of cutting. It only ever ends clear, and never starts fully black.
 *  shut: the dark closes in ms instead, until the next call lifts it (or by itself, if none comes). */
export function veil(ms = 350, shut = false) {
  if (calm()) return;
  let v = $('veil');
  if (!v) { v = el('div', { id: 'veil', style: { position: 'fixed', inset: '0', background: '#08040f', opacity: '0', pointerEvents: 'none', zIndex: '2' } }); document.body.append(v); }
  const go = (frames, duration) => { if (dark) dark.cancel(); dark = v.animate?.(frames, { duration, easing: 'ease-out' }); };
  if (shut) { go([{ opacity: 0 }, { opacity: .92, offset: ms / 1200 }, { opacity: .92, offset: .8 }, { opacity: 0 }], 1200); return; }
  requestAnimationFrame(() => go([{ opacity: .92 }, { opacity: 0 }], ms));          // next frame: the one that first draws the new place
}
