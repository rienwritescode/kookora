// Pure logic: no DOM, no storage. Money is always in integer cents.
import { seasonOf } from './season.js';

export const DEFAULT_SETTINGS = { adults: 2, children: 2, childPortion: 0.5, dinners: 7 };
const BASE_PORTIONS = 3;
const WHOLE = new Set(['pcs','tin','clove','stalk','bunch','roll','slice','cm']);

export const scaleFactor = (s) => (s.adults + s.children * s.childPortion) / BASE_PORTIONS;

export function roundUp(qty, unit) {
  if (qty <= 0.0001) return 0;
  const step = WHOLE.has(unit) ? 1 : unit === 'g' || unit === 'ml' ? 10 : 0.5;
  return Math.ceil(qty / step - 1e-9) * step;
}

export function recipeTimes(r) {
  const sum = (a) => a.reduce((t, x) => t + x.minutes, 0);
  const ahead = sum(r.prep.filter((p) => p.ahead));
  const onDay = sum(r.prep.filter((p) => !p.ahead)) + sum(r.cook);
  // If nothing is done in advance, all prep happens at dinner time.
  return { ahead, onDay, total: ahead + onDay, withoutAhead: sum(r.prep) + sum(r.cook) };
}

export function needs(dinners, recipesById, settings) {
  const f = scaleFactor(settings);
  const out = {};
  for (const d of dinners) {
    if (d.cooked) continue;
    if (d.leftover) continue; // already counted in the double batch
    const r = recipesById[d.recipeId];
    if (!r) continue;
    const batches = d.double ? 2 : 1;
    for (const [id, q] of Object.entries(r.ingredients)) out[id] = (out[id] || 0) + q * f * batches;
  }
  return out;
}

/** Rows to buy: needed minus what is in stock, plus nothing for covered items. */
export function shoppingList(need, stock, ingredientsById) {
  const lists = { market: [], super: [] };
  for (const [id, n] of Object.entries(need)) {
    const ing = ingredientsById[id];
    if (!ing) continue;
    const qty = roundUp(n - (stock[id] || 0), ing.unit);
    if (qty > 0) lists[ing.shop].push({ ...ing, qty });
  }
  for (const l of Object.values(lists)) l.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
  return lists;
}

function score(r, chosen, stock, recent, cookedCounts, thumbsUp, rng, month) {
  const ids = Object.keys(r.ingredients);
  const inStock = ids.filter((i) => stock[i] > 0).length / ids.length;
  const same = (k) => chosen.filter((c) => c[k] === r[k]).length;
  const season = month ? seasonOf(r, month) : { out: [], peak: [] };
  const seasonal = season.peak.length * 0.25 - season.out.length * 0.4;
  const cooked = Math.min(0.55, Math.log2(1 + (cookedCounts[r.id] || 0)) * 0.16);
  const liked = thumbsUp.includes(r.id) ? 0.8 : 0;
  return rng() + seasonal + inStock * 0.8 + cooked + liked
    - (recent.includes(r.id) ? 1.5 : 0) - same('carb') * 0.45 - same('protein') * 0.45;
}

/** Pick `count` different recipes, favouring stock use and variety. */
export function pickRecipes(recipes, count, { stock = {}, recent = [], keep = [], exclude = [], cookedCounts = {}, thumbsUp = [], month, rng = Math.random } = {}) {
  const chosen = [...keep];
  const out = [];
  while (out.length < count) {
    const pool = recipes.filter((r) => !chosen.some((c) => c.id === r.id) && !exclude.includes(r.id));
    if (!pool.length) break;
    const best = pool.map((r) => [score(r, chosen, stock, recent, cookedCounts, thumbsUp, rng, month), r]).sort((a, b) => b[0] - a[0])[0][1];
    chosen.push(best);
    out.push(best);
  }
  return out;
}

/** Pick different recipes for `count` evenings, inserting leftovers for remembered double batches. */
export function pickDinners(recipes, count, { doubleIds = [], keep = [], ...options } = {}) {
  const chosen = [];
  const dinners = [];
  while (dinners.length < count) {
    const recipe = pickRecipes(recipes, 1, { ...options, keep: [...keep, ...chosen] })[0];
    if (!recipe) break;
    chosen.push(recipe);
    const double = doubleIds.includes(recipe.id) && !recipe.noDouble && dinners.length + 1 < count;
    const doubleId = double ? `${recipe.id}@${dinners.length}` : null;
    dinners.push({ recipeId: recipe.id, ...(double ? { double: true, doubleId } : {}) });
    if (double) dinners.push({ recipeId: recipe.id, leftover: true, doubleFor: doubleId });
  }
  return dinners;
}

