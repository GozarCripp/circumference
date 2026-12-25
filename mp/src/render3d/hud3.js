// render3d/hud3.js — HUD the 3D view adds: stamina bar, use prompt, heading arrow on the minimap, touch stick and buttons.
/** A phone or tablet: a finger is the main pointer, or the browser says so itself. */
export const phone = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const CSS = `
#s3-stam{width:min(300px,60vw);height:11px;margin:4px 0;border-radius:5px;background:#120826cc;border:2px solid #120826;z-index:3;pointer-events:none;overflow:hidden;transition:opacity .4s}
#s3-stam i{display:block;height:100%;background:linear-gradient(180deg,#c8ffb0 0 35%,#4fd05a 36%);transform-origin:0 50%}
#s3-stam.out i{background:#ff5d6c}
#s3-use{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(100px + var(--safe-b,0px));z-index:3;pointer-events:none;color:#fff;font:15px "Titan One",system-ui,sans-serif;text-shadow:0 2px 0 #2a0a3a,0 0 6px #2a0a3a;white-space:nowrap}
#s3-use b{background:#ffd23f;color:#2a0a3a;border-radius:4px;padding:0 6px;margin-right:6px;text-shadow:none}
.s3-arrow{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none;z-index:2}
.s3-arrow i{position:absolute;left:-6px;top:-13px;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:12px solid #ffd23f}
html.view3d #hud .hd-map canvas{transform:none}
#s3-stick,.s3-btn{position:fixed;touch-action:none;z-index:4;border-radius:50%;user-select:none;-webkit-user-select:none}
#s3-stick{left:18px;bottom:calc(150px + var(--safe-b,0px));width:122px;height:122px;background:#1b0f3b88;border:3px solid #ff2fa0aa}
#s3-stick b{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px;border-radius:50%;background:#ffd23f;border:3px solid #2a0a3a;pointer-events:none}
.s3-btn{border:3px solid #2a0a3a;background:#ffd23fdd;color:#2a0a3a;font:13px "Titan One",system-ui,sans-serif;padding:0}
.s3-btn:active{filter:brightness(1.25)}
/* sideways phone: thumbs own the two bottom corners, the menu sits between them, bars and map keep the top */
@media (max-height:500px){
html.phone3d #s3-stick{left:14px;bottom:calc(14px + var(--safe-b,0px));width:112px;height:112px}
html.phone3d .s3-btn{transform:translateY(var(--drop))}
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
html.phone3d #log{left:calc(10px + var(--safe-l,0px));right:auto;top:126px;bottom:auto!important;width:270px;font-size:11px;line-height:1.2}
html.phone3d #log .hl-box:not(.open){max-height:84px;overflow:hidden}
}`;
const BTN = [['attack', 'Hit', 20, 160, 78], ['roll', 'Roll', 106, 150, 64], ['lock', 'Lock', 30, 250, 54], ['use', 'Use', 100, 226, 54]];
let stam = null, fill = null, use = null, arrow = null, ctl = null, lastUse = 0;
const el = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; document.body.appendChild(e); return e; };

export function initHud3(control) {
  ctl = control;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  stam = el('div', 's3-stam'); stam.setAttribute('role', 'progressbar'); stam.setAttribute('aria-label', 'Stamina'); fill = document.createElement('i'); stam.appendChild(fill);
  use = el('div', 's3-use');
  if (!phone) return;
  document.documentElement.classList.add('phone3d');
  const pad = el('div', 's3-stick'), knob = document.createElement('b'); pad.appendChild(knob);
  let id = null;
  const set = e => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const L = Math.hypot(x, y); if (L > 1) { x /= L; y /= L; } knob.style.transform = `translate(${x * R * .6}px,${y * R * .6}px)`; ctl.setStick(L < .16 ? 0 : x, L < .16 ? 0 : -y); };
  const end = e => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; ctl.setStick(0, 0); };
  pad.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { pad.setPointerCapture(id); } catch (_) { /* synthetic */ } set(e); });
  pad.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, end);
  for (const [what, txt, right, bottom, d] of BTN) {
    const b = el('button', '', 's3-btn'); b.textContent = txt; b.style.cssText = `right:${right}px;bottom:calc(${bottom}px + var(--safe-b,0px));width:${d}px;height:${d}px;--drop:${what === 'lock' || what === 'use' ? 136 : 142}px`;
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (what === 'attack') ctl.c.hold = true; ctl.press(what); });
    if (what === 'attack') for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, () => { ctl.c.hold = false; });
  }
}
export function updateHud3(c, now) {
  fill.style.transform = `scaleX(${Math.max(0, c.stam) / 100})`; stam.classList.toggle('out', c.stam <= 0); stam.style.opacity = c.stam >= 100 ? .35 : 1;
  if (!stam.placed) { const bars = document.querySelector('#hud .hd-bars'); if (bars) { bars.parentNode.after(stam); stam.placed = true; } }
  if (!arrow) { const map = document.querySelector('.hd-map'); if (map) { if (getComputedStyle(map).position === 'static') map.style.position = 'relative'; arrow = document.createElement('div'); arrow.className = 's3-arrow'; arrow.appendChild(document.createElement('i')); map.appendChild(arrow); } }
  if (arrow) arrow.style.transform = `rotate(${(-c.yaw * 180 / Math.PI).toFixed(1)}deg)`;
  if (now - lastUse < 150) return;
  lastUse = now;
  const p = ctl.prompt(); if (use.dataset.p === p) return;
  use.dataset.p = p; use.textContent = '';
  if (p) { if (p.startsWith('Talk')) { const b = document.createElement('b'); b.textContent = phone ? 'Use' : 'F'; use.appendChild(b); } use.append(p); }
}
