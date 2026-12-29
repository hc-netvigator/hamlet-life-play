// Hamlet Life: the rules. Pure game state and real-time simulation, no drawing.
// Every timer runs on game time `S.t` (ms since 1970). At normal speed it is real time,
// so crops, animals and buildings keep growing while the game is closed.
export const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const SAVE_KEY = 'hamlet-life-save-v1';

// ---------- calendar: real Asian (northern-hemisphere) seasons ----------
export const SEASON_NAMES = { spring: 'Spring', summer: 'Summer', autumn: 'Autumn', winter: 'Winter' };
export const seasonOf = t => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][new Date(t).getMonth()];
export const dayOf = t => Math.floor((t - new Date(t).getTimezoneOffset() * MIN) / DAY);   // local calendar day number
export const dayStart = d => { const g = d * DAY; return g + new Date(g).getTimezoneOffset() * MIN; };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// Weather is fixed per day so it is the same on every device. Rain (snow in winter) waters every crop.
const WET_CHANCE = { spring: .3, summer: .35, autumn: .2, winter: .15 };
export const weatherOf = d => {
  const s = seasonOf(dayStart(d) + HOUR * 12);
  return hash(d * 3.17) < WET_CHANCE[s] ? (s === 'winter' ? 'snow' : 'rain') : (hash(d * 7.3) < .35 ? 'cloudy' : 'sunny');
};
export const wetDay = d => { const w = weatherOf(d); return w === 'rain' || w === 'snow'; };
// Hooks for later: festivals, weekly specials and seasonal events go here, keyed by month-day or season.
export const SEASON_EVENTS = {};

