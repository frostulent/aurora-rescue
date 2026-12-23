[简体中文](README.md) | **[English](README.en.md)**

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/frostulent/aurora-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

# AURORA RESCUE (极光夜航)

**8 SORTIES · 32 BEACONS · 24 FEATS · 16 REFITS · 5 AURORA STORMS · 3 GHOST RIVAL TIERS · 3 LIVERIES · 8 RESCUE SYSTEMS**

**Aurora Rescue** is an original 3D arctic night search-and-rescue flight game built with Three.js (r128, vendored locally with zero network requests). Pilot a twin-engine amphibious rescue seaplane beneath animated emerald, violet, coronal-magenta, and polar-vortex aurora borealis curtains across moonlit frozen fjords, snow-capped ridges, and drifting icebergs. Use your volumetric searchlight, **Rescue Hoist (`H`)**, **Sonar Ping (`F`)**, **Illumination Flares (`G`)**, **FLIR Thermal Camera (`V`)**, **Medevac Triage**, **Supply Cache Drop (`B`)**, **Aurora Forecast**, and **Icebreaker Rendezvous** to rescue **32 stranded-survivor beacons** across **8 escalating sorties**, survive **5 aurora storms**, race a holographic **ghost rival**, install **16 hangar refits**, unlock **24 feats**, and land on illuminated **Arctic ice runways**.

## Systems & Quantified Depth

- **8 Escalating Sorties + Leg-Select Practice**:
  1. *S-01 Fjord First Light* (Clear Polar Night, 3400m)
  2. *S-02 Glacier Crosswind* (Storm 1: Solar Wind Gusts, 3900m)
  3. *S-03 Whiteout Squall* (Storm 2: Heavy Snowfall & Rapid Wing Icing, 4400m)
  4. *S-04 Geomagnetic Storm* (Storm 3: Electric Violet Aurora, Fjord Lightning & Severe Shear, 4900m)
  5. *S-05 Icebreaker Rendezvous* (Storm 3: Lit Icebreaker *R/V Borealis* Refuel & Hoist Ops, 5300m)
  6. *S-06 Aurora Crown* (Storm 4: Coronal Aurora Crown Surge, 5700m)
  7. *S-07 Avalanche Valley* (Storm 4: Avalanche-Buried Expedition & FLIR Thermal Search, 6100m)
  8. *S-08 Polar Dawn Medevac* (Storm 5: Polar Vortex Collapse Finale & Dawn Edge Light, 6500m)
- **32 Named Stranded-Survivor Beacons**: Grounded polar camps (expedition tents, wrecked snowcats, radio masts, ice floes) with tall warm orange flare pillars, glowing double-hoop drop rings, deterministic triage severities (`CRITICAL` / `SERIOUS` / `STABLE`), bullseye scoring, and animated parachute drops.
- **8 Active Arctic Rescue Systems (`rescue-systems.js` + `medevac-systems.js`)**:
  - **Rescue Hoist (`H`)**: Fly low (<70m) and slow (<34 m/s) near a survivor camp to lower the winch cable and glowing rescue basket, extracting survivors directly aboard (`ABOARD n`) while clearing the beacon for bonus points and fuel.
  - **Sonar Ping (`F`)**: Emits an expanding 3D acoustic ring to cut through whiteout fog, locking the nearest uncleared beacon with live HUD distance/bearing and pulsed flare illumination.
  - **Illumination Flares (`G`)**: Drops slow-falling chute-retarded magnesium flares that light terrain and camps below; threading a beacon ring while illuminated earns a **Flare-Guided Drop** bonus.
  - **Aurora Forecast**: Cycles through *Calm*, *Building*, *Substorm Peak*, and *Decay* phases with live countdowns and dynamically modulates crosswind gust strength.
  - **Icebreaker Rendezvous**: Floodlit arctic icebreaker *R/V Borealis* cutting an open-water channel along the fjord; fly low and slow over her deck to refuel tanks and shed wing ice.
  - **FLIR Thermal Camera (`V`)**: Toggles infrared thermal optics — thins whiteout fog, shifts the scene into high-contrast FLIR palette, pulses hot camp & beacon signatures, displays live `FLIR THERMAL: n heat signatures, nearest <name> <dist>m` telemetry, and awards **Thermal-Guided** rescue bonuses.
  - **Medevac Triage & Cabin Stabilization**: Every camp has deterministic `CRITICAL` / `SERIOUS` / `STABLE` medical severity shown in HUD & beacon reticles; rescuing critical/serious camps pays large triage bonuses and tracks live cabin medbay stabilization (`CABIN: n aboard · m critical · stabilized x%`), accelerated by the Cabin Medbay Heater refit.
  - **Supply Cache Drop (`B`)**: Deploys limited parachute medical supply crates (4 base, expandable via refit); landing within drop radius of an uncleared camp marks it `SUPPLIED` for score, fuel, and time credits.
