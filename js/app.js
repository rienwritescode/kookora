import config from '../config.js';
import { INGREDIENTS } from './ingredients.js';
import { RECIPES } from './recipes.js';
import * as core from './core.js';
import { inSeason, monthOf, produceFor, seasonOf } from './season.js';
import { createStore } from './store.js';

const store = createStore({ storage: localStorage, config, onChange: (from) => {
  // Do not redraw over something that is being typed.
  if (from === 'remote' && !document.activeElement?.matches('input, select, textarea')) render();
} });
const view = document.getElementById('view');
const TABS = [['week', 'Week'], ['check', 'Stock check'], ['shop', 'Shopping'], ['recipes', 'Recipes'], ['pantry', 'Pantry'], ['spend', 'Spend'], ['more', 'Settings']];
let tab = 'week';
const EMPTY_DRAFT = { id: '', name: '', description: '', diet: 'vegetarian', carb: '', protein: '', ingredients: '', aheadText: '', aheadMin: '', cookText: '', cookMin: '', spice: 'Chilli flakes on the adult plates.' };
let draft = { ...EMPTY_DRAFT };
let newKinds = {}; // shop choice for ingredients the app does not know yet
const KINDS = {
  super: ['Supermarket', 'super', 'Other'], superveg: ['Supermarket, a vegetable', 'super', 'Vegetables'],
  marketveg: ['Market, a vegetable', 'market', 'Vegetables'], marketfruit: ['Market, fruit or herb', 'market', 'Fruit & herbs'],
};

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const euro = (c) => new Intl.NumberFormat('en-BE', { style: 'currency', currency: 'EUR' }).format(c / 100);
const uid = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (s, n) => { const d = new Date(`${s}T12:00`); d.setDate(d.getDate() + n); return iso(d); };
const dayName = (s) => new Date(`${s}T12:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
const PLURALS = { tin: 'tins', clove: 'cloves', bunch: 'bunches', slice: 'slices', stalk: 'stalks', roll: 'rolls' };
function fmt(q, unit) {
  const n = Math.round(q * 10) / 10;
  if (unit === 'pcs') return `${n}`;
  return `${n} ${n > 1 ? PLURALS[unit] ?? unit : unit}`;
}

const settings = () => ({ ...core.DEFAULT_SETTINGS, ...store.get('settings', 'main') });
const ingredients = () => Object.fromEntries([...INGREDIENTS, ...store.all('ingredient')].map((i) => [i.id, i]));
const recipes = () => [...RECIPES, ...store.all('recipe')];
const recipesById = () => Object.fromEntries(recipes().map((r) => [r.id, r]));
const vetoed = () => store.all('veto').map((v) => v.id);
const ratings = () => Object.fromEntries(store.all('rating').map((r) => [r.id, r.vote]));
const allowed = () => {
  const disliked = ratings();
  return recipes().filter((r) => !vetoed().includes(r.id) && disliked[r.id] !== 'down');
};
const stockMap = () => Object.fromEntries(store.all('stock').map((s) => [s.id, s.qty]));
const setStock = (id, qty) => (qty > 0.0001 ? store.put('stock', id, { id, qty: Math.round(qty * 100) / 100 }) : store.remove('stock', id));
const plan = () => store.get('plan', 'current');
const need = () => (plan() ? core.needs(plan().dinners, recipesById(), settings()) : {});
function scoringOptions() {
  const cooks = store.all('cook');
  const cutoff = Date.now() - 21 * 24 * 60 * 60 * 1000;
  const cookedCounts = {};
  for (const c of cooks) cookedCounts[c.recipeId] = (cookedCounts[c.recipeId] || 0) + 1;
  return {
    cookedCounts,
    thumbsUp: store.all('rating').filter((r) => r.vote === 'up').map((r) => r.id),
    recent: [...new Set([
      ...(plan()?.dinners.map((d) => d.recipeId) ?? []),
      ...(plan()?.overflow?.map((d) => d.recipeId) ?? []),
      ...cooks.filter((c) => c.at >= cutoff).map((c) => c.recipeId),
    ])],
  };
}
const prefersDouble = (id) => !!store.get('doublePreference', id);
function feedbackButtons(r) {
  const vote = store.get('rating', r.id)?.vote;
  return `<div class="row feedback"><span class="muted">How was it?</span>
    <button data-act="feedback" data-id="${esc(r.id)}" data-vote="up" aria-pressed="${vote === 'up'}" class="${vote === 'up' ? 'on' : ''}">👍 Thumbs up</button>
    <button data-act="feedback" data-id="${esc(r.id)}" data-vote="down" aria-pressed="${vote === 'down'}" class="${vote === 'down' ? 'on' : ''}">👎 Thumbs down</button></div>`;
}
const balance = () => core.voucherBalance(store.all('voucher'), store.all('spend'));
const checkId = (ing) => `${plan().id}:${ing}`;
// Anything just bought or declared on the shopping list does not need checking again.
function confirmed(ing, qty) {
  if (plan()) store.put('check', checkId(ing), { id: checkId(ing), status: 'present', have: qty, expected: qty });
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('show'), 3500);
}

const monthName = (m) => new Date(2000, m - 1, 1).toLocaleDateString('en-GB', { month: 'long' });

function seasonCard() {
  const month = monthOf(iso(new Date()));
  const now = produceFor(month);
  const chips = (list) => list.map((n) => `<button data-act="addproduce" data-name="${esc(n)}">+ ${esc(n)}</button>`).join('');
  return `<div class="card"><details data-season><summary>In season in Belgium in ${monthName(month)}</summary>
    <h3>Vegetables</h3><p class="muted">${esc(now.veg.join(', '))}</p>
    <h3>Fruit</h3>${now.fruit.length ? `<p class="muted">Tap to add to the market list.</p><div class="row">${chips(now.fruit)}</div>` : '<p class="muted">No local fruit in season this month.</p>'}</details></div>`;
}

function balanceCard() {
  const b = balance();
  return `<div class="card"><div class="muted">Meal vouchers available</div><div class="balance ${b < 0 ? 'neg' : ''}">${euro(b)}</div></div>`;
}

// ---------- views ----------
const views = {
  week() {
    const p = plan();
    const s = settings();
    const byId = recipesById();
    const generator = `<div class="card"><form data-form="generate" class="row">
      <label class="grow">First dinner<input type="date" name="start" value="${addDays(iso(new Date()), 1)}" required></label>
      <label>Dinners<input class="num" type="number" name="count" min="1" max="7" value="${s.dinners}"></label>
      <button class="primary">${p ? 'Generate a new week' : 'Generate my week'}</button></form>
      <p class="muted">Portions for ${s.adults} adults and ${s.children} children (a child counts as ${s.childPortion} adult). Change this in Settings.</p></div>`;
    if (!p) return `<h2>Plan the week</h2>${seasonCard()}${generator}`;
    const cards = p.dinners.map((d, i) => {
      const r = byId[d.recipeId];
      if (!r) return '';
      if (d.leftover) {
        return `<article class="card"><div class="muted">${dayName(d.date)}</div><h3>Leftovers: ${esc(r.name)}</h3>
          <span class="chip ahead">No cooking</span><p class="muted">Cool the extra portions quickly, keep them in the fridge and reheat until piping hot.</p></article>`;
      }
      const t = core.recipeTimes(r);
      const f = core.scaleFactor(s) * (d.double ? 2 : 1);
      const ing = ingredients();
      const steps = (list) => list.map((x) => `<li>${esc(x.text)} <span class="muted">${x.minutes} min</span></li>`).join('');
      const ahead = r.prep.filter((x) => x.ahead);
      const later = r.prep.filter((x) => !x.ahead);
      return `<article class="card"><div class="muted">${dayName(d.date)}</div>
        <h3 class="${d.cooked ? 'done' : ''}">${esc(r.name)}</h3>${r.description ? `<p class="muted recipe-description">${esc(r.description)}</p>` : ''}
        <div><span class="chip">${r.diet}</span>${d.double ? '<span class="chip ahead">Double batch</span>' : ''}${t.ahead ? `<span class="chip ahead">Prep ahead ${t.ahead} min</span>` : ''}<span class="chip">At dinner ${t.onDay} min</span><span class="chip">Total ${t.total} min</span></div>
        <div class="muted">Carb: ${esc(r.carb)} · Protein: ${esc(r.protein)} · Veg: ${esc(vegNames(r, ing))}</div>
        ${seasonNote(r, monthOf(d.date), ing)}
        <details><summary>Recipe</summary>
          <h4>Ingredients${d.double ? ' (double batch; cooking may take a little longer)' : ''}</h4><ul>${Object.entries(r.ingredients).map(([id, q]) => `<li>${fmt(core.roundUp(q * f, ing[id]?.unit), ing[id]?.unit)} ${esc(ing[id]?.name ?? id)}</li>`).join('')}</ul>
          ${ahead.length ? `<h4>Can be done in advance (${t.ahead} min)</h4><ol>${steps(ahead)}</ol>` : ''}
          <h4>At dinner time (${t.onDay} min)</h4><ol>${steps([...later, ...r.cook])}</ol>
          <p><strong>Spice, after cooking:</strong> ${esc(r.spice)} Take the children’s portions out first.</p></details>
        <div class="row" style="margin-top:8px">
          <button data-act="cooked" data-i="${i}" class="${d.cooked ? 'on' : ''}">${d.cooked ? '✓ Cooked (undo)' : 'Mark as cooked'}</button>
          ${d.cooked ? '' : `${d.double ? `<button data-act="double" data-i="${i}" class="on">✓ Cooking double (undo)</button>` : r.noDouble ? '' : `<button data-act="double" data-i="${i}">Cook double</button>`}
          <button data-act="swap" data-i="${i}">Swap</button>
          <button data-act="skip" data-i="${i}">Not this week</button>
          <button data-act="veto" data-id="${esc(r.id)}">Children don’t like it</button>
          <select data-act="choose" data-i="${i}" aria-label="Choose another recipe"><option value="">Choose a recipe…</option>${allowed().map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>`}
        </div>${feedbackButtons(r)}</article>`;
    }).join('');
    return `<h2>This week</h2>${seasonCard()}${cards}<p><button class="primary" data-act="go" data-tab="check">Next: check what’s in the house</button></p><h2>Start again</h2>${generator}`;
  },

  check() {
    if (!plan()) return '<h2>Stock check</h2><p>Generate a week first.</p>';
    const ing = ingredients();
    const stock = stockMap();
    const n = need();
    const rows = Object.keys(n).filter((id) => ing[id] && (stock[id] > 0 || store.get('check', checkId(id))))
      .sort((a, b) => ing[a].name.localeCompare(ing[b].name));
    if (!rows.length) return '<h2>Stock check</h2><p>Nothing to check: the app has none of this week’s ingredients on record. Add what you have in Pantry, or use “Have it” on the shopping list.</p>';
    const open = rows.filter((id) => !store.get('check', checkId(id))).length;
    return `<h2>Stock check</h2><p class="muted">${open ? `${open} still to check.` : 'All checked.'} The app thinks you have these. Confirm each one.</p>` + rows.map((id) => {
      const c = store.get('check', checkId(id));
      const u = ing[id].unit;
      const wanted = core.roundUp(n[id], u);
      const expected = c ? c.expected : stock[id];
      const btn = (status, label) => `<button data-act="check" data-id="${esc(id)}" data-status="${status}" class="${c?.status === status ? 'on' : ''}">${label}</button>`;
      return `<div class="card"><h3>${esc(ing[id].name)}</h3>
        <div class="muted">Should have ${fmt(expected, u)} · this week needs ${fmt(wanted, u)}</div>
        <div class="row" style="margin-top:6px">${btn('present', 'Yes, it’s there')}${btn('missing', 'Missing')}
        <input class="num" inputmode="decimal" aria-label="Amount of ${esc(ing[id].name)} you actually have" data-partial="${esc(id)}" placeholder="${esc(u)}" value="${c?.status === 'partial' ? c.have : ''}">
        ${btn('partial', 'Only this much')}</div></div>`;
    }).join('') + '<p><button class="primary" data-act="go" data-tab="shop">Next: shopping lists</button></p>';
  },

  shop() {
    const ing = ingredients();
    const lists = core.shoppingList(need(), stockMap(), ing);
    const extras = store.all('extra');
    const open = plan() ? Object.keys(need()).filter((id) => stockMap()[id] > 0 && !store.get('check', checkId(id))).length : 0;
    const section = (shop, title) => {
      let group = '';
      const shopItems = lists[shop];
      const shopExtras = extras.filter((e) => e.shop === shop);
      const allSelected = shopItems.length + shopExtras.length > 0
        && shopItems.every((x) => store.get('tick', x.id))
        && shopExtras.every((e) => e.done);
      const items = shopItems.map((x) => {
        const head = x.group !== group ? `<div class="muted" style="margin-top:8px">${esc((group = x.group))}</div>` : '';
        const ticked = !!store.get('tick', x.id);
        return `${head}<div class="row"><input type="checkbox" data-act="tick" data-id="${esc(x.id)}" ${ticked ? 'checked' : ''} aria-label="In basket: ${esc(x.name)}">
          <span class="grow ${ticked ? 'done' : ''}">${esc(x.name)} — <strong>${fmt(x.qty, x.unit)}</strong>${inSeason(x.id, monthOf(iso(new Date()))) === false ? ' <span class="chip">out of season</span>' : ''}</span>
          <button data-act="have" data-id="${esc(x.id)}">Have it</button></div>`;
      }).join('');
      const mine = shopExtras.map((e) => `<div class="row"><input type="checkbox" data-act="tickextra" data-id="${e.id}" ${e.done ? 'checked' : ''} aria-label="In basket: ${esc(e.name)}">
          <span class="grow ${e.done ? 'done' : ''}">${esc(e.name)}</span><button data-act="delextra" data-id="${e.id}">Remove</button></div>`).join('');
      const selectAll = shopItems.length + shopExtras.length
        ? `<button data-act="selectall" data-shop="${shop}" aria-pressed="${allSelected}">${allSelected ? 'Deselect all' : 'Select all'}</button>`
        : '';
      return `<div class="row list-heading"><h2>${title}</h2>${selectAll}</div><div class="card">${items + mine || '<span class="muted">Nothing needed.</span>'}
        <form data-form="extra" data-shop="${shop}" class="row" style="margin-top:10px"><input class="grow" name="name" placeholder="Add another item" required><button>Add</button></form></div>`;
    };
    return `${balanceCard()}
      ${open ? `<p class="neg">${open} item(s) not yet confirmed in Stock check. These lists assume you have them.</p>` : ''}
      ${section('market', 'Market: fruit & veg')}${section('super', 'Supermarket')}
      <p class="row"><button class="primary" data-act="bought">Put ticked items into stock</button><button data-act="copy">Copy lists</button><button data-act="go" data-tab="spend">Record what I spent</button></p>`;
  },

  pantry() {
    const ing = ingredients();
    const items = store.all('stock').filter((s) => ing[s.id]).sort((a, b) => ing[a.id].group.localeCompare(ing[b.id].group) || ing[a.id].name.localeCompare(ing[b.id].name));
    let group = '';
    return `<h2>Pantry, fridge & freezer</h2>
      <div class="card"><form data-form="stock" class="row">
        <label class="grow">Item<select name="id">${Object.values(ing).sort((a, b) => a.name.localeCompare(b.name)).map((i) => `<option value="${esc(i.id)}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select></label>
        <label>Amount<input class="num" name="qty" inputmode="decimal" required></label><button class="primary">Set amount</button></form></div>
      ${items.length ? items.map((s) => {
        const i = ing[s.id];
        const head = i.group !== group ? `<h3 style="margin-top:14px">${esc((group = i.group))}</h3>` : '';
        return `${head}<div class="row card"><span class="grow">${esc(i.name)}</span><input class="num" inputmode="decimal" data-act="qty" data-id="${esc(s.id)}" value="${s.qty}" aria-label="Amount of ${esc(i.name)}"><span class="muted">${esc(i.unit)}</span><button data-act="delstock" data-id="${esc(s.id)}">Remove</button></div>`;
      }).join('') : '<p class="muted">Nothing recorded yet. Add what you have at home; it only needs doing once.</p>'}`;
  },

  recipes() {
    const out = vetoed();
    const votes = ratings();
    const skipped = plan()?.skipped ?? [];
    const own = new Set(store.all('recipe').map((r) => r.id));
    const input = (name, label, extra = '') => `<label>${label}<input name="${name}" value="${esc(draft[name])}" ${extra}></label>`;
    const area = (name, label, rows, extra = '') => `<label>${label}<textarea name="${name}" rows="${rows}" ${extra}>${esc(draft[name])}</textarea></label>`;
    const item = (r) => `<div class="card"><strong>${esc(r.name)}</strong>${r.description ? `<p class="muted recipe-description">${esc(r.description)}</p>` : ''}
      <div class="muted">${r.diet} · ${core.recipeTimes(r).total} min${own.has(r.id) ? ' · yours' : ''}${skipped.includes(r.id) ? ' · skipped this week' : ''}${votes[r.id] === 'down' ? ' · thumbs down' : ''}</div>
      <div class="row" style="margin-top:6px">${out.includes(r.id) || votes[r.id] === 'down' ? `<button data-act="restore" data-id="${esc(r.id)}">Allow again</button>` : `<button data-act="veto" data-id="${esc(r.id)}">Children don’t like it</button>`}
      ${own.has(r.id) ? `<button data-act="editrecipe" data-id="${esc(r.id)}">Edit</button><button data-act="delrecipe" data-id="${esc(r.id)}">Delete</button>` : ''}</div>${feedbackButtons(r)}</div>`;
    const sorted = recipes().sort((a, b) => a.name.localeCompare(b.name));
    const hidden = sorted.filter((r) => out.includes(r.id));
    return `<h2>${draft.id ? 'Edit recipe' : 'Add a recipe'}</h2><div class="card"><form data-form="recipe">
        ${input('name', 'Name', 'required')}
        ${area('description', 'Short description (max 2 sentences)', 2, 'required maxlength="240" placeholder="Describe the dish in one or two sentences."')}
        <label>Diet<select name="diet">${['vegetarian', 'vegan'].map((d) => `<option ${draft.diet === d ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
        ${input('carb', 'Carb', 'required placeholder="e.g. Rice"')}${input('protein', 'Protein', 'required placeholder="e.g. Tofu"')}
        ${area('ingredients', 'Ingredients, one per line, for 2 adults + 2 children', 7, 'required placeholder="250 g pasta&#10;1 tin chickpeas&#10;2 courgettes&#10;1 onion"')}
        <div id="preview">${preview()}</div>
        ${area('aheadText', 'Can be prepped in advance, one step per line (optional)', 2)}${input('aheadMin', 'Advance prep minutes', 'type="number" min="0"')}
        ${area('cookText', 'At dinner time, one step per line', 3, 'required')}${input('cookMin', 'Dinner-time minutes', 'type="number" min="1" required')}
        ${input('spice', 'Spice to add after cooking')}
        <p class="row"><button class="primary">Save recipe</button><button type="button" data-act="cleardraft">Clear</button></p></form></div>
      <h2>Your recipe list</h2>${sorted.filter((r) => !out.includes(r.id)).map(item).join('')}
      ${hidden.length ? `<h2>Children don’t like (never suggested)</h2>${hidden.map(item).join('')}` : ''}`;
  },

  spend() {
    const spends = store.all('spend').sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
    const months = core.monthlyTotals(spends);
    const recent = months.slice(-12);
    return `${balanceCard()}
      <h2>Record a shop</h2><div class="card"><form data-form="spend">
        <label>Date<input type="date" name="date" value="${iso(new Date())}" required></label>
        <div class="row"><label class="grow">Fruit & veg total (€)<input name="market" inputmode="decimal"></label><label class="grow">…of which vouchers<input name="marketVoucher" inputmode="decimal" placeholder="0"></label></div>
        <div class="row"><label class="grow">Grocery shop total (€)<input name="grocery" inputmode="decimal" data-act="suggest"></label><label class="grow">…of which vouchers<input name="groceryVoucher" inputmode="decimal" placeholder="0"></label></div>
        <p class="muted" id="split"></p><button class="primary">Save</button></form></div>
      <h2>Meal vouchers</h2><div class="card">
        <form data-form="topup" class="row"><label class="grow">Vouchers received (€)<input name="amount" inputmode="decimal" required></label><button class="primary">Add</button></form>
        <form data-form="setbalance" class="row"><label class="grow">Correct the balance to (€)<input name="amount" inputmode="decimal" required></label><button>Update</button></form>
        <p class="muted">A correction replaces the balance as it is now, including every shop already recorded.</p></div>
      <h2>Trends</h2>${months.length ? `
        <div class="card"><h3>How it was paid, per month</h3>${chart(recent, [['voucher', 'Meal vouchers', '--s1'], ['bank', 'Bank account', '--s2']])}</div>
        <div class="card"><h3>What it was spent on, per month</h3>${chart(recent, [['market', 'Fruit & veg', '--s3'], ['grocery', 'Groceries', '--s4']])}</div>
        <div class="card"><table><tr><th>Month</th><th>Fruit & veg</th><th>Grocery</th><th>Vouchers</th><th>Bank</th><th>Total</th></tr>${[...months].reverse().map((m) => `<tr><td>${m.month}</td><td>${euro(m.market)}</td><td>${euro(m.grocery)}</td><td>${euro(m.voucher)}</td><td>${euro(m.bank)}</td><td><strong>${euro(m.total)}</strong></td></tr>`).join('')}</table></div>
        <h2>Shops</h2>${spends.map((s) => `<div class="card row"><span class="grow">${dayName(s.date)} ${s.date.slice(0, 4)}<br><span class="muted">F&V ${euro(s.market)} · grocery ${euro(s.grocery)} · vouchers ${euro(s.marketVoucher + s.groceryVoucher)} · bank ${euro(s.market + s.grocery - s.marketVoucher - s.groceryVoucher)}</span></span><button data-act="delspend" data-id="${s.id}">Delete</button></div>`).join('')}`
      : '<p class="muted">Record your first shop to see trends.</p>'}`;
  },

  more() {
    const s = settings();
    const field = (name, label, step, min) => `<label>${label}<input type="number" name="${name}" value="${s[name]}" step="${step}" min="${min}" required></label>`;
    return `<h2>Portions</h2><div class="card"><form data-form="settings">
        ${field('adults', 'Adults', 1, 1)}${field('children', 'Children', 1, 0)}${field('childPortion', 'Child portion (0.5 = half an adult, 1 = full)', 0.05, 0.1)}${field('dinners', 'Dinners per week', 1, 1)}
        <p><button class="primary">Save</button></p></form></div>
      <h2>Sync between devices</h2><div class="card">${!store.remote ? '<p>Not set up: data stays on this device. Follow “Sync” in the README.</p>'
        : store.signedIn ? '<p>Signed in.</p><div class="row"><button data-act="sync">Sync now</button><button data-act="signout">Sign out</button></div>'
          : '<form data-form="signin"><label>Email<input type="email" name="email" required></label><label>Password<input type="password" name="password" required></label><p><button class="primary">Sign in</button></p></form>'}</div>
      <h2>Backup</h2><div class="card row"><button data-act="export">Download backup</button><label class="grow">Restore a backup<input type="file" accept=".json" data-act="import"></label></div>`;
  },
};

function seasonNote(r, month, ing) {
  const { out, peak } = seasonOf(r, month);
  const names = (ids) => esc(ids.map((id) => ing[id].name.toLowerCase()).join(', '));
  return `${peak.length ? `<div class="muted">In season: ${names(peak)}</div>` : ''}${out.length ? `<div class="neg muted">Out of season: ${names(out)}</div>` : ''}`;
}

function vegNames(r, ing) {
  const veg = Object.keys(r.ingredients).filter((id) => (ing[id]?.group === 'Vegetables' && !['garlic', 'ginger', 'potato'].includes(id)) || ['peas', 'sweetcorn', 'passata', 'tomatotin'].includes(id));
  return veg.map((id) => ing[id].name.replace(/ \(.*\)/, '').toLowerCase()).join(', ');
}

const draftLines = () => {
  const known = Object.values(ingredients());
  return draft.ingredients.split('\n').filter((l) => l.trim()).map((l) => core.parseIngredientLine(l, known));
};

// Shows how each typed line was understood, before saving.
function preview() {
  return draftLines().map((x) => {
    if (x.error) return `<div class="neg">${esc(x.error)}</div>`;
    if (x.ing) return `<div class="muted">✓ ${fmt(x.qty, x.unit)} ${esc(x.name)}</div>`;
    return `<div class="row"><span class="grow">New: ${fmt(x.qty, x.unit)} ${esc(x.name)}</span><select data-kind="${esc(x.name.toLowerCase())}" aria-label="Where to buy ${esc(x.name)}">${Object.entries(KINDS).map(([k, [label]]) => `<option value="${k}" ${newKinds[x.name.toLowerCase()] === k ? 'selected' : ''}>${label}</option>`).join('')}</select></div>`;
  }).join('');
}

// Stacked monthly bars; exact values are in the table below the charts and on hover.
function chart(data, series) {
  const W = 340, H = 170, base = 150, top = 14;
  const max = Math.max(1, ...data.map((d) => series.reduce((t, [k]) => t + d[k], 0)));
  const slot = (W - 40) / Math.max(data.length, 6), bw = Math.min(24, slot - 6);
  const bars = data.map((d, i) => {
    let y = base;
    const x = 40 + i * slot + (slot - bw) / 2;
    const label = `${d.month}: ${series.map(([k, n]) => `${n} ${euro(d[k])}`).join(', ')}`;
    const rects = series.map(([k, , colour]) => {
      const h = (d[k] / max) * (base - top);
      y -= h;
      return h > 0 ? `<rect x="${x}" y="${y}" width="${bw}" height="${Math.max(h - 2, 1)}" rx="2" fill="var(${colour})"/>` : '';
    }).join('');
    return `<g data-act="point" data-label="${esc(label)}"><title>${esc(label)}</title><rect x="${40 + i * slot}" y="0" width="${slot}" height="${base}" fill="transparent"/>${rects}<text x="${x + bw / 2}" y="164" text-anchor="middle">${new Date(`${d.month}-01T12:00`).toLocaleDateString('en-GB', { month: 'short' })}</text></g>`;
  }).join('');
  const grid = [0, 0.5, 1].map((f) => { const y = base - f * (base - top); return `<line x1="40" x2="${W}" y1="${y}" y2="${y}" stroke="var(--line)"/><text x="34" y="${y + 4}" text-anchor="end">€${Math.round((max * f) / 100)}</text>`; }).join('');
  return `<div class="legend">${series.map(([, n, c]) => `<span><i style="background:var(${c})"></i>${n}</span>`).join('')}</div><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly spend; values in the table below">${grid}${bars}</svg>`;
}

// ---------- actions ----------
function generate(start, count) {
  const dinners = core.pickDinners(allowed(), count, {
    ...scoringOptions(), month: monthOf(start), stock: stockMap(),
    doubleIds: store.all('doublePreference').map((d) => d.id),
  });
  if (!dinners.length) { toast('No recipes available. Allow some again under Recipes.'); return false; }
  for (const c of store.all('check')) store.remove('check', c.id);
  for (const t of store.all('tick')) store.remove('tick', t.id);
  store.put('plan', 'current', { id: uid(), skipped: [], overflow: [], dinners: dinners.map((d, i) => ({ ...d, date: addDays(start, i), cooked: null })) });
  if (dinners.length < count) toast(`Only ${dinners.length} dinners are available.`);
}

const savePlan = (changes) => store.put('plan', 'current', { ...plan(), ...changes });

/** A suitable recipe that is not already in the week, vetoed or skipped. */
function suggest(dinners, { exclude = [], double = false, date } = {}) {
  const byId = recipesById();
  const keep = [...dinners, ...(plan()?.overflow ?? [])].map((d) => byId[d.recipeId]).filter(Boolean);
  const pool = allowed().filter((r) => !(double && r.noDouble));
  return core.pickRecipes(pool, 1, {
    ...scoringOptions(), month: monthOf(date), stock: stockMap(), keep,
    exclude: [...(plan().skipped ?? []), ...exclude],
  })[0]?.id;
}

function applyDoublePreference(dinners, overflow, i, id) {
  const recipe = recipesById()[id];
  if (!prefersDouble(id) || recipe?.noDouble || dinners[i].double || dinners[i].leftover || i === dinners.length - 1) {
    return { dinners, overflow };
  }
  return core.setDouble(dinners, i, true, () => null, overflow);
}

function replaceDay(i) {
  const p = plan();
  const day = p.dinners[i];
  const id = suggest(p.dinners, { exclude: [day.recipeId], double: day.double, date: day.date });
  if (!id) { toast('No other recipe is available.'); return false; }
  const replacement = core.setRecipe(p.dinners, i, id, !recipesById()[id].noDouble, p.overflow ?? []);
  if (replacement.error) { toast(replacement.error); return false; }
  const result = applyDoublePreference(replacement.dinners, replacement.overflow, i, id);
  savePlan({ dinners: result.error ? replacement.dinners : result.dinners, overflow: result.error ? replacement.overflow : result.overflow });
  if (result.error) toast('This recipe’s usual double batch could not be scheduled around cooked dinners.');
  return true;
}

const actions = {
  go: (el) => { tab = el.dataset.tab; window.scrollTo(0, 0); },
  cooked(el) {
    const p = plan();
    const d = p.dinners[el.dataset.i];
    const stock = stockMap();
    if (d.cooked) {
      for (const [id, q] of Object.entries(d.cooked)) setStock(id, (stock[id] || 0) + q);
      if (d.cookScoreId) store.remove('cook', d.cookScoreId);
      d.cooked = null;
      delete d.cookScoreId;
    } else {
      const used = {};
      for (const [id, q] of Object.entries(core.needs([d], recipesById(), settings()))) {
        const take = Math.min(q, stock[id] || 0);
        if (take > 0) { used[id] = take; setStock(id, stock[id] - take); }
      }
      d.cooked = used;
      d.cookScoreId = uid();
      store.put('cook', d.cookScoreId, { id: d.cookScoreId, recipeId: d.recipeId, at: Date.now() });
      if (d.double) store.put('doublePreference', d.recipeId, { id: d.recipeId });
    }
    store.put('plan', 'current', p);
  },
  feedback(el) {
    const { id, vote } = el.dataset;
    if (store.get('rating', id)?.vote === vote) return;
    store.put('rating', id, { id, vote });
    if (vote === 'down') {
      let stuck = false;
      for (let i = 0; i < (plan()?.dinners.length ?? 0); i++) {
        const d = plan().dinners[i];
        if (d.recipeId === id && !d.cooked && !d.leftover) stuck = !replaceDay(i) || stuck;
      }
      toast(stuck ? 'Thumbs down saved, but this week has no replacement available.' : 'This recipe won’t be suggested again.');
    } else toast('Thumbs up saved.');
  },
  swap: (el) => { replaceDay(Number(el.dataset.i)); },
  skip(el) {
    const i = Number(el.dataset.i);
    const id = plan().dinners[i].recipeId;
    savePlan({ skipped: [...new Set([...(plan().skipped ?? []), id])] });
    if (replaceDay(i)) toast('Skipped this week. It can come back another week.');
  },
  veto(el) {
    const id = el.dataset.id;
    store.put('veto', id, { id });
    let stuck = false;
    plan()?.dinners.forEach((d, i) => {
      if (plan().dinners[i].recipeId === id && !d.cooked && !d.leftover) stuck = !replaceDay(i) || stuck;
    });
    if (!stuck) toast('Won’t be suggested again. Undo under Recipes.');
  },
  addproduce(el) {
    const { name } = el.dataset;
    if (store.all('extra').some((e) => e.name === name)) return toast(`${name} is already on the market list.`);
    const id = uid();
    store.put('extra', id, { id, name, shop: 'market', done: false });
    toast(`${name} added to the market list.`);
  },
  restore(el) {
    store.remove('veto', el.dataset.id);
    if (store.get('rating', el.dataset.id)?.vote === 'down') store.remove('rating', el.dataset.id);
  },
  double(el) {
    const i = Number(el.dataset.i);
    const p = plan();
    const result = core.setDouble(p.dinners, i, !p.dinners[i].double, (list) => suggest(list, { date: p.dinners[i].date }), p.overflow ?? []);
    if (result.error) return toast(result.error);
    savePlan({ dinners: result.dinners, overflow: result.overflow });
  },
  choose(el) {
    if (!el.value) return;
    const i = Number(el.dataset.i);
    const p = plan();
    const replacement = core.setRecipe(p.dinners, i, el.value, !recipesById()[el.value].noDouble, p.overflow ?? []);
    if (replacement.error) return toast(replacement.error);
    const result = applyDoublePreference(replacement.dinners, replacement.overflow, i, el.value);
    savePlan({ dinners: result.error ? replacement.dinners : result.dinners, overflow: result.error ? replacement.overflow : result.overflow });
    if (result.error) toast('This recipe’s usual double batch could not be scheduled around cooked dinners.');
  },
  check(el) {
    const { id, status } = el.dataset;
    const prev = store.get('check', checkId(id));
    const expected = prev ? prev.expected : stockMap()[id] || 0;
    let have = status === 'present' ? expected : 0;
    if (status === 'partial') {
      const raw = view.querySelector(`[data-partial="${CSS.escape(id)}"]`).value.replace(',', '.').trim();
      have = Number(raw);
      if (raw === '' || !(have >= 0)) return toast('Type how much you have first.');
    }
    setStock(id, have);
    store.put('check', checkId(id), { id: checkId(id), status, have, expected });
  },
  tick: (el) => (el.checked ? store.put('tick', el.dataset.id, { id: el.dataset.id }) : store.remove('tick', el.dataset.id)),
  selectall(el) {
    const shop = el.dataset.shop;
    const items = core.shoppingList(need(), stockMap(), ingredients())[shop];
    const extras = store.all('extra').filter((e) => e.shop === shop);
    const allSelected = items.length + extras.length > 0
      && items.every((x) => store.get('tick', x.id))
      && extras.every((e) => e.done);
    const select = !allSelected;
    for (const x of items) {
      if (select) store.put('tick', x.id, { id: x.id });
      else store.remove('tick', x.id);
    }
    for (const e of extras) store.put('extra', e.id, { ...e, done: select });
  },
  have(el) {
    const id = el.dataset.id;
    const qty = core.roundUp(need()[id], ingredients()[id].unit);
    setStock(id, qty);
    confirmed(id, qty);
    store.remove('tick', id);
  },
  tickextra: (el) => store.put('extra', el.dataset.id, { ...store.get('extra', el.dataset.id), done: el.checked }),
  delextra: (el) => store.remove('extra', el.dataset.id),
  bought() {
    const lists = core.shoppingList(need(), stockMap(), ingredients());
    const ticked = [...lists.market, ...lists.super].filter((x) => store.get('tick', x.id));
    const done = store.all('extra').filter((e) => e.done);
    if (!ticked.length && !done.length) return toast('Tick the items you bought first.');
    const stock = stockMap();
    for (const x of ticked) {
      const qty = (stock[x.id] || 0) + x.qty;
      setStock(x.id, qty);
      confirmed(x.id, qty);
    }
    for (const t of store.all('tick')) store.remove('tick', t.id);
    for (const e of done) store.remove('extra', e.id);
    toast(`${ticked.length + done.length} item(s) done.`);
  },
  async copy() {
    const lists = core.shoppingList(need(), stockMap(), ingredients());
    const text = [['market', 'MARKET'], ['super', 'SUPERMARKET']].map(([k, t]) => [t, ...lists[k].map((x) => `- ${x.name}: ${fmt(x.qty, x.unit)}`), ...store.all('extra').filter((e) => e.shop === k).map((e) => `- ${e.name}`)].join('\n')).join('\n\n');
    try { await navigator.clipboard.writeText(text); toast('Lists copied.'); } catch { toast('Copying is not allowed in this browser.'); }
  },
  qty(el) {
    const q = Number(el.value.replace(',', '.'));
    if (el.value.trim() === '' || !(q >= 0)) return toast('Enter a number.');
    setStock(el.dataset.id, q);
  },
  delstock: (el) => store.remove('stock', el.dataset.id),
  delspend: (el) => { if (confirm('Delete this shop?')) store.remove('spend', el.dataset.id); },
  delrecipe(el) {
    const id = el.dataset.id;
    if (plan()?.dinners.some((d) => d.recipeId === id && !d.cooked)) return toast('This recipe is in this week’s plan. Swap it out first.');
    if (!confirm('Delete this recipe?')) return;
    store.remove('recipe', id);
    store.remove('veto', id);
    if (draft.id === id) draft = { ...EMPTY_DRAFT };
  },
  editrecipe(el) {
    const r = recipesById()[el.dataset.id];
    const ing = ingredients();
    const ahead = r.prep.filter((x) => x.ahead);
    const rest = [...r.prep.filter((x) => !x.ahead), ...r.cook];
    const total = (list) => list.reduce((t, x) => t + x.minutes, 0);
    draft = {
      id: r.id, name: r.name, description: r.description ?? '', diet: r.diet, carb: r.carb, protein: r.protein, spice: r.spice,
      ingredients: Object.entries(r.ingredients).map(([id, q]) => `${q}${ing[id].unit === 'pcs' ? '' : ` ${ing[id].unit}`} ${ing[id].name}`).join('\n'),
      aheadText: ahead.map((x) => x.text).join('\n'), aheadMin: total(ahead) || '',
      cookText: rest.map((x) => x.text).join('\n'), cookMin: total(rest),
    };
    window.scrollTo(0, 0);
  },
  cleardraft() { draft = { ...EMPTY_DRAFT }; newKinds = {}; },
  point: (el) => toast(el.dataset.label),
  sync: () => store.sync().then(() => toast('Synced.'), (e) => toast(e.message)).then(render),
  signout: () => store.signOut(),
  export() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([store.export()], { type: 'application/json' }));
    a.download = `kookora-backup-${iso(new Date())}.json`;
    a.click();
  },
  async import(el) {
    try { store.import(await el.files[0].text()); toast('Backup restored.'); render(); } catch (e) { toast(e.message); }
  },
};

const forms = {
  generate: (f) => { if (!plan() || confirm('Replace the current week?')) return generate(f.start, Math.min(7, Math.max(1, Number(f.count) || 7))); },
  extra: (f, el) => { const id = uid(); store.put('extra', id, { id, name: f.name.trim(), shop: el.dataset.shop, done: false }); },
  stock(f) {
    const q = Number(f.qty.replace(',', '.'));
    if (!(q >= 0)) return toast('Enter a number.');
    setStock(f.id, q);
  },
  spend(f) {
    const s = { id: uid(), at: Date.now(), date: f.date };
    for (const k of ['market', 'grocery', 'marketVoucher', 'groceryVoucher']) s[k] = core.parseMoney(f[k]);
    const error = core.validateSpend(s) || (s.marketVoucher + s.groceryVoucher > Math.max(0, balance()) ? 'That is more than your voucher balance. Add vouchers or correct the balance first.' : null);
    if (error) { toast(error); return false; }
    store.put('spend', s.id, s);
    toast(`Saved. ${euro(s.market + s.grocery - s.marketVoucher - s.groceryVoucher)} from the bank account.`);
  },
  topup: (f) => ledger('topup', f.amount),
  setbalance: (f) => ledger('set', f.amount),
  settings(f) {
    store.put('settings', 'main', Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Number(v)])));
    toast('Saved.');
  },
  recipe() {
    const lines = draftLines();
    const fail = (message) => { toast(message); return false; };
    const description = draft.description.trim();
    const sentences = description.match(/[.!?](?=\s|$)/g) ?? [];
    if (!description) return fail('Add a short description.');
    if (sentences.length > 2) return fail('Keep the description to two sentences or fewer.');
    const error = lines.find((x) => x.error);
    if (error) return fail(error.error);
    if (!lines.length) return fail('Add the ingredients.');
    const names = lines.map((x) => x.name);
    const meat = core.looksNonVegetarian([draft.name, draft.protein, ...names]);
    if (meat) return fail(`“${meat}” does not look vegetarian.`);
    const hot = core.looksSpicy(names);
    if (hot) return fail(`Leave “${hot}” out of the ingredients and put it under spice.`);
    const added = {};
    const items = lines.map((x) => {
      if (x.ing) return { ...x, ing: x.ing };
      const key = x.name.toLowerCase();
      const [, shop, group] = KINDS[newKinds[key] || 'super'];
      added[key] ||= { id: `x-${uid()}`, name: x.name, unit: x.unit, shop, group };
      return { ...x, ing: added[key] };
    });
    if (items.some((x) => x.unit !== x.ing.unit)) return fail('Use the same unit for an ingredient on every line.');
    if (!items.some((x) => x.ing.group === 'Vegetables' || ['peas', 'sweetcorn', 'passata', 'tomatotin'].includes(x.ing.id))) {
      return fail('Add at least one vegetable. For a new one, pick “a vegetable” next to it.');
    }
    if (draft.diet === 'vegan') {
      const animal = names.find((n) => /\b(eggs?|milk|butter|yoghurt|yogurt|cheese|feta|mozzarella|ricotta|halloumi|cream|honey|pesto)\b/i.test(n) && !/vegan|coconut|peanut|oat|soy|plant/i.test(n));
      if (animal) return fail(`“${animal}” is not vegan. Choose vegetarian instead.`);
    }
    for (const ing of Object.values(added)) store.put('ingredient', ing.id, ing);
    const quantities = {};
    for (const x of items) quantities[x.ing.id] = (quantities[x.ing.id] || 0) + x.qty;
    // Spread the minutes over the steps so the totals stay exact.
    const steps = (text, minutes) => {
      const list = String(text).split('\n').map((t) => t.trim()).filter(Boolean);
      if (!list.length && minutes) list.push('Prepare the ingredients.');
      return list.map((t, i) => ({ text: t, minutes: Math.floor(minutes / list.length) + (i < minutes % list.length ? 1 : 0) }));
    };
    const id = draft.id || `own-${uid()}`;
    store.put('recipe', id, {
      id, name: draft.name.trim(), description, diet: draft.diet, carb: draft.carb.trim(), protein: draft.protein.trim(), spice: draft.spice.trim(),
      ingredients: quantities,
      prep: steps(draft.aheadText, Math.round(Number(draft.aheadMin)) || 0).map((s) => ({ ...s, ahead: true })),
      cook: steps(draft.cookText, Math.round(Number(draft.cookMin))),
    });
    draft = { ...EMPTY_DRAFT };
    newKinds = {};
    toast('Recipe saved.');
  },
  signin: (f) => store.signIn(f.email, f.password).then(() => { toast('Signed in.'); render(); }, (e) => { toast(e.message); }),
};