// ---------- crops: 3 per season, real growing times ----------
export const STARTER = 'starter_turnip';
export const CROPS = {
  [STARTER]: { name: 'Starter turnip', grow: 3 * MIN, yield: 2 },
  spinach:     { name: 'Spinach',      season: 'winter', grow: 30 * MIN,  yield: 3, seed: 6 },
  napa:        { name: 'Napa cabbage', season: 'winter', grow: 60 * MIN,  yield: 2, seed: 10 },
  daikon:      { name: 'Daikon',       season: 'winter', grow: 120 * MIN, yield: 2, seed: 16 },
  turnip:      { name: 'Turnip',       season: 'spring', grow: 30 * MIN,  yield: 3, seed: 6 },
  cabbage:     { name: 'Cabbage',      season: 'spring', grow: 60 * MIN,  yield: 2, seed: 10 },
  strawberry:  { name: 'Strawberry',   season: 'spring', grow: 120 * MIN, yield: 5, seed: 16 },
  cucumber:    { name: 'Cucumber',     season: 'summer', grow: 30 * MIN,  yield: 3, seed: 6 },
  corn:        { name: 'Corn',         season: 'summer', grow: 60 * MIN,  yield: 2, seed: 10 },
  watermelon:  { name: 'Watermelon',   season: 'summer', grow: 120 * MIN, yield: 1, seed: 16 },
  eggplant:    { name: 'Eggplant',     season: 'autumn', grow: 30 * MIN,  yield: 3, seed: 6 },
  sweetpotato: { name: 'Sweet potato', season: 'autumn', grow: 60 * MIN,  yield: 2, seed: 10 },
  pumpkin:     { name: 'Pumpkin',      season: 'autumn', grow: 120 * MIN, yield: 1, seed: 16 },
  // v4: two more for each season, sold only at the general store in town
  choysum:     { name: 'Choy sum',     season: 'winter', grow: 45 * MIN,  yield: 3, seed: 8,  shop: true },
  garlic:      { name: 'Garlic',       season: 'winter', grow: 90 * MIN,  yield: 4, seed: 14, shop: true },
  pea:         { name: 'Snow peas',    season: 'spring', grow: 45 * MIN,  yield: 4, seed: 8,  shop: true },
  carrot:      { name: 'Carrot',       season: 'spring', grow: 90 * MIN,  yield: 3, seed: 12, shop: true },
  chili:       { name: 'Chili',        season: 'summer', grow: 45 * MIN,  yield: 5, seed: 8,  shop: true },
  tomato:      { name: 'Tomato',       season: 'summer', grow: 90 * MIN,  yield: 4, seed: 14, shop: true },
  peanut:      { name: 'Peanut',       season: 'autumn', grow: 45 * MIN,  yield: 4, seed: 8,  shop: true },
  taro:        { name: 'Taro',         season: 'autumn', grow: 90 * MIN,  yield: 3, seed: 14, shop: true },
};
// food value (what a villager eats) and selling price of everything that goes in the store
export const GOODS = {
  [STARTER]: [1, 3],
  spinach: [1, 3], napa: [2, 7], daikon: [3, 12], turnip: [1, 3], cabbage: [2, 7], strawberry: [1, 5],
  cucumber: [1, 3], corn: [2, 7], watermelon: [6, 24], eggplant: [1, 3], sweetpotato: [2, 7], pumpkin: [6, 24],
  persimmon: [1, 3], egg: [1, 4], milk: [2, 8], wool: [0, 10], wood: [0, 2], stone: [0, 2],
  duck_egg: [1, 6], goat_milk: [2, 10], mushroom: [1, 8], buffalo_milk: [3, 14], honey: [1, 12],
  carp: [2, 6], catfish: [2, 8], shrimp: [1, 5], koi: [0, 30],
  choysum: [1, 4], garlic: [1, 6], pea: [1, 4], carrot: [1, 6], chili: [1, 3], tomato: [1, 6], peanut: [1, 4], taro: [2, 9],
  fertilizer: [0, 3],
};
// ---------- stamina: every job tires the hero; sleep or food brings it back ----------
export const STAMINA = 100, HOME_BONUS = 20, STAMINA_REGEN = 1 / (2 * MIN);   // points per ms of game time
export const maxStamina = S => STAMINA + (S.restored?.home ? HOME_BONUS : 0);
export const TIRE = { chop: 5, rock: 5, pile: 7, hoe: 3, plant: 1, water: 2, harvest: 2, grass: 2, fruit: 1, fish: 4, collect: 1, honey: 1, clear: 4, restore: 10, fertilize: 1, demolish: 6, fence: 1 };
// meals: bought in town shops or cooked on the clay stove. The hero eats them; villagers don't
export const MEALS = {
  bao:           { name: 'Steamed bun',     st: 20, price: 8,  shop: 'stall' },
  sesame_ball:   { name: 'Sesame balls',    st: 15, price: 6,  shop: 'stall' },
  egg_tart:      { name: 'Egg tart',        st: 25, price: 10, shop: 'store' },
  pineapple_bun: { name: 'Pineapple bun',   st: 22, price: 9,  shop: 'store' },
  zongzi:        { name: 'Zongzi',          st: 40, price: 18, shop: 'store' },
  tea:           { name: 'Herbal tea',      st: 15, price: 5,  shop: 'teahouse' },
  milk_tea:      { name: 'Milk tea',        st: 20, price: 8,  shop: 'teahouse' },
  congee:        { name: 'Congee',          st: 30, price: 12, shop: 'teahouse' },
  medicine:      { name: 'Herbal tonic',    st: 70, price: 30, shop: 'pavilion' },
  custard:       { name: 'Steamed egg custard', st: 35, cook: [['egg', 2], ['milk', 1]] },
  tomato_egg:    { name: 'Tomato and egg',  st: 35, cook: [['tomato', 1], ['egg', 1]] },
  stirfry:       { name: 'Vegetable stir-fry', st: 30, cook: [['veg', 2]] },
  sweet_soup:    { name: 'Sweet potato soup', st: 35, cook: [['sweetpotato', 2]] },
  fish_soup:     { name: 'Fish soup',       st: 45, cook: [['fish', 1], ['veg', 1]] },
};
for (const [k, m] of Object.entries(MEALS)) GOODS[k] = [0, Math.max(2, Math.round((m.price || m.st / 2) / 2))];
export const SHOP_ITEMS = { stall: ['fertilizer'] }, ITEM_PRICE = { fertilizer: 6 };
// eating what you grew or gathered gives a little stamina
export const RAW = { [STARTER]: 5, persimmon: 6, strawberry: 5, watermelon: 20, tomato: 5, carrot: 4, cucumber: 4, pea: 3, peanut: 3, honey: 8, milk: 6, goat_milk: 6, buffalo_milk: 8 };
export const VEG = ['spinach', 'napa', 'daikon', 'turnip', 'cabbage', 'cucumber', 'corn', 'eggplant', 'pumpkin', 'choysum', 'garlic', 'pea', 'carrot', 'chili', 'tomato', 'taro'];
export const eatValue = k => MEALS[k]?.st || RAW[k] || 0;
export function eat(S, k) {
  const v = eatValue(k), mx = maxStamina(S);
  if (!v || !(S.store[k] > 0) || S.stamina >= mx) return 0;
  S.store[k]--; const was = S.stamina; S.stamina = Math.min(mx, S.stamina + v); return S.stamina - was;
}
export function buyItem(S, k) {
  const price = MEALS[k]?.price || ITEM_PRICE[k]; if (!price || S.coins < price) return false;
  S.coins -= price; add(S, k, 1); return true;
}
// a recipe's needs, matched to what is in the store (veg and fish take any kind, plentiful ones first)
export function recipeUse(S, k) {
  const use = {};
  for (const [need, n] of MEALS[k].cook) {
    const pool = need === 'veg' ? VEG : need === 'fish' ? FISH : [need];
    let left = n;
    for (const g of pool.filter(g => (S.store[g] || 0) - (use[g] || 0) > 0).sort((a, b) => S.store[b] - S.store[a])) {
      const take = Math.min(left, S.store[g] - (use[g] || 0)); use[g] = (use[g] || 0) + take; left -= take; if (!left) break;
    }
    if (left) return null;
  }
  return use;
}
export function cook(S, k) { const use = recipeUse(S, k); if (!use) return false; for (const [g, n] of Object.entries(use)) S.store[g] -= n; add(S, k, 1); return true; }
// ---------- the abandoned village: what can be restored, and what that opens ----------
export const RESTORE = {
  home:    { name: 'Your home',       cost: { wood: 12, stone: 6 },  does: 'A snug home: your stamina goes up to 120, and you can furnish it.' },
  pen:     { name: 'Animal pen',      cost: { wood: 15, coins: 20 }, does: 'The coop and barn stand again. A hen moves in, and you can raise chickens, sheep and cows.' },
  granary: { name: 'Granary',         cost: { wood: 15, stone: 10 }, does: 'Food keeps safely again, so new families will move into the cottages.' },
  bridge:  { name: 'Bridges to town', cost: { wood: 20, stone: 12 }, does: 'Opens the way across the river to the old market town.' },
};
export const restoredAll = () => Object.fromEntries(Object.keys(RESTORE).map(k => [k, 1]));
export const levelOf = S => 1 + Object.keys(RESTORE).filter(k => S.restored?.[k]).length + Math.max(0, S.houses.filter(h => h.s === 'done').length - 1);
// town shops reopen one by one as the village grows
export const OPENS = { stall: 2, store: 3, teahouse: 3, workshop: 4, forge: 5, pavilion: 6, temple: 7 };
export const isOpen = (S, id) => !S.wild || !OPENS[id] || (!!S.restored?.bridge && levelOf(S) >= OPENS[id]);
export function restore(S, k) {
  const R = RESTORE[k]; if (!R || S.restored[k] || !pay(S, R.cost)) return false;
  S.restored[k] = S.t; if (S.razed) delete S.razed[k];
  if (k === 'pen' && !S.animals.some(a => a.kind === 'chicken')) S.animals.push({ id: S.nextId++, kind: 'chicken', born: S.t - 2 * HOUR, prodAt: S.t + 20 * MIN, has: false });
  if (k === 'home') S.stamina = Math.min(maxStamina(S), S.stamina + HOME_BONUS);
  return true;
}
const NAMES = { coins: 'Coins', fodder: 'Grass bundles', fertilizer: 'Fertiliser', persimmon: 'Persimmon', egg: 'Egg', milk: 'Milk', wool: 'Wool', wood: 'Wood', stone: 'Stone',
  duck_egg: 'Duck egg', goat_milk: 'Goat milk', mushroom: 'Mushroom', buffalo_milk: 'Buffalo milk', honey: 'Honey',
  carp: 'Carp', catfish: 'Catfish', shrimp: 'Shrimp', koi: 'Koi' };
