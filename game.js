// Hamlet Life, 2.5D: a fixed 3/4 top-down camera, ChatGPT-drawn sprites on a painted ground.
// World units are metres (x east, z south), the same as village_layout.json.
// Rules and timers live in sim.js, positions in world.js, menus in ui.js; this file draws and moves things.
import { Walker } from './walk.js';
import * as M from './sim.js';
import { buildWorld, fixWalkGrid, extendLayout, blockTown, TOWN, POND, PADDOCK, DUCK_ROAM, PADDOCK_ROAM, PET_ROAM, HIVE, TOWN_SCENERY, FOLK_SPOTS, BRIDGE, BRIDGE2, isWater, resetLayout, plotAt, fencePieces, fenceGrid, fenceDist, PEN } from './world.js';
import { makeUI } from './ui.js';

const K = 0.74;            // how much the ground is squashed vertically (the camera's tilt)
const GPX = 64;            // ground texture pixels per metre (the map is 58 m wide with its margin)
const MARGIN = 7;          // painted grass and forest beyond the village edge, metres
const PPL = 0.78;          // people are drawn smaller than before, so houses and shops look their proper size beside them
const SPEED = 1.9;         // hero walking speed, m/s
const HERO_H = 1.55 * PPL; // hero's drawn height, metres
const SIZE = {             // drawn height of each scenery sprite, metres (times the item's own scale)
  round_a: 3.2, round_b: 3.4, persimmon: 3.0, pine_a: 3.9, pine_b: 3.6,
  bush: 1.0, flowers: 0.62, rock: 0.85, tuft: 0.5,
  bamboo: 3.0, banyan: 4.2, willow: 3.6, boulder: 1.2, reeds: 1.1, river_stones: .7, snowman: 1.1, beehive: 1.0,
  pine_snow: 3.9, round_snow: 3.3, maple_autumn: 3.3, blossom_tree: 3.2,
};
const WIDE = { cliff: 3.2 };     // sprites sized by their width instead
const SHADOW = { round_a: 1.05, round_b: 1.15, persimmon: 1.0, pine_a: 0.9, pine_b: 0.7, bush: 0.55, flowers: 0.25, rock: 0.5, tuft: 0,
  bamboo: .7, banyan: 1.5, willow: 1.1, boulder: .6, reeds: .3, river_stones: 0, snowman: .4, cliff: 1.3 };
// trees change with the seasons: snow in winter, red maples in autumn, blossom in spring
const SEASON_TREE = {
  winter: { round_a: 'round_snow', round_b: 'round_snow', pine_a: 'pine_snow', pine_b: 'pine_snow' },
  autumn: { round_b: 'maple_autumn' }, spring: { round_a: 'blossom_tree' }, summer: {},
};
let season = 'spring';
const look = name => SEASON_TREE[season][name] || name;
// the townsfolk across the river: what they look like, their name and what they do
const TOWNSFOLK = [
  { id: 'peddler', name: 'Old Fong', role: 'Peddler', h: 1.6 },
  { id: 'fishwife', name: 'Auntie Ho', role: 'Fishmonger', h: 1.55 },
  { id: 'smith', name: 'Big Lam', role: 'Blacksmith', h: 1.65 },
  { id: 'teaaunt', name: 'Auntie Mui', role: 'Tea house owner', h: 1.55 },
  { id: 'cloth', name: 'Miss Yip', role: 'Shopkeeper', h: 1.58 },
  { id: 'doctor', name: 'Dr. Ng', role: 'Herb doctor', h: 1.6 },
  { id: 'elder', name: 'Elder Chan', role: 'Temple keeper', h: 1.5 },
  { id: 'girl', name: 'Little Bo', role: 'Village girl', h: 1.15 },
];
for (const f of TOWNSFOLK) f.h *= PPL;
const FOLK_SHOP = { peddler: 'stall', fishwife: 'stall', girl: 'stall', smith: 'forge', teaaunt: 'teahouse', cloth: 'store', doctor: 'pavilion', elder: 'temple' };
const RUIN_OF = { home: ['home', 'ruin_home', 1.0], granary: ['granary', 'ruin_granary', 1.12], coop: ['pen', 'ruin_shed', 1.1], barn: ['pen', 'ruin_shed', 1.0] };
const BLD_NPC = { store: 'cloth', forge: 'smith', stall: 'peddler', teahouse: 'teaaunt', temple: 'elder', pavilion: 'doctor' };
// how long chopped, broken and picked things take to come back (game time)
const REGROW = { stump: 1 * M.HOUR, sapling: 1 * M.HOUR, rock: 3 * M.HOUR, fruit: 1 * M.HOUR, grass: 1 * M.HOUR };
const YIELD = { tree: ['wood', 4], rock: ['stone', 3], pile: ['stone', 5], fruit: ['persimmon', 3], grass: ['fodder', 1], hive: ['honey', 1] };
REGROW.hive = 2 * M.HOUR;
const SWING = 0.42;
const POSE = { i_axe: 'axe', i_hammer: 'ham', i_hoe: 'hoe', i_can: 'can', i_sickle: 'sic', i_rod: 'rod' }, POSE_BODY = 278;   // pose atlas px from hair to feet        // seconds per swing of a tool

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const bar = document.querySelector('#bar i'), msg = document.getElementById('msg');

// ---------- loading, with real progress ----------
const want = {}, got = {};
function progress() {
  const t = Object.values(want).reduce((a, b) => a + b, 0), d = Object.values(got).reduce((a, b) => a + b, 0);
  bar.style.width = (t ? Math.min(100, d / t * 100) : 4) + '%';
  msg.textContent = `Loading the village… ${(d / 1048576).toFixed(1)} MB`;
}
async function bytes(url, guess) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  want[url] = +r.headers.get('content-length') || guess; got[url] = 0;
  const rd = r.body.getReader(), parts = [];
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got[url] += value.length; progress(); }
  want[url] = got[url]; progress();
  return new Blob(parts);
}
const json = async (u, g) => JSON.parse(await (await bytes(u, g)).text());
const image = async (u, g) => createImageBitmap(await bytes(u, g));

// ---------- tiny seeded random ----------
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- world ----------
let L, W, walker, heroImg, heroMeta, grassImg, roomImg, ground, things = [];
const SPR = {};            // every sprite by name: { img, m: [x, y, w, h, anchorX, anchorY] }
const hero = { x: 0, z: 0, dir: 'down', frame: 1, dist: 0, moving: false, job: null, anim: null };
let path = [], marker = null;
let S = null;              // the saved game state (sim.js)
let ui = null;

async function load() {
  const names = ['scenery', 'buildings', 'villagers', 'animals', 'crops', 'items', 'villagers2', 'villagers3', 'furniture', 'animals2', 'pets', 'buildings2', 'landscape', 'items3', 'hero_poses', 'crops2', 'ruins', 'items4', 'houses'];
  const [metas, imgs, room] = await Promise.all([
    Promise.all([json('village_layout.json', 31000), json('assets/hero.json', 100), ...names.map(n => json(`assets/${n}.json`, 800))]),
    Promise.all([image('assets/hero.webp', 300000), image('assets/grass.webp', 200000).catch(() => null),
    ...names.map(n => image(`assets/${n}.webp`, 300000))]),
    image('assets/room.webp', 60000).catch(() => null),
  ]);
  [L, heroMeta] = metas;
  [heroImg, grassImg] = imgs;
  names.forEach((n, k) => { for (const [s, m] of Object.entries(metas[k + 2])) SPR[(n.startsWith('items') ? 'i_' : n === 'hero_poses' ? 'hp_' : '') + s] = { img: imgs[k + 2], m }; });
  SPR[M.STARTER] = SPR.turnip;
  roomImg = room;
  extendLayout(L);
  W = buildWorld(L);
  walker = new Walker(L.walk);
  fixWalkGrid(walker, W);
  blockTown(walker);
  W.fences = fencePieces(L, null); fenceGrid(walker, W.fences);
  [hero.x, hero.z] = L.spawn;
  paintGround();
  placeThings();
  makeWanderers();
}

// ---------- the player's own layout: moved buildings and plots, extra plots ----------
function layoutWorld() {
  resetLayout(W, L);
  if (S) {
    S.pos = S.pos || {}; S.xplots = S.xplots || [];
    for (const o of [W.home, W.granary, ...W.houses]) if (S.pos[o.id]) [o.x, o.z] = S.pos[o.id];
    for (const [x, z] of S.xplots) W.plots.push(plotAt(W.plots.length, x, z));
    for (const [i, xz] of Object.entries(S.pos)) if (i.startsWith('plot') && W.plots[+i.slice(4)]) [W.plots[+i.slice(4)].x, W.plots[+i.slice(4)].z] = xz;
    while (S.plots.length < W.plots.length) S.plots.push({ s: 'grass' });
  }
  walker = new Walker(L.walk);
  fixWalkGrid(walker, W);
  blockTown(walker);
  W.fences = fencePieces(L, S); fenceGrid(walker, W.fences, S?.down || {});
  if (ground && pathSig !== JSON.stringify(S?.paths || null)) paintGround();
  if (S && !S.restored?.bridge) for (const B of [BRIDGE, BRIDGE2]) for (let z = B.z - .9; z <= B.z + .9; z += .25) for (let x = 21.2; x <= 23.8; x += .25) {
    const [i, j] = walker.cell(x, z); if (i >= 0 && j >= 0 && i < walker.w && j < walker.h) walker.solid[j * walker.w + i] = 1;
  }
}
// free placement: can this footprint go at (x, z)? `self` is the thing being moved, so its own spot counts as free
const footOf = o => o.hw ? [o.x - o.hw, o.x + o.hw, o.z - o.hd, o.z + o.hd] : [o.x - o.w / 2, o.x + o.w / 2, o.z - o.d, o.z];
function canPlace(kind, x, z, self) {
  const [SX, SZ] = L.size, w = kind === 'plot' ? .92 : self.w, d = kind === 'plot' ? .9 : self.d;
  const box = kind === 'plot' ? [x - w / 2, x + w / 2, z - d / 2, z + d / 2] : [x - w / 2, x + w / 2, z - d, z];
  const covers = (px, pz) => px >= box[0] - .15 && px <= box[1] + .15 && pz >= box[2] - .15 && pz <= box[3] + .15;
  if (kind === 'bld' && covers(hero.x, hero.z)) return 'Step away before placing a building there.';
  if (kind === 'bld' && covers(...L.spawn)) return 'Leave the village entrance clear.';
  if (box[0] < .3 || box[1] > SX - .8 || box[2] < .4 || box[3] > SZ - .6) return 'That is too close to the edge of the map.';
  const mine = self && footOf(self), inMine = (px, pz) => mine && px >= mine[0] - .3 && px <= mine[1] + .3 && pz >= mine[2] - .3 && pz <= mine[3] + .3;
  for (let pz = box[2]; pz <= box[3] + 1e-6; pz += .25) for (let px = box[0]; px <= box[1] + 1e-6; px += .25) {
    if (isWater(px, pz, L)) return 'It can\'t go in the water.';
    if (!walker.okAt(px, pz) && !inMine(px, pz)) return 'Something is in the way there.';
  }
  for (const q of W.plots) if (q !== self && Math.abs(q.x - x) < (kind === 'plot' ? .95 : w / 2 + .5) && Math.abs(q.z - (kind === 'plot' ? z : z - d / 2)) < (kind === 'plot' ? .93 : d / 2 + .5)) return 'A farm plot is in the way.';
  if (S.wild) for (const nd of nodes) if (nd.wild && !S.nodes[nd.id] && nd.x > box[0] - .4 && nd.x < box[1] + .4 && nd.z > box[2] - .3 && nd.z < box[3] + .3) return 'Clear the overgrowth there first.';
  for (const o of [W.home, W.granary, ...W.houses, ...TOWN]) if (o !== self) { const f = footOf(o); if (box[1] > f[0] - .2 && box[0] < f[1] + .2 && box[3] > f[2] - .2 && box[2] < f[3] + .2) return 'A building is in the way.'; }
  return null;
}
let place = null;            // what is being placed: { kind: 'bld' | 'plot' | 'newplot' | 'pickplot', ref, at: [x, z] }
function placeTap(wx, wz, best) {
  const P = place;
  if (P.kind === 'demolish') return demolishTap(wx, wz, best);
  if (P.kind === 'fence') return fenceTap(wx, wz);
  if (P.kind === 'path') return pathTap(wx, wz);
  if (P.kind === 'pickplot') {
    const p = W.plots.find(q => Math.abs(q.x - wx) < q.hw + .1 && Math.abs(q.z - wz) < q.hd + .1);
    if (!p) return toast('Tap the farm plot you want to move.');
    if (S.plots[p.i].s === 'planted') return toast('That plot has a crop growing. Harvest it first, then move the plot.');
    place = { kind: 'plot', ref: p }; ui.placing(`Moving a farm plot. Tap where it should go.`); return;
  }
  const kind = P.kind === 'bld' ? 'bld' : 'plot', x = +wx.toFixed(2), z = +(kind === 'bld' ? wz + (P.ref.d / 2) : wz).toFixed(2);
  const why = canPlace(kind, x, z, P.kind === 'newplot' ? null : P.ref);
  if (why) { P.at = null; return toast(why); }
  if (!P.at || Math.hypot(P.at[0] - x, P.at[1] - z) > .6) { P.at = [x, z]; return toast('Tap the same spot again to put it there.'); }
  if (P.kind === 'newplot') {
    if (S.coins < NEW_PLOT) { place = null; ui.placing(null); return toast(`A new plot costs ${NEW_PLOT} coins.`); }
    S.coins -= NEW_PLOT; S.xplots.push([x, z]); toast('A new farm plot is ready. Till it with the hoe.');
    P.at = null; layoutWorld(); dirty(); return;      // stay in this mode, to lay out several plots in a row
  }
  S.pos[P.ref.id || 'plot' + P.ref.i] = [x, z];
  toast(`${P.ref.name || 'The farm plot'} has moved.`);
  place = null; ui.placing(null); layoutWorld(); dirty();
  if (P.kind === 'bld') for (const f of folks.values()) f.path = [];
}
const NEW_PLOT = 8;

