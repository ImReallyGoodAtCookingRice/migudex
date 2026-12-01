# Prasant Baral | MIGUDEX

Run the following commands from the folder containing `server.cjs` using Node.js 22 or later and npm.

```sh
npm run setup
npm test
npm start
```

Open **http://127.0.0.1:5502**. Keep this address when returning to your saved teams and favorites. Stop the server with Ctrl+C. Windows users can also launch **Start MIGUDEX.cmd**.

## Build and refine a team

1. Open **Competitive** and choose a generation and battle format. **Playthrough** lets you choose a game and enter the resources available in your save. Switching from OU to Doubles OU opens a separate six-slot bench.
2. Select an empty slot to browse the roster. Open a sourced set or use the custom workshop. Change its moves, item and training as needed. **Check legality** tests the concrete set for this format. Add the checked build to your team.
3. Open **Type coverage**. For example, a Ground/Flying teammate supplies an Electric immunity by typing. A single teammate with two super-effective attacks counts once in the Attackers column. The offensive column models single-type targets. Dual defensive typing, historical chart changes and immunities apply to your team’s defensive columns.
4. Open **Team roles** to see the stats and moves behind the labels. Read the suggestion above the table as you edit. In singles it can identify an uncovered switch-in or a hazard problem. In doubles it considers partner turn order. In game mode it can identify a useful attacking type and point you to the chosen game’s learn methods.
5. Select a filled slot, edit the build, run its legality check and save back to that slot. **Check team** evaluates the complete bench under the selected rules, including clauses such as Species Clause.
6. Use **Save JSON** for a local backup. **Import** accepts pasted Showdown text or a versioned team JSON file. Inspect the format and current bench before replacing it. **Export Showdown** provides a text copy and download after whole-team validation.

Coverage describes base typing and selected moves. Abilities, items, transformations, weather, opponent spreads and the actual battle state can alter a matchup. Missing source sets, failed simulator checks and missing move-acquisition records each have their own explanation.

## Explore

- Search by name or number. Press `/` to focus the search box.
- Select multiple types to match all of them (Fire + Psychic includes Victini). Combine these with generation and legendary filters.
- Cards start with static artwork and animate on hover or keyboard focus. Toggle shiny artwork or disable animations. Missing animations fall back to artwork.
- Switch between Victini and Miku themes using the hero button. The transition respects reduced-motion preferences and the Disable animations setting.
- The featured hero has its own animation switch. Theme and animation choices persist on this browser.
- Click the center emblem in the decorative footer to open Miku studio. Classic, Sakura, Snow and Night change the backdrop and featured artwork. Encore plays a small animated celebration.
- The featured character uses a fixed hover area. GIFs are loaded before display; a failed animation keeps its static portrait.
- Use the random Did you know? entry and its refresh button; each entry names its Pokémon and game. Sixteen authentic entries are cached locally for offline use.
- Open a Pokémon for stats, abilities, weaknesses, its evolution family and live move information.
- Use the heart for favorites, or add up to six Pokémon to your team.
- Select two Pokémon with Compare for side-by-side base stats.
- Export your collection as JSON to keep a backup. Import merges favorites and fills available team slots.
- Use **Motion** in the header on any page. The same preference applies to theme transitions, stat bars, sprites and studio effects. The operating system’s reduced-motion setting also turns these effects off.

## Data and storage

The local snapshot contains 1,025 species across nine generations. Artwork, types, stats and evolution families work offline. PokéAPI supplies extra descriptions, moves, evolution conditions and cries while connected. API responses are cached for seven days. Fonts fall back to system fonts offline.

Favorites and teams stay in this browser on this exact site address. They are not automatically uploaded to GitHub. Use Export collection before clearing browser data or changing computers.

| What you save | Browser key | Portable file |
| --- | --- | --- |
| Pokédex favorites and six-member collection team | `prasant-fielddex-v1` | JSON with `version: 1`, `favorites` and `team` arrays of National Dex numbers. Import also accepts the original unversioned shape. |
| Competitive benches | `migudex-benches-v2` | JSON with `kind: "migudex-team"`, `version: 1`, `format` and a `team` array of concrete Showdown sets. |
| Theme, studio and motion preferences | `migudex-settings`, `migudex-hub-theme` | Retained on this browser and origin. |