export const goodName = k => CROPS[k]?.name || MEALS[k]?.name || NAMES[k] || k;
export const FISH = ['carp', 'catfish', 'shrimp', 'koi'];
// what bites where: [fish, chance]
export const CATCH = { river: [['carp', .45], ['catfish', .25], ['shrimp', .25], ['koi', .05]], pond: [['carp', .5], ['shrimp', .35], ['koi', .15]] };
export function catchOf(where, r = Math.random()) { for (const [k, p] of CATCH[where]) { if ((r -= p) < 0) return k; } return 'carp'; }
// the peddler pays double for one good each day, the same good on every device
const DEAL_GOODS = ['egg', 'milk', 'wool', 'persimmon', 'duck_egg', 'goat_milk', 'honey', 'carp', 'mushroom', 'buffalo_milk'];
export const dealOf = d => DEAL_GOODS[Math.floor(hash(d * 5.11) * DEAL_GOODS.length)];

// ---------- tools: upgrades make the work quicker ----------
export const TOOLS = {
  hoe:    { name: 'Hoe',          use: 'Tills soil',          lv: ['Tills 1 plot', 'Tills 3 plots in a row', 'Tills a whole row'] },
  can:    { name: 'Watering can', use: 'Waters crops',        lv: ['Waters 1 plot', 'Waters 3 plots in a row', 'Waters a whole row'] },
  axe:    { name: 'Axe',          use: 'Chops trees',         lv: ['3 swings a tree', '2 swings a tree', '1 swing a tree'] },
  hammer: { name: 'Hammer',       use: 'Breaks rocks',        lv: ['3 hits a rock', '2 hits a rock', '1 hit a rock'] },
  sickle: { name: 'Sickle',       use: 'Harvests and cuts grass', lv: ['Harvests 1 plot', 'Harvests 3 plots in a row', 'Harvests a whole row'] },
};
export const UPGRADE = [null, { wood: 15, stone: 15, coins: 80 }, { wood: 30, stone: 30, coins: 250 }];   // cost to reach level 2, level 3
export const reachOf = lv => [1, 3, 6][lv - 1];
export const hitsOf = lv => [3, 2, 1][lv - 1];

