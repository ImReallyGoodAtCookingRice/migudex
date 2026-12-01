# MIGUDEX

Prasant Baral's Pokémon explorer and competitive workbench.

`main` is the current application. In the Project work checkout, numbered snapshots live beside it in `back ups`; they are local recovery copies and are not included in this GitHub source package.

## Start

On Windows, double-click `Start MIGUDEX.cmd` to open the app with automatic local checkpoints. For terminal use, install Node.js 22 or later with npm. Open the migrated project’s `main` folder, or the extracted folder containing `package.json`.

```powershell
npm run setup
npm test
npm start
```

Open **http://127.0.0.1:5502**. By default, the server listens only on this computer. The Render deployment binds to its configured public host and port. Stop a local server with Ctrl+C. Opening the HTML file directly or using a plain static Live Server does not provide the competitive API; use `npm start` for the complete app.

Setup installs the pinned dependencies inside this project's `node_modules` using the checked-in lockfile. Re-running setup repairs that installation. `node scripts/setup.cjs --check` checks the inputs without installing.

For a different external runtime, set `MIGUDEX_RUNTIME` to a dedicated folder **both during setup and whenever you start the app**. Example:

```powershell
$env:MIGUDEX_RUNTIME = 'D:\App Runtimes\migudex'
node scripts/setup.cjs
npm start
```

On macOS/Linux, setup uses local `node_modules` by default, or an external folder supplied through `MIGUDEX_RUNTIME`. A local `node_modules` installation takes precedence in the runtime loader. Dependencies are excluded from snapshots and can be reinstalled from `package-lock.json`.

## Work safely

```powershell
npm run backup -- "before changing team editor"
npm run dev
```

`npm start` and `npm run dev` both start the local server and watch `main`. After file edits settle for 10 seconds, it creates a full numbered snapshot named `back up N (automatic saved changes)`. It does not refresh the browser or restart changed server code automatically: refresh the page for frontend changes; restart the server for backend changes.

The watcher runs during either npm command. At startup it also checks for edits made while the app was closed. A normal Ctrl+C stop flushes pending edits. Multiple rapid saves form one snapshot after the quiet period. Wait for the `Saved back up ...` message before stopping the server. For an explicit completed milestone, run:

```powershell
npm test
npm run backup -- "competitive hub completed and tested"
```

Each snapshot contains the application files, source data, selected artwork, and `SNAPSHOT.json` with SHA-256 checksums. It excludes `node_modules`, `.git` and `.cache`. An interrupted copy can leave an incomplete directory; only trust a snapshot with a successful verification result. Large original asset archives remain in `05_Web`; they are not necessary to run this copied application.

```powershell
node scripts/verify-backup.cjs "../back ups/back up 1 (original polished Pokedex)"
```

Keep snapshot folders unchanged. They are recoverable versions, not working folders.

## Restore without overwriting work

1. Stop MIGUDEX and create a named backup of current `main`.
2. Verify the chosen older snapshot with `verify-backup.cjs`.
3. Copy its contents to a **new, empty sibling folder**, such as `restore-preview`, leaving `main` and the snapshot untouched.
4. Remove `SNAPSHOT.json` only from that new working copy if desired; it describes the original snapshot, not later edits.
5. For competitive versions, run setup and start from the restored copy to check it. The initial Pokédex snapshot predates the competitive server; preview that version with a static server.
6. Once verified, intentionally choose which working folder should become `main`. Preserve the previous working copy until its changes are accounted for.

The standalone Project work copy uses local numbered snapshots. The private Study Work repository covers the original checkout. For off-computer recovery of this copy, keep a separate copy of a verified snapshot and your exported browser collections.

## Competitive hub

- Search all Pokémon species and available forms within the selected generation.
- Choose a Showdown format or a main-series game era, then inspect sourced builds.
- View moves, abilities, items, natures and EV/IV spreads where that generation supports them.
- Choose alternatives or edit a build, then validate the concrete selection again.
- Use the team bench, check whole-team legality, and import/export Showdown text.
- Keep the existing Pokédex, favorites, artwork and Miku studio available through the Pokédex navigation.

