// data/gearlook.js — how each armour material looks, on the item icons (art/hero.js) and on the 3D hero (render3d/hero3d.js).
//   col    the material's own colour        tell   its accent: the icon's tell pixel, and what glows in the cracks
//   metal  0..1 how much it mirrors the sky rough  0..1 matt; below about .5 it shows a hard glint
//   glow   colour of the rim light, or ''   alpha  1 solid, less = see-through
//   facet  0..1 how hard it is cut          fur, crack  1 = strands of hair, glowing cracks
//   under  0..1 how far the straps, boots and mail of the piece take the material's colour too
export const LOOKS = {
  leather: { col: '#aa8866', tell: '#e6b93c', metal: 0, rough: .8, glow: '', alpha: 1, facet: 0, fur: 0, crack: 0, under: 0 },
  iron: { col: '#bbbbbb', tell: '#ffffff', metal: 1, rough: .34, glow: '', alpha: 1, facet: 0, fur: 0, crack: 0, under: 0 },
  bone: { col: '#eeeedd', tell: '#6b5f45', metal: 0, rough: .95, glow: '', alpha: 1, facet: 0, fur: 0, crack: 0, under: .5 },
  dog: { col: '#cc9966', tell: '#7a4a2a', metal: 0, rough: 1, glow: '', alpha: 1, facet: 0, fur: 1, crack: 0, under: .5 },
  bureaucrat: { col: '#9999aa', tell: '#d0312d', metal: 0, rough: .85, glow: '', alpha: 1, facet: 0, fur: 0, crack: 0, under: .7 },
  ghost: { col: '#ccddff', tell: '#1a1023', metal: 0, rough: .7, glow: '#a8c4ff', alpha: .45, facet: 0, fur: 0, crack: 0, under: 1 },
  obsidian: { col: '#2b1b4a', tell: '#ff6a00', metal: 0, rough: .12, glow: '#8a4dff', alpha: 1, facet: .7, fur: 0, crack: 1, under: .8 },
  diamond: { col: '#5decf5', tell: '#ffffff', metal: .35, rough: .08, glow: '#9ff6ff', alpha: 1, facet: 1, fur: 0, crack: 0, under: .8 },
  'space-age': { col: '#e6edf5', tell: '#3fa9ff', metal: 0, rough: .15, glow: '#3fa9ff', alpha: 1, facet: 0, fur: 0, crack: 0, under: .9 },
};