// ---------- animals ----------
export const ANIMALS = {
  chicken: { name: 'Chicken', baby: 'Chick', price: 30,  grow: 1 * HOUR, every: 1 * HOUR, gives: 'egg',  max: 4 },
  sheep:   { name: 'Sheep',   baby: 'Lamb',  price: 80,  grow: 2 * HOUR, every: 4 * HOUR, gives: 'wool', max: 2 },
  cow:     { name: 'Cow',     baby: 'Calf',  price: 120, grow: 3 * HOUR, every: 2 * HOUR, gives: 'milk', max: 2 },
  duck:    { name: 'Duck',    baby: 'Duckling', price: 40, grow: 1 * HOUR, every: 90 * MIN, gives: 'duck_egg', max: 4, area: 'pond', where: 'the town pond' },
  goat:    { name: 'Goat',    baby: 'Kid',   price: 100, grow: 2 * HOUR, every: 2 * HOUR, gives: 'goat_milk', max: 2, area: 'paddock', where: 'the town paddock' },
  pig:     { name: 'Pig',     baby: 'Piglet', price: 90, grow: 2 * HOUR, every: 3 * HOUR, gives: 'mushroom', max: 2, area: 'paddock', where: 'the town paddock', note: 'Snuffles up mushrooms' },
  buffalo: { name: 'Water buffalo', baby: 'Buffalo calf', price: 200, grow: 4 * HOUR, every: 3 * HOUR, gives: 'buffalo_milk', max: 1, area: 'paddock', where: 'the town paddock' },
};
// furniture for the hero's home, made at the workshop in town
export const FURNITURE = {
  rug_straw:     { name: 'Straw rug',      cost: { coins: 15 } },
  stool:         { name: 'Stool',          cost: { wood: 4 } },
  basket_lid:    { name: 'Lidded basket',  cost: { wood: 3 } },
  chair:         { name: 'Chair',          cost: { wood: 6 } },
  table_round:   { name: 'Round table',    cost: { wood: 8 } },
  tea_table:     { name: 'Tea table',      cost: { wood: 6, coins: 10 } },
  water_jar:     { name: 'Water jar',      cost: { stone: 6, coins: 10 } },
  lantern_stand: { name: 'Lantern',        cost: { wood: 4, coins: 15 } },
  shelf:         { name: 'Shelf',          cost: { wood: 10 } },
  desk:          { name: 'Writing desk',   cost: { wood: 10, coins: 10 } },
  bed:           { name: 'Bed',            cost: { wood: 12, coins: 30 } },
  stove:         { name: 'Clay stove',     cost: { stone: 12, coins: 20 } },
  wardrobe:      { name: 'Wardrobe',       cost: { wood: 14, coins: 20 } },
  screen:        { name: 'Folding screen', cost: { wood: 6, coins: 25 } },
  bonsai:        { name: 'Bonsai',         cost: { coins: 30 } },
  altar:         { name: 'Family altar',   cost: { wood: 8, stone: 6, coins: 30 } },
};
export function buyFurniture(S, k) {
  const f = FURNITURE[k]; S.furniture = S.furniture || {};
  if (!S.restored?.home) return false;
  if (!f || S.furniture[k] || !pay(S, f.cost)) return false;
  S.furniture[k] = S.t; return true;
}
export const cozy = S => Object.keys(S.furniture || {}).filter(k => FURNITURE[k]).length;

// ---------- hamlet: houses, villagers, jobs ----------
export const HOUSE_COST = { wood: 25, stone: 15 }, HOUSE_TIME = 1 * HOUR;
export const EAT = 2, WAGE = 2;          // food points a day: every villager eats, a hired one is also paid
export const JOBS = {
  none:   { name: 'Resting',     does: 'Not working' },
  wood:   { name: 'Woodcutter',  does: '+6 wood an hour',              rate: 6 },
  stone:  { name: 'Quarry hand', does: '+4 stone an hour',             rate: 4 },
  farm:   { name: 'Farmer',      does: 'Plants and replants tilled plots with in-season seeds from your bag, waters daily, and puts the harvest in storage' },
  forage: { name: 'Forager',     does: '+3 persimmons and +4 grass an hour', rate: 3 },
  herd:   { name: 'Herder',      does: 'Collects eggs, wool and milk' },
};
export const PEOPLE = [   // the elder is here from the start; the rest move in one by one
  { id: 'granny', name: 'Granny Mei', look: 'granny', elder: true },
  { id: 'keung', name: 'Ah Keung', look: 'carp' },
  { id: 'ling', name: 'Siu Ling', look: 'farmer' },
  { id: 'wah', name: 'Uncle Wah', look: 'uncle' },
];
export const NEWCOMER_DELAY = 10 * MIN;

