/* ============================================================================
 * AURORA RESCUE (极光夜航) — Active Arctic Rescue Systems Module (v3.0.0)
 * Loaded immediately after manifest.js (paired with medevac-systems.js for 8
 * active SAR systems). Implements five live SAR subsystems:
 *
 *   1. RESCUE HOIST (Key H)       — Lower winch cable + illuminated rescue
 *      basket when low & slow over a survivor camp; hoists survivors aboard
 *      ("ABOARD n") and clears the beacon with a score & fuel bonus.
 *   2. SONAR PING (Key F)         — Emits an expanding 3D acoustic ring to
 *      pierce whiteout fog, locking onto the nearest uncleared beacon with
 *      live HUD distance/bearing and pulsed flare-pillar illumination.
 *   3. ILLUMINATION FLARES (Key G)— Deploys chute-retarded magnesium flares
 *      that illuminate camps & ice below; threading a flare-lit beacon ring
 *      awards a Flare-Guided Drop bonus.
 *   4. AURORA FORECAST            — Cycles through Calm / Building / Peak /
 *      Decay substorm phases with countdown and modulates live wind gusts.
 *   5. ICEBREAKER RENDEZVOUS      — Lit arctic icebreaker R/V Borealis in the
 *      fjord channel; low-and-slow flyover refuels tanks & sheds wing ice.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  // Deterministic substorm forecast cycle phases (real gust multiplier applied in physics)
  Aurora.FORECAST_PHASES = [
    { id: 'CALM',     label: 'CALM LULL',         dur: 22, gustMult: 0.72, gustTag: 'GUSTS -28%', color: '#46ffbe' },
    { id: 'BUILDING', label: 'SUBSTORM BUILDING', dur: 18, gustMult: 1.08, gustTag: 'GUSTS +8%',  color: '#66dcff' },
    { id: 'PEAK',     label: 'SUBSTORM PEAK',     dur: 16, gustMult: 1.40, gustTag: 'GUSTS +40%', color: '#e678ff' },
    { id: 'DECAY',    label: 'STORM DECAYING',    dur: 16, gustMult: 0.90, gustTag: 'GUSTS -10%', color: '#ffd470' }
  ];

  function formatCountdown(sec) {
    var s = Math.max(0, Math.ceil(sec));
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  // Computes current substorm forecast phase, next transition countdown, and live gust multiplier
  Aurora.computeAuroraForecast = function (storm, simTime, seed) {
    var st = storm || Aurora.STORMS[0];
    var phases = Aurora.FORECAST_PHASES;
    var totalDur = 0;
    for (var i = 0; i < phases.length; i++) totalDur += phases[i].dur;

    var offset = ((seed || 101) * 7.3) % totalDur;
    var t = ((simTime || 0) + offset) % totalDur;
    if (t < 0) t += totalDur;

    var acc = 0;
    var idx = 0;
    for (var j = 0; j < phases.length; j++) {
      if (t < acc + phases[j].dur) { idx = j; break; }
      acc += phases[j].dur;
    }

    var cur = phases[idx];
    var next = phases[(idx + 1) % phases.length];
    var timeToNext = Math.max(1, (acc + cur.dur) - t);

    // Clear Polar Night (tier 0) stays mild; Storm Tiers 1-4 feel the full forecast modulation
    var gustMult = st.tier === 0 ? Aurora.lerp(1.0, cur.gustMult, 0.35) : cur.gustMult;
    var pctDelta = Math.round((gustMult - 1.0) * 100);
    var gustStr = pctDelta === 0 ? 'GUSTS NOMINAL' : ('GUSTS ' + (pctDelta > 0 ? '+' : '') + pctDelta + '%');

    var hudLine = cur.id === 'PEAK'
      ? ('PEAK ACTIVE (' + formatCountdown(timeToNext) + ') · ' + gustStr)
      : (next.id === 'PEAK'
        ? ('PEAK IN ' + formatCountdown(timeToNext) + ' · ' + gustStr)
        : (cur.label + ' (' + formatCountdown(timeToNext) + ') · ' + gustStr));

    var titleLine = 'FORECAST [' + st.badge + ']: ' +
      (st.tier === 0
        ? 'Clear polar sky · mild gusts · ideal hoist & sonar calibration'
        : (cur.label + ' — ' + next.label.toLowerCase() + ' in ' + formatCountdown(timeToNext) + ' (' + gustStr + ')'));

    return {
      phase: cur.id,
      label: cur.label,
      nextLabel: next.label,
      timeToNext: timeToNext,
      countdownStr: formatCountdown(timeToNext),
      gustMult: gustMult,
      gustStr: gustStr,
      color: cur.color,
      hudLine: hudLine,
      titleLine: titleLine
    };
  };

  function createFlareHaloTexture() {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255, 255, 235, 1.0)');
    g.addColorStop(0.25, 'rgba(255, 224, 130, 0.85)');
    g.addColorStop(0.6, 'rgba(255, 168, 64, 0.28)');
    g.addColorStop(1.0, 'rgba(255, 130, 30, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function RescueSystems(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.flareTex = createFlareHaloTexture();

    // 1. Rescue Hoist state & 3D assembly
    this.hoist = {
      active: false,
      beacon: null,
      progress: 0,
      duration: 2.5,
      aboardCount: 0,
      hoistsCompleted: 0,
      inRangeBeacon: null
    };
    this._buildHoistRig();

    // 2. Sonar Ping state & 3D expanding acoustic rings
    this.sonar = {
      cooldown: 0,
      maxCooldown: 6.0,
      ringActive: false,
      ringAge: 0,
      ringDuration: 2.4,
      ringOrigin: new THREE.Vector3(),
      lockBeacon: null,
      lockTimer: 0,
      lockDist: 0,
      lockBearingDeg: 0,
      lockedIds: {},
      locksCount: 0
    };
    this._buildSonarRig();

    // 3. Illumination Flares state & pooled PointLights
    this.flares = {
      remaining: 6,
      maxCount: 6,
      active: [],
      droppedCount: 0,
      guidedDrops: 0
    };
    this.flareGroup = new THREE.Group();
    this.root.add(this.flareGroup);
    this.flareLightPool = [];
    for (var i = 0; i < 3; i++) {
      var fl = new THREE.PointLight(0xffe08a, 0, 280);
      this.scene.add(fl);
      this.flareLightPool.push(fl);
    }

    // 4. Aurora Forecast snapshot
    this.forecast = Aurora.computeAuroraForecast(Aurora.STORMS[0], 0, 101);

    // 5. Icebreaker Rendezvous ship (R/V Borealis)
    this.ship = {
      name: 'R/V Borealis',
      pos: new THREE.Vector3(0, 0, -2000),
      heading: 0,
      cooldown: 0,
      refuelsCount: 0,
      distToPlane: 9999,
      visible: true
    };
    this._buildIcebreaker();
  }

  RescueSystems.prototype._buildHoistRig = function () {
    this.hoistGroup = new THREE.Group();
    this.hoistGroup.visible = false;
    this.root.add(this.hoistGroup);

    // Steel hoist winch cable (unit height cylinder scaled & oriented each frame)
    this.hoistCableMat = new THREE.MeshBasicMaterial({ color: 0xe6f6ff });
    this.hoistCable = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 6), this.hoistCableMat);
    this.hoistGroup.add(this.hoistCable);

    // Subtle illuminated cable glow sleeve so cable reads sharply in night shots
    this.hoistCableGlowMat = new THREE.MeshBasicMaterial({
      color: 0x58ffd0,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.hoistCableGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 1, 6), this.hoistCableGlowMat);
    this.hoistGroup.add(this.hoistCableGlow);
    this.hoistCableRadiusScale = 1.0;

    // High-vis rescue basket cradle + harness + warm strobe
    this.hoistBasket = new THREE.Group();
    var basketMat = new THREE.MeshLambertMaterial({ color: 0xff7b1f, emissive: 0x6b2806 });
    var frameMat = new THREE.MeshBasicMaterial({ color: 0xffdf6b });

    var tub = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.05, 1.3, 10), basketMat);
    this.hoistBasket.add(tub);

    var rim = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.14, 6, 16), frameMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.65;
    this.hoistBasket.add(rim);

    // 4 harness struts meeting at the winch hook
    for (var s = 0; s < 4; s++) {
      var a = (s / 4) * Math.PI * 2;
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), frameMat);
      strut.position.set(Math.cos(a) * 0.68, 1.55, Math.sin(a) * 0.68);
      strut.rotation.z = Math.cos(a) * 0.42;
      strut.rotation.x = -Math.sin(a) * 0.42;
      this.hoistBasket.add(strut);
    }

    var beaconOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe894 })
    );
    beaconOrb.position.y = 2.45;
    this.hoistBasket.add(beaconOrb);

    this.hoistLight = new THREE.PointLight(0xffb84d, 1.8, 55);
    this.hoistLight.position.y = 1.2;
    this.hoistBasket.add(this.hoistLight);

    this.hoistGroup.add(this.hoistBasket);
  };

  RescueSystems.prototype._buildSonarRig = function () {
    this.sonarGroup = new THREE.Group();
    this.sonarGroup.visible = false;
    this.root.add(this.sonarGroup);

    this.sonarRingMat = new THREE.MeshBasicMaterial({
      color: 0x38f2ff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sonarOuter = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.045, 8, 56), this.sonarRingMat);
    this.sonarOuter.rotation.x = Math.PI * 0.5;
    this.sonarGroup.add(this.sonarOuter);

    this.sonarInnerMat = new THREE.MeshBasicMaterial({
      color: 0x80ffe8,
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.sonarDisc = new THREE.Mesh(new THREE.RingGeometry(0.76, 1.0, 48), this.sonarInnerMat);
    this.sonarDisc.rotation.x = Math.PI * 0.5;
    this.sonarGroup.add(this.sonarDisc);
  };

  RescueSystems.prototype._buildIcebreaker = function () {
    var ship = new THREE.Group();
    this.shipGroup = ship;
    this.root.add(ship);

    var hullRed = new THREE.MeshLambertMaterial({ color: 0xc93522, emissive: 0x260804 });
    var darkSteel = new THREE.MeshLambertMaterial({ color: 0x1c2838 });
    var superWhite = new THREE.MeshLambertMaterial({ color: 0xdcebf7, emissive: 0x122234 });
    var deckMat = new THREE.MeshLambertMaterial({ color: 0x2b3e52 });
    var winGlow = new THREE.MeshBasicMaterial({ color: 0xffd778 });
    var cyanGlow = new THREE.MeshBasicMaterial({ color: 0x3cf5d4 });

    // Main hull & sloped icebreaking bow
    var hull = new THREE.Mesh(new THREE.BoxGeometry(17, 7.5, 58), hullRed);
    hull.position.set(0, 3.6, 0);
    ship.add(hull);

    var bow = new THREE.Mesh(new THREE.ConeGeometry(11.8, 18, 4), hullRed);
    bow.rotation.x = -Math.PI * 0.5;
    bow.rotation.z = Math.PI * 0.25;
    bow.scale.set(1.0, 1.0, 0.62);
    bow.position.set(0, 3.8, -36.5);
    ship.add(bow);

    var waterline = new THREE.Mesh(new THREE.BoxGeometry(17.6, 2.0, 59), darkSteel);
    waterline.position.set(0, 1.0, 0);
    ship.add(waterline);

    var mainDeck = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.6, 56), deckMat);
    mainDeck.position.set(0, 7.5, 0);
    ship.add(mainDeck);

    // Multi-tier bridge superstructure
    var super1 = new THREE.Mesh(new THREE.BoxGeometry(13.5, 6.2, 22), superWhite);
    super1.position.set(0, 10.6, -4);
    ship.add(super1);

    var bridge = new THREE.Mesh(new THREE.BoxGeometry(15.2, 3.8, 10), superWhite);
    bridge.position.set(0, 15.2, -8);
    ship.add(bridge);

    // Glowing warm bridge windows & deck cabin strips
    var bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.3, 8.2), winGlow);
    bridgeWin.position.set(0, 15.5, -8.8);
    ship.add(bridgeWin);

    var cabinStrip = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.9, 18), winGlow);
    cabinStrip.position.set(0, 10.9, -4);
    ship.add(cabinStrip);

    // Twin polar smokestacks
    for (var f = -1; f <= 1; f += 2) {
      var funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 7.2, 8), hullRed);
      funnel.position.set(f * 3.1, 16.5, 3.5);
      ship.add(funnel);
      var cap = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 1.2, 8), darkSteel);
      cap.position.set(f * 3.1, 20.2, 3.5);
      ship.add(cap);
    }

    // Aft illuminated helipad (H landing circle for visual rendezvous landmark)
    var padRing = new THREE.Mesh(new THREE.RingGeometry(4.4, 5.2, 24), cyanGlow);
    padRing.rotation.x = -Math.PI * 0.5;
    padRing.position.set(0, 7.95, 18.5);
    ship.add(padRing);

    var hBar1 = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 5.2), winGlow);
    hBar1.rotation.x = -Math.PI * 0.5;
    hBar1.position.set(-1.6, 7.98, 18.5);
    ship.add(hBar1);
    var hBar2 = hBar1.clone();
    hBar2.position.x = 1.6;
    ship.add(hBar2);
    var hCross = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), winGlow);
    hCross.rotation.x = -Math.PI * 0.5;
    hCross.position.set(0, 7.98, 18.5);
    ship.add(hCross);

    // Radar mast & rotating amber beacon on top
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.55, 11, 6), superWhite);
    mast.position.set(0, 22.0, -7.5);
    ship.add(mast);

    this.shipBeaconOrb = new THREE.Mesh(
      new THREE.SphereGeometry(1.0, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffb84d })
    );
    this.shipBeaconOrb.position.set(0, 27.6, -7.5);
    ship.add(this.shipBeaconOrb);

    // Vertical soft warm guide beam above icebreaker so pilot spots it in night fog
    var shipBeamMat = new THREE.MeshBasicMaterial({
      color: 0x3ef2d6,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var shipBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 5.5, 95, 10, 1, true), shipBeamMat);
    shipBeam.position.set(0, 52, 18.5);
    ship.add(shipBeam);

    // Dark open-water ice channel & wake behind the icebreaker
    var wakeMat = new THREE.MeshBasicMaterial({
      color: 0x06192c,
      transparent: true,
      opacity: 0.92
    });
    var wake = new THREE.Mesh(new THREE.PlaneGeometry(24, 150), wakeMat);
    wake.rotation.x = -Math.PI * 0.5;
    wake.position.set(0, 0.22, 102);
    ship.add(wake);

    var foamMat = new THREE.MeshBasicMaterial({
      color: 0x8ad8f5,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (var w = -1; w <= 1; w += 2) {
      var rail = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 145), foamMat);
      rail.rotation.x = -Math.PI * 0.5;
      rail.position.set(w * 11.2, 0.26, 98);
      ship.add(rail);
    }

    // Warm deck floodlight illuminating ship hull & nearby ice
    this.shipLight = new THREE.PointLight(0xffcb78, 2.2, 160);
    this.shipLight.position.set(0, 20, 6);
    ship.add(this.shipLight);
  };

  RescueSystems.prototype.resetSortie = function (sortie, terrain, refitStats, simTime) {
    var mods = refitStats || Aurora.computeRefitStats([]);

    // Reset hoist
    this.hoist.active = false;
    this.hoist.beacon = null;
    this.hoist.progress = 0;
    this.hoist.duration = 2.5 / mods.hoistSpeedMult;
    this.hoist.aboardCount = 0;
    this.hoist.hoistsCompleted = 0;
    this.hoist.inRangeBeacon = null;
    this.hoistGroup.visible = false;
    this.hoistBasket.scale.setScalar(1.0);
    this.hoistLight.intensity = 1.8;
    this.hoistCableRadiusScale = 1.0;
    this.hoistCableMat.color.setHex(0xe6f6ff);
    this.hoistCableGlowMat.color.setHex(0x58ffd0);
    this.hoistCableGlowMat.opacity = 0.48;

    // Reset sonar
    this.sonar.cooldown = 0;
    this.sonar.maxCooldown = 6.0 * mods.sonarCooldownMult;
    this.sonar.ringActive = false;
    this.sonar.ringAge = 0;
    this.sonar.lockBeacon = null;
    this.sonar.lockTimer = 0;
    this.sonar.lockDist = 0;
    this.sonar.lockBearingDeg = 0;
    this.sonar.lockedIds = {};
    this.sonar.locksCount = 0;
    this.sonarGroup.visible = false;
    this.sonarGroup.scale.setScalar(1.0);
    this.sonarDisc.visible = true;
    this.sonarRingMat.color.setHex(0x38f2ff);
    this.sonarInnerMat.color.setHex(0x80ffe8);

    // Reset flares
    this.clearFlares();
    this.flares.maxCount = 6 + (mods.flareCountBonus || 0);
    this.flares.remaining = this.flares.maxCount;
    this.flares.droppedCount = 0;
    this.flares.guidedDrops = 0;

    // Position icebreaker safely inside open frozen fjord channel
    var ib = sortie.icebreaker;
    var shipZ = ib ? ib.z : Math.round(-sortie.length * 0.46);
    var shipOff = ib ? ib.xOffset : ((sortie.id % 2 === 0) ? 28 : -28);
    var shipX = terrain ? (terrain.fjordCenterX(shipZ) + shipOff) : shipOff;
    var nextCx = terrain ? terrain.fjordCenterX(shipZ - 140) : shipOff;
    var heading = Math.atan2(nextCx - (shipX - shipOff), 140);

    this.ship.name = (ib && ib.name) ? ib.name : 'R/V Borealis';
    this.ship.pos.set(shipX, 0, shipZ);
    this.ship.heading = heading;
    this.ship.cooldown = 0;
    this.ship.refuelsCount = 0;
    this.ship.distToPlane = 9999;
    this.ship.visible = true;
    this.shipGroup.visible = true;
    this.shipGroup.position.copy(this.ship.pos);
    this.shipGroup.rotation.set(0, -heading, 0);

    var storm = Aurora.STORMS[sortie.stormTier] || Aurora.STORMS[0];
    this.forecast = Aurora.computeAuroraForecast(storm, simTime || 0, sortie.seed);
  };

  RescueSystems.prototype.clearFlares = function () {
    while (this.flareGroup.children.length) {
      this.flareGroup.remove(this.flareGroup.children[0]);
    }
    this.flares.active = [];
    for (var i = 0; i < this.flareLightPool.length; i++) {
      this.flareLightPool[i].intensity = 0;
    }
  };

  // --- A) RESCUE HOIST (KEY H) ---
  RescueSystems.prototype.getHoistCandidate = function (plane, beacons, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var maxHoriz = 90 * mods.hoistRadiusMult;
    var maxAlt = 70 * mods.hoistRadiusMult;
    var maxSpeed = 34 + (mods.hoistRadiusMult - 1) * 16;

    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < beacons.beacons.length; i++) {
      var b = beacons.beacons[i];
      if (b.rescued) continue;
      var horiz = Math.hypot(plane.pos.x - b.groundPos.x, plane.pos.z - b.groundPos.z);
      var altAbove = plane.pos.y - b.groundPos.y;
      if (horiz < maxHoriz && altAbove > 2 && altAbove < maxAlt && plane.speed < maxSpeed) {
        if (horiz < bestD) { bestD = horiz; best = b; }
      }
    }
    return best;
  };

  RescueSystems.prototype.triggerHoist = function (plane, beacons, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    if (this.hoist.active) {
      return { ok: false, hint: 'HOIST WINCH IN PROGRESS (' + Math.round(this.hoist.progress * 100) + '%)' };
    }
    var cand = this.getHoistCandidate(plane, beacons, mods);
    if (!cand) {
      return {
        ok: false,
        hint: 'HOIST: get low (<70m) & slow (<34 m/s) over an uncleared camp'
      };
    }
    this.hoist.active = true;
    this.hoist.beacon = cand;
    this.hoist.progress = 0;
    this.hoist.duration = 2.5 / mods.hoistSpeedMult;
    this.hoistGroup.visible = true;
    this._positionHoistMesh(plane.pos, cand.groundPos, 0.05);
    return { ok: true, beacon: cand };
  };

  RescueSystems.prototype._positionHoistMesh = function (planePos, campPos, progress) {
    var top = new THREE.Vector3(planePos.x, planePos.y - 2.0, planePos.z);
    // Basket lowers smoothly to camp over first 70%, then lifts survivors slightly as winch completes
    var lowerT = progress <= 0.72
      ? Aurora.smoothstep(0, 0.72, progress)
      : (1.0 - Aurora.smoothstep(0.72, 1.0, progress) * 0.42);
    var botTarget = new THREE.Vector3(campPos.x, campPos.y + 1.8, campPos.z);
    var basketPos = new THREE.Vector3().lerpVectors(top, botTarget, Math.max(0.12, lowerT));

    var dir = new THREE.Vector3().subVectors(basketPos, top);
    var len = Math.max(0.5, dir.length());
    var mid = new THREE.Vector3().addVectors(top, basketPos).multiplyScalar(0.5);
    var quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());

    var cScale = this.hoistCableRadiusScale || 1.0;
    this.hoistCable.position.copy(mid);
    this.hoistCable.scale.set(cScale, len, cScale);
    this.hoistCable.quaternion.copy(quat);

    this.hoistCableGlow.position.copy(mid);
    this.hoistCableGlow.scale.set(cScale, len, cScale);
    this.hoistCableGlow.quaternion.copy(quat);

    this.hoistBasket.position.copy(basketPos);
  };

  // --- B) SONAR PING (KEY F) ---
  RescueSystems.prototype.triggerSonar = function (plane, beacons, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    if (this.sonar.cooldown > 0.05) {
      return { ok: false, hint: 'SONAR RECHARGING (' + this.sonar.cooldown.toFixed(1) + 's)' };
    }

    this.sonar.maxCooldown = 6.0 * mods.sonarCooldownMult;
    this.sonar.cooldown = this.sonar.maxCooldown;
    this.sonar.ringActive = true;
    this.sonar.ringAge = 0;
    this.sonar.ringOrigin.copy(plane.pos);
    this.sonarGroup.visible = true;
    this.sonarGroup.position.copy(plane.pos);
    this.sonarGroup.scale.setScalar(8);

    // Find nearest uncleared beacon (prefer within range, fallback to nearest uncleared so whiteout always responds)
    var maxRange = 2200 * mods.sonarRangeMult;
    var best = null, bestD = Infinity;
    var fallback = null, fallbackD = Infinity;
    for (var i = 0; i < beacons.beacons.length; i++) {
      var b = beacons.beacons[i];
      if (b.rescued) continue;
      var d = plane.pos.distanceTo(b.pos);
      if (d < fallbackD) { fallbackD = d; fallback = b; }
      if (d <= maxRange && d < bestD) { bestD = d; best = b; }
    }
    var locked = best || fallback;
    if (!locked) {
      return { ok: true, beacon: null, hint: 'SONAR CLEAR — ALL BEACONS RESCUED, PROCEED TO RUNWAY' };
    }

    var isFirst = !this.sonar.lockedIds[locked.def.id];
    this.sonar.lockedIds[locked.def.id] = true;
    locked.sonarLocked = true;
    this.sonar.lockBeacon = locked;
    this.sonar.lockTimer = 9.0 * Math.sqrt(mods.sonarRangeMult);
    this.sonar.locksCount++;

    var dist = Math.round(plane.pos.distanceTo(locked.pos));
    var brgRad = Math.atan2(locked.pos.x - plane.pos.x, -(locked.pos.z - plane.pos.z));
    var brgDeg = Math.round(((brgRad * 180 / Math.PI) % 360 + 360) % 360);
    this.sonar.lockDist = dist;
    this.sonar.lockBearingDeg = brgDeg;

    return {
      ok: true,
      beacon: locked,
      firstLock: isFirst,
      distance: dist,
      bearingDeg: brgDeg
    };
  };

  // --- C) ILLUMINATION FLARES (KEY G) ---
  RescueSystems.prototype._createFlareMesh = function () {
    var g = new THREE.Group();

    // Bright burning magnesium core
    var core = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff8d6 })
    );
    g.add(core);

    // Additive volumetric glow sprite
    var spMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      color: 0xffd578,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var sprite = new THREE.Sprite(spMat);
    sprite.scale.set(22, 22, 1);
    g.add(sprite);

    // Small retardation parachute canopy above the flare
    var chute = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshLambertMaterial({ color: 0xf4f8ff, emissive: 0x45351a, side: THREE.DoubleSide })
    );
    chute.position.y = 4.2;
    g.add(chute);

    var cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 4.0, 4),
      new THREE.MeshBasicMaterial({ color: 0xdceeff })
    );
    cord.position.y = 2.1;
    g.add(cord);

    return { group: g, sprite: sprite, spMat: spMat };
  };

  RescueSystems.prototype.dropFlare = function (plane, terrain, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    if (this.flares.remaining <= 0) {
      return { ok: false, hint: 'NO ILLUMINATION FLARES REMAINING' };
    }
    this.flares.remaining--;
    this.flares.droppedCount++;

    var meshParts = this._createFlareMesh();
    var pos = plane.pos.clone().add(new THREE.Vector3(0, -3.5, 0));
    meshParts.group.position.copy(pos);
    this.flareGroup.add(meshParts.group);

    var groundY = terrain ? terrain.heightAt(pos.x, pos.z) : 0;
    this.flares.active.push({
      pos: pos,
      vel: new THREE.Vector3(plane.vel.x * 0.16, -4.4, plane.vel.z * 0.16),
      age: 0,
      duration: 8.0 * mods.flareDurationMult,
      floorY: groundY + 5.5,
      group: meshParts.group,
      sprite: meshParts.sprite,
      spMat: meshParts.spMat
    });

    return { ok: true, remaining: this.flares.remaining };
  };

  RescueSystems.prototype.isFlareNear = function (worldPos, radius) {
    var r = radius || 220;
    for (var i = 0; i < this.flares.active.length; i++) {
      var f = this.flares.active[i];
      if (Math.hypot(f.pos.x - worldPos.x, f.pos.z - worldPos.z) <= r) return true;
    }
    return false;
  };

  // --- PER-FRAME UPDATE (returns array of discrete events for main.js) ---
  RescueSystems.prototype.update = function (dt, simTime, plane, storm, sortie, terrain, beacons, refitStats, isFlying) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var events = [];

    // 1. Aurora Forecast update (always live)
    this.forecast = Aurora.computeAuroraForecast(storm, simTime, sortie ? sortie.seed : 101);

    // 2. Icebreaker beacon pulse & rendezvous check
    if (this.shipBeaconOrb) {
      var p = 0.8 + 0.45 * Math.sin(simTime * 5.2);
      this.shipBeaconOrb.scale.setScalar(p);
      this.shipLight.intensity = 1.9 + 0.5 * Math.sin(simTime * 4.0);
    }
    if (this.ship.cooldown > 0) this.ship.cooldown = Math.max(0, this.ship.cooldown - dt);

    if (isFlying && plane && this.ship.visible) {
      var shipHoriz = Math.hypot(plane.pos.x - this.ship.pos.x, plane.pos.z - this.ship.pos.z);
      this.ship.distToPlane = shipHoriz;
      if (shipHoriz < 115 && plane.pos.y < 78 && plane.speed < 55 && this.ship.cooldown <= 0) {
        this.ship.cooldown = 18.0;
        this.ship.refuelsCount++;
        plane.addFuel(35);
        plane.icing = Math.max(0, plane.icing - 40);
        events.push({ type: 'ship-refuel', shipName: this.ship.name });
      }
    }

    // 3. Rescue Hoist update
    if (isFlying && plane && beacons) {
      this.hoist.inRangeBeacon = this.hoist.active ? this.hoist.beacon : this.getHoistCandidate(plane, beacons, mods);
    } else {
      this.hoist.inRangeBeacon = null;
    }

    if (this.hoist.active && this.hoist.beacon && plane) {
      var hb = this.hoist.beacon;
      if (hb.rescued) {
        this.hoist.active = false;
        this.hoistGroup.visible = false;
      } else {
        var hHoriz = Math.hypot(plane.pos.x - hb.groundPos.x, plane.pos.z - hb.groundPos.z);
        var hAlt = plane.pos.y - hb.groundPos.y;
        if (hHoriz > 135 * mods.hoistRadiusMult || hAlt > 105 * mods.hoistRadiusMult) {
          this.hoist.active = false;
          this.hoist.beacon = null;
          this.hoistGroup.visible = false;
          events.push({ type: 'hoist-abort' });
        } else {
          this.hoist.progress += dt / Math.max(0.8, this.hoist.duration);
          this._positionHoistMesh(plane.pos, hb.groundPos, Math.min(1, this.hoist.progress));
          if (this.hoist.progress >= 1.0) {
            beacons.markRescued(hb, true);
            var surv = hb.def.survivors || 4;
            this.hoist.aboardCount += surv;
            this.hoist.hoistsCompleted++;
            var wasSonar = !!hb.sonarLocked;
            this.hoist.active = false;
            this.hoist.beacon = null;
            this.hoistGroup.visible = false;
            events.push({
              type: 'hoist-complete',
              beacon: hb,
              index: hb.index,
              name: hb.def.name,
              survivors: surv,
              sonarLocked: wasSonar
            });
          }
        }
      }
    }

    // 4. Sonar Ping ring expansion & lock beacon illumination
    if (this.sonar.cooldown > 0) this.sonar.cooldown = Math.max(0, this.sonar.cooldown - dt);
    if (this.sonar.ringActive) {
      this.sonar.ringAge += dt;
      var rt = this.sonar.ringAge / this.sonar.ringDuration;
      if (rt >= 1.0) {
        this.sonar.ringActive = false;
        this.sonarGroup.visible = false;
      } else {
        var radius = 10 + rt * 380;
        this.sonarGroup.position.copy(this.sonar.ringOrigin);
        this.sonarGroup.scale.setScalar(radius);
        this.sonarRingMat.opacity = (1 - rt) * 0.9;
        this.sonarInnerMat.opacity = (1 - rt) * 0.42;
      }
    }

    if (this.sonar.lockTimer > 0) {
      this.sonar.lockTimer = Math.max(0, this.sonar.lockTimer - dt);
      var lb = this.sonar.lockBeacon;
      if (!lb || lb.rescued) {
        this.sonar.lockTimer = 0;
        this.sonar.lockBeacon = null;
      } else if (plane) {
        this.sonar.lockDist = Math.round(plane.pos.distanceTo(lb.pos));
        var brg = Math.atan2(lb.pos.x - plane.pos.x, -(lb.pos.z - plane.pos.z));
        this.sonar.lockBearingDeg = Math.round(((brg * 180 / Math.PI) % 360 + 360) % 360);
        // Brighten & pulse the sonar-locked beacon's flare pillar so it cuts through whiteout
        var pulse = 0.5 + 0.5 * Math.sin(simTime * 11.0);
        lb.flareMat.opacity = 0.98;
        lb.coreBeamMat.opacity = 0.65 + 0.3 * pulse;
        lb.light.intensity = 2.4 + 1.1 * pulse;
      }
    }

    // 5. Illumination Flares drift & pooled dynamic lighting
    for (var fi = this.flares.active.length - 1; fi >= 0; fi--) {
      var fl = this.flares.active[fi];
      fl.age += dt;
      if (fl.age >= fl.duration) {
        this.flareGroup.remove(fl.group);
        this.flares.active.splice(fi, 1);
        continue;
      }
      fl.vel.x *= Math.max(0, 1 - dt * 1.4);
      fl.vel.z *= Math.max(0, 1 - dt * 1.4);
      fl.pos.x += fl.vel.x * dt;
      fl.pos.z += fl.vel.z * dt;
      fl.pos.y = Math.max(fl.floorY, fl.pos.y + fl.vel.y * dt);
      fl.group.position.copy(fl.pos);

      var fade = fl.age > fl.duration - 1.5 ? (fl.duration - fl.age) / 1.5 : 1.0;
      var flicker = 0.88 + 0.12 * Math.sin(simTime * 24 + fi * 3.1);
      fl.spMat.opacity = 0.95 * fade * flicker;
      var sc = (20 + 4 * flicker) * (0.65 + 0.35 * fade);
      fl.sprite.scale.set(sc, sc, 1);
    }

    for (var li = 0; li < this.flareLightPool.length; li++) {
      var pLight = this.flareLightPool[li];
      var src = this.flares.active[this.flares.active.length - 1 - li];
      if (src) {
        var lf = src.age > src.duration - 1.5 ? (src.duration - src.age) / 1.5 : 1.0;
        pLight.position.copy(src.pos);
        pLight.intensity = 3.2 * lf;
      } else {
        pLight.intensity = 0;
      }
    }

    return events;
  };

  // --- DETERMINISTIC STAGING HELPERS FOR ?shot=cover|cockpit|title ---
  RescueSystems.prototype.stageHoistVisual = function (planePos, campPos, beacon, progress, aboardCount, opts) {
    var o = opts || {};
    this.hoist.active = true;
    this.hoist.beacon = beacon;
    this.hoist.progress = progress;
    this.hoist.aboardCount = aboardCount || 4;
    this.hoistGroup.visible = true;
    this.hoistBasket.scale.setScalar(o.basketScale || 1.0);
    this.hoistLight.intensity = o.lightIntensity !== undefined ? o.lightIntensity : 1.8;
    this.hoistCableRadiusScale = o.cableRadiusScale || 1.0;
    this.hoistCableMat.color.setHex(o.cableColor || 0xe6f6ff);
    this.hoistCableGlowMat.color.setHex(o.cableGlowColor || 0x58ffd0);
    this.hoistCableGlowMat.opacity = o.cableGlowOpacity !== undefined ? o.cableGlowOpacity : 0.48;
    this._positionHoistMesh(planePos, campPos, progress);
  };

  RescueSystems.prototype.stageSonarVisual = function (planePos, targetBeacon, ringRadius, opts) {
    var o = opts || {};
    var r = ringRadius || 46;
    var flatY = o.ringFlatY !== undefined ? o.ringFlatY : 1.0;
    this.sonar.ringActive = true;
    this.sonar.ringAge = 0.45;
    this.sonar.ringOrigin.copy(planePos);
    this.sonar.cooldown = 3.8;
    this.sonarGroup.visible = true;
    this.sonarGroup.position.set(planePos.x, planePos.y - 1.5, planePos.z);
    this.sonarGroup.scale.set(r, r * flatY, r);
    this.sonarRingMat.color.setHex(o.ringColor || 0x38f2ff);
    this.sonarRingMat.opacity = o.ringOpacity !== undefined ? o.ringOpacity : 0.88;
    var dOp = o.discOpacity !== undefined ? o.discOpacity : 0.34;
    this.sonarInnerMat.opacity = dOp;
    this.sonarDisc.visible = dOp > 0.001;

    if (targetBeacon) {
      this.sonar.lockBeacon = targetBeacon;
      this.sonar.lockTimer = 6.8;
      this.sonar.lockDist = Math.round(planePos.distanceTo(targetBeacon.pos));
      var brg = Math.atan2(targetBeacon.pos.x - planePos.x, -(targetBeacon.pos.z - planePos.z));
      this.sonar.lockBearingDeg = Math.round(((brg * 180 / Math.PI) % 360 + 360) % 360);
      targetBeacon.flareMat.opacity = o.beaconFlareOpacity !== undefined ? o.beaconFlareOpacity : 1.0;
      targetBeacon.coreBeamMat.opacity = o.beaconCoreOpacity !== undefined ? o.beaconCoreOpacity : 0.85;
      targetBeacon.light.intensity = o.beaconLightIntensity !== undefined ? o.beaconLightIntensity : 3.0;
    }
  };

  RescueSystems.prototype.stageFlareVisual = function (worldPos, remainingCount, opts) {
    var o = opts || {};
    this.clearFlares();
    this.flares.remaining = remainingCount !== undefined ? remainingCount : 5;
    var parts = this._createFlareMesh();
    parts.group.position.copy(worldPos);
    var sc = o.spriteScale !== undefined ? o.spriteScale : 26;
    parts.sprite.scale.set(sc, sc, 1);
    parts.spMat.opacity = o.spriteOpacity !== undefined ? o.spriteOpacity : 0.95;
    this.flareGroup.add(parts.group);
    this.flares.active.push({
      pos: worldPos.clone(),
      vel: new THREE.Vector3(0, 0, 0),
      age: 1.5,
      duration: 8.0,
      floorY: 4,
      group: parts.group,
      sprite: parts.sprite,
      spMat: parts.spMat
    });
    this.flareLightPool[0].position.copy(worldPos);
    this.flareLightPool[0].intensity = o.lightIntensity !== undefined ? o.lightIntensity : 3.4;
  };

  RescueSystems.prototype.placeIcebreakerForStage = function (x, z, heading) {
    this.ship.pos.set(x, 0, z);
    this.ship.heading = heading || 0;
    this.ship.visible = true;
    this.shipGroup.visible = true;
    this.shipGroup.position.copy(this.ship.pos);
    this.shipGroup.rotation.set(0, -this.ship.heading, 0);
  };

  Aurora.RescueSystems = RescueSystems;
})(window);