/** Voucher balance: replay events in the order they were entered. */
export function voucherBalance(ledger, spends) {
  const events = [
    ...ledger.map((e) => ({ at: e.at, type: e.type, amount: e.amount })),
    ...spends.map((s) => ({ at: s.at, type: 'spend', amount: s.marketVoucher + s.groceryVoucher })),
  ].sort((a, b) => a.at - b.at);
  return events.reduce((bal, e) => (e.type === 'set' ? e.amount : e.type === 'topup' ? bal + e.amount : bal - e.amount), 0);
}

export function parseMoney(text) {
  const t = String(text).trim().replace(/[€\s]/g, '').replace(',', '.');
  if (t === '') return 0;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : NaN;
}

export function validateSpend(s) {
  if ([s.market, s.grocery, s.marketVoucher, s.groceryVoucher].some((n) => !Number.isFinite(n) || n < 0)) return 'Enter amounts like 42,50.';
  if (s.market + s.grocery === 0) return 'Enter at least one amount.';
  if (s.marketVoucher > s.market || s.groceryVoucher > s.grocery) return 'The voucher part cannot be more than the amount spent.';
  return null;
}

export function monthlyTotals(spends) {
  const m = {};
  for (const s of spends) {
    const k = s.date.slice(0, 7);
    const r = (m[k] ||= { month: k, market: 0, grocery: 0, voucher: 0, bank: 0, total: 0 });
    const v = s.marketVoucher + s.groceryVoucher;
    r.market += s.market; r.grocery += s.grocery; r.voucher += v;
    r.total += s.market + s.grocery; r.bank += s.market + s.grocery - v;
  }
  // Include empty months so trends are not distorted.
  const keys = Object.keys(m).sort();
  if (!keys.length) return [];
  const out = [];
  let [y, mo] = keys[0].split('-').map(Number);
  for (;;) {
    const k = `${y}-${String(mo).padStart(2, '0')}`;
    out.push(m[k] || { month: k, market: 0, grocery: 0, voucher: 0, bank: 0, total: 0 });
    if (k === keys.at(-1)) return out;
    if (++mo > 12) { mo = 1; y++; }
  }
}

const NOT_VEGETARIAN = /\b(chicken|beef|pork|ham|bacon|lamb|turkey|sausages?|mince|salami|chorizo|fish|salmon|tuna|cod|prawns?|shrimps?|anchov\w*|gelatine?)\b/i;
export const looksNonVegetarian = (names) => names.find((n) => NOT_VEGETARIAN.test(n) && !/\b(veggie|vegan|vegetarian|plant)/i.test(n));

const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const alignDates = (dinners) => dinners.forEach((d, i) => { d.date = addDays(dinners[0].date, i); });

/**
 * Insert a leftovers day and shift later dinners; overflow preserves shifted dinners for undo.
 * `pick(dinners)` supplies a recipe id if undoing has no shifted dinner to restore.
 */
export function setDouble(dinners, i, on, pick = () => null, overflow = []) {
  const list = dinners.map((d) => ({ ...d }));
  const deferred = [...overflow];
  const day = list[i];
  const next = list[i + 1];
  if (!day) return { error: 'This dinner is no longer in the plan.' };
  if (day.cooked) return { error: 'This dinner is already marked as cooked.' };
  if (on) {
    if (day.double || day.leftover) return { error: 'This day cannot be doubled.' };
    if (!next) {
      const doubleId = day.doubleId ?? `${day.recipeId}@${day.date}`;
      day.double = true;
      day.doubleId = doubleId;
      list.push({ date: addDays(day.date, 1), recipeId: day.recipeId, leftover: true, doubleFor: doubleId, added: true, cooked: null });
      return { dinners: list, overflow: deferred };
    }
    if (list.slice(i + 1).some((d) => d.cooked)) return { error: 'A later dinner is already marked as cooked. Change that day first.' };
    const doubleId = day.doubleId ?? `${day.recipeId}@${day.date}`;
    day.double = true;
    day.doubleId = doubleId;
    list.splice(i + 1, 0, { date: next.date, recipeId: day.recipeId, leftover: true, doubleFor: doubleId, cooked: null });
    deferred.unshift(list.pop());
    alignDates(list);
  } else if (day.double) {
    if (list.slice(i + 1).some((d) => d.cooked)) return { error: 'A later dinner is already marked as cooked. Change that day first.' };
    day.double = false;
    const matchesDouble = (d) => d.leftover && (day.doubleId ? d.doubleFor === day.doubleId : d.recipeId === day.recipeId);
    const visibleLeftover = next && matchesDouble(next);
    if (visibleLeftover) {
      list.splice(i + 1, 1);
      if (!next.added) {
        const restored = deferred.shift();
        if (restored) list.push(restored);
        else if (next.replaced) list.push({ date: next.date, recipeId: next.replaced, cooked: null });
        else {
          const recipeId = pick(list);
          if (!recipeId) return { error: 'No other recipe is available for the final day.' };
          list.push({ date: next.date, recipeId, cooked: null });
        }
      }
      alignDates(list);
    } else {
      const hiddenIndex = deferred.findIndex(matchesDouble);
      if (hiddenIndex < 0) return { error: 'The matching leftovers could not be found in this plan.' };
      deferred.splice(hiddenIndex, 1);
    }
    delete day.doubleId;
  }
  return { dinners: list, overflow: deferred };
}

