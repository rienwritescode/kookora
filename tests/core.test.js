import test from 'node:test';
import assert from 'node:assert/strict';
import * as core from '../js/core.js';
import * as season from '../js/season.js';
import { RECIPES } from '../js/recipes.js';
import { INGREDIENTS } from '../js/ingredients.js';
import { createStore } from '../js/store.js';

const ing = Object.fromEntries(INGREDIENTS.map((i) => [i.id, i]));
const byId = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

test('recipes are well formed, balanced and chilli-free', () => {
  assert.equal(new Set(RECIPES.map((r) => r.id)).size, RECIPES.length);
  const animal = ['egg', 'milk', 'butter', 'yoghurt', 'cheddar', 'hardcheese', 'feta', 'mozzarella', 'ricotta', 'halloumi', 'pesto'];
  for (const r of RECIPES) {
    for (const id of Object.keys(r.ingredients)) assert.ok(ing[id], `${r.id}: unknown ${id}`);
    assert.ok(r.carb && r.protein && r.spice, r.id);
    assert.ok(Object.keys(r.ingredients).some((i) => ing[i].group === 'Vegetables' || i === 'peas'), `${r.id} has no veg`);
    if (r.diet === 'vegan') assert.ok(!Object.keys(r.ingredients).some((i) => animal.includes(i)), `${r.id} not vegan`);
    assert.ok(!/chilli(?! )/i.test(r.name));
    assert.ok(core.recipeTimes(r).onDay > 0);
  }
});

test('every built-in recipe has a description of at most two sentences', () => {
  for (const r of RECIPES) {
    assert.ok(r.description?.trim(), `${r.id}: missing description`);
    const sentences = r.description.match(/[.!?](?:\s|$)/g) ?? [];
    assert.ok(sentences.length <= 2, `${r.id}: description has more than two sentences`);
  }
});

test('at least half the built-in recipes include a meat substitute', () => {
  const substitutes = new Set(['veggiesausage', 'soyburger', 'quornmince', 'veganmince']);
  const count = RECIPES.filter((r) => Object.keys(r.ingredients).some((id) => substitutes.has(id))).length;
  assert.ok(count >= Math.ceil(RECIPES.length / 2), `${count} of ${RECIPES.length} recipes use a meat substitute`);
});

test('portions scale with settings', () => {
  assert.equal(core.scaleFactor(core.DEFAULT_SETTINGS), 1);
  assert.equal(core.scaleFactor({ adults: 2, children: 2, childPortion: 1 }), 4 / 3);
});

test('shopping list subtracts stock, splits shops, skips cooked dinners', () => {
  const need = core.needs([{ recipeId: 'chickpea-curry' }, { recipeId: 'veg-chilli', cooked: {} }], byId, core.DEFAULT_SETTINGS);
  assert.equal(need.chickpeas, 2);
  const lists = core.shoppingList(need, { chickpeas: 1, rice: 1000 }, ing);
  assert.equal(lists.super.find((x) => x.id === 'chickpeas').qty, 1);
  assert.ok(!lists.super.some((x) => x.id === 'rice'));
  assert.ok(lists.market.some((x) => x.id === 'spinach'));
});

test('weekly pick has no duplicates and prefers fresh choices', () => {
  const week = core.pickRecipes(RECIPES, 7, { recent: ['mild-dal'], rng: () => 0.5 });
  assert.equal(new Set(week.map((r) => r.id)).size, 7);
  assert.ok(!week.some((r) => r.id === 'mild-dal'));
});

test('cooking and one thumbs up increase a recipe score without overpowering recency', () => {
  const pair = RECIPES.slice(0, 2).map((r, i) => ({ ...r, id: `test-${i}`, carb: 'same', protein: 'same' }));
  const pick = (options) => core.pickRecipes(pair, 1, { rng: () => 0, ...options })[0].id;
  assert.equal(pick({ cookedCounts: { 'test-1': 1 } }), 'test-1');
  assert.equal(pick({ cookedCounts: { 'test-0': 1000 }, thumbsUp: ['test-1'] }), 'test-1');
  assert.equal(pick({ cookedCounts: { 'test-1': 1000 }, thumbsUp: ['test-1'], recent: ['test-1'] }), 'test-0');
});

test('remembered double portions fill two evenings with a leftover', () => {
  const pair = RECIPES.slice(0, 2).map((r, i) => ({ ...r, id: `test-${i}`, carb: 'same', protein: 'same' }));
  const dinners = core.pickDinners(pair, 3, { doubleIds: ['test-0'], rng: () => 0 });
  assert.deepEqual(dinners, [
    { recipeId: 'test-0', double: true },
    { recipeId: 'test-0', leftover: true },
    { recipeId: 'test-1' },
  ]);
});

test('voucher balance replays top-ups, corrections and spends', () => {
  const ledger = [{ at: 1, type: 'topup', amount: 16000 }, { at: 3, type: 'set', amount: 10000 }, { at: 5, type: 'topup', amount: 500 }];
  const spend = (at, v) => ({ at, marketVoucher: 0, groceryVoucher: v });
  assert.equal(core.voucherBalance(ledger, [spend(2, 3000), spend(4, 2500)]), 8000);
});

test('money parsing and validation', () => {
  assert.equal(core.parseMoney('€ 42,50'), 4250);
  assert.equal(core.parseMoney(''), 0);
  assert.ok(Number.isNaN(core.parseMoney('-3')));
  assert.ok(core.validateSpend({ market: 100, grocery: 0, marketVoucher: 200, groceryVoucher: 0 }));
});

