# Kookora

Weekly vegetarian and vegan meal planning, pantry stock, two shopping lists (market and supermarket), meal vouchers and food spend.

## The weekly routine
1. **Week**: choose the first dinner date and generate. For each dinner you can:
   - **Cook double**: the next day becomes leftovers, later dinners shift forward, and dinners beyond the planned week are restored if you undo. The shopping lists use double quantities.
     After a double batch is marked cooked, that recipe will default to a double batch in later plans.
   - **Not this week**: replaced now, and can come back another week.
   - **Children don't like it**: never suggested again, until you allow it under Recipes.
   - **Swap** or choose a recipe yourself.
2. **Stock check**: confirm what the app thinks you have: there, missing, or only some of it.
3. **Shopping**: use the market and supermarket lists. Tick items, then "Put ticked items into stock".
4. **Spend**: record what each shop cost and how much was paid with vouchers.
5. During the week, tap **Mark as cooked** so ingredients are taken out of stock.
6. Give recipes a thumbs up or down at the bottom of their cards. Cooked recipes and one-time thumbs-up ratings are favoured in later plans; thumbs-down recipes are excluded until allowed again under Recipes.

First time only: enter what is already at home under **Pantry**.

## Seasons
The app uses today's date to show what is in season in Belgium, and the dinner dates to favour seasonal recipes. Out-of-season produce is flagged, not banned. The recipe collection includes a set of winter dishes. Edit the months in `js/season.js`.

## Run locally
    npm start        # then open http://localhost:8000
    npm test

## Publish (GitHub Pages)
Repository **Settings → Pages → Deploy from a branch → main / (root)**. Open the address on your phone and choose "Add to Home Screen".

## Sync between devices (Supabase)
1. Create a project at supabase.com (an EU region is closest).
2. In the SQL editor, run `supabase/schema.sql`.
3. Under Authentication, add one user for your household (email and password), then **turn off new sign-ups**.
4. Copy the project URL and the `anon public` key into `config.js` and commit. Never commit the `service_role` key.
5. On each device: Settings → Sign in with the household account.

Sign in on the device that already holds your data first. If two devices change the same item, the one that syncs last wins.

Free Supabase projects are paused after a week of low activity. If sync stops working, resume the project in the Supabase dashboard; the app keeps working on each device meanwhile.

GitHub Pages on a free GitHub account needs a public repository. Your pantry and spending are not stored in the repository.

## Good to know
- Recipes are in `js/recipes.js`, ingredients in `js/ingredients.js`. Add your own in the app under **Recipes**: type one ingredient per line.
- Quantities are what recipes need, not shop pack sizes.
- Download a backup now and then (Settings).