export function newGame(now, world) {
  const S = {
    v: 1, t: now, real: Date.now(), speed: 1, created: now,
    coins: 120, wood: 0, stone: 0, store: { persimmon: 6 }, fodder: 8, seeds: { [seasonCrops(now)[0]]: 6 },
    stamina: STAMINA, restored: {}, wild: true, quest: 0, // v4: a new game starts in the abandoned village
    tools: { hoe: 1, can: 1, axe: 1, hammer: 1, sickle: 1 },
    nodes: {},               // id -> state of trees, rocks, fruit trees and grass tufts
    plots: world.plots.map(() => ({ s: 'grass' })),
    houses: world.houses.map((h, i) => ({ s: i === 0 ? 'done' : 'empty' })),
    villagers: [{ id: 'granny', house: 0, job: 'none', since: now, acc: 0 }],
    animals: [],
    nextId: 2, day: dayOf(now), hungry: false, fed: true, newcomerAt: 0, log: [], furniture: { bed: now }, sold: {},
  };
  return S;
}
// A missing quest field is an older save. Only a deliberately new hamlet starts the chain.
export function updateQuest(S, action) {
  const cleared = prefix => Object.keys(S.nodes).some(id => id.startsWith(prefix));
  if (S.quest === 0 && cleared('wl')) {
    S.quest = 1;
    note(S, 'Granny Mei: Good work! Clear a rubble pile for stone.');
  }
  if (S.quest === 1 && cleared('wr')) {
    S.quest = 2;
    S.seeds[STARTER] = 1;
    S.hand = 'seed:' + STARTER;
    S.wood += 7; S.stone += 2;
    note(S, 'Granny Mei gave you a starter turnip seed, 7 wood and 2 stone.');
  }
  if (S.quest === 2 && action === 'plant') S.quest = 3;
  if (S.quest === 3 && action === 'harvest') {
    S.quest = 4;
    S.coins += 12;
    note(S, 'Granny Mei gave you 12 coins for your first harvest.');
  }
  if (S.quest === 4 && S.restored.home) {
    S.quest = 5;
    note(S, 'Granny Mei: Your home is ready! The bridges will open the market stall across the river.');
  }
  if (S.quest === 5 && S.restored.bridge) {
    S.quest = 6;            // done: the goal line goes away once the market is reachable
    note(S, 'Granny Mei: The bridges are open. Take your harvest to the market stall across the river!');
  }
}
export const seasonCrops = (t, shop = true) => Object.keys(CROPS).filter(k => CROPS[k].season === seasonOf(t) && (shop || !CROPS[k].shop));

// ---------- helpers ----------
export const foodPoints = S => Object.entries(S.store).reduce((a, [k, n]) => a + (GOODS[k]?.[0] || 0) * n, 0);
export const dailyNeed = S => S.villagers.reduce((a, v) => a + EAT + (v.job !== 'none' ? WAGE : 0), 0);
export const adult = (a, t) => t - a.born >= ANIMALS[a.kind].grow;
export const ready = (S, a, t) => adult(a, t) && t >= a.prodAt && S.fed;
export const freeHouse = S => S.houses.findIndex((h, i) => h.s === 'done' && !S.villagers.some(v => v.house === i));
export const nextPerson = S => PEOPLE.find(p => !S.villagers.some(v => v.id === p.id));
export const add = (S, k, n) => { if (k === 'wood' || k === 'stone') S[k] = (S[k] || 0) + n; else S.store[k] = (S.store[k] || 0) + n; };
export const have = (S, k) => (k === 'wood' || k === 'stone') ? (S[k] || 0) : k === 'coins' ? S.coins : (S.store[k] || 0);
export const canPay = (S, cost) => Object.entries(cost).every(([k, n]) => have(S, k) >= n);
export function pay(S, cost) {
  if (!canPay(S, cost)) return false;
  for (const [k, n] of Object.entries(cost)) if (k === 'coins') S.coins -= n; else if (k === 'wood' || k === 'stone') S[k] -= n; else S.store[k] -= n;
  return true;
}
export const note = (S, text) => { S.log.unshift({ t: S.t, text }); S.log.length = Math.min(S.log.length, 30); S._news = (S._news || []).concat(text); };

// crop growth: a plot grows only during days when it was watered, rained on, or a farmer was on the job
export function plotWatered(S, p, d) { return p.crop === STARTER || p.wet === d || wetDay(d) || (S.farmerDays || {})[d]; }
export function growPlot(S, p, t) {
  if (p.s !== 'planted' || p.ripe) return;
  const c = CROPS[p.crop];
  let a = p.last;
  while (a < t && !p.ripe) {
    const d = dayOf(a), end = Math.min(t, dayStart(d + 1));
    if (plotWatered(S, p, d)) { p.prog += end - a; if (p.prog >= c.grow) { p.prog = c.grow; p.ripe = true; } }
    a = Math.max(end, a + 1);
  }
  p.last = t;
}
export const stageOf = p => p.ripe ? 4 : Math.min(3, Math.floor(p.prog / CROPS[p.crop].grow * 4));

