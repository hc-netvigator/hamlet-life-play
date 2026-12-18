// Hamlet Life: where things stand in the village. Built from village_layout.json plus the
// new buildings, the animal pen, the field plots and everything you can chop, break or pick.
// Pure data (no drawing), so the rules and the tests can use it too.

export const HOME = { id: 'home', s: 'home', x: 6.45, z: 7.45, w: 4.3, d: 2.1, name: 'Home' };      // bigger than before, and you can walk in
export const GRANARY = { id: 'granary', s: 'granary', x: 9.75, z: 7.5, w: 1.85, d: 1.2, name: 'Granary' };
export const COTTAGES = [[14.2, 12.0], [17.8, 12.0], [14.2, 15.6], [17.8, 15.6]].map(([x, z], i) => ({ id: 'house' + i, i, x, z, w: 2.85, d: 1.65, name: 'Cottage ' + (i + 1) }));
export const PEN = { x0: 0.6, x1: 6.2, z0: 1.4, z1: 5.4, gate: 3.4, gateSide: 'south' };       // fence line; gate gap on the south side
export const COOP = { id: 'coop', s: 'coop', x: 1.75, z: 3.1, w: 1.5, d: 1.0 };
export const BARN = { id: 'barn', s: 'barn', x: 4.55, z: 3.1, w: 2.3, d: 1.2 };
export const ROAM = { x0: 1.0, x1: 5.8, z0: 3.6, z1: 5.0 };                  // where the animals wander
export const ROCKPILES = [[13.3, 2.4], [19.3, 2.3], [20.3, 10.5], [1.4, 16.6]];

// 6 x 4 plots inside the fenced field
export function plotsOf(f) {
  const out = [], cols = 6, rows = 4, dx = (f.x1 - f.x0 - .5) / cols, dz = (f.z1 - f.z0 - .5) / rows;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
    out.push({ i: out.length, col: i, row: j, x: f.x0 + .25 + dx * (i + .5), z: f.z0 + .25 + dz * (j + .5), hw: dx * .44, hd: dz * .42 });
  return out;
}

const inBox = (x, z, b, m = 0) => x > b[0] - m && x < b[1] + m && z > b[2] - m && z < b[3] + m;
const foot = o => [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d, o.z];

export function buildWorld(L) {
  const W = {};
  W.coop = COOP; W.barn = BARN; W.pen = PEN; W.roam = ROAM;
  resetLayout(W, L);
  const clearZones = [foot(HOME), foot(GRANARY), [PEN.x0 - .3, PEN.x1 + .3, PEN.z0, PEN.z1 + 1.1], ...COTTAGES.map(foot), ...ROCKPILES.map(([x, z]) => [x - .7, x + .7, z - .6, z + .2])];
  W.clearZones = clearZones;
  const cleared = it => clearZones.some(b => inBox(it.x, it.z, b, .5));
  W.items = L.items.filter(it => it.m.startsWith('path') || it.m.startsWith('fence') || !cleared(it));
  W.removed = L.items.filter(it => !W.items.includes(it));
  // things you can work on. Trees in the village can be chopped (the wild margin stays), rocks broken, persimmons picked
  const [SX, SZ] = L.size, inside = it => it.x > -.6 && it.x < SX - .4 && it.z > -.6 && it.z < SZ - .4;
  W.nodes = [];
  W.items.forEach((it, n) => {
    if ((it.m === 'round_tree' || it.m === 'pine_tree') && inside(it)) W.nodes.push({ id: 't' + n, kind: 'tree', item: it, x: it.x, z: it.z });
    else if (it.m === 'persimmon_tree') W.nodes.push({ id: 'p' + n, kind: 'fruit', item: it, x: it.x, z: it.z });
    else if (it.m === 'mossy_rock') W.nodes.push({ id: 'r' + n, kind: 'rock', item: it, x: it.x, z: it.z });
  });
  ROCKPILES.forEach(([x, z], n) => W.nodes.push({ id: 'k' + n, kind: 'rock', big: true, x, z }));
  W.isClear = (x, z) => !clearZones.some(b => inBox(x, z, b, .4));
  return W;
}

