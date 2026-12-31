# The owner's drawings

**Where this is going (owner, 2026-12-31):** drawn on paper, then rendered in 3D and rigged, not left as a flat cut-out. The cards ask for a T-pose facing forward for anything on two legs, a side view for animals, and held things drawn beside the body, so each can be split into parts and rigged by body type (`body` in the roster). First step: make one regular mob both ways, inflated from the drawing and sculpted, show the owner both in the game, and let them choose. Until then a drawing can stand in as a flat card.

The owner draws every character by hand on the "Draw the planet" page (a private claude.ai artifact, source in `page/`). The page cuts the paper away and stores a game-ready PNG and the original photo. The game uses any PNG at `mp/assets/art/<id>.png` in place of its placeholder, in 2.5D and in 3D.

## When the owner says "pull my drawings" (here, or with the page's Tell Claude button, which arrives as a comment)
1. `db_list` the artifact's `drawings` collection. Take the rows with `status: "sent"`; each has `id` (e.g. `enemy/jungle-00`), `art`, `photo` (asset ids) and `note`. `art` is null when the page could not cut the paper away: use `photo`.
2. `read_asset` each `art` and save it as `mp/assets/art/<id>.png`. Look at every picture. Most are sent without review. If the cut-out is bad, redo it from `photo`; follow the `note` (treat it as the owner's request for that drawing only).
3. Run the tests, commit with a line in `GAME-PLAN.md` §8, push the branch. Publishing to `main` needs the owner's OK.
4. Once it is live on `main`, `db_write` an `update` of the row: `status: "live"`. The card then says "In the game".

The PNG is the character's box at 8x down to the feet (enemy and NPC 256 x 288, boss 512 x 528, item 128 x 104), standing on the bottom edge, facing right. The game fits it to the box's width.

## The files
- `roster.mjs`: the list, read from the game's data and checked against it (`test/art.mjs` runs it). Rings such as "The doorstep" come from the distance at which a mob can first appear; the game has no named districts.
- `briefs-fable.json`, `briefs-opus.json`: two rival drawing ideas for each id.
- `page/looks.png`: today's placeholders, 20 to a row in roster order, 64 x 72 each.
- `page/cards.json`: roster plus briefs. Rebuild after a change of either: `node docs/art/cards.mjs`. A new character also needs a new `looks.png`, then republish `page/` to the same artifact.