export function plantCrop(S, i, crop, t = S.t) {
  if (S.plots[i].s !== 'tilled' || !(S.seeds[crop] > 0)) return false;
  if (--S.seeds[crop] === 0) delete S.seeds[crop];
  S.plots[i] = { s: 'planted', crop, prog: 0, last: t, wet: -1 };
  if (crop === STARTER) updateQuest(S, 'plant');
  return true;
}

export function harvestCrop(S, i) {
  const p = S.plots[i];
  if (p.s !== 'planted' || !p.ripe) return 0;
  const n = CROPS[p.crop].yield;
  add(S, p.crop, n);
  if (p.crop === STARTER) updateQuest(S, 'harvest');
  S.plots[i] = { s: 'tilled' };
  return n;
}

// The clock calls this for one calendar day at a time. Step at harvest times
// so offline catch-up replants in the same order as live play.
function farmPlots(S, from, until) {
  S.farmerDays = S.farmerDays || {};
  S.farmerDays[S.day] = 1;
  const season = seasonOf(from);
  const crops = Object.keys(S.seeds).filter(crop => CROPS[crop]?.season === season);
  let cropIndex = 0;
  for (let t = from; t < until;) {
    let next = until;
    for (let i = 0; i < S.plots.length; i++) {
      harvestCrop(S, i);
      while (cropIndex < crops.length && !S.seeds[crops[cropIndex]]) cropIndex++;
      if (cropIndex < crops.length) plantCrop(S, i, crops[cropIndex], t);
      const p = S.plots[i];
      if (p.s === 'planted') next = Math.min(next, t + Math.max(1, CROPS[p.crop].grow - p.prog));
    }
    for (let i = 0; i < S.plots.length; i++) {
      growPlot(S, S.plots[i], next);
      harvestCrop(S, i);
    }
    t = next;
  }
}

// ---------- the clock: advance the whole hamlet to game time t1 ----------
export function advance(S, t1, world) {
  while (S.t < t1) {
    const nb = dayStart(S.day + 1), t = Math.min(t1, nb);
    step(S, S.t, t, world);
    S.t = t;
    if (t >= nb) dayTick(S, S.day + 1);
  }
}
function step(S, t0, t1, world) {
  const dt = t1 - t0;
  // stamina slowly comes back on its own: 1 point every 2 minutes (sleep or food is faster)
  if (typeof S.stamina === 'number') { const mx = maxStamina(S); if (S.stamina < mx) S.stamina = Math.min(mx, S.stamina + dt * STAMINA_REGEN); }
  // houses finish building
  S.houses.forEach((h, i) => { if (h.s === 'building' && t1 >= h.doneAt) { h.s = 'done'; note(S, `A new cottage is finished.`); } });
  // villagers at work (they stop when the hamlet ran out of food)
  if (!S.hungry) for (const v of S.villagers) {
    const j = JOBS[v.job];
    if (j.rate) {
      v.acc = (v.acc || 0) + j.rate * dt / HOUR;
      const n = Math.floor(v.acc); v.acc -= n;
      if (n) { if (v.job === 'wood') add(S, 'wood', n); else if (v.job === 'stone') add(S, 'stone', n); else if (v.job === 'forage') { add(S, 'persimmon', n); S.fodder += Math.round(n * 4 / 3); } }
    }
  }
  const farmer = !S.hungry && S.villagers.some(v => v.job === 'farm'), herder = !S.hungry && S.villagers.some(v => v.job === 'herd');
  if (farmer) farmPlots(S, t0, t1);
  else for (const p of S.plots) growPlot(S, p, t1);
  if (herder) for (const a of S.animals) if (ready(S, a, t1)) { add(S, ANIMALS[a.kind].gives, 1); a.prodAt = t1 + ANIMALS[a.kind].every; }
  // a newcomer arrives when there is a free cottage and food to spare
  if (S.newcomerAt && t1 >= S.newcomerAt) {
    S.newcomerAt = 0;
    const h = freeHouse(S), p = nextPerson(S);
    if (h >= 0 && p) { S.villagers.push({ id: p.id, house: h, job: 'none', since: t1, acc: 0, arrived: t1 }); note(S, `${p.name} has moved into the new cottage. Tap them to give them a job.`); }
  }
  if (!S.newcomerAt && growthReady(S)) S.newcomerAt = t1 + NEWCOMER_DELAY;
}
// the rule for growth: a free finished cottage, and food for two days for everyone including the newcomer
export function growthReady(S) {
  return !!S.restored?.granary && freeHouse(S) >= 0 && !!nextPerson(S) && foodPoints(S) >= (dailyNeed(S) + EAT) * 2;
}
function dayTick(S, d) {
  S.day = d;
  // villagers eat and take their wage, cheapest food first
  let need = dailyNeed(S);
  const order = Object.keys(S.store).filter(k => GOODS[k]?.[0] > 0 && S.store[k] > 0).sort((a, b) => GOODS[a][1] / GOODS[a][0] - GOODS[b][1] / GOODS[b][0]);
  for (const k of order) { while (need > 0 && S.store[k] > 0) { S.store[k]--; need -= GOODS[k][0]; } }
  const was = S.hungry; S.hungry = need > 0;
  if (S.hungry) note(S, `The store ran out of food. Villagers are too hungry to work today.`);
  else if (was) note(S, `Everyone has eaten, and work starts again.`);
  // animals eat one bundle of grass each
  S.fed = S.fodder >= S.animals.length; S.fodder = Math.max(0, S.fodder - S.animals.length);
  if (!S.fed && S.animals.length) note(S, `The animals had too little grass today, so they won't give eggs, wool or milk. Cut grass with the sickle.`);
  const w = weatherOf(d);
  if (w === 'rain' || w === 'snow') note(S, `It's ${w === 'rain' ? 'raining' : 'snowing'} today, so the crops are watered.`);
  for (const k in S.farmerDays || {}) if (+k < d - 2) delete S.farmerDays[k];
}