test('monthly totals include empty months and split vouchers from bank', () => {
  const s = (date, grocery, v) => ({ date, market: 1000, grocery, marketVoucher: 0, groceryVoucher: v });
  const m = core.monthlyTotals([s('2026-11-02', 5000, 4000), s('2027-01-02', 2000, 0)]);
  assert.deepEqual(m.map((x) => x.month), ['2026-11', '2026-12', '2027-01']);
  assert.equal(m[0].voucher, 4000);
  assert.equal(m[0].bank, 2000);
});

test('obvious meat is rejected', () => {
  assert.equal(core.looksNonVegetarian(['Rice', 'Chicken thighs']), 'Chicken thighs');
  assert.equal(core.looksNonVegetarian(['Vegan sausages', 'Chickpeas']), undefined);
  assert.equal(core.looksNonVegetarian(['Quorn mince (vegetarian)', 'Soy burger patties', 'Vegan mince']), undefined);
});

test('two devices sync through a shared backend', async () => {
  const db = new Map();
  const fetchFn = async (url, opts = {}) => {
    let body = {};
    if (url.includes('/auth/')) body = { access_token: 'a', refresh_token: 'r', expires_in: 3600, user: { id: 'u' } };
    else if (opts.method === 'POST') for (const r of JSON.parse(opts.body)) db.set(`${r.collection}/${r.id}`, r);
    else body = [...db.values()].map(({ collection, id, data, deleted }) => ({ collection, id, data, deleted }));
    return { ok: true, json: async () => body };
  };
  const device = () => {
    const m = new Map();
    return createStore({ storage: { getItem: (k) => m.get(k), setItem: (k, v) => m.set(k, v) }, config: { url: 'x', anonKey: 'y' }, fetchFn });
  };
  const a = device(), b = device();
  await a.signIn('e', 'p'); await b.signIn('e', 'p');
  a.put('stock', 'rice', { id: 'rice', qty: 500 });
  await a.sync(); await b.sync();
  assert.equal(b.get('stock', 'rice').qty, 500);
  b.remove('stock', 'rice');
  await b.sync(); await a.sync();
  assert.equal(a.get('stock', 'rice'), undefined);
});

test('double portions turn the next day into leftovers and can be undone', () => {
  const week = [{ date: '2026-12-31', recipeId: 'mild-dal' }, { date: '2027-01-01', recipeId: 'minestrone' }];
  const on = core.setDouble(week, 0, true).dinners;
  assert.ok(on[0].double && on[1].leftover);
  assert.equal(core.needs(on, byId, core.DEFAULT_SETTINGS).redlentils, 440);
  assert.deepEqual(core.setDouble(on, 0, false).dinners.map((d) => d.recipeId), ['mild-dal', 'minestrone']);
  const swapped = core.setRecipe(on, 0, 'veg-chilli');
  assert.equal(swapped[1].recipeId, 'veg-chilli');
  const single = core.setRecipe(on, 0, 'fried-rice', false);
  assert.ok(!single[0].double && !single[1].leftover);
  const last = core.setDouble(week, 1, true).dinners;
  assert.equal(last[2].date, '2027-01-02');
  assert.equal(core.setDouble(last, 1, false).dinners.length, 2);
  assert.ok(core.setDouble(on, 1, true).error);
});

test('typed ingredient lines are understood', () => {
  const p = (l) => core.parseIngredientLine(l, INGREDIENTS);
  assert.equal(p('250 g pasta').ing.id, 'pasta');
  assert.equal(p('0,5 kg potatoes').qty, 500);
  assert.equal(p('2 tins of chickpeas').ing.id, 'chickpeas');
  assert.equal(p('2 cloves garlic').ing.id, 'garlic');
  assert.equal(p('1 ½ courgettes').qty, 1.5);
  assert.equal(p('1/2 lemon').qty, 0.5);
  assert.equal(p('200 g frozen peas').ing.id, 'peas');
  assert.equal(p('1 fennel').ing, undefined);
  assert.ok(p('200 g onions').error);
  assert.ok(p('2 rice').error);
  assert.ok(p('salt').error);
  for (const i of INGREDIENTS) assert.equal(p(`1 ${i.unit === 'pcs' ? '' : i.unit} ${i.name}`).ing?.id, i.id, i.name);
});

test('seasons follow the date, wrap over new year, and steer the week', () => {
  assert.equal(season.monthOf('2026-12-05'), 12);
  assert.equal(season.inSeason('squash', 1), true);
  assert.equal(season.inSeason('courgette', 12), false);
  assert.equal(season.inSeason('lemon', 12), null);
  for (const id of Object.keys(season.SEASONS)) assert.ok(ing[id], id);
  assert.ok(season.produceFor(12).fruit.includes('Apples'));
  let seed = 1;
  const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const outCount = (month) => {
    let n = 0;
    for (let i = 0; i < 100; i++) for (const r of core.pickRecipes(RECIPES, 7, { month, rng })) n += season.seasonOf(r, 12).out.length;
    return n;
  };
  assert.ok(outCount(12) < outCount(undefined) * 0.8);
});

test('there are at least a week of dinners with nothing out of season in each winter month', () => {
  for (const month of [12, 1, 2]) {
    assert.ok(RECIPES.filter((r) => !season.seasonOf(r, month).out.length).length >= 7, `month ${month}`);
  }
});
