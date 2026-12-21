/* ============================================================================
 * AURORA RESCUE (极光夜航) — System Manifest & Quantified Game Specification
 * Loaded FIRST so the full architecture is immediately readable.
 *
 * QUANTIFIED DEPTH (v3.0.0):
 *   8 SORTIES · 32 RESCUE BEACONS · 24 FEATS · 16 HANGAR REFITS
 *   5 AURORA STORMS · 3 GHOST RIVAL TIERS · 3 AIRCRAFT LIVERIES
 *   8 ACTIVE RESCUE SYSTEMS (Hoist · Sonar · Flares · Forecast · Icebreaker ·
 *     FLIR Thermal Camera · Medevac Triage · Supply Cache Drop)
 *
 * SYSTEMS & MODULES (script load order):
 *   1. manifest.js        — Master data tables, seeded PRNG, 8 sorties, 16 refits, 24 feats
 *   2. rescue-systems.js  — Rescue hoist (H), sonar ping (F), flares (G), forecast, icebreaker
 *   3. medevac-systems.js — FLIR thermal camera (V), medevac triage, supply cache drop (B)
 *   4. feats.js           — 24 live achievement evaluators, grading, localStorage records
 *   5. rival.js           — Ghost rival rescue plane spline AI, 3 pace tiers, split delta
 *   6. physics.js         — 6-DOF arcade-sim aerodynamics, fuel, icing, gusts, landing
 *   7. beacons.js         — 32 stranded-survivor camps, flare pillars, rings, supply drops
 *   8. hud.js             — 2D avionics HUD, rescue & medevac panel, cockpit IFR dials, minimap
 *   9. terrain.js         — Procedural moonlit arctic fjord, icebergs, village, ice runway
 *  10. world-life.js      — Aurora borealis GLSL sky & 3D curtains, stars, moon, lightning
 *  11. aircraft.js        — Twin-engine amphibious rescue seaplane, 3 liveries, searchlight
 *  12. effects.js         — Snow/blizzard, smoke, chutes, contrails, victory fireworks
 *  13. audio.js           — Procedural WebAudio synth (turboprops, wind, sonar, hoist, flares)
 *  14. shot-staging.js    — Deterministic ?shot=cover|cockpit|title|victory scene stager
 *  15. main.js            — Three.js r128 loop, cameras, input, refit hangar, UI flow
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora = global.Aurora || {};

  // Fast deterministic Mulberry32 PRNG for reproducible worlds & staged shots
  Aurora.createRng = function (seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Aurora.clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  Aurora.lerp = function (a, b, t) { return a + (b - a) * t; };
  Aurora.smoothstep = function (e0, e1, x) {
    var t = Aurora.clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  Aurora.wrapAngle = function (a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  Aurora.formatTime = function (sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    var d = Math.floor((sec * 10) % 10);
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + d;
  };

  // Quantified system summary banner
  Aurora.MANIFEST = {
    title: 'AURORA RESCUE',
    subtitleCn: '极光夜航',
    tagline: 'Arctic Night Search & Rescue Flight',
    version: '3.0.0',
    counts: {
      sorties: 8,
      beacons: 32,
      feats: 24,
      refits: 16,
      auroraStorms: 5,
      rivalTiers: 3,
      liveries: 3,
      rescueSystems: 8,
      cameras: 2
    },
    stripText: '8 SORTIES · 32 BEACONS · 24 FEATS · 16 REFITS · 5 AURORA STORMS',
    controls: [
      { keys: 'Arrows / WASD', action: 'Pitch & Roll (I: invert pitch)' },
      { keys: 'Shift / Ctrl', action: 'Throttle Up / Down (T: W/S throttle)' },
      { keys: 'Space', action: 'Turbo Boost / Thermal De-Ice & Drop Bonus' },
      { keys: 'H', action: 'Rescue Hoist Winch (low & slow over survivor camp)' },
      { keys: 'F', action: 'Sonar Ping (whiteout beacon lock & bearing)' },
      { keys: 'G', action: 'Drop Illumination Flare (lights camp & drop bonus)' },
      { keys: 'V', action: 'FLIR Thermal Camera (heat signatures & thermal-guided bonus)' },
      { keys: 'B', action: 'Supply Cache Drop (parachute crate onto uncleared camp)' },
      { keys: 'C', action: 'Toggle Camera (Chase / Cockpit IFR)' },
      { keys: 'M', action: 'Toggle Optional Mouse Steer' },
      { keys: '7 / 8 / 9', action: 'Select Hangar Refit Between Sorties' },
      { keys: 'P / R / N', action: 'Pause / Restart Sortie / Mute Audio' }
    ]
  };

  // 5 Escalating Aurora Storms (+ Clear Tier 0 for Sortie 1; 6 total entries)
  Aurora.STORMS = [
    {
      id: 'clear',
      tier: 0,
      name: 'Clear Polar Night',
      badge: 'CLEAR NIGHT',
      auroraIntensity: 1.0,
      auroraColorShift: 0.0,
      snowDensity: 0.25,
      gustStrength: 1.5,
      gustFreq: 0.22,
      icingRate: 0.55,
      fogDensity: 0.00038,
      lightningRate: 0.0,
      turbulence: 0.08,
      description: 'Calm arctic sky with luminous emerald aurora curtains and clear visibility.'
    },
    {
      id: 'solar-gust',
      tier: 1,
      name: 'Solar Wind Gusts',
      badge: 'STORM 1 · SOLAR GUSTS',
      auroraIntensity: 1.35,
      auroraColorShift: 0.35,
      snowDensity: 0.52,
      gustStrength: 6.5,
      gustFreq: 0.45,
      icingRate: 1.15,
      fogDensity: 0.00048,
      lightningRate: 0.06,
      turbulence: 0.24,
      description: 'Active aurora ribbons with katabatic crosswinds sweeping across the fjord walls.'
    },
    {
      id: 'whiteout',
      tier: 2,
      name: 'Whiteout Squall',
      badge: 'STORM 2 · WHITEOUT SQUALL',
      auroraIntensity: 1.55,
      auroraColorShift: 0.62,
      snowDensity: 0.85,
      gustStrength: 9.5,
      gustFreq: 0.62,
      icingRate: 2.05,
      fogDensity: 0.00062,
      lightningRate: 0.14,
      turbulence: 0.42,
      description: 'Driving arctic snowfall, rapid wing icing above 95m, and dense canyon mist.'
    },
    {
      id: 'geomagnetic',
      tier: 3,
      name: 'Geomagnetic Storm',
      badge: 'STORM 3 · GEOMAGNETIC',
      auroraIntensity: 1.95,
      auroraColorShift: 1.0,
      snowDensity: 1.0,
      gustStrength: 12.5,
      gustFreq: 0.85,
      icingRate: 2.65,
      fogDensity: 0.00068,
      lightningRate: 0.35,
      turbulence: 0.58,
      description: 'Violent violet-emerald substorm with fjord lightning, fierce crosswinds, and severe icing.'
    },
    {
      id: 'aurora-crown',
      tier: 4,
      name: 'Aurora Crown Surge',
      badge: 'STORM 4 · AURORA CROWN',
      auroraIntensity: 2.35,
      auroraColorShift: 1.38,
      snowDensity: 1.18,
      gustStrength: 15.2,
      gustFreq: 1.08,
      icingRate: 3.15,
      fogDensity: 0.00074,
      lightningRate: 0.56,
      turbulence: 0.72,
      description: 'Extreme coronal aurora crown surge: crimson-magenta curtains, severe shear, rapid rime icing, and ridge lightning.'
    },
    {
      id: 'polar-vortex',
      tier: 5,
      name: 'Polar Vortex Collapse',
      badge: 'STORM 5 · POLAR VORTEX',
      auroraIntensity: 2.65,
      auroraColorShift: 1.85,
      snowDensity: 1.32,
      gustStrength: 17.8,
      gustFreq: 1.26,
      icingRate: 3.65,
      fogDensity: 0.00080,
      lightningRate: 0.78,
      turbulence: 0.86,
      description: 'Catastrophic polar vortex collapse: blazing magenta-white corona overhead, violent cross-fjord shear, dense whiteout, and rapid wing icing.'
    }
  ];

  // 8 Sorties × 4 Named Stranded-Survivor Beacons = 32 Beacons + Lit Ice Runway per sortie
  Aurora.SORTIES = [
    {
      id: 0,
      code: 'S-01',
      name: 'Fjord First Light',
      region: 'Kangerlussuaq Ice Channel',
      stormTier: 0,
      seed: 101,
      length: 3400,
      parTime: 66,
      fuelStart: 100,
      fjordCurveAmp: 170,
      fjordCurveFreq: 0.00145,
      fjordHalfWidth: 270,
      ridgeHeight: 230,
      briefing: 'Four research sled crews are marooned along the frozen fjord. Follow your searchlight to each orange flare pillar, thread the drop ring, and land cleanly at Polar Base Alpha.',
      runway: { x: 0, z: -3320, length: 280, width: 48, name: 'Polar Base Alpha' },
      beacons: [
        { id: 'b1-1', name: 'Barrow Ice Shelf',   xOffset: -45, x: -45, y: 62, z: -640,  camp: 'tents',   survivors: 3 },
        { id: 'b1-2', name: 'Tundra Relay 7',     xOffset: 55,  x: 55,  y: 74, z: -1310, camp: 'mast',    survivors: 4 },
        { id: 'b1-3', name: 'Drift Floe Echo',    xOffset: -52, x: -52, y: 60, z: -1980, camp: 'floe',    survivors: 2 },
        { id: 'b1-4', name: 'North Point Beacon', xOffset: 38,  x: 38,  y: 70, z: -2640, camp: 'snowcat', survivors: 5 }
      ]
    },
    {
      id: 1,
      code: 'S-02',
      name: 'Glacier Crosswind',
      region: 'Svalbard Glacial Strait',
      stormTier: 1,
      seed: 207,
      length: 3900,
      parTime: 74,
      fuelStart: 96,
      fjordCurveAmp: 230,
      fjordCurveFreq: 0.00155,
      fjordHalfWidth: 255,
      ridgeHeight: 275,
      briefing: 'Solar-wind gusts are slamming across the glacier wall. Compensate for lateral drift, thread all four supply rings above the icebergs, and bring the twin floats onto Station Bravo.',
      runway: { x: 0, z: -3820, length: 270, width: 46, name: 'Station Bravo Ice Strip' },
      beacons: [
        { id: 'b2-1', name: 'Svalbard Icebreaker', xOffset: 52,  x: 52,  y: 68, z: -720,  camp: 'floe',    survivors: 6 },
        { id: 'b2-2', name: 'Katabatic Ridge',     xOffset: -64, x: -64, y: 84, z: -1510, camp: 'tents',   survivors: 3 },
        { id: 'b2-3', name: 'Blue Crevasse Camp',  xOffset: 44,  x: 44,  y: 66, z: -2290, camp: 'snowcat', survivors: 4 },
        { id: 'b2-4', name: 'Fjord Lantern Point', xOffset: -48, x: -48, y: 74, z: -3060, camp: 'mast',    survivors: 3 }
      ]
    },
    {
      id: 2,
      code: 'S-03',
      name: 'Whiteout Squall',
      region: 'Scoresby Sound Blizzard',
      stormTier: 2,
      seed: 319,
      length: 4400,
      parTime: 82,
      fuelStart: 94,
      fjordCurveAmp: 265,
      fjordCurveFreq: 0.0016,
      fjordHalfWidth: 245,
      ridgeHeight: 300,
      briefing: 'Visibility is dropping in heavy arctic snowfall and wing icing climbs fast above 95m. Stay low between drops, fire thermal boost to shed ice, and touch down at Outpost Charlie.',
      runway: { x: 0, z: -4320, length: 265, width: 44, name: 'Outpost Charlie Strip' },
      beacons: [
        { id: 'b3-1', name: 'Frostbite Mooring',   xOffset: -58, x: -58, y: 64, z: -820,  camp: 'floe',    survivors: 4 },
        { id: 'b3-2', name: 'Snowcat Wreck 14',    xOffset: 62,  x: 62,  y: 82, z: -1720, camp: 'snowcat', survivors: 5 },
        { id: 'b3-3', name: 'Glacier Dome West',   xOffset: -64, x: -64, y: 88, z: -2610, camp: 'tents',   survivors: 3 },
        { id: 'b3-4', name: 'Iceberg Gate North',  xOffset: 46,  x: 46,  y: 68, z: -3500, camp: 'mast',    survivors: 4 }
      ]
    },
    {
      id: 3,
      code: 'S-04',
      name: 'Geomagnetic Storm',
      region: 'Polar Cap Substorm Sector',
      stormTier: 3,
      seed: 433,
      length: 4900,
      parTime: 90,
      fuelStart: 92,
      fjordCurveAmp: 290,
      fjordCurveFreq: 0.0015,
      fjordHalfWidth: 240,
      ridgeHeight: 325,
      briefing: 'A full geomagnetic substorm is lighting up the polar sky with violet curtains and ridge lightning. Deliver four emergency drops or hoist crews and land at Polar Command Omega.',
      runway: { x: 0, z: -4820, length: 260, width: 44, name: 'Polar Command Omega' },
      beacons: [
        { id: 'b4-1', name: 'Aurora Spire Camp',   xOffset: 54,  x: 54,  y: 74, z: -920,  camp: 'mast',    survivors: 4 },
        { id: 'b4-2', name: 'Midnight Glacier',    xOffset: -52, x: -52, y: 82, z: -1940, camp: 'tents',   survivors: 5 },
        { id: 'b4-3', name: 'Black Ice Convoy',    xOffset: 60,  x: 60,  y: 72, z: -2940, camp: 'snowcat', survivors: 6 },
        { id: 'b4-4', name: 'Valkyrie Ice Shelf',  xOffset: -42, x: -42, y: 76, z: -3960, camp: 'floe',    survivors: 5 }
      ]
    },
    {
      id: 4,
      code: 'S-05',
      name: 'Icebreaker Rendezvous',
      region: 'Baffin Pack-Ice Channel',
      stormTier: 3,
      seed: 547,
      length: 5300,
      parTime: 98,
      fuelStart: 90,
      fjordCurveAmp: 305,
      fjordCurveFreq: 0.00145,
      fjordHalfWidth: 240,
      ridgeHeight: 335,
      briefing: 'Icebreaker R/V Borealis is cutting a lit channel mid-fjord. Rendezvous low over her floodlit deck to refuel & shed ice, hoist stranded crews (H) or thread all four beacons, and land at Station Delta.',
      runway: { x: 0, z: -5220, length: 260, width: 44, name: 'Station Delta Strip' },
      icebreaker: { z: -2650, xOffset: -26, name: 'R/V Borealis' },
      beacons: [
        { id: 'b5-1', name: 'Pack-Ice Camp 9',      xOffset: -54, x: -54, y: 72, z: -1020, camp: 'floe',    survivors: 5 },
        { id: 'b5-2', name: 'Borealis Bow Relay',   xOffset: 56,  x: 56,  y: 76, z: -2140, camp: 'mast',    survivors: 4 },
        { id: 'b5-3', name: 'Drift Lead Station',   xOffset: -58, x: -58, y: 74, z: -3260, camp: 'tents',   survivors: 6 },
        { id: 'b5-4', name: 'Pressure Ridge Bravo', xOffset: 48,  x: 48,  y: 80, z: -4320, camp: 'snowcat', survivors: 5 }
      ]
    },
    {
      id: 5,
      code: 'S-06',
      name: 'Aurora Crown',
      region: 'Magnetic North Crown Trench',
      stormTier: 4,
      seed: 661,
      length: 5700,
      parTime: 108,
      fuelStart: 88,
      fjordCurveAmp: 320,
      fjordCurveFreq: 0.00155,
      fjordHalfWidth: 235,
      ridgeHeight: 355,
      briefing: 'Coronal Aurora Crown Surge — peak geomagnetic fury with crimson-magenta curtains and fierce ridge lightning. Use sonar pings (F), flares (G), rescue hoist (H), and icebreaker refuel to save the final four teams and land at Citadel North.',
      runway: { x: 0, z: -5620, length: 255, width: 44, name: 'Citadel North Field' },
      icebreaker: { z: -2920, xOffset: 30, name: 'R/V Borealis' },
      beacons: [
        { id: 'b6-1', name: 'Crown Zenith Relay',  xOffset: 58,  x: 58,  y: 80, z: -1100, camp: 'mast',    survivors: 5 },
        { id: 'b6-2', name: 'Substorm Shelf 4',    xOffset: -60, x: -60, y: 84, z: -2300, camp: 'tents',   survivors: 6 },
        { id: 'b6-3', name: 'Magnetosphere Wreck', xOffset: 54,  x: 54,  y: 76, z: -3500, camp: 'snowcat', survivors: 5 },
        { id: 'b6-4', name: 'Polar Crown Spire',   xOffset: -48, x: -48, y: 82, z: -4680, camp: 'floe',    survivors: 6 }
      ]
    },
    {
      id: 6,
      code: 'S-07',
      name: 'Avalanche Valley',
      region: 'Disko Glacier Avalanche Gorge',
      stormTier: 4,
      seed: 773,
      length: 6100,
      parTime: 116,
      fuelStart: 88,
      fjordCurveAmp: 335,
      fjordCurveFreq: 0.00155,
      fjordHalfWidth: 230,
      ridgeHeight: 375,
      briefing: 'A glacier avalanche has buried four expedition camps deep in Disko Gorge under a Tier-4 crown surge. Switch on FLIR Thermal Camera (V) to pinpoint heat signatures, drop Supply Caches (B), hoist critical teams (H), and land at Glacier Ridge Strip.',
      runway: { x: 0, z: -6020, length: 255, width: 44, name: 'Glacier Ridge Strip' },
      icebreaker: { z: -3100, xOffset: -28, name: 'R/V Borealis' },
      beacons: [
        { id: 'b7-1', name: 'Avalanche Bowl East',  xOffset: -56, x: -56, y: 78, z: -1180, camp: 'tents',   survivors: 5 },
        { id: 'b7-2', name: 'Buried Snowcat 9',     xOffset: 62,  x: 62,  y: 86, z: -2460, camp: 'snowcat', survivors: 6 },
        { id: 'b7-3', name: 'Serac Thermal Pocket', xOffset: -58, x: -58, y: 80, z: -3740, camp: 'floe',    survivors: 5 },
        { id: 'b7-4', name: 'Gorge Relay Spire',    xOffset: 50,  x: 50,  y: 84, z: -5020, camp: 'mast',    survivors: 6 }
      ]
    },
    {
      id: 7,
      code: 'S-08',
      name: 'Polar Dawn Medevac',
      region: 'North Pole Dawn Trench',
      stormTier: 5,
      seed: 887,
      length: 6500,
      parTime: 126,
      fuelStart: 86,
      fjordCurveAmp: 350,
      fjordCurveFreq: 0.0016,
      fjordHalfWidth: 225,
      ridgeHeight: 395,
      briefing: 'Final medevac under Polar Vortex Collapse as faint arctic dawn breaks along the northern horizon. Prioritize critical triage camps with FLIR Thermal (V), Supply Caches (B), Sonar (F), and Rescue Hoist (H), then touch down at Polar Dawn Sanctuary.',
      runway: { x: 0, z: -6420, length: 250, width: 44, name: 'Polar Dawn Sanctuary' },
      icebreaker: { z: -3320, xOffset: 30, name: 'R/V Borealis' },
      beacons: [
        { id: 'b8-1', name: 'Vortex Medevac Alpha', xOffset: 58,  x: 58,  y: 82, z: -1260, camp: 'tents',   survivors: 6 },
        { id: 'b8-2', name: 'Dawn Edge Icefield',   xOffset: -64, x: -64, y: 88, z: -2640, camp: 'floe',    survivors: 6 },
        { id: 'b8-3', name: 'Polar Core Convoy',    xOffset: 56,  x: 56,  y: 80, z: -4020, camp: 'snowcat', survivors: 7 },
        { id: 'b8-4', name: 'Sanctuary Approach 1', xOffset: -46, x: -46, y: 84, z: -5380, camp: 'mast',    survivors: 6 }
      ]
    }
  ];

  // 16 Hangar Refits (3 dealt between sorties via keys 7 / 8 / 9)
  Aurora.REFITS = [
    {
      id: 'deice-boots',
      name: 'De-Ice Heater Boots',
      tag: 'THERMAL',
      stat: '-45% icing rate · +50% melt speed',
      desc: 'Pneumatic thermal leading-edge boots shed arctic rime ice rapidly.',
      mods: { icingRateMult: 0.55, deiceMeltMult: 1.5 }
    },
    {
      id: 'aux-tanks',
      name: 'Auxiliary Fuel Tanks',
      tag: 'RANGE',
      stat: '+35% fuel reserve · +15% drop refuel',
      desc: 'Internal pontoon bladder tanks extend storm-diversion endurance.',
      mods: { maxFuelMult: 1.35, dropRefuelBonus: 15 }
    },
    {
      id: 'turbo-overdrive',
      name: 'Turboprop Overdrive',
      tag: 'THRUST',
      stat: '+16% cruise thrust · +25% boost power',
      desc: 'High-altitude compressor blades surge climb power and sprint speed.',
      mods: { thrustMult: 1.16, boostMult: 1.25 }
    },
    {
      id: 'high-lift-flaps',
      name: 'High-Lift Arctic Flaps',
      tag: 'AGILITY',
      stat: '-22% stall speed · +24% roll authority',
      desc: 'Slotted Fowler flaps tighten fjord canyon banks and slow approaches.',
      mods: { stallSpeedMult: 0.78, agilityMult: 1.24 }
    },
    {
      id: 'long-searchlight',
      name: 'Long-Beam Searchlight',
      tag: 'OPTICS',
      stat: '+42% beacon capture radius · 2x beam',
      desc: 'Xenon arc floodlight locks onto flare rings early in whiteout mist.',
      mods: { captureRadiusMult: 1.42, beamIntensityMult: 1.6 }
    },
    {
      id: 'storm-gyro',
      name: 'Storm Stabilizer Gyro',
      tag: 'STABILITY',
      stat: '-55% wind gust drift & turbulence',
      desc: 'Triple-axis digital yaw damper cancels katabatic fjord shear.',
      mods: { gustResistMult: 0.45 }
    },
    {
      id: 'precision-winch',
      name: 'Precision Chute Winch',
      tag: 'RESCUE',
      stat: '+30% rescue score · +35% bullseye zone',
      desc: 'Smart drogue release improves pin-point medical crate drops.',
      mods: { scoreMult: 1.3, bullseyeMult: 1.35 }
    },
    {
      id: 'cryo-injector',
      name: 'Cryo-Fuel Injector',
      tag: 'EFFICIENCY',
      stat: '-26% fuel burn · cooler boost exhaust',
      desc: 'Variable fuel-air metering slashes burn under full storm throttle.',
      mods: { fuelBurnMult: 0.74 }
    },
    {
      id: 'titanium-floats',
      name: 'Titanium Ice Floats',
      tag: 'LANDING',
      stat: '+50% touchdown tolerance · +40% braking',
      desc: 'Reinforced ski-pontoons absorb rough ice landings and stop short.',
      mods: { landingToleranceMult: 1.5, brakeMult: 1.4 }
    },
    {
      id: 'hoist-servo',
      name: 'Hoist Winch Servo',
      tag: 'HOIST',
      stat: '+35% hoist envelope · +35% winch speed',
      desc: 'High-torque brushless rescue winch widens hover envelope and lifts crews fast.',
      mods: { hoistRadiusMult: 1.35, hoistSpeedMult: 1.35 }
    },
    {
      id: 'sonar-array',
      name: 'Sonar Array',
      tag: 'SONAR',
      stat: '+45% sonar lock range · -30% cooldown',
      desc: 'Phased-array acoustic pulse pierces whiteout fog to lock distant beacons.',
      mods: { sonarRangeMult: 1.45, sonarCooldownMult: 0.70 }
    },
    {
      id: 'flare-dispenser',
      name: 'Flare Dispenser',
      tag: 'FLARES',
      stat: '+4 illumination flares · +35% burn time',
      desc: 'Underwing magnesium chute rack carries extra long-burn arctic flares.',
      mods: { flareCountBonus: 4, flareDurationMult: 1.35 }
    },
    {
      id: 'flir-gimbal',
      name: 'FLIR Thermal Gimbal',
      tag: 'FLIR',
      stat: '+45% thermal range · +35% FLIR bonus',
      desc: 'Stabilized infrared turret resolves buried avalanche heat signatures at long range.',
      mods: { thermalRangeMult: 1.45, thermalBonusMult: 1.35 }
    },
    {
      id: 'medbay-heater',
      name: 'Cabin Medbay Heater',
      tag: 'MEDEVAC',
      stat: '+65% cabin stabilization · +20% triage score',
      desc: 'Pressurized thermal medbay stabilizes critical hypothermia survivors rapidly in flight.',
      mods: { triageStabilizeMult: 1.65, triageScoreMult: 1.20 }
    },
    {
      id: 'supply-cache-rack',
      name: 'Supply Cache Rack',
      tag: 'CACHE',
      stat: '+2 supply caches · +35% drop zone radius',
      desc: 'Underbelly medical crate bay carries extra parachute caches with guided drogues.',
      mods: { cacheCountBonus: 2, cacheRadiusMult: 1.35 }
    },
    {
      id: 'avalanche-receiver',
      name: 'Avalanche Beacon Receiver',
      tag: 'TRIAGE',
      stat: '+35% triage bonus · +65% triage lock range',
      desc: '457 kHz transceiver decodes critical distress beacons through dense glacier whiteout.',
      mods: { triageScoreMult: 1.35, triageRevealRangeMult: 1.65 }
    }
  ];

  // 24 Unlockable Feats
  Aurora.FEATS = [
    { id: 'FIRST_FLARE',      name: 'First Signal',       icon: 'FLR', desc: 'Thread your first arctic rescue beacon ring.' },
    { id: 'BULLSEYE_DROP',    name: 'Pinpoint Drop',      icon: 'EYE', desc: 'Thread a beacon ring within 6m of center.' },
    { id: 'PERFECT_SORTIE',   name: 'Clean Sweep',        icon: 'SWP', desc: 'Hit 3+ bullseye drops in a single sortie.' },
    { id: 'ICE_BREAKER',      name: 'De-Ice Mastery',     icon: 'ICE', desc: 'Recover safely after wing icing exceeds 55%.' },
    { id: 'LOW_PASS',         name: 'Fjord Skimmer',      icon: 'LOW', desc: 'Skim under 24m altitude over ice for 3.5s at >48 m/s.' },
    { id: 'RIVAL_BEATEN',     name: 'Ahead of the Ghost', icon: 'GHT', desc: 'Finish a sortie ahead of the ghost rival plane.' },
    { id: 'LEGEND_SLAYER',    name: 'Aurora Ace',         icon: 'ACE', desc: 'Beat the Aurora Ghost (Legend tier) rival.' },
    { id: 'BUTTER_LANDING',   name: 'Feather Touchdown',  icon: 'TDN', desc: 'Touch down on an ice runway at < 3.6 m/s sink rate.' },
    { id: 'FUEL_MISER',       name: 'Reserve Discipline', icon: 'FUL', desc: 'Land on the ice runway with > 40% fuel remaining.' },
    { id: 'STORM_RIDER',      name: 'Substorm Pilot',     icon: 'STM', desc: 'Complete a sortie in Storm 3+ (Geomagnetic or higher).' },
    { id: 'COCKPIT_PILOT',    name: 'IFR Night Eyes',     icon: 'IFR', desc: 'Thread 2 rescue beacons from Cockpit camera view.' },
    { id: 'FULL_CAMPAIGN',    name: 'Polar Legend',       icon: 'LGD', desc: 'Complete all 8 sorties and rescue all 32 teams.' },
    { id: 'FIRST_HOIST',      name: 'Winch Extraction',   icon: 'HST', desc: 'Extract stranded survivors aboard using the rescue hoist (H).' },
    { id: 'SONAR_HUNTER',     name: 'Whiteout Sonar',     icon: 'SNR', desc: 'Lock a beacon with Sonar Ping (F) and rescue that camp.' },
    { id: 'FLARE_GUIDE',      name: 'Flare-Guided Drop',  icon: 'FLG', desc: 'Thread a beacon ring illuminated by a dropped flare (G).' },
    { id: 'SHIP_REFUEL',      name: 'Icebreaker Refuel',  icon: 'SHP', desc: 'Rendezvous low over the icebreaker ship to refuel in flight.' },
    { id: 'CROWN_SURVIVOR',   name: 'Aurora Crown Ace',   icon: 'CRN', desc: 'Complete Sortie 6 (Aurora Crown) in the Tier-4 storm.' },
    { id: 'CABIN_STABILIZED', name: 'Medbay 100%',        icon: 'STB', desc: 'Stabilize rescued survivors aboard cabin medbay to 100%.' },
    { id: 'THERMAL_LOCK',     name: 'FLIR Thermal Lock',  icon: 'FLI', desc: 'Rescue a beacon ring or hoist while FLIR Thermal (V) is active.' },
    { id: 'CRITICAL_TRIAGE',  name: 'Critical Medevac',   icon: 'CRI', desc: 'Rescue a CRITICAL-triage survivor camp by ring drop or hoist.' },
    { id: 'CACHE_DELIVERY',   name: 'Supply Cache Drop',  icon: 'CCH', desc: 'Land a Supply Cache Drop (B) onto an uncleared survivor camp.' },
    { id: 'AVALANCHE_ACE',    name: 'Avalanche Valley',   icon: 'AVL', desc: 'Complete Sortie 7 (Avalanche Valley) in the Tier-4 storm.' },
    { id: 'VORTEX_CONQUEROR', name: 'Polar Vortex Ace',   icon: 'VTX', desc: 'Complete Sortie 8 (Polar Dawn Medevac) in the Tier-5 storm.' },
    { id: 'ALL_32_BEACONS',   name: '32-Beacon Vanguard', icon: 'B32', desc: 'Rescue all 32 named survivor beacons across all 8 sorties.' }
  ];

  // 3 Ghost Rival Pace Tiers
  Aurora.RIVAL_TIERS = [
    { id: 'rookie',  name: 'Coast Guard Patrol', speedScale: 0.88, color: 0x3ef0ff, hex: '#3ef0ff', badge: 'TIER 1' },
    { id: 'veteran', name: 'Nordic Ace',         speedScale: 1.00, color: 0x58ffd1, hex: '#58ffd1', badge: 'TIER 2' },
    { id: 'legend',  name: 'Aurora Ghost',       speedScale: 1.13, color: 0xd07bff, hex: '#d07bff', badge: 'TIER 3' }
  ];

  // 3 Selectable Aircraft Liveries
  Aurora.LIVERIES = [
    {
      id: 'coast-guard',
      name: 'Arctic SAR Vermilion',
      primary: 0xe94b28,
      secondary: 0xf1f6ff,
      accent: 0xffc847,
      belly: 0x223047,
      swatch: ['#e94b28', '#f1f6ff', '#ffc847']
    },
    {
      id: 'aurora-navy',
      name: 'Polar Midnight Gold',
      primary: 0x1b4585,
      secondary: 0x36ddff,
      accent: 0xffd046,
      belly: 0x131d32,
      swatch: ['#1b4585', '#36ddff', '#ffd046']
    },
    {
      id: 'glacier-ops',
      name: 'Glacier Hi-Vis Yellow',
      primary: 0xf4c724,
      secondary: 0x243144,
      accent: 0xff4636,
      belly: 0x1a2230,
      swatch: ['#f4c724', '#243144', '#ff4636']
    }
  ];

  // Helper to aggregate active refit modifiers
  Aurora.computeRefitStats = function (ownedIds) {
    var out = {
      icingRateMult: 1,
      deiceMeltMult: 1,
      maxFuelMult: 1,
      dropRefuelBonus: 0,
      thrustMult: 1,
      boostMult: 1,
      stallSpeedMult: 1,
      agilityMult: 1,
      captureRadiusMult: 1,
      beamIntensityMult: 1,
      gustResistMult: 1,
      scoreMult: 1,
      bullseyeMult: 1,
      fuelBurnMult: 1,
      landingToleranceMult: 1,
      brakeMult: 1,
      hoistRadiusMult: 1,
      hoistSpeedMult: 1,
      sonarRangeMult: 1,
      sonarCooldownMult: 1,
      flareCountBonus: 0,
      flareDurationMult: 1,
      thermalRangeMult: 1,
      thermalBonusMult: 1,
      triageStabilizeMult: 1,
      triageScoreMult: 1,
      cacheCountBonus: 0,
      cacheRadiusMult: 1,
      triageRevealRangeMult: 1
    };
    if (!ownedIds || !ownedIds.length) return out;
    for (var i = 0; i < ownedIds.length; i++) {
      for (var j = 0; j < Aurora.REFITS.length; j++) {
        if (Aurora.REFITS[j].id === ownedIds[i]) {
          var mods = Aurora.REFITS[j].mods;
          for (var k in mods) {
            if (!Object.prototype.hasOwnProperty.call(mods, k)) continue;
            if (k === 'dropRefuelBonus' || k === 'flareCountBonus' || k === 'cacheCountBonus') out[k] += mods[k];
            else out[k] *= mods[k];
          }
        }
      }
    }
    return out;
  };
})(window);
