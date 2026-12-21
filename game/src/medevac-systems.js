/* ============================================================================
 * AURORA RESCUE (极光夜航) — Medevac, FLIR Thermal & Supply Cache Systems (v3.0.0)
 * Loaded immediately after rescue-systems.js. Adds three live SAR subsystems
 * bringing total active arctic rescue systems to 8:
 *
 *   6. FLIR THERMAL CAMERA (Key V) — Toggles infrared search optics: thins
 *      whiteout fog, shifts arctic palette into high-contrast FLIR thermal
 *      mode, pulses hot survivor camp & beacon signatures, displays live
 *      "FLIR THERMAL: n heat signatures, nearest <name> <dist>m" readout, and
 *      awards Thermal-Guided bonuses on ring drops or hoist extractions.
 *   7. MEDEVAC TRIAGE              — Assigns deterministic medical severity
 *      (CRITICAL / SERIOUS / STABLE) to all 32 survivor camps. Rescuing
 *      CRITICAL/SERIOUS camps awards scaled triage bonuses and tracks live
 *      cabin stabilization ("CABIN: n aboard · m critical · stabilized x%"),
 *      accelerated by the Cabin Medbay Heater refit.
 *   8. SUPPLY CACHE DROP (Key B)   — Deploys limited parachute medical supply
 *      crates from underbelly racks; landing within drop radius of an uncleared
 *      camp marks it SUPPLIED for score, fuel, and time credits.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  // Deterministic medical triage tiers for all 32 stranded-survivor camps
  Aurora.TRIAGE_LEVELS = {
    CRITICAL: { id: 'CRITICAL', label: 'CRITICAL', shortTag: 'CRIT', color: '#ff5268', hex: 0xff445a, scoreBonus: 420, priority: 3 },
    SERIOUS:  { id: 'SERIOUS',  label: 'SERIOUS',  shortTag: 'SER',  color: '#ffb048', hex: 0xffa638, scoreBonus: 220, priority: 2 },
    STABLE:   { id: 'STABLE',   label: 'STABLE',   shortTag: 'STB',  color: '#58ffd0', hex: 0x3ef5b8, scoreBonus: 90,  priority: 1 }
  };

  // Deterministic per-sortie severity assignment (every sortie has CRITICAL, SERIOUS, STABLE; S-07/S-08 have 2 CRITICAL)
  var TRIAGE_PATTERNS = [
    ['SERIOUS',  'CRITICAL', 'STABLE',   'SERIOUS'],
    ['CRITICAL', 'STABLE',   'SERIOUS',  'SERIOUS'],
    ['SERIOUS',  'SERIOUS',  'CRITICAL', 'STABLE'],
    ['STABLE',   'CRITICAL', 'SERIOUS',  'CRITICAL'],
    ['CRITICAL', 'SERIOUS',  'CRITICAL', 'STABLE'],
    ['SERIOUS',  'CRITICAL', 'CRITICAL', 'STABLE'],
    ['CRITICAL', 'SERIOUS',  'CRITICAL', 'SERIOUS'],
    ['CRITICAL', 'CRITICAL', 'SERIOUS',  'CRITICAL']
  ];

  Aurora.computeBeaconTriage = function (sortieId, beaconIndex) {
    var row = TRIAGE_PATTERNS[(sortieId || 0) % TRIAGE_PATTERNS.length];
    var key = row[(beaconIndex || 0) % row.length] || 'SERIOUS';
    return Aurora.TRIAGE_LEVELS[key];
  };

  function MedevacSystems(scene, canvasEl) {
    this.scene = scene;
    this.canvasEl = canvasEl || null;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    // 1. FLIR Thermal Camera state (Key V)
    this.thermal = {
      active: false,
      signaturesCount: 0,
      nearestName: '',
      nearestDist: 0,
      thermalRescues: 0,
      savedFogDensity: null,
      savedFogHex: null,
      savedBgHex: null
    };
    this.thermalHalos = [];
    this.thermalHaloGroup = new THREE.Group();
    this.thermalHaloGroup.visible = false;
    this.root.add(this.thermalHaloGroup);

    // 2. Medevac Triage & Cabin Medbay state
    this.triage = {
      nearestBeacon: null,
      nearestLevel: Aurora.TRIAGE_LEVELS.SERIOUS,
      nearestDist: 0,
      aboard: 0,
      criticalAboard: 0,
      criticalRescued: 0,
      criticalStabilized: 0,
      stabilizedPct: 100,
      stabilizedFeatReady: false,
      stabilizedAwarded: false
    };

    // 3. Supply Cache Drop state (Key B)
    this.caches = {
      maxCount: 4,
      remaining: 4,
      active: [],
      landedMeshes: [],
      droppedCount: 0,
      deliveredCount: 0
    };
    this.cacheGroup = new THREE.Group();
    this.root.add(this.cacheGroup);
  }

  MedevacSystems.prototype._rebuildThermalHalos = function (beacons) {
    while (this.thermalHaloGroup.children.length) {
      this.thermalHaloGroup.remove(this.thermalHaloGroup.children[0]);
    }
    this.thermalHalos = [];
    if (!beacons || !beacons.beacons) return;

    for (var i = 0; i < beacons.beacons.length; i++) {
      var b = beacons.beacons[i];
      var grp = new THREE.Group();
      grp.position.set(b.groundPos.x, b.groundPos.y + 2.2, b.groundPos.z);

      var orbMat = new THREE.MeshBasicMaterial({
        color: 0xfff4a8,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var orb = new THREE.Mesh(new THREE.SphereGeometry(5.5, 12, 8), orbMat);
      grp.add(orb);

      var ringMat = new THREE.MeshBasicMaterial({
        color: 0xff6e24,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      var ring = new THREE.Mesh(new THREE.RingGeometry(8.5, 13.5, 24), ringMat);
      ring.rotation.x = -Math.PI * 0.5;
      ring.position.y = 0.6;
      grp.add(ring);

      this.thermalHaloGroup.add(grp);
      this.thermalHalos.push({ beacon: b, group: grp, orbMat: orbMat, ringMat: ringMat });
    }
  };

  MedevacSystems.prototype.resetSortie = function (sortie, beacons, refitStats, storm) {
    var mods = refitStats || Aurora.computeRefitStats([]);

    // Ensure FLIR thermal view is cleanly restored before loading new sortie
    this.setThermalActive(false, beacons, storm);
    this.thermal.signaturesCount = 0;
    this.thermal.nearestName = '';
    this.thermal.nearestDist = 0;
    this.thermal.thermalRescues = 0;
    this.thermal.savedFogDensity = null;
    this.thermal.savedFogHex = null;
    this.thermal.savedBgHex = null;

    // Assign deterministic triage severity to each beacon in the sortie
    if (beacons && beacons.beacons) {
      for (var i = 0; i < beacons.beacons.length; i++) {
        var b = beacons.beacons[i];
        b.triage = Aurora.computeBeaconTriage(sortie ? sortie.id : 0, i);
        b.cacheSupplied = false;
      }
      this._rebuildThermalHalos(beacons);
    }

    // Reset cabin medevac triage counters for sortie
    this.triage.nearestBeacon = (beacons && beacons.beacons && beacons.beacons[0]) || null;
    this.triage.nearestLevel = this.triage.nearestBeacon ? this.triage.nearestBeacon.triage : Aurora.TRIAGE_LEVELS.SERIOUS;
    this.triage.nearestDist = 0;
    this.triage.aboard = 0;
    this.triage.criticalAboard = 0;
    this.triage.criticalRescued = 0;
    this.triage.criticalStabilized = 0;
    this.triage.stabilizedPct = 100;
    this.triage.stabilizedFeatReady = false;
    this.triage.stabilizedAwarded = false;

    // Reset supply caches
    this.clearCaches();
    this.caches.maxCount = 4 + (mods.cacheCountBonus || 0);
    this.caches.remaining = this.caches.maxCount;
    this.caches.droppedCount = 0;
    this.caches.deliveredCount = 0;
  };

  MedevacSystems.prototype.clearCaches = function () {
    while (this.cacheGroup.children.length) {
      this.cacheGroup.remove(this.cacheGroup.children[0]);
    }
    this.caches.active = [];
    this.caches.landedMeshes = [];
  };

  // --- 6. FLIR THERMAL CAMERA (KEY V) ---
  MedevacSystems.prototype.setThermalActive = function (enabled, beacons, storm) {
    var want = !!enabled;
    if (want === this.thermal.active) return this.thermal.active;

    if (want) {
      if (this.scene && this.scene.fog) {
        this.thermal.savedFogDensity = this.scene.fog.density;
        this.thermal.savedFogHex = this.scene.fog.color.getHex();
        this.scene.fog.density = Math.max(0.00016, this.thermal.savedFogDensity * 0.42);
        this.scene.fog.color.setHex(0x061522);
      }
      if (this.scene && this.scene.background) {
        this.thermal.savedBgHex = this.scene.background.getHex();
        this.scene.background.setHex(0x040f1a);
      }
      if (this.canvasEl) this.canvasEl.classList.add('flir-active');
      this.thermalHaloGroup.visible = true;
      this.thermal.active = true;
    } else {
      if (this.scene && this.scene.fog && this.thermal.savedFogDensity !== null) {
        this.scene.fog.density = storm ? storm.fogDensity : this.thermal.savedFogDensity;
        this.scene.fog.color.setHex(this.thermal.savedFogHex !== null ? this.thermal.savedFogHex : 0x061022);
      }
      if (this.scene && this.scene.background && this.thermal.savedBgHex !== null) {
        this.scene.background.setHex(this.thermal.savedBgHex);
      }
      if (this.canvasEl) this.canvasEl.classList.remove('flir-active');
      this.thermalHaloGroup.visible = false;
      this.thermal.active = false;

      // Restore beacon flare colors cleanly when leaving thermal view
      if (beacons && beacons.beacons) {
        for (var i = 0; i < beacons.beacons.length; i++) {
          var b = beacons.beacons[i];
          if (!b.rescued) {
            b.flareMat.color.setHex(0xff6218);
            b.coreBeamMat.color.setHex(0xffaa3b);
            b.outerRingMat.color.setHex(0xff6d1c);
            b.light.color.setHex(0xff7824);
            b.light.intensity = 1.5;
            if (b.fireCore && b.fireCore.material) {
              b.fireCore.material.color.setHex(0xffd27a);
              b.fireCore.scale.setScalar(1.0);
            }
          }
        }
      }
    }
    return this.thermal.active;
  };

  MedevacSystems.prototype.toggleThermal = function (plane, beacons, refitStats, storm) {
    var next = !this.thermal.active;
    this.setThermalActive(next, beacons, storm);
    this._scanThermalSignatures(plane, beacons, refitStats);
    return {
      active: this.thermal.active,
      signatures: this.thermal.signaturesCount,
      nearestName: this.thermal.nearestName,
      nearestDist: this.thermal.nearestDist
    };
  };

  MedevacSystems.prototype._scanThermalSignatures = function (plane, beacons, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var maxRange = 2800 * (mods.thermalRangeMult || 1);
    var count = 0;
    var best = null, bestD = Infinity;
    var fallback = null, fallbackD = Infinity;

    if (beacons && beacons.beacons && plane) {
      for (var i = 0; i < beacons.beacons.length; i++) {
        var b = beacons.beacons[i];
        if (b.rescued) continue;
        var d = plane.pos.distanceTo(b.groundPos);
        if (d < fallbackD) { fallbackD = d; fallback = b; }
        if (d <= maxRange) {
          count++;
          if (d < bestD) { bestD = d; best = b; }
        }
      }
    }
    if (count === 0 && fallback) {
      count = 1;
      best = fallback;
      bestD = fallbackD;
    }
    this.thermal.signaturesCount = count;
    this.thermal.nearestName = best ? best.def.name : '';
    this.thermal.nearestDist = best ? Math.round(bestD) : 0;
  };

  MedevacSystems.prototype.getThermalHudLine = function () {
    if (!this.thermal.active) {
      return 'STANDBY — PRESS V';
    }
    if (this.thermal.signaturesCount <= 0) {
      return 'ON · 0 HEAT SIGS — CLEAR';
    }
    var nm = this.thermal.nearestName.toUpperCase();
    if (nm.length > 13) nm = nm.slice(0, 13);
    return this.thermal.signaturesCount + ' HEAT SIGS · ' + nm + ' ' + this.thermal.nearestDist + 'm';
  };

  MedevacSystems.prototype.getThermalBannerReadout = function () {
    if (this.thermal.signaturesCount <= 0) {
      return 'FLIR THERMAL: 0 heat signatures remaining — proceed to ice runway';
    }
    return 'FLIR THERMAL: ' + this.thermal.signaturesCount + ' heat signature' +
      (this.thermal.signaturesCount === 1 ? '' : 's') + ', nearest ' +
      this.thermal.nearestName + ' ' + this.thermal.nearestDist + 'm';
  };

  // --- 7. MEDEVAC TRIAGE & CABIN STABILIZATION ---
  MedevacSystems.prototype.onCampRescued = function (beacon, refitStats, isHoist) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var tri = (beacon && beacon.triage) || Aurora.TRIAGE_LEVELS.SERIOUS;
    var surv = (beacon && beacon.def && beacon.def.survivors) || 4;
    var isCrit = tri.id === 'CRITICAL';

    var triageBonus = Math.round(tri.scoreBonus * (mods.triageScoreMult || 1) * (mods.scoreMult || 1));
    var thermalGuided = !!this.thermal.active;
    var thermalBonus = thermalGuided ? Math.round(180 * (mods.thermalBonusMult || 1) * (mods.scoreMult || 1)) : 0;
    if (thermalGuided) this.thermal.thermalRescues++;

    // Cabin medbay tracking: rescued crews board (full count on hoist, medevac transfer on drop)
    var boarded = isHoist ? surv : Math.max(1, Math.round(surv * 0.5));
    var critAdded = isCrit ? Math.max(1, Math.ceil(boarded * 0.6)) : (tri.id === 'SERIOUS' ? 1 : 0);
    this.triage.aboard += boarded;
    this.triage.criticalAboard += critAdded;
    if (isCrit) this.triage.criticalRescued++;

    // Bringing new injured survivors aboard temporarily lowers stabilization so medbay heater works visibly
    var dropTarget = isCrit ? 48 : (tri.id === 'SERIOUS' ? 72 : 88);
    this.triage.stabilizedPct = Math.min(this.triage.stabilizedPct, dropTarget);
    this.triage.stabilizedFeatReady = true;

    return {
      triage: tri,
      isCritical: isCrit,
      triageBonus: triageBonus,
      thermalGuided: thermalGuided,
      thermalBonus: thermalBonus
    };
  };

  MedevacSystems.prototype.getCabinStatusLine = function () {
    if (this.triage.aboard <= 0) {
      return 'CABIN: 0 ABOARD · STANDBY';
    }
    return 'CABIN: ' + this.triage.aboard + ' ABOARD · ' + this.triage.criticalAboard +
      ' CRIT · STAB ' + Math.round(this.triage.stabilizedPct) + '%';
  };

  // --- 8. SUPPLY CACHE DROP (KEY B) ---
  MedevacSystems.prototype._createCacheMesh = function () {
    var g = new THREE.Group();

    // High-vis medical supply crate (white/orange with red cross stripe)
    var crate = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 2.1, 2.8),
      new THREE.MeshLambertMaterial({ color: 0xf2f7ff, emissive: 0x223244 })
    );
    g.add(crate);

    var bandMat = new THREE.MeshBasicMaterial({ color: 0xff4c2b });
    var band1 = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.55, 1.1), bandMat);
    g.add(band1);
    var band2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 2.92), bandMat);
    g.add(band2);

    var strobe = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0x58ffd0 })
    );
    strobe.position.y = 1.35;
    g.add(strobe);

    // Parachute canopy + 4 suspension shrouds
    var chute = new THREE.Group();
    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(4.6, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshLambertMaterial({ color: 0xff8228, emissive: 0x481a04, side: THREE.DoubleSide })
    );
    canopy.position.y = 7.4;
    chute.add(canopy);

    var cordMat = new THREE.MeshBasicMaterial({ color: 0xd8f0ff });
    for (var s = 0; s < 4; s++) {
      var a = (s / 4) * Math.PI * 2 + Math.PI * 0.25;
      var cord = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6.8, 4), cordMat);
      cord.position.set(Math.cos(a) * 1.9, 4.1, Math.sin(a) * 1.9);
      cord.rotation.z = -Math.cos(a) * 0.34;
      cord.rotation.x = Math.sin(a) * 0.34;
      chute.add(cord);
    }
    g.add(chute);

    return { group: g, chute: chute, strobe: strobe };
  };

  MedevacSystems.prototype.dropSupplyCache = function (plane, terrain, refitStats) {
    if (this.caches.remaining <= 0) {
      return { ok: false, hint: 'NO SUPPLY CACHES REMAINING THIS SORTIE' };
    }
    this.caches.remaining--;
    this.caches.droppedCount++;

    var parts = this._createCacheMesh();
    var pos = plane.pos.clone().add(new THREE.Vector3(0, -4.0, 0));
    parts.group.position.copy(pos);
    this.cacheGroup.add(parts.group);

    this.caches.active.push({
      pos: pos,
      vel: new THREE.Vector3(plane.vel.x * 0.32, -8.8, plane.vel.z * 0.32),
      age: 0,
      phase: this.caches.droppedCount * 1.7,
      group: parts.group,
      chute: parts.chute,
      strobe: parts.strobe
    });

    return { ok: true, remaining: this.caches.remaining };
  };

  // --- PER-FRAME UPDATE ---
  MedevacSystems.prototype.update = function (dt, simTime, plane, terrain, beacons, refitStats, isFlying) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var events = [];

    // 1. Update FLIR thermal signatures & camp heat glow
    this._scanThermalSignatures(plane, beacons, mods);
    if (this.thermal.active && beacons && beacons.beacons) {
      var pulse = 0.5 + 0.5 * Math.sin(simTime * 7.5);
      for (var hi = 0; hi < this.thermalHalos.length; hi++) {
        var h = this.thermalHalos[hi];
        var b = h.beacon;
        var show = !b.rescued;
        h.group.visible = show;
        if (show) {
          var isCrit = b.triage && b.triage.id === 'CRITICAL';
          h.orbMat.color.setHex(isCrit ? 0xffffff : 0xffe878);
          h.orbMat.opacity = 0.55 + 0.35 * pulse;
          h.ringMat.color.setHex(isCrit ? 0xff4258 : 0xff9428);
          h.ringMat.opacity = 0.65 + 0.3 * pulse;
          var sc = 0.92 + 0.22 * pulse;
          h.group.scale.setScalar(sc);

          b.flareMat.color.setHex(isCrit ? 0xff9e78 : 0xffe472);
          b.flareMat.opacity = 0.96;
          b.coreBeamMat.color.setHex(0xffffff);
          b.coreBeamMat.opacity = 0.72 + 0.22 * pulse;
          b.light.color.setHex(0xffe070);
          b.light.intensity = 2.6 + 0.9 * pulse;
          if (b.fireCore && b.fireCore.material) {
            b.fireCore.material.color.setHex(0xffffff);
            b.fireCore.scale.setScalar(1.35 + 0.25 * pulse);
          }
        }
      }
    }

    // 2. Update nearest uncleared camp triage readout & cabin stabilization
    if (beacons && beacons.beacons && plane) {
      var bestB = null, bestD = Infinity;
      for (var bi = 0; bi < beacons.beacons.length; bi++) {
        var bc = beacons.beacons[bi];
        if (bc.rescued) continue;
        var d = plane.pos.distanceTo(bc.pos);
        if (d < bestD) { bestD = d; bestB = bc; }
      }
      this.triage.nearestBeacon = bestB;
      this.triage.nearestLevel = (bestB && bestB.triage) || Aurora.TRIAGE_LEVELS.STABLE;
      this.triage.nearestDist = bestB ? Math.round(bestD) : 0;
    }

    if (isFlying && this.triage.aboard > 0 && this.triage.stabilizedPct < 100) {
      var rate = 5.6 * (mods.triageStabilizeMult || 1);
      this.triage.stabilizedPct = Math.min(100, this.triage.stabilizedPct + rate * dt);
      if (this.triage.stabilizedPct >= 100 && this.triage.stabilizedFeatReady && !this.triage.stabilizedAwarded) {
        this.triage.stabilizedAwarded = true;
        this.triage.criticalStabilized = Math.max(this.triage.criticalStabilized, this.triage.criticalAboard);
        events.push({ type: 'cabin-stabilized', aboard: this.triage.aboard, critical: this.triage.criticalAboard });
      }
    }

    // 3. Update falling supply cache crates & check camp delivery on touchdown
    var deliverRadius = 135 * (mods.cacheRadiusMult || 1);
    for (var ci = this.caches.active.length - 1; ci >= 0; ci--) {
      var c = this.caches.active[ci];
      c.age += dt;
      c.vel.x *= Math.max(0, 1 - dt * 1.15);
      c.vel.z *= Math.max(0, 1 - dt * 1.15);
      c.pos.x += c.vel.x * dt;
      c.pos.z += c.vel.z * dt;
      c.pos.y += c.vel.y * dt;

      var groundY = terrain ? terrain.heightAt(c.pos.x, c.pos.z) : 0;
      c.group.position.copy(c.pos);
      c.group.rotation.z = Math.sin(simTime * 2.8 + c.phase) * 0.14;
      c.group.rotation.x = Math.cos(simTime * 2.1 + c.phase) * 0.10;

      if (c.pos.y <= groundY + 1.2) {
        c.pos.y = groundY + 1.1;
        c.group.position.copy(c.pos);
        c.group.rotation.set(0, 0, 0);
        c.chute.visible = false;

        // Check if crate landed within generous radius of an uncleared unsupplied camp
        var hitCamp = null;
        var hitDist = Infinity;
        if (beacons && beacons.beacons) {
          for (var j = 0; j < beacons.beacons.length; j++) {
            var bCamp = beacons.beacons[j];
            if (bCamp.rescued || bCamp.cacheSupplied) continue;
            var hd = Math.hypot(c.pos.x - bCamp.groundPos.x, c.pos.z - bCamp.groundPos.z);
            if (hd <= deliverRadius && hd < hitDist) {
              hitDist = hd;
              hitCamp = bCamp;
            }
          }
        }

        this.caches.active.splice(ci, 1);
        if (hitCamp) {
          hitCamp.cacheSupplied = true;
          this.caches.deliveredCount++;
          this.caches.landedMeshes.push(c.group);
          events.push({
            type: 'cache-delivered',
            beacon: hitCamp,
            name: hitCamp.def.name,
            distance: Math.round(hitDist)
          });
        } else {
          // Missed camp: splash/sink out of scene cleanly
          this.cacheGroup.remove(c.group);
          events.push({ type: 'cache-missed' });
        }
      }
    }

    return events;
  };

  // --- DETERMINISTIC STAGING HELPERS FOR ?shot=cover|cockpit|victory ---
  MedevacSystems.prototype.stageThermalVisual = function (active, signaturesCount, nearestName, nearestDist, beacons, storm, opts) {
    var o = opts || {};
    if (o.hudOnly) {
      this.thermal.active = !!active;
    } else {
      this.setThermalActive(!!active, beacons, storm);
      if (o.skipCssFilter && this.canvasEl) this.canvasEl.classList.remove('flir-active');
    }
    this.thermal.signaturesCount = signaturesCount !== undefined ? signaturesCount : 2;
    this.thermal.nearestName = nearestName || 'Drift Lead Station';
    this.thermal.nearestDist = nearestDist !== undefined ? nearestDist : 152;
  };

  MedevacSystems.prototype.stageTriageCabin = function (nearestBeacon, aboard, criticalAboard, stabilizedPct) {
    this.triage.nearestBeacon = nearestBeacon || null;
    this.triage.nearestLevel = (nearestBeacon && nearestBeacon.triage) || Aurora.TRIAGE_LEVELS.CRITICAL;
    this.triage.aboard = aboard !== undefined ? aboard : 4;
    this.triage.criticalAboard = criticalAboard !== undefined ? criticalAboard : 2;
    this.triage.stabilizedPct = stabilizedPct !== undefined ? stabilizedPct : 84;
  };

  MedevacSystems.prototype.stageCacheVisual = function (worldPos, remainingCount) {
    this.clearCaches();
    this.caches.remaining = remainingCount !== undefined ? remainingCount : 3;
    if (worldPos) {
      var parts = this._createCacheMesh();
      parts.group.position.copy(worldPos);
      parts.group.rotation.z = 0.08;
      this.cacheGroup.add(parts.group);
      this.caches.active.push({
        pos: worldPos.clone(),
        vel: new THREE.Vector3(0, 0, 0),
        age: 1.2,
        phase: 0.5,
        group: parts.group,
        chute: parts.chute,
        strobe: parts.strobe
      });
    }
  };

  Aurora.MedevacSystems = MedevacSystems;
})(window);