// ---------- taking things down, and fences ----------
const nearFence = (wx, wz, standing) => {
  let best = null, bd = .42; const down = S.down || {};
  for (const f of W.fences) if (!!down[f.id] !== standing) { const d = fenceDist(f, wx, wz); if (d < bd) { bd = d; best = f; } }
  return best;
};
const bldKey = tp => !tp ? null : tp.kind === 'house' ? 'house' + tp.ref.i : tp.kind === 'bld' ? ({ home: 'home', granary: 'granary', coop: 'pen', barn: 'pen' }[tp.ref.id] || null) : null;
const bldName = k => k.startsWith('house') ? `cottage ${+k.slice(5) + 1}` : { home: 'your home', granary: 'the granary', pen: 'the animal pen' }[k];
const costText = c => Object.entries(c).filter(([, n]) => n > 0).map(([k, n]) => `${n} ${k}`).join(' and ');
function demolishTap(wx, wz, best) {
  const P = place, f = nearFence(wx, wz, true), k = f ? null : bldKey(best);
  if (!f && !k) { P.sel = null; return toast('Tap a building or a piece of fence to take it down.'); }
  const id = f ? 'fence:' + f.id : k;
  if (P.sel !== id) {
    P.sel = id;
    if (f) return toast(`Tap that ${f.gate ? 'gate' : 'fence'} again to take it down, posts and all. You get 1 wood back.`);
    const why = M.whyNotDemolish(S, k); if (why) { P.sel = null; return toast(why); }
    const back = costText(M.refundOf(k));
    return toast(`Tap ${bldName(k)} again to take it down${back ? `. You get back ${back}` : ''}. You can rebuild it later for the full price.`);
  }
  P.sel = null;
  if (f) {
    if (!tire(M.TIRE.fence)) return;
    if (!M.fenceDown(S, f.id)) return;
    chips(f.x, f.z, '#a2723f', 10); floatText(f.x, f.z, 'i_wood', '+1'); layoutWorld(); dirty(); return;
  }
  const spot = k.startsWith('house') ? W.houses[+k.slice(5)] : k === 'pen' ? W.barn : W[k];
  walkTo(spot.x, spot.z + .45, { x: spot.x, z: spot.z + .45, go: () => {
    face(spot.x, spot.z - .3);
    if (!tire(M.TIRE.demolish)) return;
    swing('i_hammer', 4, () => chips(spot.x, spot.z - .3, '#a2723f', 12), () => {
      const back = M.refundOf(k);
      if (!M.demolish(S, k)) return toast(M.whyNotDemolish(S, k) || 'It could not come down.');
      chips(spot.x, spot.z - .4, '#b8b0a2', 26); floatText(spot.x, spot.z, 'i_hammer', 'Taken down');
      const name = bldName(k);
      toast(`${name[0].toUpperCase() + name.slice(1)} is down${costText(back) ? `. You got back ${costText(back)}` : ''}. ${k.startsWith('house') ? 'Tap the empty lot to build a new one.' : 'Tap the ruin to rebuild it.'}`);
      layoutWorld(); dirty(); for (const fo of folks.values()) fo.path = [];
    });
  } });
}
function fenceTap(wx, wz) {
  const P = place, f = nearFence(wx, wz, false);
  if (f) {          // a piece that was taken down: put it back
    P.at = null;
    if (!M.canPay(S, M.FENCE_COST)) return toast(`Putting a fence back takes ${costText(M.FENCE_COST)}.`);
    if (!lineClear(f, f)) return toast('Something is in the way of that fence now.');
    if (fenceDist(f, hero.x, hero.z) < .35) return toast('Step out of the way first: you are standing where the fence goes.');
    if (!tire(M.TIRE.fence)) return;
    M.fenceUp(S, f.id); chips(f.x, f.z, '#c99a62', 10); layoutWorld(); dirty(); return;
  }
  const r = P.r || 0, x = r ? Math.round(wx * 4) / 4 : Math.round(wx * 2) / 2, z = r ? Math.round(wz * 2) / 2 : Math.round(wz * 4) / 4;
  const g = r ? { x0: x, z0: z - .5, x1: x, z1: z + .5, x, z: z + .5 } : { x0: x - .5, z0: z, x1: x + .5, z1: z, x, z };
  const why = fenceWhy(g);
  if (why) { P.at = null; return toast(why); }
  if (!P.at || P.at[0] !== x || P.at[1] !== z) { P.at = [x, z]; P.ghost = g; return toast('Tap the same spot again to put the fence there.'); }
  if (!M.canPay(S, M.FENCE_COST)) { P.at = null; return toast(`A metre of fence takes ${costText(M.FENCE_COST)}.`); }
  if (!tire(M.TIRE.fence)) return;
  M.fenceNew(S, x, z, r); P.at = null; P.ghost = null; chips(g.x, g.z, '#c99a62', 10); layoutWorld(); dirty();
}
// may a fence go along this line? Other fences may meet it, but not run along it
const lineClear = (g, self) => {
  const base = walker.base || walker.solid, down = S.down || {};
  for (let t = 0; t <= 1.0001; t += .125) {
    const [i, j] = walker.cell(g.x0 + (g.x1 - g.x0) * t, g.z0 + (g.z1 - g.z0) * t);
    if (i < 0 || j < 0 || i >= walker.w || j >= walker.h || base[j * walker.w + i]) return false;
  }
  const across = g.z0 === g.z1;
  return !W.fences.some(f => f !== self && !down[f.id] && (f.z0 === f.z1) === across && (across ? Math.abs(f.z0 - g.z0) < .3 && Math.min(f.x1, g.x1) - Math.max(f.x0, g.x0) > .2 : Math.abs(f.x0 - g.x0) < .3 && Math.min(f.z1, g.z1) - Math.max(f.z0, g.z0) > .2));
};
function fenceWhy(g) {
  const [SX, SZ] = L.size;
  if (g.x0 < .2 || g.x1 > SX - .5 || g.z0 < .3 || g.z1 > SZ - .4) return 'That is too close to the edge of the map.';
  for (let t = 0; t <= 1.0001; t += .125) { const x = g.x0 + (g.x1 - g.x0) * t, z = g.z0 + (g.z1 - g.z0) * t; if (isWater(x, z, L)) return 'A fence can\'t go in the water.'; }
  if (!lineClear(g)) return 'Something is in the way there.';
  if (W.plots.some(p => fenceDist(g, p.x, p.z) < Math.max(p.hw, p.hd) + .15)) return 'That would cut through a farm plot.';
  if (fenceDist(g, hero.x, hero.z) < .35) return 'Step out of the way first: you are standing where the fence goes.';
  return null;
}

// ---------- paths: the starting layout's tiles, minus those taken up, plus new ones ----------
let pathSig = null;
function baseTiles() {
  const out = new Map(), put = (x, z) => { const k = x + ',' + z; if (!out.has(k)) out.set(k, { x, z, key: k, base: true }); };
  for (const i of L.items) if (i.m.startsWith('path')) put(i.x, i.z);
  const spur = (xa, za, xb, zb) => { const n = Math.ceil(Math.hypot(xb - xa, zb - za) / .5); for (let k = 0; k <= n; k++) put(+(xa + (xb - xa) * k / n).toFixed(2), +(za + (zb - za) * k / n).toFixed(2)); };
  spur(6.45, 9, 6.45, 7.6); spur(3.4, 9, 3.4, 5.6); spur(11, 12.5, 17.8, 12.5); spur(11, 16, 17.8, 16);
  spur(26.6, 9.3, 26.6, 17.0); spur(28.3, 9.3, 28.3, 11.5); spur(31.7, 9.3, 31.7, 11.8); spur(39.4, 9.3, 39.4, 12.1); spur(41.6, 9.3, 41.6, 14.0);
  return [...out.values()];
}
function pathTiles(all) {
  const off = S?.paths?.off || {}, out = baseTiles().filter(t => all || !off[t.key]);
  for (const [x, z] of S?.paths?.add || []) out.push({ x, z, key: x + ',' + z, base: false });
  return out;
}
const nearTile = (list, wx, wz, r = .55) => { let best = null, bd = r; for (const t of list) { const d = Math.hypot(t.x - wx, t.z - wz); if (d < bd) { bd = d; best = t; } } return best; };
function pathTap(wx, wz) {
  const P = place, standing = pathTiles();
  if (P.up) {           // taking paths up: one tap per tile
    const t = nearTile(standing, wx, wz);
    if (!t) return toast('Tap a bit of path to take it up.');
    M.pathUp(S, t.key, !t.base); chips(t.x, t.z, '#cda877', 8); layoutWorld(); dirty(); return;
  }
  const off = S.paths?.off || {}, gone = baseTiles().filter(t => off[t.key]);
  const back = nearTile(gone, wx, wz);
  const x = back ? back.x : Math.round(wx), z = back ? back.z : Math.round(wz);
  if (!back) {
    const [SX, SZ] = L.size;
    if (x < 0 || z < 0 || x > SX - 1 || z > SZ - 1) return toast('That is too close to the edge of the map.');
    if (nearTile(standing, x, z, .6)) return toast('There is already a path there.');
    if (isWater(x, z, L)) return toast('A path can\'t go in the water. The bridges cross the river.');
    for (const o of [W.home, W.granary, W.coop, W.barn, ...W.houses, ...TOWN]) { const f = footOf(o); if (x > f[0] - .3 && x < f[1] + .3 && z > f[2] - .3 && z < f[3] + .2) return toast('A building is in the way.'); }
    if (W.plots.some(p => Math.abs(p.x - x) < p.hw + .45 && Math.abs(p.z - z) < p.hd + .45)) return toast('That would run through a farm plot.');
  }
  if (!M.canPay(S, M.PATH_COST)) return toast(`A metre of path takes ${costText(M.PATH_COST)}.`);
  M.pathDown(S, x, z, !!back); chips(x, z, '#cda877', 8); layoutWorld(); dirty();
}

// ---------- the painted ground (drawn once) ----------
function paintGround() {
  const [SX, SZ] = L.size, x0 = -0.5 - MARGIN, z0 = -0.5 - MARGIN;
  const w = SX + 2 * MARGIN, d = SZ + 2 * MARGIN;
  ground = { x0, z0, w, d, c: document.createElement('canvas') };
  const c = ground.c; c.width = Math.round(w * GPX); c.height = Math.round(d * GPX * K);
  const g = c.getContext('2d');
  const P = (x, z) => [(x - x0) * GPX, (z - z0) * GPX * K];      // world → ground pixels
  // Rasterize soft marks in a small reusable canvas. Applying a filter to every mark
  // on the full map forces software renderers to allocate and blur huge surfaces.
  const scratch = document.createElement('canvas'), stamp = scratch.getContext('2d');
  const soft = (x0, y0, x1, y1, blur, draw) => {
    if (!blur) { g.save(); draw(g); g.restore(); return; }
    const pad = Math.ceil(blur * 3);
    const left = Math.floor(x0) - pad, top = Math.floor(y0) - pad;
    scratch.width = Math.ceil(x1) + pad - left;
    scratch.height = Math.ceil(y1) + pad - top;
    stamp.setTransform(1, 0, 0, 1, -left, -top);
    stamp.filter = `blur(${blur}px)`;
    draw(stamp);
    g.drawImage(scratch, left, top);
  };
  const blob = (x, z, rx, rz, style, blur = 0) => {
    const [px, py] = P(x, z), a = rx * GPX, b = rz * GPX * K;
    soft(px - a, py - b, px + a, py + b, blur, layer => {
      layer.fillStyle = style;
      layer.beginPath(); layer.ellipse(px, py, a, b, 0, 0, 7); layer.fill();
    });
  };
  seed = 11;
  if (grassImg) {
    const t = document.createElement('canvas'), ts = Math.round(4 * GPX);
    t.width = ts; t.height = Math.round(ts * K);
    t.getContext('2d').drawImage(grassImg, 0, 0, t.width, t.height);
    g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, c.width, c.height);
  } else { g.fillStyle = '#7eb04c'; g.fillRect(0, 0, c.width, c.height); }
  for (let i = 0; i < w * d * 0.5; i++) {
    const [px, py] = P(x0 + rnd() * w, z0 + rnd() * d), r = (0.8 + rnd() * 2.6) * GPX;
    const gr = g.createRadialGradient(px, py, 0, px, py, r), dark = rnd() < 0.5;
    gr.addColorStop(0, dark ? 'rgba(40,90,30,0.16)' : 'rgba(225,240,140,0.13)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.save(); g.translate(px, py); g.scale(1, K); g.translate(-px, -py);
    g.beginPath(); g.arc(px, py, r, 0, 7); g.fill(); g.restore();
  }
  // trampled earth in the pen, and yards in front of the houses
  const pn = W.pen;
  blob((pn.x0 + pn.x1) / 2, (pn.z0 + pn.z1) / 2 + .2, (pn.x1 - pn.x0) / 2 + .1, (pn.z1 - pn.z0) / 2, 'rgba(150,120,70,.55)', 18);
  for (let k = 0; k < 160; k++) blob(pn.x0 + rnd() * (pn.x1 - pn.x0), pn.z0 + rnd() * (pn.z1 - pn.z0), .1 + rnd() * .2, .08 + rnd() * .15, rnd() < .5 ? 'rgba(90,130,50,.35)' : 'rgba(190,160,110,.35)', 2);
  // (the yards of the home, granary and cottages are drawn live, because those can be moved)
  // the town: a packed-earth square, yards in front of the shops, and the paddock
  blob(33.2, 11.8, 4.6, 2.2, 'rgba(175,140,95,.5)', 24);
  for (const o of TOWN) blob(o.x, o.z + .1, o.w * .55, .7, 'rgba(170,135,90,.45)', 14);
  { const P = PADDOCK; blob((P.x0 + P.x1) / 2, (P.z0 + P.z1) / 2, (P.x1 - P.x0) / 2, (P.z1 - P.z0) / 2, 'rgba(150,120,70,.45)', 18); }
  // paths, plus short dirt spurs to the new buildings
  const tiles = pathTiles().map(t => [t.x, t.z]);
  pathSig = JSON.stringify(S?.paths || null);
  const has = new Set(tiles.map(([x, z]) => x + ',' + z));
  const lane = (rad, style, blur) => {
    const a = rad * GPX, b = a * K;
    for (const [x, z] of tiles) {
      blob(x, z, rad, rad, style, blur);
      const [px, py] = P(x, z);
      for (const [dx, dz] of [[1, 0], [0, 1]]) if (has.has((x + dx) + ',' + (z + dz))) {
        const [qx, qy] = P(x + dx, z + dz);
        soft(px - a, py - b, qx + a, qy + b, blur, layer => {
          layer.fillStyle = style;
          if (dz) layer.fillRect(px - a, py, 2 * a, qy - py);
          else layer.fillRect(px, py - b, qx - px, 2 * b);
        });
      }
    }
  };
  lane(0.5, 'rgba(70,90,30,0.35)', 6);
  lane(0.44, '#a98455', 0);
  lane(0.40, '#cda877', 2);
  seed = 21;
  for (const [x, z] of tiles) for (let k = 0; k < 14; k++) {
    const [px, py] = P(x + (rnd() - .5) * .8, z + (rnd() - .5) * .8), r = 1.5 + rnd() * 3.5;
    g.fillStyle = rnd() < .5 ? 'rgba(120,88,50,0.35)' : 'rgba(250,232,190,0.45)';
    g.beginPath(); g.ellipse(px, py, r, r * .7, 0, 0, 7); g.fill();
  }
  // the field: rough soil; each plot is drawn live on top
  const f = L.field, [fx, fy] = P(f.x0, f.z0), fw = (f.x1 - f.x0) * GPX, fh = (f.z1 - f.z0) * GPX * K;
  g.fillStyle = '#8a6a43'; roundRect(g, fx, fy, fw, fh, 14); g.fill();
  seed = 31;
  for (let k = 0; k < 700; k++) { g.fillStyle = rnd() < .5 ? 'rgba(60,40,20,.3)' : rnd() < .5 ? 'rgba(200,170,120,.35)' : 'rgba(90,120,50,.3)'; g.fillRect(fx + rnd() * fw, fy + rnd() * fh, 2 + rnd() * 3, 2); }
  // the river
  const wt = L.water, [wx0] = P(wt.x0, 0), [wx1] = P(wt.x1, 0);
  const wave = (xb, side, amp) => { g.beginPath(); for (let y = 0; y <= c.height; y += 8) { const xx = xb + side * amp * Math.sin(y * 0.021) + side * amp * .5 * Math.sin(y * 0.057 + 1); y ? g.lineTo(xx, y) : g.moveTo(xx, y); } };
  g.fillStyle = '#8c6a40';
  wave(wx0 - 10, 1, 7); g.lineTo(wx1 + 10, c.height); g.lineTo(wx1 + 10, 0); g.closePath(); g.fill();
  g.save(); g.beginPath(); wave(wx0 + 4, 1, 6); g.lineTo(wx1 - 4, c.height); g.lineTo(wx1 - 4, 0); g.closePath(); g.clip();
  const wg = g.createLinearGradient(wx0, 0, wx1, 0);
  wg.addColorStop(0, '#3f86b8'); wg.addColorStop(.5, '#5aa5d3'); wg.addColorStop(1, '#3a7eaf');
  g.fillStyle = wg; g.fillRect(wx0 - 20, 0, wx1 - wx0 + 40, c.height); g.restore();
  // flat pieces painted on the ground: the bridge on the main street, the pond and the rice paddy
  const flat = (name, x, z, wM) => { const sp = SPR[name]; if (!sp) return; const [ax, ay, aw, ah] = sp.m, sc = wM * GPX / aw, [px, py] = P(x, z); g.drawImage(sp.img, ax, ay, aw, ah, px - aw * sc / 2, py - ah * sc / 2, aw * sc, ah * sc); };
  flat('pond', POND.x, POND.z, POND.w);
  flat('rice_paddy', 35.0, 16.9, 3.0);
  // (the two bridges are drawn live: in a new game they are broken until the hero repairs them)
  const [ex0, ey0] = P(-0.5, -0.5), [ex1, ey1] = P(SX - 0.5, SZ - 0.5);
  g.save(); g.fillStyle = 'rgba(30,60,20,0.22)'; g.filter = 'blur(28px)';
  g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(ex0 + 30, ey0 + 30, ex1 - ex0 - 60, ey1 - ey0 - 60); g.fill('evenodd'); g.restore();
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }

