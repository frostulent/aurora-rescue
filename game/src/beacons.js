/* ============================================================================
 * AURORA RESCUE — Rescue Beacons, Stranded Camps, Flare Pillars & Supply Rings
 * Builds 4 grounded Arctic survivor camps per sortie (32 total across 8 sorties),
 * tall warm orange flare columns, glowing aerial drop rings, and supply crates.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function createFlareGlowTexture() {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0.0, 'rgba(255, 240, 200, 0.95)');
    g.addColorStop(0.15, 'rgba(255, 138, 42, 0.78)');
    g.addColorStop(0.55, 'rgba(255, 92, 24, 0.28)');
    g.addColorStop(1.0, 'rgba(255, 70, 10, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);

    // Horizontal radial fade so pillar looks soft & volumetric
    ctx.globalCompositeOperation = 'destination-in';
    var hg = ctx.createLinearGradient(0, 0, 64, 0);
    hg.addColorStop(0.0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.5, 'rgba(0,0,0,1)');
    hg.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, 64, 256);
    var tex = new THREE.CanvasTexture(c);
    return tex;
  }

  function BeaconManager(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.flareTex = createFlareGlowTexture();
    this.beacons = [];
    this.activeIndex = 0;
  }

  BeaconManager.prototype.clear = function () {
    while (this.group.children.length) {
      this.group.remove(this.group.children[0]);
    }
    this.beacons = [];
    this.activeIndex = 0;
  };

  BeaconManager.prototype._buildCamp = function (bDef, groundY) {
    var camp = new THREE.Group();
    camp.position.set(bDef.x, groundY, bDef.z);

    // Ice pad / clearing under camp
    var pad = new THREE.Mesh(
      new THREE.CylinderGeometry(13, 15, 0.6, 12),
      new THREE.MeshLambertMaterial({ color: 0x9fc4de })
    );
    pad.position.y = 0.2;
    camp.add(pad);

    var orangeMat = new THREE.MeshLambertMaterial({ color: 0xf46824, emissive: 0x541b05 });
    var darkMat = new THREE.MeshLambertMaterial({ color: 0x263244 });
    var snowMat = new THREE.MeshLambertMaterial({ color: 0xdcebf7 });

    if (bDef.camp === 'tents' || bDef.camp === 'floe') {
      // Expedition orange dome tents
      for (var i = 0; i < 2; i++) {
        var tent = new THREE.Mesh(new THREE.SphereGeometry(3.2 - i * 0.5, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), orangeMat);
        tent.position.set(i === 0 ? -4.5 : 4.2, 0.3, i === 0 ? -2.2 : 2.8);
        camp.add(tent);
      }
    }
    if (bDef.camp === 'snowcat') {
      var body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 8.0), orangeMat);
      body.position.set(-3.5, 1.8, 0);
      body.rotation.y = 0.4;
      camp.add(body);
      var cab = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.6, 3.6), darkMat);
      cab.position.set(-3.5, 3.4, -1.2);
      cab.rotation.y = 0.4;
      camp.add(cab);
    }
    if (bDef.camp === 'mast') {
      var tower = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 18, 6), darkMat);
      tower.position.set(-4.5, 9, -2);
      camp.add(tower);
      var dish = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.1, 10), snowMat);
      dish.position.set(-4.5, 15.5, -1.2);
      dish.rotation.x = Math.PI * 0.35;
      camp.add(dish);
    }

    // Warm flare campfire & ground beacon strobe
    var fireCore = new THREE.Mesh(
      new THREE.SphereGeometry(1.4, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd27a })
    );
    fireCore.position.set(0, 1.2, 0);
    camp.add(fireCore);

    // Small survivor silhouettes in high-vis orange parkas
    var parkaMat = new THREE.MeshLambertMaterial({ color: 0xff7b29, emissive: 0x331204 });
    for (var s = 0; s < Math.min(4, bDef.survivors); s++) {
      var ang = s * 1.45 + 0.6;
      var surv = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 2.0, 6), parkaMat);
      surv.position.set(Math.cos(ang) * 5.8, 1.3, Math.sin(ang) * 5.8);
      camp.add(surv);
    }

    return { group: camp, fireCore: fireCore };
  };

  BeaconManager.prototype._buildRingAndFlare = function (bDef, groundY) {
    var root = new THREE.Group();
    var ringY = Math.max(bDef.y, groundY + 34);
    var pillarHeight = ringY - groundY + 135;

    // 1. Tall Volumetric Warm Orange Flare Pillar (crossed additive planes + inner core)
    var flareMat = new THREE.MeshBasicMaterial({
      map: this.flareTex,
      color: 0xff6218,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var pillarGroup = new THREE.Group();
    pillarGroup.position.set(bDef.x, groundY + pillarHeight * 0.5, bDef.z);
    for (var p = 0; p < 2; p++) {
      var plane = new THREE.Mesh(new THREE.PlaneGeometry(14, pillarHeight), flareMat);
      plane.rotation.y = p * Math.PI * 0.5;
      pillarGroup.add(plane);
    }
    var coreBeamMat = new THREE.MeshBasicMaterial({
      color: 0xffaa3b,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var coreBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.5, pillarHeight * 0.85, 8, 1, true), coreBeamMat);
    coreBeam.position.y = -pillarHeight * 0.08;
    pillarGroup.add(coreBeam);
    root.add(pillarGroup);

    // 2. Aerial Glowing Rescue Ring (double hoop + rotating signal chevrons)
    var ringGroup = new THREE.Group();
    ringGroup.position.set(bDef.x, ringY, bDef.z);

    var outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xff6d1c,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var outerRing = new THREE.Mesh(new THREE.TorusGeometry(19, 1.1, 10, 40), outerRingMat);
    ringGroup.add(outerRing);

    var innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xffc447,
      transparent: true,
      opacity: 0.84,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    var innerRing = new THREE.Mesh(new THREE.TorusGeometry(15.2, 0.45, 8, 36), innerRingMat);
    ringGroup.add(innerRing);

    // Soft halo disc rim around ring so it glows dramatically against night sky
    var haloMat = new THREE.MeshBasicMaterial({
      color: 0xff5a14,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    var halo = new THREE.Mesh(new THREE.RingGeometry(14.0, 23.0, 36), haloMat);
    ringGroup.add(halo);

    // 8 rotating directional chevron markers around the ring
    var chevGroup = new THREE.Group();
    var chevMat = new THREE.MeshBasicMaterial({
      color: 0xffd266,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (var c = 0; c < 8; c++) {
      var a = (c / 8) * Math.PI * 2;
      var chevron = new THREE.Mesh(new THREE.ConeGeometry(1.45, 3.2, 4), chevMat);
      chevron.position.set(Math.cos(a) * 21.5, Math.sin(a) * 21.5, 0);
      chevron.rotation.z = a + Math.PI * 0.5;
      chevGroup.add(chevron);
    }
    ringGroup.add(chevGroup);

    // Warm point light illuminating nearby ice & aircraft during ring approach
    var light = new THREE.PointLight(0xff7824, 1.5, 145);
    ringGroup.add(light);

    root.add(ringGroup);

    var campParts = this._buildCamp(bDef, groundY);
    root.add(campParts.group);

    this.group.add(root);

    return {
      def: bDef,
      index: 0,
      pos: new THREE.Vector3(bDef.x, ringY, bDef.z),
      groundPos: new THREE.Vector3(bDef.x, groundY + 1.5, bDef.z),
      radius: 21.5,
      rescued: false,
      bullseye: false,
      sonarLocked: false,
      root: root,
      ringGroup: ringGroup,
      chevGroup: chevGroup,
      pillarGroup: pillarGroup,
      flareMat: flareMat,
      coreBeamMat: coreBeamMat,
      outerRingMat: outerRingMat,
      innerRingMat: innerRingMat,
      haloMat: haloMat,
      chevMat: chevMat,
      light: light,
      fireCore: campParts.fireCore
    };
  };

  BeaconManager.prototype.setupSortie = function (sortie, terrain) {
    this.clear();
    for (var i = 0; i < sortie.beacons.length; i++) {
      var bDef = sortie.beacons[i];
      var gy = terrain ? terrain.heightAt(bDef.x, bDef.z) : 0;
      var item = this._buildRingAndFlare(bDef, gy);
      item.index = i;
      this.beacons.push(item);
    }
    this.activeIndex = 0;
  };

  BeaconManager.prototype.getActiveBeacon = function () {
    for (var i = 0; i < this.beacons.length; i++) {
      if (!this.beacons[i].rescued) return this.beacons[i];
    }
    return null;
  };

  BeaconManager.prototype.getRescuedCount = function () {
    var n = 0;
    for (var i = 0; i < this.beacons.length; i++) if (this.beacons[i].rescued) n++;
    return n;
  };

  BeaconManager.prototype.allCleared = function () {
    return this.beacons.length > 0 && this.getRescuedCount() === this.beacons.length;
  };

  BeaconManager.prototype.markRescued = function (b, bullseye) {
    b.rescued = true;
    b.bullseye = !!bullseye;
    // Flip visual signature from urgent rescue amber -> confirmed safe aurora emerald
    b.outerRingMat.color.setHex(0x28f2a8);
    b.innerRingMat.color.setHex(0xa8ffe0);
    b.haloMat.color.setHex(0x1ce09b);
    b.haloMat.opacity = 0.14;
    b.chevMat.color.setHex(0x88ffd8);
    b.flareMat.color.setHex(0x2af5aa);
    b.flareMat.opacity = 0.32;
    b.coreBeamMat.color.setHex(0x88ffe0);
    b.coreBeamMat.opacity = 0.22;
    b.light.color.setHex(0x2ef5a8);
    b.light.intensity = 1.1;
    b.fireCore.material.color.setHex(0x52ffbe);
  };

  // Returns newly threaded beacon event object or null
  BeaconManager.prototype.update = function (dt, simTime, planePos, planePrevPos, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    var hitEvent = null;

    for (var i = 0; i < this.beacons.length; i++) {
      var b = this.beacons[i];
      var isNext = (!b.rescued && this.getActiveBeacon() === b);

      // Animate rotating chevrons & breathing glow
      b.chevGroup.rotation.z = simTime * (isNext ? 1.15 : 0.45) * (i % 2 === 0 ? 1 : -1);
      var pulse = 1 + Math.sin(simTime * (isNext ? 4.8 : 2.2) + i) * (isNext ? 0.065 : 0.03);
      b.ringGroup.scale.setScalar(pulse);
      if (!b.rescued) {
        b.haloMat.opacity = isNext ? (0.22 + 0.12 * Math.sin(simTime * 5.2)) : 0.14;
        b.flareMat.opacity = isNext ? 0.94 : 0.62;
      }

      if (!b.rescued && planePos) {
        // Check closest distance along segment planePrevPos -> planePos to avoid fast tunneling
        var captureR = b.radius * mods.captureRadiusMult;
        var dist = planePos.distanceTo(b.pos);
        if (planePrevPos) {
          var segDist = pointToSegmentDist(b.pos, planePrevPos, planePos);
          if (segDist < dist) dist = segDist;
        }
        if (dist <= captureR) {
          var bullseyeThresh = 6.5 * mods.bullseyeMult;
          var isBullseye = dist <= bullseyeThresh;
          this.markRescued(b, isBullseye);
          hitEvent = {
            beacon: b,
            index: b.index,
            name: b.def.name,
            survivors: b.def.survivors,
            distance: dist,
            bullseye: isBullseye
          };
        }
      }
    }
    return hitEvent;
  };

  function pointToSegmentDist(p, a, b) {
    var abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
    var lenSq = abx * abx + aby * aby + abz * abz;
    if (lenSq < 0.0001) return p.distanceTo(a);
    var t = Aurora.clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq, 0, 1);
    var cx = a.x + abx * t, cy = a.y + aby * t, cz = a.z + abz * t;
    return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
  }

  Aurora.BeaconManager = BeaconManager;
})(window);