// ---------- things the player does at home ----------
export function sell(S, k, n = 1) {
  n = Math.min(n, S.store[k] || (k === 'wood' || k === 'stone' ? S[k] : 0) || 0);
  if (n <= 0 || !GOODS[k]) return 0;
  if (k === 'wood' || k === 'stone') S[k] -= n; else S.store[k] -= n;
  S.coins += GOODS[k][1] * n; return n;
}
// selling in town: the peddler's deal of the day pays double, the fishwife pays half again for fish
export function sellAt(S, k, n, mult) {
  n = Math.min(n, S.store[k] || 0);
  if (n <= 0 || !GOODS[k]) return 0;
  S.store[k] -= n; const got = Math.round(GOODS[k][1] * mult) * n; S.coins += got; return got;
}
export function buySeeds(S, crop, n = 1, atStore = false) {
  const c = CROPS[crop]; if (!c || c.season !== seasonOf(S.t) || S.coins < c.seed * n || (c.shop && !atStore)) return false;
  S.coins -= c.seed * n; S.seeds[crop] = (S.seeds[crop] || 0) + n; return true;
}
export const canKeep = (S, kind) => ANIMALS[kind].area ? !!S.restored?.bridge : !!S.restored?.pen;
export const animalCount = (S, kind) => S.animals.filter(a => a.kind === kind).length;
export function buyAnimal(S, kind) {
  const A = ANIMALS[kind];
  if (!A || animalCount(S, kind) >= A.max || S.coins < A.price || !canKeep(S, kind)) return false;
  S.coins -= A.price;
  S.animals.push({ id: S.nextId++, kind, born: S.t, prodAt: S.t + A.grow + A.every, has: false });
  note(S, `A new ${A.baby.toLowerCase()} has joined ${A.where || 'the pen'}. It grows up in ${A.grow / HOUR} hour${A.grow > HOUR ? 's' : ''}.`);
  return true;
}
// ---------- taking things down, and putting them back ----------
// a building comes down for half its wood and stone back; it can be rebuilt for the full price
const half = c => Object.fromEntries(Object.entries(c).filter(([k]) => k !== 'coins').map(([k, n]) => [k, Math.floor(n / 2)]));
export const refundOf = k => k.startsWith('house') ? half(HOUSE_COST) : RESTORE[k] ? half(RESTORE[k].cost) : {};
export function whyNotDemolish(S, k) {
  if (k.startsWith('house')) {
    const i = +k.slice(5), h = S.houses[i];
    if (!h || h.s === 'empty') return 'There is nothing standing on that lot.';
    if (h.s === 'building') return 'That cottage is still being built.';
    const v = S.villagers.find(v => v.house === i);
    if (v) return `${person(v.id)?.name || 'Someone'} lives in that cottage, so it has to stay.`;
    return null;
  }
  if (!RESTORE[k] || k === 'bridge') return 'That can\'t be taken down.';
  if (!S.restored[k]) return 'It is already down.';
  return null;
}
export function demolish(S, k) {
  if (whyNotDemolish(S, k)) return false;
  for (const [g, n] of Object.entries(refundOf(k))) S[g] = (S[g] || 0) + n;
  if (k.startsWith('house')) S.houses[+k.slice(5)] = { s: 'empty' };
  else { S.restored[k] = 0; S.razed = S.razed || {}; S.razed[k] = S.t; }
  if (k === 'home') S.stamina = Math.min(S.stamina, maxStamina(S));
  return true;
}
// fences: any piece can come down (1 wood back) and go back up, and new pieces can go anywhere
export const FENCE_COST = { wood: 2 };
export function fenceDown(S, id) { S.down = S.down || {}; if (S.down[id]) return false; S.down[id] = 1; S.wood = (S.wood || 0) + 1; return true; }
export function fenceUp(S, id) { if (!S.down?.[id] || !pay(S, FENCE_COST)) return false; delete S.down[id]; return true; }
export function fenceNew(S, x, z, r) { if (!pay(S, FENCE_COST)) return false; S.fences = S.fences || []; S.fences.push([x, z, r]); return true; }
export function upgradeTool(S, tool) {
  const lv = S.tools[tool], cost = UPGRADE[lv];
  if (!cost || !pay(S, cost)) return false;
  S.tools[tool] = lv + 1; return true;
}
// the looks a cottage can have (sprite, name); the first two are the original cottages
export const HOUSE_STYLES = [
  ['cottage_a', 'Village cottage'], ['cottage_b', 'Garden cottage'], ['house_thatch', 'Thatched farmhouse'], ['house_stone', 'Stone cottage'],
  ['house_bamboo', 'Bamboo stilt house'], ['house_twostorey', 'Two-storey wooden house'], ['house_lingnan', 'Lingnan brick house'],
  ['house_round', 'Round earth house'], ['house_yard', 'Red-tile house with a yard'], ['house_white', 'Whitewashed house with a trellis'],
];
export const RESTYLE_COST = { wood: 5 };
export const houseStyle = (h, i) => (h && HOUSE_STYLES.some(([k]) => k === h.style)) ? h.style : i % 2 ? 'cottage_b' : 'cottage_a';
export function startHouse(S, i, style) {
  const h = S.houses[i]; if (!h || h.s !== 'empty' || !pay(S, HOUSE_COST)) return false;
  S.houses[i] = { s: 'building', startAt: S.t, doneAt: S.t + HOUSE_TIME, style: style || houseStyle(null, i) }; return true;
}
export function restyleHouse(S, i, style) {
  const h = S.houses[i]; if (!h || h.s === 'empty' || h.style === style || !HOUSE_STYLES.some(([k]) => k === style) || !pay(S, RESTYLE_COST)) return false;
  h.style = style; return true;
}
// paths: tiles of the starting layout can be taken up (off), and new 1 m tiles laid (add)
export const PATH_COST = { stone: 1 };
export function pathUp(S, key, added) {
  S.paths = S.paths || { off: {}, add: [] };
  if (added) S.paths.add = S.paths.add.filter(([x, z]) => x + ',' + z !== key); else S.paths.off[key] = 1;
  return true;
}
export function pathDown(S, x, z, base) {
  if (!pay(S, PATH_COST)) return false;
  S.paths = S.paths || { off: {}, add: [] };
  if (base) delete S.paths.off[x + ',' + z]; else S.paths.add.push([x, z]);
  return true;
}
export function hire(S, id, job) {
  const v = S.villagers.find(v => v.id === id); if (!v || !JOBS[job]) return false;
  v.job = job; v.since = S.t; v.acc = 0; if (job !== 'none') v.hired = true; return true;
}
export const person = id => PEOPLE.find(p => p.id === id);
export function fmtLeft(ms) {
  const m = Math.max(0, Math.ceil(ms / MIN));
  if (m < 1) return 'less than a minute';
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return h + (h === 1 ? ' hour' : ' hours') + (r ? ' ' + r + ' min' : '');
}

