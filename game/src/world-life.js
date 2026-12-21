/* ============================================================================
 * AURORA RESCUE — Living Polar Sky: Aurora Borealis Shader, 3D Curtains,
 * Full Moon, Starfield, Shooting Stars & Geomagnetic Storm Lightning
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function WorldLife(scene) {
    this.scene = scene;
    this.skyGroup = new THREE.Group();
    this.scene.add(this.skyGroup);

    this.uniforms = {
      uTime: { value: 0 },
      uIntensity: { value: 1.25 },
      uColorShift: { value: 0.2 }
    };

    this._buildSkyDome();
    this._buildAuroraCurtains();
    this._buildShootingStars();
    this._buildLightningSystem();

    this.lightningTimer = 2.5;
    this.lightningFlash = 0;
  }

  WorldLife.prototype._buildSkyDome = function () {
    var geom = new THREE.SphereGeometry(4200, 40, 24);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uIntensity;',
        'uniform float uColorShift;',
        'varying vec3 vDir;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = clamp(d.y, 0.0, 1.0);',
        // Deep arctic indigo sky gradient with subtle horizon frost glow
        '  vec3 horizonCol = vec3(0.035, 0.085, 0.19);',
        '  vec3 midCol     = vec3(0.018, 0.038, 0.12);',
        '  vec3 zenithCol  = vec3(0.008, 0.014, 0.058);',
        '  vec3 col = mix(horizonCol, midCol, smoothstep(0.0, 0.28, h));',
        '  col = mix(col, zenithCol, smoothstep(0.22, 0.85, h));',

        // Crisp twinkling polar starfield
        '  if (d.y > 0.03) {',
        '    vec2 sp = vec2(atan(d.x, d.z) * 38.0, asin(d.y) * 64.0);',
        '    vec2 cell = floor(sp);',
        '    vec2 f = fract(sp) - 0.5;',
        '    float r = hash(cell);',
        '    if (r > 0.89) {',
        '      float dist = length(f - (vec2(hash(cell + 7.1), hash(cell + 13.7)) - 0.5) * 0.55);',
        '      float twinkle = 0.65 + 0.35 * sin(uTime * (2.0 + r * 5.0) + r * 40.0);',
        '      float star = smoothstep(0.15, 0.0, dist) * twinkle * smoothstep(0.03, 0.16, d.y);',
        '      col += mix(vec3(0.76, 0.90, 1.0), vec3(1.0, 0.94, 0.82), fract(r * 19.3)) * star * 1.25;',
        '    }',
        '  }',

        // Luminous Full Arctic Moon + icy lunar halo
        '  vec3 moonDir = normalize(vec3(-0.28, 0.24, -0.93));',
        '  float md = dot(d, moonDir);',
        '  float moonDisk = smoothstep(0.99925, 0.99955, md);',
        '  float moonHalo = pow(max(md, 0.0), 72.0) * 0.34 + pow(max(md, 0.0), 12.0) * 0.09;',
        '  col += vec3(0.95, 0.98, 1.0) * moonDisk * 1.35;',
        '  col += vec3(0.38, 0.68, 1.0) * moonHalo;',

        // Sky-dome multi-band Aurora Borealis ribbons
        '  if (d.y > 0.04) {',
        '    vec2 p = d.xz / (d.y + 0.26);',
        '    float wave1 = sin(p.x * 1.8 + uTime * 0.28 + noise(p * 1.4 + uTime * 0.08) * 2.4);',
        '    float band1 = exp(-pow(abs(p.y + 1.22 + wave1 * 0.42) * 2.6, 1.6));',
        '    float rays1 = 0.45 + 0.55 * sin(p.x * 20.0 + uTime * 1.4 + noise(p * 4.5) * 4.0);',
        '    float wave2 = cos(p.x * 1.3 - uTime * 0.22 + noise(p * 1.8 - uTime * 0.06) * 2.8);',
        '    float band2 = exp(-pow(abs(p.y + 0.42 + wave2 * 0.5) * 2.5, 1.5));',
        '    float rays2 = 0.45 + 0.55 * sin(p.x * 16.0 - uTime * 1.1 + noise(p * 3.8) * 3.5);',
        '    float altMask = smoothstep(0.05, 0.24, d.y) * smoothstep(0.92, 0.35, d.y);',
        '    vec3 emerald = vec3(0.05, 0.92, 0.54);',
        '    vec3 cyan    = vec3(0.08, 0.78, 0.96);',
        '    vec3 violet  = vec3(0.64, 0.22, 0.96);',
        '    vec3 magenta = vec3(0.90, 0.22, 0.78);',
        '    vec3 crownGold = vec3(1.0, 0.42, 0.58);',
        '    vec3 vortexWhite = vec3(1.0, 0.86, 0.98);',
        '    float crown = clamp(uColorShift - 1.0, 0.0, 1.0);',
        '    float vortex = clamp((uColorShift - 1.40) / 0.48, 0.0, 1.0);',
        '    vec3 aur1 = mix(mix(emerald, cyan, smoothstep(0.18, 0.48, d.y)), magenta, crown * 0.48);',
        '    aur1 = mix(aur1, vortexWhite, vortex * 0.42);',
        '    vec3 aur2 = mix(mix(cyan, violet, clamp(0.52 + uColorShift * 0.38, 0.0, 1.0)), mix(magenta, crownGold, crown * 0.65), smoothstep(0.26, 0.60, d.y) * clamp(0.45 + uColorShift * 0.55, 0.0, 1.0));',
        '    aur2 = mix(aur2, mix(magenta, vortexWhite, 0.55), vortex * 0.62);',
        '    col += (aur1 * band1 * rays1 * 0.62 + aur2 * band2 * rays2 * 0.55) * altMask * uIntensity;',
        // Faint rose-amber polar dawn edge glow along low northern horizon during Tier-5 Polar Vortex finale
        '    float dawnBand = exp(-pow(h * 7.5, 1.8)) * smoothstep(-0.2, -0.85, d.z) * vortex;',
        '    col += vec3(0.88, 0.38, 0.52) * dawnBand * 0.42;',
        '  }',

        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });

    this.skyDome = new THREE.Mesh(geom, mat);
    this.skyGroup.add(this.skyDome);
  };

  WorldLife.prototype._buildAuroraCurtains = function () {
    // 4 sweeping 3D volumetric aurora ribbon curtains arcing overhead
    this.curtainGroup = new THREE.Group();
    this.skyGroup.add(this.curtainGroup);

    var curtainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: this.uniforms,
      vertexShader: [
        'uniform float uTime;',
        'attribute float aPhase;',
        'varying vec2 vUv;',
        'varying float vPhase;',
        'void main() {',
        '  vUv = uv;',
        '  vPhase = aPhase;',
        '  vec3 pos = position;',
        '  float sway = sin(uv.x * 11.0 + uTime * 0.65 + aPhase) * 38.0 + cos(uv.x * 5.0 - uTime * 0.4 + aPhase) * 26.0;',
        '  pos.z += sway * (0.35 + uv.y * 0.65);',
        '  pos.y += sin(uv.x * 7.0 + uTime * 0.45 + aPhase) * 18.0;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uIntensity;',
        'uniform float uColorShift;',
        'varying vec2 vUv;',
        'varying float vPhase;',
        'void main() {',
        // Sharp luminous bottom edge fading gracefully upward into violet/magenta
        '  float vert = smoothstep(0.0, 0.18, vUv.y) * pow(1.0 - vUv.y, 1.35);',
        '  float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);',
        '  float rays = 0.42 + 0.58 * pow(0.5 + 0.5 * sin(vUv.x * 46.0 + uTime * 1.6 + vPhase * 2.0 + sin(vUv.x * 14.0 - uTime * 0.8) * 1.8), 1.6);',
        '  float fine = 0.72 + 0.28 * sin(vUv.x * 110.0 - uTime * 2.5);',
        '  float crown = clamp(uColorShift - 1.0, 0.0, 1.0);',
        '  float vortex = clamp((uColorShift - 1.40) / 0.48, 0.0, 1.0);',
        '  vec3 botCol = mix(mix(vec3(0.06, 0.96, 0.54), vec3(0.14, 0.88, 0.96), clamp(uColorShift * 0.35, 0.0, 1.0)), vec3(0.96, 0.34, 0.68), crown * 0.55);',
        '  botCol = mix(botCol, vec3(1.0, 0.86, 0.98), vortex * 0.48);',
        '  vec3 midCol = mix(vec3(0.12, 0.76, 0.96), vec3(0.62, 0.26, 0.98), clamp(0.38 + uColorShift * 0.55, 0.0, 1.0));',
        '  midCol = mix(midCol, vec3(0.98, 0.48, 0.88), vortex * 0.60);',
        '  vec3 topCol = mix(vec3(0.56, 0.20, 0.96), mix(vec3(0.96, 0.24, 0.78), vec3(1.0, 0.56, 0.42), crown * 0.65), clamp(0.45 + uColorShift * 0.55, 0.0, 1.0));',
        '  topCol = mix(topCol, vec3(1.0, 0.92, 0.98), vortex * 0.55);',
        '  vec3 col = mix(botCol, midCol, smoothstep(0.12, 0.52, vUv.y));',
        '  col = mix(col, topCol, smoothstep(0.45, 0.92, vUv.y));',
        '  float alpha = vert * edgeFade * rays * fine * 0.36 * uIntensity;',
        '  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.72));',
        '}'
      ].join('\n')
    });

    var specs = [
      { radius: 1650, height: 460, yBase: 380, arcStart: -2.5, arcEnd: -0.65, phase: 0.2 },
      { radius: 2150, height: 540, yBase: 460, arcStart: -2.85, arcEnd: -0.35, phase: 2.1 },
      { radius: 1320, height: 390, yBase: 320, arcStart: -2.15, arcEnd: -0.95, phase: 4.0 },
      { radius: 2550, height: 600, yBase: 510, arcStart: 0.35,  arcEnd: 2.75,  phase: 5.4 }
    ];

    for (var s = 0; s < specs.length; s++) {
      var sp = specs[s];
      var segX = 72, segY = 8;
      var geom = new THREE.PlaneGeometry(1, sp.height, segX, segY);
      var pos = geom.attributes.position;
      var phases = new Float32Array(pos.count);

      for (var i = 0; i < pos.count; i++) {
        var u = pos.getX(i) + 0.5; // 0..1
        var v = pos.getY(i) + sp.height * 0.5; // 0..height
        var ang = Aurora.lerp(sp.arcStart, sp.arcEnd, u);
        var bend = Math.sin(u * Math.PI * 2.5 + sp.phase) * 180;
        var r = sp.radius + bend;
        pos.setXYZ(i, Math.cos(ang) * r, sp.yBase + v, Math.sin(ang) * r);
        phases[i] = sp.phase;
      }
      geom.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
      var mesh = new THREE.Mesh(geom, curtainMat);
      this.curtainGroup.add(mesh);
    }
  };

  WorldLife.prototype._buildShootingStars = function () {
    this.meteors = [];
    for (var i = 0; i < 3; i++) {
      var geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      var mat = new THREE.LineBasicMaterial({
        color: 0xd8f8ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending
      });
      var line = new THREE.Line(geom, mat);
      this.skyGroup.add(line);
      this.meteors.push({
        line: line,
        mat: mat,
        active: false,
        timer: 2.5 + i * 4.5,
        life: 0,
        dur: 0.85,
        start: new THREE.Vector3(),
        dir: new THREE.Vector3()
      });
    }
  };

  WorldLife.prototype._buildLightningSystem = function () {
    this.boltGroup = new THREE.Group();
    this.scene.add(this.boltGroup);

    this.boltMat = new THREE.LineBasicMaterial({
      color: 0xe6f8ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending
    });
    this.boltGlowMat = new THREE.MeshBasicMaterial({
      color: 0x9ce2ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.boltLines = new THREE.LineSegments(new THREE.BufferGeometry(), this.boltMat);
    this.boltGroup.add(this.boltLines);

    // Thick core ribbon segments so lightning pops strongly in 1280x720 screenshots
    this.boltCoreMeshes = [];
    for (var i = 0; i < 14; i++) {
      var seg = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 1, 5), this.boltGlowMat);
      seg.visible = false;
      this.boltGroup.add(seg);
      this.boltCoreMeshes.push(seg);
    }

    this.boltLight = new THREE.PointLight(0xb5e6ff, 0, 1400);
    this.scene.add(this.boltLight);
  };

  WorldLife.prototype.triggerLightningAt = function (anchorX, anchorZ, seed) {
    var rng = Aurora.createRng(seed || Math.floor(Math.random() * 99999) + 1);
    var top = new THREE.Vector3(anchorX + (rng() - 0.5) * 80, 440, anchorZ);
    var bot = new THREE.Vector3(anchorX, 25, anchorZ);

    var pts = [top];
    var steps = 12;
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var p = new THREE.Vector3().lerpVectors(top, bot, t);
      p.x += (rng() - 0.5) * 48;
      p.z += (rng() - 0.5) * 24;
      pts.push(p);
    }
    pts.push(bot);

    // Build main bolt + 3 jagged forks
    var segCoords = [];
    for (var j = 0; j < pts.length - 1; j++) {
      segCoords.push(pts[j].x, pts[j].y, pts[j].z, pts[j + 1].x, pts[j + 1].y, pts[j + 1].z);

      if (j < this.boltCoreMeshes.length) {
        var mesh = this.boltCoreMeshes[j];
        var a = pts[j], b = pts[j + 1];
        var mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
        var dir = new THREE.Vector3().subVectors(b, a);
        var len = dir.length();
        mesh.position.copy(mid);
        mesh.scale.set(1.25 - j * 0.05, len, 1.25 - j * 0.05);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        mesh.visible = true;
      }

      // Fork branches
      if (j === 3 || j === 6 || j === 8) {
        var fStart = pts[j].clone();
        var side = (j % 2 === 0 ? 1 : -1);
        for (var f = 0; f < 3; f++) {
          var fNext = fStart.clone().add(new THREE.Vector3(side * (24 + rng() * 26), -(34 + rng() * 22), (rng() - 0.5) * 18));
          segCoords.push(fStart.x, fStart.y, fStart.z, fNext.x, fNext.y, fNext.z);
          fStart = fNext;
        }
      }
    }

    this.boltLines.geometry.dispose();
    var geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(segCoords, 3));
    this.boltLines.geometry = geom;

    this.boltLight.position.set(anchorX, 240, anchorZ);
    this.lightningFlash = 1.0;
    this.boltMat.opacity = 1.0;
    this.boltGlowMat.opacity = 0.92;
  };

  WorldLife.prototype.update = function (dt, simTime, cameraPos, storm) {
    // Keep sky dome & distant aurora curtains anchored to camera XZ so they never clip
    if (cameraPos) {
      this.skyGroup.position.set(cameraPos.x, 0, cameraPos.z);
    }

    var st = storm || Aurora.STORMS[0];
    this.uniforms.uTime.value = simTime;
    this.uniforms.uIntensity.value = Aurora.lerp(this.uniforms.uIntensity.value, st.auroraIntensity, Math.min(1, dt * 2.5));
    this.uniforms.uColorShift.value = Aurora.lerp(this.uniforms.uColorShift.value, st.auroraColorShift, Math.min(1, dt * 2.5));

    // Shooting stars
    for (var i = 0; i < this.meteors.length; i++) {
      var m = this.meteors[i];
      if (!m.active) {
        m.timer -= dt;
        if (m.timer <= 0) {
          m.active = true;
          m.life = 0;
          var ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
          m.start.set(Math.cos(ang) * 1900, 620 + Math.random() * 480, Math.sin(ang) * 1900);
          m.dir.set((Math.random() - 0.5) * 520, -240 - Math.random() * 140, (Math.random() - 0.5) * 260);
        }
      } else {
        m.life += dt;
        var t = m.life / m.dur;
        if (t >= 1) {
          m.active = false;
          m.mat.opacity = 0;
          m.timer = 4.5 + Math.random() * 7.5;
        } else {
          var head = m.start.clone().addScaledVector(m.dir, t);
          var tail = m.start.clone().addScaledVector(m.dir, Math.max(0, t - 0.22));
          var attr = m.line.geometry.attributes.position;
          attr.setXYZ(0, tail.x, tail.y, tail.z);
          attr.setXYZ(1, head.x, head.y, head.z);
          attr.needsUpdate = true;
          m.mat.opacity = Math.sin(t * Math.PI) * 0.9;
        }
      }
    }

    // Dynamic storm lightning decay & sporadic strikes
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
      this.boltMat.opacity = this.lightningFlash;
      this.boltGlowMat.opacity = this.lightningFlash * 0.9;
      this.boltLight.intensity = this.lightningFlash * 4.5;
      if (this.lightningFlash <= 0.01) {
        for (var k = 0; k < this.boltCoreMeshes.length; k++) this.boltCoreMeshes[k].visible = false;
      }
    } else if (st.lightningRate > 0 && cameraPos) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = (2.8 + Math.random() * 5.2) / Math.max(0.15, st.lightningRate * 3.5);
        this.triggerLightningAt(
          cameraPos.x + (Math.random() - 0.5) * 520,
          cameraPos.z - 520 - Math.random() * 580
        );
      }
    }
  };

  Aurora.WorldLife = WorldLife;
})(window);