// ---------- scenery and the things you can work on ----------
const nodes = [];
function placeThings() {
  const map = { round_tree: z => hash(z.x, z.z) < .5 ? 'round_a' : 'round_b', pine_tree: z => hash(z.x, z.z) < .55 ? 'pine_a' : 'pine_b', persimmon_tree: () => 'persimmon', bush: () => 'bush', flower_clump: () => 'flowers', mossy_rock: () => 'rock' };
  const nodeOf = new Map(W.nodes.filter(n => n.item).map(n => [n.item, n]));
  for (const it of W.items) {
    const nd = nodeOf.get(it);
    if (nd) { nodes.push(Object.assign(nd, { s: map[it.m](it), sc: it.s, flip: hash(it.z, it.x) < .5, shake: -9 })); continue; }
    if (map[it.m]) things.push({ k: 'sprite', s: map[it.m](it), x: it.x, z: it.z, sc: it.s, flip: hash(it.z, it.x) < .5 });
  }
  for (const nd of W.nodes) if (nd.big) nodes.push(Object.assign(nd, { s: 'rockpile', sc: 1, flip: hash(nd.x, nd.z) < .5, shake: -9 }));
  // grass tufts on open meadow: cut them with the sickle for animal fodder
  const [SX, SZ] = L.size; seed = 5;
  const blocked = (x, z) => L.items.some(i => i.m.startsWith('path') && Math.abs(i.x - x) < .8 && Math.abs(i.z - z) < .8)
    || (x > L.field.x0 - 1 && x < L.field.x1 + 1 && z > L.field.z0 - 1 && z < L.field.z1 + 1) || (x > L.water.x0 - .6 && x < L.water.x1 + .6) || !W.isClear(x, z) || !walker.okAt(x, z)
    || (x > 23.5 && z > 9.8 && z < 13.5 && x < 43) || (x > PADDOCK.x0 - .5 && x < PADDOCK.x1 + .5 && z > PADDOCK.z0 - .5 && z < PADDOCK.z1 + .5) || Math.hypot(x - POND.x, z - POND.z) < 2.2 || (x > 33 && x < 37 && z > 15.8);
  for (let n = 0; n < 170; n++) {
    const x = rnd() * (SX - 1), z = rnd() * (SZ - 1), sc = .7 + rnd() * .5, flip = rnd() < .5;
    if (!blocked(x, z)) nodes.push({ id: 'g' + n, kind: 'grass', s: 'tuft', x, z, sc, flip, shake: -9 });
  }
  // the abandoned village (new games): weeds, rubble and fallen logs to clear, once each
  seed = 13;
  // keep the overgrowth clear of buildings (and the space their pictures cover behind them), so taps reach it
  const nearBld = (x, z) => [W.home, W.granary, W.coop, W.barn, ...W.houses].some(o => o && Math.abs(x - o.x) < o.w / 2 + .7 && z > o.z - (o.d || 1) - 2.4 && z < o.z + 1.3);
  for (const [kind, n] of [['weeds', 10], ['rubble', 5], ['log', 4]]) for (let k = 0, tries = 0; k < n && tries < 900; tries++) {
    const x = 1 + rnd() * 19.5, z = 6 + rnd() * 12.5, sc = .85 + rnd() * .3, flip = rnd() < .5;
    if (blocked(x, z) || nearBld(x, z) || nodes.some(o => !o.wild && o.kind !== 'grass' && Math.abs(o.x - x) < 1.5 && o.z > z && o.z - z < 3.2) || nodes.some(o => o.kind !== 'grass' && Math.hypot(o.x - x, o.z - z) < 1.4) || Math.hypot(x - L.spawn[0], z - L.spawn[1]) < 1.5) continue;
    nodes.push({ id: 'w' + kind[0] + k, kind, s: 'ruin_' + kind, x, z, sc, flip, shake: -9, wild: true }); k++;
  }
  // the wild margin
  seed = 9;
  const edge = (x, z) => x < -1.2 || z < -1.0 || x > SX - 0.2 || z > SZ - 0.1;
  for (let z = -MARGIN + .5; z < SZ + MARGIN - .5; z += 1.25) for (let x = -MARGIN + .5; x < SX + MARGIN - .5; x += 1.3) {
    const px = x + (rnd() - .5) * .9, pz = z + (rnd() - .5) * .8;
    if (!edge(px, pz) || (px > L.water.x0 - .8 && px < L.water.x1 + .8)) continue;
    const s = rnd() < .62 ? (rnd() < .5 ? 'pine_a' : 'pine_b') : (rnd() < .5 ? 'round_a' : 'round_b');
    // along the south edge the trees would hide the meadows (the camera looks north), so keep that edge low
    if (pz > SZ - .1 && px > -1.2 && px < SX - .2) {
      if (pz < SZ + 2.2) { if (rnd() < .55) things.push({ k: 'sprite', s: rnd() < .7 ? 'bush' : 'flowers', x: px, z: pz, sc: 1.1 + rnd() * .6, flip: rnd() < .5 }); continue; }
      things.push({ k: 'sprite', s, x: px, z: pz, sc: .55 + rnd() * .15, flip: rnd() < .5 }); continue;
    }
    things.push({ k: 'sprite', s, x: px, z: pz, sc: .85 + rnd() * .3, flip: rnd() < .5 });
  }
  // fences: the animal pen (gate on the south side) and the town paddock (gate on the north side)
  // (fences and gates are drawn each frame from W.fences, so any piece can come down, posts and all)
  // the town and the riverbanks
  for (const [s, x, z, o = {}] of TOWN_SCENERY) if (!o.flat && !o.skip) things.push({ k: 'sprite', s, x, z, sc: o.s || 1, flip: hash(x, z) < .5 });
  things.push({ k: 'sprite', s: 'snowman', x: 2.3, z: 7.9, sc: 1, flip: false, only: 'winter' });
  nodes.push({ id: 'hive', kind: 'hive', s: 'beehive', x: HIVE.x, z: HIVE.z, sc: 1, flip: false, shake: -9 });
}
function fenceBox(P, gateSide) {
  const zg = gateSide === 'north' ? P.z0 : P.z1, zs = gateSide === 'north' ? P.z1 : P.z0;
  for (let x = P.x0; x < P.x1 - .01; x += 1) { const x1 = Math.min(P.x1, x + 1); things.push({ k: 'rail', x0: x, x1, z: zs, x }, { k: 'post', x, z: zs }); }
  things.push({ k: 'post', x: P.x1, z: zs });
  for (const xs of [P.x0, P.x1]) for (let z = P.z0; z < P.z1 - .01; z += .25) things.push({ k: 'vrail', x: xs, z0: z, z1: Math.min(P.z1, z + .25), z: Math.min(P.z1, z + .25) });
  for (const [a, b] of [[P.x0, P.gate - .55], [P.gate + .55, P.x1]]) for (let x = a; x < b - .01; x += 1) things.push({ k: 'rail', x0: x, x1: Math.min(b, x + 1), z: zg, x });
  things.push({ k: 'post', x: P.x0, z: zg }, { k: 'post', x: P.x1, z: zg }, { k: 'post', x: P.gate - .55, z: zg, tall: true }, { k: 'post', x: P.gate + .55, z: zg, tall: true });
}
// one standing piece of fence, as rails and posts to sort in with everything else (a post shared by two pieces is drawn once)
function fenceDraws(f, posts) {
  const out = [], post = (x, z, tall) => { const k = x.toFixed(2) + ',' + z.toFixed(2); if (!posts.has(k)) { posts.add(k); out.push({ k: 'post', x, z, tall }); } };
  if (f.gate) {
    post(f.x0, f.z0, true); post(f.x1, f.z1, true);
    if (f.door) for (let q = 0; q < 3; q++) out.push({ k: 'vrail', x: f.x0 + .08, z0: f.z0 + .05 + q * .27, z1: f.z0 + .32 + q * .27, z: f.z0 + .32 + q * .27, door: true });
    return out;
  }
  if (f.z0 === f.z1) out.push({ k: 'rail', x0: Math.min(f.x0, f.x1), x1: Math.max(f.x0, f.x1), z: f.z0, x: f.x });
  else { const a = Math.min(f.z0, f.z1), b = Math.max(f.z0, f.z1); for (let z = a; z < b - .01; z += .25) out.push({ k: 'vrail', x: f.x0, z0: z, z1: Math.min(b, z + .25), z: Math.min(b, z + .25) }); }
  post(f.x0, f.z0); post(f.x1, f.z1);
  return out;
}
function fence(it) {
  if (Math.abs(it.r) < .1) {
    things.push({ k: 'rail', x0: it.x - .5, x1: it.x + .5, z: it.z, x: it.x });
    things.push({ k: 'post', x: it.x - .5, z: it.z });
  } else {
    for (let q = 0; q < 4; q++) things.push({ k: 'vrail', x: it.x, z0: it.z - .5 + q * .25, z1: it.z - .25 + q * .25, z: it.z - .25 + q * .25 });
    things.push({ k: 'post', x: it.x, z: it.z + .5 });
  }
}
function gate(it) {
  things.push({ k: 'post', x: it.x - .5, z: it.z, tall: true }, { k: 'post', x: it.x + .5, z: it.z, tall: true });
  for (let q = 0; q < 3; q++) things.push({ k: 'vrail', x: it.x - .42, z0: it.z + .05 + q * .27, z1: it.z + .32 + q * .27, z: it.z + .32 + q * .27, door: true });
}
// what a chopped tree, broken rock, picked tree or cut tuft looks like right now
function nodeLook(nd) {
  const st = S.nodes[nd.id];
  if (nd.wild) return st || !S.wild ? 'gone' : 'full';
  if (!st) return nd.kind === 'fruit' ? 'fruit' : 'full';
  const age = S.t - st.at;
  if (nd.kind === 'tree') return age < REGROW.stump ? 'stump' : age < REGROW.stump + REGROW.sapling ? 'sapling' : 'full';
  if (nd.kind === 'fruit') return age < REGROW.fruit ? 'bare' : 'fruit';
  return age < REGROW[nd.kind] ? 'gone' : 'full';
}
function sweepNodes() { for (const nd of nodes) { const l = S.nodes[nd.id] && nodeLook(nd); if (l === 'full' || l === 'fruit') delete S.nodes[nd.id]; } }

// ---------- camera and drawing ----------
let PX = 64, zoom = 1, dpr = 1, camX = 0, camY = 0, vw = 0, vh = 0, first = true;
function resize() {
  dpr = Math.min(devicePixelRatio || 1, 2);
  vw = innerWidth; vh = innerHeight;
  cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
}
addEventListener('resize', resize); resize();
const scale = () => Math.max(54, Math.min(112, Math.min(vw / 7.2, vh / 5.9))) * zoom;
const toScreen = (x, z) => [(x * PX - camX), (z * PX * K - camY)];
const toWorld = (sx, sy) => [(sx + camX) / PX, (sy + camY) / (PX * K)];

