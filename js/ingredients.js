// One unit per ingredient, so quantities can always be added up without conversions.
// shop: 'market' = fresh fruit & veg, 'super' = supermarket. group = shop section.
const def = (shop, group, list) => list.map(([id, name, unit]) => ({ id, name, unit, shop, group }));

export const INGREDIENTS = [
  ...def('market', 'Vegetables', [
    ['onion','Onions','pcs'],['garlic','Garlic','clove'],['carrot','Carrots','pcs'],['courgette','Courgettes','pcs'],
    ['pepper','Bell peppers','pcs'],['tomato','Tomatoes','pcs'],['spinach','Fresh spinach','g'],['broccoli','Broccoli','pcs'],
    ['cauliflower','Cauliflower','pcs'],['sweetpotato','Sweet potatoes','g'],['potato','Potatoes','g'],['leek','Leeks','pcs'],
    ['mushroom','Mushrooms','g'],['aubergine','Aubergines','pcs'],['squash','Butternut squash','g'],['cucumber','Cucumbers','pcs'],
    ['lettuce','Lettuce','pcs'],['springonion','Spring onions','pcs'],['greenbean','Green beans','g'],['celery','Celery','stalk'],
    ['ginger','Fresh ginger','cm'],
    ['kale','Kale','g'],['sprouts','Brussels sprouts','g'],['parsnip','Parsnips','pcs'],['celeriac','Celeriac','g'],
    ['chicory','Chicory','pcs'],['redcabbage','Red cabbage','g'],['beetroot','Cooked beetroot','g'],
  ]),
  ...def('market', 'Fruit & herbs', [['lemon','Lemons','pcs'],['lime','Limes','pcs'],['avocado','Avocados','pcs'],['apple','Apples','pcs'],['basil','Fresh basil','bunch'],['coriander','Fresh coriander','bunch']]),
  ...def('super', 'Tins & jars', [
    ['tomatotin','Chopped tomatoes (400 g)','tin'],['passata','Passata','ml'],['coconutmilk','Coconut milk (400 ml)','tin'],
    ['chickpeas','Chickpeas (400 g)','tin'],['kidneybeans','Kidney beans (400 g)','tin'],['blackbeans','Black beans (400 g)','tin'],
    ['whitebeans','White beans (400 g)','tin'],['sweetcorn','Sweetcorn (300 g)','tin'],['tomatopaste','Tomato purée','tbsp'],
    ['peanutbutter','Peanut butter, smooth','tbsp'],['pesto','Vegetarian pesto','tbsp'],
  ]),
  ...def('super', 'Pasta, rice & grains', [
    ['pasta','Pasta','g'],['spaghetti','Spaghetti','g'],['rice','Rice','g'],['risotto','Risotto rice','g'],['couscous','Couscous','g'],
    ['noodles','Egg-free noodles','g'],['redlentils','Red lentils','g'],['greenlentils','Green or brown lentils','g'],['lasagne','Lasagne sheets','g'],['flour','Plain flour','g'],
  ]),
  ...def('super', 'Fridge', [
    ['egg','Eggs','pcs'],['milk','Milk','ml'],['butter','Butter','g'],['yoghurt','Plain yoghurt','g'],['cheddar','Grated cheese (vegetarian)','g'],
    ['hardcheese','Italian-style hard cheese (vegetarian)','g'],['feta','Feta','g'],['mozzarella','Mozzarella','g'],['ricotta','Ricotta','g'],
    ['halloumi','Halloumi','g'],['tofu','Firm tofu','g'],['gnocchi','Gnocchi','g'],['pastry','Puff pastry','roll'],
  ]),
  ...def('super', 'Bread & wraps', [['wraps','Tortilla wraps','pcs'],['pitta','Pitta breads','pcs'],['bread','Bread','slice']]),
  ...def('super', 'Freezer', [
    ['peas','Frozen peas','g'],['veggiesausage','Vegan sausages','pcs'],['soyburger','Soy burger patties','pcs'],
    ['quornmince','Quorn mince (vegetarian)','g'],['veganmince','Vegan mince','g'],
  ]),
  ...def('super', 'Seasoning & oils', [
    ['oil','Olive oil','tbsp'],['stock','Low-salt vegetable stock cubes','pcs'],['soysauce','Reduced-salt soy sauce','tbsp'],
    ['cumin','Ground cumin','tsp'],['paprika','Sweet paprika','tsp'],['currymild','Mild curry powder','tsp'],['oregano','Dried oregano','tsp'],['cinnamon','Cinnamon','tsp'],
  ]),
];