The six-slot panel belongs to the selected Showdown format. Game-era mode uses that same format bench while changing advice and move-acquisition evidence. Select an occupied slot to edit its set. Every edit needs a fresh set check before saving. The team check also evaluates clauses that span multiple slots. **Save JSON** preserves a draft and **Export Showdown** produces simulator text for a team that passes.

Open **Type coverage** to see how many teammates are weak, resistant, immune or can hit a single defending type super effectively. **Team roles** explains each label using the selected generation’s stats, defensive typing and known moves. The advice changes with the mode, including switching and hazards in singles, turn order in doubles and version-specific move access in game play.

**Game-era builds are not exact cartridge obtainability proofs.** Red, Blue and Yellow have differences despite sharing generation rules. Later sibling games, trades, transfers, tutors and events may be required. BDSP, Let's Go and Legends use different rules and are not silently treated as Sword/Shield or other core game eras. Version-group move lookup, when available, is supporting information rather than a complete acquisition checker.

**Validation checks legality, not competitive success.** The selected concrete build is checked by a pinned Pokémon Showdown rules engine. It is not an endorsement of optimality or an invented win rate. Smogon slash alternatives can form invalid combinations; after changing an option, validate again. Whole-team validation is separate because clauses can reject a team composed of individually legal Pokémon. No sourced set means no sourced recommendation; the workshop remains available for custom builds.

Generation 1–2 use DVs and stat experience rather than modern IV/EV allocation; Showdown exports internally represent these differently. Gen 1 has no held items. Gen 1–2 have no abilities or natures. Older types, stats and move damage categories come from the selected generation's rules rather than the modern Pokédex.

## Data and privacy

