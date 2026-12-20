/* ============================================================================
 * AURORA RESCUE — 3D Atmospheric Effects, Snow/Blizzard, Flare Smoke,
 * Parachute Supply Crates, Wingtip Contrails & Runway Victory Fireworks
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function createSoftDotTexture() {
    var c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    var ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(225,245,255,0.7)');
    g.addColorStop(1, 'rgba(200,230,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
  }

  function EffectsSystem(scene) {
    this.scene = scene;
    this.dotTex = createSoftDotTexture();

    this._initSnow();
    this._initFlareSmoke();
    this._initContrails();
    this._initSupplyChutes();
    this._initFireworks();
  }

  // 1. Wind-Driven 3D Arctic Snow & Whiteout Blizzard
  EffectsSystem.prototype._initSnow = function () {
    this.snowCount = 900;
    var positions = new Float32Array(this.snowCount * 3);
    var rng = Aurora.createRng(777);
    for (var i = 0; i < this.snowCount; i++) {
      positions[i * 3] = (rng() - 0.5) * 220;
      positions[i * 3 + 1] = (rng() - 0.5) * 140;
      positions[i * 3 + 2] = (rng() - 0.5) * 240;
    }
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.snowMat = new THREE.PointsMaterial({
      map: this.dotTex,
      color: 0xe6f6ff,
      size: 2.3,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.snowPoints = new THREE.Points(geom, this.snowMat);
    this.scene.add(this.snowPoints);
  };

  // 2. Warm Rising Flare Smoke & Sparks over Active Beacons
  EffectsSystem.prototype._initFlareSmoke = function () {
    this.smokeMax = 120;
    var pos = new Float32Array(this.smokeMax * 3);
    var col = new Float32Array(this.smokeMax * 3);
    this.smokeMeta = [];
    for (var i = 0; i < this.smokeMax; i++) {
      pos[i * 3 + 1] = -999;
      this.smokeMeta.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    }
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      map: this.dotTex,
      size: 7.5,
      vertexColors: true,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.smokePoints = new THREE.Points(geom, mat);
    this.smokeCursor = 0;
    this.smokeAccum = 0;
    this.scene.add(this.smokePoints);
  };

  // 3. Twin Wingtip Condensation Trails
  EffectsSystem.prototype._initContrails = function () {
    this.trailLen = 36;
    this.trails = [];
    for (var s = 0; s < 2; s++) {
      var geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.trailLen * 3), 3));
      geom.setDrawRange(0, 0);
      var mat = new THREE.LineBasicMaterial({
        color: 0xd0f0ff,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending
      });
      var line = new THREE.Line(geom, mat);
      this.scene.add(line);
      this.trails.push({ line: line, pts: [] });
    }
  };

  EffectsSystem.prototype.clearTrails = function () {
    for (var s = 0; s < this.trails.length; s++) {
      this.trails[s].pts.length = 0;
      this.trails[s].line.geometry.setDrawRange(0, 0);
    }
  };

  // 4. Descending Parachute Supply Drop Crates
  EffectsSystem.prototype._initSupplyChutes = function () {
    this.chutes = [];
    this.chuteGroup = new THREE.Group();
    this.scene.add(this.chuteGroup);
  };

  EffectsSystem.prototype.spawnSupplyDrop = function (startPos, targetGroundY) {
    var g = new THREE.Group();
    g.position.copy(startPos);

    // Orange hi-vis medical crate
    var crate = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.8, 2.4),
      new THREE.MeshLambertMaterial({ color: 0xff7b29, emissive: 0x4a1d06 })
    );
    g.add(crate);

    // Illuminated Parachute Canopy
    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(5.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshBasicMaterial({ color: 0xffe6a8, side: THREE.DoubleSide })
    );
    canopy.position.y = 6.2;
    g.add(canopy);

    // Shroud lines
    var lineMat = new THREE.LineBasicMaterial({ color: 0xd0e6f8 });
    var coords = [
      -1, 0.9, -1, -4.5, 6.2, -1.8,
      1, 0.9, -1, 4.5, 6.2, -1.8,
      -1, 0.9, 1, -4.5, 6.2, 1.8,
      1, 0.9, 1, 4.5, 6.2, 1.8
    ];
    var lGeom = new THREE.BufferGeometry();
    lGeom.setAttribute('position', new THREE.Float32BufferAttribute(coords, 3));
    g.add(new THREE.LineSegments(lGeom, lineMat));

    this.chuteGroup.add(g);
    this.chutes.push({ group: g, groundY: (targetGroundY || 0) + 1.0, age: 0 });
  };

  EffectsSystem.prototype.clearChutes = function () {
    while (this.chuteGroup.children.length) this.chuteGroup.remove(this.chuteGroup.children[0]);
    this.chutes.length = 0;
  };

  // 5. Runway Celebration Flares & Aurora Fireworks (for Victory!)
  EffectsSystem.prototype._initFireworks = function () {
    this.fwMax = 520;
    var pos = new Float32Array(this.fwMax * 3);
    var col = new Float32Array(this.fwMax * 3);
    this.fwMeta = [];
    for (var i = 0; i < this.fwMax; i++) {
      pos[i * 3 + 1] = -999;
      this.fwMeta.push({ life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    }
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geom.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      map: this.dotTex,
      size: 3.1,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.fwPoints = new THREE.Points(geom, mat);
    this.fwCursor = 0;
    this.scene.add(this.fwPoints);
  };

  EffectsSystem.prototype.spawnFireworkBurst = function (origin, colorHex, count, seed) {
    var rng = seed ? Aurora.createRng(seed) : Math.random;
    var c = new THREE.Color(colorHex || 0x45ffc0);
    var pos = this.fwPoints.geometry.attributes.position;
    var col = this.fwPoints.geometry.attributes.color;
    var n = count || 48;

    for (var i = 0; i < n; i++) {
      var idx = this.fwCursor;
      this.fwCursor = (this.fwCursor + 1) % this.fwMax;
      var theta = rng() * Math.PI * 2;
      var phi = Math.acos(2 * rng() - 1);
      var spd = 16 + rng() * 34;
      var m = this.fwMeta[idx];
      m.vx = Math.sin(phi) * Math.cos(theta) * spd;
      m.vy = Math.cos(phi) * spd + 10;
      m.vz = Math.sin(phi) * Math.sin(theta) * spd;
      m.maxLife = 1.4 + rng() * 1.1;
      m.life = m.maxLife;

      pos.setXYZ(idx, origin.x, origin.y, origin.z);
      var bright = 0.78 + rng() * 0.22;
      col.setXYZ(idx, c.r * bright, c.g * bright, c.b * bright);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  };

  EffectsSystem.prototype.clearFireworks = function () {
    var pos = this.fwPoints.geometry.attributes.position;
    for (var i = 0; i < this.fwMax; i++) {
      this.fwMeta[i].life = 0;
      pos.setXYZ(i, 0, -999, 0);
    }
    pos.needsUpdate = true;
  };

  var _wingL = new THREE.Vector3();
  var _wingR = new THREE.Vector3();

  EffectsSystem.prototype.update = function (dt, simTime, anchorPos, storm, plane, aircraftRoot, beacons) {
    var st = storm || Aurora.STORMS[0];

    // 1. Snow Particles wrapping around camera/anchor box
    var sPos = this.snowPoints.geometry.attributes.position;
    var activeCount = Math.floor(this.snowCount * Aurora.clamp(st.snowDensity, 0.18, 1.0));
    this.snowPoints.geometry.setDrawRange(0, activeCount);
    this.snowMat.opacity = 0.35 + st.snowDensity * 0.55;
    this.snowMat.size = 1.9 + st.snowDensity * 1.4;

    var windX = (plane ? plane.gustVec.x * 2.4 : 4) + st.gustStrength * 1.4;
    var fallY = 12 + st.snowDensity * 18;
    var ax = anchorPos ? anchorPos.x : 0;
    var ay = anchorPos ? anchorPos.y : 60;
    var az = anchorPos ? anchorPos.z : 0;

    for (var i = 0; i < activeCount; i++) {
      var x = sPos.getX(i) + windX * dt;
      var y = sPos.getY(i) - fallY * dt;
      var z = sPos.getZ(i) + Math.sin(simTime + i) * 2.5 * dt;

      if (x - ax > 110) x -= 220; else if (x - ax < -110) x += 220;
      if (y - ay > 70) y -= 140;  else if (y - ay < -70) y += 140;
      if (z - az > 120) z -= 240; else if (z - az < -120) z += 240;
      sPos.setXYZ(i, x, y, z);
    }
    sPos.needsUpdate = true;

    // 2. Flare Smoke & Sparks rising from unrescued beacons
    if (beacons && beacons.beacons.length) {
      this.smokeAccum += dt * 26;
      var smPos = this.smokePoints.geometry.attributes.position;
      var smCol = this.smokePoints.geometry.attributes.color;
      while (this.smokeAccum >= 1) {
        this.smokeAccum -= 1;
        var bIdx = Math.floor(Math.random() * beacons.beacons.length);
        var b = beacons.beacons[bIdx];
        if (!b || b.rescued) continue;
        var idx = this.smokeCursor;
        this.smokeCursor = (this.smokeCursor + 1) % this.smokeMax;
        var m = this.smokeMeta[idx];
        m.maxLife = 2.2 + Math.random() * 1.6;
        m.life = m.maxLife;
        m.vx = (Math.random() - 0.5) * 6 + st.gustStrength * 0.6;
        m.vy = 18 + Math.random() * 14;
        m.vz = (Math.random() - 0.5) * 6;
        smPos.setXYZ(idx, b.groundPos.x + (Math.random() - 0.5) * 4, b.groundPos.y + 2, b.groundPos.z + (Math.random() - 0.5) * 4);
        smCol.setXYZ(idx, 1.0, 0.52 + Math.random() * 0.25, 0.16);
      }
      for (var k = 0; k < this.smokeMax; k++) {
        var mk = this.smokeMeta[k];
        if (mk.life > 0) {
          mk.life -= dt;
          if (mk.life <= 0) {
            smPos.setXYZ(k, 0, -999, 0);
          } else {
            smPos.setXYZ(k, smPos.getX(k) + mk.vx * dt, smPos.getY(k) + mk.vy * dt, smPos.getZ(k) + mk.vz * dt);
          }
        }
      }
      smPos.needsUpdate = true;
      smCol.needsUpdate = true;
    }

    // 3. Wingtip Condensation Trails when flying fast
    if (plane && aircraftRoot && aircraftRoot.visible && plane.speed > 26 && !plane.onRunway) {
      aircraftRoot.updateMatrixWorld();
      _wingL.set(-9.6, 1.5, 0.4).applyMatrix4(aircraftRoot.matrixWorld);
      _wingR.set(9.6, 1.5, 0.4).applyMatrix4(aircraftRoot.matrixWorld);
      var tips = [_wingL, _wingR];
      for (var s = 0; s < 2; s++) {
        var tr = this.trails[s];
        if (!tr.pts.length || tr.pts[tr.pts.length - 1].distanceTo(tips[s]) > 4.2) {
          tr.pts.push(tips[s].clone());
          if (tr.pts.length > this.trailLen) tr.pts.shift();
          var tAttr = tr.line.geometry.attributes.position;
          for (var p = 0; p < tr.pts.length; p++) {
            tAttr.setXYZ(p, tr.pts[p].x, tr.pts[p].y, tr.pts[p].z);
          }
          tAttr.needsUpdate = true;
          tr.line.geometry.setDrawRange(0, tr.pts.length);
        }
      }
    }

    // 4. Descending Parachute Supply Crates
    for (var c = this.chutes.length - 1; c >= 0; c--) {
      var ch = this.chutes[c];
      ch.age += dt;
      if (ch.group.position.y > ch.groundY) {
        ch.group.position.y = Math.max(ch.groundY, ch.group.position.y - 9.5 * dt);
        ch.group.rotation.z = Math.sin(ch.age * 2.5) * 0.14;
      } else {
        ch.group.rotation.z = Aurora.lerp(ch.group.rotation.z, 0, Math.min(1, dt * 4));
      }
    }

    // 5. Fireworks physics
    var fwPos = this.fwPoints.geometry.attributes.position;
    var fwDirty = false;
    for (var f = 0; f < this.fwMax; f++) {
      var fm = this.fwMeta[f];
      if (fm.life > 0) {
        fm.life -= dt;
        fwDirty = true;
        if (fm.life <= 0) {
          fwPos.setXYZ(f, 0, -999, 0);
        } else {
          fm.vy -= 14.0 * dt;
          fm.vx *= (1 - dt * 0.65);
          fm.vz *= (1 - dt * 0.65);
          fwPos.setXYZ(f, fwPos.getX(f) + fm.vx * dt, fwPos.getY(f) + fm.vy * dt, fwPos.getZ(f) + fm.vz * dt);
        }
      }
    }
    if (fwDirty) fwPos.needsUpdate = true;
  };

  Aurora.EffectsSystem = EffectsSystem;
})(window);
