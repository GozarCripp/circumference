// render/renderer.js — the renderer façade. Every module imports this file; it forwards to one of two views:
//   2.5D (default): render/renderer2d.js, the isometric canvas.
//   3D   (?view=3d): render3d/view3d.js, an over-the-shoulder Three.js view, loaded on demand. Falls back to 2.5D when
//        WebGL or Three.js cannot load. Its WebGL canvas sits under #world, which stays on top for input and overlays.
import * as r2 from './renderer2d.js';
import { emit } from '../core/bus.js';

let mode = typeof location !== 'undefined' && /[?&]view=3d/.test(location.search) ? 'loading' : '2d';
let v3 = null, canvas = null;
export const is3d = () => mode === '3d';

export function initRenderer(cv) {
  canvas = cv;
  if (mode === '2d') { r2.initRenderer(cv); return; }
  import('../render3d/view3d.js').then(m => {
    if (!m.init(cv)) throw new Error('WebGL unavailable');
    v3 = m; mode = '3d';
    document.documentElement.classList.add('view3d');
    emit('opts', { view: '3d' });
  }).catch(e => {
    console.warn('[renderer] 3D view unavailable, using 2.5D:', e);
    mode = '2d'; r2.initRenderer(canvas); emit('opts', { view: '2d' });
  });
}
const pick = () => (mode === '3d' ? v3 : mode === '2d' ? r2 : null);
const fwd = (name, fallback) => (...a) => { const r = pick(); return r && r[name] ? r[name](...a) : fallback; };
export const render = fwd('render');
export const resize = fwd('resize');
export const zoomBy = fwd('zoomBy');
export const panBy = fwd('panBy');
export const setCameraOffset = fwd('setCameraOffset');
export const snapCamera = fwd('snapCamera');
export const getView = fwd('getView', null);
export const isAnimating = fwd('isAnimating', true);
export const frameGap = fwd('frameGap', 0);
export const renderStats = fwd('renderStats', {});
export const pickTile = fwd('pickTile', null);
export function tileToClient(x, y) { const r = pick(); return r ? r.tileToClient(x, y) : { x: innerWidth / 2, y: innerHeight / 2 }; }
// 3D only (no-ops in 2.5D)
export const mouseDown = fwd('mouseDown');
export const key = fwd('key', false);
export const releaseAll = fwd('releaseAll');
export const lockOn = fwd('lockOn');
export const touchStick = fwd('touchStick'), padsDim = fwd('padsDim'), padsEdit = fwd('padsEdit'), isTouch = fwd('isTouch', false);
export const lockedOn = fwd('lockedOn', null);
