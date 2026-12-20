[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# AURORA RESCUE (极光夜航)

**4 SORTIES · 16 BEACONS · 12 FEATS · 9 REFITS · 3 AURORA STORMS · 3 GHOST RIVAL TIERS · 3 LIVERIES**

**Aurora Rescue** is an original 3D arctic night search-and-rescue flight game built with Three.js (r128, vendored locally with zero network requests). Pilot a twin-engine amphibious rescue seaplane beneath animated emerald-and-violet aurora borealis curtains across moonlit frozen fjords, snow-capped ridges, and drifting icebergs. Follow your volumetric searchlight and HUD markers to thread **16 stranded-survivor rescue beacons** across **4 escalating sorties**, deploy parachute supply crates, manage fuel reserves and wing icing through **3 aurora storms**, race a holographic **ghost rival rescue plane**, install **9 hangar refits**, and flare onto illuminated **Arctic ice runways**.

## Systems & Quantified Depth

- **4 Escalating Sorties + Leg-Select Practice**:
  1. *S-01 Fjord First Light* (Clear Polar Night, 3400m)
  2. *S-02 Glacier Crosswind* (Storm 1: Solar Wind Gusts, 3900m)
  3. *S-03 Whiteout Squall* (Storm 2: Heavy Snowfall & Rapid Wing Icing, 4400m)
  4. *S-04 Geomagnetic Storm* (Storm 3: Electric Violet Aurora, Fjord Lightning & Severe Shear, 4900m)
- **16 Named Stranded-Survivor Beacons**: Grounded polar camps (expedition tents, wrecked snowcats, radio masts, ice floes) with tall warm orange flare pillars, rising sparks/smoke, glowing double-hoop drop rings, bullseye scoring, and animated parachute supply drops.
- **9 Hangar Refits (Keys 7 / 8 / 9 between sorties)**: De-Ice Heater Boots, Auxiliary Fuel Tanks, Turboprop Overdrive, High-Lift Arctic Flaps, Long-Beam Searchlight, Storm Stabilizer Gyro, Precision Chute Winch, Cryo-Fuel Injector, and Titanium Ice Floats.
- **12 Unlockable Feats & Persistent Local Records**: Live achievement tracking (`First Signal`, `Pinpoint Drop`, `Clean Sweep`, `De-Ice Mastery`, `Fjord Skimmer`, `Ahead of the Ghost`, `Aurora Ace`, `Feather Touchdown`, `Reserve Discipline`, `Substorm Pilot`, `IFR Night Eyes`, `Polar Legend`) plus best times, grades (`S+` to `C`), and survivor totals stored in `localStorage`.
- **Ghost Rival Rescue Plane (3 Pace Tiers)**: Translucent holographic twin-prop seaplane with cyan contrail flying Catmull-Rom splines across all 4 beacons & runway (*Coast Guard Patrol*, *Nordic Ace*, *Aurora Ghost*) with continuous HUD split deltas.
- **Dual Camera Modes & Complete Avionics**: Heroic exterior chase HUD (heading tape, artificial horizon, airspeed/fuel/icing/altitude/VSI/gust tapes, projected waypoint diamonds, fjord minimap + vertical altitude profile) and frosted-canopy **Cockpit IFR view** with backlit dials, ADI ball, circular radar scope, and master caution lamps.
- **Living Arctic Night World & Procedural WebAudio**: Custom GLSL aurora sky dome + 4 animated 3D aurora curtains, full moon & frozen-lake specular reflections, shooting stars, snow/blizzard particles, fjord villages & sweeping lighthouse, branched storm lightning, runway fireworks, and pure WebAudio synthesized engines, arctic wind, sonar pings, and rescue chimes.

## Controls

| Key | Action |
|---|---|
| `Arrows` / `W A S D` | Pitch & Roll (`I` inverts pitch) |
| `Shift` / `Ctrl` (or `T` for `W`/`S`) | Throttle Up / Down |
| `Space` | Turbo Boost / Thermal Wing De-Ice & Drop Bonus |
| `C` | Toggle Camera (Chase View / Frosted Cockpit IFR) |
| `M` | Toggle Optional Mouse Steer |
| `7` / `8` / `9` | Choose Hangar Refit Between Sorties |
| `P` / `R` / `N` | Pause / Restart Sortie / Mute Procedural Audio |

## How to Play

Open `game/index.html` directly via `file://` or run the local static server:

```bash
node serve.ts
# Open http://localhost:8080
```

1. Select your **Livery** (3 options) and **Ghost Rival Pace Tier** (3 options) on the Title Screen, then click **LAUNCH CAMPAIGN** (or click any of the **4 Sortie Cards** for leg-select practice).
2. Fly toward each glowing orange **Flare Pillar & Drop Ring** along the fjord using your searchlight, compass bug, and projected waypoint reticle. Thread the center of the ring for a **Bullseye Drop** and bonus fuel reserve.
3. Watch **Wing Icing** when climbing high during snowstorms — descend toward the frozen fjord or press **Space** for thermal boost de-icing.
4. Once all 4 beacons flip emerald, align with the pulsing green approach strobes of the **Lit Ice Runway**, reduce throttle, flare gently, and touch down softly to earn your grade and pick a **Hangar Refit (7/8/9)** before the next sortie.
