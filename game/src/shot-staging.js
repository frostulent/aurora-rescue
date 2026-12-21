/* ============================================================================
 * AURORA RESCUE — Deterministic Shot Staging (?shot=cover|cockpit|title|victory)
 * Configures real 3D game state, camera, weather, rescue systems (hoist, sonar,
 * flares, forecast, icebreaker), rival, fireworks, and HUD deterministically
 * from URL query parameters for reproducible 1280x720 screenshots.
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
      seedStageFeats(game, 8);
      game.feats.records.totalRescued = 64;
      game.feats.records.campaignsCompleted = 1;
      game.feats.records.bestTimes = { '0': 61.4, '1': 70.8, '2': 79.2, '3': 87.5 };
      game.feats.records.bestGrades = { '0': 'S', '1': 'A', '2': 'S', '3': 'S+' };

      game.ownedRefits = ['hoist-servo', 'sonar-array', 'deice-boots'];
      game.loadSortie(4, true); // S-05 Icebreaker Rendezvous
      game.scene.fog.density = 0.00042;
      game.mode = 'title';
      game.cameraMode = 'chase';
      game.simTime = 18.6 + seed * 0.1;
      game.aircraft.setLivery('coast-guard');

      // Heroic seaplane banking gracefully inside the open right-center sky under aurora
      var z0 = -575;
      var cx = game.terrain.fjordCenterX(z0);
      game.plane.pos.set(cx + 26, 76, z0);
      game.plane.heading = -0.56;
      game.plane.pitch = 0.07;
      game.plane.bank = -0.24;
      game.plane.speed = 64;
      game.plane.throttle = 0.85;
      game.plane.boosting = true;
      game.plane.propAngle = 3.1;

      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);
      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Place lit icebreaker R/V Borealis visibly in the open fjord channel on the right
      var shipZ = z0 - 165;
      game.rescue.placeIcebreakerForStage(game.terrain.fjordCenterX(shipZ) + 46, shipZ, 0.22);
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, game.simTime, game.sortie.seed);

      // Camera frames the ENTIRE hero aircraft + lit icebreaker + aurora cleanly on the right
      game.stagedCamera = {
        pos: new THREE.Vector3(cx + 6, 80, z0 + 36),
        lookAt: new THREE.Vector3(cx + 16, 72, z0 - 95)
      };

      game.worldLife.uniforms.uIntensity.value = 1.62;
      game.worldLife.uniforms.uColorShift.value = 0.56;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCover: function (game, seed) {
      seedStageFeats(game, 9);
      game.ownedRefits = ['hoist-servo', 'sonar-array', 'flare-dispenser'];
      game.loadSortie(4, false); // Sortie 5: Icebreaker Rendezvous (rich emerald+violet aurora + ship)
      game.scene.fog.density = 0.00044; // Keep fjord walls and horizon crisp & readable
      game.mode = 'flying';
      game.cameraMode = 'chase';
      game.simTime = 44.0 + seed * 0.15;
      game.sortieTime = 52.4;
      game.score = 4680;
      game.aircraft.setLivery('coast-guard');

      // Mark first 2 beacons rescued so HUD shows 2/4 and Beacon 3 is glowing target ahead
      game.beacons.markRescued(game.beacons.beacons[0], true);
      game.beacons.markRescued(game.beacons.beacons[1], false);
      var target = game.beacons.beacons[2]; // Drift Lead Station (inside open fjord)

      // Place plane at y=48, inside hoist envelope (<90m horiz, <70m alt, <34 m/s),
      // angled in a 3/4 side-quarter view so the SAR Vermilion hull, gold-orange fuselage
      // side stripe, hoist cable+basket, red/orange camp, beacon ring, ship, and aurora all pop.
      var planeZ = target.pos.z + 84;
      var planeX = target.pos.x - 16;
      var planePos = new THREE.Vector3(planeX, 48, planeZ);
      var aimHdg = Math.atan2(target.pos.x - planePos.x, -(target.pos.z - planePos.z));

      game.plane.pos.copy(planePos);
      game.plane.heading = aimHdg + 0.30;
      game.plane.pitch = -0.02;
      game.plane.bank = -0.22;
      game.plane.speed = 31;
      game.plane.vsi = -0.4;
      game.plane.agl = Math.round(planePos.y - 2.4);
      game.plane.throttle = 0.58;
      game.plane.boosting = false;
      game.plane.boostEnergy = 0.84;
      game.plane.fuel = game.plane.maxFuel * 0.78;
      game.plane.icing = 10; // Keep red wingtips vivid, not frosted pale
      game.plane.gustVec.set(6.8, 0.9);
      game.plane.propAngle = 1.7;

      // Stage all 5 active v2 rescue systems deterministically without overexposure:
      // 1) Hoist cable (thicker dark orange) + 2.2x orange rescue basket above camp
      game.rescue.stageHoistVisual(planePos, target.groundPos, target, 0.36, 4, {
        basketScale: 2.2,
        lightIntensity: 0.45,
        cableRadiusScale: 2.8,
        cableColor: 0xe85a14,
        cableGlowColor: 0xff6a1a,
        cableGlowOpacity: 0.22
      });
      // 2) Thin, subtle cyan sonar ring ONLY (discOpacity: 0) + softened beacon pillar behind plane
      game.rescue.stageSonarVisual(planePos, target, 15.0, {
        ringColor: 0x10b8e8,
        ringOpacity: 0.34,
        discOpacity: 0,
        ringFlatY: 0.36,
        beaconFlareOpacity: 0.22,
        beaconCoreOpacity: 0.12,
        beaconLightIntensity: 0.70
      });
      target.outerRingMat.opacity = 0.80;
      target.innerRingMat.opacity = 0.58;
      target.haloMat.opacity = 0.08;

      // Make staged survivor camp tents/parkas larger & saturated red-orange on dark ice pad (no white blob)
      var campGroup = target.root.children[2];
      if (campGroup && campGroup.children.length) {
        if (campGroup.children[0] && campGroup.children[0].material) {
          campGroup.children[0].material.color.setHex(0x162438);
        }
        for (var ci = 1; ci < campGroup.children.length; ci++) {
          var cm = campGroup.children[ci];
          if (cm === target.fireCore) {
            cm.scale.setScalar(0.7);
            cm.material.color.setHex(0xff6e18);
          } else {
            cm.scale.setScalar(2.15);
            if (cm.material && cm.material.color) {
              cm.material.color.setHex(ci <= 2 ? 0xff3b12 : 0xff5a18);
              if (cm.material.emissive) cm.material.emissive.setHex(0x6e1400);
            }
          }
        }
      }

      // 3) One lit illumination flare off to port-left so its glow never washes out plane or camp
      game.rescue.stageFlareVisual(new THREE.Vector3(target.pos.x - 54, 36, target.pos.z + 10), 5, {
        spriteScale: 10,
        spriteOpacity: 0.55,
        lightIntensity: 0.85
      });
      // 4) Icebreaker R/V Borealis clearly visible ahead-starboard in the open fjord channel
      var shipZ = target.pos.z - 95;
      game.rescue.placeIcebreakerForStage(game.terrain.fjordCenterX(shipZ) + 32, shipZ, 0.44);
      game.rescue.shipLight.intensity = 2.8;
      game.rescue.ship.distToPlane = Math.round(planePos.distanceTo(game.rescue.ship.pos));
      // 5) Aurora Forecast in dramatic SUBSTORM PEAK phase
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, 48.0, game.sortie.seed);

      // Small translucent cyan ghost rival plane ahead-right in distance
      game.rival.setTier('veteran');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x + 72, target.pos.y + 4, target.pos.z - 80),
        aimHdg - 0.06,
        0.02,
        -0.12
      );
      game.rivalDelta = -2.1;

      // Seed twin contrails behind hero aircraft
      for (var k = 12; k >= 0; k--) {
        game.plane.pos.set(
          planePos.x - Math.sin(game.plane.heading) * k * 4.4,
          planePos.y - k * 0.12,
          planePos.z + Math.cos(game.plane.heading) * k * 4.4
        );
        game.aircraft.syncFromPhysics(game.plane, game.simTime - k * 0.06, game.getRefitStats(), true);
        game.effects.update(0.04, game.simTime - k * 0.06, game.plane.pos, Aurora.STORMS[1], game.plane, game.aircraft.root, game.beacons);
      }
      game.plane.pos.copy(planePos);
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      // Tone down searchlight cone & local fill lights in cover staging so SAR Vermilion livery stays rich
      game.aircraft.beamMat.opacity = 0.08;
      game.aircraft.searchPoolLight.intensity = 0.45;
      game.aircraft.heroFill.intensity = 0.36;

      // 3/4 starboard side-quarter chase camera: fuselage side stripe + vermilion hull read clearly,
      // thick orange cable & 2.2x basket descend to saturated red/orange camp, beacon & aurora behind
      var camBack = new THREE.Vector3(
        planePos.x - Math.sin(aimHdg) * 23.5 + Math.cos(aimHdg) * 11.0,
        planePos.y + 2.4,
        planePos.z + Math.cos(aimHdg) * 23.5 + Math.sin(aimHdg) * 11.0
      );
      var lookTgt = new THREE.Vector3(
        target.pos.x - 10,
        41,
        target.pos.z - 40
      );
      game.stagedCamera = { pos: camBack, lookAt: lookTgt };

      game.worldLife.uniforms.uIntensity.value = 1.48;
      game.worldLife.uniforms.uColorShift.value = 0.56;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCockpit: function (game, seed) {
      seedStageFeats(game, 13);
      game.ownedRefits = ['deice-boots', 'storm-gyro', 'sonar-array', 'flare-dispenser'];
      game.loadSortie(5, false); // Sortie 6: Aurora Crown (Storm Tier 4!)
      game.mode = 'flying';
      game.cameraMode = 'cockpit';
      game.simTime = 47.4 + seed * 0.15;
      game.sortieTime = 62.5;
      game.score = 8420;

      game.beacons.markRescued(game.beacons.beacons[0], true);
      var target = game.beacons.beacons[1]; // Substorm Shelf 4 (inside open fjord)

      var planeZ = target.pos.z + 210;
      var planeX = game.terrain.fjordCenterX(planeZ) + 18;
      var planePos = new THREE.Vector3(planeX, target.pos.y - 3, planeZ);
      var aimHdg = Math.atan2(target.pos.x - planePos.x, -(target.pos.z - planePos.z));

      game.plane.pos.copy(planePos);
      game.plane.heading = aimHdg;
      game.plane.pitch = 0.06;
      game.plane.bank = 0.14;
      game.plane.speed = 63;
      game.plane.vsi = 1.9;
      game.plane.agl = Math.round(planePos.y - 2.4);
      game.plane.throttle = 0.86;
      game.plane.boosting = false;
      game.plane.boostEnergy = 0.84;
      game.plane.fuel = game.plane.maxFuel * 0.64;
      game.plane.icing = 54;
      game.plane.gustVec.set(-13.4, 1.8);

      // Active Sonar lock + Forecast + Aboard + Flares visible on IFR cockpit HUD strip
      game.rescue.hoist.aboardCount = 5;
      game.rescue.flares.remaining = 4;
      game.rescue.stageSonarVisual(planePos, target, 68);
      game.rescue.forecast = Aurora.computeAuroraForecast(game.storm, 46.0, game.sortie.seed);

      game.rival.setTier('legend');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x - 42, target.pos.y + 12, target.pos.z + 45),
        aimHdg + 0.06,
        0.04,
        0.16
      );
      game.rivalDelta = -1.2;

      // Dramatic forked storm lightning flashing over the right-hand fjord ridge beside the flare
      game.worldLife.triggerLightningAt(target.pos.x + 88, target.pos.z - 120, 42 + seed);
      game.worldLife.lightningFlash = 0.68;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.95;
      game.worldLife.boltLight.intensity = 3.2;
      game.worldLife.uniforms.uIntensity.value = 2.05;
      game.worldLife.uniforms.uColorShift.value = 1.32;

      for (var i = 0; i < 6; i++) {
        game.effects.update(0.05, game.simTime + i * 0.05, game.plane.pos, game.storm, game.plane, game.aircraft.root, game.beacons);
      }

      game.stagedCamera = null; // Real cockpit camera
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.worldLife.lightningFlash = 0.65;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.95;
      game.freezeStage = true;
    },

    _stageVictory: function (game, seed) {
      seedStageFeats(game, 18);
      game.ownedRefits = ['hoist-servo', 'sonar-array', 'flare-dispenser', 'deice-boots', 'titanium-floats'];
      game.loadSortie(5, false); // Sortie 6: Citadel North Field ice runway!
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
      game.plane.fuel = game.plane.maxFuel * 0.58;
      game.plane.onRunway = true;
      game.plane.landed = true;
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Crisp starburst celebration fireworks & rescue flares over the ice runway sky
      game.effects.clearFireworks();
      var bursts = [
        { pos: new THREE.Vector3(rw.x - 36, 42, rw.z - 52), col: 0x2cffb2, n: 90, s: 101 },
        { pos: new THREE.Vector3(rw.x - 8,  56, rw.z - 84), col: 0xffc83d, n: 95, s: 202 },
        { pos: new THREE.Vector3(rw.x - 62, 34, rw.z - 36), col: 0xff6b2e, n: 80, s: 303 },
        { pos: new THREE.Vector3(rw.x + 14, 46, rw.z - 62), col: 0xf06eff, n: 85, s: 404 }
      ];
      for (var b = 0; b < bursts.length; b++) {
        game.effects.spawnFireworkBurst(bursts[b].pos, bursts[b].col, bursts[b].n, bursts[b].s);
      }
      for (var step = 0; step < 9; step++) {
        game.effects.update(0.044, game.simTime + step * 0.044, game.plane.pos, Aurora.STORMS[0], game.plane, game.aircraft.root, game.beacons);
      }

      // Frame full hero seaplane + blue/green runway lights + fireworks in LEFT half while Rescue Report sits cleanly RIGHT
      game.stagedCamera = {
        pos: new THREE.Vector3(rw.x - 21, 10.5, rw.z + 58),
        lookAt: new THREE.Vector3(rw.x + 16, 15.0, rw.z - 30)
      };

      game.lastSummary = {
        sortieId: 5,
        stormTier: 4,
        sortieName: 'Full Polar Campaign Complete (S-01 — S-06)',
        runwayName: rw.name,
        grade: 'S+',
        score: 24860,
        time: 468.2,
        parTime: 518.0,
        beaconsHit: 24,
        totalBeacons: 24,
        survivorsRescued: 108,
        hoistedAboard: 16,
        sonarLocks: 11,
        flareGuided: 7,
        shipRefuels: 3,
        bullseyes: 18,
        rivalDelta: -16.8,
        rivalName: 'Nordic Ace',
        touchdownSink: 1.9,
        fuelPct: 58,
        newRecord: true,
        campaignComplete: true,
        earnedFeats: ['FULL_CAMPAIGN', 'CROWN_SURVIVOR', 'ALL_24_BEACONS', 'FIRST_HOIST', 'SONAR_HUNTER', 'SHIP_REFUEL']
      };

      game.worldLife.uniforms.uIntensity.value = 1.75;
      game.worldLife.uniforms.uColorShift.value = 1.18;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    }
  };
})(window);
