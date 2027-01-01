// render3d/hud3.js — HUD the 3D view adds: stamina bar, use prompt, heading arrow on the minimap, touch stick and buttons.
import { isKnown, potCount } from '../game/potions.js';
import { panelOpen } from '../ui/dom.js';
import { G, saveOpts } from '../core/state.js';
import { keyFor } from '../input/keys.js';

/** A phone or tablet: a finger is the main pointer, or the browser says so itself. */
export const phone = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const CSS = `
#s3-stam{width:min(300px,60vw);height:11px;margin:4px 0;border-radius:5px;background:#120826cc;border:2px solid #120826;z-index:3;pointer-events:none;overflow:hidden;transition:opacity .4s}
#s3-stam i{display:block;height:100%;background:linear-gradient(180deg,#c8ffb0 0 35%,#4fd05a 36%);transform-origin:0 50%}
#s3-stam.out i{background:#ff5d6c}
#s3-use{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(100px + var(--safe-b,0px));z-index:3;pointer-events:none;color:#fff;font:15px "Titan One",system-ui,sans-serif;text-shadow:0 2px 0 #2a0a3a,0 0 6px #2a0a3a;white-space:nowrap;opacity:0;transition:opacity .18s}
@media (prefers-reduced-motion:reduce){#s3-use{transition:none}}
#s3-use b{background:#ffd23f;color:#2a0a3a;border-radius:4px;padding:0 6px;margin-right:6px;text-shadow:none}
.s3-arrow{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:2}
.s3-arrow i{position:absolute;left:-6px;top:-13px;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:12px solid #ffd23f}
html.view3d #hud .hd-map canvas{transform:none}
#s3-stick,#s3-pads{position:fixed;left:0;top:0;z-index:4;user-select:none;-webkit-user-select:none}
#s3-stick{width:122px;height:122px;box-sizing:border-box;border-radius:50%;background:#1b0f3b66;border:3px solid #ff2fa0aa;pointer-events:none;opacity:.4;transition:opacity .25s}
#s3-stick.on{opacity:1}
#s3-stick b{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:#ffd23f;border:3px solid #2a0a3a;box-sizing:border-box}
#s3-stick.run b{background:#ff5da8}
#s3-pads{width:0;height:0;transition:opacity .2s}
#s3-pads .attack,#s3-pads .roll{font-size:21px}
#s3-pads .use{font-size:17px}
#s3-pads.dim{opacity:.4}
#s3-pads.edit{z-index:60;opacity:1}
#s3-pads.edit .s3-btn{cursor:move;opacity:1}
#s3-pads.edit .sel{outline:4px dashed #fff;outline-offset:3px}
.s3-btn{position:absolute;touch-action:none;border-radius:50%;border:3px solid #2a0a3a;background:#ffd23fdd;color:#2a0a3a;font:14px "Titan One",system-ui,sans-serif;padding:0;-webkit-touch-callout:none}
html.phone3d #log{pointer-events:none;left:calc(10px + var(--safe-l,0px));right:auto;top:158px;bottom:auto!important;width:min(420px,46vw)}
html.phone3d #log button,html.phone3d #log .open{pointer-events:auto}
.s3-btn:active{filter:brightness(1.25)}
#s3-pads.climb .s3-btn:not(.roll):not(.heal){opacity:.3}
.s3-btn.heal{background:#7dff8add;white-space:pre-line;line-height:1.05}
.s3-btn.none{opacity:.45}
/* sideways phone: thumbs own the two bottom corners, the menu sits between them, bars and map keep the top */
@media (max-height:500px){
html.phone3d #hotbar{left:50%;right:auto;width:300px;transform:translateX(-50%)}
html.phone3d #hotbar .hb-b{min-height:38px;padding:2px 1px}
html.phone3d #hotbar .hb-b .hb-i{font-size:14px;line-height:15px}
html.phone3d #hotbar .hb-b .hb-t{font-size:9px}
html.phone3d #hotbar .hb-gem{width:38px;height:38px;font-size:17px}
html.phone3d #hud .hd-main{max-width:330px}
html.phone3d #hud .hd-bars .bar{height:18px}
html.phone3d #hud .hd-lv{height:26px}
html.phone3d #hud .hd-chips .chip{font-size:11px;line-height:16px}
html.phone3d #hud .hd-dex{display:none}
html.phone3d #hud .hd-slot,html.phone3d #hud .hd-map:not(.big){width:104px;height:104px}
html.phone3d #hud .hd-zone{max-width:100%}
html.phone3d #log{top:126px;width:270px;font-size:11px;line-height:1.2}
html.phone3d #log .hl-box:not(.open){max-height:84px;overflow:hidden}
}`;
const BTN = [['attack', 'Hit', 112], ['roll', 'Roll', 112], ['use', 'Use', 70], ['heal', 'Heal', 56]];          // and how wide. No Lock: the game picks the target (target.js)
/** Centres unless the player moved them, from Hit's: Roll as big as Hit and well clear of it, Use up in the gap. gap: Hit to Roll; k: everything smaller where the screen is. */
const spread = () => { const [gap, k] = innerWidth < 600 ? [130, .82] : innerHeight < 500 ? [170, .9] : [190, 1]; return { gap, k, at: { attack: [0, 0], roll: [-gap, 0], use: [-gap / 2, gap < 150 ? -92 : -64], heal: [8, -94] } }; };
let stam = null, fill = null, use = null, arrow = null, ctl = null, lastUse = 0;
const el = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; document.body.appendChild(e); return e; };

