/* ============================================================================
 * AURORA RESCUE — Ghost Rival Rescue Plane (3 Pace Tiers & Live Split Delta)
 * Flies an interpolated spline through all 4 rescue beacons + ice runway
 * approach with holographic twin-prop geometry and shimmering cyan contrail.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function GhostRival(scene) {
    this.scene = scene;
    this.tier = Aurora.RIVAL_TIERS[1];
    this.waypoints = [];
    this.cumDist = [];
    this.totalDist = 1;
    this.beaconTimes = [];
    this.finishTime = 60;
    this.elapsed = 0;
    this.finished = false;

    this.pos = new THREE.Vector3(24, 86, -12);
    this.heading = 0;
    this.pitch = 0;
    this.bank = 0;
    this.progress = 0;
    this.lastSplitDelta = 0;
    this.lastSplitLabel = '';

    this.trailPoints = [];
    this.maxTrail = 44;

    this.root = this._buildGhostMesh();
    this.scene.add(this.root);

    this.trailLine = this._buildTrailMesh();
    this.scene.add(this.trailLine);
  }

  GhostRival.prototype._buildGhostMesh = function () {
    var g = new THREE.Group();
    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x4af6ff,
      transparent: true,
      opacity: 0.42,
      wireframe: false,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0xa8faff,
      transparent: true,
      opacity: 0.65,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    var fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.15, 13.5, 10), this.ghostMat);
    fuse.rotation.x = Math.PI / 2;
    g.add(fuse);

    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.2, 10), this.ghostMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = -8.35;
    g.add(nose);

    var wing = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.36, 2.5), this.ghostMat);
    wing.position.set(0, 1.05, -0.8);
    g.add(wing);

    var wingWire = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.4, 2.55), this.wireMat);
    wingWire.position.copy(wing.position);
    g.add(wingWire);

    var tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.3, 2.3), this.ghostMat);
    tailFin.position.set(0, 1.85, 5.9);
    g.add(tailFin);

    var hStab = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.25, 1.4), this.ghostMat);
    hStab.position.set(0, 3.1, 6.1);
    g.add(hStab);

    // Twin floats & prop halos
    for (var s = -1; s <= 1; s += 2) {
      var flt = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 7.6, 8), this.ghostMat);
      flt.rotation.x = Math.PI / 2;
      flt.position.set(s * 2.4, -1.65, -0.5);
      g.add(flt);

      var prop = new THREE.Mesh(new THREE.RingGeometry(0.25, 1.35, 16), this.wireMat);
      prop.position.set(s * 3.8, 0.9, -3.1);
      g.add(prop);
    }

    // Core glow beacon on rival fuselage
    var core = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 10, 8),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    core.position.set(0, 0.4, -1.5);
    g.add(core);

    g.rotation.order = 'YXZ';
    return g;
  };

  GhostRival.prototype._buildTrailMesh = function () {
    var geom = new THREE.BufferGeometry();
    var arr = new Float32Array(this.maxTrail * 3);
    geom.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    geom.setDrawRange(0, 0);
    this.trailMat = new THREE.LineBasicMaterial({
      color: 0x4ff8ff,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending
    });
    return new THREE.Line(geom, this.trailMat);
  };

  GhostRival.prototype.setTier = function (tierId) {
    for (var i = 0; i < Aurora.RIVAL_TIERS.length; i++) {
      if (Aurora.RIVAL_TIERS[i].id === tierId) {
        this.tier = Aurora.RIVAL_TIERS[i];
        break;
      }
    }
    this.ghostMat.color.setHex(this.tier.color);
    this.wireMat.color.setHex(this.tier.color);
    this.trailMat.color.setHex(this.tier.color);
  };

  GhostRival.prototype.setupSortie = function (sortie, tierId) {
    if (tierId) this.setTier(tierId);
    this.elapsed = 0;
    this.finished = false;
    this.lastSplitDelta = 0;
    this.lastSplitLabel = '';
    this.trailPoints.length = 0;

    // Build smooth route: start -> 4 beacons -> runway approach -> touchdown
    this.waypoints = [new THREE.Vector3(22, 86, 0)];
    for (var i = 0; i < sortie.beacons.length; i++) {
      var b = sortie.beacons[i];
      this.waypoints.push(new THREE.Vector3(b.x, b.y, b.z));
    }
    var rw = sortie.runway;
    this.waypoints.push(new THREE.Vector3(rw.x, 38, rw.z + rw.length * 0.95));
    this.waypoints.push(new THREE.Vector3(rw.x, 4.5, rw.z - rw.length * 0.1));

    this.cumDist = [0];
    var total = 0;
    for (var j = 1; j < this.waypoints.length; j++) {
      total += this.waypoints[j].distanceTo(this.waypoints[j - 1]);
      this.cumDist.push(total);
    }
    this.totalDist = Math.max(1, total);

    var baseSpeed = (this.totalDist / sortie.parTime) * this.tier.speedScale;
    this.finishTime = this.totalDist / baseSpeed;
    this.beaconTimes = [];
    for (var k = 0; k < sortie.beacons.length; k++) {
      this.beaconTimes.push(this.cumDist[k + 1] / baseSpeed);
    }

    this.sampleAtTime(0);
    this.root.visible = true;
    this.trailLine.visible = true;
  };

  GhostRival.prototype._sampleDist = function (d, out) {
    d = Aurora.clamp(d, 0, this.totalDist);
    var idx = 0;
    for (var i = 1; i < this.cumDist.length; i++) {
      if (this.cumDist[i] >= d) { idx = i - 1; break; }
      idx = i - 1;
    }
    var segLen = Math.max(0.001, this.cumDist[idx + 1] - this.cumDist[idx]);
    var t = Aurora.clamp((d - this.cumDist[idx]) / segLen, 0, 1);

    // Catmull-Rom smooth interpolation across 4 neighboring points
    var p0 = this.waypoints[Math.max(0, idx - 1)];
    var p1 = this.waypoints[idx];
    var p2 = this.waypoints[Math.min(this.waypoints.length - 1, idx + 1)];
    var p3 = this.waypoints[Math.min(this.waypoints.length - 1, idx + 2)];

    var t2 = t * t;
    var t3 = t2 * t;
    out.x = 0.5 * ((2 * p1.x) + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
    out.y = 0.5 * ((2 * p1.y) + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
    out.z = 0.5 * ((2 * p1.z) + (-p0.z + p2.z) * t + (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 + (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
    return out;
  };

  var _tmpAhead = new THREE.Vector3();
  var _tmpFar = new THREE.Vector3();

  GhostRival.prototype.sampleAtTime = function (timeSec) {
    this.elapsed = timeSec;
    this.progress = Aurora.clamp(timeSec / this.finishTime, 0, 1);
    this.finished = this.progress >= 1;

    var d = this.progress * this.totalDist;
    this._sampleDist(d, this.pos);
    this._sampleDist(Math.min(this.totalDist, d + 18), _tmpAhead);
    this._sampleDist(Math.min(this.totalDist, d + 55), _tmpFar);

    var dx = _tmpAhead.x - this.pos.x;
    var dy = _tmpAhead.y - this.pos.y;
    var dz = _tmpAhead.z - this.pos.z;
    var horiz = Math.max(0.001, Math.hypot(dx, dz));

    this.heading = Math.atan2(dx, -dz);
    this.pitch = Math.atan2(dy, horiz);

    var farHeading = Math.atan2(_tmpFar.x - _tmpAhead.x, -(_tmpFar.z - _tmpAhead.z));
    var turnDelta = Aurora.wrapAngle(farHeading - this.heading);
    this.bank = Aurora.clamp(turnDelta * 2.2, -0.65, 0.65);

    this.root.position.copy(this.pos);
    this.root.rotation.set(this.pitch, -this.heading, -this.bank, 'YXZ');
  };

  GhostRival.prototype.update = function (dt, simTime) {
    this.sampleAtTime(simTime);

    // Subtle holographic pulse
    this.ghostMat.opacity = 0.34 + 0.1 * Math.sin(simTime * 5.2);

    // Update contrail vertices
    if (!this.trailPoints.length || this.pos.distanceTo(this.trailPoints[this.trailPoints.length - 1]) > 7) {
      this.trailPoints.push(this.pos.clone());
      if (this.trailPoints.length > this.maxTrail) this.trailPoints.shift();
      var attr = this.trailLine.geometry.attributes.position;
      for (var i = 0; i < this.trailPoints.length; i++) {
        var p = this.trailPoints[i];
        attr.setXYZ(i, p.x, p.y, p.z);
      }
      attr.needsUpdate = true;
      this.trailLine.geometry.setDrawRange(0, this.trailPoints.length);
    }
  };

  // Compute live split delta in seconds (negative = player AHEAD of rival)
  GhostRival.prototype.computeLiveDelta = function (playerPos, playerTime) {
    var startZ = this.waypoints[0].z;
    var endZ = this.waypoints[this.waypoints.length - 1].z;
    var playerProg = Aurora.clamp((startZ - playerPos.z) / Math.max(1, startZ - endZ), 0, 1);
    var rivalTimeAtPlayerProg = playerProg * this.finishTime;
    return playerTime - rivalTimeAtPlayerProg;
  };

  GhostRival.prototype.recordBeaconSplit = function (beaconIndex, playerTime) {
    if (beaconIndex >= 0 && beaconIndex < this.beaconTimes.length) {
      this.lastSplitDelta = playerTime - this.beaconTimes[beaconIndex];
      this.lastSplitLabel = (this.lastSplitDelta <= 0 ? '' : '+') + this.lastSplitDelta.toFixed(1) + 's';
    }
    return this.lastSplitDelta;
  };

  GhostRival.prototype.placeForStage = function (pos, heading, pitch, bank) {
    this.pos.copy(pos);
    this.heading = heading;
    this.pitch = pitch;
    this.bank = bank;
    this.root.position.copy(pos);
    this.root.rotation.set(pitch, -heading, -bank, 'YXZ');
    this.root.visible = true;

    // Seed a sleek trailing contrail behind staged position
    this.trailPoints.length = 0;
    var bx = -Math.sin(heading), bz = Math.cos(heading);
    for (var i = 16; i >= 0; i--) {
      this.trailPoints.push(new THREE.Vector3(
        pos.x + bx * i * 9 + Math.sin(i * 0.25) * 2.5,
        pos.y - Math.sin(pitch) * i * 7 + Math.cos(i * 0.2) * 1.4,
        pos.z + bz * i * 9
      ));
    }
    var attr = this.trailLine.geometry.attributes.position;
    for (var j = 0; j < this.trailPoints.length; j++) {
      var p = this.trailPoints[j];
      attr.setXYZ(j, p.x, p.y, p.z);
    }
    attr.needsUpdate = true;
    this.trailLine.geometry.setDrawRange(0, this.trailPoints.length);
    this.trailLine.visible = true;
  };

  Aurora.GhostRival = GhostRival;
})(window);
