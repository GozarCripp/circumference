// render3d/passage.js — through a doorway. The game is in the next place at once and so are the controls; the picture lags: for
// IN ms the old place stays up while the hero walks on into the dark, then the new one comes up with the hero stepping out of it.
export const IN = 160, OUT = 400, PACE = 3.5;
const FROM = OUT * PACE / 1500;                        // tiles: so that the way out begins at a walk
/** How far back in the doorway the hero is drawn, t ms after the new place came up: a walk that settles where the game has them. */
export const inDoor = t => FROM * Math.max(0, 1 - t / OUT) ** 1.5;
/** Height above the floor that far into the stairs, whose steps begin half a tile in. */
export const onStairs = (d, up) => (up ? 1.1 : -1.1) * Math.max(0, d - .5);
