/* ============================================================================
 * AURORA RESCUE — Deterministic Shot Staging (?shot=cover|cockpit|title|victory)
 * Configures real 3D game state, camera, weather, rival, fireworks, and HUD
 * deterministically from URL query parameters for reproducible screenshots.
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
      seedStageFeats(game, 5);
      game.feats.records.totalRescued = 38;
      game.feats.records.campaignsCompleted = 1;
      game.feats.records.bestTimes = { '0': 61.4, '1': 70.8 };
      game.feats.records.bestGrades = { '0': 'S', '1': 'A' };

      game.ownedRefits = ['deice-boots', 'long-searchlight'];
      game.loadSortie(1, true);
      game.mode = 'title';
      game.cameraMode = 'chase';
      game.simTime = 16.2 + seed * 0.1;
      game.aircraft.setLivery('coast-guard');

      // Heroic seaplane banking gracefully inside the open right-center sky under aurora
      var z0 = -575;
      var cx = game.terrain.fjordCenterX(z0);
      game.plane.pos.set(cx + 24, 77, z0);
      game.plane.heading = -0.58;
      game.plane.pitch = 0.08;
      game.plane.bank = -0.24;
      game.plane.speed = 64;
      game.plane.throttle = 0.85;
      game.plane.boosting = true;
      game.plane.propAngle = 3.1;

      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);
      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Camera frames the ENTIRE hero aircraft cleanly on the right with its searchlight beam cutting toward the flare
      game.stagedCamera = {
        pos: new THREE.Vector3(cx + 6, 80, z0 + 36),
        lookAt: new THREE.Vector3(cx + 12, 85, z0 - 80)
      };

      game.worldLife.uniforms.uIntensity.value = 1.45;
      game.worldLife.uniforms.uColorShift.value = 0.36;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCover: function (game, seed) {
      seedStageFeats(game, 4);
      game.ownedRefits = ['deice-boots', 'long-searchlight'];
      game.loadSortie(1, false); // Sortie 2: Glacier Crosswind (emerald + violet aurora)
      game.mode = 'flying';
      game.cameraMode = 'chase';
      game.simTime = 28.4 + seed * 0.2;
      game.sortieTime = 36.8;
      game.score = 2450;
      game.aircraft.setLivery('coast-guard');

      // Mark first 2 beacons rescued so HUD shows 2/4 and Beacon 3 is glowing target dead ahead!
      game.beacons.markRescued(game.beacons.beacons[0], true);
      game.beacons.markRescued(game.beacons.beacons[1], false);
      var target = game.beacons.beacons[2]; // Blue Crevasse Camp (aligned inside open fjord!)

      var planeZ = target.pos.z + 185;
      var planeX = game.terrain.fjordCenterX(planeZ) - 10;
      var planePos = new THREE.Vector3(planeX, target.pos.y - 4, planeZ);
      var aimHdg = Math.atan2(target.pos.x - planePos.x, -(target.pos.z - planePos.z));

      game.plane.pos.copy(planePos);
      game.plane.heading = aimHdg - 0.04;
      game.plane.pitch = 0.05;
      game.plane.bank = -0.14;
      game.plane.speed = 68;
      game.plane.vsi = 2.4;
      game.plane.agl = Math.round(planePos.y - 2.4);
      game.plane.throttle = 0.88;
      game.plane.boosting = true;
      game.plane.boostEnergy = 0.78;
      game.plane.fuel = game.plane.maxFuel * 0.76;
      game.plane.icing = 24;
      game.plane.gustVec.set(5.4, 0.8);
      game.plane.propAngle = 1.7;

      // Translucent cyan ghost rival plane flying starboard ahead with contrail
      game.rival.setTier('veteran');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x + 38, target.pos.y + 10, target.pos.z + 65),
        aimHdg - 0.06,
        0.02,
        -0.12
      );
      game.rivalDelta = -1.4;

      // Seed twin contrails behind hero aircraft
      for (var k = 14; k >= 0; k--) {
        game.plane.pos.set(
          planePos.x - Math.sin(aimHdg) * k * 5.2,
          planePos.y - k * 0.18,
          planePos.z + Math.cos(aimHdg) * k * 5.2
        );
        game.aircraft.syncFromPhysics(game.plane, game.simTime - k * 0.06, game.getRefitStats(), true);
        game.effects.update(0.05, game.simTime - k * 0.06, game.plane.pos, game.storm, game.plane, game.aircraft.root, game.beacons);
      }
      game.plane.pos.copy(planePos);
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      // Tight hero chase camera: ENTIRE big vermilion seaplane cleanly center-low above control bar,
      // glowing orange beacon ring dead ahead, moonlit frozen fjord + snow ridges, huge aurora ribbons overhead!
      var camBack = new THREE.Vector3(
        planePos.x - Math.sin(aimHdg) * 26.5 + Math.cos(aimHdg) * 4.0,
        planePos.y + 5.6,
        planePos.z + Math.cos(aimHdg) * 26.5 + Math.sin(aimHdg) * 4.0
      );
      var lookTgt = new THREE.Vector3(
        target.pos.x - 2,
        target.pos.y + 12,
        target.pos.z - 25
      );
      game.stagedCamera = { pos: camBack, lookAt: lookTgt };

      game.worldLife.uniforms.uIntensity.value = 1.48;
      game.worldLife.uniforms.uColorShift.value = 0.42;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    },

    _stageCockpit: function (game, seed) {
      seedStageFeats(game, 7);
      game.ownedRefits = ['deice-boots', 'storm-gyro', 'turbo-overdrive'];
      game.loadSortie(3, false); // Sortie 4: Geomagnetic Storm (Storm Tier 3)
      game.mode = 'flying';
      game.cameraMode = 'cockpit';
      game.simTime = 41.2 + seed * 0.15;
      game.sortieTime = 48.5;
      game.score = 5280;

      game.beacons.markRescued(game.beacons.beacons[0], true);
      var target = game.beacons.beacons[1]; // Midnight Glacier (cleanly inside open fjord!)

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
      game.plane.icing = 56;
      game.plane.gustVec.set(-10.8, 1.4);

      game.rival.setTier('legend');
      game.rival.placeForStage(
        new THREE.Vector3(target.pos.x - 42, target.pos.y + 12, target.pos.z + 45),
        aimHdg + 0.06,
        0.04,
        0.16
      );
      game.rivalDelta = -0.9;

      // Dramatic forked storm lightning flashing over the right-hand fjord ridge beside the flare!
      game.worldLife.triggerLightningAt(target.pos.x + 88, target.pos.z - 120, 42 + seed);
      game.worldLife.lightningFlash = 0.72;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.95;
      game.worldLife.boltLight.intensity = 3.2;
      game.worldLife.uniforms.uIntensity.value = 1.72;
      game.worldLife.uniforms.uColorShift.value = 0.92;

      for (var i = 0; i < 6; i++) {
        game.effects.update(0.05, game.simTime + i * 0.05, game.plane.pos, game.storm, game.plane, game.aircraft.root, game.beacons);
      }

      game.stagedCamera = null; // Real cockpit camera
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.worldLife.lightningFlash = 0.68;
      game.worldLife.boltMat.opacity = 1.0;
      game.worldLife.boltGlowMat.opacity = 0.95;
      game.freezeStage = true;
    },

    _stageVictory: function (game, seed) {
      seedStageFeats(game, 12);
      game.ownedRefits = ['deice-boots', 'turbo-overdrive', 'titanium-floats'];
      game.loadSortie(3, false); // Sortie 4: Polar Command Omega ice runway!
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
      game.plane.fuel = game.plane.maxFuel * 0.52;
      game.plane.onRunway = true;
      game.plane.landed = true;
      game.aircraft.syncFromPhysics(game.plane, game.simTime, game.getRefitStats(), true);

      game.rival.root.visible = false;
      game.rival.trailLine.visible = false;

      // Crisp starburst celebration fireworks & rescue flares over the ice runway sky!
      game.effects.clearFireworks();
      var bursts = [
        { pos: new THREE.Vector3(rw.x - 36, 42, rw.z - 52), col: 0x2cffb2, n: 90, s: 101 },
        { pos: new THREE.Vector3(rw.x - 8,  56, rw.z - 84), col: 0xffc83d, n: 95, s: 202 },
        { pos: new THREE.Vector3(rw.x - 62, 34, rw.z - 36), col: 0xff6b2e, n: 80, s: 303 },
        { pos: new THREE.Vector3(rw.x + 14, 46, rw.z - 62), col: 0xd06eff, n: 85, s: 404 }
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
        sortieId: 3,
        sortieName: 'Full Polar Campaign Complete',
        runwayName: rw.name,
        grade: 'S+',
        score: 14820,
        time: 286.4,
        parTime: 312.0,
        beaconsHit: 16,
        totalBeacons: 16,
        survivorsRescued: 66,
        bullseyes: 11,
        rivalDelta: -11.4,
        rivalName: 'Nordic Ace',
        touchdownSink: 2.1,
        fuelPct: 52,
        newRecord: true,
        campaignComplete: true,
        earnedFeats: ['FULL_CAMPAIGN', 'STORM_RIDER', 'BUTTER_LANDING', 'RIVAL_BEATEN', 'FUEL_MISER', 'PERFECT_SORTIE']
      };

      game.worldLife.uniforms.uIntensity.value = 1.42;
      game.worldLife.uniforms.uColorShift.value = 0.45;
      game.syncAllOverlays();
      game.stepVisualsOnly(0.016);
      game.freezeStage = true;
    }
  };
})(window);