const WOOD = '#9b6a3c', WOOD_D = '#6e4626', WOOD_L = '#c99a62';
function drawPost(sx, sy, tall) {
  const w = .13 * PX, h = (tall ? 1.05 : .78) * PX;
  ctx.fillStyle = 'rgba(30,40,10,.22)'; ctx.beginPath(); ctx.ellipse(sx + w * .4, sy, w * 1.1, w * .5, 0, 0, 7); ctx.fill();
  const lg = ctx.createLinearGradient(sx - w / 2, 0, sx + w / 2, 0); lg.addColorStop(0, WOOD_L); lg.addColorStop(.6, WOOD); lg.addColorStop(1, WOOD_D);
  ctx.fillStyle = lg; roundRect(ctx, sx - w / 2, sy - h, w, h, w * .35); ctx.fill();
  ctx.fillStyle = WOOD_L; ctx.beginPath(); ctx.ellipse(sx, sy - h + w * .2, w * .48, w * .22, 0, 0, 7); ctx.fill();
}
function drawRail(sx0, sx1, sy) {
  for (const [hh, t] of [[.55, .1], [.27, .1]]) {
    const y = sy - hh * PX, th = t * PX;
    const lg = ctx.createLinearGradient(0, y - th / 2, 0, y + th / 2); lg.addColorStop(0, WOOD_L); lg.addColorStop(1, WOOD_D);
    ctx.fillStyle = lg; roundRect(ctx, sx0, y - th / 2, sx1 - sx0, th, th * .3); ctx.fill();
  }
}
function drawVRail(sx, sy0, sy1, door) {
  const pairs = door ? [[.85, .1], [.55, .1], [.25, .1]] : [[.55, .1], [.27, .1]];
  for (const [hh, t] of pairs) {
    const th = t * PX, w = .1 * PX;
    const lg = ctx.createLinearGradient(sx - w / 2, 0, sx + w / 2, 0); lg.addColorStop(0, WOOD_L); lg.addColorStop(1, WOOD);
    ctx.fillStyle = lg; ctx.fillRect(sx - w / 2, sy0 - hh * PX - th / 2, w, sy1 - sy0 + th);
  }
  if (door) { const w = .1 * PX; ctx.fillStyle = WOOD; ctx.fillRect(sx - w / 2, sy0 - .9 * PX, w, .9 * PX - (sy0 - sy1)); }
}
// draw a sprite standing at (sx, sy) on its feet, hM metres tall (or wM wide); returns its screen box
function spr(name, sx, sy, hM, flip = false, alpha = 1, wM = 0) {
  const sp = SPR[name]; if (!sp) return null;
  const [ax, ay, aw, ah, bx, by] = sp.m, s = wM ? wM * PX / aw : hM * PX / ah;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(sx, sy); if (flip) ctx.scale(-1, 1);
  ctx.drawImage(sp.img, ax, ay, aw, ah, -bx * s, -by * s, aw * s, ah * s); ctx.restore();
  return [sx - aw * s / 2, sy - by * s, sx + aw * s / 2, sy];
}
// an icon fitted in a box, centred
function iconAt(g, name, cx, cy, size, alpha = 1) {
  const sp = SPR[name]; if (!sp) return;
  const [ax, ay, aw, ah] = sp.m, s = size / Math.max(aw, ah);
  g.save(); g.globalAlpha *= alpha; g.drawImage(sp.img, ax, ay, aw, ah, cx - aw * s / 2, cy - ah * s / 2, aw * s, ah * s); g.restore();
}
function shadow(sx, sy, r, a = .26) {
  if (!r) return;
  const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * PX);
  gr.addColorStop(0, `rgba(25,45,10,${a})`); gr.addColorStop(1, 'rgba(25,45,10,0)');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, r * PX, r * PX * K * .75, 0, 0, 7); ctx.fill();
}
function bubble(sx, sy, icon, pulse) {
  const r = PX * .24 * (1 + .06 * Math.sin(pulse * 5));
  ctx.save(); ctx.fillStyle = 'rgba(255,250,232,.95)'; ctx.strokeStyle = 'rgba(80,60,30,.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx - r * .3, sy + r * .85); ctx.lineTo(sx, sy + r * 1.35); ctx.lineTo(sx + r * .3, sy + r * .85); ctx.fill();
  if (icon === '!') { ctx.fillStyle = '#c2410c'; ctx.font = `800 ${r * 1.4}px "Baloo 2", system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', sx, sy + r * .1); }
  else iconAt(ctx, icon, sx, sy, r * 1.45);
  ctx.restore();
}
function label(sx, sy, text) {
  ctx.save(); ctx.font = `700 ${Math.max(11, PX * .19)}px "Baloo 2", system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12, h = Math.max(16, PX * .27);
  ctx.fillStyle = 'rgba(40,55,25,.72)'; roundRect(ctx, sx - w / 2, sy - h / 2, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#fff8e6'; ctx.fillText(text, sx, sy + 1); ctx.restore();
}
function progressBar(sx, sy, f) {
  const w = PX * 1.1, h = Math.max(6, PX * .1);
  ctx.fillStyle = 'rgba(40,55,25,.75)'; roundRect(ctx, sx - w / 2 - 2, sy - 2, w + 4, h + 4, h); ctx.fill();
  ctx.fillStyle = '#f5b631'; roundRect(ctx, sx - w / 2, sy, w * Math.max(.04, Math.min(1, f)), h, h / 2); ctx.fill();
}

// ---------- the hero ----------
const ROWS = { down: [0, false], downleft: [1, false], downright: [1, true], right: [2, false], left: [2, true], up: [3, false] };
function heroDir(dx, dz) {
  const a = Math.atan2(dz * K, dx) * 180 / Math.PI;
  if (a > -112.5 && a <= -67.5) return 'up';
  if (a > -67.5 && a <= 22.5) return 'right';
  if (a > 22.5 && a <= 67.5) return 'downright';
  if (a > 67.5 && a <= 112.5) return 'down';
  if (a > 112.5 && a <= 157.5) return 'downleft';
  return 'left';
}
function drawHero(sx, sy, t) {
  const m = heroMeta, [row, flip] = ROWS[hero.dir], s = HERO_H * PX / m.bodyH;
  const fr = hero.moving ? hero.frame : 1, bob = hero.moving ? 0 : Math.sin(t * 2.2) * .012;
  const hop = hero.moving ? Math.abs(Math.sin(hero.dist / .24 * Math.PI / 2)) * PX * .025 : 0;     // a light bounce in his step
  shadow(sx, sy, .34, .32);
  // a tool in use: draw the matching ChatGPT pose (raise, then strike), facing the way he faces
  const a0 = hero.anim, pk = a0 && POSE[a0.icon];
  if (pk) {
    const ph = (a0.t % SWING) / SWING, up = a0.icon === 'i_rod' ? a0.t < SWING * .6 : ph < .45;
    const sp = SPR['hp_' + pk + (up ? '_up' : pk === 'can' ? '_pour' : pk === 'rod' ? '_hold' : '_hit')];
    if (sp) {
      const [ax, ay, aw, ah, bx, by] = sp.m, ps = HERO_H * PX / POSE_BODY, left = hero.dir.includes('left') || (hero.dir !== 'right' && hero.lastSide < 0);
      ctx.save(); ctx.translate(sx, sy); if (left) ctx.scale(-1, 1);
      ctx.drawImage(sp.img, ax, ay, aw, ah, -bx * ps, -by * ps, aw * ps, ah * ps);
      ctx.restore(); return;
    }
  }
  ctx.save(); ctx.translate(sx, sy - hop); if (flip) ctx.scale(-1, 1); ctx.scale(1, 1 + bob);
  ctx.drawImage(heroImg, fr * m.fw, row * m.fh, m.fw, m.fh, -m.ax * s, -m.ay * s, m.fw * s, m.fh * s);
  ctx.restore();
  // the tool in use, swinging
  const a = hero.anim;
  if (a) {
    const side = hero.dir.includes('left') ? -1 : 1, ph = (a.t % SWING) / SWING;
    const ang = side * (-1.1 + 2.0 * Math.sin(Math.min(1, ph * 1.6) * Math.PI / 2));
    ctx.save(); ctx.translate(sx + side * PX * .28, sy - PX * .78); ctx.rotate(ang);
    iconAt(ctx, a.icon, 0, -PX * .22, PX * .55); ctx.restore();
  }
}

// ---------- villagers walking about ----------
const folks = new Map();      // villager id -> where they are and what they're doing
const JOB_ICON = { wood: 'i_axe', stone: 'i_hammer', farm: 'i_can', forage: 'i_basket', herd: 'i_basket' };
function folk(v) {
  let f = folks.get(v.id);
  if (!f) {
    const h = W.houses[v.house], fresh = v.arrived && S.t - v.arrived < 3 * M.MIN;
    const [x, z] = fresh ? L.spawn : [h.x + rand(-.6, .6), h.z + .55];
    f = { id: v.id, x, z, path: [], wait: rand(0, 2), dir: 'down', dist: 0, moving: false, work: 0 };
    folks.set(v.id, f);
    if (fresh) f.path = walker.findPath([x, z], [h.x, h.z + .5]).slice(1);
  }
  return f;
}
function workSpot(v) {
  const live = k => nodes.filter(n => n.kind === k && nodeLook(n) !== 'gone' && nodeLook(n) !== 'stump');
  const near = (n, dz = .6) => [n.x + rand(-.4, .4), n.z + dz];
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const h = W.houses[v.house];
  switch (v.job) {
    case 'wood': { const a = live('tree'); return a.length ? near(pick(a)) : null; }
    case 'stone': { const a = live('rock'); return a.length ? near(pick(a), .5) : null; }
    case 'farm': { const p = pick(W.plots); return [p.x, p.z + .45]; }
    case 'forage': { const a = nodes.filter(n => n.kind === 'fruit' || n.kind === 'grass'); return a.length ? near(pick(a)) : null; }
    case 'herd': return [rand(W.roam.x0, W.roam.x1), rand(W.roam.z0, W.roam.z1)];
    default: return [h.x + rand(-1.4, 1.4), h.z + rand(.4, 1.2)];
  }
}
function updateFolk(dt) {
  for (const v of S.villagers) {
    const f = folk(v);
    f.moving = false;
    if (f.path.length) {
      const [tx, tz] = f.path[0], dx = tx - f.x, dz = tz - f.z, d = Math.hypot(dx, dz), step = 1.35 * dt;
      if (d <= step) { f.x = tx; f.z = tz; f.path.shift(); if (!f.path.length) { f.wait = v.job === 'none' ? rand(3, 8) : rand(6, 14); f.work = 0; } }
      else { f.x += dx / d * step; f.z += dz / d * step; }
      if (d > .01) { f.moving = true; f.dist += step; f.dir = Math.abs(dx) > Math.abs(dz * 1.2) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'down' : 'up'); }
    } else if ((f.wait -= dt) <= 0) {
      const spot = workSpot(v);
      if (spot) f.path = walker.findPath([f.x, f.z], spot).slice(1);
      f.wait = rand(2, 4);
    } else if (v.job !== 'none' && !S.hungry) f.work += dt;
  }
  for (const id of folks.keys()) if (!S.villagers.some(v => v.id === id)) folks.delete(id);
}
function drawFolk(f, v, sx, sy, t) {
  const p = M.person(v.id), look = p.look, h = (look === 'granny' ? 1.28 : 1.45) * PPL;
  let name = look + '_front', flip = false, bob = 0;
  if (f.moving) {
    const st = Math.floor(f.dist / .3) % 2;
    if (f.dir === 'down') name = look + (st ? '_step' : '_front');
    else if (f.dir === 'up') { name = look + '_back'; bob = st ? .03 : 0; }
    else { name = look + '_side'; flip = f.dir === 'right'; bob = st ? .03 : 0; }
  } else bob = Math.sin(t * 2 + f.x) * .008;
  shadow(sx, sy, .3, .3);
  const bb = spr(name, sx, sy - bob * PX, h, flip);
  if (f.work > 0 && JOB_ICON[v.job]) {
    const ang = -.9 + 1.6 * Math.abs(Math.sin(t * 3.2 + f.x));
    ctx.save(); ctx.translate(sx + PX * .3, sy - PX * .7); ctx.rotate(ang); iconAt(ctx, JOB_ICON[v.job], 0, -PX * .18, PX * .42); ctx.restore();
  }
  if (!p.elder && v.job === 'none' && !v.hired) bubble(sx, sy - h * PX - PX * .3, '!', t);
  else if (S.hungry) bubble(sx, sy - h * PX - PX * .3, 'i_basket', t);
  if (zoom > .75) label(sx, sy + PX * .22, p.name);
  return bb;
}

// ---------- animals in the pen ----------
const beasts = new Map();
const A_H = { chicken: [.38, .6], sheep: [.62, 1.0], cow: [.8, 1.3], duck: [.35, .55], pig: [.5, .85], goat: [.65, 1.0], buffalo: [.95, 1.55] };      // drawn height: baby, grown
const areaOf = kind => ({ pond: DUCK_ROAM, paddock: PADDOCK_ROAM }[M.ANIMALS[kind].area] || W.roam);
function beast(a) {
  let b = beasts.get(a.id);
  if (!b) {
    const R = areaOf(a.kind); let x, z, n = 0;
    do { x = rand(R.x0, R.x1); z = rand(R.z0, R.z1); } while (++n < 20 && !walker.okAt(x, z));
    b = { x, z, tx: 0, tz: 0, mode: 'stand', timer: rand(1, 4), face: Math.random() < .5 ? -1 : 1, dist: 0, R }; beasts.set(a.id, b);
  }
  return b;
}
function updateBeasts(dt) {
  for (const a of S.animals) {
    const b = beast(a);
    if (b.mode === 'walk') {
      const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz), step = (a.kind === 'chicken' ? .7 : .45) * dt;
      if (d < step) { b.mode = Math.random() < .5 ? 'eat' : 'stand'; b.timer = rand(2, 6); }
      else { b.x += dx / d * step; b.z += dz / d * step; b.face = dx > 0 ? 1 : -1; b.dist += step; }
    } else if ((b.timer -= dt) <= 0) {
      const R = b.R, tx = Math.min(R.x1, Math.max(R.x0, b.x + rand(-1.5, 1.5))), tz = Math.min(R.z1, Math.max(R.z0, b.z + rand(-.8, .8)));
      if (walker.okAt(tx, tz)) { b.mode = 'walk'; b.tx = tx; b.tz = tz; } else b.timer = rand(.5, 1.5);
    }
  }
  for (const id of beasts.keys()) if (!S.animals.some(a => a.id === id)) beasts.delete(id);
  for (const c of critters) wander(c, dt);
  for (const f of townsfolk) wander(f, dt);
}
// ---------- townsfolk, pets and wild critters: simple wanderers ----------
const townsfolk = [], critters = [];
function makeWanderers() {
  townsfolk.length = critters.length = 0;
  for (const p of TOWNSFOLK) { const [x, z, r] = FOLK_SPOTS[p.id]; townsfolk.push({ ...p, hx: x, hz: z, r, x, z, tx: x, tz: z, mode: 'stand', timer: rand(1, 6), face: 1, dist: 0, dir: 'down', speed: p.id === 'girl' ? 1.1 : .7 }); }
  const P = PET_ROAM;
  critters.push({ k: 'cat', x: 8.6, z: 8.2, R: P, speed: .6, timer: 2, mode: 'stand', face: 1, dist: 0, rest: 'sleep', h: { stand: .42, walk: .36, rest: .25 } });
  critters.push({ k: 'dog', x: 5.0, z: 8.4, R: P, speed: .9, timer: 1, mode: 'stand', face: -1, dist: 0, rest: 'lie', h: { stand: .65, walk: .6, rest: .35 } });
  for (const [x, z] of [[3.5, 16.8], [9.8, 17.0], [26.0, 3.5]]) critters.push({ k: 'rabbit', x, z, R: { x0: x - 2, x1: x + 2, z0: z - 1, z1: z + .5 }, speed: 1.6, timer: rand(1, 4), mode: 'stand', face: 1, dist: 0, h: { stand: .45, walk: .45 }, wild: true });
  critters.push({ k: 'goose', x: 29.6, z: 15.3, R: { x0: 29.0, x1: 34.2, z0: 14.9, z1: 15.3 }, speed: .5, timer: 3, mode: 'stand', face: -1, dist: 0, h: { stand: .75, walk: .75 }, wild: true });
  critters.push({ k: 'frog', x: 33.2, z: 16.7, R: { x0: 32.9, x1: 33.6, z0: 16.5, z1: 16.9 }, speed: .8, timer: 5, mode: 'stand', face: -1, dist: 0, h: { stand: .3, walk: .3 }, wild: true });
}
function wander(c, dt) {
  if (c.mode === 'walk') {
    const dx = c.tx - c.x, dz = c.tz - c.z, d = Math.hypot(dx, dz), step = c.speed * dt;
    if (d < step || (c.wild && c.k === 'frog' && c.dist > .6)) { c.mode = c.rest && Math.random() < .35 ? 'rest' : 'stand'; c.timer = c.mode === 'rest' ? rand(8, 20) : rand(2, 7); c.dist = 0; }
    else { c.x += dx / d * step; c.z += dz / d * step; c.face = dx > 0 ? 1 : -1; c.dist += step; c.dir = Math.abs(dx) > Math.abs(dz * 1.2) ? (dx > 0 ? 'right' : 'left') : (dz > 0 ? 'down' : 'up'); }
  } else if ((c.timer -= dt) <= 0) {
    let tx, tz;
    if (c.hx !== undefined) { tx = c.hx + rand(-c.r, c.r); tz = c.hz + rand(-c.r * .5, c.r * .5); }
    else { tx = Math.min(c.R.x1, Math.max(c.R.x0, c.x + rand(-1.6, 1.6))); tz = Math.min(c.R.z1, Math.max(c.R.z0, c.z + rand(-.8, .8))); }
    if (walker.okAt(tx, tz) || c.k === 'frog') { c.mode = 'walk'; c.tx = tx; c.tz = tz; c.dist = 0; } else c.timer = rand(.5, 1.5);
  }
}
function drawTownsfolk(f, sx, sy, t) {
  let name = f.id + '_front', flip = false, bob = 0;
  if (f.mode === 'walk') {
    const st = Math.floor(f.dist / .3) % 2;
    if (f.dir === 'down') name = f.id + (st ? '_step' : '_front');
    else if (f.dir === 'up') { name = f.id + '_back'; bob = st ? .03 : 0; }
    else { name = f.id + '_side'; flip = f.dir === 'left'; bob = st ? .03 : 0; }      // these side views face right
  } else bob = Math.sin(t * 2 + f.hx) * .008;
  shadow(sx, sy, .3, .3);
  const bb = spr(name, sx, sy - bob * PX, f.h, flip);
  if (f.id === 'peddler') bubble(sx, sy - f.h * PX - PX * .3, goodIcon(M.dealOf(M.dayOf(S.t))), t);
  if (zoom > .75) label(sx, sy + PX * .22, f.name);
  return bb;
}
function drawCritter(c, sx, sy, t) {
  let name = c.k, h = c.h.stand * .88, facesRight = false;
  if (c.k === 'cat' || c.k === 'dog') {
    if (c.mode === 'walk') { name = c.k + '_walk'; h = c.h.walk * .88; facesRight = true; }
    else if (c.mode === 'rest') { name = c.k + '_' + c.rest; h = c.h.rest * .88; }
    else name = c.k + '_sit';
  } else facesRight = c.k === 'rabbit' || c.k === 'frog';
  const hop = c.mode === 'walk' ? Math.abs(Math.sin(c.dist * (c.k === 'rabbit' || c.k === 'frog' ? 5 : 9))) * (c.k === 'rabbit' || c.k === 'frog' ? .18 : .03) * PX : 0;
  shadow(sx, sy, h * .5, .25);
  const bb = spr(name, sx, sy - hop, h, (c.face > 0) !== facesRight);
  if (c.love && now - c.love < 1.5) { const k = (now - c.love) / 1.5; ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#e5484d'; ctx.font = `800 ${PX * .35}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('\u2665', sx, sy - h * PX - PX * (.2 + k * .5)); ctx.restore(); }
  return bb;
}
const goodIcon = k => M.CROPS[k] ? k : k === 'fodder' ? 'tuft' : M.FISH.includes(k) ? (k === 'shrimp' ? 'shrimp' : 'fish_' + k) : 'i_' + k;
// koi circling in the pond
function drawKoi(t) {
  for (let i = 0; i < 3; i++) {
    const a = t * (.35 + i * .07) + i * 2.1, x = POND.x + Math.cos(a) * POND.rx * (.35 + i * .15), z = POND.z + Math.sin(a) * POND.rz * (.35 + i * .15);
    const [sx, sy] = toScreen(x, z);
    spr(i === 1 ? 'fish_carp' : 'fish_koi', sx, sy + PX * .08, 0, Math.sin(a) > 0, .55, .45);
  }
}
function drawBeast(a, b, sx, sy, t) {
  const grown = M.adult(a, S.t), h = A_H[a.kind][grown ? 1 : 0] * .88;
  const name = a.kind + (grown ? '_' + (b.mode === 'walk' ? 'walk' : b.mode === 'eat' ? 'eat' : 'stand') : '_baby');
  // walk, eat and baby sprites face right; the standing ones face left
  const facesRight = !name.endsWith('_stand'), flip = (b.face > 0) !== facesRight;
  const hop = b.mode === 'walk' ? Math.abs(Math.sin(b.dist * 9)) * .04 * PX : 0;
  shadow(sx, sy, h * .45, .28);
  const bb = spr(name, sx, sy - hop, h, flip);
  if (M.ready(S, a, S.t)) bubble(sx, sy - h * PX - PX * .28, goodIcon(M.ANIMALS[a.kind].gives), t);
  return bb;
}

// ---------- floating pick-up numbers and chips ----------
const floats = [], bits = [];
function floatText(x, z, icon, text) { floats.push({ x, z, icon, text, t: 0 }); }
function chips(x, z, color, n = 8) { for (let i = 0; i < n; i++) bits.push({ x, z, y: rand(.3, 1.2), vx: rand(-1.4, 1.4), vz: rand(-.4, .6), vy: rand(1, 3), color, t: 0 }); }
function drawFx(dt) {
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.t += dt; b.vy -= 9 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y = Math.max(0, b.y + b.vy * dt);
    if (b.t > .9) { bits.splice(i, 1); continue; }
    const [sx, sy] = toScreen(b.x, b.z); ctx.fillStyle = b.color; ctx.globalAlpha = 1 - b.t / .9;
    ctx.fillRect(sx - PX * .03, sy - b.y * PX - PX * .03, PX * .07, PX * .06); ctx.globalAlpha = 1;
  }
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.t += dt; if (f.t > 1.6) { floats.splice(i, 1); continue; }
    const [sx, sy] = toScreen(f.x, f.z), y = sy - PX * (1.6 + f.t * .7), a = f.t < 1.1 ? 1 : 1 - (f.t - 1.1) / .5;
    ctx.save(); ctx.globalAlpha = a; ctx.font = `800 ${PX * .32}px "Baloo 2", system-ui`; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(f.text).width, iw = f.icon ? PX * .42 : 0, x0 = sx - (tw + iw) / 2;
    if (f.icon) iconAt(ctx, f.icon, x0 + iw / 2, y, iw);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,55,25,.8)'; ctx.strokeText(f.text, x0 + iw + 2, y); ctx.fillStyle = '#fff8e6'; ctx.fillText(f.text, x0 + iw + 2, y);
    ctx.restore();
  }
}

