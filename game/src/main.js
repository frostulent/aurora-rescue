/* ============================================================================
 * AURORA RESCUE (极光夜航) — Main Game Orchestrator, Cameras, Input & UI Flow
 * Ties together Three.js r128 rendering, 6-DOF flight, 8 sorties, 32 beacons,
 * 16 refits (7/8/9), 24 feats, 5 aurora storms, hoist/sonar/flares/forecast/
 * icebreaker, FLIR thermal camera (V), medevac triage & supply cache drop (B).
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function AuroraGame() {
    this.canvas3d = document.getElementById('scene');
    this.canvasHud = document.getElementById('hud');
    this.uiRoot = document.getElementById('ui');

    this._initRenderer();
    this._initSystems();
    this._initInput();

    this.mode = 'title';       // title | briefing | flying | paused | refit | failed | victory
    this.cameraMode = 'chase'; // chase | cockpit
    this.campaignMode = true;
    this.sortieIndex = 0;
    this.sortie = Aurora.SORTIES[0];
    this.storm = Aurora.STORMS[0];

    this.ownedRefits = [];
    this.refitChoices = [];
    this.campaignStats = this._emptyCampaignStats();
    this.lastSummary = null;

    this.simTime = 0;
    this.sortieTime = 0;
    this.score = 0;
    this.rivalDelta = 0;
    this.banner = null;

    this.stagedCamera = null;
    this.freezeStage = false;
    if (this.aircraft && this.aircraft.searchCone) this.aircraft.searchCone.rotation.x = 0;
    this.fireworkTimer = 0;

    // Restore persisted user preferences
    var rec = this.feats.records;
    this.aircraft.setLivery(rec.livery || 'coast-guard');
    this.rival.setTier(rec.rivalTier || 'veteran');
    this.invertPitch = !!rec.invertPitch;
    this.wsThrottle = !!rec.wsThrottle;
    this.mouseSteer = false;
    this.sound.setMuted(!!rec.muted);

    // Load initial world & apply ?shot=... staging if present
    var staged = Aurora.ShotStaging && Aurora.ShotStaging.applyIfRequested(this);
    if (!staged) {
      this.loadSortie(0, true);
      this.mode = 'title';
      this.syncAllOverlays();
    }

    this._lastTs = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  AuroraGame.prototype._emptyCampaignStats = function () {
    return {
      totalScore: 0,
      totalTime: 0,
      totalBeacons: 0,
      totalSurvivors: 0,
      totalBullseyes: 0,
      totalRivalDelta: 0,
      totalHoistedAboard: 0,
      totalSonarLocks: 0,
      totalFlareGuided: 0,
      totalShipRefuels: 0,
      totalThermalRescues: 0,
      totalCriticalRescued: 0,
      totalCriticalStabilized: 0,
      totalCachesDelivered: 0
    };
  };

  AuroraGame.prototype._initRenderer = function () {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas3d,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    if (THREE.sRGBEncoding !== undefined) {
      this.renderer.outputEncoding = THREE.sRGBEncoding;
    }

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030714);
    this.scene.fog = new THREE.FogExp2(0x061022, 0.00038);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 6000);

    // Arctic Moonlight + Emerald Aurora Ambient + Horizon Rim Illumination
    this.hemiLight = new THREE.HemisphereLight(0x367fa6, 0x0a1426, 0.58);
    this.scene.add(this.hemiLight);

    this.moonLight = new THREE.DirectionalLight(0xa8d4ff, 0.95);
    this.moonLight.position.set(-340, 280, -480);
    this.scene.add(this.moonLight);

    this.rimLight = new THREE.DirectionalLight(0x28e8a8, 0.36);
    this.rimLight.position.set(240, 200, 320);
    this.scene.add(this.rimLight);

    var self = this;
    window.addEventListener('resize', function () {
      var w = window.innerWidth, h = window.innerHeight;
      self.camera.aspect = w / h;
      self.camera.updateProjectionMatrix();
      self.renderer.setSize(w, h, false);
      self.hud.resize(w, h);
    });
  };

  AuroraGame.prototype._initSystems = function () {
    this.feats = new Aurora.FeatTracker();
    this.plane = new Aurora.FlightPhysics();
    this.terrain = new Aurora.ArcticTerrain(this.scene);
    this.worldLife = new Aurora.WorldLife(this.scene);
    this.aircraft = new Aurora.RescueAircraft(this.scene);
    this.beacons = new Aurora.BeaconManager(this.scene);
    this.rescue = new Aurora.RescueSystems(this.scene);
    this.medevac = new Aurora.MedevacSystems(this.scene, this.canvas3d);
    this.rival = new Aurora.GhostRival(this.scene);
    this.effects = new Aurora.EffectsSystem(this.scene);
    this.hud = new Aurora.HudRenderer(this.canvasHud);
    this.sound = new Aurora.SoundEngine();
  };

  AuroraGame.prototype._initInput = function () {
    this.keys = {};
    this.mouseNorm = { x: 0, y: 0 };
    var self = this;

    window.addEventListener('keydown', function (e) {
      self.sound.unlock();
      var code = e.code;
      self.keys[code] = true;

      if (code === 'Space' || code.indexOf('Arrow') === 0) {
        if (self.mode === 'flying' || self.mode === 'briefing') e.preventDefault();
      }

      if (code === 'KeyC' && self.mode === 'flying') {
        self.cameraMode = self.cameraMode === 'chase' ? 'cockpit' : 'chase';
      } else if (code === 'KeyH' && self.mode === 'flying') {
        var hRes = self.rescue.triggerHoist(self.plane, self.beacons, self.getRefitStats());
        if (hRes.ok) {
          self.sound.playHoistStart();
          self.showBanner('HOIST WINCH DEPLOYED · ' + hRes.beacon.def.name.toUpperCase(),
            'Hold low & slow over camp to extract survivors aboard', '#58ffd0');
        } else {
          self.showBanner('HOIST STANDBY', hRes.hint, '#ffb258');
        }
      } else if (code === 'KeyF' && self.mode === 'flying') {
        var sMods = self.getRefitStats();
        var sRes = self.rescue.triggerSonar(self.plane, self.beacons, sMods);
        if (sRes.ok) {
          self.sound.playSonarPing();
          if (sRes.beacon) {
            var lockBonus = sRes.firstLock ? Math.round(120 * sMods.scoreMult) : 0;
            if (lockBonus > 0) self.score += lockBonus;
            self.showBanner('SONAR LOCK · ' + sRes.beacon.def.name.toUpperCase(),
              sRes.distance + 'm · BRG ' + String(sRes.bearingDeg).padStart(3, '0') + '°' +
              (lockBonus > 0 ? ' · +' + lockBonus + ' PTS' : '') + ' · FLARE PILLAR BOOSTED', '#38f2ff');
          } else {
            self.showBanner('SONAR SWEEP CLEAR', sRes.hint, '#58ffd0');
          }
        } else {
          self.showBanner('SONAR COOLDOWN', sRes.hint, '#86cbe8');
        }
      } else if (code === 'KeyG' && self.mode === 'flying') {
        var fRes = self.rescue.dropFlare(self.plane, self.terrain, self.getRefitStats());
        if (fRes.ok) {
          self.sound.playFlareDrop();
          self.showBanner('ILLUMINATION FLARE DEPLOYED',
            fRes.remaining + ' flares remaining · thread nearby ring for Flare-Guided bonus', '#ffd966');
        } else {
          self.showBanner('FLARES DEPLETED', fRes.hint, '#ff9852');
        }
      } else if (code === 'KeyV' && self.mode === 'flying') {
        var tRes = self.medevac.toggleThermal(self.plane, self.beacons, self.getRefitStats(), self.storm);
        self.sound.playThermalToggle(tRes.active);
        if (tRes.active) {
          self.showBanner('FLIR THERMAL CAMERA ACTIVE', self.medevac.getThermalBannerReadout(), '#ffe066');
        } else {
          self.showBanner('FLIR THERMAL CAMERA OFF', 'Standard polar optics restored · press V anytime', '#86cbe8');
        }
      } else if (code === 'KeyB' && self.mode === 'flying') {
        var cRes = self.medevac.dropSupplyCache(self.plane, self.terrain, self.getRefitStats());
        if (cRes.ok) {
          self.sound.playCacheDrop();
          self.showBanner('SUPPLY CACHE DEPLOYED',
            cRes.remaining + ' caches remaining · parachute crate drifting toward ice', '#66f2ff');
        } else {
          self.showBanner('SUPPLY CACHES DEPLETED', cRes.hint, '#ff9852');
        }
      } else if (code === 'KeyP' && (self.mode === 'flying' || self.mode === 'paused')) {
        self.mode = self.mode === 'flying' ? 'paused' : 'flying';
        self.syncAllOverlays();
      } else if (code === 'KeyR' && (self.mode === 'flying' || self.mode === 'paused' || self.mode === 'failed')) {
        self.startSortieFlight();
      } else if (code === 'KeyM' && self.mode === 'flying') {
        self.mouseSteer = !self.mouseSteer;
        self.showBanner(self.mouseSteer ? 'MOUSE STEER ENABLED' : 'MOUSE STEER OFF', 'Move pointer to steer pitch & bank', '#66dcff');
      } else if (code === 'KeyI') {
        self.invertPitch = !self.invertPitch;
        self.feats.savePreference('invertPitch', self.invertPitch);
        if (self.mode === 'flying') self.showBanner(self.invertPitch ? 'PITCH INVERTED' : 'PITCH STANDARD', 'Press I to toggle', '#66dcff');
      } else if (code === 'KeyT') {
        self.wsThrottle = !self.wsThrottle;
        self.feats.savePreference('wsThrottle', self.wsThrottle);
        if (self.mode === 'flying') self.showBanner(self.wsThrottle ? 'W/S: THROTTLE MODE' : 'W/S: PITCH MODE', 'Shift/Ctrl always controls throttle', '#66dcff');
      } else if (code === 'KeyN') {
        self.sound.setMuted(!self.sound.muted);
        self.feats.savePreference('muted', self.sound.muted);
        if (self.mode === 'title') self.syncAllOverlays();
      } else if (self.mode === 'refit') {
        if (code === 'Digit7') self.selectRefit(0);
        else if (code === 'Digit8') self.selectRefit(1);
        else if (code === 'Digit9') self.selectRefit(2);
      } else if (self.mode === 'briefing' && (code === 'Space' || code === 'Enter')) {
        self.startSortieFlight();
      } else if (self.mode === 'failed' && (code === 'Space' || code === 'Enter')) {
        self.startSortieFlight();
      }
    });

    window.addEventListener('keyup', function (e) {
      self.keys[e.code] = false;
    });

    window.addEventListener('mousemove', function (e) {
      self.mouseNorm.x = Aurora.clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      self.mouseNorm.y = Aurora.clamp((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
    });
  };

  AuroraGame.prototype.getRefitStats = function () {
    return Aurora.computeRefitStats(this.ownedRefits);
  };

  AuroraGame.prototype.loadSortie = function (index, preserveTitlePose) {
    this.sortieIndex = Aurora.clamp(index, 0, Aurora.SORTIES.length - 1);
    this.sortie = Aurora.SORTIES[this.sortieIndex];
    this.storm = Aurora.STORMS[this.sortie.stormTier] || Aurora.STORMS[0];

    this.scene.fog.density = this.storm.fogDensity;
    this.terrain.build(this.sortie);
    this.beacons.setupSortie(this.sortie, this.terrain);
    this.rescue.resetSortie(this.sortie, this.terrain, this.getRefitStats(), this.simTime);
    this.medevac.resetSortie(this.sortie, this.beacons, this.getRefitStats(), this.storm);
    this.rival.setupSortie(this.sortie, this.feats.records.rivalTier);
    this.effects.clearTrails();
    this.effects.clearChutes();
    this.effects.clearFireworks();
    this.plane.reset(this.sortie, this.getRefitStats());
    this.feats.resetSortieMetrics();

    this.sortieTime = 0;
    this.score = 0;
    this.rivalDelta = 0;
    this.banner = null;
    this.stagedCamera = null;
    this.freezeStage = false;
    if (this.aircraft && this.aircraft.searchCone) this.aircraft.searchCone.rotation.x = 0;

    if (!preserveTitlePose) {
      this.aircraft.syncFromPhysics(this.plane, this.simTime, this.getRefitStats(), true);
    }
  };

  AuroraGame.prototype.beginCampaign = function () {
    this.sound.unlock();
    this.campaignMode = true;
    this.ownedRefits = [];
    this.campaignStats = this._emptyCampaignStats();
    this.loadSortie(0, false);
    this.mode = 'briefing';
    this.syncAllOverlays();
  };

  AuroraGame.prototype.beginLegPractice = function (sortieIdx) {
    this.sound.unlock();
    this.campaignMode = false;
    this.ownedRefits = [];
    this.campaignStats = this._emptyCampaignStats();
    this.loadSortie(sortieIdx, false);
    this.mode = 'briefing';
    this.syncAllOverlays();
  };

  AuroraGame.prototype.startSortieFlight = function () {
    this.sound.unlock();
    this.loadSortie(this.sortieIndex, false);
    this.mode = 'flying';
    this.showBanner(this.sortie.code + ' · ' + this.sortie.name.toUpperCase(),
      'Thread all 4 flare rings, then land on ' + this.sortie.runway.name, '#58ffd0');
    this.syncAllOverlays();
  };

  AuroraGame.prototype.showBanner = function (title, sub, color) {
    this.banner = { title: title, sub: sub || '', color: color || '#58ffd0', ttl: 3.4 };
  };

  AuroraGame.prototype._sampleInput = function () {
    var k = this.keys;
    var roll = 0, pitch = 0, throttleDelta = 0, yaw = 0;

    if (k.ArrowLeft || k.KeyA) roll -= 1;
    if (k.ArrowRight || k.KeyD) roll += 1;

    // Default: Down/S pulls nose UP (climb), Up/W pushes nose DOWN (dive); I inverts
    var upKey = k.ArrowUp || (!this.wsThrottle && k.KeyW);
    var dnKey = k.ArrowDown || (!this.wsThrottle && k.KeyS);
    if (dnKey) pitch += 1;
    if (upKey) pitch -= 1;
    if (this.invertPitch) pitch = -pitch;

    if (k.ShiftLeft || k.ShiftRight || k.Equal || k.PageUp || (this.wsThrottle && k.KeyW)) throttleDelta += 1;
    if (k.ControlLeft || k.ControlRight || k.Minus || k.PageDown || (this.wsThrottle && k.KeyS)) throttleDelta -= 1;
    if (k.KeyQ) yaw -= 1;
    if (k.KeyE) yaw += 1;

    if (this.mouseSteer) {
      roll = Aurora.clamp(roll + this.mouseNorm.x * 1.15, -1, 1);
      pitch = Aurora.clamp(pitch + (this.invertPitch ? -this.mouseNorm.y : this.mouseNorm.y) * 1.05, -1, 1);
    }

    return {
      roll: roll,
      pitch: pitch,
      yaw: yaw,
      throttleDelta: throttleDelta,
      boost: !!k.Space
    };
  };

  AuroraGame.prototype._dealRefitChoices = function () {
    var pool = [];
    for (var i = 0; i < Aurora.REFITS.length; i++) {
      if (this.ownedRefits.indexOf(Aurora.REFITS[i].id) === -1) pool.push(Aurora.REFITS[i]);
    }
    var rng = Aurora.createRng((this.sortieIndex + 1) * 97 + this.ownedRefits.length * 13);
    for (var j = pool.length - 1; j > 0; j--) {
      var r = Math.floor(rng() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[r]; pool[r] = tmp;
    }
    this.refitChoices = pool.slice(0, 3);
  };

  AuroraGame.prototype.selectRefit = function (slotIdx) {
    if (slotIdx < 0 || slotIdx >= this.refitChoices.length) return;
    var chosen = this.refitChoices[slotIdx];
    this.ownedRefits.push(chosen.id);
    this.sound.playRefitSelect();
    this.loadSortie(this.sortieIndex + 1, false);
    this.mode = 'briefing';
    this.syncAllOverlays();
  };

  AuroraGame.prototype._completeSortie = function () {
    this.sound.playTouchdown();
    var rescuedCount = this.beacons.getRescuedCount();
    var survivors = 0;
    for (var i = 0; i < this.beacons.beacons.length; i++) {
      if (this.beacons.beacons[i].rescued) survivors += this.beacons.beacons[i].def.survivors;
    }

    var landingBonus = this.plane.touchdownSink < 3.6 ? 600 : 300;
    this.score += landingBonus;

    var isFinalCampaign = this.campaignMode && this.sortieIndex === Aurora.SORTIES.length - 1;
    var campaignTotalBeacons = 0;
    for (var sIdx = 0; sIdx < Aurora.SORTIES.length; sIdx++) {
      campaignTotalBeacons += Aurora.SORTIES[sIdx].beacons.length;
    }
    this.campaignStats.totalScore += this.score;
    this.campaignStats.totalTime += this.sortieTime;
    this.campaignStats.totalBeacons += rescuedCount;
    this.campaignStats.totalSurvivors += survivors;
    this.campaignStats.totalBullseyes += this.feats.sortieBullseyes;
    this.campaignStats.totalRivalDelta += this.rivalDelta;
    this.campaignStats.totalHoistedAboard += this.rescue.hoist.aboardCount;
    this.campaignStats.totalSonarLocks += this.rescue.sonar.locksCount;
    this.campaignStats.totalFlareGuided += this.rescue.flares.guidedDrops;
    this.campaignStats.totalShipRefuels += this.rescue.ship.refuelsCount;
    this.campaignStats.totalThermalRescues += this.medevac.thermal.thermalRescues;
    this.campaignStats.totalCriticalRescued += this.medevac.triage.criticalRescued;
    var sortieCritStab = Math.max(
      this.medevac.triage.criticalStabilized,
      Math.round(this.medevac.triage.criticalAboard * (this.medevac.triage.stabilizedPct / 100))
    );
    this.campaignStats.totalCriticalStabilized += sortieCritStab;
    this.campaignStats.totalCachesDelivered += this.medevac.caches.deliveredCount;

    var summary = this.feats.onSortieComplete({
      sortieId: this.sortieIndex,
      stormTier: this.storm.tier,
      sortieName: isFinalCampaign ? 'Full Polar Campaign Complete (S-01 — S-08)' : (this.sortie.code + ' · ' + this.sortie.name),
      runwayName: this.sortie.runway.name,
      score: Math.round(isFinalCampaign ? this.campaignStats.totalScore : this.score),
      time: isFinalCampaign ? this.campaignStats.totalTime : this.sortieTime,
      parTime: this.sortie.parTime,
      beaconsHit: isFinalCampaign ? this.campaignStats.totalBeacons : rescuedCount,
      totalBeacons: isFinalCampaign ? campaignTotalBeacons : this.sortie.beacons.length,
      survivorsRescued: isFinalCampaign ? this.campaignStats.totalSurvivors : survivors,
      hoistedAboard: isFinalCampaign ? this.campaignStats.totalHoistedAboard : this.rescue.hoist.aboardCount,
      criticalStabilized: isFinalCampaign ? this.campaignStats.totalCriticalStabilized : sortieCritStab,
      thermalRescues: isFinalCampaign ? this.campaignStats.totalThermalRescues : this.medevac.thermal.thermalRescues,
      cachesDelivered: isFinalCampaign ? this.campaignStats.totalCachesDelivered : this.medevac.caches.deliveredCount,
      sonarLocks: isFinalCampaign ? this.campaignStats.totalSonarLocks : this.rescue.sonar.locksCount,
      flareGuided: isFinalCampaign ? this.campaignStats.totalFlareGuided : this.rescue.flares.guidedDrops,
      shipRefuels: isFinalCampaign ? this.campaignStats.totalShipRefuels : this.rescue.ship.refuelsCount,
      bullseyes: isFinalCampaign ? this.campaignStats.totalBullseyes : this.feats.sortieBullseyes,
      rivalDelta: isFinalCampaign ? this.campaignStats.totalRivalDelta : this.rivalDelta,
      rivalTier: this.rival.tier.id,
      rivalName: this.rival.tier.name,
      touchdownSink: this.plane.touchdownSink,
      fuelPct: Math.round((this.plane.fuel / Math.max(1, this.plane.maxFuel)) * 100),
      campaignComplete: isFinalCampaign,
      earnedFeats: this.feats.sessionFeats.slice()
    });
    this.lastSummary = summary;

    // Trigger celebratory fireworks above the ice runway
    var rw = this.sortie.runway;
    this.effects.spawnFireworkBurst(new THREE.Vector3(rw.x - 28, 46, rw.z - 40), 0x35ffba, 52);
    this.effects.spawnFireworkBurst(new THREE.Vector3(rw.x + 24, 54, rw.z - 65), 0xffc845, 52);

    if (this.campaignMode && this.sortieIndex < Aurora.SORTIES.length - 1) {
      this._dealRefitChoices();
      this.mode = 'refit';
    } else {
      this.mode = 'victory';
    }
    this.syncAllOverlays();
  };

  AuroraGame.prototype._updateCamera = function (dt) {
    if (this.stagedCamera) {
      this.camera.position.copy(this.stagedCamera.pos);
      this.camera.lookAt(this.stagedCamera.lookAt);
      this.aircraft.root.visible = true;
      return;
    }

    if (this.mode === 'title') {
      // Sweeping cinematic orbital showcase over the moonlit fjord & hovering hero plane
      var t = this.simTime * 0.24;
      this.plane.pos.set(Math.sin(t) * 55, 86 + Math.sin(t * 1.7) * 5, -520 - Math.cos(t) * 40);
      this.plane.heading = -t * 0.5 - 0.35;
      this.plane.pitch = 0.05;
      this.plane.bank = -0.22;
      this.plane.propAngle += dt * 48;
      this.aircraft.syncFromPhysics(this.plane, this.simTime, this.getRefitStats(), true);

      this.camera.position.set(this.plane.pos.x - 24, this.plane.pos.y + 5.5, this.plane.pos.z + 28);
      this.camera.lookAt(this.plane.pos.x + 8, this.plane.pos.y + 6, this.plane.pos.z - 48);
      return;
    }

    if (this.mode === 'victory' || this.mode === 'refit') {
      var rw = this.sortie.runway;
      var ang = 0.4 + Math.sin(this.simTime * 0.35) * 0.25;
      this.camera.position.set(
        this.plane.pos.x - Math.sin(ang) * 32,
        this.plane.pos.y + 8.5,
        this.plane.pos.z + Math.cos(ang) * 32
      );
      this.camera.lookAt(rw.x + 8, 16, rw.z - 28);
      this.aircraft.root.visible = true;
      return;
    }

    var p = this.plane;
    var cosP = Math.cos(p.pitch), sinP = Math.sin(p.pitch);
    var sinH = Math.sin(p.heading), cosH = Math.cos(p.heading);
    var fwdX = sinH * cosP, fwdY = sinP, fwdZ = -cosH * cosP;

    if (this.cameraMode === 'cockpit') {
      this.aircraft.root.visible = false;
      this.camera.position.set(p.pos.x + fwdX * 3.8, p.pos.y + 1.45, p.pos.z + fwdZ * 3.8);
      var shake = this.storm.turbulence * 0.015;
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(
        p.pitch + Math.sin(this.simTime * 15) * shake,
        -p.heading,
        -p.bank * 0.85 + Math.cos(this.simTime * 13) * shake,
        'YXZ'
      );
      return;
    }

    // Hero Chase Camera: big seaplane center-low, broad view of aurora & beacon ahead
    this.aircraft.root.visible = true;
    var backDist = p.boosting ? 23.8 : 21.8;
    var upOff = 6.2;
    var targetCamPos = new THREE.Vector3(
      p.pos.x - fwdX * backDist,
      Math.max(4.5, p.pos.y + upOff - fwdY * 8),
      p.pos.z - fwdZ * backDist
    );
    if (dt > 0 && this.mode === 'flying' && !this.freezeStage) {
      this.camera.position.lerp(targetCamPos, Math.min(1, dt * 8.5));
    } else {
      this.camera.position.copy(targetCamPos);
    }

    var lookAhead = new THREE.Vector3(
      p.pos.x + fwdX * 68,
      p.pos.y + 6.5 + fwdY * 42,
      p.pos.z + fwdZ * 68
    );
    this.camera.lookAt(lookAhead);
  };

  AuroraGame.prototype.stepVisualsOnly = function (dt) {
    this.terrain.update(dt, this.simTime, this.storm);
    this._updateCamera(dt);
    this.worldLife.update(dt, this.simTime, this.camera.position, this.storm);
    this.effects.update(dt, this.simTime, this.camera.position, this.storm, this.plane, this.aircraft.root, this.beacons);
    this.renderer.render(this.scene, this.camera);
    this.hud.render(this._hudState());
  };

  AuroraGame.prototype._hudState = function () {
    return {
      mode: this.mode,
      cameraMode: this.cameraMode,
      plane: this.plane,
      sortie: this.sortie,
      storm: this.storm,
      beacons: this.beacons,
      rescue: this.rescue,
      medevac: this.medevac,
      rival: this.rival,
      rivalDelta: this.rivalDelta,
      terrain: this.terrain,
      camera: this.camera,
      feats: this.feats,
      ownedRefits: this.ownedRefits,
      score: this.score,
      sortieTime: this.sortieTime,
      simTime: this.simTime,
      mouseSteer: this.mouseSteer,
      banner: this.banner,
      lightningFlash: this.worldLife.lightningFlash
    };
  };

  AuroraGame.prototype._loop = function (ts) {
    requestAnimationFrame(this._loop);
    var dt = Math.min(0.05, Math.max(0.001, (ts - this._lastTs) / 1000));
    this._lastTs = ts;

    if (this.freezeStage) {
      // Staged screenshot frame remains crystal deterministic & steady
      this.renderer.render(this.scene, this.camera);
      this.hud.render(this._hudState());
      return;
    }

    if (this.mode !== 'paused') {
      this.simTime += dt;
    }

    var mods = this.getRefitStats();

    if (this.mode === 'flying') {
      this.sortieTime += dt;
      var prevPos = this.plane.pos.clone();
      var input = this._sampleInput();

      this.plane.update(dt, input, this.storm, this.terrain, this.sortie.runway, mods, this.simTime, this.beacons.allCleared(), this.rescue.forecast.gustMult);
      this.aircraft.syncFromPhysics(this.plane, this.simTime, mods, this.cameraMode !== 'cockpit');

      // Update ghost rival & live split delta
      this.rival.update(dt, this.sortieTime);
      this.rivalDelta = this.rival.computeLiveDelta(this.plane.pos, this.sortieTime);

      // Update active rescue systems (Hoist, Sonar, Flares, Aurora Forecast, Icebreaker Rendezvous)
      var rEvents = this.rescue.update(dt, this.simTime, this.plane, this.storm, this.sortie, this.terrain, this.beacons, mods, true);
      for (var re = 0; re < rEvents.length; re++) {
        var ev = rEvents[re];
        if (ev.type === 'hoist-complete') {
          var hMed = this.medevac.onCampRescued(ev.beacon, mods, true);
          var hPts = Math.round(950 * mods.scoreMult) + hMed.triageBonus + hMed.thermalBonus;
          this.score += hPts;
          this.plane.addFuel(14 + mods.dropRefuelBonus);
          this.rival.recordBeaconSplit(ev.index, this.sortieTime);
          this.sound.playHoistComplete();
          this.feats.onHoistRescue({
            beaconId: ev.beacon.def.id,
            survivors: ev.survivors,
            sonarLocked: ev.sonarLocked,
            flareGuided: this.rescue.isFlareNear(ev.beacon.pos, 220),
            thermalGuided: hMed.thermalGuided,
            isCritical: hMed.isCritical
          });
          var hDone = this.beacons.allCleared();
          this.showBanner(
            'HOIST EXTRACTION · ' + ev.name.toUpperCase() + (hMed.isCritical ? ' [CRITICAL]' : ''),
            '+' + hPts + ' PTS · ABOARD +' + ev.survivors +
            (hMed.thermalGuided ? ' · THERMAL-GUIDED' : '') +
            (hDone ? ' · LAND AT ICE RUNWAY!' : ''),
            hMed.isCritical ? '#ff7b8a' : '#38ffba'
          );
        } else if (ev.type === 'hoist-abort') {
          this.showBanner('HOIST CABLE DETACHED', 'Stay low & slow over camp until winch completes', '#ff8c4a');
        } else if (ev.type === 'ship-refuel') {
          var sPts = Math.round(300 * mods.scoreMult);
          this.score += sPts;
          this.sound.playShipRefuel();
          this.feats.onIcebreakerRefuel();
          this.showBanner('ICEBREAKER RENDEZVOUS +FUEL',
            ev.shipName + ' · +35% FUEL · -40% WING ICE · +' + sPts + ' PTS', '#3ef2d6');
        }
      }

      // Update medevac systems (FLIR Thermal Camera, Medevac Triage, Supply Cache Drops)
      var mEvents = this.medevac.update(dt, this.simTime, this.plane, this.terrain, this.beacons, mods, true);
      for (var me = 0; me < mEvents.length; me++) {
        var mev = mEvents[me];
        if (mev.type === 'cache-delivered') {
          var cPts = Math.round(320 * mods.scoreMult);
          this.score += cPts;
          this.plane.addFuel(10);
          this.sortieTime = Math.max(0, this.sortieTime - 3.0);
          this.sound.playCacheDelivered();
          this.feats.onCacheDelivered();
          this.showBanner('SUPPLY CACHE DELIVERED · ' + mev.name.toUpperCase(),
            'CAMP SUPPLIED · +' + cPts + ' PTS · +10% FUEL · -3.0s TIME CREDIT', '#58ffd0');
        } else if (mev.type === 'cache-missed') {
          this.showBanner('SUPPLY CACHE SPLASHED', 'Drop closer over an uncleared survivor camp (Key B)', '#ffad58');
        } else if (mev.type === 'cabin-stabilized') {
          this.feats.onCabinStabilized();
          this.showBanner('CABIN MEDBAY STABILIZED 100%',
            mev.aboard + ' survivors stabilized (' + mev.critical + ' critical)', '#46ffbe');
        }
      }

      // Check rescue beacons
      var hit = this.beacons.update(dt, this.simTime, this.plane.pos, prevPos, mods);
      if (hit) {
        var boostBonus = this.plane.boosting ? 150 : 0;
        var flareGuided = this.rescue.isFlareNear(hit.beacon.pos, 220);
        if (flareGuided) this.rescue.flares.guidedDrops++;
        var flareBonus = flareGuided ? 220 : 0;
        var medRes = this.medevac.onCampRescued(hit.beacon, mods, false);
        var basePts = hit.bullseye ? 850 : 500;
        var pts = Math.round((basePts + boostBonus + flareBonus) * mods.scoreMult) + medRes.triageBonus + medRes.thermalBonus;
        this.score += pts;
        this.plane.addFuel(12 + mods.dropRefuelBonus);
        this.rival.recordBeaconSplit(hit.index, this.sortieTime);
        this.effects.spawnSupplyDrop(this.plane.pos.clone().add(new THREE.Vector3(0, -3, 0)), hit.beacon.groundPos.y);
        this.sound.playBeaconRescue(hit.bullseye);

        this.feats.onBeaconThreaded({
          beaconId: hit.beacon.def.id,
          bullseye: hit.bullseye,
          cameraMode: this.cameraMode,
          survivors: hit.survivors,
          sonarLocked: !!hit.beacon.sonarLocked,
          flareGuided: flareGuided,
          thermalGuided: medRes.thermalGuided,
          isCritical: medRes.isCritical
        });

        var splitTag = 'RIVAL ' + this.rival.lastSplitLabel;
        var allDone = this.beacons.allCleared();
        var bonusTag = (flareGuided ? ' · FLARE' : '') + (medRes.thermalGuided ? ' · THERMAL' : '') +
          (medRes.isCritical ? ' · CRITICAL TRIAGE' : '');
        this.showBanner(
          (hit.bullseye ? 'BULLSEYE DROP · ' : 'SUPPLIES DELIVERED · ') + hit.name.toUpperCase(),
          '+' + pts + ' PTS · ' + hit.survivors + ' SAFE' + bonusTag +
          ' · ' + splitTag + (allDone ? ' · LAND AT ICE RUNWAY!' : ''),
          medRes.isCritical ? '#ff7b8a' : (hit.bullseye ? '#ffd95e' : '#35ffba')
        );
      }

      // Live feat tracking (icing recovery, low fjord skim)
      this.feats.updateFlight(dt, this.plane);
      if (this.banner) {
        this.banner.ttl -= dt;
        if (this.banner.ttl <= 0) this.banner = null;
      }

      // Crash or Ice Runway Landing check
      if (this.plane.crashed) {
        this.sound.playCrash();
        this.mode = 'failed';
        this.syncAllOverlays();
      } else if (this.plane.landed) {
        this._completeSortie();
      }
    } else if (this.mode === 'victory' || this.mode === 'refit') {
      this.fireworkTimer -= dt;
      if (this.fireworkTimer <= 0) {
        this.fireworkTimer = 1.35;
        var rw = this.sortie.runway;
        var cols = [0x35ffba, 0xffc845, 0xff6b38, 0xc974ff, 0x4ae6ff];
        this.effects.spawnFireworkBurst(
          new THREE.Vector3(rw.x + (Math.random() - 0.5) * 90, 38 + Math.random() * 28, rw.z - 35 - Math.random() * 55),
          cols[Math.floor(Math.random() * cols.length)],
          48
        );
      }
    } else {
      this.beacons.update(dt, this.simTime, null, null, mods);
      this.rescue.update(dt, this.simTime, this.plane, this.storm, this.sortie, this.terrain, this.beacons, mods, false);
      this.medevac.update(dt, this.simTime, this.plane, this.terrain, this.beacons, mods, false);
    }

    this.sound.update(dt, this.mode, this.plane, this.storm, this.beacons.getActiveBeacon());
    this.stepVisualsOnly(dt);
  };

  // --- UI OVERLAY RENDERER (Title, Briefing, Refit 7/8/9, Pause, Failed, Victory) ---
  AuroraGame.prototype.syncAllOverlays = function () {
    var root = this.uiRoot;
    root.innerHTML = '';
    root.className = 'ui-layer mode-' + this.mode;

    if (this.mode === 'flying') return;
    if (this.mode === 'title') this._renderTitleUI(root);
    else if (this.mode === 'briefing') this._renderBriefingUI(root);
    else if (this.mode === 'refit') this._renderRefitUI(root);
    else if (this.mode === 'paused') this._renderPauseUI(root);
    else if (this.mode === 'failed') this._renderFailedUI(root);
    else if (this.mode === 'victory') this._renderVictoryUI(root);
  };

  AuroraGame.prototype._renderTitleUI = function (root) {
    var self = this;
    var rec = this.feats.records;
    var unlocked = this.feats.getUnlockedCount();

    var wrap = document.createElement('div');
    wrap.className = 'title-shell';

    // Top Header + Quantified Depth Strip
    var header = document.createElement('div');
    header.className = 'title-header';
    header.innerHTML =
      '<div class="brand-row">' +
        '<div>' +
          '<div class="eyebrow">POLAR SEARCH &amp; RESCUE FLIGHT SIMULATOR</div>' +
          '<h1 class="game-title">AURORA RESCUE <span class="cn-sub">极光夜航</span></h1>' +
        '</div>' +
        '<div class="header-actions">' +
          '<button class="btn-ghost" data-act="toggle-mute">' + (this.sound.muted ? 'AUDIO: OFF (N)' : 'AUDIO: ON (N)') + '</button>' +
          '<button class="btn-primary btn-lg" data-act="launch">LAUNCH CAMPAIGN</button>' +
        '</div>' +
      '</div>' +
      '<div class="quant-strip">' + Aurora.MANIFEST.stripText + '</div>';
    wrap.appendChild(header);

    // Middle Left Panel: Hangar Config (Liveries, Ghost Rival Tiers, Records/Feats Summary)
    var mid = document.createElement('div');
    mid.className = 'title-mid';

    var configCol = document.createElement('div');
    configCol.className = 'glass-card config-card';

    var livHtml = '<div class="sec-label">AIRCRAFT LIVERY (3)</div><div class="pill-row">';
    for (var l = 0; l < Aurora.LIVERIES.length; l++) {
      var lv = Aurora.LIVERIES[l];
      var activeL = lv.id === this.aircraft.livery.id ? ' active' : '';
      livHtml += '<button class="choice-pill' + activeL + '" data-livery="' + lv.id + '">' +
        '<span class="swatch" style="background:linear-gradient(135deg,' + lv.swatch[0] + ' 50%,' + lv.swatch[1] + ' 50%)"></span>' +
        '<span>' + lv.name + '</span></button>';
    }
    livHtml += '</div>';

    var rivHtml = '<div class="sec-label">GHOST RIVAL PACE TIER (3)</div><div class="pill-row">';
    for (var r = 0; r < Aurora.RIVAL_TIERS.length; r++) {
      var rt = Aurora.RIVAL_TIERS[r];
      var activeR = rt.id === this.rival.tier.id ? ' active' : '';
      rivHtml += '<button class="choice-pill' + activeR + '" data-rival="' + rt.id + '">' +
        '<span class="dot" style="background:' + rt.hex + '"></span>' +
        '<span>' + rt.name + '</span></button>';
    }
    rivHtml += '</div>';

    var titleForecast = Aurora.computeAuroraForecast(this.storm, this.simTime, this.sortie.seed);
    var refPreview = '<div class="sec-label">HANGAR REFITS (' + Aurora.REFITS.length + ') &amp; FEATS (' + unlocked + '/' + Aurora.FEATS.length + ')</div>' +
      '<div class="mini-chips">' +
      '<span class="chip">FLIR Gimbal</span><span class="chip">Medbay Heater</span><span class="chip">Cache Rack</span>' +
      '<span class="chip">Hoist Servo</span><span class="chip">Sonar Array</span><span class="chip">Flare Rack</span>' +
      '<span class="chip accent-chip">3 Choices Between Sorties (7/8/9)</span></div>' +
      '<div class="forecast-line" style="border-color:' + titleForecast.color + '55;color:' + titleForecast.color + '">' +
        titleForecast.titleLine +
      '</div>' +
      '<div class="records-row">' +
        '<span>RESCUED: <b>' + (rec.totalRescued || 0) + '</b></span>' +
        '<span>CAMPAIGNS: <b>' + (rec.campaignsCompleted || 0) + '</b></span>' +
        '<span>KEYS: <b>WASD · SHIFT/CTRL · SPACE · H HOIST · F SONAR · G FLARE · V FLIR · B CACHE · C CAM</b></span>' +
      '</div>';

    configCol.innerHTML = livHtml + rivHtml + refPreview;
    mid.appendChild(configCol);
    wrap.appendChild(mid);

    // Bottom Grid: 8 Interactive Sortie Cards (2 rows of 4, Leg-Select Practice)
    var cards = document.createElement('div');
    cards.className = 'sortie-grid';
    for (var i = 0; i < Aurora.SORTIES.length; i++) {
      var s = Aurora.SORTIES[i];
      var st = Aurora.STORMS[s.stormTier];
      var shortBadge = st.tier === 0 ? 'CLEAR' : ('STORM ' + st.tier);
      var sid = String(s.id);
      var bestT = rec.bestTimes[sid] ? Aurora.formatTime(rec.bestTimes[sid]) : '—';
      var bestG = rec.bestGrades[sid] || '—';
      var card = document.createElement('button');
      card.className = 'sortie-card storm-tier-' + s.stormTier;
      card.setAttribute('data-sortie', String(i));
      card.innerHTML =
        '<div class="sc-top"><span class="sc-code">' + s.code + '</span><span class="sc-badge">' + shortBadge + '</span></div>' +
        '<div class="sc-name">' + s.name + '</div>' +
        '<div class="sc-meta">4 Beacons · ' + s.runway.name + '</div>' +
        '<div class="sc-foot"><span>' + bestT + ' (' + bestG + ')</span><span class="sc-go">FLY &rarr;</span></div>';
      cards.appendChild(card);
    }
    wrap.appendChild(cards);
    root.appendChild(wrap);

    wrap.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      var act = btn.getAttribute('data-act');
      if (act === 'launch') self.beginCampaign();
      else if (act === 'toggle-mute') {
        self.sound.setMuted(!self.sound.muted);
        self.feats.savePreference('muted', self.sound.muted);
        self.syncAllOverlays();
      } else if (btn.hasAttribute('data-livery')) {
        var lid = btn.getAttribute('data-livery');
        self.aircraft.setLivery(lid);
        self.feats.savePreference('livery', lid);
        self.syncAllOverlays();
      } else if (btn.hasAttribute('data-rival')) {
        var rid = btn.getAttribute('data-rival');
        self.rival.setTier(rid);
        self.feats.savePreference('rivalTier', rid);
        self.syncAllOverlays();
      } else if (btn.hasAttribute('data-sortie')) {
        self.beginLegPractice(parseInt(btn.getAttribute('data-sortie'), 10));
      }
    });
  };

  AuroraGame.prototype._renderBriefingUI = function (root) {
    var self = this;
    var s = this.sortie;
    var st = this.storm;
    var beaconsList = s.beacons.map(function (b, idx) {
      var tri = Aurora.computeBeaconTriage(s.id, idx);
      return '<li><b>#' + (idx + 1) + ' ' + b.name + '</b> <span style="color:' + tri.color + '">[' + tri.label + ']</span> — ' + b.survivors + ' survivors (' + b.y + 'm)</li>';
    }).join('');

    var card = document.createElement('div');
    card.className = 'modal-card';
    card.innerHTML =
      '<div class="eyebrow">' + (this.campaignMode ? 'CAMPAIGN SORTIE ' + (this.sortieIndex + 1) + ' OF ' + Aurora.SORTIES.length : 'LEG-SELECT PRACTICE') + ' · ' + st.badge + '</div>' +
      '<h2>' + s.code + ': ' + s.name + '</h2>' +
      '<p class="modal-desc">' + s.briefing + '</p>' +
      '<div class="brief-cols">' +
        '<div><div class="sec-label">4 RESCUE BEACONS &amp; TRIAGE</div><ul class="brief-list">' + beaconsList + '</ul></div>' +
        '<div><div class="sec-label">WEATHER, SHIP &amp; 8 SYSTEMS</div>' +
          '<p class="brief-note">' + st.description + '</p>' +
          '<p class="brief-note"><b>Icebreaker:</b> ' + this.rescue.ship.name + ' (fly low &amp; slow to refuel + de-ice)</p>' +
          '<p class="brief-note"><b>Runway:</b> ' + s.runway.name + ' (' + s.length + 'm North) · <b>Keys:</b> H Hoist · F Sonar · G Flare · V FLIR · B Cache</p>' +
          '<p class="brief-note"><b>Ghost Rival:</b> ' + this.rival.tier.name + ' (Par ' + Aurora.formatTime(s.parTime) + ')</p>' +
        '</div>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn-ghost" data-act="menu">TITLE MENU</button>' +
        '<button class="btn-primary btn-lg" data-act="fly">LAUNCH SORTIE (SPACE)</button>' +
      '</div>';
    root.appendChild(card);

    card.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      if (btn.getAttribute('data-act') === 'fly') self.startSortieFlight();
      else if (btn.getAttribute('data-act') === 'menu') { self.mode = 'title'; self.syncAllOverlays(); }
    });
  };

  AuroraGame.prototype._renderRefitUI = function (root) {
    var self = this;
    var sum = this.lastSummary || {};
    var choicesHtml = this.refitChoices.map(function (rf, idx) {
      return '<button class="refit-card" data-slot="' + idx + '">' +
        '<div class="rf-top"><span class="rf-key">KEY ' + (7 + idx) + '</span><span class="rf-tag">' + rf.tag + '</span></div>' +
        '<div class="rf-name">' + rf.name + '</div>' +
        '<div class="rf-stat">' + rf.stat + '</div>' +
        '<div class="rf-desc">' + rf.desc + '</div>' +
      '</button>';
    }).join('');

    var card = document.createElement('div');
    card.className = 'modal-card refit-modal';
    card.innerHTML =
      '<div class="eyebrow">SORTIE COMPLETE · GRADE ' + (sum.grade || 'A') + ' · TOUCHDOWN ' + (sum.touchdownSink || 2).toFixed(1) + ' m/s</div>' +
      '<h2>ARCTIC HANGAR REFIT — CHOOSE 1 OF 3 (7 / 8 / 9)</h2>' +
      '<div class="stats-strip">' +
        '<span>SCORE <b>' + (sum.score || 0).toLocaleString() + '</b></span>' +
        '<span>TIME <b>' + Aurora.formatTime(sum.time || 0) + '</b></span>' +
        '<span>RIVAL <b>' + ((sum.rivalDelta || 0) <= 0 ? '' : '+') + (sum.rivalDelta || 0).toFixed(1) + 's</b></span>' +
        '<span>FUEL <b>' + (sum.fuelPct || 0) + '%</b></span>' +
      '</div>' +
      '<div class="refit-grid">' + choicesHtml + '</div>';
    root.appendChild(card);

    card.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-slot]');
      if (btn) self.selectRefit(parseInt(btn.getAttribute('data-slot'), 10));
    });
  };

  AuroraGame.prototype._renderPauseUI = function (root) {
    var self = this;
    var card = document.createElement('div');
    card.className = 'modal-card compact-modal';
    card.innerHTML =
      '<div class="eyebrow">FLIGHT PAUSED</div>' +
      '<h2>' + this.sortie.code + ' · ' + this.sortie.name + '</h2>' +
      '<p class="modal-desc">Arrows/WASD Pitch &amp; Roll · Shift/Ctrl Throttle · Space Boost/De-Ice · H Hoist · F Sonar · G Flare · V FLIR Thermal · B Supply Cache · C Camera · M Mouse · I Invert</p>' +
      '<div class="modal-actions">' +
        '<button class="btn-primary" data-act="resume">RESUME (P)</button>' +
        '<button class="btn-ghost" data-act="retry">RESTART (R)</button>' +
        '<button class="btn-ghost" data-act="menu">TITLE MENU</button>' +
      '</div>';
    root.appendChild(card);
    card.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      var a = btn.getAttribute('data-act');
      if (a === 'resume') { self.mode = 'flying'; self.syncAllOverlays(); }
      else if (a === 'retry') self.startSortieFlight();
      else if (a === 'menu') { self.mode = 'title'; self.syncAllOverlays(); }
    });
  };

  AuroraGame.prototype._renderFailedUI = function (root) {
    var self = this;
    var card = document.createElement('div');
    card.className = 'modal-card compact-modal fail-modal';
    card.innerHTML =
      '<div class="eyebrow fail-eyebrow">SORTIE ABORTED</div>' +
      '<h2>EMERGENCY RECOVERY</h2>' +
      '<p class="modal-desc">' + (this.plane.failReason || 'Aircraft lost control in arctic conditions.') + '</p>' +
      '<div class="modal-actions">' +
        '<button class="btn-primary" data-act="retry">RETRY SORTIE (R)</button>' +
        '<button class="btn-ghost" data-act="menu">TITLE MENU</button>' +
      '</div>';
    root.appendChild(card);
    card.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      if (btn.getAttribute('data-act') === 'retry') self.startSortieFlight();
      else { self.mode = 'title'; self.syncAllOverlays(); }
    });
  };

  AuroraGame.prototype._renderVictoryUI = function (root) {
    var self = this;
    var sum = this.lastSummary || {};
    var featIds = sum.earnedFeats || [];
    var featsHtml = '';
    for (var i = 0; i < Math.min(6, featIds.length); i++) {
      for (var j = 0; j < Aurora.FEATS.length; j++) {
        if (Aurora.FEATS[j].id === featIds[i]) {
          featsHtml += '<div class="feat-badge"><span class="fb-icon">' + Aurora.FEATS[j].icon + '</span><span>' + Aurora.FEATS[j].name + '</span></div>';
        }
      }
    }
    if (!featsHtml) featsHtml = '<div class="feat-badge"><span class="fb-icon">SAR</span><span>Sortie Cleared</span></div>';

    var refHtml = this.ownedRefits.length
      ? this.ownedRefits.map(function (id) {
          for (var k = 0; k < Aurora.REFITS.length; k++) if (Aurora.REFITS[k].id === id) return '<span class="chip">' + Aurora.REFITS[k].name + '</span>';
          return '';
        }).join('')
      : '<span class="chip">Stock Polar Airframe</span>';

    var deltaStr = ((sum.rivalDelta || 0) <= 0 ? '' : '+') + (sum.rivalDelta || 0).toFixed(1) + 's';

    var totalBeacDefault = (Aurora.MANIFEST && Aurora.MANIFEST.counts && Aurora.MANIFEST.counts.beacons) || 32;
    var panel = document.createElement('div');
    panel.className = 'victory-dock';
    panel.innerHTML =
      '<div class="vic-head">' +
        '<div>' +
          '<div class="eyebrow">ICE RUNWAY TOUCHDOWN · ' + (sum.runwayName || 'POLAR DAWN SANCTUARY').toUpperCase() + '</div>' +
          '<h2>RESCUE REPORT</h2>' +
          '<div class="vic-sub">' + (sum.sortieName || 'Campaign Complete') + '</div>' +
        '</div>' +
        '<div class="grade-seal">' + (sum.grade || 'S+') + '</div>' +
      '</div>' +
      '<div class="vic-kpis">' +
        '<div class="kpi"><div class="kpi-l">BEACONS</div><div class="kpi-v">' + (sum.beaconsHit || totalBeacDefault) + '/' + (sum.totalBeacons || totalBeacDefault) + '</div></div>' +
        '<div class="kpi"><div class="kpi-l">SURVIVORS</div><div class="kpi-v">' + (sum.survivorsRescued || 156) + ' SAFE</div></div>' +
        '<div class="kpi"><div class="kpi-l">MEDEVAC CABIN</div><div class="kpi-v good">' + (sum.hoistedAboard || 0) + ' ABD · ' + (sum.criticalStabilized || 0) + ' CRIT</div></div>' +
        '<div class="kpi"><div class="kpi-l">RIVAL SPLIT</div><div class="kpi-v ' + ((sum.rivalDelta || 0) <= 0 ? 'good' : 'warn') + '">' + deltaStr + '</div></div>' +
        '<div class="kpi"><div class="kpi-l">TOUCHDOWN</div><div class="kpi-v">' + (sum.touchdownSink || 1.8).toFixed(1) + ' m/s</div></div>' +
        '<div class="kpi"><div class="kpi-l">TOTAL SCORE</div><div class="kpi-v gold">' + (sum.score || 0).toLocaleString() + '</div></div>' +
      '</div>' +
      '<div class="stats-strip vic-ops-strip">' +
        '<span>TIME <b>' + Aurora.formatTime(sum.time || 0) + '</b></span>' +
        '<span>SONAR <b>' + (sum.sonarLocks || 0) + '</b></span>' +
        '<span>FLIR <b>' + (sum.thermalRescues || 0) + '</b></span>' +
        '<span>CACHES <b>' + (sum.cachesDelivered || 0) + '</b></span>' +
        '<span>REFUELS <b>' + (sum.shipRefuels || 0) + '</b></span>' +
      '</div>' +
      '<div class="sec-label">FEATS EARNED (' + featIds.length + ' THIS RUN · ' + this.feats.getUnlockedCount() + '/' + Aurora.FEATS.length + ' TOTAL)</div>' +
      '<div class="feat-grid">' + featsHtml + '</div>' +
      '<div class="sec-label">INSTALLED HANGAR REFITS (' + this.ownedRefits.length + '/' + Aurora.REFITS.length + ')</div>' +
      '<div class="mini-chips">' + refHtml + '</div>' +
      '<div class="modal-actions">' +
        '<button class="btn-primary" data-act="again">NEW CAMPAIGN</button>' +
        '<button class="btn-ghost" data-act="menu">TITLE MENU</button>' +
      '</div>';
    root.appendChild(panel);

    panel.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button');
      if (!btn) return;
      if (btn.getAttribute('data-act') === 'again') self.beginCampaign();
      else { self.mode = 'title'; self.loadSortie(0, true); self.syncAllOverlays(); }
    });
  };

  window.addEventListener('DOMContentLoaded', function () {
    global.AuroraGameInstance = new AuroraGame();
  });
})(window);
