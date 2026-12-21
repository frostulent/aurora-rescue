/* ============================================================================
 * AURORA RESCUE — Deterministic Shot Staging (?shot=cover|cockpit|title|victory)
 * Configures real 3D game state, camera, weather, all 8 active rescue systems
 * (hoist, sonar, flares, forecast, icebreaker, FLIR thermal, medevac triage,
 * supply cache drop), rival, fireworks, and HUD deterministically from URL
 * query parameters for reproducible 1280x720 screenshots.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function parseQuery() {
    var out = {};
    var qs = (global.location && global.location.search) || '';
    if (qs.charAt(0) === '?') qs = qs.slice(1);
    if (!qs) return out;
    var parts = qs.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      if (kv[0]) out[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
    }
    return out;
  }

  function seedStageFeats(game, count) {
    game.feats.records.feats = {};
    for (var i = 0; i < Math.min(count, Aurora.FEATS.length); i++) {
      game.feats.records.feats[Aurora.FEATS[i].id] = 1760000000000 + i * 1000;
    }
  }

  Aurora.ShotStaging = {
    parseQuery: parseQuery,

    applyIfRequested: function (game) {
      var q = parseQuery();
      var shot = (q.shot || '').toLowerCase();
      if (!shot) return false;
      var seed = parseInt(q.seed || '1', 10) || 1;

      if (shot === 'title' || shot === 'start') {
        this._stageTitle(game, seed);
        return true;
      }
      if (shot === 'cover' || shot === 'play') {
        this._stageCover(game, seed);
        return true;
      }
      if (shot === 'cockpit') {
        this._stageCockpit(game, seed);
        return true;
      }
      if (shot === 'victory' || shot === 'end') {
        this._stageVictory(game, seed);
        return true;
      }
      return false;
    },

    _stageTitle: function (game, seed) {
      seedStageFeats(game, 14);
      game.feats.records.totalRescued = 112;
      game.feats.records.campaignsCompleted = 1;
      game.feats.records.bestTimes = { '0': 61.4, '1': 70.8, '2': 79.2, '3': 87.5, '4': 94.1, '5': 103.6 };
      game.feats.records.bestGrades = { '0': 'S', '1': 'A', '2': 'S', '3': 'S+', '4': 'S', '5': 'A' };

      game.ownedRefits = ['flir-gimbal', 'medbay-heater', 'hoist-servo', 'sonar-array'];
      game.loadSortie(6, true); // S-07 Avalanche Valley (dramatic aurora + lit icebreaker)
      game.scene.fog.density = 0.00040;
      game.mode = 'title';
      game.cameraMode = 'chase';
      game.simTime = 18.6 + seed * 0.1;
      game.aircraft.setLivery('coast-guard');

      // Heroic seaplane banking cleanly in the upper-right sky well above the 2-row sortie grid
      var z0 = -575;
      var cx = game.terrain.fjordCenterX(z0);
      game.plane.pos.set(cx + 28, 86, z0);
      game.plane.heading = -0.52;
      game.plane.pitch = 0.06;
      game.plane.bank = -0.24;
      game.plane.speed = 64;
      game.plane.throttle = 0.85;
      game.plane.boosting = true;
      game.plane.propAngle = 3.1;

      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);
      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Place lit icebreaker R/V Borealis visibly in the open fjord channel on the right
      var shipZ = z0 - 175;
      game.rescue.placeIcebreakerForStage(game.terrain.fjordCenterX(shipZ) + 52, shipZ, 0.24);
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, game.simTime, game.sortie.seed);

      // Frame full hero aircraft + lit icebreaker + aurora curtains cleanly right of config card
      game.stagedCamera = {
        pos: new THREE.Vector3(cx + 5, 86, z0 + 38),
        lookAt: new THREE.Vector3(cx + 15, 73, z0 - 95)
      };

      game.worldLife.uniforms.uIntensity.value = 1.72;
      game.worldLife.uniforms.uColorShift.value = 0.88;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCover: function (game, seed) {
      seedStageFeats(game, 15);
      game.ownedRefits = ['flir-gimbal', 'medbay-heater', 'supply-cache-rack', 'hoist-servo', 'sonar-array'];
      game.loadSortie(4, false); // S-05 Icebreaker Rendezvous (open fjord, rich emerald/violet aurora + ship)
      game.scene.fog.density = 0.00040; // Crisp fjord walls, moon & aurora horizon
      game.mode = 'flying';
      game.cameraMode = 'chase';
      game.simTime = 44.0 + seed * 0.15;
      game.sortieTime = 54.2;
      game.score = 6240;
      game.aircraft.setLivery('coast-guard');

      // Mark first 2 beacons rescued so HUD shows 2/4 and Beacon 3 is glowing target ahead
      game.beacons.markRescued(game.beacons.beacons[0], true);
      game.beacons.markRescued(game.beacons.beacons[1], false);
      var target = game.beacons.beacons[2]; // Drift Lead Station (CRITICAL triage)

      // Hero plane in 3/4 rear-starboard chase view, LARGE & 100% INSIDE FRAME:
      // 138m behind Beacon 3 so Beacon 3's hollow orange ring sits cleanly ahead-center (no white disc).
      var planeZ = target.pos.z + 138;
      var planeX = target.pos.x - 18;
      var planePos = new THREE.Vector3(planeX, 42, planeZ);
      var aimHdg = Math.atan2(target.pos.x - planePos.x, -(target.pos.z - planePos.z));

      game.plane.pos.copy(planePos);
      game.plane.heading = aimHdg + 0.08;
      game.plane.pitch = -0.04;
      game.plane.bank = -0.15;
      game.plane.speed = 32;
      game.plane.vsi = -0.3;
      game.plane.agl = Math.round(planePos.y - 2.4);
      game.plane.throttle = 0.62;
      game.plane.boosting = false;
      game.plane.boostEnergy = 0.86;
      game.plane.fuel = game.plane.maxFuel * 0.78;
      game.plane.icing = 12;
      game.plane.gustVec.set(6.4, 0.8);
      game.plane.propAngle = 1.7;

      // Grounded survivor camp directly beneath/slightly ahead of the plane for a THIN, VERTICAL hoist
      // Move Beacon 1's unused camp group cleanly beneath the plane & hide its distant rescued ring
      var campSource = game.beacons.beacons[0];
      var hoistCampPos = new THREE.Vector3(planePos.x + 2.5, 0, planePos.z - 6.0);
      var hoistCampGroup = campSource.root.children[2];
      campSource.ringGroup.visible = false;
      campSource.pillarGroup.visible = false;
      if (hoistCampGroup) {
        hoistCampGroup.position.set(hoistCampPos.x, 0, hoistCampPos.z);
        // Dark slate ice pad for contrast; keep tents/figures crisp & readable (NOT bloated blobs)
        if (hoistCampGroup.children[0] && hoistCampGroup.children[0].material) {
          hoistCampGroup.children[0].material.color.setHex(0x182b42);
        }
        for (var ci = 1; ci < hoistCampGroup.children.length; ci++) {
          var cm = hoistCampGroup.children[ci];
          if (cm === campSource.fireCore) {
            cm.scale.setScalar(0.85);
            cm.material.color.setHex(0xff9c38);
          } else {
            cm.scale.setScalar(1.22);
            if (cm.material && cm.material.color) {
              cm.material.color.setHex(ci <= 2 ? 0xf2521d : 0xff7b29);
              if (cm.material.emissive) cm.material.emissive.setHex(0x4a1404);
            }
          }
        }
      }

      // 1) THIN, VERTICAL steel hoist cable + crisp rescue basket mid-lowering right above camp tents
      game.rescue.stageHoistVisual(planePos, hoistCampPos, target, 0.46, 4, {
        basketScale: 1.32,
        lightIntensity: 0.75,
        cableRadiusScale: 0.85,
        cableColor: 0xeaf6ff,
        cableGlowColor: 0x58ffd0,
        cableGlowOpacity: 0.24
      });

      // 2) Crisp thin cyan Sonar ring (no white disc) + clean hollow Beacon 3 ring ahead
      game.rescue.stageSonarVisual(planePos, target, 24.0, {
        ringColor: 0x22d6ff,
        ringOpacity: 0.42,
        discOpacity: 0,
        ringFlatY: 0.28,
        beaconFlareOpacity: 0.28,
        beaconCoreOpacity: 0.14,
        beaconLightIntensity: 0.75
      });
      target.outerRingMat.opacity = 0.86;
      target.innerRingMat.opacity = 0.62;
      target.haloMat.opacity = 0.05; // Keeps ring center crisp & hollow (zero white blowout!)

      // 3) One lit Illumination Flare off to upper-left-mid so it reads warmly without glare
      game.rescue.stageFlareVisual(new THREE.Vector3(target.pos.x - 62, 50, target.pos.z + 28), 5, {
        spriteScale: 11,
        spriteOpacity: 0.62,
        lightIntensity: 0.90
      });

      // 4) Icebreaker R/V Borealis FULLY IN FRAME lower-right (ahead-right, above minimap)
      var shipZ = target.pos.z - 28;
      game.rescue.placeIcebreakerForStage(target.pos.x + 68, shipZ, 0.32);
      game.rescue.shipLight.intensity = 2.6;
      game.rescue.ship.distToPlane = Math.round(planePos.distanceTo(game.rescue.ship.pos));

      // 5) Aurora Forecast in active SUBSTORM PEAK phase
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, 48.0, game.sortie.seed);

      // 6-8) Medevac v3 systems lit in HUD + visible falling parachute Supply Cache crate ahead-right
      game.medevac.stageThermalVisual(true, 2, target.def.name, Math.round(planePos.distanceTo(target.groundPos)), game.beacons, game.storm, { hudOnly: true });
      game.medevac.stageTriageCabin(target, 4, 2, 84);
      game.medevac.stageCacheVisual(new THREE.Vector3(target.pos.x + 28, 30, target.pos.z + 36), 3);

      // Translucent cyan ghost rival plane ahead-right in distance
      game.rival.setTier('veteran');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x + 66, target.pos.y + 8, target.pos.z - 88),
        aimHdg - 0.05,
        0.02,
        -0.10
      );
      game.rivalDelta = -2.4;

      // Seed twin contrails behind hero aircraft
      for (var k = 10; k >= 0; k--) {
        game.plane.pos.set(
          planePos.x - Math.sin(game.plane.heading) * k * 4.2,
          planePos.y - k * 0.10,
          planePos.z + Math.cos(game.plane.heading) * k * 4.2
        );
        game.aircraft.syncFromPhysics(game.plane, game.simTime - k * 0.06, game.getRefitStats(), true);
        game.effects.update(0.04, game.simTime - k * 0.06, game.plane.pos, Aurora.STORMS[1], game.plane, game.aircraft.root, game.beacons);
      }
      game.plane.pos.copy(planePos);
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      // Angle searchlight cone downward onto the survivor camp tents beneath/ahead of nose
      game.aircraft.searchCone.rotation.x = -0.52;
      game.aircraft.beamMat.opacity = 0.22;
      game.aircraft.searchPoolLight.intensity = 0.85;
      game.aircraft.heroFill.intensity = 0.42;

      // Balanced 3/4 rear-starboard chase camera:
      // Plane is LARGE & 100% inside frame (tail + wings clear of left HUD), vertical hoist cable +
      // basket + tents below, hollow beacon ring ahead-center, icebreaker fully framed lower-right,
      // moon + emerald-violet aurora curtains strong overhead.
      var camBack = new THREE.Vector3(
        planePos.x - Math.sin(aimHdg) * 30.5 + Math.cos(aimHdg) * 10.5,
        planePos.y + 6.2,
        planePos.z + Math.cos(aimHdg) * 30.5 + Math.sin(aimHdg) * 10.5
      );
      var lookTgt = new THREE.Vector3(
        target.pos.x - 4,
        36,
        target.pos.z - 18
      );
      game.stagedCamera = { pos: camBack, lookAt: lookTgt };

      game.worldLife.uniforms.uIntensity.value = 1.65;
      game.worldLife.uniforms.uColorShift.value = 0.62;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCockpit: function (game, seed) {
      seedStageFeats(game, 19);
      game.ownedRefits = ['flir-gimbal', 'medbay-heater', 'deice-boots', 'storm-gyro', 'sonar-array'];
      game.loadSortie(7, false); // Sortie 8: Polar Dawn Medevac (Storm Tier 5 Polar Vortex Collapse!)
      game.mode = 'flying';
      game.cameraMode = 'cockpit';
      game.simTime = 47.4 + seed * 0.15;
      game.sortieTime = 68.5;
      game.score = 11840;

      game.beacons.markRescued(game.beacons.beacons[0], true);
      var target = game.beacons.beacons[1]; // Dawn Edge Icefield (CRITICAL)

      var planeZ = target.pos.z + 220;
      var planeX = game.terrain.fjordCenterX(planeZ) + 18;
      var planePos = new THREE.Vector3(planeX, target.pos.y - 4, planeZ);
      var aimHdg = Math.atan2(target.pos.x - planePos.x, -(target.pos.z - planePos.z));

      game.plane.pos.copy(planePos);
      game.plane.heading = aimHdg;
      game.plane.pitch = 0.06;
      game.plane.bank = 0.13;
      game.plane.speed = 64;
      game.plane.vsi = 1.8;
      game.plane.agl = Math.round(planePos.y - 2.4);
      game.plane.throttle = 0.88;
      game.plane.boosting = false;
      game.plane.boostEnergy = 0.82;
      game.plane.fuel = game.plane.maxFuel * 0.62;
      game.plane.icing = 56;
      game.plane.gustVec.set(-15.6, 2.1);

      // Active Sonar lock (ring placed cleanly below eye-line so it never slices across windshield) +
      // Forecast + FLIR Thermal + Triage/Cabin + Cache visible on IFR cockpit HUD strip
      game.rescue.hoist.aboardCount = 6;
      game.rescue.flares.remaining = 4;
      game.rescue.stageSonarVisual(planePos, target, 42, {
        ringColor: 0x22e0ff,
        ringOpacity: 0.30,
        discOpacity: 0,
        ringFlatY: 0.18,
        beaconFlareOpacity: 0.72,
        beaconCoreOpacity: 0.48,
        beaconLightIntensity: 2.0
      });
      game.rescue.sonarGroup.position.y = planePos.y - 30;
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, 46.0, game.sortie.seed);

      game.medevac.stageThermalVisual(true, 3, target.def.name, Math.round(planePos.distanceTo(target.groundPos)), game.beacons, game.storm, { skipCssFilter: true });
      game.medevac.stageTriageCabin(target, 6, 3, 78);
      game.medevac.caches.remaining = 3;

      game.rival.setTier('legend');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x - 42, target.pos.y + 12, target.pos.z + 45),
        aimHdg + 0.06,
        0.04,
        0.16
      );
      game.rivalDelta = -1.4;

      // Dramatic forked storm lightning flashing over the right-hand fjord ridge beside the aurora corona
      game.worldLife.triggerLightningAt(target.pos.x + 88, target.pos.z - 120, 42 + seed);
      game.worldLife.lightningFlash = 0.62;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.92;
      game.worldLife.boltLight.intensity = 3.0;
      game.worldLife.uniforms.uIntensity.value = 2.35;
      game.worldLife.uniforms.uColorShift.value = 1.82;

      for (var i = 0; i < 6; i++) {
        game.effects.update(0.05, game.simTime + i * 0.05, game.plane.pos, game.storm, game.plane, game.aircraft.root, game.beacons);
      }

      game.stagedCamera = null; // Real cockpit camera
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.worldLife.lightningFlash = 0.58;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.92;
      game.freezeStage = true;
    },

    _stageVictory: function (game, seed) {
      seedStageFeats(game, 24);
      game.ownedRefits = [
        'flir-gimbal',
        'medbay-heater',
        'supply-cache-rack',
        'hoist-servo',
        'sonar-array',
        'deice-boots',
        'titanium-floats'
      ];
      game.loadSortie(7, false); // Sortie 8: Polar Dawn Sanctuary ice runway finale!
      game.mode = 'victory';
      game.cameraMode = 'chase';
      game.simTime = 64.0 + seed * 0.1;
      game.aircraft.setLivery('coast-guard');

      for (var i = 0; i < game.beacons.beacons.length; i++) {
        game.beacons.markRescued(game.beacons.beacons[i], i < 3);
      }

      // Park hero rescue seaplane cleanly in the open LEFT foreground on the lit ice runway
      var rw = game.sortie.runway;
      game.plane.pos.set(rw.x - 15, 2.5, rw.z + 20);
      game.plane.heading = 0.28;
      game.plane.pitch = 0.02;
      game.plane.bank = 0;
      game.plane.speed = 0;
      game.plane.throttle = 0.2;
      game.plane.boosting = false;
      game.plane.icing = 4;
      game.plane.fuel = game.plane.maxFuel * 0.56;
      game.plane.onRunway = true;
      game.plane.landed = true;
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Crisp starburst celebration fireworks over Polar Dawn Sanctuary ice runway
      game.effects.clearFireworks();
      var bursts = [
        { pos: new THREE.Vector3(rw.x - 36, 42, rw.z - 52), col: 0x2cffb2, n: 90, s: 101 },
        { pos: new THREE.Vector3(rw.x - 8,  56, rw.z - 84), col: 0xffc83d, n: 95, s: 202 },
        { pos: new THREE.Vector3(rw.x - 62, 34, rw.z - 36), col: 0xff6b2e, n: 80, s: 303 },
        { pos: new THREE.Vector3(rw.x + 14, 46, rw.z - 62), col: 0xf47aff, n: 85, s: 404 }
      ];
      for (var b = 0; b < bursts.length; b++) {
        game.effects.spawnFireworkBurst(bursts[b].pos, bursts[b].col, bursts[b].n, bursts[b].s);
      }
      for (var step = 0; step < 9; step++) {
        game.effects.update(0.044, game.simTime + step * 0.044, game.plane.pos, Aurora.STORMS[0], game.plane, game.aircraft.root, game.beacons);
      }

      // Frame full hero seaplane + runway lights + fireworks LEFT while Rescue Report docks RIGHT
      game.stagedCamera = {
        pos: new THREE.Vector3(rw.x - 21, 10.5, rw.z + 58),
        lookAt: new THREE.Vector3(rw.x + 16, 15.0, rw.z - 30)
      };

      game.lastSummary = {
        sortieId: 7,
        stormTier: 5,
        sortieName: 'Full Polar Campaign Complete (S-01 — S-08)',
        runwayName: rw.name,
        grade: 'S+',
        score: 36480,
        time: 642.5,
        parTime: 760.0,
        beaconsHit: 32,
        totalBeacons: 32,
        survivorsRescued: 155,
        hoistedAboard: 24,
        criticalStabilized: 11,
        thermalRescues: 14,
        cachesDelivered: 9,
        sonarLocks: 15,
        flareGuided: 10,
        shipRefuels: 4,
        bullseyes: 24,
        rivalDelta: -21.6,
        rivalName: 'Nordic Ace',
        touchdownSink: 1.8,
        fuelPct: 56,
        newRecord: true,
        campaignComplete: true,
        earnedFeats: ['FULL_CAMPAIGN', 'VORTEX_CONQUEROR', 'ALL_32_BEACONS', 'THERMAL_LOCK', 'CRITICAL_TRIAGE', 'CACHE_DELIVERY']
      };

      game.worldLife.uniforms.uIntensity.value = 1.95;
      game.worldLife.uniforms.uColorShift.value = 1.72;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    }
  };
})(window);