// ---------- plots ----------
const CROP_H = [.22, .32, .42, .55];
function drawPlotGround(p, st, day) {
  const [sx, sy] = toScreen(p.x, p.z), w = p.hw * 2 * PX, h = p.hd * 2 * PX * K, f = L.field;
  if (p.x < f.x0 || p.x > f.x1 || p.z < f.z0 || p.z > f.z1) {   // a plot out on its own: a patch of soil with a little rim
    const ew = w + PX * .2, eh = h + PX * .2 * K;
    ctx.fillStyle = 'rgba(40,60,20,.22)'; roundRect(ctx, sx - ew / 2 + 2, sy - eh / 2 + 4, ew, eh, 10); ctx.fill();
    ctx.fillStyle = '#8a6a43'; roundRect(ctx, sx - ew / 2, sy - eh / 2, ew, eh, 10); ctx.fill();
    ctx.fillStyle = 'rgba(200,170,120,.35)'; for (let k = 0; k < 14; k++) ctx.fillRect(sx + (hash(p.i, k + 9) - .5) * ew * .9, sy + (hash(k + 9, p.i) - .5) * eh * .9, 3, 2);
  }
  if (st.s === 'grass') {
    ctx.fillStyle = 'rgba(70,100,40,.25)'; roundRect(ctx, sx - w / 2, sy - h / 2, w, h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(90,140,50,.9)'; ctx.lineWidth = 2; ctx.beginPath();
    for (let k = 0; k < 6; k++) { const hx = sx + (hash(p.i, k) - .5) * w * .8, hy = sy + (hash(k, p.i) - .5) * h * .8; ctx.moveTo(hx - 3, hy); ctx.lineTo(hx - 1, hy - 7); ctx.moveTo(hx + 2, hy); ctx.lineTo(hx + 3, hy - 6); }
    ctx.stroke();
    return;
  }
  const wet = st.s === 'planted' && M.plotWatered(S, st, day);
  const lg = ctx.createLinearGradient(0, sy - h / 2, 0, sy + h / 2);
  lg.addColorStop(0, wet ? '#5a3a22' : '#7d5433'); lg.addColorStop(1, wet ? '#3a2414' : '#5e3b22');
  ctx.fillStyle = lg; roundRect(ctx, sx - w / 2, sy - h / 2, w, h, 6); ctx.fill();
  ctx.strokeStyle = wet ? 'rgba(20,12,6,.5)' : 'rgba(40,24,10,.45)'; ctx.lineWidth = 2; ctx.beginPath();
  for (let k = 1; k < 4; k++) { const yy = sy - h / 2 + h * k / 4; ctx.moveTo(sx - w / 2 + 5, yy); ctx.lineTo(sx + w / 2 - 5, yy); }
  ctx.stroke();
  if (wet) { ctx.fillStyle = 'rgba(120,170,220,.16)'; roundRect(ctx, sx - w / 2, sy - h / 2, w, h, 6); ctx.fill(); }
}
function drawCrop(p, st, sx, sy, t) {
  const stage = M.stageOf(st);
  if (stage < 4) return spr('stage' + stage, sx, sy + PX * .08, CROP_H[stage]);
  const big = st.crop === 'watermelon' || st.crop === 'pumpkin';
  const bb = spr(st.crop, sx, sy + PX * .1, big ? .5 : .6);
  const tw = .5 + .5 * Math.sin(t * 4 + p.i);
  ctx.fillStyle = `rgba(255,250,200,${.5 * tw})`; ctx.beginPath(); ctx.arc(sx + PX * .22, sy - PX * .45, PX * .04 * (1 + tw), 0, 7); ctx.fill();
  return bb;
}

// ---------- buildings ----------
function drawEmptyLot(o) {
  const [x0, y0] = toScreen(o.x - o.w / 2, o.z - o.d), [x1, y1] = toScreen(o.x + o.w / 2, o.z);
  ctx.save(); ctx.setLineDash([PX * .12, PX * .09]); ctx.strokeStyle = 'rgba(250,236,200,.9)'; ctx.lineWidth = Math.max(2, PX * .035);
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { ctx.fillStyle = WOOD; ctx.fillRect(x - PX * .03, y - PX * .25, PX * .06, PX * .25); }
  const [sx, sy] = toScreen(o.x + o.w / 2 - .3, o.z + .05);
  ctx.fillStyle = WOOD_D; ctx.fillRect(sx - PX * .03, sy - PX * .55, PX * .06, PX * .55);
  ctx.fillStyle = WOOD_L; roundRect(ctx, sx - PX * .3, sy - PX * .74, PX * .6, PX * .27, 4); ctx.fill();
  ctx.fillStyle = '#4a2e14'; ctx.font = `800 ${PX * .15}px "Baloo 2", system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('BUILD', sx, sy - PX * .6);
  return [x0, y0 - PX * .2, x1, y1];
}

// ---------- weather and season ----------
const drops = Array.from({ length: 140 }, (_, i) => ({ x: hash(i, 1), y: hash(i, 2), s: .6 + hash(i, 3) * .8 }));
function drawWeather(t) {
  const day = M.dayOf(S.t), w = M.weatherOf(day), season = M.seasonOf(S.t);
  ctx.save();
  const tint = { winter: ['screen', 'rgba(150,175,215,.22)'], autumn: ['multiply', 'rgba(255,225,180,.35)'], summer: ['multiply', 'rgba(255,248,215,.25)'], spring: null }[season];
  if (tint) { ctx.globalCompositeOperation = tint[0]; ctx.fillStyle = tint[1]; ctx.fillRect(0, 0, vw, vh); ctx.globalCompositeOperation = 'source-over'; }
  if (w === 'cloudy' || w === 'rain' || w === 'snow') { ctx.fillStyle = w === 'snow' ? 'rgba(210,220,235,.14)' : 'rgba(60,70,90,.16)'; ctx.fillRect(0, 0, vw, vh); }
  if (w === 'rain') {
    ctx.strokeStyle = 'rgba(210,230,255,.55)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (const d of drops) { const x = ((d.x * vw + t * 60 * d.s) % (vw + 40)) - 20, y = ((d.y * vh + t * 700 * d.s) % (vh + 40)) - 20; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 16 * d.s); }
    ctx.stroke();
  } else if (w === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const d of drops) { const x = ((d.x * vw + Math.sin(t + d.y * 9) * 30) % vw + vw) % vw, y = ((d.y * vh + t * 40 * d.s) % (vh + 10)) - 5; ctx.beginPath(); ctx.arc(x, y, 1.5 + d.s * 1.5, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

// ---------- drawing a frame ----------
let tappables = [];
function render(t, dt) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#4e7a2c'; ctx.fillRect(0, 0, vw, vh);
  const g = ground, gs = PX / GPX, [gx, gy] = toScreen(g.x0, g.z0);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(g.c, gx, gy, g.c.width * gs, g.c.height * gs);
  // river sparkle
  const [r0] = toScreen(L.water.x0 + .15, 0), [r1] = toScreen(L.water.x1 - .15, 0);
  ctx.save(); ctx.strokeStyle = 'rgba(235,248,255,.55)'; ctx.lineWidth = Math.max(1.5, PX * .025); ctx.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const zz = ((i * 0.77 + t * 0.45) % (L.size[1] + 2 * MARGIN)) - MARGIN, [, yy] = toScreen(0, zz);
    if (yy < -20 || yy > vh + 20 || Math.abs(zz - BRIDGE.z) < .7 || Math.abs(zz - BRIDGE2.z) < .6) continue;
    const xx = r0 + (r1 - r0) * hash(i, 3), len = PX * (.12 + .18 * hash(i, 7)), a = .5 + .5 * Math.sin(t * 2 + i);
    ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(xx - len / 2, yy); ctx.lineTo(xx + len / 2, yy); ctx.stroke();
  }
  ctx.restore();
  drawKoi(t);
  season = M.seasonOf(S.t);
  // field plots and empty building lots sit on the ground
  const day = M.dayOf(S.t);
  tappables = [];
  for (const o of [W.home, W.granary, ...W.houses]) {
    const [sx, sy] = toScreen(o.x, o.z + .15), r = o.w * .58 * PX, gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    gr.addColorStop(0, 'rgba(165,128,82,.55)'); gr.addColorStop(.7, 'rgba(165,128,82,.35)'); gr.addColorStop(1, 'rgba(165,128,82,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * K * .55, 0, 0, 7); ctx.fill();
  }
  for (const p of W.plots) { drawPlotGround(p, S.plots[p.i], day); const [sx, sy] = toScreen(p.x, p.z); tappables.push({ kind: 'plot', ref: p, z: p.z - 1, bb: [sx - p.hw * PX, sy - p.hd * PX * K, sx + p.hw * PX, sy + p.hd * PX * K] }); }
  drawBridges();
  for (const o of W.houses) if (S.houses[o.i].s === 'empty' && !S.wild) tappables.push({ kind: 'house', ref: o, z: o.z - 1, bb: drawEmptyLot(o) });
  if (marker) {
    const [mx, my] = toScreen(...marker), r = PX * (.2 + .03 * Math.sin(t * 6));
    ctx.strokeStyle = 'rgba(255,248,210,.95)'; ctx.lineWidth = PX * .04;
    ctx.beginPath(); ctx.ellipse(mx, my, r, r * K, 0, 0, 7); ctx.stroke();
  }
  // everything that stands up, sorted back to front
  const pad = PX * 4, vis = th => { const [sx, sy] = toScreen(th.x, th.z); return sx > -pad && sx < vw + pad && sy > -PX && sy < vh + pad * 1.4; };
  const list = things.filter(vis);
  for (const nd of nodes) if (vis(nd)) list.push({ k: 'node', nd, x: nd.x, z: nd.z });
  for (const o of [W.home, W.granary, W.coop, W.barn]) list.push({ k: 'bld', o, x: o.x, z: o.z });
  for (const o of TOWN) if (vis(o)) list.push({ k: 'bld', o, x: o.x, z: o.z });
  for (const f of townsfolk) if (vis(f) && M.isOpen(S, FOLK_SHOP[f.id])) list.push({ k: 'npc', f, x: f.x, z: f.z });
  for (const c of critters) if (vis(c)) list.push({ k: 'critter', c, x: c.x, z: c.z });
  for (const o of W.houses) if (S.houses[o.i].s !== 'empty' || S.wild) list.push({ k: 'house', o, x: o.x, z: o.z });
  for (const p of W.plots) if (S.plots[p.i].s === 'planted') list.push({ k: 'crop', p, x: p.x, z: p.z + .05 });
  const posts = new Set(), down = S.down || {};
  for (const f of W.fences) if (f.gate && !down[f.id] && vis(f)) list.push(...fenceDraws(f, posts));      // gates first, so their tall posts win
  for (const f of W.fences) if (!f.gate && !down[f.id] && vis(f)) list.push(...fenceDraws(f, posts));
  for (const v of S.villagers) { const f = folk(v); list.push({ k: 'folk', v, f, x: f.x, z: f.z }); }
  for (const a of S.animals) { const b = beast(a); list.push({ k: 'beast', a, b, x: b.x, z: b.z }); }
  list.push({ k: 'hero', x: hero.x, z: hero.z });
  for (const th of list) if (th.k === 'sprite' && (!th.only || th.only === season)) { const [sx, sy] = toScreen(th.x, th.z); shadow(sx + PX * .25 * th.sc, sy, (SHADOW[th.s] || 0) * th.sc); }
  list.sort((a, b) => a.z - b.z || a.x - b.x);
  for (const th of list) {
    const [sx, sy] = toScreen(th.x, th.z);
    if (th.k === 'sprite') {
      if (th.only && th.only !== season) continue;
      const s2 = look(th.s);
      if (WIDE[s2]) { spr(s2, sx, sy, 0, th.flip, 1, WIDE[s2] * th.sc); continue; }
      const h = (SIZE[s2] || 1) * th.sc;
      let alpha = 1;
      if (h > 2 && th.z > hero.z && th.z - hero.z < h * .75 && Math.abs(th.x - hero.x) < .9) alpha = .55;
      spr(s2, sx, sy, h, th.flip, alpha);
    }
    else if (th.k === 'npc') { const bb = drawTownsfolk(th.f, sx, sy, t); if (bb) tappables.push({ kind: 'npc', ref: th.f, z: th.z, bb: [bb[0] - 6, bb[1] - PX * .4, bb[2] + 6, bb[3] + 6] }); }
    else if (th.k === 'critter') { const bb = drawCritter(th.c, sx, sy, t); if (bb && !th.c.wild) tappables.push({ kind: 'pet', ref: th.c, z: th.z, bb: [bb[0] - 10, bb[1] - 14, bb[2] + 10, bb[3] + 8] }); } else if (th.k === 'node') drawNode(th.nd, sx, sy, t);
    else if (th.k === 'bld' || th.k === 'house') {
      const o = th.o, behind = hero.z < o.z && hero.z > o.z - o.d - 2.2 && Math.abs(hero.x - o.x) < o.w / 2 + .3, al = behind ? .55 : 1;
      let bb;
      if (th.k === 'house') {
        const h = S.houses[o.i];
        if (h.s === 'building') { bb = spr('site', sx, sy, 0, false, al, o.w * 1.1); if (bb) progressBar(sx, bb[1] - PX * .25, (S.t - h.startAt) / (h.doneAt - h.startAt)); }
        else if (h.s === 'empty') { bb = spr('ruin_cottage', sx, sy, 0, o.i % 2 === 1, al, o.w * 1.05); if (bb && zoom > .75) label(sx, sy + PX * .25, 'Ruined cottage'); }
        else { const st = M.houseStyle(h, o.i); bb = spr(st, sx, sy, 0, st.startsWith('cottage') && o.i >= 2, al, o.w * 1.1); }
      } else if (TOWN.includes(o) && !M.isOpen(S, o.id)) {        // a shop that hasn't reopened yet
        bb = spr('ruin_shop', sx, sy, 0, hash(o.x, 3) < .5, al, Math.min(3.2, o.w * .85));
        if (bb && zoom > .75) label(sx, sy + PX * .25, `${o.name} · opens at level ${M.OPENS[o.id]}`);
      } else {
        const rk = RUIN_OF[o.id], ruined = rk && !S.restored[rk[0]];
        bb = spr(ruined ? rk[1] : o.s, sx, sy, 0, ruined && o.id === 'coop', al, o.w * (TOWN.includes(o) ? 1 : ruined ? rk[2] : 1.12));
        if (ruined && bb && zoom > .75 && o.id !== 'coop') label(sx, sy + PX * .25, S.razed?.[rk[0]] ? (o.id === 'barn' ? 'Animal pen (taken down)' : o.id === 'home' ? 'Your home (taken down)' : 'Granary (taken down)') : o.id === 'barn' ? 'Ruined animal pen' : o.id === 'home' ? 'Your home (run-down)' : 'Ruined granary');
      }
      if (bb) tappables.push({ kind: TOWN.includes(o) ? 'town' : th.k, ref: o, z: o.z, bb: [bb[0] + (bb[2] - bb[0]) * .1, bb[1] + (bb[3] - bb[1]) * .15, bb[2] - (bb[2] - bb[0]) * .1, bb[3]] });
    }
    else if (th.k === 'crop') { const bb = drawCrop(th.p, S.plots[th.p.i], sx, sy, t); if (bb) tappables.push({ kind: 'plot', ref: th.p, z: th.p.z, bb }); }
    else if (th.k === 'folk') { const bb = drawFolk(th.f, th.v, sx, sy, t); if (bb) tappables.push({ kind: 'folk', ref: th.v, z: th.z, bb: [bb[0] - 6, bb[1] - PX * .4, bb[2] + 6, bb[3] + 6] }); }
    else if (th.k === 'beast') { const bb = drawBeast(th.a, th.b, sx, sy, t); if (bb) tappables.push({ kind: 'beast', ref: th.a, z: th.z, bb: [bb[0] - 6, bb[1] - PX * .4, bb[2] + 6, bb[3] + 6] }); }
    else if (th.k === 'hero') drawHero(sx, sy, t);
    else if (th.k === 'post') drawPost(sx, sy, th.tall);
    else if (th.k === 'rail') { const [a] = toScreen(th.x0, 0), [b] = toScreen(th.x1, 0); drawRail(a, b, sy); }
    else if (th.k === 'vrail') { const [, a] = toScreen(0, th.z0), [, b] = toScreen(0, th.z1); drawVRail(sx, a, b, th.door); }
  }
  drawFx(dt);
  if (!place && S.quest < 5) {
    const goal = questTarget();
    if (goal) {
      const [x, y] = toScreen(goal.x, goal.z);
      if (x > 0 && y > 0 && x < vw && y < vh) bubble(x, y - PX * .7, '!', t);
    }
  }
  if (place?.kind === 'fence' || place?.kind === 'demolish') drawFenceMode();
  if (place?.kind === 'path') drawPathMode();
  if (place?.at && place.kind !== 'fence') {           // where the thing being placed would go
    const P = place, kind = P.kind === 'bld' ? 'bld' : 'plot', [x, z] = P.at, o = kind === 'bld' ? P.ref : { w: .92, d: .9 };
    const [x0, y0] = toScreen(x - o.w / 2, kind === 'bld' ? z - o.d : z - o.d / 2), [x1, y1] = toScreen(x + o.w / 2, kind === 'bld' ? z : z + o.d / 2);
    ctx.save(); ctx.fillStyle = 'rgba(255,240,180,.35)'; ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    if (kind === 'bld') { const [sx, sy] = toScreen(x, z); spr(P.ref.s || M.houseStyle(S.houses[P.ref.i], P.ref.i), sx, sy, 0, false, .5, o.w * 1.12); }
  }
  // drifting cloud shadows
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  for (let i = 0; i < 3; i++) {
    const cx = ((t * .35 + i * 19) % 66) - 10, cz = 3 + i * 6 + Math.sin(t * .05 + i) * 2, [sx, sy] = toScreen(cx, cz), r = PX * (4 + i);
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, r); gr.addColorStop(0, 'rgba(120,140,150,.18)'); gr.addColorStop(1, 'rgba(120,140,150,0)');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * K, 0, 0, 7); ctx.fill();
  }
  ctx.restore();
  drawWeather(t);
  drawSleep();
}
// in the fence and take-down modes: dashed outlines of fences that were taken down, the new piece, and what is picked
function drawFenceMode() {
  const P = place, down = S.down || {}, seg = (f, col, w, dash) => {
    const [a, b] = toScreen(f.x0, f.z0), [c, d] = toScreen(f.x1, f.z1);
    ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash); ctx.lineCap = 'round';
    for (const hh of [.27, .55]) { ctx.beginPath(); ctx.moveTo(a, b - hh * PX); ctx.lineTo(c, d - hh * PX); ctx.stroke(); }
    ctx.restore();
  };
  if (P.kind === 'fence') {
    for (const f of W.fences) if (down[f.id]) seg(f, 'rgba(255,244,200,.85)', Math.max(2, PX * .05), [PX * .1, PX * .08]);
    if (P.at && P.ghost) seg(P.ghost, 'rgba(255,226,120,.95)', Math.max(3, PX * .08), []);
  }
  if (P.kind === 'demolish' && P.sel) {
    if (P.sel.startsWith('fence:')) { const f = W.fences.find(q => 'fence:' + q.id === P.sel); if (f) seg(f, 'rgba(255,90,70,.95)', Math.max(3, PX * .09), []); }
    else {
      const k = P.sel, o = k.startsWith('house') ? W.houses[+k.slice(5)] : k === 'pen' ? { x: (W.coop.x + W.barn.x) / 2, z: W.barn.z, w: 4.8, d: 1.4 } : W[k];
      const [x0, y0] = toScreen(o.x - o.w / 2, o.z - o.d), [x1, y1] = toScreen(o.x + o.w / 2, o.z);
      ctx.save(); ctx.strokeStyle = 'rgba(255,90,70,.95)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.fillStyle = 'rgba(255,90,70,.18)';
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    }
  }
}
// in the path mode: dashed rings where starting paths were taken up (tap one to lay it again), and a ring on every tile when taking up
function drawPathMode() {
  const ring = (x, z, col, dash) => { const [sx, sy] = toScreen(x, z); ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, PX * .05); ctx.setLineDash(dash); ctx.beginPath(); ctx.ellipse(sx, sy, PX * .42, PX * .42 * K, 0, 0, 7); ctx.stroke(); ctx.restore(); };
  if (place.up) for (const t of pathTiles()) ring(t.x, t.z, 'rgba(255,120,90,.8)', []);
  else { const off = S.paths?.off || {}; for (const t of baseTiles()) if (off[t.key]) ring(t.x, t.z, 'rgba(255,244,200,.9)', [PX * .1, PX * .08]); }
}
// the two bridges over the river: whole, or broken until the hero repairs them
function drawBridges() {
  const ok = S.restored?.bridge;
  for (const [B, name, dz] of [[BRIDGE, 'bridge_stone', -.15], [BRIDGE2, 'bridge_wood', -.1]]) {
    const [sx, sy] = toScreen(B.x, B.z + dz);
    if (ok) { const sp = SPR[name]; if (!sp) continue; const [ax, ay, aw, ah] = sp.m, sc = B.w * PX / aw; ctx.drawImage(sp.img, ax, ay, aw, ah, sx - aw * sc / 2, sy - ah * sc / 2, aw * sc, ah * sc); continue; }
    const bb = spr('ruin_bridge', sx, sy + PX * .55, 0, false, 1, B.w * 1.1);
    if (bb) { tappables.push({ kind: 'ruin', ref: { key: 'bridge', x: 20.8, z: B.z }, z: B.z, bb }); if (zoom > .75) label(sx, sy + PX * .75, 'Broken bridge'); }
  }
}
function drawSleep() {
  if (sleepT <= 0) return;
  const k = sleepT / SLEEP, a = Math.min(1, Math.min(1 - k, k) * 3.2);
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#141b35'; ctx.fillRect(0, 0, vw, vh);
  iconAt(ctx, 'i_sleep', vw / 2, vh / 2 - 20, Math.min(vw, vh) * .22);
  ctx.fillStyle = '#fff8e6'; ctx.font = `800 ${Math.max(18, Math.min(vw, vh) * .05)}px "Baloo 2", system-ui`; ctx.textAlign = 'center'; ctx.fillText('Zzz…', vw / 2, vh / 2 + Math.min(vw, vh) * .16);
  ctx.restore();
}
function drawNode(nd, sx, sy, t) {
  const lk = nodeLook(nd), sh = t - nd.shake < .25 ? Math.sin((t - nd.shake) * 60) * PX * .04 : 0;
  let bb = null;
  if (nd.kind === 'tree') {
    if (lk === 'stump') bb = spr('stump', sx, sy, .55, nd.flip);
    else if (lk === 'sapling') bb = spr('i_sapling', sx, sy + PX * .05, 1.0, nd.flip);
    else {
      const h = SIZE[nd.s] * nd.sc;
      shadow(sx + PX * .25 * nd.sc, sy, SHADOW[nd.s] * nd.sc);
      const alpha = h > 2 && nd.z > hero.z && nd.z - hero.z < h * .75 && Math.abs(nd.x - hero.x) < .9 ? .55 : 1;
      bb = spr(look(nd.s), sx + sh, sy, h, nd.flip, alpha);
      if (bb) { const w = bb[2] - bb[0]; bb = [bb[0] + w * .22, bb[1] + (bb[3] - bb[1]) * .1, bb[2] - w * .22, bb[3]]; }
    }
  } else if (nd.kind === 'fruit') {
    const h = SIZE.persimmon * nd.sc;
    shadow(sx + PX * .25, sy, SHADOW.persimmon * nd.sc);
    bb = lk === 'bare' ? spr('i_persimmon_bare', sx + sh, sy + PX * .05, h * .85, nd.flip) : spr('persimmon', sx + sh, sy, h, nd.flip);
    if (bb) { const w = bb[2] - bb[0]; bb = [bb[0] + w * .15, bb[1], bb[2] - w * .15, bb[3]]; }
  } else if (nd.kind === 'rock') {
    if (lk === 'gone') return;
    shadow(sx, sy, nd.big ? .7 : .5);
    bb = nd.big ? spr('rockpile', sx + sh, sy, 0, nd.flip, 1, 1.25) : spr('rock', sx + sh, sy, SIZE.rock * (nd.item?.s || 1), nd.flip);
  } else if (nd.kind === 'hive') {
    shadow(sx, sy, .35);
    bb = spr('beehive', sx + sh, sy, SIZE.beehive, false);
    if (lk === 'full' && bb) bubble(sx, bb[1] - PX * .2, 'i_honey', t);
    if (bb) bb = [bb[0] - 6, bb[1] - PX * .4, bb[2] + 6, bb[3] + 6];
  } else if (nd.wild) {
    if (lk === 'gone') return;
    shadow(sx, sy, .55);
    bb = spr(nd.s, sx + sh, sy, 0, nd.flip, 1, { weeds: 1.15, rubble: 1.3, log: 1.5 }[nd.kind] * nd.sc);
    if (bb) bb = [bb[0] - 4, bb[1] - 6, bb[2] + 4, bb[3] + 6];
  } else if (nd.kind === 'grass') {
    if (lk === 'gone') return;
    bb = spr('tuft', sx + sh * .5, sy, SIZE.tuft * nd.sc, nd.flip);
    if (bb) bb = [bb[0] - 8, bb[1] - 8, bb[2] + 8, bb[3] + 6];
  }
  if (bb) tappables.push({ kind: 'node', ref: nd, z: nd.z, bb });
}

// ---------- doing things ----------
const toast = text => ui?.toast(text);
// stamina: each job costs a little; with too little left, the hero has to eat or sleep first
function tire(n) {
  if (S.stamina >= n) { S.stamina -= n; return true; }
  toast(`You're too tired for that. Rest a while (stamina comes back 1 point every 2 minutes), eat something from your bag, or sleep in your bed.`);
  floatText(hero.x, hero.z, 'i_stamina', 'Tired'); return false;
}
const SLEEP = 2.6; let sleepT = 0;
function sleep() {
  if (!S.furniture?.bed) return toast('You need a bed to sleep in.');
  ui.close(); sleepT = SLEEP;
  const state = S;
  setTimeout(() => { if (S !== state) return; S.stamina = M.maxStamina(S); dirty(); toast('You slept well. Your stamina is full again.'); }, SLEEP * 500);
}
// fix up a ruin: pay, hammer away, and the village grows
function restoreIt(k) {
  const R = M.RESTORE[k], cost = Object.entries(R.cost).map(([a, n]) => `${n} ${a}`).join(', ');
  if (S.restored[k]) return;
  if (!M.canPay(S, R.cost)) return toast(`Restoring ${R.name.toLowerCase()} takes ${cost}.`);
  const spot = { home: W.home, granary: W.granary, pen: W.barn, bridge: { x: 20.6, z: BRIDGE.z } }[k];
  const go = () => {
    face(spot.x, spot.z - .3);
    if (!M.canPay(S, R.cost)) return toast(`Restoring ${R.name.toLowerCase()} takes ${cost}.`);
    if (!tire(M.TIRE.restore)) return;
    swing('i_hammer', 4, () => chips(spot.x, spot.z - .3, '#a2723f', 10), () => {
      const again = !!S.razed?.[k];
      if (!M.restore(S, k)) return;
      chips(spot.x, spot.z - .3, '#f5d76e', 24); floatText(spot.x, spot.z, 'i_hammer', 'Restored!');
      toast(`${R.name} ${k === 'bridge' ? 'are' : 'is'} ${again ? 'rebuilt' : 'restored'}! ${R.does}`);
      layoutWorld();
      M.updateQuest(S);
      dirty();
    });
  };
  ui.close();
  const [tx, tz] = k === 'bridge' ? [20.7, BRIDGE.z] : [spot.x, spot.z + .45];
  walkTo(tx, tz, { x: tx, z: tz, go });
}
const unreachable = () => toast('That spot is out of reach. Try another way.');
function questTarget() {
  if (S.quest === 4) return W.home;
  if (S.quest === 5) return S.restored.bridge ? TOWN.find(o => o.id === 'stall') : { x: 20.7, z: BRIDGE.z };
  if (S.quest === 3) return W.plots.find(p => S.plots[p.i].crop === M.STARTER);
  if (S.quest === 2) return W.plots.find(p => p.i === 5 && S.plots[p.i].s !== 'planted')
    || W.plots.find(p => S.plots[p.i].s !== 'planted');
    let goal, distance = Infinity;
    for (const n of nodes) if (n.kind === ['log', 'rubble'][S.quest] && !S.nodes[n.id]) {
      const d = Math.hypot(n.x - hero.x, n.z - hero.z);
      if (d < distance) { goal = n; distance = d; }
    }
    return goal;
  }
  function guideQuest() {
    const goal = questTarget();
    if (goal) walkTo(goal.x, goal.z + .45, { go: () => {} });
    else toast('Make room on a farm plot for your starter seed.');
  }
function walkTo(x, z, job) {
  const p = walker.findPath([hero.x, hero.z], [x, z]);
  path = p.slice(1); marker = job ? null : path.at(-1);
  hero.job = p.length && job ? { x, z, ...job } : null;
  if (!p.length) unreachable();
  return !!p.length;
}
function face(x, z) { if (Math.hypot(x - hero.x, z - hero.z) > .05) hero.dir = heroDir(x - hero.x, z - hero.z); if (Math.abs(x - hero.x) > .02) hero.lastSide = Math.sign(x - hero.x); }
// swing a tool n times, then finish
function swing(icon, n, onHit, onDone) { hero.anim = { icon, n, t: 0, hit: 0, onHit, onDone }; }
function tap(sx, sy) {
  if (hero.anim) return;
  let best = null;           // the front-most thing under the finger
  for (const tp of tappables) { const [x0, y0, x1, y1] = tp.bb; if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && (!best || tp.z > best.z)) best = tp; }
  const [wx, wz] = toWorld(sx, sy);
  if (place) return placeTap(wx, wz, best);
  if (best) return use(best);
  if (isWater(wx, wz, L)) return goFish(wx, wz);
  walkTo(wx, wz, null);
}
// fishing: walk to the nearest bank, cast the rod a few times, and see what bites
function goFish(wx, wz) {
  let best = null, bd = 1e9;
  for (let r = .5; r <= 3 && !best; r += .5) for (let a = 0; a < 6.28; a += .26) {
    const x = wx + Math.cos(a) * r, z = wz + Math.sin(a) * r;
    if (walker.okAt(x, z) && !isWater(x, z, L)) { const d = Math.hypot(x - hero.x, z - hero.z) * .2 + r; if (d < bd) { bd = d; best = [x, z]; } }
  }
  if (!best) return toast('There is nowhere to stand and fish here.');
  const where = Math.hypot(wx - POND.x, wz - POND.z) < 2 ? 'pond' : 'river';
  walkTo(best[0], best[1], { x: best[0], z: best[1], go: () => {
    face(wx, wz);
    if (!tire(M.TIRE.fish)) return;
    swing('i_rod', 3, () => chips(wx, wz, '#9fd4f5', 6), () => {
      if (Math.random() < .2) return toast('Nothing bit this time. Try again.');
      const k = M.catchOf(where); M.add(S, k, 1); floatText(hero.x, hero.z, goodIcon(k), M.goodName(k)); dirty();
      if (k === 'koi') toast('A koi! The peddler and the fishmonger will pay well for it.');
    });
  } });
}
function use(tp) {
  const r = tp.ref;
  switch (tp.kind) {
    case 'folk': return ui.open('villager', r.id);
    case 'npc': return walkTo(r.x, r.z + .5, { x: r.x, z: r.z, go: () => { face(r.x, r.z); ui.open('npc', r.id); } });
    case 'pet': return walkTo(r.x, r.z + .4, { x: r.x, z: r.z, go: () => { face(r.x, r.z); r.love = now; r.mode = 'stand'; r.timer = 3; toast(r.k === 'cat' ? 'The cat purrs and rubs against your leg.' : 'The dog wags its tail and licks your hand.'); } });
    case 'ruin': return walkTo(r.x, r.z, { x: r.x, z: r.z, go: () => ui.open('restore', r.key) });
    case 'town': {
      if (!M.isOpen(S, r.id)) return toast(`The ${r.name.toLowerCase()} is boarded up. It reopens when the village reaches level ${M.OPENS[r.id]} (it's level ${M.levelOf(S)} now). Restore old buildings and rebuild cottages to grow the village.`);
      const go = () => {
        if (r.id === 'workshop') return ui.open('workshop');
        if (BLD_NPC[r.id]) return ui.open('npc', BLD_NPC[r.id]);
        toast({ well: 'The town well. The water is cold and sweet.', watermill: 'The watermill grinds rice and grain for the whole valley.' }[r.id] || r.name);
      };
      return walkTo(r.x, r.z + .45, { x: r.x, z: r.z + .45, go });
    }
    case 'bld':
      if (r.id === 'home') return walkTo(r.x, r.z + .4, { go: () => ui.open('inside') });
      if (r.id === 'granary') return walkTo(r.x, r.z + .4, { go: () => S.restored.granary ? ui.open('home', 'store') : ui.open('restore', 'granary') });
      if (!S.restored.pen) return walkTo(r.x, r.z + .45, { go: () => ui.open('restore', 'pen') });
      return walkTo(r.id === 'coop' ? 2.2 : 4.4, 4.6, { go: () => ui.open('home', 'animals') });
    case 'house': {
      const h = S.houses[r.i];
      if (h.s === 'empty') return walkTo(r.x, r.z + .4, { go: () => ui.open('build', r.i) });
      if (h.s === 'building') return toast(`The new cottage will be finished in ${M.fmtLeft(h.doneAt - S.t)}.`);
      const v = S.villagers.find(v => v.house === r.i);
      if (!v) toast(S.newcomerAt ? 'This cottage is free. Someone is on their way to move in.' : 'This cottage is free. Someone will move in once the store has food to spare.');
      return v ? ui.open('villager', v.id) : ui.open('build', r.i);
    }
    case 'beast': { const b = beast(r); return walkTo(b.x, b.z + .35, { x: b.x, z: b.z, go: () => collect(r) }); }
    case 'node': return walkTo(r.x, r.z + (r.kind === 'grass' ? .35 : .6), { x: r.x, z: r.z, go: () => work(r) });
    case 'plot': return walkTo(r.x, r.z + .5, { x: r.x, z: r.z, go: () => tend(r) });
  }
}
function collect(a) {
  const A = M.ANIMALS[a.kind];
  if (!A.area && !S.restored.pen) return toast('The animal pen is down. Rebuild it so the animals have shelter, then they give again.');
  if (!M.adult(a, S.t)) return toast(`This ${A.baby.toLowerCase()} grows up in ${M.fmtLeft(a.born + A.grow - S.t)}.`);
  if (!S.fed) return toast(`The animals had too little grass today, so there's nothing to collect. Cut grass with the sickle.`);
  if (!M.ready(S, a, S.t)) return toast(`This ${A.name.toLowerCase()} will have ${M.goodName(A.gives).toLowerCase()} in ${M.fmtLeft(a.prodAt - S.t)}.`);
  const b = beast(a); face(b.x, b.z);
  if (!tire(M.TIRE.collect)) return;
  swing('i_basket', 1, null, () => { M.add(S, A.gives, 1); a.prodAt = S.t + A.every; floatText(b.x, b.z, 'i_' + A.gives, '+1'); dirty(); });
}
function work(nd) {
  const look = nodeLook(nd);
  face(nd.x, nd.z);
  const hitFx = { tree: '#a2723f', rock: '#b8b0a2', fruit: '#e8761e', grass: '#7cb342', hive: '#f5b631' };
  const done = (k, n) => () => {
    S.nodes[nd.id] = { at: S.t }; if (k === 'fodder') S.fodder += n; else M.add(S, k, n);
    M.updateQuest(S);
    floatText(nd.x, nd.z, k === 'fodder' ? 'tuft' : 'i_' + k, '+' + n); chips(nd.x, nd.z, hitFx[nd.kind], 12); dirty();
  };
  const hit = () => { nd.shake = now; chips(nd.x, nd.z, hitFx[nd.kind]); };
  if (nd.kind === 'tree') {
    if (look !== 'full') return toast(look === 'stump' ? `This stump grows into a sapling in ${M.fmtLeft(S.nodes[nd.id].at + REGROW.stump - S.t)}.` : `This young tree needs ${M.fmtLeft(S.nodes[nd.id].at + REGROW.stump + REGROW.sapling - S.t)} more to grow.`);
    if (!tire(M.TIRE.chop)) return;
    return swing('i_axe', M.hitsOf(S.tools.axe), hit, done(...YIELD.tree));
  }
  if (nd.wild) {
    const [tool, n, got] = { weeds: ['i_sickle', 1, ['fodder', 3]], rubble: ['i_hammer', 2, ['stone', 4]], log: ['i_axe', 2, ['wood', 5]] }[nd.kind];
    if (!tire(M.TIRE.clear)) return;
    return swing(tool, n, hit, () => {
      done(...got)();
      if (nd.kind === 'weeds' && Math.random() < .4) {        // old seeds turn up among the weeds
        const ks = M.seasonCrops(S.t, false), c = ks[Math.floor(Math.random() * ks.length)];
        S.seeds[c] = (S.seeds[c] || 0) + 2; floatText(nd.x, nd.z - .4, c, '+2 seeds'); toast(`You found 2 ${M.CROPS[c].name.toLowerCase()} seeds among the weeds.`);
      }
    });
  }
  if (nd.kind === 'rock' && !tire(nd.big ? M.TIRE.pile : M.TIRE.rock)) return;
  if (nd.kind === 'rock') return swing('i_hammer', M.hitsOf(S.tools.hammer) + (nd.big ? 1 : 0), hit, done(...YIELD[nd.big ? 'pile' : 'rock']));
  if (nd.kind === 'fruit') {
    if (look === 'bare') return toast(`New persimmons will be ripe in ${M.fmtLeft(S.nodes[nd.id].at + REGROW.fruit - S.t)}.`);
    if (!tire(M.TIRE.fruit)) return;
    return swing('i_basket', 1, hit, done(...YIELD.fruit));
  }
  if (nd.kind === 'grass' && !tire(M.TIRE.grass)) return;
  if (nd.kind === 'grass') return swing('i_sickle', 1, hit, done(...YIELD.grass));
  if (nd.kind === 'hive') {
    if (look !== 'full') return toast(`The bees are making more honey. Ready in ${M.fmtLeft(S.nodes[nd.id].at + REGROW.hive - S.t)}.`);
    if (!tire(M.TIRE.honey)) return;
    return swing('i_basket', 1, null, done(...YIELD.hive));
  }
}
// the plots a tool reaches: this one, plus more along the row as the tool is upgraded
function reach(p, tool) {
  const n = M.reachOf(S.tools[tool]);
  return W.plots.filter(q => Math.abs(q.z - p.z) < .3 && q.x >= p.x - .05 && q.x - p.x < n * 1.3).sort((a, b) => a.x - b.x).slice(0, n);
}
function tend(p) {
  const st = S.plots[p.i], day = M.dayOf(S.t);
  face(p.x, p.z);
  const soil = () => chips(p.x, p.z, '#6b4528', 6);
  if (st.s === 'grass') {
    const ps = reach(p, 'hoe').filter(q => S.plots[q.i].s === 'grass');
    if (!tire(M.TIRE.hoe)) return;
    return swing('i_hoe', 1, soil, () => { for (const q of ps) S.plots[q.i] = { s: 'tilled' }; dirty(); });
  }
  if (st.s === 'tilled') {
    const crop = ui.seed();
    if (!crop) return toast(`You have no seeds. Buy some at home, or look for old seeds among the weeds.`);
    if (!tire(M.TIRE.plant)) return;
    return swing('i_seedbag', 1, null, () => {
      if (!S.seeds[crop]) return;
      S.seeds[crop]--; if (!S.seeds[crop]) delete S.seeds[crop];
      S.plots[p.i] = { s: 'planted', crop, prog: 0, last: S.t, wet: -1 };
      M.updateQuest(S, crop === M.STARTER ? 'plant' : null);
      floatText(p.x, p.z, crop, M.CROPS[crop].name); dirty();
      if (crop !== M.STARTER && !M.wetDay(day)) toast(`Planted ${M.CROPS[crop].name.toLowerCase()}. Tap it again to water it, so it grows today.`);
    });
  }
  if (st.ripe) {
    const ps = reach(p, 'sickle').filter(q => S.plots[q.i].ripe);
    if (!tire(M.TIRE.harvest)) return;
    return swing('i_sickle', 1, soil, () => {
      for (const q of ps) { const c = S.plots[q.i].crop, n = M.CROPS[c].yield; M.add(S, c, n); M.updateQuest(S, c === M.STARTER ? 'harvest' : null); floatText(q.x, q.z, c, '+' + n); S.plots[q.i] = { s: 'tilled' }; }
      dirty();
    });
  }
  const c = M.CROPS[st.crop];
  if (ui.held()?.k === 'fertilizer' && S.store.fertilizer > 0) {          // fertiliser in hand: the crop jumps ahead by half an hour
    if (!tire(M.TIRE.fertilize)) return;
    return swing('i_fertilizer', 1, () => chips(p.x, p.z, '#c9a46a', 8), () => {
      if (!(S.store.fertilizer > 0)) return;
      S.store.fertilizer--; M.growPlot(S, st, S.t); st.prog = Math.min(c.grow, st.prog + 30 * M.MIN); if (st.prog >= c.grow) st.ripe = true;
      floatText(p.x, p.z, 'i_fertilizer', st.ripe ? 'Ripe!' : '+30 min'); dirty();
    });
  }
  const left = c.grow - st.prog;
  if (M.plotWatered(S, st, day)) return toast(`${c.name}: ${Math.round(st.prog / c.grow * 100)}% grown, ready in about ${M.fmtLeft(left)}. ${M.wetDay(day) ? 'The rain is watering it today.' : 'Watered for today.'}`);
  const ps = reach(p, 'can').filter(q => S.plots[q.i].s === 'planted' && !S.plots[q.i].ripe && !M.plotWatered(S, S.plots[q.i], day));
  if (!tire(M.TIRE.water)) return;
  swing('i_can', 1, () => chips(p.x, p.z, '#7fc3ef', 10), () => { for (const q of ps) { M.growPlot(S, S.plots[q.i], S.t); S.plots[q.i].wet = day; } dirty(); });
}