- **16 Hangar Refits (Keys 7 / 8 / 9 between sorties)**: De-Ice Heater Boots, Auxiliary Fuel Tanks, Turboprop Overdrive, High-Lift Arctic Flaps, Long-Beam Searchlight, Storm Stabilizer Gyro, Precision Chute Winch, Cryo-Fuel Injector, Titanium Ice Floats, Hoist Winch Servo, Sonar Array, Flare Dispenser, **FLIR Thermal Gimbal**, **Cabin Medbay Heater**, **Supply Cache Rack**, and **Avalanche Beacon Receiver**.
- **24 Unlockable Feats & Persistent Local Records**: Live achievement tracking covering ring drops, bullseyes, de-ice recovery, fjord skimming, ghost rival wins, feather touchdowns, fuel reserve discipline, IFR cockpit flying, Winch Extraction, Whiteout Sonar, Flare-Guided Drop, Icebreaker Refuel, Aurora Crown Ace, **Medbay 100%**, **FLIR Thermal Lock**, **Critical Medevac**, **Supply Cache Drop**, **Avalanche Valley**, **Polar Vortex Ace**, and **32-Beacon Vanguard**, persisted in `localStorage`.
- **Ghost Rival Rescue Plane (3 Pace Tiers)** & **Dual Camera Avionics**: Holographic twin-prop seaplane across 3 pace tiers (*Coast Guard Patrol*, *Nordic Ace*, *Aurora Ghost*) with live split deltas, exterior chase HUD with compact 8-system Rescue & Medevac panel + minimap, and frosted-canopy **Cockpit IFR view** with backlit dials, ADI ball, circular radar, forecast, sonar lock, FLIR, and cabin triage strip.

## Controls

| Key | Action |
|---|---|
| `Arrows` / `W A S D` | Pitch & Roll (`I` inverts pitch) |
| `Shift` / `Ctrl` (or `T` for `W`/`S`) | Throttle Up / Down |
| `Space` | Turbo Boost / Thermal Wing De-Ice & Drop Bonus |
| `H` | Rescue Hoist Winch (low & slow over a survivor camp) |
| `F` | Sonar Ping (whiteout beacon lock, bearing & flare boost) |
| `G` | Drop Illumination Flare (lights camp & Flare-Guided Drop bonus) |
| `V` | FLIR Thermal Camera (heat signatures & Thermal-Guided bonus) |
| `B` | Supply Cache Drop (parachute medical crate onto uncleared camp) |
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

1. Select your **Livery** (3 options) and **Ghost Rival Pace Tier** (3 options) on the Title Screen, inspect the **Aurora Forecast**, and click **LAUNCH CAMPAIGN** (or click any of the **8 Sortie Cards** for leg-select practice).
2. Toggle **FLIR Thermal Camera (`V`)** or fire **Sonar Ping (`F`)** in heavy whiteout to pinpoint buried camps, drop **Illumination Flares (`G`)** and **Supply Caches (`B`)**, and prioritize **CRITICAL** triage camps via aerial drop rings or the **Rescue Hoist (`H`)**.
3. Watch **Wing Icing**, **Cabin Medbay Stabilization**, and the **Aurora Forecast** substorm peak timer — fly low over the lit icebreaker *R/V Borealis* to refuel and shed wing ice mid-sortie, or press **Space** for thermal boost de-icing.
4. Once all 4 beacons in the sortie flip emerald, align with the pulsing green approach strobes of the **Lit Ice Runway**, flare gently, and touch down softly to earn your grade and pick a **Hangar Refit (7/8/9)** before the next sortie.