function ledger(type, text) {
  const amount = core.parseMoney(text);
  if (!Number.isFinite(amount) || text.trim() === '') { toast('Enter an amount like 160 or 42,50.'); return false; }
  const id = uid();
  store.put('voucher', id, { id, type, amount, at: Date.now() });
}

// ---------- wiring ----------
function render() {
  view.innerHTML = views[tab]();
  document.getElementById('tabs').innerHTML = TABS.map(([id, label]) => `<button data-act="go" data-tab="${id}" class="${id === tab ? 'on' : ''}">${label}</button>`).join('');
  document.getElementById('status').textContent = !store.remote ? 'This device only' : !store.signedIn ? 'Not signed in' : store.pending ? 'Waiting to sync' : 'Synced';
}

let syncTimer;
function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => store.sync().then((ran) => { if (ran) document.getElementById('status').textContent = store.pending ? 'Waiting to sync' : 'Synced'; }, () => {}), 800);
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  // Inputs, selects and file pickers act on "change" instead.
  if (!el || el.matches('select, input:not([type=checkbox])')) return;
  const act = el.dataset.act;
  actions[act]?.(el);
  if (!['export', 'copy', 'point', 'sync', 'addproduce'].includes(act)) render();
  scheduleSync();
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el.matches('select[data-act], input[data-act]:not([type=checkbox])') || el.dataset.act === 'suggest') return;
  actions[el.dataset.act]?.(el);
  if (el.type !== 'file') render();
  scheduleSync();
});
// Keep what is typed in the recipe form, so switching tabs does not lose it.
function remember(e) {
  const el = e.target;
  if (el.dataset.kind) { newKinds[el.dataset.kind] = el.value; return; }
  if (!el.closest('[data-form="recipe"]') || !el.name) return;
  draft[el.name] = el.value;
  if (el.name === 'ingredients') document.getElementById('preview').innerHTML = preview();
}
document.addEventListener('input', remember);
document.addEventListener('change', remember);
// Suggest paying the grocery shop with vouchers first, and show the split while typing.
document.addEventListener('input', (e) => {
  const form = e.target.closest('[data-form="spend"]');
  if (!form) return;
  const el = form.elements;
  if (e.target === el.groceryVoucher) el.groceryVoucher.dataset.manual = '1';
  if (e.target === el.grocery && !el.groceryVoucher.dataset.manual) {
    const v = Math.min(core.parseMoney(el.grocery.value) || 0, Math.max(0, balance()));
    el.groceryVoucher.value = v ? (v / 100).toFixed(2) : '';
  }
  const [m, mv, g, gv] = ['market', 'marketVoucher', 'grocery', 'groceryVoucher'].map((k) => core.parseMoney(el[k].value) || 0);
  document.getElementById('split').textContent = `Vouchers ${euro(mv + gv)} · Bank ${euro(m + g - mv - gv)} · Vouchers left afterwards ${euro(balance() - mv - gv)}`;
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const ok = forms[form.dataset.form](Object.fromEntries(new FormData(form)), form);
  if (ok !== false && form.dataset.form !== 'signin') render();
  scheduleSync();
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(); });
window.addEventListener('online', scheduleSync);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
scheduleSync();