// ---------- input ----------
const keys = new Set(), touches = new Map(); let pinch0 = 0, zoom0 = 1, down = null;
addEventListener('keydown', e => { if (e.target?.closest?.('#ui')) return; keys.add(e.key.toLowerCase()); if (e.key.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());
cv.addEventListener('pointerdown', e => {
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = zoom; down = null; return; }
  down = [e.clientX, e.clientY];
});
cv.addEventListener('pointermove', e => {
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, [e.clientX, e.clientY]);
  if (touches.size === 2 && pinch0) { const [a, b] = [...touches.values()]; zoom = Math.min(1.8, Math.max(.6, zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0)); }
});
const lift = e => {
  touches.delete(e.pointerId); if (touches.size < 2) pinch0 = 0;
  if (down && e.type === 'pointerup' && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 14 && S) { ui?.close(); tap(e.clientX, e.clientY); }
  down = null;
};
cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift);
cv.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.min(1.8, Math.max(.6, zoom * (e.deltaY > 0 ? .9 : 1.1))); }, { passive: false });

// ---------- saving: on this device and in the player's Claude storage when available ----------
const BACKUP_KEY = M.SAVE_KEY + '-backup';
let expectedSave = null, lastSave = 0, saveQueued = false, changes = 0;
let cloud = null, cloudBusy = false, lastCloud = -Infinity, saveStatus = '';
const status = text => { saveStatus = text; ui?.saveStatus(text); };
function readSave(text) {
  try { return text && M.revive(text, W); } catch { return null; }
}
function localLoad() {
  try {
    expectedSave = localStorage.getItem(M.SAVE_KEY);
    const primary = readSave(expectedSave);
    if (primary) return primary;
    const backup = readSave(localStorage.getItem(BACKUP_KEY));
    if (backup) status('Loaded backup save');
    else if (expectedSave) status('Could not read the device save');
    return backup;
  } catch { status('Device save unavailable'); return null; }
}
function writeDevice(text, replace) {
  try {
    const current = localStorage.getItem(M.SAVE_KEY);
    if (!replace && current !== expectedSave) {
      status('Another tab saved. Reload to keep saving.');
      return false;
    }
    if (readSave(current)) localStorage.setItem(BACKUP_KEY, current);
    else if (current && !localStorage.getItem(M.SAVE_KEY + '-unreadable')) localStorage.setItem(M.SAVE_KEY + '-unreadable', current); // keep a save this version can't read instead of losing it
    localStorage.setItem(M.SAVE_KEY, text);
    expectedSave = text;
    status('');
  } catch { status('Device save failed. Export a copy.'); }
  // Cloud storage can still save if localStorage is blocked.
  return true;
}
const serialize = () => M.serialize({ ...S, player: [hero.x, hero.z] });
function save(force = false, replace = false) {
  if (!S) return;
  lastSave = performance.now();
  const state = S, text = serialize();
  const write = () => {
    if (state !== S || !writeDevice(text, replace)) return;
    if (cloud && !cloudBusy && (force || performance.now() - lastCloud > 20000)) {
      cloudBusy = true; lastCloud = performance.now();
      Promise.resolve().then(() => cloud.doc.set({ json: text, savedAt: Date.now() })).catch(() => {}).finally(() => { cloudBusy = false; });
    }
  };
  // The lock makes the read/check/backup/write sequence atomic across tabs.
  if (navigator.locks) return navigator.locks.request(M.SAVE_KEY, write).catch(() => status('Device save failed. Export a copy.'));
  write();
}
function dirty() {
  changes++;
  if (saveQueued) return;
  saveQueued = true;
  queueMicrotask(() => { saveQueued = false; save(); });
}
function start(saved) {
  if (!saved) resetLayout(W, L);
  S = saved || M.newGame(Date.now(), W);
  if (saved) {
    const away = Number.isFinite(saved.real) ? Math.max(0, Date.now() - saved.real) : 0;
    S.speed = 1;
    M.advance(S, S.t + away, W);
    S._news = [];
  }
  S.real = Date.now();
  folks.clear(); beasts.clear(); place = null; path = []; marker = null; sleepT = 0;
  Object.assign(hero, { job: null, anim: null, moving: false, vel: [0, 0] });
  ui?.placing(null);
  layoutWorld();
  const xy = S.player || L.spawn;
  [hero.x, hero.z] = walker.okAt(...xy) ? xy : walker.nearestFree(...xy) || L.spawn;
  first = true;
}
function exportSave() {
  const url = URL.createObjectURL(new Blob([serialize()], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'hamlet-life-save.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function importSave(file) {
  let saved;
  try { if (file.size <= 2 * 1024 * 1024) saved = readSave(await file.text()); } catch { /* show the same error for unreadable files */ }
  if (!saved) return toast('Choose a valid Hamlet Life save file.');
  if (!confirm('Replace this hamlet with the imported save? A device backup will be kept when storage is available.')) return;
  start(saved);
  ui.close(); ui.refresh();
  await save(true, true);
  toast(saveStatus ? 'Save loaded for this session.' : 'Your hamlet was imported.');
}

async function connectCloud() {
  try {
    if (!globalThis.claude?.use) return;
    const opening = S, initialChanges = changes;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const doc = db.doc(`data/users/${id}/save`);
    const snap = await doc.get();
    if (snap.metadata?.fromCache) return;
    if (snap.exists && S === opening && changes === initialChanges) {
      const d = snap.data(), remote = readSave(d?.json);
      const local = readSave(expectedSave);
      if (remote && (!local || (d.savedAt || 0) > (local.real || 0) + 5000)) {
        start(remote); ui.refresh(); toast('Your hamlet was loaded from your Claude account.');
      }
    }
    cloud = { doc };
    save(true);
  } catch { cloud = null; }
}

// ---------- game loop ----------
let now = 0, sinceSweep = 0;
function update(dt, elapsed) {
  // The simulation uses elapsed time. Only movement and animation cap their frame step.
  M.advance(S, S.t + elapsed * (S.speed || 1), W);
  if (S._news?.length) { for (const n of S._news) toast(n); S._news = []; dirty(); }
  if ((sinceSweep += dt) > 5) { sinceSweep = 0; sweepNodes(); }
  if (sleepT > 0) sleepT = Math.max(0, sleepT - dt);
  // the village grows: announce each new level and each shop that reopens
  const lv = M.levelOf(S), open = TOWN.filter(o => M.OPENS[o.id] && M.isOpen(S, o.id)).map(o => o.id);
  if (S.lvSeen === undefined) S.lvSeen = lv;
  if (!S.openSeen) S.openSeen = open;
  if (lv > S.lvSeen) { toast(`The village has grown to level ${lv}!`); S.lvSeen = lv; dirty(); }
  for (const id of open) if (!S.openSeen.includes(id)) { S.openSeen.push(id); toast(`The ${TOWN.find(o => o.id === id).name.toLowerCase()} across the river has reopened.`); dirty(); }
  const a = hero.anim;
  if (a) {
    const before = Math.floor(a.t / SWING + .45); a.t += dt; const after = Math.floor(a.t / SWING + .45);
    if (after > before && a.hit < a.n) { a.hit++; a.onHit?.(); }
    if (a.t >= SWING * a.n) { hero.anim = null; a.onDone?.(); }
  }
  let dx = 0, dz = 0;
  if (!a && !cv.inert) {
    if (keys.has('a') || keys.has('arrowleft')) dx--;
    if (keys.has('d') || keys.has('arrowright')) dx++;
    if (keys.has('w') || keys.has('arrowup')) dz--;
    if (keys.has('s') || keys.has('arrowdown')) dz++;
  }
  // smooth walking: speed eases in and out, the heading turns gradually, corners are rounded off
  let left = 0;
  if (dx || dz) { path = []; marker = null; hero.job = null; left = 9; }
  else if (path.length) {
    let [tx, tz] = path[0];
    const turnEarly = path.length > 1 ? .32 : .04;           // start bending toward the next point a little early
    if (Math.hypot(tx - hero.x, tz - hero.z) < turnEarly) { path.shift(); if (!path.length) marker = null; else [tx, tz] = path[0]; }
    if (path.length) {
      dx = tx - hero.x; dz = tz - hero.z;
      left = Math.hypot(dx, dz); for (let k = 1; k < path.length; k++) left += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
    }
  }
  const len = Math.hypot(dx, dz), v = hero.vel || (hero.vel = [0, 0]);
  const top = S.stamina < 10 ? SPEED * .7 : SPEED;                                    // worn out: he drags his feet
  const want = len > .001 ? Math.min(top, Math.max(.55, left * 3.2)) : 0;            // slow down for the last half metre
  const tvx = len > .001 ? dx / len * want : 0, tvz = len > .001 ? dz / len * want : 0;
  const ease = 1 - Math.exp(-dt * (want ? 11 : 16));
  v[0] += (tvx - v[0]) * ease; v[1] += (tvz - v[1]) * ease;
  let sp = Math.hypot(v[0], v[1]);
  if (path.length && !(dx || dz) && sp * dt > len && path.length === 1) { v[0] = dx / dt; v[1] = dz / dt; sp = len / dt; }   // land exactly on the spot
  hero.moving = false;
  if (sp > .03) {
    const [nx, nz] = walker.slide([hero.x, hero.z], [v[0] * dt, v[1] * dt]);
    const moved = Math.hypot(nx - hero.x, nz - hero.z);
    hero.x = nx; hero.z = nz;
    // face where he is going, with a little hysteresis so he doesn't flicker between two facings
    const nd = heroDir(v[0], v[1]);
    if (nd !== hero.dir && (hero.turnT = (hero.turnT || 0) + dt) > .06) { hero.dir = nd; hero.turnT = 0; } else if (nd === hero.dir) hero.turnT = 0;
    if (Math.abs(v[0]) > .05) hero.lastSide = Math.sign(v[0]);
    if (moved > sp * dt * .2) { hero.moving = sp > .25; hero.dist += moved; hero.frame = Math.floor(hero.dist / .24) % 4; }
    else if (path.length && moved < 1e-4) { if (!hero.job) unreachable(); path = []; marker = null; v[0] = v[1] = 0; } // stuck against something
  } else if (!len) { v[0] = v[1] = 0; }
  // arrived: do the job that the walk was for
  if (!path.length && hero.job && !hero.anim) {
    const j = hero.job; hero.job = null;
    if (Math.hypot(j.x - hero.x, j.z - hero.z) < 2.4) j.go();
    else unreachable();
  }
  updateFolk(dt); updateBeasts(dt);
  // camera follows the hero
  PX = scale();
  const [SX, SZ] = L.size, halfW = vw / 2 / PX, halfH = vh / 2 / (PX * K);
  const clamp = (v, lo, hi) => lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v));
  const fx = clamp(hero.x, -1 + halfW, SX + .5 - halfW), fz = clamp(hero.z - .6, -1.5 + halfH, SZ + 1.6 - halfH);
  const tx = fx * PX - vw / 2, ty = fz * PX * K - vh / 2;
  if (first) { camX = tx; camY = ty; first = false; } else { camX += (tx - camX) * Math.min(1, dt * 6); camY += (ty - camY) * Math.min(1, dt * 6); }
  if (performance.now() - lastSave > 15000) save();
}