export function initHud3(control) {
  ctl = control;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  stam = el('div', 's3-stam'); stam.setAttribute('role', 'progressbar'); stam.setAttribute('aria-label', 'Stamina'); fill = document.createElement('i'); stam.appendChild(fill);
  use = el('div', 's3-use');
  if (!phone) return;
  document.documentElement.classList.add('phone3d');
  pad = el('div', 's3-stick'); knob = document.createElement('b'); pad.appendChild(knob);
  pads = el('div', 's3-pads');
  for (const [what, txt, d] of BTN) {
    const b = document.createElement('button'); b.className = 's3-btn ' + what; b.textContent = txt; b.style.cssText = `width:${d}px;height:${d}px;margin:${-d / 2}px`; pads.appendChild(b);
    let at = null;
    b.addEventListener('pointerdown', e => { e.preventDefault(); at = [e.clientX, e.clientY]; try { b.setPointerCapture(e.pointerId); } catch (_) { /* synthetic */ } if (editing) { sel = what; padsHome(); return; } if (what === 'attack') ctl.c.hold = true; ctl.press(what); });
    b.addEventListener('pointermove', e => { if (!at) return; if (editing) { const p = spot(what); put(what, p.x + e.clientX - at[0], p.y + e.clientY - at[1], p.s); at = [e.clientX, e.clientY]; return; } ctl.look(e.clientX - at[0], e.clientY - at[1], LOOK); at = [e.clientX, e.clientY]; });      // a thumb that slides off a button still looks around
    for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, () => { if (at && editing) saveOpts(); at = null; if (what === 'attack') ctl.c.hold = false; });
  }
  const home = () => { stickAt(94, innerHeight - (innerHeight < 500 ? 84 : 130)); padsHome(); };
  home(); addEventListener('resize', home);
}
export const LOOK = .0062;                                          // touch: radians per pixel dragged
const R = 61;                                                       // the stick's radius
let pad = null, knob = null, pads = null, sx = 0, sy = 0;
function stickAt(x, y) { sx = x; sy = y; pad.style.transform = `translate(${x - R}px,${y - R}px)`; }
/** The stick grows under the thumb, and comes along if the thumb wanders. Pushed well past its rim, you sprint. */
export function touchStick(how, x, y) {
  if (!pad) return;
  pad.classList.toggle('on', how !== 'up');
  if (how === 'up') { knob.style.transform = ''; pad.classList.remove('run'); ctl.setStick(0, 0); ctl.setSprint(false); return; }
  if (how === 'down') stickAt(x, y);
  let dx = x - sx, dy = y - sy, L = Math.hypot(dx, dy); const far = L / R;
  if (far > 1.9) { stickAt(x - dx / far * 1.9, y - dy / far * 1.9); dx = x - sx; dy = y - sy; L = Math.hypot(dx, dy); }
  const k = L > R ? 1 / L : 1 / R; dx *= k; dy *= k;
  knob.style.transform = `translate(${dx * R * .7}px,${dy * R * .7}px)`; pad.classList.toggle('run', far > 1.45); ctl.setSprint(far > 1.45);
  if (far < .16) ctl.setStick(0, 0); else ctl.setStick(dx, -dy);
}
const layout = () => (innerWidth > innerHeight ? 'wide' : 'tall');      // the player's own places, one set for each way the screen is held
let editing = false, sel = 'attack', around = null;
/** Where a button sits and how big it is: the player's choice (kept from the bottom right corner), or its own place beside the others. Always on the screen. */
function spot(what) {
  const d = BTN.find(b => b[0] === what)[2], own = ((G.opts && G.opts.pads) || {})[layout()]?.[what], { x, y, k, at } = around;
  const s = own ? own.s : k, r = d * s / 2, hold = (v, max) => Math.max(r, Math.min(max - r, v));
  return { x: hold(own ? innerWidth - own.r : x + at[what][0] * k, innerWidth), y: hold(own ? innerHeight - own.b : y + at[what][1] * k, innerHeight), s };
}
function put(what, x, y, s) {
  const all = G.opts.pads || (G.opts.pads = {}), now = all[layout()] || (all[layout()] = {});
  now[what] = { r: Math.round(innerWidth - x), b: Math.round(innerHeight - y), s }; padsHome();
}
/** The Menu's button editor. 'on': the buttons show over the panel and can be dragged; 1 / -1: the last one touched grows / shrinks; 'reset': all as they were. */
export function padsEdit(how) {
  if (!pads) return;
  if (how === 'on') { editing = true; pads.classList.add('edit'); pads.style.visibility = ''; }
  else if (how === 'reset') { if (G.opts.pads) delete G.opts.pads[layout()]; saveOpts(); }
  else { const p = spot(sel), d = BTN.find(b => b[0] === sel)[2]; put(sel, p.x, p.y, Math.round(Math.max(44 / d, Math.min(190 / d, p.s + how * 10 / d)) * 100) / 100); saveOpts(); }      // never smaller than a fingertip
  padsHome();
}
export const isTouch = () => phone;
/** The buttons keep to the bottom right corner, above the menu bar where that reaches under them, or where the player put them. They never follow the thumb. */
function padsHome() {
  const { gap, k, at } = spread(), e = document.querySelector('#hotbar'), bar = e && e.getBoundingClientRect(), x = innerWidth - 66 * k;
  const low = bar && bar.height && bar.right > x - (gap + 56) * k && bar.top > innerHeight * .5 ? bar.top : innerHeight; around = { x, y: low - 64 * k, k, at };
  for (const [what] of BTN) {
    const b = pads.querySelector('.' + what), p = spot(what), to = `translate(${p.x}px,${p.y}px) scale(${p.s})`;
    if (b.dataset.to !== to) { b.dataset.to = to; b.style.transform = to; }
    b.classList.toggle('sel', editing && what === sel);
  }
}
export const padsDim = on => { if (pads) pads.classList.toggle('dim', on); };
export function updateHud3(c, now) {
  fill.style.transform = `scaleX(${Math.max(0, c.stam) / 100})`; stam.classList.toggle('out', c.stam <= 0); stam.style.opacity = c.stam >= 100 ? .35 : 1;
  if (!stam.placed) { const bars = document.querySelector('#hud .hd-bars'); if (bars) { bars.parentNode.after(stam); stam.placed = true; } }
  if (!arrow) { const map = document.querySelector('.hd-map'); if (map) { if (getComputedStyle(map).position === 'static') map.style.position = 'relative'; arrow = document.createElement('div'); arrow.className = 's3-arrow'; arrow.appendChild(document.createElement('i')); map.appendChild(arrow); } }
  if (arrow) arrow.style.transform = `rotate(${(-c.yaw * 180 / Math.PI).toFixed(1)}deg)`;
  if (editing && !(panelOpen() && document.querySelector('.pn-pads'))) { editing = false; pads.classList.remove('edit'); }
  if (pads) { pad.style.visibility = panelOpen() ? 'hidden' : ''; pads.style.visibility = panelOpen() && !editing ? 'hidden' : ''; }
  if (now - lastUse < 150) return;
  lastUse = now; if (pads) padsHome();                                // the menu bar may have come, gone or grown
  if (pads && pads.classList.contains('climb') !== !!c.cl) { pads.classList.toggle('climb', !!c.cl); pads.querySelector('.roll').textContent = c.cl ? 'Let go' : 'Roll'; }
  const heal = pads && pads.querySelector('.heal'), n = heal && (isKnown('heal') ? potCount('heal') : '?');
  if (heal && heal.dataset.n !== String(n)) { heal.dataset.n = n; heal.textContent = `Heal\n${n}`; heal.classList.toggle('none', !n || n === '?'); }
  const p = phone ? ctl.prompt().replace(' · Roll lets go', '') : ctl.prompt(); if (use.dataset.p === p) return;
  use.dataset.p = p; use.style.opacity = p ? 1 : 0;      // gone: the old words stay while they fade
  if (p) { use.textContent = ''; if (/^(Talk|Fish$|Reel)/.test(p)) { const b = document.createElement('b'); b.textContent = phone ? 'Use' : keyFor('f'); use.appendChild(b); } use.append(p); }
}
