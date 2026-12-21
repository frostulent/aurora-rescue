/* ============================================================================
 * AURORA RESCUE — Feats, Campaign Records & Grade Evaluator (24 Feats)
 * Persists best sortie times, grades, unlocked feats, livery & rival tier
 * cleanly in localStorage with safe fallback for restricted environments.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;
  var STORAGE_KEY = 'aurora_rescue_records_v1';

  function defaultRecords() {
    return {
      bestTimes: {},       // sortieId -> seconds
      bestGrades: {},      // sortieId -> 'S+'|'S'|'A'|'B'|'C'
      bestScores: {},      // sortieId -> number
      feats: {},           // featId -> timestamp
      clearedBeacons: {},  // beaconId -> true (tracks unique beacons across 8 sorties / 32 total)
      totalRescued: 0,
      campaignsCompleted: 0,
      livery: 'coast-guard',
      rivalTier: 'veteran',
      invertPitch: false,
      wsThrottle: false,
      muted: false
    };
  }

  function loadRecords() {
    try {
      var raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultRecords();
      var parsed = JSON.parse(raw);
      var base = defaultRecords();
      for (var k in parsed) {
        if (Object.prototype.hasOwnProperty.call(base, k)) base[k] = parsed[k];
      }
      return base;
    } catch (e) {
      return defaultRecords();
    }
  }

  function saveRecords(rec) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(rec));
      }
    } catch (e) {
      // Ignore quota / sandbox errors
    }
  }

  var GRADE_ORDER = { 'C': 1, 'B': 2, 'A': 3, 'S': 4, 'S+': 5 };

  function computeGrade(summary) {
    var pts = 0;
    if (summary.beaconsHit >= 4) pts += 40;
    pts += Math.min(24, summary.bullseyes * 6);
    if (summary.time <= summary.parTime) pts += 18;
    else if (summary.time <= summary.parTime * 1.15) pts += 10;
    if (summary.rivalDelta <= 0) pts += 12;
    if (summary.touchdownSink < 3.6) pts += 10;
    else if (summary.touchdownSink < 6.0) pts += 5;
    if (summary.fuelPct > 35) pts += 6;
    if (pts >= 94) return 'S+';
    if (pts >= 80) return 'S';
    if (pts >= 65) return 'A';
    if (pts >= 48) return 'B';
    return 'C';
  }

  function FeatTracker() {
    this.records = loadRecords();
    this.sessionFeats = [];
    this.toasts = [];
    this.resetSortieMetrics();
  }

  FeatTracker.prototype.resetSortieMetrics = function () {
    this.sortieBullseyes = 0;
    this.sortieCockpitDrops = 0;
    this.highIcePeak = 0;
    this.lowPassTimer = 0;
    this.iceBreakerEarnedThisSortie = false;
  };

  FeatTracker.prototype.unlock = function (featId) {
    var def = null;
    for (var i = 0; i < Aurora.FEATS.length; i++) {
      if (Aurora.FEATS[i].id === featId) { def = Aurora.FEATS[i]; break; }
    }
    if (!def) return false;
    var isNew = !this.records.feats[featId];
    if (isNew) {
      this.records.feats[featId] = Date.now();
      saveRecords(this.records);
    }
    if (this.sessionFeats.indexOf(featId) === -1) {
      this.sessionFeats.push(featId);
      this.toasts.push({
        id: featId,
        icon: def.icon,
        name: def.name,
        desc: def.desc,
        isNew: isNew,
        ttl: 4.2
      });
    }
    return isNew;
  };

  FeatTracker.prototype._recordBeaconCleared = function (beaconId) {
    if (!beaconId) return;
    if (!this.records.clearedBeacons) this.records.clearedBeacons = {};
    this.records.clearedBeacons[beaconId] = true;
    var totalNeeded = (Aurora.MANIFEST && Aurora.MANIFEST.counts && Aurora.MANIFEST.counts.beacons) || 32;
    if (Object.keys(this.records.clearedBeacons).length >= totalNeeded) {
      this.unlock('ALL_32_BEACONS');
    }
  };

  FeatTracker.prototype.onBeaconThreaded = function (info) {
    this.unlock('FIRST_FLARE');
    if (info.bullseye) {
      this.sortieBullseyes++;
      this.unlock('BULLSEYE_DROP');
    }
    if (info.cameraMode === 'cockpit') {
      this.sortieCockpitDrops++;
      if (this.sortieCockpitDrops >= 2) this.unlock('COCKPIT_PILOT');
    }
    if (info.sonarLocked) this.unlock('SONAR_HUNTER');
    if (info.flareGuided) this.unlock('FLARE_GUIDE');
    if (info.thermalGuided) this.unlock('THERMAL_LOCK');
    if (info.isCritical) this.unlock('CRITICAL_TRIAGE');
    this._recordBeaconCleared(info.beaconId);
    this.records.totalRescued = (this.records.totalRescued || 0) + (info.survivors || 3);
    saveRecords(this.records);
  };

  FeatTracker.prototype.onHoistRescue = function (info) {
    this.unlock('FIRST_HOIST');
    if (info.sonarLocked) this.unlock('SONAR_HUNTER');
    if (info.flareGuided) this.unlock('FLARE_GUIDE');
    if (info.thermalGuided) this.unlock('THERMAL_LOCK');
    if (info.isCritical) this.unlock('CRITICAL_TRIAGE');
    this._recordBeaconCleared(info.beaconId);
    this.records.totalRescued = (this.records.totalRescued || 0) + (info.survivors || 4);
    saveRecords(this.records);
  };

  FeatTracker.prototype.onCacheDelivered = function () {
    this.unlock('CACHE_DELIVERY');
  };

  FeatTracker.prototype.onCabinStabilized = function () {
    this.unlock('CABIN_STABILIZED');
  };

  FeatTracker.prototype.onIcebreakerRefuel = function () {
    this.unlock('SHIP_REFUEL');
  };

  FeatTracker.prototype.updateFlight = function (dt, plane) {
    // Track high wing icing peak & safe thermal recovery
    if (plane.icing > this.highIcePeak) this.highIcePeak = plane.icing;
    if (!this.iceBreakerEarnedThisSortie && this.highIcePeak >= 55 && plane.icing <= 22) {
      this.iceBreakerEarnedThisSortie = true;
      this.unlock('ICE_BREAKER');
    }

    // Track low-altitude fjord skimming
    if (plane.agl > 1.5 && plane.agl < 24 && plane.speed > 48 && !plane.onRunway) {
      this.lowPassTimer += dt;
      if (this.lowPassTimer >= 3.5) {
        this.unlock('LOW_PASS');
      }
    } else {
      this.lowPassTimer = Math.max(0, this.lowPassTimer - dt * 1.5);
    }

    // Advance toast lifetimes
    for (var i = this.toasts.length - 1; i >= 0; i--) {
      this.toasts[i].ttl -= dt;
      if (this.toasts[i].ttl <= 0) this.toasts.splice(i, 1);
    }
  };

  FeatTracker.prototype.onSortieComplete = function (summary) {
    var grade = computeGrade(summary);
    summary.grade = grade;

    if (this.sortieBullseyes >= 3) this.unlock('PERFECT_SORTIE');
    if (summary.rivalDelta <= 0) {
      this.unlock('RIVAL_BEATEN');
      if (summary.rivalTier === 'legend') this.unlock('LEGEND_SLAYER');
    }
    if (summary.touchdownSink < 3.6) this.unlock('BUTTER_LANDING');
    if (summary.fuelPct > 40) this.unlock('FUEL_MISER');
    if (summary.stormTier >= 3 || summary.sortieId >= 3) this.unlock('STORM_RIDER');
    if (summary.sortieId === 5 && summary.stormTier >= 4) this.unlock('CROWN_SURVIVOR');
    if (summary.sortieId === 6 && summary.stormTier >= 4) this.unlock('AVALANCHE_ACE');
    if (summary.sortieId === 7 && summary.stormTier >= 5) this.unlock('VORTEX_CONQUEROR');
    if (summary.campaignComplete) {
      this.unlock('FULL_CAMPAIGN');
      if (summary.beaconsHit >= summary.totalBeacons) this.unlock('ALL_32_BEACONS');
      this.records.campaignsCompleted = (this.records.campaignsCompleted || 0) + 1;
    }

    var sid = String(summary.sortieId);
    if (!this.records.bestTimes[sid] || summary.time < this.records.bestTimes[sid]) {
      this.records.bestTimes[sid] = summary.time;
      summary.newRecord = true;
    }
    if (!this.records.bestScores[sid] || summary.score > this.records.bestScores[sid]) {
      this.records.bestScores[sid] = summary.score;
    }
    var prevGrade = this.records.bestGrades[sid];
    if (!prevGrade || (GRADE_ORDER[grade] || 0) > (GRADE_ORDER[prevGrade] || 0)) {
      this.records.bestGrades[sid] = grade;
    }
    saveRecords(this.records);
    return summary;
  };

  FeatTracker.prototype.getUnlockedCount = function () {
    return Object.keys(this.records.feats || {}).length;
  };

  FeatTracker.prototype.savePreference = function (key, val) {
    this.records[key] = val;
    saveRecords(this.records);
  };

  Aurora.FeatTracker = FeatTracker;
  Aurora.computeGrade = computeGrade;
})(window);