// the things the player can move: fresh copies at their starting spots
export function resetLayout(W, L) {
  W.home = { ...HOME }; W.granary = { ...GRANARY }; W.houses = COTTAGES.map(o => ({ ...o })); W.plots = plotsOf(L.field);
}
export const plotAt = (i, x, z) => ({ i, col: 0, row: 0, x, z, hw: .46, hd: .46, free: true });

// open the walk grid where things were removed, then close it where the new buildings and fences stand
export function fixWalkGrid(walker, W) {
  const set = (x0, x1, z0, z1, v) => {
    for (let z = z0; z <= z1 + 1e-6; z += .25) for (let x = x0; x <= x1 + 1e-6; x += .25) {
      const [i, j] = walker.cell(x, z);
      if (i >= 0 && j >= 0 && i < walker.w && j < walker.h) walker.solid[j * walker.w + i] = v;
    }
  };
  for (const it of W.removed) set(it.x - .5, it.x + .5, it.z - .5, it.z + .5, 0);
  const blockFoot = o => set(o.x - o.w / 2 + .15, o.x + o.w / 2 - .15, o.z - o.d, o.z - .2, 1);
  [W.home, W.granary, W.coop, W.barn, ...W.houses].forEach(blockFoot);
  for (const [x, z] of ROCKPILES) set(x - .45, x + .45, z - .3, z, 1);
  // (the fences come last, in fenceGrid, because the player can take pieces down and put new ones up)
}

