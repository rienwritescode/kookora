// Belgian seasons (fresh or from storage), month numbers 1-12.
// Based on the calendar published by the city of Kortrijk: https://kortrijk.be/media/87175/download
// (garlic is added as year-round). Seasons shift with the weather: edit freely.
const range = (from, to) => Array.from({ length: ((to - from + 12) % 12) + 1 }, (_, i) => ((from - 1 + i) % 12) + 1);
const ALL = range(1, 12);

// Keys are ingredient ids. Anything not listed (imports, herbs, tins, frozen) is never judged.
export const SEASONS = {
  onion: ALL, garlic: ALL, carrot: ALL, potato: ALL, leek: ALL, mushroom: ALL,
  courgette: range(7, 11), pepper: range(7, 10), tomato: range(6, 10), spinach: range(3, 10), broccoli: range(6, 11),
  cauliflower: range(3, 11), aubergine: range(7, 10), squash: range(8, 4), cucumber: range(7, 10), lettuce: range(5, 10),
  greenbean: range(6, 10), celery: range(7, 11),
  kale: range(10, 3), sprouts: range(10, 3), parsnip: range(10, 3), celeriac: range(8, 3), chicory: range(10, 4),
  redcabbage: range(7, 3), beetroot: ALL, apple: range(8, 3),
};

// For the "in season" overview, including produce the built-in recipes do not use.
export const PRODUCE = {
  veg: [
    ['Carrots', ALL], ['Leeks', ALL], ['Onions', ALL], ['Potatoes', ALL], ['Mushrooms', ALL], ['Beetroot', ALL],
    ['Pumpkin and squash', range(8, 4)], ['Brussels sprouts', range(10, 3)], ['Kale', range(10, 3)], ['Parsnips', range(10, 3)],
    ['Celeriac', range(8, 3)], ['Chicory', range(10, 4)], ['Lamb’s lettuce', range(10, 3)], ['Red cabbage', range(7, 3)], ['Savoy cabbage', range(6, 3)],
    ['Asparagus', range(5, 6)], ['Peas', range(5, 7)], ['Courgettes', range(7, 11)], ['Tomatoes', range(6, 10)], ['Bell peppers', range(7, 10)],
    ['Aubergines', range(7, 10)], ['Cucumbers', range(7, 10)], ['Broccoli', range(6, 11)], ['Cauliflower', range(3, 11)],
    ['Spinach', range(3, 10)], ['Lettuce', range(5, 10)], ['Green beans', range(6, 10)], ['Fennel', range(6, 11)],
  ],
  fruit: [
    ['Apples', [...range(8, 3)]], ['Pears', range(8, 2)], ['Rhubarb', range(3, 7)], ['Strawberries', range(4, 8)], ['Cherries', range(6, 8)],
    ['Raspberries', range(6, 10)], ['Redcurrants', range(6, 7)], ['Blackberries', range(7, 10)], ['Plums', range(8, 9)], ['Grapes', range(8, 11)],
  ],
};

export const monthOf = (date) => Number(date.slice(5, 7));
export const inSeason = (id, month) => (SEASONS[id] ? SEASONS[id].includes(month) : null);
export const produceFor = (month) => Object.fromEntries(Object.entries(PRODUCE).map(([kind, list]) => [kind, list.filter(([, m]) => m.includes(month)).map(([n]) => n)]));

/** Ingredient ids of a recipe that are out of season, and those in a limited season right now. */
export function seasonOf(recipe, month) {
  const ids = Object.keys(recipe.ingredients).filter((id) => SEASONS[id]);
  return { out: ids.filter((id) => !SEASONS[id].includes(month)), peak: ids.filter((id) => SEASONS[id].length < 12 && SEASONS[id].includes(month)) };
}