// the bits of the game that the menus use
const G = {
  get S() { return S; }, get W() { return W; }, M, iconAt, dirty, save: () => save(true),
  reset() { start(null); save(true); ui.refresh(); },
  exportSave, importSave, guideQuest,
  get place() { return place; }, set place(v) { place = v; }, NEW_PLOT,
  get ui() { return ui; }, sleep, restoreIt, relayout: () => layoutWorld(), get layout() { return L; }, hero, tap, use, tappables: () => tappables, toScreen, nodes, walkTo, townsfolk, critters, goodIcon, get room() { return roomImg; }, pathTiles, get groundCanvas() { return ground?.c; }, SPR, goFish,
};
globalThis.__hamlet = G;

load().then(() => {
  start(localLoad());
  ui = makeUI(G);
  ui.saveStatus(saveStatus);
  document.getElementById('load').classList.add('gone');
  addEventListener('storage', e => {
    if (e.key === M.SAVE_KEY && e.newValue !== expectedSave) status('Another tab saved. Reload to keep saving.');
  });
  addEventListener('pagehide', () => save(true));
  document.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });
  setTimeout(connectCloud, 0);
  let last = performance.now();
  const loop = n => { const elapsed = Math.max(0, n - last), dt = Math.min(.05, elapsed / 1000); last = n; now = n / 1000; update(dt, elapsed); render(now, dt); ui.tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}).catch(e => { document.getElementById('err').textContent = 'The village could not load: ' + e.message; console.error(e); });