// ---------- save / load ----------
export function serialize(S) { const { _news, ...rest } = S; return JSON.stringify({ ...rest, real: Date.now() }); }
export function revive(json, world) {
  const S = JSON.parse(json);
  if (!S || S.v !== 1 || !Number.isFinite(S.t) || !Number.isInteger(S.day) || !(Math.abs(dayOf(S.t) - S.day) <= 2)) return null;
  const record = o => o && typeof o === 'object' && !Array.isArray(o);
  if (![S.store, S.seeds, S.tools, S.nodes].every(record) || !Array.isArray(S.log)) return null;
  if (!Array.isArray(S.plots) || !S.plots.every(p => p && ['grass', 'tilled', 'planted'].includes(p.s) &&
  (p.s !== 'planted' || (Object.hasOwn(CROPS, p.crop) && Number.isFinite(p.last) && Number.isFinite(p.prog))))) return null;
  if (!Array.isArray(S.houses) || !S.houses.every(h => h && ['done', 'empty', 'building'].includes(h.s))) return null;
  if (!Array.isArray(S.villagers) || !S.villagers.every(v => v && person(v.id) && Object.hasOwn(JOBS, v.job) && S.houses[v.house])) return null;
  if (!Array.isArray(S.animals) || !S.animals.every(a => a && Object.hasOwn(ANIMALS, a.kind))) return null;
  if (!Array.isArray(S.player) || S.player.length !== 2 || !S.player.every(Number.isFinite)) delete S.player;
  while (S.plots.length < world.plots.length) S.plots.push({ s: 'grass' });
  while (S.houses.length < world.houses.length) S.houses.push({ s: 'empty' });
  S.furniture = S.furniture || {};
  S.sold = S.sold || {};
  if (!S.restored) S.restored = restoredAll();       // games from before v4 started in a village that was already standing
  if (!S.furniture.bed) S.furniture.bed = S.t;      // everyone gets a bed to sleep in
  if (typeof S.stamina !== 'number') S.stamina = maxStamina(S);
  return S;
}
