/* STARFALL shared hex library — loaded by the server (require) and the browsers (<script>) so
   movement costs and geometry are identical everywhere. Pointy-top axial hexes, odd-r layout. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SF = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const W = 120, H = 72, S3 = Math.sqrt(3);
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  const key = (q, r) => q + ',' + r;
  const parse = k => { const i = k.indexOf(','); return { q: +k.slice(0, i), r: +k.slice(i + 1) }; };
  const dist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
  const neighbors = (q, r) => DIRS.map(d => ({ q: q + d[0], r: r + d[1] }));
  // The original board is the starting chart. The playable envelope is deliberately
  // larger so server-generated frontier hexes can be added without a campaign reset.
  const inMap = (q, r) => { if (r < -96 || r >= H + 96) return false; const c = q + Math.floor(r / 2); return c >= -96 && c < W + 96; };
  const allTiles = () => { const a = []; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) a.push({ q: c - Math.floor(r / 2), r }); return a; };
  const toPixel = (q, r, s) => ({ x: s * S3 * (q + r / 2), y: s * 1.5 * r });
  function hexRound(qf, rf) {
    const x = qf, z = rf, y = -x - z; let rx = Math.round(x), ry = Math.round(y), rz = Math.round(z);
    const dx = Math.abs(rx - x), dy = Math.abs(ry - y), dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy > dz) ry = -rx - rz; else rz = -rx - ry;
    return { q: rx, r: rz };
  }
  const fromPixel = (x, y, s) => hexRound((S3 / 3 * x - y / 3) / s, (2 / 3 * y) / s);
  const COST = { void: 1, nebula: 2, asteroid: 2, hole: Infinity, system: 1, beacon: 1 };
  function ring(q, r, rad) { // every in-map hex within rad
    const out = [];
    for (let dq = -rad; dq <= rad; dq++) for (let dr = Math.max(-rad, -dq - rad); dr <= Math.min(rad, -dq + rad); dr++) { const nq = q + dq, nr = r + dr; if (inMap(nq, nr)) out.push({ q: nq, r: nr }); }
    return out;
  }
  // Binary-heap Dijkstra. Nodes are ordered by (cost, insertion sequence), which reproduces the exact
  // selection order of the previous linear-scan implementation (lowest cost, oldest first) so paths are
  // unchanged, while turning an O(n^2) flood into O(n log n). 12.10.0 performance fix.
  function dijkstra(start, costFn, maxCost) {
    const sk = key(start.q, start.r), cost = new Map([[sk, 0]]), prev = new Map();
    const heap = []; let seq = 0;
    const less = (a, b) => a.c < b.c || (a.c === b.c && a.s < b.s);
    const push = n => { let i = heap.push(n) - 1; while (i > 0) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; const t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && less(heap[l], heap[m])) m = l; if (r < heap.length && less(heap[r], heap[m])) m = r; if (m === i) break; const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m; } } return top; };
    push({ q: start.q, r: start.r, c: 0, s: seq++ });
    while (heap.length) {
      const cur = pop(), ck = key(cur.q, cur.r);
      if (cur.c > cost.get(ck)) continue;
      for (const n of neighbors(cur.q, cur.r)) {
        if (!inMap(n.q, n.r)) continue;
        const step = costFn(n.q, n.r); if (!isFinite(step)) continue;
        const nc = cur.c + step; if (nc > maxCost) continue;
        const nk = key(n.q, n.r);
        if (!cost.has(nk) || nc < cost.get(nk)) { cost.set(nk, nc); prev.set(nk, ck); push({ q: n.q, r: n.r, c: nc, s: seq++ }); }
      }
    }
    return { cost, prev };
  }
  function pathTo(res, start, goal) {
    const gk = key(goal.q, goal.r), sk = key(start.q, start.r);
    if (!res.cost.has(gk) || gk === sk) return null;
    const out = []; let k = gk;
    while (k !== sk) { out.push(parse(k)); k = res.prev.get(k); }
    return out.reverse();
  }
  /* 12.30.0 Phase 2 LOD altitudes (visual plan §6): effective hex size in
     device px decides silhouette vs terrain vs action detail, everywhere. */
  const lodFor = effHexPx => (!Number.isFinite(effHexPx) || effHexPx < 8) ? 'universe' : effHexPx <= 18 ? 'galaxy' : 'action';
  return { W, H, S3, DIRS, key, parse, dist, neighbors, inMap, allTiles, toPixel, fromPixel, hexRound, ring, COST, dijkstra, pathTo, lodFor };
});