// every piece of fence: a line from (x0, z0) to (x1, z1), at most a metre long. It runs side to side when z0 === z1,
// front to back when x0 === x1. Ids: L = the old garden fence from the layout, P = the animal pen, D = the town paddock, N = built by the player
export function fencePieces(L, S) {
  const out = [], seg = (id, x0, z0, x1, z1, o = {}) => out.push({ id, x0, z0, x1, z1, x: (x0 + x1) / 2, z: Math.max(z0, z1), ...o });
  L.items.forEach((it, n) => {
    if (it.m === 'fence_gate') return seg('L' + n, it.x - .5, it.z, it.x + .5, it.z, { gate: true, door: true });   // a gate: two tall posts, a way through
    if (it.m !== 'fence_section') return;
    if (Math.abs(it.r) < .1) seg('L' + n, it.x - .5, it.z, it.x + .5, it.z); else seg('L' + n, it.x, it.z - .5, it.x, it.z + .5);
  });
  const run = (tag, a, b, fixed, across) => { let k = 0; for (let v = a; v < b - .01; v += 1, k++) { const w = Math.min(b, v + 1); across ? seg(tag + k, v, fixed, w, fixed) : seg(tag + k, fixed, v, fixed, w); } };
  for (const [P, tag] of [[PEN, 'P'], [PADDOCK, 'D']]) {
    const north = P.gateSide === 'north', zg = north ? P.z0 : P.z1, zs = north ? P.z1 : P.z0;
    run(tag + 's', P.x0, P.x1, zs, true);
    run(tag + 'w', P.z0, P.z1, P.x0, false); run(tag + 'e', P.z0, P.z1, P.x1, false);
    run(tag + 'a', P.x0, P.gate - .55, zg, true); run(tag + 'b', P.gate + .55, P.x1, zg, true);
    seg(tag + 'g', P.gate - .55, zg, P.gate + .55, zg, { gate: true });
  }
  (S?.fences || []).forEach(([x, z, r], i) => r ? seg('N' + i, x, z - .5, x, z + .5) : seg('N' + i, x - .5, z, x + .5, z));
  return out;
}
// open the walk grid where fences were taken down, then close it along every fence that stands
export function fenceGrid(walker, pieces, down = {}) {
  const set = (x0, x1, z0, z1, v) => {
    for (let z = z0; z <= z1 + 1e-6; z += .25) for (let x = x0; x <= x1 + 1e-6; x += .25) {
      const [i, j] = walker.cell(x, z);
      if (i >= 0 && j >= 0 && i < walker.w && j < walker.h) walker.solid[j * walker.w + i] = v;
    }
  };
  const line = (f, v) => set(Math.min(f.x0, f.x1), Math.max(f.x0, f.x1), Math.min(f.z0, f.z1), Math.max(f.z0, f.z1), v);
  for (const f of pieces) line(f, 0);
  walker.base = walker.solid.slice();          // the grid with no fences at all, to check where a fence may go
  for (const f of pieces) if (!down[f.id]) { if (f.gate) { set(f.x0, f.x0, f.z0, f.z0, 1); set(f.x1, f.x1, f.z1, f.z1, 1); } else line(f, 1); }
}
// how far a point is from a piece of fence
export function fenceDist(f, x, z) {
  const dx = f.x1 - f.x0, dz = f.z1 - f.z0, t = Math.max(0, Math.min(1, ((x - f.x0) * dx + (z - f.z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - (f.x0 + dx * t), z - (f.z0 + dz * t));
}

// ---------- across the river: the market town (v3) ----------
// The old map stopped at the river (x 21.5 to 23.5). The town fills a new strip east of it,
// joined to the village street by a stone bridge at z = 9.
export const SX_TOWN = 44, SZ_NEW = 26;        // the map grows from 26 x 18 m to 44 x 26 m
export const BRIDGE = { x: 22.5, z: 9.0, w: 2.6 };
export const BRIDGE2 = { x: 22.5, z: 22.0, w: 2.3 };     // a wooden footbridge in the south meadows
// shops and sights. w = drawn width (metres), d = depth of the blocked footprint
export const TOWN = [
  { id: 'watermill', s: 'watermill', x: 25.9, z: 6.6, w: 4.03, d: 1.5, name: 'Watermill' },
  { id: 'teahouse', s: 'teahouse', x: 30.0, z: 7.7, w: 3.58, d: 1.5, name: 'Tea house' },
  { id: 'store', s: 'store', x: 34.0, z: 7.7, w: 3.81, d: 1.5, name: 'General store' },
  { id: 'forge', s: 'forge', x: 38.0, z: 7.7, w: 3.36, d: 1.4, name: 'Forge' },
  { id: 'temple', s: 'temple', x: 41.5, z: 6.0, w: 3.92, d: 1.6, name: 'Temple' },
  { id: 'stall', s: 'stall', x: 28.3, z: 11.4, w: 2.02, d: .8, name: 'Market stall' },
  { id: 'well', s: 'well', x: 31.7, z: 11.7, w: 1.57, d: .7, name: 'Well' },
  { id: 'pavilion', s: 'pavilion', x: 39.4, z: 12.0, w: 2.46, d: 1.1, name: 'Pavilion' },
  { id: 'workshop', s: 'workshop', x: 26.6, z: 16.9, w: 3.58, d: 1.5, name: 'Workshop' },
];
export const POND = { x: 31.7, z: 16.0, rx: 1.15, rz: .6, w: 2.6 };          // centre of the water, drawn width
export const PADDOCK = { x0: 37.6, x1: 43.0, z0: 14.2, z1: 17.3, gate: 41.6, gateSide: 'north' };
export const DUCK_ROAM = { x0: 29.4, x1: 34.2, z0: 14.6, z1: 17.4 };
export const PADDOCK_ROAM = { x0: 38.2, x1: 42.4, z0: 15.0, z1: 16.9 };
export const PET_ROAM = { x0: 4.2, x1: 10.0, z0: 7.7, z1: 8.7 };
export const HIVE = { x: 12.7, z: 6.4 };
// standing scenery in town and along the river; flat = painted on the ground
export const TOWN_SCENERY = [
  ['rice_paddy', 35.0, 17.0, { flat: true, w: 3.0 }], ['bridge_stone', BRIDGE.x, BRIDGE.z + .62, { flat: true, w: BRIDGE.w }],
  ['bridge_wood', 31.7, 15.2, { skip: true }],
  ['banyan', 35.6, 12.7], ['willow', 24.4, 13.4], ['willow', 20.7, 14.4], ['willow', 24.3, 2.3], ['willow', 20.6, 1.9, { s: .9 }],
  ['bamboo', 42.9, 11.6], ['bamboo', 43.1, 2.2, { s: 1.1 }], ['bamboo', 36.9, 1.4], ['bamboo', 28.6, 1.6, { s: .9 }],
  ['cliff', 33.1, 1.6], ['boulder', 30.7, 3.0], ['boulder', 38.0, 3.4, { s: .8 }], ['boulder', 24.7, 10.6, { s: .7 }],
  ['reeds', 21.35, 12.2], ['reeds', 23.7, 15.6], ['reeds', 21.3, 5.9, { s: .9 }], ['reeds', 23.75, 11.4, { s: .8 }],
  ['reeds', 30.3, 16.5, { s: .85 }], ['reeds', 33.15, 16.1, { s: .8 }],
  ['river_stones', 22.4, 3.8], ['river_stones', 22.6, 13.8, { s: .9 }], ['river_stones', 22.3, 16.8, { s: .8 }],
];
// the townsfolk: where they spend their day, and how far they wander from it
export const FOLK_SPOTS = {
  peddler: [28.3, 12.0, .8], fishwife: [24.5, 9.9, 1.0], smith: [38.0, 8.3, .9], teaaunt: [30.0, 8.3, .9],
  cloth: [34.0, 8.3, .9], doctor: [39.4, 12.6, 1.1], elder: [41.5, 6.6, .8], girl: [31.0, 14.3, 2.0],
};

const offBridge = z => Math.abs(z - BRIDGE.z) > .55 && Math.abs(z - BRIDGE2.z) > .5;
const onRiver = (x, z) => x > 21.5 && x < 23.5 && offBridge(z);
export const isWater = (x, z, L) => (x > L.water.x0 + .05 && x < L.water.x1 - .05 && offBridge(z))
  || ((x - POND.x) / POND.rx) ** 2 + ((z - POND.z) / POND.rz) ** 2 < 1;

// grow the layout eastwards: a wider map, a wider walk grid, the street across the bridge, and no forest in town
export function extendLayout(L) {
  if (L.size[0] >= SX_TOWN) return L;
  L.items = L.items.filter(it => it.x < 23.3);         // the old east bank forest makes way for the town
  const g = L.walk, oldW = g.w, newW = Math.round((SX_TOWN - g.x0) / g.cell), newH = Math.round((SZ_NEW - g.z0) / g.cell);
  // the old south edge row was a wall; open it like the row above, then add open meadow rows below
  g.rows[g.h - 1] = g.rows[g.h - 2];
  while (g.rows.length < newH) g.rows.push('0'.repeat(oldW));
  g.h = newH;
  g.rows = g.rows.map((r, j) => {
    let s = j < 36 ? r.slice(0, 44) : '';               // the old village, up to the river
    if (j >= 36) for (let i = 0; i < 44; i++) { const x = g.x0 + (i + .5) * g.cell, z = g.z0 + (j + .5) * g.cell; s += i === 0 || j === newH - 1 || onRiver(x, z) ? '1' : '0'; }
    for (let i = 44; i < newW; i++) {
      const x = g.x0 + (i + .5) * g.cell, z = g.z0 + (j + .5) * g.cell;
      const edge = j === 0 || j === newH - 1 || i === newW - 1;
      s += edge || onRiver(x, z) ? '1' : '0';
    }
    return s;
  });
  // the street across the bridge: open the river bank on the village side too
  for (let j = 0; j < g.h; j++) { const z = g.z0 + (j + .5) * g.cell; if (!offBridge(z)) g.rows[j] = g.rows[j].slice(0, 40) + '0'.repeat(8) + g.rows[j].slice(48); }
  g.w = newW; L.size = [SX_TOWN, SZ_NEW];
  // the south meadows: two groves, a few rocks and persimmons, open grass in between for building and farming
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) - 1) / 2147483646;
  const block = (x, z) => { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((z - g.z0) / g.cell); if (j >= 0 && j < g.h && i >= 0 && i < g.w) g.rows[j] = g.rows[j].slice(0, i) + '1' + g.rows[j].slice(i + 1); };
  const put = (m, x, z, sc) => { L.items.push({ m, x: +x.toFixed(2), z: +z.toFixed(2), r: 0, s: sc }); if (m !== 'flower_clump' && m !== 'bush') block(x, z); };
  for (const [x0, x1, z0, z1, n] of [[.5, 7.5, 19.5, 25, 14], [35, 43, 19.5, 25, 14], [24.5, 28, 23, 25.2, 4]]) for (let k = 0; k < n; k++) put(r() < .55 ? 'pine_tree' : 'round_tree', x0 + r() * (x1 - x0), z0 + r() * (z1 - z0), .8 + r() * .35);
  for (const [x, z] of [[13.2, 24.4], [15.6, 24.8], [18.0, 24.3]]) put('persimmon_tree', x, z, 1);
  for (const [x, z] of [[9.5, 19.6], [19.8, 19.4], [27.6, 19.8], [33.4, 24.6], [10.6, 25.1]]) put('mossy_rock', x, z, .9 + r() * .3);
  for (let k = 0; k < 10; k++) put(r() < .5 ? 'flower_clump' : 'bush', 8 + r() * 26, 18.6 + r() * 6.6, .8 + r() * .4);
  // a second path: south from the village crossroads, over the footbridge, and up to the town
  for (let z = 16; z <= 21; z++) L.items.push({ m: 'path_straight', x: 11, z, r: 0, s: 1 });
  for (let x = 11; x <= 29; x++) L.items.push({ m: 'path_straight', x, z: 22, r: 0, s: 1 });
  for (let z = 13; z <= 21; z++) L.items.push({ m: 'path_straight', x: 29, z, r: 0, s: 1 });
  for (let x = 21; x <= 43; x++) L.items.push({ m: x === 43 ? 'path_end' : 'path_straight', x, z: 9, r: 0, s: 1 });
  for (let z = 7; z < 9; z++) L.items.push({ m: 'path_straight', x: 41, z, r: 0, s: 1 });
  void oldW;
  return L;
}

export function blockTown(walker) {
  const set = (x0, x1, z0, z1, v = 1) => {
    for (let z = z0; z <= z1 + 1e-6; z += .25) for (let x = x0; x <= x1 + 1e-6; x += .25) {
      const [i, j] = walker.cell(x, z);
      if (i >= 0 && j >= 0 && i < walker.w && j < walker.h) walker.solid[j * walker.w + i] = v;
    }
  };
  for (const o of TOWN) set(o.x - o.w * .42, o.x + o.w * .42, o.z - o.d, o.z - .15);
  for (let a = 0; a < 6.3; a += .2) set(POND.x + Math.cos(a) * POND.rx * .9, POND.x + Math.cos(a) * POND.rx * .9, POND.z + Math.sin(a) * POND.rz * .9, POND.z + Math.sin(a) * POND.rz * .9);
  set(POND.x - POND.rx * .8, POND.x + POND.rx * .8, POND.z - POND.rz * .6, POND.z + POND.rz * .6);
  set(33.6, 36.4, 16.4, 17.4);                                         // rice paddy
  for (const [s, x, z, o] of TOWN_SCENERY) {
    const k = (o && o.s) || 1;
    if (s === 'banyan') set(x - .5, x + .5, z - .35, z);
    else if (s === 'cliff') set(x - 1.4, x + 1.4, z - .9, z);
    else if (s === 'boulder') set(x - .45 * k, x + .45 * k, z - .3, z);
    else if (s === 'bamboo' || s === 'willow') set(x - .3, x + .3, z - .2, z);
  }
  set(HIVE.x - .25, HIVE.x + .25, HIVE.z - .2, HIVE.z);
}
