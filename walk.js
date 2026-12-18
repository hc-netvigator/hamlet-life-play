// Walking on the village's walk grid (0.5 m cells, "1" = blocked).
// The same grid is in the Godot project, so both versions walk the same way.
export class Walker {
  constructor(g) {
    this.c = g.cell; this.x0 = g.x0; this.z0 = g.z0; this.w = g.w; this.h = g.h;
    this.solid = new Uint8Array(g.w * g.h);
    g.rows.forEach((r, j) => { for (let i = 0; i < g.w; i++) this.solid[j * g.w + i] = r[i] === '1' ? 1 : 0; });
  }
  cell(x, z) { return [Math.floor((x - this.x0) / this.c), Math.floor((z - this.z0) / this.c)]; }
  centre(i, j) { return [this.x0 + (i + 0.5) * this.c, this.z0 + (j + 0.5) * this.c]; }
  ok(i, j) { return i >= 0 && j >= 0 && i < this.w && j < this.h && !this.solid[j * this.w + i]; }
  okAt(x, z) { const [i, j] = this.cell(x, z); return this.ok(i, j); }
  nearestFree(x, z) {
    let best = null, distance = Infinity;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      if (!this.ok(i, j)) continue;
      const [a, b] = this.centre(i, j), d = (a - x) ** 2 + (b - z) ** 2;
      if (d < distance) { best = [a, b]; distance = d; }
    }
    return best;
  }
  nearest(i, j) {
    if (this.ok(i, j)) return [i, j];
    for (let r = 1; r < 8; r++) {
      let best = null, bd = 1e9;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dy);
        if (this.ok(i + dx, j + dy) && d < bd) { best = [i + dx, j + dy]; bd = d; }
      }
      if (best) return best;
    }
    return null;
  }
  clear(a, b) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2) || 1;
    for (let k = 0; k <= n; k++) if (!this.okAt(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) return false;
    return true;
  }
  // A* over the grid, diagonals only where both sides are open; returns [[x,z], ...] starting at `from`
  findPath(from, to) {
    const s = this.nearest(...this.cell(...from)), e = this.nearest(...this.cell(...to));
    if (!s || !e) return [];
    const W = this.w, key = (i, j) => j * W + i, sk = key(...s), ek = key(...e);
    const g = new Float32Array(W * this.h).fill(Infinity), came = new Int32Array(W * this.h).fill(-1), closed = new Uint8Array(W * this.h);
    const heap = [], push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const hfn = (i, j) => { const dx = Math.abs(i - e[0]), dy = Math.abs(j - e[1]); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    g[sk] = 0; push(sk, hfn(...s));
    while (heap.length) {
      const [, k] = pop();
      if (closed[k]) continue;
      closed[k] = 1;
      if (k === ek) break;
      const i = k % W, j = (k / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const ni = i + dx, nj = j + dy;
        if (!this.ok(ni, nj)) continue;
        if (dx && dy && (!this.ok(i + dx, j) || !this.ok(i, j + dy))) continue;
        const nk = key(ni, nj), ng = g[k] + (dx && dy ? 1.414 : 1);
        if (ng < g[nk]) { g[nk] = ng; came[nk] = k; push(nk, ng + hfn(ni, nj)); }
      }
    }
    if (!closed[ek]) return [];
    const cells = [];
    for (let k = ek; k !== -1; k = came[k]) cells.push(k);
    cells.reverse();
    const goal = this.okAt(...to) ? to : this.centre(...e);
    const pts = [from, ...cells.slice(1, -1).map(k => this.centre(k % W, (k / W) | 0)), goal];
    // drop corners that aren't needed, so the walk looks natural
    const out = [from];
    for (let i = 0; i < pts.length - 1;) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clear(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  // move by (dx, dz) but not into blocked cells, sliding along walls
  slide(p, d) {
    const R = 0.12, okR = (x, z) => this.okAt(x, z) && this.okAt(x + R * Math.sign(d[0] || 0), z + R * Math.sign(d[1] || 0));
    if (okR(p[0] + d[0], p[1] + d[1])) return [p[0] + d[0], p[1] + d[1]];
    if (d[0] && okR(p[0] + d[0], p[1])) return [p[0] + d[0], p[1]];
    if (d[1] && okR(p[0], p[1] + d[1])) return [p[0], p[1] + d[1]];
    return p;
  }
}