Collection imports validate species numbers, merge unique favorites and fill open team slots in order. Team backups validate slot count, field types, move lists and the selected format before replacement. A team-clause conflict can be restored as a draft when its individual members pass legality. Showdown text imports require the whole team to pass.

`Pokemon Sprites/sprites-master.zip` is your original 28 GB archive, preserved locally and excluded from Git. The selected assets used by the app are in `assets/` and are backed up to the private repository.

This guide lists species in their default forms. Alternate varieties are named in live details but do not have separate searchable cards. Type weaknesses ignore abilities and battle conditions; comparisons are not battle predictions.

## Files

- `index.html` and `pokedex.html`: home and Pokédex page structure
- `styles.css`: responsive theme and animations
- `app.js`: search, collections, details and live requests
- `migu.js` / `migu.css`: theme transition, custom selects, hover sprites and decoration
- `facts.js`: cached Pokédex entries from PokéAPI
- `data.js`: local Pokémon data snapshot
- `assets/`: normal/shiny artwork and animated sprites

For maintainers, `domain/` contains team and collection rules, `data/` contains browser data clients, and `scripts/` contains the local rules and evidence services. Add generation rows in `domain/generations.js`, formats and games in `scripts/registry.cjs`, and browser source policies in `data/pokeapi.js`. Run `npm test` after each change. The README documents required source files, the HTTP contracts and the full source audit.

Data: https://github.com/PokeAPI/pokeapi and https://pokeapi.co/docs/v2
Sprites: supplied PokeAPI sprite archive.
Pokémon imagery belongs to The Pokémon Company. This is an unofficial fan project.
The Miku portrait was supplied by the user. More Miku backgrounds, chibi animations and decorations come from the expanded Miku_Collection folder. The full source library stays local; selected app assets are backed up.

github: ImReallyGoodAtCookingRice<br>
discord: imreallygoodatcookingrice

## Choose a build for the next battle

Start at **Plan a playthrough** for a game save or **Build for competition** for an exact format. Pick a Pokémon in the left roster. Read the first strategy sentence on a card, then inspect the moves and its source. **Compare build** shows the changes from your current draft. Choose another Old build to compare two suggestions. On phones, press Escape or the close button to return to the card.

In Playthrough, open **Strategy preferences**. Enter the level and any known ability, Tera type, held items, TM move names or DLC access. Leave unknown inventories blank. Enter **none** for an empty inventory. **Build now only** filters using those answers and the game’s recorded move methods. The S/V story Dragonite starts at level 55. If your save lacks the Dragon Claw TM, enter your inventory to see the Wing Attack alternative. Exact EVs and nature are later training targets.

In competitive play, choose the format first, set a battle goal, and lock any draft fields the recommendation must preserve. The workbench explains when the available data supports fewer than five strategies. **Apply to draft** runs the set check. Use the editor’s team button to save it to a slot. Check the full team for clauses involving multiple members.

**Who moves first?** is a level-50 example with Dragonite and Dragapult. Turn on Tailwind to move from 107 to 214 Speed. Use Haze to clear both Attack boosts. The side’s Tailwind stays active. Use the five links below the field to explore the story, Battle Stadium and VGC examples in their original contexts.

## Play a local battle

Open **Battle room**, choose a singles, doubles or supported historical triples format and select **CPU trainer** or **Two players · one device**. Pick a roster for each side. Generation 9 OU and Doubles OU include practice rosters. In other formats, use your saved bench or import a compatible team. The room checks both rosters and reports which side needs attention before play begins.

Choose your opening order if the format offers Team Preview. Select a move, target or switch for each active position and commit the choice. In two-player mode, use the handoff before showing the next player's choices. Read the Battle record to review turns, weather, status and the outcome. Matches are temporary. Returning to setup or refreshing ends the session. Your saved teams remain available in the workbench.
