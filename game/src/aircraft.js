/* ============================================================================
 * AURORA RESCUE — Twin-Engine Amphibious Rescue Seaplane & Searchlight Cone
 * Sculpted polar SAR flying boat with 3 liveries, spinning turboprops,
 * animated ailerons/rudder/elevator, volumetric searchlight, nav strobes,
 * exhaust boost glow, and dynamic leading-edge wing icing frost.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function createBeamTexture() {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    var ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(255, 248, 224, 0.85)');
    g.addColorStop(0.28, 'rgba(255, 232, 180, 0.34)');
    g.addColorStop(0.75, 'rgba(180, 225, 255, 0.10)');
    g.addColorStop(1.0, 'rgba(140, 200, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
    return new THREE.CanvasTexture(c);
  }

  function RescueAircraft(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    this.scene.add(this.root);

    this.livery = Aurora.LIVERIES[0];
    this.props = [];
    this.exhausts = [];
    this.ailerons = [];

    this._buildMaterials();
    this._buildAirframe();
    this._buildSearchlight();
    this._buildNavLights();
    this.setLivery(this.livery.id);
  }

  RescueAircraft.prototype._buildMaterials = function () {
    this.primaryMat = new THREE.MeshPhongMaterial({
      color: 0xd93818,
      emissive: 0x360b03,
      shininess: 64,
      specular: 0x8899aa
    });
    this.secondaryMat = new THREE.MeshPhongMaterial({
      color: 0xdce8f5,
      emissive: 0x0e1828,
      shininess: 72,
      specular: 0x88bbdd
    });
    this.accentMat = new THREE.MeshPhongMaterial({
      color: 0xffbc2e,
      emissive: 0x382400,
      shininess: 78
    });
    this.bellyMat = new THREE.MeshPhongMaterial({
      color: 0x162235,
      emissive: 0x060b14,
      shininess: 48
    });
    this.glassMat = new THREE.MeshPhongMaterial({
      color: 0x122740,
      emissive: 0xffb34d,
      emissiveIntensity: 0.32,
      shininess: 140,
      specular: 0xd0f0ff,
      transparent: true,
      opacity: 0.92
    });
    this.metalMat = new THREE.MeshPhongMaterial({
      color: 0x8ea4bd,
      emissive: 0x101824,
      shininess: 110
    });
    this.iceMat = new THREE.MeshPhongMaterial({
      color: 0xd6f4ff,
      emissive: 0x3a94c8,
      transparent: true,
      opacity: 0.0,
      shininess: 95
    });
  };

  RescueAircraft.prototype._buildAirframe = function () {
    var g = this.root;

    // 1. Sculpted Boat-Hull Fuselage (nose along -Z)
    var mainBody = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 1.18, 9.8, 14), this.secondaryMat);
    mainBody.rotation.x = Math.PI / 2;
    mainBody.position.set(0, 0.2, -0.5);
    g.add(mainBody);

    // High-vis rescue belly hull chine
    var hull = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.05, 9.6), this.primaryMat);
    hull.position.set(0, -0.45, -0.5);
    g.add(hull);

    // Rescue stripe along fuselage flanks
    var stripe = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.34, 8.6), this.accentMat);
    stripe.position.set(0, 0.25, -0.6);
    g.add(stripe);

    // Tapered Aerodynamic Nose Cone
    var nose = new THREE.Mesh(new THREE.ConeGeometry(1.08, 3.6, 14), this.primaryMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0.05, -7.2);
    g.add(nose);

    var radarCap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), this.bellyMat);
    radarCap.position.set(0, 0.02, -8.85);
    g.add(radarCap);

    // Tapered Rear Tail Boom
    var tailBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.15, 6.2, 12), this.secondaryMat);
    tailBoom.rotation.x = Math.PI / 2;
    tailBoom.position.set(0, 0.45, 7.2);
    g.add(tailBoom);

    var tailRed = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.84, 3.0, 12), this.primaryMat);
    tailRed.rotation.x = Math.PI / 2;
    tailRed.position.set(0, 0.48, 8.6);
    g.add(tailRed);

    // 2. Greenhouse Cockpit Canopy with Warm Interior Glow
    var canopy = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 2.9), this.glassMat);
    canopy.position.set(0, 1.15, -3.5);
    g.add(canopy);

    var canopyFront = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.92, 1.35, 8), this.glassMat);
    canopyFront.rotation.x = Math.PI * 0.32;
    canopyFront.position.set(0, 0.92, -5.2);
    g.add(canopyFront);

    // Cabin side rescue windows (warm interior glow)
    var winMat = new THREE.MeshBasicMaterial({ color: 0xffd082 });
    for (var w = 0; w < 4; w++) {
      for (var side = -1; side <= 1; side += 2) {
        var win = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.65), winMat);
        win.position.set(side * 1.12, 0.52, -1.6 + w * 1.35);
        g.add(win);
      }
    }

    // 3. High Cantilevered Main Wing + Wingtip Bands + Animated Ailerons
    var wingRoot = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.36, 2.55), this.secondaryMat);
    wingRoot.position.set(0, 1.48, -0.7);
    g.add(wingRoot);

    // Bold rescue wingtip panels & leading-edge ice coat
    for (var s = -1; s <= 1; s += 2) {
      var tip = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.39, 2.58), this.primaryMat);
      tip.position.set(s * 8.25, 1.49, -0.7);
      g.add(tip);

      var band = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.40, 2.60), this.accentMat);
      band.position.set(s * 6.5, 1.49, -0.7);
      g.add(band);

      // Wingtip endplate / vertical winglet
      var winglet = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 1.9), this.primaryMat);
      winglet.position.set(s * 9.65, 1.72, -0.55);
      winglet.rotation.z = -s * 0.18;
      g.add(winglet);

      // Wing-to-fuselage brace struts
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.3, 6), this.bellyMat);
      strut.position.set(s * 2.55, 0.35, -0.7);
      strut.rotation.z = s * 0.92;
      g.add(strut);

      // Animated Aileron
      var ail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 0.62), this.accentMat);
      ail.position.set(s * 6.8, 1.46, 0.72);
      g.add(ail);
      this.ailerons.push({ mesh: ail, side: s });

      // Wing Leading-Edge Frost Layer (becomes visible when icing > 0)
      var iceStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 9.2, 8), this.iceMat);
      iceStrip.rotation.z = Math.PI * 0.5;
      iceStrip.position.set(s * 4.8, 1.48, -1.98);
      g.add(iceStrip);
    }

    // 4. Twin Wing-Mounted Turboprop Nacelles + Spinning Props + Boost Exhausts
    var propBladeMat = new THREE.MeshLambertMaterial({ color: 0x1a2230 });
    var propBlurMat = new THREE.MeshBasicMaterial({
      color: 0xcbeeff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false
    });

    for (var e = -1; e <= 1; e += 2) {
      var nac = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 3.6, 10), this.primaryMat);
      nac.rotation.x = Math.PI / 2;
      nac.position.set(e * 3.7, 1.32, -1.6);
      g.add(nac);

      var cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.7, 10), this.bellyMat);
      cowling.rotation.x = Math.PI / 2;
      cowling.position.set(e * 3.7, 1.32, -3.55);
      g.add(cowling);

      // Spinning Propeller Assembly
      var propGroup = new THREE.Group();
      propGroup.position.set(e * 3.7, 1.32, -3.95);
      var spinner = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.75, 10), this.metalMat);
      spinner.rotation.x = -Math.PI / 2;
      spinner.position.z = -0.22;
      propGroup.add(spinner);

      for (var b = 0; b < 4; b++) {
        var blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.95, 0.05), propBladeMat);
        blade.rotation.z = (b * Math.PI) / 2;
        propGroup.add(blade);
      }
      var blurDisc = new THREE.Mesh(new THREE.CircleGeometry(1.52, 20), propBlurMat);
      propGroup.add(blurDisc);

      g.add(propGroup);
      this.props.push({ group: propGroup, dir: e });

      // Thermal Boost Exhaust Flame Cone (behind nacelle)
      var flameMat = new THREE.MeshBasicMaterial({
        color: 0xff8d30,
        transparent: true,
        opacity: 0.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      var flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 3.6, 8), flameMat);
      flame.rotation.x = Math.PI / 2;
      flame.position.set(e * 3.7, 1.25, 1.85);
      g.add(flame);
      this.exhausts.push({ mesh: flame, mat: flameMat });
    }

    // 5. Twin Amphibious Ski-Pontoons / Floats under Hull
    for (var f = -1; f <= 1; f += 2) {
      var flt = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.50, 7.6, 10), this.secondaryMat);
      flt.rotation.x = Math.PI / 2;
      flt.position.set(f * 2.5, -1.92, -0.9);
      g.add(flt);

      var fltNose = new THREE.Mesh(new THREE.ConeGeometry(0.44, 2.0, 10), this.primaryMat);
      fltNose.rotation.x = -Math.PI / 2;
      fltNose.position.set(f * 2.5, -1.92, -5.7);
      g.add(fltNose);

      var fltSkid = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 7.8), this.bellyMat);
      fltSkid.position.set(f * 2.5, -2.35, -0.9);
      g.add(fltSkid);

      // Float struts connecting to fuselage
      for (var stZ = -2.2; stZ <= 0.6; stZ += 2.8) {
        var fStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), this.metalMat);
        fStrut.position.set(f * 1.65, -1.15, stZ);
        fStrut.rotation.z = f * 0.62;
        g.add(fStrut);
      }
    }

    // 6. Swept T-Tail Stabilizer + Animated Elevator & Rudder
    var vFin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.85, 2.45), this.primaryMat);
    vFin.position.set(0, 2.35, 8.8);
    vFin.rotation.x = -0.22;
    g.add(vFin);

    this.rudderMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.85), this.accentMat);
    this.rudderMesh.position.set(0, 2.3, 10.25);
    g.add(this.rudderMesh);

    var hStab = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 1.5), this.secondaryMat);
    hStab.position.set(0, 4.0, 9.2);
    g.add(hStab);

    this.elevatorMesh = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.14, 0.55), this.accentMat);
    this.elevatorMesh.position.set(0, 4.0, 10.1);
    g.add(this.elevatorMesh);
  };

  RescueAircraft.prototype._buildSearchlight = function () {
    this.beamTex = createBeamTexture();
    this.beamMat = new THREE.MeshBasicMaterial({
      map: this.beamTex,
      color: 0xffe09a,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    // Nose/belly-mounted volumetric rescue searchlight cone projecting forward-down
    var coneLen = 140;
    var coneGeom = new THREE.ConeGeometry(15, coneLen, 20, 1, true);
    coneGeom.translate(0, -coneLen * 0.5, 0);
    coneGeom.rotateX(Math.PI * 0.5 - 0.16);

    this.searchCone = new THREE.Mesh(coneGeom, this.beamMat);
    this.searchCone.position.set(0, -0.75, -8.5);
    this.root.add(this.searchCone);

    // Searchlight lens housing bulb
    var lens = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    lens.position.set(0, -0.75, -8.6);
    this.root.add(lens);

    // Subtle rim light so fuselage & vermilion livery stay vivid against arctic night
    this.heroFill = new THREE.PointLight(0x7cb8e8, 0.55, 36);
    this.heroFill.position.set(-4, 7, 5);
    this.root.add(this.heroFill);

    // Warm forward illumination on close ice/beacons
    this.searchPoolLight = new THREE.PointLight(0xffd98a, 1.25, 130);
    this.searchPoolLight.position.set(0, -10, -52);
    this.root.add(this.searchPoolLight);
  };

  RescueAircraft.prototype._buildNavLights = function () {
    // Port Red, Starboard Green, Dorsal Anti-Collision Beacon, Wingtip Strobes
    var port = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    port.position.set(-9.65, 1.55, -1.2);
    this.root.add(port);

    var stbd = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), new THREE.MeshBasicMaterial({ color: 0x32ff7e }));
    stbd.position.set(9.65, 1.55, -1.2);
    this.root.add(stbd);

    this.strobeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    var stL = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), this.strobeMat);
    stL.position.set(-9.75, 2.15, -0.6);
    this.root.add(stL);
    var stR = new THREE.Mesh(new THREE.SphereGeometry(0.38, 8, 6), this.strobeMat);
    stR.position.set(9.75, 2.15, -0.6);
    this.root.add(stR);

    this.dorsalMat = new THREE.MeshBasicMaterial({ color: 0xff3824 });
    var dorsal = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), this.dorsalMat);
    dorsal.position.set(0, 4.35, 9.2);
    this.root.add(dorsal);
  };

  RescueAircraft.prototype.setLivery = function (liveryId) {
    for (var i = 0; i < Aurora.LIVERIES.length; i++) {
      if (Aurora.LIVERIES[i].id === liveryId) {
        this.livery = Aurora.LIVERIES[i];
        break;
      }
    }
    this.primaryMat.color.setHex(this.livery.primary);
    this.secondaryMat.color.setHex(this.livery.secondary);
    this.accentMat.color.setHex(this.livery.accent);
    this.bellyMat.color.setHex(this.livery.belly);
  };

  RescueAircraft.prototype.syncFromPhysics = function (plane, simTime, refitStats, visible) {
    this.root.visible = visible !== false;
    this.root.position.copy(plane.pos);
    this.root.rotation.set(plane.pitch, -plane.heading, -plane.bank, 'YXZ');

    // Spin twin propellers
    for (var i = 0; i < this.props.length; i++) {
      this.props[i].group.rotation.z = plane.propAngle * this.props[i].dir;
    }

    // Animate control surfaces
    for (var a = 0; a < this.ailerons.length; a++) {
      this.ailerons[a].mesh.rotation.x = plane.aileron * 0.45 * this.ailerons[a].side;
    }
    this.elevatorMesh.rotation.x = -plane.elevator * 0.42;
    this.rudderMesh.rotation.y = plane.rudder * 0.42;

    // Thermal boost exhaust flames
    var boostAlpha = plane.boosting ? (0.72 + 0.25 * Math.sin(simTime * 42)) : (plane.throttle > 0.85 ? 0.18 : 0);
    for (var e = 0; e < this.exhausts.length; e++) {
      this.exhausts[e].mat.opacity = boostAlpha;
      this.exhausts[e].mesh.scale.set(1, plane.boosting ? (0.95 + 0.3 * Math.sin(simTime * 35 + e)) : 0.45, 1);
    }

    // Wing-icing frost coat
    this.iceMat.opacity = Aurora.clamp((plane.icing - 8) / 92, 0, 0.85);

    // Searchlight cone brightness scales with Long-Beam Searchlight refit
    var beamMult = refitStats ? refitStats.beamIntensityMult : 1;
    this.beamMat.opacity = Aurora.clamp(0.22 * beamMult, 0.18, 0.36);
    this.searchPoolLight.intensity = 1.1 * beamMult;

    // Anti-collision strobes & dorsal pulse
    var flash = Math.pow(Math.max(0, Math.sin(simTime * 8.5)), 10);
    this.strobeMat.opacity = 0.25 + flash * 0.75;
    var dorsalPulse = 0.45 + 0.55 * Math.sin(simTime * 6.0);
    this.dorsalMat.color.setRGB(1.0, 0.16 * dorsalPulse, 0.1 * dorsalPulse);
  };

  Aurora.RescueAircraft = RescueAircraft;
})(window);
