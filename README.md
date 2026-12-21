[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# AURORA RESCUE (极光夜航)

**6 SORTIES · 24 BEACONS · 18 FEATS · 12 REFITS · 4 AURORA STORMS · 3 GHOST RIVAL TIERS · 3 LIVERIES**

**Aurora Rescue** is an original 3D arctic night search-and-rescue flight game built with Three.js (r128, vendored locally with zero network requests). Pilot a twin-engine amphibious rescue seaplane beneath animated emerald, violet, and coronal-magenta aurora borealis curtains across moonlit frozen fjords, snow-capped ridges, and drifting icebergs. Use your volumetric searchlight, **Rescue Hoist (`H`)**, **Sonar Ping (`F`)**, **Illumination Flares (`G`)**, **Aurora Forecast**, and **Icebreaker Rendezvous** to rescue **24 stranded-survivor beacons** across **6 escalating sorties**, survive **4 aurora storms**, race a holographic **ghost rival**, install **12 hangar refits**, unlock **18 feats**, and land on illuminated **Arctic ice runways**.

## Systems & Quantified Depth

- **6 Escalating Sorties + Leg-Select Practice**:
  1. *S-01 Fjord First Light* (Clear Polar Night, 3400m)
  2. *S-02 Glacier Crosswind* (Storm 1: Solar Wind Gusts, 3900m)
  3. *S-03 Whiteout Squall* (Storm 2: Heavy Snowfall & Rapid Wing Icing, 4400m)
  4. *S-04 Geomagnetic Storm* (Storm 3: Electric Violet Aurora, Fjord Lightning & Severe Shear, 4900m)
  5. *S-05 Icebreaker Rendezvous* (Storm 3: Lit Icebreaker *R/V Borealis* Refuel & Hoist Ops, 5300m)
  6. *S-06 Aurora Crown* (Storm 4: Coronal Aurora Crown Surge Finale, 5700m)
- **24 Named Stranded-Survivor Beacons**: Grounded polar camps (expedition tents, wrecked snowcats, radio masts, ice floes) with tall warm orange flare pillars, glowing double-hoop drop rings, bullseye scoring, and animated parachute supply drops.
- **5 Active Arctic Rescue Systems (`rescue-systems.js`)**:
  - **Rescue Hoist (`H`)**: Fly low (<70m) and slow (<34 m/s) near a survivor camp to lower the winch cable and glowing rescue basket, extracting survivors directly aboard (`ABOARD n`) while clearing the beacon for bonus points and fuel.
  - **Sonar Ping (`F`)**: Emits an expanding 3D acoustic ring to cut through whiteout fog, locking the nearest uncleared beacon with live HUD distance/bearing and pulsed flare illumination.
  - **Illumination Flares (`G`)**: Drops slow-falling chute-retarded magnesium flares that light terrain and camps below; threading a beacon ring while illuminated earns a **Flare-Guided Drop** bonus.
  - **Aurora Forecast**: Cycles through *Calm*, *Building*, *Substorm Peak*, and *Decay* phases with live countdowns and dynamically modulates crosswind gust strength.
  - **Icebreaker Rendezvous**: Floodlit arctic icebreaker *R/V Borealis* cutting an open-water channel along the fjord; fly low and slow over her deck to refuel tanks and shed wing ice.
- **12 Hangar Refits (Keys 7 / 8 / 9 between sorties)**: De-Ice Heater Boots, Auxiliary Fuel Tanks, Turboprop Overdrive, High-Lift Arctic Flaps, Long-Beam Searchlight, Storm Stabilizer Gyro, Precision Chute Winch, Cryo-Fuel Injector, Titanium Ice Floats, **Hoist Winch Servo**, **Sonar Array**, and **Flare Dispenser**.
- **18 Unlockable Feats & Persistent Local Records**: Live achievement tracking covering ring drops, bullseyes, de-ice recovery, fjord skimming, ghost rival wins, feather touchdowns, fuel reserve discipline, IFR cockpit flying, **Winch Extraction**, **Whiteout Sonar**, **Flare-Guided Drop**, **Icebreaker Refuel**, **Aurora Crown Ace**, and **24-Beacon Vanguard**, persisted in `localStorage`.
- **Ghost Rival Rescue Plane (3 Pace Tiers)** & **Dual Camera Avionics**: Holographic twin-prop seaplane across 3 pace tiers (*Coast Guard Patrol*, *Nordic Ace*, *Aurora Ghost*) with live split deltas, exterior chase HUD with dedicated Rescue Systems readout + minimap, and frosted-canopy **Cockpit IFR view** with backlit dials, ADI ball, circular radar, forecast, and sonar lock strip.

## Controls

| Key | Action |
|---|---|
| `Arrows` / `W A S D` | Pitch & Roll (`I` inverts pitch) |
| `Shift` / `Ctrl` (or `T` for `W`/`S`) | Throttle Up / Down |
| `Space` | Turbo Boost / Thermal Wing De-Ice & Drop Bonus |
| `H` | Rescue Hoist Winch (low & slow over a survivor camp) |
| `F` | Sonar Ping (whiteout beacon lock, bearing & flare boost) |
| `G` | Drop Illumination Flare (lights camp & Flare-Guided Drop bonus) |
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

1. Select your **Livery** (3 options) and **Ghost Rival Pace Tier** (3 options) on the Title Screen, inspect the **Aurora Forecast**, and click **LAUNCH CAMPAIGN** (or click any of the **6 Sortie Cards** for leg-select practice).
2. Use **Sonar Ping (`F`)** in heavy whiteout to lock distant beacons, drop **Illumination Flares (`G`)** to light dark camps, and either thread the aerial drop rings or fly low and slow to extract crews with the **Rescue Hoist (`H`)**.
3. Watch **Wing Icing** and the **Aurora Forecast** substorm peak timer — fly low over the lit icebreaker *R/V Borealis* to refuel and shed wing ice mid-sortie, or press **Space** for thermal boost de-icing.
4. Once all 4 beacons in the sortie flip emerald, align with the pulsing green approach strobes of the **Lit Ice Runway**, flare gently, and touch down softly to earn your grade and pick a **Hangar Refit (7/8/9)** before the next sortie.