/** Put another recipe on day i, preserving its shifted leftovers and week overflow. */
export function setRecipe(dinners, i, recipeId, canDouble = true, overflow = []) {
  let list = dinners.map((d) => ({ ...d }));
  let deferred = [...overflow];
  if (!list[i]) return { error: 'This dinner is no longer in the plan.' };
  if (list[i].double && !canDouble) {
    const result = setDouble(list, i, false, () => recipeId, deferred);
    if (result.error) return result;
    list = result.dinners;
    deferred = result.overflow;
  }
  list[i].recipeId = recipeId;
  if (list[i].double && list[i + 1]?.leftover) list[i + 1].recipeId = recipeId;
  return { dinners: list, overflow: deferred };
}

// ---------- typing recipes ----------
const UNIT_WORDS = {
  g: ['g', 1], gr: ['g', 1], gram: ['g', 1], grams: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], l: ['ml', 1000], litre: ['ml', 1000], litres: ['ml', 1000],
  tbsp: ['tbsp', 1], tsp: ['tsp', 1], tin: ['tin', 1], tins: ['tin', 1], can: ['tin', 1], cans: ['tin', 1], clove: ['clove', 1], cloves: ['clove', 1],
  bunch: ['bunch', 1], bunches: ['bunch', 1], slice: ['slice', 1], slices: ['slice', 1], stalk: ['stalk', 1], stalks: ['stalk', 1], roll: ['roll', 1], rolls: ['roll', 1], cm: ['cm', 1], pcs: ['pcs', 1],
};
const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
const ALIASES = { peas: 'peas', pepper: 'pepper', spinach: 'spinach', ginger: 'ginger', basil: 'basil', coriander: 'coriander', tofu: 'tofu', 'garlic clove': 'garlic', 'chickpea': 'chickpeas', 'tomato puree': 'tomatopaste' };
const normal = (name) => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/\(.*?\)/g, '').trim()
  .split(/\s+/).map((w) => w.replace(/oes$/, 'o').replace(/([^s])s$/, '$1')).join(' ');

/** One line such as "250 g pasta", "2 tins chickpeas" or "1 onion". */
export function parseIngredientLine(line, known) {
  const m = line.trim().replace(/^[-•*]\s*/, '').match(/^(\d+\s*\/\s*\d+|\d+(?:[.,]\d+)?\s*[½¼¾]?|[½¼¾])\s*(.*)$/);
  if (!m) return { error: `Start with a quantity: “${line.trim()}”` };
  let qty = m[1].includes('/') ? m[1].split('/').reduce((a, b) => a / b) : [...m[1].replace(',', '.').split(/(?=[½¼¾])/)].reduce((t, p) => t + (FRACTIONS[p.trim()] ?? Number(p)), 0);
  const words = m[2].trim().split(/\s+/);
  const first = (words[0] || '').toLowerCase().replace(/\.$/, '');
  let unit = null;
  if (words.length > 1 && Object.hasOwn(UNIT_WORDS, first)) {
    const [u, factor] = UNIT_WORDS[first];
    unit = u; qty *= factor; words.shift();
    if (words[0]?.toLowerCase() === 'of') words.shift();
  }
  const name = words.join(' ').trim();
  if (!name || !(qty > 0) || !Number.isFinite(qty)) return { error: `Could not read: “${line.trim()}”` };
  const wanted = normal(name);
  const alias = Object.entries(ALIASES).find(([k]) => normal(k) === wanted)?.[1];
  const ing = known.find((k) => normal(k.name) === wanted) || known.find((k) => k.id === alias);
  if (!ing) return { qty, unit: unit || 'pcs', name: name[0].toUpperCase() + name.slice(1) };
  // A bare number is only safe for things that are counted.
  const counted = !['g', 'ml', 'tbsp', 'tsp'].includes(ing.unit);
  if (unit ? unit !== ing.unit : !counted) return { error: `Give ${ing.name} in ${ing.unit}: “${line.trim()}”` };
  return { qty, unit: ing.unit, name: ing.name, ing };
}

export const looksSpicy = (names) => names.find((n) => /\b(chill?i(es)?|cayenne|jalape\w*|sriracha|harissa|gochujang)\b/i.test(n));
