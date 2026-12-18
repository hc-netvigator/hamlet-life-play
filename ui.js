// Hamlet Life: the HUD along the top, the seed pouch and tools at the bottom, and the menus.
// Everything is built with textContent, never HTML strings.

export function makeUI(G) {
  const { M } = G, S = () => G.S;
  const $ = (tag, cls, ...kids) => {
    const e = document.createElement(tag); if (cls) e.className = cls;
    for (const k of kids) if (k != null) e.append(k instanceof Node ? k : document.createTextNode(String(k)));
    return e;
  };
  const btn = (text, fn, cls = '') => { const b = $('button', 'btn ' + cls, text); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
  const icon = (name, size = 28) => {
    const c = document.createElement('canvas'), r = 2; c.width = c.height = size * r; c.className = 'ico'; c.style.width = c.style.height = size + 'px';
    G.iconAt(c.getContext('2d'), name, size * r / 2, size * r / 2, size * r * .92); return c;
  };
  const goodIcon = G.goodIcon;
  const plural = A => ({ Sheep: 'Sheep', 'Water buffalo': 'Water buffaloes' }[A.name] || A.name + 's');

  const root = $('div'); root.id = 'ui'; document.body.append(root);
  // top: the date and weather, then what's in store
  const top = $('div', 'top'), date = $('div', 'chip date'), res = $('div', 'res');
  const chip = (ic, title) => { const v = $('b'), c = $('div', 'chip', icon(ic, 24), v); c.title = title; return [c, v]; };
  const [cCoins, vCoins] = chip('i_coins', 'Coins'), [cWood, vWood] = chip('i_wood', 'Wood'), [cStone, vStone] = chip('i_stone', 'Stone');
  const [cFood, vFood] = chip('i_basket', 'Food in the store, and how much the hamlet eats each day'), [cFod, vFod] = chip('tuft', 'Grass bundles for the animals');
  res.append(cCoins, cWood, cStone, cFood, cFod);
  // stamina bar and village level
  const stFill = $('i'), stText = $('b'), stBar = $('span', 'stbar', stFill), stChip = $('div', 'chip stamina', icon('i_stamina', 24), stBar, stText);
  stChip.title = 'Stamina: every job uses some. It comes back slowly by itself (1 point every 2 minutes), or faster when you sleep or eat.';
  const lvChip = $('div', 'chip lv');
  res.prepend(stChip, lvChip);
  const menuBtn = btn('Hamlet', () => open('hamlet'), 'menu'), buildBtn = btn('Build', () => open('buildmode'), 'menu');
  top.append($('div', 'topline', date, menuBtn), res);
  // bottom: messages, the seed pouch and the tools
  const toasts = $('div', 'toasts'), bottom = $('div', 'bottom'), seedChip = $('button', 'chip seed'), tools = $('div', 'tools');
  seedChip.type = 'button'; seedChip.title = 'What you are holding. Tap to open your bag.';
  seedChip.addEventListener('click', e => { e.stopPropagation(); open('bag'); });
  const bagBtn = btn('Bag', () => open('bag'), 'bagbtn'); bagBtn.prepend(icon('i_bag', 26));
  const eatBtn = btn('Eat', () => eatHeld(), 'go eatbtn'); eatBtn.hidden = true;
  const handBox = $('div', 'hand', bagBtn, seedChip, eatBtn);
  const toolsBtn = btn('Tools', () => open('home', 'tools'), 'toolsbtn');
  for (const k of Object.keys(M.TOOLS)) {
    const b = $('button', 'tool', icon('i_' + k, 30), $('i')); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-label', M.TOOLS[k].name);
    b.addEventListener('click', e => { e.stopPropagation(); const T = M.TOOLS[k], lv = S().tools[k]; toast(`${T.name}, level ${lv}: ${T.use.toLowerCase()}. ${T.lv[lv - 1]}.${lv < 3 ? ' The blacksmith in town can upgrade it.' : ''}`); });
    tools.append(b);
  }
  // while something is being placed: what to do, and a way to stop
  const placeBar = $('div', 'placebar'); placeBar.hidden = true;
  const goal = $('div', 'goal');
  const goalText = $('span');
  const goToGoal = btn('Go', () => G.guideQuest(), 'go');
  goToGoal.setAttribute('aria-label', 'Walk toward the next goal');
  goal.append(goalText, goToGoal);
  const saved = $('div', 'save-status'); saved.hidden = true; saved.setAttribute('role', 'status');
  function saveStatus(text) { saved.textContent = text; saved.hidden = !text; }
  function placing(text, ...extra) {
    bottom.classList.toggle('editing', !!text);
    placeBar.hidden = !text;
    buildBtn.hidden = !!text;
    if (!text) { G.place = null; return; }
    placeBar.replaceChildren($('span', null, text), $('div', 'place-actions', ...extra, btn('Done', () => placing(null), 'go')));
  }
  bottom.append(saved, goal, $('div', 'bottom-main', handBox, tools, toolsBtn), $('div', 'buildbar', buildBtn, placeBar));
  const sheet = $('div', 'sheet'), sheetIn = $('div', 'sheet-in'), game = document.getElementById('game');
  sheetIn.setAttribute('role', 'dialog'); sheetIn.setAttribute('aria-modal', 'true');
  sheetIn.setAttribute('aria-labelledby', 'sheet-title'); sheetIn.tabIndex = -1;
  sheet.append(sheetIn); sheet.hidden = true;
  sheet.addEventListener('pointerdown', e => e.stopPropagation());
  const saveFile = $('input'); saveFile.type = 'file'; saveFile.accept = '.json,application/json'; saveFile.hidden = true;
  saveFile.addEventListener('change', () => { const file = saveFile.files[0]; saveFile.value = ''; if (file) G.importSave(file); });
  root.append(top, toasts, bottom, sheet, saveFile);
  new ResizeObserver(() => root.style.setProperty('--bottom-height', bottom.offsetHeight + 'px')).observe(bottom);

  // ---------- what the hero holds: picked from the bag ----------
  const seedKinds = () => Object.keys(S().seeds).filter(k => S().seeds[k] > 0);
  // held(): { t: 'seed' | 'food' | 'item' | 'tool', k } or null when the held thing has run out
  function held() {
    const h = S().hand; if (!h) return null;
    const [t, k] = h.split(':'), s = S();
    const ok = t === 'seed' ? s.seeds[k] > 0 : t === 'tool' ? !!M.TOOLS[k] : (s.store[k] || 0) > 0;
    return ok ? { t, k } : null;
  }
  function hold(t, k) { S().hand = t + ':' + k; G.dirty(); drawSeed(true); }
  // the seed that gets planted: the one in hand, or else the first in the bag
  function seed() { const h = held(); if (h?.t === 'seed') return h.k; return seedKinds()[0] || null; }
  const itemIcon = (t, k) => t === 'seed' ? k : t === 'tool' ? 'i_' + k : goodIcon(k);
  const itemName = (t, k) => t === 'seed' ? M.CROPS[k].name + ' seeds' : t === 'tool' ? M.TOOLS[k].name : M.goodName(k);
  const countOf = (t, k) => t === 'seed' ? S().seeds[k] || 0 : t === 'tool' ? 0 : M.have(S(), k);
  function eatHeld() { const h = held(); if (h) eatOne(h.k); }
  function eatOne(k) {
    const s = S(), mx = M.maxStamina(s);
    if (s.stamina >= mx) return toast(`You're full of energy already.`);
    const got = M.eat(s, k); if (!got) return;
    G.dirty(); toast(`You ate ${M.MEALS[k] ? 'the ' + M.goodName(k).toLowerCase() : 'a ' + M.goodName(k).toLowerCase()}: +${got} stamina.`); drawSeed(true); if (!sheet.hidden) render();
  }
  let seedShown = '';
  function drawSeed(force) {
    const h = held(), k = seed(), s = S();
    const key = h ? h.t + h.k + countOf(h.t, h.k) : k ? k + s.seeds[k] : 'none';
    if (key === seedShown && !force) return; seedShown = key;
    if (h && h.t !== 'seed') seedChip.replaceChildren(icon(itemIcon(h.t, h.k), 26), $('b', null, h.t === 'tool' ? itemName(h.t, h.k) : `${itemName(h.t, h.k)} ×${countOf(h.t, h.k)}`));
    else seedChip.replaceChildren(icon(k || 'i_seedbag', 26), $('b', null, k ? `${M.CROPS[k].name} ×${s.seeds[k]}` : 'No seeds'));
    eatBtn.hidden = !(h && M.eatValue(h.k) && h.t !== 'seed');
  }

  // ---------- messages ----------
  function toast(text) {
    const t = $('div', 'toast', text); toasts.append(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 4200); setTimeout(() => t.remove(), 4700);
  }

  // ---------- HUD numbers ----------
  let lastTick = -1e9;
  function tick() {
    const n = performance.now(); if (n - lastTick < 250) return; lastTick = n;
    const s = S(), day = M.dayOf(s.t), w = M.weatherOf(day);
    const d = new Date(s.t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
    date.textContent = `${d} · ${M.SEASON_NAMES[M.seasonOf(s.t)]} · ${{ sunny: 'Sunny', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow' }[w]}${s.speed > 1 ? ' · Test ×' + s.speed : ''}`;
    vCoins.textContent = s.coins; vWood.textContent = s.wood || 0; vStone.textContent = s.stone || 0;
    vFood.textContent = `${M.foodPoints(s)} (−${M.dailyNeed(s)}/day)`; cFood.classList.toggle('warn', M.foodPoints(s) < M.dailyNeed(s) * 2 || s.hungry);
    vFod.textContent = s.fodder; cFod.classList.toggle('warn', s.fodder < s.animals.length * 2);
    for (const b of tools.children) b.querySelector('i').textContent = 'Lv' + s.tools[b.dataset.k];
    const mx = M.maxStamina(s), st = Math.max(0, Math.round(s.stamina));
    stFill.style.width = Math.round(st / mx * 100) + '%'; stText.textContent = `${st}/${mx}`; stChip.classList.toggle('warn', st < 15);
    lvChip.textContent = `Village level ${M.levelOf(s)}`;
    drawSeed();
    const starter = s.plots.find(p => p.crop === M.STARTER);
    const goalMessage = [
      'Granny Mei: Clear the fallen log by the path.',
      'Granny Mei: Break a rubble pile for stone.',
      'Granny Mei: Till a plot, then plant her starter turnip.',
      starter?.ripe ? 'Granny Mei: Harvest your starter turnip.' : `Starter turnip ready in ${M.fmtLeft(M.CROPS[M.STARTER].grow - (starter?.prog || 0))}.`,
      `Repair your home · ${s.wood}/12 wood · ${s.stone}/6 stone`,
      s.restored.bridge ? 'The market stall is open across the river.' : 'Next: Restore the bridges to open the market stall.',
    ][s.quest];
    goal.hidden = !goalMessage;
    if (goalMessage && goalText.textContent !== goalMessage) goalText.textContent = goalMessage;
    if (!sheet.hidden && !dragging && panel !== 'inside' && n - lastPanel > 2000 && n - lastPress > 800) render();
  }

  // ---------- menus ----------
  let panel = null, arg = null, tab = 'store', lastPanel = 0, lastPress = 0, resetArm = 0, opener = null;
  const modal = active => { for (const el of [top, bottom, game]) el.inert = active; };
  const focusable = () => [...sheetIn.querySelectorAll('button:not([disabled])')];
  sheet.addEventListener('pointerdown', () => { lastPress = performance.now(); }, true);
  sheet.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key !== 'Tab') return;
    const buttons = focusable(), index = buttons.indexOf(document.activeElement);
    if (index < 0 || (e.shiftKey ? index === 0 : index === buttons.length - 1)) {
      e.preventDefault();
      (buttons[e.shiftKey ? buttons.length - 1 : 0] || sheetIn).focus();
    }
  });
  function open(p, a) {
    if (sheet.hidden) opener = document.activeElement;
    if (G.place) placing(null);
    panel = p; arg = a; if (p === 'home') tab = a || 'store';
    sheet.hidden = false; sheet.classList.toggle('full', p === 'inside');
    modal(true); render();
    (focusable()[0] || sheetIn).focus({ preventScroll: true });
  }
  // the shared lists: goods to sell (at a price multiplier), seeds in season, tool upgrades
  const sellRows = (keys, mult = 1, label = 'sells for') => keys.map(k => {
    const [food, price] = M.GOODS[k], n = M.have(S(), k), p = Math.round(price * mult);
    const sale = m => mult === 1 ? M.sell(S(), k, m) : M.sellAt(S(), k, m, mult);
    return row(goodIcon(k), `${M.goodName(k)} ×${n}`, `${food ? food + ' food each · ' : 'Not food · '}${label} ${p} coins`, btn('Sell 1', () => after(sale(1))), n > 1 ? btn('Sell all', () => after(sale(n))) : null);
  });
  const seedRows = () => M.seasonCrops(S().t).map(k => {
    const c = M.CROPS[k], s = S();
    return row(k, `${c.name}${s.seeds[k] ? ` (you have ${s.seeds[k]})` : ''}`, `Grows in ${M.fmtLeft(c.grow)} · gives ${c.yield} · ${c.seed} coins a bag`,
      btn('Buy 1', () => after(M.buySeeds(s, k, 1) || toast('Not enough coins.'))), btn('Buy 5', () => after(M.buySeeds(s, k, 5) || toast('Not enough coins.'))));
  });
  const toolRows = () => Object.entries(M.TOOLS).map(([k, T]) => {
    const s = S(), lv = s.tools[k], next = M.UPGRADE[lv];
    return row('i_' + k, `${T.name} · level ${lv}`, `${T.use}. Now: ${T.lv[lv - 1].toLowerCase()}.${next ? ` Next: ${T.lv[lv].toLowerCase()}.` : ' Fully upgraded.'}`,
      next ? btn(`Upgrade: ${cost(next)}`, () => after(M.upgradeTool(s, k) || toast(`You need ${cost(next)}.`)), M.canPay(s, next) ? 'go' : 'dim') : null);
  });
  // food and items for sale in a town shop
  const buyRows = keys => keys.map(k => {
    const s = S(), Ml = M.MEALS[k], price = Ml?.price || M.ITEM_PRICE[k], n = M.have(s, k);
    const sub = Ml ? `+${Ml.st} stamina · ${price} coins` : k === 'fertilizer' ? `Hold it and tap a growing crop: it grows half an hour at once · ${price} coins` : `${price} coins`;
    return row(goodIcon(k), `${M.goodName(k)}${n ? ` (you have ${n})` : ''}`, sub,
      btn('Buy', () => { if (M.buyItem(s, k)) { if (!S().hand) hold(k === 'fertilizer' ? 'item' : 'food', k); after(true); } else toast('Not enough coins.'); }, s.coins >= price ? 'go' : 'dim'),
      Ml && n ? btn('Eat', () => eatOne(k)) : null);
  });
  const shopSeedRows = () => M.seasonCrops(S().t).map(k => {
    const c = M.CROPS[k], s = S();
    return row(k, `${c.name}${s.seeds[k] ? ` (you have ${s.seeds[k]})` : ''}`, `Grows in ${M.fmtLeft(c.grow)} · gives ${c.yield} · ${c.seed} coins a bag${c.shop ? ' · only sold here' : ''}`,
      btn('Buy 1', () => after(M.buySeeds(s, k, 1, true) || toast('Not enough coins.'))), btn('Buy 5', () => after(M.buySeeds(s, k, 5, true) || toast('Not enough coins.'))));
  });
  const recipeText = k => M.MEALS[k].cook.map(([g, n]) => `${n} ${g === 'veg' ? (n > 1 ? 'vegetables' : 'vegetable') : g === 'fish' ? 'fish' : M.goodName(g).toLowerCase() + (n > 1 && !/s$/.test(g) ? (/o$/.test(M.goodName(g)) ? 'es' : 's') : '')}`).join(' and ');
  const cookRows = () => Object.keys(M.MEALS).filter(k => M.MEALS[k].cook).map(k => {
    const s = S(), ok = !!M.recipeUse(s, k), n = M.have(s, k);
    return row(goodIcon(k), `${M.goodName(k)}${n ? ` (you have ${n})` : ''}`, `+${M.MEALS[k].st} stamina · needs ${recipeText(k)}`,
      btn('Cook', () => { if (M.cook(s, k)) { toast(`You cooked ${M.goodName(k).toLowerCase()}.`); after(true); } else toast(`You need ${recipeText(k)}.`); }, ok ? 'go' : 'dim'),
      n ? btn('Eat', () => eatOne(k)) : null);
  });
  // the bag: tiles you tap to hold something
  const tile = (ic, label, n, on, fn) => { const b = $('button', 'tile' + (on ? ' on' : ''), icon(ic, 44), n != null ? $('i', null, n) : null, $('span', null, label)); b.type = 'button'; b.addEventListener('click', e => { e.stopPropagation(); fn(); }); return b; };
  function bagBody(s) {
    const out = [], h = held();
    if (h) {
      const k = h.k, ev = M.eatValue(k);
      const what = h.t === 'seed' ? `Tap a tilled plot to plant it. ${M.CROPS[k].name} grows in ${M.fmtLeft(M.CROPS[k].grow)}${k === M.STARTER ? ' without watering' : ' in ' + M.SEASON_NAMES[M.CROPS[k].season].toLowerCase()}.`
        : k === 'fertilizer' ? 'Tap a growing crop to feed it: it jumps half an hour ahead.'
        : ev ? `Eat it for +${ev} stamina.` : '';
      out.push($('div', 'heldrow', row(itemIcon(h.t, k), `Holding: ${itemName(h.t, k)}${h.t === 'tool' ? '' : ' ×' + countOf(h.t, k)}`, what,
        ev && h.t !== 'seed' ? btn(`Eat +${ev}`, () => eatOne(k), 'go') : null, btn('Put away', () => { S().hand = null; G.dirty(); drawSeed(true); render(); }))));
    } else out.push($('p', 'note', 'Tap something to hold it. Seeds get planted, food gets eaten, and fertiliser feeds a growing crop. Your tools stay on your belt (bottom right) and come out by themselves.'));
    const grid = (title, tiles, empty) => { out.push($('h3', null, title)); out.push(tiles.length ? $('div', 'grid', ...tiles) : $('p', 'note', empty)); };
    const isH = (t, k) => h?.t === t && h.k === k;
    grid('Seeds', seedKinds().map(k => tile(k, M.CROPS[k].name, s.seeds[k], isH('seed', k), () => { hold('seed', k); toast(`Holding ${M.CROPS[k].name.toLowerCase()} seeds. Tap a tilled plot to plant.`); render(); })), 'No seeds. Granny Mei has some at home, and the town store sells more.');
    const food = Object.keys(s.store).filter(k => s.store[k] > 0 && M.eatValue(k)).sort((a, b) => M.eatValue(b) - M.eatValue(a));
    grid('Food', food.map(k => tile(goodIcon(k), `${M.goodName(k)} +${M.eatValue(k)}`, s.store[k], isH('food', k), () => { hold('food', k); render(); })), 'Nothing to eat. Pick fruit, cook at the stove or buy food in town.');
    const items = Object.keys(M.ITEM_PRICE).filter(k => s.store[k] > 0);
    grid('Items', items.map(k => tile(goodIcon(k), M.goodName(k), s.store[k], isH('item', k), () => { hold('item', k); render(); })), 'No items yet. The market stall sells fertiliser.');
    const goods = [['wood', s.wood || 0], ['stone', s.stone || 0], ['fodder', s.fodder || 0], ...Object.keys(s.store).filter(k => s.store[k] > 0 && !M.eatValue(k) && !M.ITEM_PRICE[k]).map(k => [k, s.store[k]])].filter(([, n]) => n > 0);
    grid('Gathered', goods.map(([k, n]) => tile(goodIcon(k), M.goodName(k), n, false, () => toast(`${M.goodName(k)}: ${n}.${M.GOODS[k] ? ` Sells for ${M.GOODS[k][1]} coins each in town.` : ''}`))), 'Nothing gathered yet.');
    return out;
  }
  // the hero's room: the ChatGPT backdrop with the furniture they own, each in its own spot
  const SPOT = {   // x, y of the feet as a share of the picture, and height (h) or width (w) in metres
    rug_straw: [.50, .83, 'w', 1.6], wardrobe: [.13, .57, 'h', 1.9], shelf: [.31, .53, 'h', 1.8], lantern_stand: [.41, .55, 'h', 1.4],
    altar: [.52, .52, 'h', .8], bonsai: [.64, .53, 'h', .6], desk: [.77, .56, 'w', 1.1], screen: [.92, .66, 'w', 1.5],
    bed: [.19, .86, 'w', 1.2], table_round: [.52, .80, 'w', 1.0], stool: [.41, .82, 'h', .45], chair: [.63, .80, 'h', .95],
    stove: [.89, .90, 'w', 1.1], water_jar: [.75, .94, 'h', .7], tea_table: [.56, .98, 'w', .8], basket_lid: [.39, .97, 'h', .45],
  };
  // where each owned piece stands: saved spot, or its usual spot. Older saves stored only the time it was made
  const posOf = k => { const v = S().furniture[k]; return v && typeof v === 'object' && v.x !== undefined ? [v.x, v.y] : SPOT[k] ? [SPOT[k][0], SPOT[k][1]] : [.5, .8]; };
  const placed = k => { const v = S().furniture[k]; return v && !(typeof v === 'object' && v.away); };
  const FLAT = { rug_straw: 1, rug_round: 1 };
  let dragging = null;
  function roomCanvas(live) {
    const c = document.createElement('canvas'), W = 1536, H = 1024; c.width = W; c.height = H; c.className = 'room' + (live ? ' live' : '');
    const g = c.getContext('2d'), m = W / 6.4, boxes = [];   // 6.4 m across: a roomier home
    const draw = () => {
      boxes.length = 0;
      if (G.room) g.drawImage(G.room, 0, 0, W, H);
      else { g.fillStyle = '#f1dfbd'; g.fillRect(0, 0, W, H * .5); g.fillStyle = '#c58a4e'; g.fillRect(0, H * .5, W, H * .5); }
      const keys = Object.keys(S().furniture || {}).filter(k => M.FURNITURE[k] && placed(k)).sort((a, b) => (FLAT[b] ? 1 : 0) - (FLAT[a] ? 1 : 0) || posOf(a)[1] - posOf(b)[1]);
      for (const k of keys) {
        const sp = G.SPR[M.FURNITURE[k].s || k]; if (!sp) continue;
        const F = M.FURNITURE[k], [fx, fy] = posOf(k), depth = .72 + .4 * Math.max(0, (fy - .45) / .55);
        const [ax, ay, aw, ah, bx, by] = sp.m, sz = F.w ? ['w', F.w] : F.h ? ['h', F.h] : SPOT[k] ? [SPOT[k][2], SPOT[k][3]] : ['h', .8], sc = (sz[0] === 'w' ? sz[1] * m / aw : sz[1] * m / ah) * depth;
        if (!FLAT[k] && !F.wall) { g.fillStyle = 'rgba(60,30,10,.18)'; g.beginPath(); g.ellipse(fx * W, fy * H, aw * sc * .45, aw * sc * .08, 0, 0, 7); g.fill(); }
        g.drawImage(sp.img, ax, ay, aw, ah, fx * W - bx * sc, fy * H - by * sc, aw * sc, ah * sc);
        if (dragging?.k === k) { g.strokeStyle = '#f5b631'; g.lineWidth = 4; g.setLineDash([10, 6]); g.strokeRect(fx * W - bx * sc, fy * H - by * sc, aw * sc, ah * sc); g.setLineDash([]); }
        boxes.push([k, fx * W - bx * sc, fy * H - by * sc, fx * W + (aw - bx) * sc, fy * H + (ah - by) * sc]);
      }
    };
    draw();
    if (live) {
      // drag a piece to move it around the room
      const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
      c.addEventListener('pointerdown', e => {
        const [u, v] = at(e);
        for (let i = boxes.length - 1; i >= 0; i--) { const [k, x0, y0, x1, y1] = boxes[i]; if (u * W >= x0 && u * W <= x1 && v * H >= y0 && v * H <= y1) { const [fx, fy] = posOf(k); dragging = { k, du: fx - u, dv: fy - v }; c.setPointerCapture?.(e.pointerId); draw(); e.preventDefault(); return; } }
      });
      c.addEventListener('pointermove', e => {
        if (!dragging) return;
        const [u, v] = at(e), F = M.FURNITURE[dragging.k];
        const x = Math.min(.97, Math.max(.03, u + dragging.du)), y = Math.min(.99, Math.max(F.wall ? .12 : .5, Math.min(F.wall ? .48 : .99, v + dragging.dv)));
        S().furniture[dragging.k] = { x: +x.toFixed(3), y: +y.toFixed(3) }; draw();
      });
      const up = () => { if (dragging) { dragging = null; G.dirty(); draw(); } };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    }
    return c;
  }
  // what each townsperson says and offers
  const TALK = {
    peddler: () => { const k = M.dealOf(M.dayOf(S().t)); return [`"Hot buns, sesame balls and good fertiliser! And today I'm buying ${M.goodName(k).toLowerCase()} at double the usual price."`, [$('h3', null, 'Buy'), ...buyRows(['bao', 'sesame_ball', 'fertilizer']), $('h3', null, "Today's deal"), ...sellRows([k], 2, 'Old Fong pays')]]; },
    fishwife: () => { const f = M.FISH.filter(k => M.have(S(), k) > 0); return [`"Tap the river or the pond to fish. I pay half as much again for fresh fish. Koi are rare, and worth a lot."`, f.length ? sellRows(f, 1.5, 'Auntie Ho pays') : [$('p', 'note', 'You have no fish to sell yet.')]]; },
    smith: () => [`"Bring me wood, stone and coins and I'll make your tools work faster."`, toolRows()],
    cloth: () => { const g = Object.keys(M.GOODS).filter(k => M.have(S(), k) > 0 && !M.MEALS[k]); return [`"Every seed for this season, cakes from the bakery, and I'll buy anything you've gathered."`, [$('h3', null, 'Seeds'), ...shopSeedRows(), $('h3', null, 'Bakery'), ...buyRows(['egg_tart', 'pineapple_bun', 'zongzi']), $('h3', null, 'Sell'), ...(g.length ? sellRows(g) : [$('p', 'note', 'Nothing to sell yet.')])]]; },
    teaaunt: () => [`"Sit down, have some tea, it'll put the strength back in your legs. Here's what everyone is talking about."`, [...buyRows(['tea', 'milk_tea', 'congee']), $('h3', null, 'News'), ...(S().log.length ? S().log.slice(0, 6) : [{ text: 'All is quiet in the hamlet today.' }]).map(l => $('div', 'mini', l.text))]],
    doctor: () => { const s = S(), fp = M.foodPoints(s), need = M.dailyNeed(s); return [`"Worn out? My herbal tonic puts the spring back in your step. ${s.hungry ? 'And your people are hungry today. Fill the store!' : `Your store has food for about ${Math.floor(fp / Math.max(1, need))} day${Math.floor(fp / Math.max(1, need)) === 1 ? '' : 's'}.`}"`, buyRows(['medicine'])]; },
    elder: () => { const s = S(), se = M.seasonOf(s.t), d = M.dayOf(s.t); return [`"It is ${M.SEASON_NAMES[se].toLowerCase()} now, and the weather today is ${M.weatherOf(d)}. ${{ winter: 'Snow lies on the trees. Spinach, napa, choy sum and garlic grow now.', spring: 'The blossom is out. Plant turnips, cabbage, strawberries, snow peas and carrots.', summer: 'Long hot days. Cucumbers, corn, watermelons, chilies and tomatoes love it.', autumn: 'The maples turn red. Time for eggplant, sweet potato, pumpkin, peanuts and taro.' }[se]} You brought this town back to life, young one."`, []]; },
    girl: () => [`"The ducks love the pond! You can buy ducklings, goats, pigs and a water buffalo at home. Your cat and dog like to be patted too."`, []],
  };
  function close() {
    if (sheet.hidden) return;
    panel = null; sheet.hidden = true; sheet.classList.remove('full'); modal(false);
    if (opener && opener !== document.body && opener.getClientRects().length) opener.focus({ preventScroll: true });
    else game.focus({ preventScroll: true });
    opener = null;
  }
  const after = ok => { G.dirty(); render(); return ok; };
  function head(title, sub) {
    const titleEl = $('h2', null, title); titleEl.id = 'sheet-title';
    const h = $('div', 'head', $('div', null, titleEl, sub ? $('p', 'sub', sub) : null), btn('Close', close, 'x'));
    return h;
  }
  const row = (ic, title, sub, ...right) => $('div', 'row', ic ? icon(ic, 40) : null, $('div', 'grow', $('b', null, title), sub ? $('small', null, sub) : null), ...right);
  const cost = c => Object.entries(c).map(([k, n]) => `${n} ${k}`).join(', ');
  function render() {
    lastPanel = performance.now();
    const s = S(); if (!panel) return;
    const body = [];
    if (panel === 'home') {
      body.push(head('Home', 'Your store, seeds, tools and animals'));
      const tabs = $('div', 'tabs');
      for (const [k, t] of [['store', 'Store'], ['seeds', 'Seeds'], ['tools', 'Tools'], ['animals', 'Animals'], ['room', 'Room']]) { const b = btn(t, () => { tab = k; render(); }, tab === k ? 'on' : ''); tabs.append(b); }
      body.push(tabs);
      if (tab === 'store') {
        const need = M.dailyNeed(s), fp = M.foodPoints(s);
        body.push($('p', 'note' + (fp < need * 2 ? ' bad' : ''), `Food in store: ${fp} points. The hamlet eats ${need} a day (2 for each villager, plus 2 more for each one with a job). ${s.hungry ? 'The store ran out today, so nobody can work.' : fp >= need ? `That's enough for ${Math.floor(fp / Math.max(1, need))} day${Math.floor(fp / need) === 1 ? '' : 's'}.` : 'That is not enough for tomorrow.'}`));
        const goods = Object.keys(M.GOODS).filter(k => M.have(s, k) > 0);
        if (!goods.length) body.push($('p', 'note', 'The store is empty. Pick persimmons, harvest crops and collect eggs to fill it.'));
        body.push(...sellRows(goods));
      } else if (tab === 'seeds') {
        const season = M.seasonOf(s.t);
        body.push($('p', 'note', `Granny Mei's seed box: the old seeds for ${M.SEASON_NAMES[season].toLowerCase()}. One bag plants one plot. Crops only grow on days they're watered or it rains. ${M.isOpen(s, 'store') ? 'The general store in town sells more kinds.' : 'More kinds will be sold in town once its general store reopens.'}`));
        for (const k of M.seasonCrops(s.t, false)) {
          const c = M.CROPS[k];
          body.push(row(k, `${c.name}${s.seeds[k] ? ` (you have ${s.seeds[k]})` : ''}`, `Grows in ${M.fmtLeft(c.grow)} · gives ${c.yield} · ${c.seed} coins a bag`,
            btn('Buy 1', () => after(M.buySeeds(s, k, 1) || toast('Not enough coins.'))), btn('Buy 5', () => after(M.buySeeds(s, k, 5) || toast('Not enough coins.')))));
        }
      } else if (tab === 'tools') {
        body.push($('p', 'note', `Each job takes its own tool, and the right one comes out by itself when you tap something. ${M.isOpen(s, 'forge') ? 'The blacksmith in town upgrades them.' : 'Once the forge in town reopens, the blacksmith can upgrade them.'}`));
        for (const [k, T] of Object.entries(M.TOOLS)) body.push(row('i_' + k, `${T.name} · level ${s.tools[k]}`, `${T.use}. Now: ${T.lv[s.tools[k] - 1].toLowerCase()}.`));
      } else if (tab === 'animals') {
        body.push($('p', 'note' + (s.fodder < s.animals.length ? ' bad' : ''), `Grass for the animals: ${s.fodder} bundles. Each animal eats one a day, and only fed animals give eggs, wool or milk. Cut grass tufts with the sickle.`));
        for (const [k, A] of Object.entries(M.ANIMALS)) {
          const n = M.animalCount(s, k);
          body.push(row(k + '_stand', `${plural(A)}: ${n} of ${A.max}`, `${A.where ? 'Lives at ' + A.where + '. ' : ''}${A.note ? A.note + '. ' : ''}Grows up in ${M.fmtLeft(A.grow)}, then gives ${M.goodName(A.gives).toLowerCase()} every ${M.fmtLeft(A.every)}`,
            !M.canKeep(s, k) ? $('small', 'full', A.area ? 'Restore the bridges first' : 'Restore the pen first')
              : n < A.max ? btn(`Buy a ${A.baby.toLowerCase()}: ${A.price} coins`, () => after(M.buyAnimal(s, k) || toast('Not enough coins.')), s.coins >= A.price ? 'go' : 'dim') : $('small', 'full', 'Full')));
        }
        for (const a of s.animals) {
          const A = M.ANIMALS[a.kind], st = !M.adult(a, s.t) ? `${A.baby}, grows up in ${M.fmtLeft(a.born + A.grow - s.t)}` : M.ready(s, a, s.t) ? `Has ${M.goodName(A.gives).toLowerCase()} ready. Tap it ${A.where ? 'at ' + A.where : 'in the pen'}.` : !s.fed ? 'Hungry today, so it gives nothing' : `Next ${M.goodName(A.gives).toLowerCase()} in ${M.fmtLeft(a.prodAt - s.t)}`;
          body.push($('div', 'mini', `${A.name} ${a.id}: ${st}`));
        }
      } else if (tab === 'room') {
        const n = M.cozy(s), all = Object.keys(M.FURNITURE).length;
        body.push($('p', 'note', n ? `Your home has ${n} of ${all} pieces of furniture. Have more made at the workshop in town, across the river.` : 'Your room is bare. The workshop in town, across the river, makes furniture from wood, stone and coins.'));
        body.push(roomCanvas());
        if (M.isOpen(s, 'workshop')) body.push(btn('Go to the workshop', () => {
          close(); G.walkTo(26.6, 17.35, { go: () => { if (M.isOpen(S(), 'workshop')) open('workshop'); } });
        }, 'go'));
        else body.push($('p', 'note', 'The workshop opens at village level 4 after the bridges are restored.'));
      }
    } else if (panel === 'npc') {
      const f = G.townsfolk.find(f => f.id === arg); if (!f) return close();
      const [say, rows] = TALK[f.id]();
      body.push(head(f.name, f.role + ' in the market town'));
      body.push($('div', 'who', icon(f.id + '_front', 72), $('p', 'note', say)));
      body.push(...rows);
    } else if (panel === 'inside') {
      const own = s.furniture, n = M.cozy(s), all = Object.keys(M.FURNITURE).length;
      const fixed = !!s.restored.home, mx = M.maxStamina(s);
      body.push(head('Inside your home', !fixed ? 'The roof leaks and the walls lean, but the old bed still works' : n ? `${n} of ${all} pieces · drag a piece to move it` : 'Buy furniture and decorations below, then drag them where you like'));
      if (!fixed) body.push(row('ruin_home', `Fix up your home: ${cost(M.RESTORE.home.cost)}`, M.RESTORE.home.does, btn('Restore', () => G.restoreIt('home'), M.canPay(s, M.RESTORE.home.cost) ? 'go' : 'dim')));
      body.push(roomCanvas(fixed));
      body.push($('div', 'btns', btn(`Sleep in your bed (${Math.round(s.stamina)}/${mx})`, () => { close(); G.sleep(); }, 'go'), btn('Store, seeds, tools and animals', () => open('home')), btn('Go outside', close)));
      body.push($('h3', null, 'Cook'));
      if (placed('stove')) body.push(...cookRows());
      else body.push($('p', 'note', 'With a clay stove you can cook eggs, milk, vegetables and fish into hearty meals. The workshop in town makes one.'));
      if (!fixed) body.push($('p', 'note', 'Fix up the home before you buy furniture for it.'));
      else for (const [grp, title] of [['furniture', 'Furniture'], ['decor', 'Decorations']]) {
        const ks = Object.keys(M.FURNITURE).filter(k => (M.FURNITURE[k].group || 'furniture') === grp); if (!ks.length) continue;
        body.push($('h3', null, title));
        for (const k of ks) {
          const F = M.FURNITURE[k], has = !!own[k];
          body.push(row(F.s || k, F.name, has ? (placed(k) ? 'In your room' : 'Put away') : cost(F.cost),
            has ? btn(placed(k) ? 'Put away' : 'Place it', () => { own[k] = placed(k) ? { ...(typeof own[k] === 'object' ? own[k] : {}), away: true } : (() => { const o = { ...(typeof own[k] === 'object' ? own[k] : {}) }; delete o.away; return Object.keys(o).length ? o : s.t; })(); after(true); })
              : btn('Buy', () => { if (M.buyFurniture(s, k)) { toast(`The ${F.name.toLowerCase()} is in your room. Drag it where you like.`); after(true); } else toast(`You need ${cost(F.cost)}.`); }, M.canPay(s, F.cost) ? 'go' : 'dim')));
        }
      }
    } else if (panel === 'bag') {
      body.push(head('Your bag', `Stamina ${Math.round(s.stamina)} of ${M.maxStamina(s)} · tap something to hold it`));
      body.push(...bagBody(s));
    } else if (panel === 'restore') {
      const R = M.RESTORE[arg]; if (!R) return close();
      const done = !!s.restored[arg], again = !!s.razed?.[arg];
      body.push(head(done ? R.name : `${again ? 'Rebuild' : 'Restore'}: ${R.name.toLowerCase()}`, done ? 'Restored' : again ? 'You took it down' : 'Left to ruin long ago'));
      body.push($('p', 'note', R.does));
      if (!done) {
        for (const [k, n] of Object.entries(R.cost)) body.push(row(k === 'coins' ? 'i_coins' : 'i_' + k, `${M.goodName(k)[0].toUpperCase() + M.goodName(k).slice(1)}: ${M.have(s, k)} of ${n}`, k === 'wood' ? 'Chop trees and fallen logs with the axe' : k === 'stone' ? 'Break rocks and rubble with the hammer' : 'Sell crops and goods in the store'));
        body.push(btn(again ? 'Rebuild it' : 'Restore it', () => G.restoreIt(arg), M.canPay(s, R.cost) ? 'go big' : 'dim big'));
      }
    } else if (panel === 'buildmode') {
      body.push(head('Build and arrange', 'Move, take down or rebuild your buildings, fences and farm plots'));
      body.push($('p', 'note', 'Pick something, then tap the map where it should go. Tap the same spot twice to put it down. Buildings need open ground, away from trees, rocks, water and other buildings.'));
      const go = (kind, ref, text) => { close(); G.place = { kind, ref }; placing(text); };
      body.push(row('stage3', `New farm plot · ${G.NEW_PLOT} coins`, 'Put a new plot anywhere on open ground', btn('Place', () => go('newplot', null, `Placing new farm plots (${G.NEW_PLOT} coins each). Tap twice where each should go.`), s.coins >= G.NEW_PLOT ? 'go' : 'dim')));
      body.push(row('i_hoe', 'Move a farm plot', 'Tap a plot, then tap where it should go', btn('Move', () => go('pickplot', null, 'Tap the farm plot you want to move.'))));
      body.push(row('i_hammer', 'Take things down', 'Tap a building or a piece of fence twice. Buildings give back half their wood and stone, fences 1 wood', btn('Start', () => go('demolish', null, 'Taking things down. Tap a building or a fence twice.'))));
      const turn = btn('Turn', () => { const P = G.place; if (!P) return; P.r = P.r ? 0 : 1; P.at = null; toast(P.r ? 'New fences now run front to back.' : 'New fences now run side to side.'); });
      body.push(row('i_wood', `Fences · ${cost(M.FENCE_COST)} a metre`, 'Put taken-down fences back up (dashed lines), or tap open ground twice for a new piece', btn('Build', () => { close(); G.place = { kind: 'fence', r: 0 }; placing('Building fences. Tap a dashed line to put it back, or open ground twice for a new piece.', turn); }, s.wood >= M.FENCE_COST.wood ? 'go' : 'dim')));
      const flip = btn('Take up paths', () => { const P = G.place; if (!P) return; P.up = !P.up; flip.textContent = P.up ? 'Lay paths' : 'Take up paths'; toast(P.up ? 'Tap a bit of path to take it up. It is free.' : `Tap the ground to lay a metre of path (${cost(M.PATH_COST)}), or a dashed ring to lay an old bit again.`); });
      body.push(row('i_stone', `Paths and roads · ${cost(M.PATH_COST)} a metre`, 'Take up any bit of path for free, or lay new path where you like', btn('Edit', () => { close(); G.place = { kind: 'path', up: false }; flip.textContent = 'Take up paths'; placing(`Paths: tap the ground to lay a metre of path (${cost(M.PATH_COST)}). Switch to taking up to remove bits.`, flip); }, 'go')));
      body.push(row(M.houseStyle(null, 1), 'Cottage styles', `${M.HOUSE_STYLES.length} looks to pick from. Tap an empty lot to build one, or change a cottage's look for ${cost(M.RESTYLE_COST)}`, btn('Choose', () => open('styles'))));
      for (const [k, R] of Object.entries(M.RESTORE)) if (s.razed?.[k] && !s.restored[k]) body.push(row(k === 'pen' ? 'ruin_shed' : 'ruin_' + k, `Rebuild ${R.name.toLowerCase()}`, cost(R.cost), btn('Rebuild', () => open('restore', k), M.canPay(s, R.cost) ? 'go' : 'dim')));
      body.push($('h3', null, 'Move a building'));
      for (const o of [G.W.home, G.W.granary, ...G.W.houses]) {
        const h = o.i !== undefined ? s.houses[o.i] : null, ic = o.s || (h?.s === 'empty' ? 'site' : M.houseStyle(h, o.i));
        body.push(row(ic, o.name + (h?.s === 'empty' ? ' (empty lot)' : ''), 'Move it anywhere', btn('Move', () => go('bld', o, `Moving ${o.name.toLowerCase()}. Tap twice where it should go.`))));
      }
    } else if (panel === 'styles') {
      body.push(head('Cottage styles', 'Pick a cottage to build or change its look'));
      body.push($('p', 'note', `Every style costs the same to build. Changing the look of a cottage that stands costs ${cost(M.RESTYLE_COST)}.`));
      s.houses.forEach((h, i) => body.push(row(h.s === 'empty' ? 'site' : M.houseStyle(h, i), `Cottage ${i + 1}`, h.s === 'empty' ? 'Empty lot' : M.HOUSE_STYLES.find(([k]) => k === M.houseStyle(h, i))[1], btn(h.s === 'empty' ? 'Build' : 'Change look', () => open('build', i), 'go'))));
    } else if (panel === 'workshop') {
      const own = s.furniture || {};
      body.push(head('The workshop', 'Furniture for your home'));
      body.push($('p', 'note' + (s.restored.home ? '' : ' bad'), s.restored.home ? `Each piece is made once and goes straight into your room. You have ${M.cozy(s)} of ${Object.keys(M.FURNITURE).length}.` : 'Fix up your home first, then the workshop can furnish it.'));
      body.push(roomCanvas());
      for (const [k, F] of Object.entries(M.FURNITURE)) body.push(row(k, F.name, own[k] ? 'In your home' : cost(F.cost),
        own[k] ? $('small', 'full', 'Owned') : btn('Make it', () => { if (M.buyFurniture(s, k)) { toast(`The ${F.name.toLowerCase()} is in your home now.`); after(true); } else toast(`You need ${cost(F.cost)}.`); }, M.canPay(s, F.cost) ? 'go' : 'dim')));
    } else if (panel === 'build') {
      const h = s.houses[arg];
      body.push(h.s === 'empty' ? head(s.wild ? 'Rebuild the cottage' : 'Build a cottage', 'A new family can move in once it stands') : head(`Cottage ${arg + 1}`, 'Pick a new look for it'));
      const cur = M.houseStyle(h, arg);
      if (h.s !== 'empty') {
        body.push($('p', 'note', (h.s === 'building' ? `It's being built. Done in ${M.fmtLeft(h.doneAt - s.t)}. ` : 'This cottage is finished. ') + `You can give it a new look for ${cost(M.RESTYLE_COST)}.`));
        body.push($('h3', null, 'Change its look'));
        for (const [k, nm] of M.HOUSE_STYLES) body.push(row(k, nm, k === cur ? 'Its look now' : cost(M.RESTYLE_COST),
          k === cur ? $('small', 'full', 'Now') : btn('Change', () => { if (M.restyleHouse(s, arg, k)) { toast(`Cottage ${arg + 1} is now a ${nm.toLowerCase()}.`); after(true); } else toast(`You need ${cost(M.RESTYLE_COST)}.`); }, M.canPay(s, M.RESTYLE_COST) ? 'go' : 'dim')));
      } else {
        body.push($('p', 'note', `A cottage takes ${M.HOUSE_COST.wood} wood and ${M.HOUSE_COST.stone} stone, and ${M.fmtLeft(M.HOUSE_TIME)} to build. When it stands and the store has food for two days, a newcomer moves in about ${M.fmtLeft(M.NEWCOMER_DELAY)} later.`));
        body.push(row('i_wood', `Wood: ${s.wood || 0} of ${M.HOUSE_COST.wood}`, 'Chop trees with the axe'), row('i_stone', `Stone: ${s.stone || 0} of ${M.HOUSE_COST.stone}`, 'Break rocks with the hammer'));
        body.push($('h3', null, 'Pick a style'));
        const ok = M.canPay(s, M.HOUSE_COST);
        for (const [k, nm] of M.HOUSE_STYLES) body.push(row(k, nm, 'Same price for every style', btn(s.wild ? 'Rebuild' : 'Build', () => { if (M.startHouse(s, arg, k)) { toast(`Building a ${nm.toLowerCase()} has started.`); G.dirty(); close(); } else toast('You need more wood or stone.'); }, ok ? 'go' : 'dim')));
      }
    } else if (panel === 'villager') {
      const v = s.villagers.find(v => v.id === arg); if (!v) return close();
      const p = M.person(v.id);
      body.push(head(p.name, `${p.elder ? 'The hamlet elder' : 'Moved in ' + new Date(v.arrived || s.created).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · lives in cottage ${v.house + 1}`));
      body.push($('div', 'who', icon(p.look + '_front', 72), $('p', 'note', `${v.job === 'none' ? 'Not working right now.' : 'Working as ' + M.JOBS[v.job].name.toLowerCase() + '.'} Eats ${M.EAT} food a day${v.job !== 'none' ? `, plus ${M.WAGE} as pay` : ''}.${s.hungry ? ' The store ran out of food, so nobody can work until it is filled.' : ''}`)));
      body.push($('div', 'btns', btn(`Change the look of cottage ${v.house + 1}`, () => open('build', v.house))));
      body.push($('h3', null, 'Give a job'));
      for (const [k, J] of Object.entries(M.JOBS)) body.push(row(null, J.name + (v.job === k ? ' (now)' : ''), J.does, v.job === k ? $('small', 'full', 'Doing it') : btn(k === 'none' ? 'Let rest' : 'Hire', () => { M.hire(s, v.id, k); after(true); toast(k === 'none' ? `${p.name} is resting.` : `${p.name} is now the ${M.JOBS[k].name.toLowerCase()}.`); }, k === 'none' ? '' : 'go')));
    } else if (panel === 'hamlet') {
      const done = s.houses.filter(h => h.s === 'done').length, free = M.freeHouse(s), next = M.nextPerson(s);
      body.push(head('The hamlet', `${s.villagers.length} villager${s.villagers.length > 1 ? 's' : ''} · ${done} of ${s.houses.length} cottages built`));
      for (const v of s.villagers) { const p = M.person(v.id); const r = row(p.look + '_front', p.name, v.job === 'none' ? 'Resting' : M.JOBS[v.job].name, btn('Jobs', () => open('villager', v.id))); body.push(r); }
      const need = (M.dailyNeed(s) + M.EAT) * 2, fp = M.foodPoints(s);
      let grow = !next ? 'Everyone who can move in has arrived.' : s.newcomerAt ? `${next.name} is on the way and arrives in ${M.fmtLeft(s.newcomerAt - s.t)}.` : free < 0 ? 'The next family needs a free cottage. Build one on an empty lot.' : fp < need ? `A family is ready to move into the free cottage once the store holds ${need} food (now ${fp}).` : 'Someone will move in soon.';
      body.push($('p', 'note', grow));
      const lv = M.levelOf(s);
      body.push($('h3', null, `Village plan · level ${lv}`));
      body.push($('p', 'note', 'Each building you restore and each new family raises the village level, and the old shops in town reopen one by one.'));
      for (const [k, R] of Object.entries(M.RESTORE)) body.push(row(k === 'bridge' ? 'ruin_bridge' : k === 'pen' ? 'ruin_shed' : 'ruin_' + k, R.name, s.restored[k] ? 'Restored' : `${cost(R.cost)} · ${R.does}`,
        s.restored[k] ? $('small', 'full', 'Done') : btn('Restore', () => G.restoreIt(k), M.canPay(s, R.cost) ? 'go' : 'dim')));
      const SHOPN = { stall: 'Market stall', store: 'General store', teahouse: 'Teahouse', workshop: 'Workshop', forge: 'Forge', pavilion: 'Herbal pavilion', temple: 'Temple' };
      body.push($('div', 'mini', Object.entries(M.OPENS).map(([k, l]) => `${SHOPN[k] || k}: ${M.isOpen(s, k) ? 'open' : `level ${l}${!s.restored.bridge ? ', after the bridges' : ''}`}`).join(' · ')));
      if (s.log.length) { body.push($('h3', null, 'Recent news')); for (const l of s.log.slice(0, 5)) body.push($('div', 'mini', l.text)); }
      body.push($('h3', null, 'Save on this device'));
      body.push($('div', 'btns', btn('Export save', G.exportSave), btn('Import save', () => saveFile.click())));
      body.push($('h3', null, 'Game clock'));
      body.push($('p', 'note', 'Everything runs on real time: crops, animals and buildings keep growing while the game is closed. Test speed runs the clock 60 times faster, so you can see a day pass in 24 minutes.'));
      body.push($('div', 'btns', btn('Real time', () => { s.speed = 1; after(true); }, s.speed === 1 ? 'on' : ''), btn('Test speed ×60', () => { s.speed = 60; after(true); }, s.speed === 60 ? 'on' : '')));
      body.push($('div', 'btns', btn(Date.now() - resetArm < 4000 ? 'Tap again to start over' : 'Start a new game', () => { if (Date.now() - resetArm < 4000) { resetArm = 0; G.reset(); close(); toast('A new game has started.'); } else { resetArm = Date.now(); render(); } }, 'warn')));
    }
    const previous = focusable(), focused = document.activeElement, index = previous.indexOf(focused);
    sheetIn.replaceChildren(...body);
    if (index >= 0) {
      const buttons = focusable(), same = buttons[index];
      (same?.textContent === focused.textContent ? same : buttons[0] || sheetIn).focus({ preventScroll: true });
    }
  }
  function refresh() { seedShown = ''; tick(); if (!sheet.hidden) render(); }
  if (S().quest === undefined) toast(S().wild ? 'The old village is overgrown. Clear weeds, logs and rubble, then restore your home, the granary and the bridges to town.' : 'Tap trees, rocks, fruit, plots and animals to work. Cross the bridge to the market town, and tap the water to fish.');
  return { toast, open, close, tick, seed, held, refresh, placing, saveStatus };
}
