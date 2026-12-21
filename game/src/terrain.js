/* ============================================================================
 * AURORA RESCUE — Arctic Fjord Terrain, Frozen Lake, Icebergs & Lit Ice Runway
 * Procedural heightfield shared between 3D mesh and physics collision, plus
 * moon-reflection ice shader, floating icebergs, shore village & rescue base.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function ArcticTerrain(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.sortie = Aurora.SORTIES[0];
    this.iceUniforms = {
      uTime: { value: 0 },
      uAuroraColor: { value: new THREE.Color(0x22f2a6) },
      uStorm: { value: 0 }
    };
    this.strobeMats = [];
    this.lighthouseBeam = null;
  }

  ArcticTerrain.prototype.clear = function () {
    while (this.group.children.length) {
      this.group.remove(this.group.children[0]);
    }
    this.strobeMats = [];
    this.lighthouseBeam = null;
  };

  ArcticTerrain.prototype.fjordCenterX = function (z) {
    var s = this.sortie;
    // Straighten near takeoff (z > -280) and near runway approach (z < runway.z + 650)
    var rwZ = s.runway.z;
    var startFade = Aurora.smoothstep(60, -420, z);
    var endFade = Aurora.smoothstep(rwZ + 220, rwZ + 900, z);
    var env = startFade * endFade;
    var w1 = Math.sin(-z * s.fjordCurveFreq + s.seed * 0.13) * s.fjordCurveAmp;
    var w2 = Math.sin(-z * s.fjordCurveFreq * 2.1 + s.seed * 0.47) * (s.fjordCurveAmp * 0.28);
    return (w1 + w2) * env;
  };

  ArcticTerrain.prototype.heightAt = function (x, z) {
    var s = this.sortie;
    var cx = this.fjordCenterX(z);
    var dist = Math.abs(x - cx);
    var rw = s.runway;

    // Flatten wide frozen fjord channel & runway apron
    var channelHalf = s.fjordHalfWidth;
    if (z < rw.z + 520 && z > rw.z - 420) {
      channelHalf = Math.max(channelHalf, 330);
    }

    if (dist <= channelHalf * 0.78) return 0;

    // Smooth bank rising into dramatic alpine snow ridges
    var bankT = Aurora.smoothstep(channelHalf * 0.78, channelHalf * 1.95, dist);
    var seedOff = s.seed * 0.17;
    var n1 = Math.sin(x * 0.0046 + seedOff) * Math.cos(z * 0.0038 - seedOff);
    var n2 = Math.sin(x * 0.0115 - z * 0.0092 + seedOff * 2.1) * 0.5;
    var n3 = Math.cos(x * 0.023 + z * 0.019) * 0.22;
    var ridge = Math.abs(n1 + n2 + n3);
    var peak = (0.32 + ridge * 0.92) * s.ridgeHeight;

    // Secondary outer mountain wall so horizon looks monumental
    var outerT = Aurora.smoothstep(channelHalf * 1.7, channelHalf * 3.8, dist);
    var h = bankT * peak + outerT * (140 + Math.abs(n1) * 140);

    // Keep immediate beacon pads reasonably cleared if near edge
    for (var i = 0; i < s.beacons.length; i++) {
      var b = s.beacons[i];
      var bd = Math.hypot(x - b.x, z - b.z);
      if (bd < 45) {
        h *= Aurora.smoothstep(18, 45, bd);
      }
    }
    return Math.max(0, h);
  };

  ArcticTerrain.prototype.build = function (sortie) {
    this.clear();
    this.sortie = sortie;
    var rng = Aurora.createRng(sortie.seed * 31 + 7);

    // Align every beacon's world X safely inside the open winding fjord channel
    for (var i = 0; i < sortie.beacons.length; i++) {
      var b = sortie.beacons[i];
      var off = (b.xOffset !== undefined) ? b.xOffset : b.x;
      b.x = Math.round(this.fjordCenterX(b.z) + off);
    }

    this._buildFjordMountains(sortie);
    this._buildFrozenLakeSurface(sortie);
    this._buildIcebergs(sortie, rng);
    this._buildArcticVillages(sortie, rng);
    this._buildLitIceRunway(sortie.runway);
  };

  ArcticTerrain.prototype._buildFjordMountains = function (sortie) {
    var width = 3400;
    var len = sortie.length + 2200;
    var segX = 96;
    var segZ = 148;
    var geom = new THREE.PlaneGeometry(width, len, segX, segZ);
    geom.rotateX(-Math.PI / 2);

    var centerZ = -sortie.length * 0.5 - 260;
    var pos = geom.attributes.position;
    var colors = new Float32Array(pos.count * 3);

    var cIce = new THREE.Color(0x0a192e);
    var cRock = new THREE.Color(0x101c30);
    var cBlueSnow = new THREE.Color(0x284d78);
    var cBrightSnow = new THREE.Color(0x7fb4de);
    var tmp = new THREE.Color();

    for (var i = 0; i < pos.count; i++) {
      var wx = pos.getX(i);
      var wz = pos.getZ(i) + centerZ;
      var h = this.heightAt(wx, wz);
      pos.setY(i, h - (h < 0.2 ? 0.8 : 0));
      pos.setZ(i, wz);

      // Compute approximate slope for rock vs snow shading
      var hx = this.heightAt(wx + 24, wz);
      var hz = this.heightAt(wx, wz + 24);
      var slope = Math.hypot(hx - h, hz - h) / 24;

      if (h < 1.5) {
        tmp.copy(cIce);
      } else {
        var elevT = Aurora.smoothstep(8, sortie.ridgeHeight * 0.95, h);
        var snowMask = Aurora.clamp(1.0 - slope * 0.82 + elevT * 0.45, 0, 1);
        tmp.copy(cRock).lerp(cBlueSnow, snowMask * 0.72);
        tmp.lerp(cBrightSnow, Aurora.smoothstep(0.45, 0.92, snowMask) * (0.45 + elevT * 0.55));
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geom.computeVertexNormals();

    var mat = new THREE.MeshPhongMaterial({
      vertexColors: true,
      flatShading: true,
      shininess: 14,
      specular: 0x26486e
    });
    var mesh = new THREE.Mesh(geom, mat);
    this.group.add(mesh);
  };

  ArcticTerrain.prototype._buildFrozenLakeSurface = function (sortie) {
    var len = sortie.length + 2400;
    var geom = new THREE.PlaneGeometry(2400, len, 1, 1);
    geom.rotateX(-Math.PI / 2);

    // Specular moon-reflection + aurora sheen + subtle ice cracks shader
    var mat = new THREE.ShaderMaterial({
      uniforms: this.iceUniforms,
      vertexShader: [
        'varying vec3 vWorldPos;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorldPos = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform vec3 uAuroraColor;',
        'uniform float uStorm;',
        'varying vec3 vWorldPos;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p); vec2 f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'void main() {',
        '  vec2 uv = vWorldPos.xz * 0.012;',
        '  float iceVar = noise(uv) * 0.6 + noise(uv * 3.1) * 0.4;',
        '  float crack = smoothstep(0.47, 0.50, abs(noise(uv * 2.4 + vec2(1.7, 3.1)) - 0.5));',
        '  vec3 deepIce = vec3(0.018, 0.052, 0.125);',
        '  vec3 frostIce = vec3(0.065, 0.145, 0.265);',
        '  vec3 col = mix(deepIce, frostIce, iceVar * 0.72);',
        '  col = mix(col, vec3(0.20, 0.38, 0.56), (1.0 - crack) * 0.26);',
        // Moon reflection corridor along frozen fjord
        '  vec3 viewDir = normalize(cameraPosition - vWorldPos);',
        '  vec3 moonDir = normalize(vec3(-0.22, 0.26, -0.94));',
        '  vec3 refl = reflect(-moonDir, normalize(vec3((iceVar - 0.5) * 0.12, 1.0, (noise(uv * 5.0) - 0.5) * 0.12)));',
        '  float moonSpec = pow(max(dot(viewDir, refl), 0.0), 30.0);',
        '  col += vec3(0.55, 0.80, 1.0) * moonSpec * 0.68;',
        // Shimmering green/violet aurora reflection across the lake ice
        '  float aurWave = 0.5 + 0.5 * sin(vWorldPos.x * 0.0065 + sin(vWorldPos.z * 0.002 + uTime * 0.4) * 2.0 + uTime * 0.35);',
        '  float fresnel = pow(1.0 - max(viewDir.y, 0.0), 2.4);',
        '  col += uAuroraColor * aurWave * (0.09 + 0.18 * fresnel) * (1.0 + uStorm * 0.35);',
        // Subtle horizon fog blend
        '  float dist = length(cameraPosition - vWorldPos);',
        '  float fogF = 1.0 - exp(-pow(dist * (0.00038 + uStorm * 0.00018), 2.0));',
        '  col = mix(col, vec3(0.03, 0.07, 0.15), clamp(fogF, 0.0, 0.92));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });

    var lake = new THREE.Mesh(geom, mat);
    lake.position.set(0, 0.02, -sortie.length * 0.5 - 260);
    this.group.add(lake);
  };

  ArcticTerrain.prototype._buildIcebergs = function (sortie, rng) {
    var bergMat = new THREE.MeshPhongMaterial({ color: 0x62a8d4, emissive: 0x07182a, flatShading: true, shininess: 22 });
    var count = 34;
    for (var i = 0; i < count; i++) {
      var wz = -220 - rng() * (sortie.length - 540);
      var cx = this.fjordCenterX(wz);
      var side = rng() < 0.5 ? -1 : 1;
      var wx = cx + side * (55 + rng() * (sortie.fjordHalfWidth * 0.62));

      // Keep well clear of beacons
      var tooClose = false;
      for (var b = 0; b < sortie.beacons.length; b++) {
        if (Math.hypot(wx - sortie.beacons[b].x, wz - sortie.beacons[b].z) < 75) { tooClose = true; break; }
      }
      if (tooClose) continue;

      var sx = 10 + rng() * 18;
      var sy = 7 + rng() * 16;
      var sz = 10 + rng() * 20;
      var geom = new THREE.ConeGeometry(sx, sy, 6);
      var mesh = new THREE.Mesh(geom, bergMat);
      mesh.position.set(wx, sy * 0.42, wz);
      mesh.rotation.y = rng() * Math.PI * 2;
      mesh.scale.set(1, 1, sz / sx);
      this.group.add(mesh);
    }
  };

  ArcticTerrain.prototype._buildArcticVillages = function (sortie, rng) {
    var cabinMat = new THREE.MeshLambertMaterial({ color: 0x2a3548 });
    var roofMat = new THREE.MeshLambertMaterial({ color: 0xcbe2f5 });
    var winMat = new THREE.MeshBasicMaterial({ color: 0xffc663 });

    // Place 4 cozy glowing fjord shore clusters + 1 lighthouse
    for (var c = 0; c < 4; c++) {
      var wz = -450 - c * (sortie.length * 0.22);
      var side = c % 2 === 0 ? -1 : 1;
      var cx = this.fjordCenterX(wz);
      var baseX = cx + side * (sortie.fjordHalfWidth * 0.88);
      var gy = this.heightAt(baseX, wz);

      for (var h = 0; h < 6; h++) {
        var hx = baseX + (rng() - 0.5) * 65;
        var hz = wz + (rng() - 0.5) * 85;
        var hy = this.heightAt(hx, hz);
        var cab = new THREE.Mesh(new THREE.BoxGeometry(7, 4.5, 9), cabinMat);
        cab.position.set(hx, hy + 2.2, hz);
        cab.rotation.y = rng() * Math.PI;
        this.group.add(cab);

        var roof = new THREE.Mesh(new THREE.ConeGeometry(6.8, 3.2, 4), roofMat);
        roof.position.set(hx, hy + 6.0, hz);
        roof.rotation.y = cab.rotation.y + Math.PI * 0.25;
        this.group.add(roof);

        // Warm lit arctic cabin window glow
        var win = new THREE.Mesh(new THREE.BoxGeometry(7.3, 1.5, 3.2), winMat);
        win.position.set(hx, hy + 2.3, hz);
        win.rotation.y = cab.rotation.y;
        this.group.add(win);
      }

      // Add coastal lighthouse on village 1 with sweeping beam
      if (c === 1) {
        var lx = baseX - side * 24;
        var ly = this.heightAt(lx, wz);
        var lhTower = new THREE.Mesh(
          new THREE.CylinderGeometry(1.8, 3.2, 26, 8),
          new THREE.MeshLambertMaterial({ color: 0xe8eff8 })
        );
        lhTower.position.set(lx, ly + 13, wz);
        this.group.add(lhTower);

        var lhLamp = new THREE.Mesh(new THREE.SphereGeometry(2.2, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff0b5 }));
        lhLamp.position.set(lx, ly + 27, wz);
        this.group.add(lhLamp);

        var beamHolder = new THREE.Group();
        beamHolder.position.set(lx, ly + 27, wz);
        var beamCone = new THREE.Mesh(
          new THREE.ConeGeometry(28, 260, 12, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xffe49c,
            transparent: true,
            opacity: 0.14,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
          })
        );
        beamCone.rotation.z = Math.PI * 0.5;
        beamCone.position.x = 130;
        beamHolder.add(beamCone);
        this.group.add(beamHolder);
        this.lighthouseBeam = beamHolder;
      }
    }
  };

  ArcticTerrain.prototype._buildLitIceRunway = function (rw) {
    var g = new THREE.Group();
    g.position.set(rw.x, 0.15, rw.z);

    // Groomed ice runway deck
    var deck = new THREE.Mesh(
      new THREE.PlaneGeometry(rw.width, rw.length),
      new THREE.MeshPhongMaterial({ color: 0x182e4d, emissive: 0x050e1c, shininess: 28 })
    );
    deck.rotation.x = -Math.PI / 2;
    g.add(deck);

    // Snow shoulder borders
    var borderMat = new THREE.MeshBasicMaterial({ color: 0x9bd2f0, transparent: true, opacity: 0.5 });
    for (var s = -1; s <= 1; s += 2) {
      var line = new THREE.Mesh(new THREE.PlaneGeometry(1.6, rw.length), borderMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(s * (rw.width * 0.46), 0.08, 0);
      g.add(line);
    }

    // Centerline dashed markings & threshold piano keys
    var markMat = new THREE.MeshBasicMaterial({ color: 0xdff4ff });
    for (var d = -rw.length * 0.42; d <= rw.length * 0.42; d += 26) {
      var dash = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 13), markMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(0, 0.1, d);
      g.add(dash);
    }
    for (var k = -3; k <= 3; k++) {
      if (k === 0) continue;
      var key = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 18), markMat);
      key.rotation.x = -Math.PI / 2;
      key.position.set(k * 5.2, 0.1, rw.length * 0.44);
      g.add(key);
    }

    // Blue runway edge lanterns + green threshold beacons
    var edgeBlueMat = new THREE.MeshBasicMaterial({ color: 0x4ad8ff });
    var threshGreenMat = new THREE.MeshBasicMaterial({ color: 0x34ffad });
    var amberMat = new THREE.MeshBasicMaterial({ color: 0xffa638 });
    var bulbGeom = new THREE.SphereGeometry(1.05, 6, 6);

    for (var zOff = -rw.length * 0.48; zOff <= rw.length * 0.48; zOff += 28) {
      for (var side = -1; side <= 1; side += 2) {
        var lamp = new THREE.Mesh(bulbGeom, edgeBlueMat);
        lamp.position.set(side * (rw.width * 0.53), 1.2, zOff);
        g.add(lamp);
      }
    }

    // Threshold green bar
    for (var tx = -rw.width * 0.46; tx <= rw.width * 0.46; tx += 7.5) {
      var tl = new THREE.Mesh(new THREE.SphereGeometry(1.25, 6, 6), threshGreenMat);
      tl.position.set(tx, 1.4, rw.length * 0.5);
      g.add(tl);
    }

    // Pulsing Approach Strobe Lead-in Line (south of runway threshold)
    for (var a = 1; a <= 6; a++) {
      var sMat = new THREE.MeshBasicMaterial({ color: 0x56ffc4 });
      this.strobeMats.push({ mat: sMat, phase: a * 0.55 });
      var strobe = new THREE.Mesh(new THREE.SphereGeometry(1.6, 8, 6), sMat);
      strobe.position.set(0, 1.8, rw.length * 0.5 + a * 34);
      g.add(strobe);
    }

    // Warm Amber PAPI glide-slope lights (left of threshold)
    for (var p = 0; p < 4; p++) {
      var papi = new THREE.Mesh(new THREE.SphereGeometry(1.3, 6, 6), amberMat);
      papi.position.set(-rw.width * 0.68 - p * 3.8, 1.6, rw.length * 0.32);
      g.add(papi);
    }

    // Illuminated Arctic Rescue Hangar + Control Tower beside runway
    var hangarGroup = new THREE.Group();
    hangarGroup.position.set(rw.width * 0.5 + 36, 0, -25);

    var hangarShell = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 44, 12, 1, false, 0, Math.PI),
      new THREE.MeshLambertMaterial({ color: 0x334864 })
    );
    hangarShell.rotation.z = Math.PI * 0.5;
    hangarShell.rotation.y = Math.PI * 0.5;
    hangarShell.position.y = 0;
    hangarGroup.add(hangarShell);

    var hangarDoor = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 12, 24),
      new THREE.MeshBasicMaterial({ color: 0xffc66d })
    );
    hangarDoor.position.set(-15.5, 6, 0);
    hangarGroup.add(hangarDoor);

    // Control Tower with glowing cyan observation deck & red roof beacon
    var towerBase = new THREE.Mesh(
      new THREE.BoxGeometry(10, 26, 10),
      new THREE.MeshLambertMaterial({ color: 0x263852 })
    );
    towerBase.position.set(0, 13, 32);
    hangarGroup.add(towerBase);

    var towerCab = new THREE.Mesh(
      new THREE.BoxGeometry(13, 5.5, 13),
      new THREE.MeshBasicMaterial({ color: 0x62f5ff })
    );
    towerCab.position.set(0, 27.5, 32);
    hangarGroup.add(towerCab);

    var towerRoof = new THREE.Mesh(
      new THREE.BoxGeometry(14.5, 1.4, 14.5),
      new THREE.MeshLambertMaterial({ color: 0xd9e8f8 })
    );
    towerRoof.position.set(0, 31, 32);
    hangarGroup.add(towerRoof);

    var apronLight = new THREE.PointLight(0xffb85c, 2.2, 180);
    apronLight.position.set(-22, 16, 8);
    hangarGroup.add(apronLight);

    g.add(hangarGroup);
    this.group.add(g);
  };

  ArcticTerrain.prototype.update = function (dt, simTime, storm) {
    this.iceUniforms.uTime.value = simTime;
    this.iceUniforms.uStorm.value = storm ? Math.min(1.35, storm.tier / 3.5) : 0;
    if (storm && storm.tier >= 5) {
      this.iceUniforms.uAuroraColor.value.setHex(0xff9ce6);
    } else if (storm && storm.tier === 4) {
      this.iceUniforms.uAuroraColor.value.setHex(0xe856b8);
    } else if (storm && storm.tier >= 2) {
      this.iceUniforms.uAuroraColor.value.setHex(storm.tier === 3 ? 0xb55bff : 0x3ef2d6);
    } else {
      this.iceUniforms.uAuroraColor.value.setHex(0x22f2a6);
    }

    // Sequenced pulsing approach strobes
    for (var i = 0; i < this.strobeMats.length; i++) {
      var item = this.strobeMats[i];
      var wave = Math.pow(0.5 + 0.5 * Math.sin(simTime * 7.5 + item.phase), 4);
      item.mat.color.setRGB(0.2 + 0.8 * wave, 0.7 + 0.3 * wave, 0.5 + 0.5 * wave);
    }
    if (this.lighthouseBeam) {
      this.lighthouseBeam.rotation.y = simTime * 0.65;
    }
  };

  Aurora.ArcticTerrain = ArcticTerrain;
})(window);
