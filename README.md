# EMBER SKY COURIER — 12 islands, 9 storm gates, 5 cargo drops, 10 ember shards, 1 whale, 5 golden gates, 1 finale

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/lalangweb3/ember-sky-courier-20261127/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/lalangweb3/ember-sky-courier-20261127/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

A 3D courier flight game over a volcanic archipelago at sunset. Pilot **Mara Vela** flies for **Harbor Control**: thread 9 glowing storm gates in order, drop 5 tiers of cargo (parcel → medicine → rescue beacon → ember crystals → sunset mail) on the lit strips, refuel at the green rings, and beat the sunset — while gusty wind pushes the plane and **The Ash Wall**, a moving storm front, sweeps across the islands.

## v5 — what's new

- **Golden Hour Finale (new named event #4, the climax)** — the moment the 5th (final) cargo drop lands, a full-width gold banner **🌅 THE FINAL DELIVERY — FLY THE GOLDEN GATES!** opens a golden corridor of **5 Golden Gates** in a line toward the sunset, paying escalating bonuses **+100, +150, +200, +250, +300** (each multiplied by the Delivery Streak). At the same time the volcano erupts: ember-rain particles fall, the sky pulses orange, and the sun visibly dips lower. Flying all 5 Golden Gates earns the title **🌅 SUNSET LEGEND** — the top rank, above Ember Ace. The finale never triggers before the 5th drop.
- **Courier's Log end screen** — a full tally table on the end screen listing every system the run touched: storm gates passed, flare bonuses, cargo drops, best streak, shards x/10, whale blessings, beacon bonuses, gales survived, golden gates x/5 — plus the final rank title (Rookie → Sky Runner → Ember Ace → Sunset Legend). Large text, high contrast, readable at small size.
- **5 cargo contracts** — two new tiers join the route: Ember Crystals → Lantern Reef (+700) and Sunset Mail → Last Light (+1100); the 5th drop is what opens the finale.

## v4 — what's new

- **Ember Whale (new named event #3)** — a colossal glowing ember-whale, the Leviathan of the Ash Sky, breaches across the sky on a timer (first breach ~50s in, visible arc ~12s, then roughly every 50s). Golden body, ember trail, and a golden wake-ring: fly through the wake for **+50 Whale Blessing**, at most once per breach, plus a **6s speed boost (x1.35)** — with a full-width **🐋 EMBER WHALE — FLY THROUGH ITS GOLDEN WAKE! +50** banner and a HUD callout.
- **Ember Shards** — **10 glowing shards** strung along the route (visible sparkle, HUD counter **◆ SHARDS n/10**), **+15 each**. Collecting all 10 earns the **★ EMBER MASTER** badge, shown on the end screen and in the score breakdown.

## v3 — what's new

- **Ember Gale (new named event #2)** — a periodic ash-storm gust front: first gust ~40s in, blows ~10s, then roughly every 40s. A dark-amber sky wash + solid sweep band + dense drifting ember particles + a full-width **🌪 EMBER GALE — HOLD YOUR LINE!** banner, and a real lateral push on the plane (it shoves you sideways, so you must correct).
- **Beacon Spire** — a tall lighthouse on Ember Isle with a rotating warm-gold beam sweeping the sky, visible from the title screen and the air. Fly through the beam while it sweeps past for **+25 Beacon bonus**, at most once per sweep (12s rotation).
- **Delivery Streak** — consecutive cargo drops without missing a gate build a multiplier **x1 → x2 → x3**, shown BIG in gold next to the score; drop rewards are multiplied and the popup names the streak. Brushing past a gate without clearing it (or crashing) resets it to x1.

## v2 — what's new

- **Sunset Flare (new named event)** — a golden flare sweeps the archipelago (first at 30s, 18s long, then every 45s). While it is active the sky glows gold, a full-width **☀ SUNSET FLARE — GATE POINTS x2!** banner shows, and every gate pays **double** points.
- **Harbor Rank** — deliveries promote Mara: **Rookie → Sky Runner → Ember Ace**, shown big and gold in the HUD with the next-rank goal.
- **Feel** — smoother camera follow (speed-aware look-ahead) and wind-streak / speed-lines at high speed.
- HUD readouts are bigger and higher-contrast for screenshot legibility.

Built with a hand-written software 3D renderer in vanilla JavaScript — no libraries, no CDN, no network. Runs offline in any desktop browser from static files.

## How to run

```sh
node main.ts        # validates files, runs core tests, writes out/summary.json
```

Then open `game/index.html` in a browser (or serve the `game/` folder with any static server).

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Pitch & turn |
| Shift | Throttle up |
| Ctrl / C | Throttle down |
| Space | Drop cargo over a lit strip |
| Enter | Take off / fly again |

Touch buttons (◀ ▶ ▲ ▼ THR± DROP) appear on coarse-pointer devices.

## Systems

1. **Gate chain combo** — consecutive rings multiply the payout (100 × (1 + combo)).
2. **Cargo contracts, 5 tiers** — parcel (+250), medicine (+500), rescue beacon (+900), ember crystals (+700), sunset mail (+1100). The 5th drop opens the Golden Hour Finale.
3. **Fuel** — drains faster at high throttle and inside the Ash Wall; green refuel rings restore +55.
4. **Wind + The Ash Wall** — gusts push the plane; the storm front drifts across the map, drains fuel, and drags the plane down.

HUD: altitude, speed, heading, fuel, sunset timer, score, combo, active contract, wind / Ash Wall warning — plus glowing instruments and a sunset progress bar.

## Tests & screenshots

```sh
node test/test-core.js   # pure-logic tests (Node)
node scripts/shot.js     # 4 headless-Chrome screenshots into screenshots/
```

Screenshots: `01-title.png` (title), `02-gates.png` (mid-flight gates), `03-drop.png` (cargo drop), `04-sunset.png` (sunset end screen).

## License

MIT — see [LICENSE](LICENSE).
