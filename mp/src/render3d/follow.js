// render3d/follow.js — how the camera keeps itself behind the hero. Pure numbers, tested by test/follow.mjs.
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const FOLLOW_CAM = { rate: 1.75, wait: 700, turn: 2.7, recentre: 90 };      // steering speed (radians/s), ms it leaves your own look alone, arrow-key speed, recentring time
/** Steering: going sideways swings the camera round; straight ahead or straight at the camera leaves it still. */
export const steer = (yaw, move, m, dt) => wrap(yaw + Math.sin(wrap(move - yaw)) * FOLLOW_CAM.rate * m * dt / 1000);
/** Swing round to an angle, the short way. */
export const swing = (yaw, to, ms, dt) => wrap(yaw + wrap(to - yaw) * (1 - Math.exp(-dt / ms)));
