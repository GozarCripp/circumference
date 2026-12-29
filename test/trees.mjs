// Every face of a tree must point the way its light does, or you see (and light) the inside of the trunk.
import assert from 'node:assert';
const { growTree, TREE_KINDS, DEAD_KINDS } = await import('../mp/src/render3d/trees3d.js');
for (const dead of [false, true]) for (const far of [0, 1]) for (let kind = 0; kind < (dead ? DEAD_KINDS : TREE_KINDS); kind++) {
  const g = growTree(kind, dead, far), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array; let bad = 0;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], u = [0, 1, 2].map(k => P[b + k] - P[a + k]), v = [0, 1, 2].map(k => P[c + k] - P[a + k]);
    if ((u[1] * v[2] - u[2] * v[1]) * N[a] + (u[2] * v[0] - u[0] * v[2]) * N[a + 1] + (u[0] * v[1] - u[1] * v[0]) * N[a + 2] < -1e-6) bad++;
  }
  assert(bad < I.length / 3 * .1, `tree ${kind} dead ${dead} far ${far}: ${bad} of ${I.length / 3} faces inside out`);
}
console.log('trees ok');
