# Table Talk

A family conversation card game for the phone. 250 questions, one big cream card at a time. Optionally name who answers each card. Installs to the iPhone Home Screen and works offline. No account, no build step, no backend.

Live: https://vos-table-talk.netlify.app — open it in Safari, tap Share, then **Add to Home Screen**.

Made by Jeff Vos.

## How it plays

- On first launch, a short splash (“Table Talk / Made by Jeff Vos”) fades into **setup**: pick how many players (2–10), enter a name for each, and tap **Start**. Or choose **Play without names**.
- Existing phones that already have a saved player list (including the original four-person family list) skip setup and keep those names.
- **New game / Change players** in Settings opens setup again. Deck progress, favorites, and removed cards are kept; the turn order starts fresh.
- **With names:** each card is for one person only (shown as “Jamie, you’re up”). Players come up in shuffled rounds, so everyone gets about the same number of turns and nobody goes twice in a row. **Pass, new card** keeps that player’s turn and draws a different question; the passed question goes back into the unused deck. **Tap the card** or **Next** after answering moves to the next player. **Swipe left** does the same; **swipe right** or **Back** restores the previous card and its player.
- **Without names:** cards show just the question. Pass and Next simply draw a new card (Pass still returns the unused question to the deck).
- No repeats until the whole deck is drawn; the counter (e.g. `37 / 250`) shows progress, and it reshuffles itself when the deck runs out. **Reshuffle** restarts the deck by hand.
- **Category** button (top right): All, Favorites, Who’s Most Likely, Funny, Memories, What If, Food & Travel, Pop Culture, Heartfelt.
- **Favorite** star saves a card; pick Favorites in the category sheet to play only those.
- **Remove card** (trash, at the bottom of the card): after a confirm, that question is taken out of the deck on this phone. The same player (if you are using names) gets a new card, and the counter total drops (e.g. `1 / 249`). Removals are stored as a list of question ids in `localStorage`, so they survive refresh and future redeploys (as long as those ids stay the same).
- **Settings** (top left): change players, and a **Removed cards** list so you can restore one or restore all.

Progress, favorites, player setup, and removed-card ids live in `localStorage` (key `vos-table-talk.v1`). Safari and the Home Screen app keep separate copies.

## Add or edit questions

All questions are in `public/questions.json`:

```json
{ "id": 251, "category": "Funny", "text": "What's the most ridiculous thing we've ever argued about?" }
```

- `id`: a stable unique number (currently 1–250). Never reuse an old id — favorites, progress, and removed cards all point at ids, so a reused id would resurrect the wrong question. Use the next unused number for new cards. These ids were in the file from the start; do not renumber them.
- `category`: any text. Existing ones are `Who's Most Likely`, `Funny`, `Memories`, `What If`, `Food & Travel`, `Pop Culture`, `Heartfelt`. A new category name shows up in the filter automatically.
- `text`: the question. Plain straight quotes are fine; the app turns them into curly ones. Keep it under about 130 characters so it stays big on the card. Don’t put specific family names in the questions; the app names who answers separately.
- The counter and total update on their own from this file, minus any cards the family has removed on the phone. Deleting a question from the JSON is also safe; saved progress and removals for that id are ignored.

After editing, bump `CACHE` in `public/sw.js` (e.g. `vos-table-talk-v6`) so phones pick up the new list, then redeploy.

## Redeploy

The site is plain static files in `public/`. Netlify project: `vos-table-talk` (team jeff-5abkmvm, account jeff@jeffvos.com), linked in `.netlify/state.json`. The public site URL stays `https://vos-table-talk.netlify.app` so existing Home Screen installs keep working.

```bash
cd /workspace/family-cards-app
netlify deploy --prod --dir public --site 246fd2c6-ff3d-44af-9377-da51c13e155c
```

Test locally with `cd public && python3 -m http.server 8765`, then open http://localhost:8765.

## Files

- `public/index.html`, `style.css`, `app.js`: the app (including the launch splash and player setup).
- `public/questions.json`: the questions.
- `public/sw.js`: offline cache (network first, cache fallback).
- `public/manifest.webmanifest`, `public/icons/`: install metadata. Regenerate icons with `python3 scripts/icons.py` (Pillow).
- `public/og.png`: 1200×630 image for Facebook and Twitter link previews. `public/splash/` holds iOS `apple-touch-startup-image` assets. Regenerate both with `python3 scripts/brand-images.py`.
- `public/fonts/`: Source Serif Pro (question text) and DM Sans (labels), subset and self-hosted so it works offline.
- `screenshots-preview/`: mobile screenshots.