Set data comes from **Smogon contributors via [pkmn/smogon](https://github.com/pkmn/smogon)**. `competitive-data/provenance.json` records the exact upstream revision, fetch timestamp and source URLs. Set data remains copyright Smogon and its contributors; the application is an unofficial fan project. [The source contract](https://github.com/pkmn/smogon/blob/main/data/sets/index.md) explicitly notes that source sets are not guaranteed valid on Showdown.

Rules are supplied by the pinned [Pokémon Showdown](https://github.com/smogon/pokemon-showdown) package, currently `0.11.11`. Updating data does not automatically update rules. Record and test both when upgrading.

To refresh the local nine-generation source snapshot:

```powershell
npm run backup -- "before refreshing competitive data"
npm run refresh-data
npm test
npm run backup -- "refreshed competitive data"
```

The refresh downloads all source generations from one upstream revision before replacing local source files. Keep a pre-refresh backup in case a disk write or process interruption prevents completion.

The downloaded sets, engine and selected artwork work locally without an internet connection once setup is complete. Optional web fonts fall back to system fonts. External source pages and the online Showdown service require internet. The local battle room runs offline after setup. Move acquisition uses bundled PokéAPI records with a pinned revision and per-file checksums.

Team benches and Pokédex collections are stored in the browser, tied to the site address. **Filesystem snapshots and Git commits do not capture browser storage.** Export teams and Pokédex collections before clearing browser data, switching browser profiles or moving computers. The copied app's localhost address can have separate saved data from the old study site. No account or cloud team synchronization is implemented.

## Main files

| File | Purpose |
| --- | --- |
| `index.html`, `home.js`, `hub.css` | MIGUDEX brand home and shared hub appearance |
| `pokedex.html`, existing dex scripts/styles | Preserved Pokémon explorer |
| `competitive.html`, `competitive.js` | Competitive workbench |
| `server.cjs` | Local HTTP server and API |
| `strategy-workbench.js`, `strategies.css` | Strategy cards, draft comparison, field locks and inventory |
| `scripts/recommendations.cjs`, `scripts/recommendation-access.cjs`, `scripts/recommendation-strategies.cjs` | Source selection, playthrough evidence, team fit, role diversity and validation |
| `field-preview.js`, `experience.js` | React field study and shared motion preferences |
| `battle.html`, `battle-room.js`, `battle-worker.js`, `battle-loader.js`, `scripts/battle-assets.cjs` | Local battle controls, simulator worker and locally served versioned rules modules |
| `scripts/competitive.cjs` | Generation data, builds and legality checks |
| `competitive-data/` | Pinned sourced set snapshot and provenance |
| `scripts/setup.cjs` | Reproducible rules-engine installation |
| `scripts/backup.cjs`, `scripts/verify-backup.cjs` | Numbered snapshots and checksum verification |
| `tests/` | Rules and regression tests |

## Architecture and extensions

The static HTML, CSS and vanilla JavaScript workbench shares a Node server with a React 18.3.1 field preview. React and React DOM mount only inside `#field-preview`. The server exposes their installed production distributions at two fixed URLs. This gives the project a React migration boundary while keeping the original pages, routing and start command. Next.js routing and a client compilation step would duplicate responsibilities already handled locally. Pokémon Showdown stays pinned at 0.11.11. Playwright Core is a development dependency for real-browser tests.

| Layer | Files | Responsibility |
| --- | --- | --- |
| Data access | `data/pokeapi.js`, `data/workbench-api.js`, `scripts/registry.cjs` | Browser request deadlines, cache policy, pinned sources, games and eligible formats |
| Domain | `domain/team-analysis.js`, `domain/team-backup.js`, `domain/dex-collection.js` | Historical type charts, role evidence, matchups and validated portable data |
| Rules and evidence | `scripts/competitive.cjs`, `scripts/game-profile.cjs`, `scripts/game-moves.cjs` | Exact-format set/team validation and version-group acquisition |
| Presentation | `app.js`, `competitive.js`, `team-view.js`, `experience.js`, `studio.js` | Pokédex and workbench interaction, shared motion preferences and studio scenes |

**Add a generation.** Append an entry to `domain/generations.js` with its number, era label, region, Smogon slug, highest National Dex number and mechanics note. Supply a matching `competitive-data/genN.json`, a Showdown release supporting that generation, and the corresponding local Dex records and artwork. The catalog, metadata, generation controls, source refresh and audit read the registry. Record any changed type relations in the analysis module and compare its chart against that generation’s simulator.

**Add a format or game.** Source tier IDs are discovered automatically and checked against Showdown. To expose another supported ruleset without source recommendations, add an entry such as `{ gen: 9, tier: "doublesubers" }` to `additionalFormats` in `scripts/registry.cjs`. The format ID is the generation prefix followed by the tier. Where the library uses a different name, set `sourceTier` alongside the engine tier, for example `{ gen: 9, tier: "bssregi", sourceTier: "battlestadiumsingles" }`. This maps older published strategies into an explicitly identified ruleset. Validation still runs on the exact format ID. The engine supplies its display name and battle size. `gameEraTiers` controls which tiers appear for cartridge-era planning. Each game row maps a UI identifier and generation to a version group in `competitive-data/game-moves.json`.

**Add a data source.** The browser request registry in `data/pokeapi.js` accepts a base URL, timeout, TTL and storage-key prefix. Supply a response predicate when requesting a record. The server registry publishes each provider’s name and URL in metadata and gives the set refresh its filename and versioned URL functions. Preserve a source’s revision and attribution when incorporating new records.

### HTTP contracts

| Method and path | Input | Response |
| --- | --- | --- |
| GET `/api/meta` | None | Formats, games, mechanics notes, source counts, provenance, generations and providers |
| GET `/api/catalog` | `gen` | Array of species and forms with era stats, types and supported source tiers |
| GET `/api/profile` | `species`, `format`, optional `version` | Species, checked builds, alternatives, moves, matchups and source |
| GET `/api/analysis-rules` | `format` | Move metadata keyed by normalized name or alias in the selected rules mod |
| POST `/api/validate` | `{set, format}` | `{valid, errors, set, export, format}` |
| POST `/api/team` | `{team, format}` | `{valid, errors, team, export, format}` |
| POST `/api/import` | `{text, format}` | Parsed Showdown text and the same response as team validation |
| POST `/api/recommendations` | `{species, format, mode, version?, goal?, team?, locks?, resources?}` | Ranked concrete candidates, rationale, sources, revision, access evidence and shortfall |
| POST `/api/starter` | `{species, format, version?}` | Generated starter with rationale or an explanation of the unavailable result |
| POST `/api/acquisition` | `{species, format, version, moves}` | Version-group evidence, learn methods, revision and per-move status |

A completed legality check returns HTTP 200 with a `valid` flag and an `errors` array. Malformed request bodies and unsupported contexts generally return HTTP 400 with an `error` string. The starter can also return an unavailable proposal. Applications using these endpoints should inspect the payload.

### Tests

`npm test` runs Node’s built-in test runner. The suite covers type-chart agreement with Showdown, dual typing and immunities, inferred roles, format advice, malformed backups, existing browser data, cache expiry and timeout handling. The HTTP tests start a real server on an ephemeral loopback port. Round-trip tests exercise both Pokédex and competitive JSON plus Showdown text. The tests use the local snapshot and run offline after setup.

For the exhaustive check of every initial source choice, run `node tests/audit.cjs ../migudex-audit.json` and compare its generation totals with `tests/coverage-summary.json`. See `GUIDE.md` for the player workflow and portable file formats.

Pokémon imagery belongs to its respective owners. This is an unofficial project and is not affiliated with Pokémon, Smogon or Hatsune Miku.

GitHub: ImReallyGoodAtCookingRice<br>
Discord: imreallygoodatcookingrice

## Competitive snapshot checks

The library contains 19,749 source builds. The pinned simulator supports 16,681 of these across 126 formats. Of the initial move and spread choices, 16,193 passed the rules check and 488 were rejected. The audit found 3,068 source sets without a supported mapping and zero exceptions. See `tests/coverage-summary.json` for the generation breakdown.

Game mode compares selected source moves against the Pokémon’s default-form records for the chosen version group. Open the move lookup to see acquisition methods and levels. Select **Custom build → Suggest a starter** for a generated, legality-checked proposal. In game mode that proposal uses the recorded move pool. Trades, events, items and alternate-form access can need separate research.

The local `skills` folder contains recoverable copies of installed project skills and is not included in this GitHub source package.

## Recommendation and battle workflow

The recommendation endpoint accepts a named species and exact format ID. Set `mode` to `games` and supply a registered version group for campaign planning, or use `showdown`. Provide up to six team members, optional field locks, and a goal of balanced, offense, defense, support or speed. For campaign inventories, an omitted list means unknown and an empty list means none. The API tests exercise the public response.

Candidates carry a concrete set, a per-set check, tactical rationale, costs, partner guidance and a source. Rules-checked templates are labeled as generated. Source revisions identify the snapshot used. The ranking favors the chosen goal and team needs, then removes plans with the same strategic role or the same unordered move list. Move methods are evidence about a version group. A player's actual TM access, level, item and ability determine whether the candidate can be assembled now. The five documented Dragonite examples span different contexts. See `competitive-data/dragonite-strategies.json` and the field-study links to open each example in its own ruleset.

The battle room reads the selected bench or an imported roster for each player, checks each side via `/api/team`, then starts Showdown in a dedicated browser Worker. The host serves the pinned package’s compiled CommonJS modules under `/battle-engine/0.11.11/`. Generation-specific modules load on demand. The simulator resolves actual moves, switches, damage, conditions, and win/tie outcomes locally. Local two-player turns use a handoff screen between choices. A completed battle is one matchup and cannot establish a team's overall win rate.

## Browser checks

After setup, install a test browser once with `npx playwright-core install chromium`, or point `MIGUDEX_BROWSER` at an installed Chromium-family browser executable. Run the following from the application directory.

```powershell
npm.cmd test
npm.cmd run test:browser
```

Browser tests use disposable profiles and ephemeral loopback ports. They cover keyboard comparison and focus return, apply and JSON export, phone layout, both motion preferences, a delayed response, retry after a failure, and real simulator outcomes. The timing test prints first-result latency and frame intervals measured on that machine. The exhaustive source audit runs separately.
