/* ============================================================================
 * AURORA RESCUE — 2D Avionics HUD & Backlit Cockpit IFR Instrument Panel
 * Renders chase-view flight tapes, heading compass, 3D projected beacon &
 * runway reticles, tactical fjord minimap + vertical profile, feat toasts,
 * and full frosted-canopy cockpit dials & warning annunciators.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function HudRenderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280;
    this.h = 720;
    this.dpr = 1;
    this._proj = new THREE.Vector3();
    this.resize(window.innerWidth, window.innerHeight);
  }

  HudRenderer.prototype.resize = function (w, h) {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = Math.max(320, w);
    this.h = Math.max(240, h);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
  };

  HudRenderer.prototype.clear = function () {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.clearRect(0, 0, this.w, this.h);
  };

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  HudRenderer.prototype.render = function (state) {
    var ctx = this.ctx;
    this.clear();
    if (!state || (state.mode !== 'flying' && state.mode !== 'paused')) return;

    var w = this.w, h = this.h;
    var plane = state.plane;
    var sortie = state.sortie;
    var storm = state.storm;
    var isCockpit = state.cameraMode === 'cockpit';

    // Subtle lightning glare flash across HUD when storm lightning strikes
    if (state.lightningFlash > 0.02) {
      ctx.fillStyle = 'rgba(185, 225, 255, ' + (state.lightningFlash * 0.22).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
    }

    // 1. 3D-to-2D Projected Waypoint / Runway Reticle
    this._drawTargetReticle(ctx, state);

    // 2. Center Artificial Horizon & Pitch Ladder (subtle in chase, crisp IFR in cockpit)
    this._drawArtificialHorizon(ctx, plane, isCockpit);

    // 3. Cockpit Canopy Struts, Frost Vignette & Backlit Instrument Glareshield
    if (isCockpit) {
      this._drawCockpitFrame(ctx, state);
      this._drawCockpitPanel(ctx, state);
    }

    // 4. Top-Center Heading Compass Tape with Beacon & Runway Bugs
    this._drawCompassTape(ctx, state);

    // 5. Top-Left Mission Telemetry (Sortie, Beacons, Storm, Score)
    this._drawMissionCard(ctx, state);

    // 6. Top-Right Ghost Rival Split Delta & Active Refits
    this._drawRivalCard(ctx, state);

    // 7. Side Flight Tapes (Airspeed/Fuel/Ice Left, Altitude/VSI/Gust Right) & Rescue Systems Panel
    if (!isCockpit) {
      this._drawLeftTapes(ctx, plane, storm);
      this._drawRightTapes(ctx, plane, storm);
      this._drawRescueSystemsCard(ctx, state);
      this._drawMinimap(ctx, state);
      this._drawControlsHint(ctx, state);
    } else {
      // Compact top-flank IFR warnings, forecast & sonar readout in cockpit mode
      this._drawCockpitSideReadouts(ctx, state);
    }

    // 8. Live Center Alerts (Stall, Icing, Runway Approach, Beacon Rescued Banner)
    this._drawBannersAndToasts(ctx, state);
  };

  HudRenderer.prototype._project = function (worldPos, camera) {
    this._proj.copy(worldPos).project(camera);
    var inFront = this._proj.z < 1.0;
    return {
      x: (this._proj.x * 0.5 + 0.5) * this.w,
      y: (-this._proj.y * 0.5 + 0.5) * this.h,
      inFront: inFront
    };
  };

  HudRenderer.prototype._drawTargetReticle = function (ctx, state) {
    var active = state.beacons.getActiveBeacon();
    var targetPos, label, sublabel, color;
    if (active) {
      targetPos = active.pos;
      var triTag = active.triage ? (' [' + active.triage.shortTag + ']') : '';
      label = 'BEACON ' + (active.index + 1) + ' · ' + active.def.name.toUpperCase() + triTag;
      color = (active.triage && active.triage.id === 'CRITICAL') ? '#ff6a54' : '#ff9838';
    } else {
      var rw = state.sortie.runway;
      targetPos = new THREE.Vector3(rw.x, 12, rw.z + rw.length * 0.35);
      label = 'ICE RUNWAY · ' + rw.name.toUpperCase();
      color = '#35f5aa';
    }

    var dist = state.plane.pos.distanceTo(targetPos);
    var altDelta = Math.round(targetPos.y - state.plane.pos.y);
    sublabel = Math.round(dist) + ' m  |  ALT ' + (altDelta >= 0 ? '+' : '') + altDelta + ' m';

    var p = this._project(targetPos, state.camera);
    var pad = 54;
    var sx = p.x, sy = p.y;
    var offscreen = !p.inFront || sx < pad || sx > this.w - pad || sy < pad || sy > this.h - pad;

    if (offscreen) {
      if (!p.inFront) {
        sx = this.w - sx;
        sy = this.h - sy;
      }
      var cx = this.w * 0.5, cy = this.h * 0.48;
      var ang = Math.atan2(sy - cy, sx - cx);
      sx = Aurora.clamp(cx + Math.cos(ang) * (this.w * 0.43), pad, this.w - pad);
      sy = Aurora.clamp(cy + Math.sin(ang) * (this.h * 0.38), pad + 32, this.h - pad - 40);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-9, -8);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(dist) + 'm', sx, sy + 22);
      ctx.restore();
      return;
    }

    // On-screen glowing tactical diamond + corner brackets
    var r = Aurora.clamp(38 - dist * 0.015, 16, 36);
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;

    ctx.beginPath();
    ctx.moveTo(sx, sy - r);
    ctx.lineTo(sx + r, sy);
    ctx.lineTo(sx, sy + r);
    ctx.lineTo(sx - r, sy);
    ctx.closePath();
    ctx.stroke();

    // Label pill right above diamond
    ctx.shadowBlur = 0;
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    var tw = Math.max(ctx.measureText(label).width, ctx.measureText(sublabel).width) + 18;
    var bx = sx - tw * 0.5;
    var by = sy - r - 38;
    roundRect(ctx, bx, by, tw, 30, 5);
    ctx.fillStyle = 'rgba(5, 12, 26, 0.74)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(label, sx, by + 12);
    ctx.fillStyle = '#e6f6ff';
    ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(sublabel, sx, by + 24);
    ctx.restore();
  };

  HudRenderer.prototype._drawArtificialHorizon = function (ctx, plane, isCockpit) {
    var cx = this.w * 0.5;
    var cy = isCockpit ? this.h * 0.42 : this.h * 0.44;
    var pxPerRad = 260;

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - 150, cy - 115, 300, 220);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-plane.bank);
    var pitchY = plane.pitch * pxPerRad;

    ctx.strokeStyle = isCockpit ? 'rgba(72, 255, 198, 0.72)' : 'rgba(92, 245, 206, 0.42)';
    ctx.fillStyle = isCockpit ? 'rgba(72, 255, 198, 0.85)' : 'rgba(92, 245, 206, 0.6)';
    ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.lineWidth = 1.4;

    // Horizon line
    ctx.beginPath();
    ctx.moveTo(-115, pitchY); ctx.lineTo(-28, pitchY);
    ctx.moveTo(28, pitchY); ctx.lineTo(115, pitchY);
    ctx.stroke();

    // Pitch rungs at +/-10 deg, +/-20 deg
    var degs = [-20, -10, 10, 20];
    for (var i = 0; i < degs.length; i++) {
      var d = degs[i];
      var y = pitchY - (d * Math.PI / 180) * pxPerRad;
      ctx.setLineDash(d < 0 ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(-58, y); ctx.lineTo(-22, y);
      ctx.moveTo(22, y); ctx.lineTo(58, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'right';
      ctx.fillText((d > 0 ? '+' : '') + d, -64, y + 3);
      ctx.textAlign = 'left';
      ctx.fillText((d > 0 ? '+' : '') + d, 64, y + 3);
    }
    ctx.restore();

    // Fixed aircraft boresight reticle
    ctx.save();
    ctx.strokeStyle = '#52ffd0';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 8, cy); ctx.lineTo(cx - 8, cy + 6);
    ctx.moveTo(cx + 24, cy); ctx.lineTo(cx + 8, cy); ctx.lineTo(cx + 8, cy + 6);
    ctx.stroke();
    ctx.fillStyle = '#ff9d3b';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  HudRenderer.prototype._drawCompassTape = function (ctx, state) {
    var w = this.w;
    var tw = 340, th = 34;
    var x0 = w * 0.5 - tw * 0.5, y0 = 14;
    var hdgDeg = ((state.plane.heading * 180 / Math.PI) % 360 + 360) % 360;

    ctx.save();
    roundRect(ctx, x0, y0, tw, th, 7);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(92, 232, 210, 0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(x0 + 6, y0 + 2, tw - 12, th - 4);
    ctx.clip();

    var pxPerDeg = 3.2;
    var cx = w * 0.5;
    var labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    var baseTick = Math.floor(hdgDeg / 15) * 15;
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';

    for (var d = baseTick - 60; d <= baseTick + 60; d += 15) {
      var norm = ((d % 360) + 360) % 360;
      var diff = d - hdgDeg;
      var tx = cx + diff * pxPerDeg;
      ctx.strokeStyle = 'rgba(148, 224, 240, 0.55)';
      ctx.beginPath();
      ctx.moveTo(tx, y0 + 24);
      ctx.lineTo(tx, y0 + 31);
      ctx.stroke();
      ctx.fillStyle = labels[norm] ? '#58ffd0' : '#a9cde0';
      ctx.fillText(labels[norm] || String(norm).padStart(3, '0'), tx, y0 + 18);
    }

    // Active beacon or runway bearing bug on compass
    var active = state.beacons.getActiveBeacon();
    var tPos = active ? active.pos : new THREE.Vector3(state.sortie.runway.x, 0, state.sortie.runway.z);
    var brg = Math.atan2(tPos.x - state.plane.pos.x, -(tPos.z - state.plane.pos.z));
    var brgDiff = Aurora.wrapAngle(brg - state.plane.heading) * 180 / Math.PI;
    var bx = Aurora.clamp(cx + brgDiff * pxPerDeg, x0 + 14, x0 + tw - 14);
    ctx.fillStyle = active ? '#ff9330' : '#35f5aa';
    ctx.beginPath();
    ctx.moveTo(bx, y0 + 29);
    ctx.lineTo(bx - 6, y0 + 21);
    ctx.lineTo(bx + 6, y0 + 21);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Digital heading box below tape
    ctx.save();
    roundRect(ctx, w * 0.5 - 28, y0 + th - 2, 56, 18, 4);
    ctx.fillStyle = 'rgba(8, 20, 40, 0.9)';
    ctx.fill();
    ctx.strokeStyle = '#52ffd0';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e8fbff';
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(hdgDeg) % 360).padStart(3, '0') + '°', w * 0.5, y0 + th + 11);
    ctx.restore();
  };

  HudRenderer.prototype._drawMissionCard = function (ctx, state) {
    var x = 18, y = 14, w = 290, h = 84;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.74)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 232, 200, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#58ffd0';
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(state.sortie.code + ' · ' + state.sortie.name.toUpperCase(), x + 12, y + 18);

    // Storm badge pill
    var st = state.storm;
    var stormCol = st.tier === 0 ? '#55e8c8' : st.tier === 1 ? '#64d8ff' : st.tier === 2 ? '#ffb84d' : st.tier === 3 ? '#df78ff' : st.tier === 4 ? '#ff64b8' : '#ffb8f8';
    ctx.fillStyle = stormCol;
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(st.badge, x + 12, y + 34);

    // Beacon progress pips
    var rescued = state.beacons.getRescuedCount();
    ctx.fillStyle = '#d4ecff';
    ctx.font = '700 12px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('BEACONS ' + rescued + '/4', x + 12, y + 56);

    for (var i = 0; i < 4; i++) {
      var b = state.beacons.beacons[i];
      var px = x + 118 + i * 24;
      var py = y + 51;
      ctx.beginPath();
      ctx.arc(px, py, 6.5, 0, Math.PI * 2);
      if (b && b.rescued) {
        ctx.fillStyle = '#2ef5a8';
        ctx.fill();
      } else {
        ctx.fillStyle = (b === state.beacons.getActiveBeacon()) ? '#ff8f30' : 'rgba(255,143,48,0.28)';
        ctx.fill();
        ctx.strokeStyle = '#ff9d42';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // Score & survivors
    ctx.fillStyle = '#ffd977';
    ctx.font = '700 11px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('SCORE ' + Math.round(state.score).toLocaleString(), x + 12, y + 74);
    ctx.fillStyle = '#9ec4df';
    ctx.fillText('TIME ' + Aurora.formatTime(state.sortieTime), x + 150, y + 74);
    ctx.restore();
  };

  HudRenderer.prototype._drawRivalCard = function (ctx, state) {
    var w = 266, h = 76;
    var x = this.w - w - 18, y = 14;
    var delta = state.rivalDelta;
    var ahead = delta <= 0;
    var deltaStr = (ahead ? '' : '+') + delta.toFixed(1) + 's';

    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.74)';
    ctx.fill();
    ctx.strokeStyle = ahead ? 'rgba(46, 245, 168, 0.5)' : 'rgba(255, 152, 64, 0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = state.rival.tier.hex;
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('GHOST RIVAL · ' + state.rival.tier.name.toUpperCase(), x + 12, y + 18);

    ctx.fillStyle = ahead ? '#38ffba' : '#ff9f45';
    ctx.font = '800 22px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(deltaStr, x + 12, y + 46);

    ctx.fillStyle = '#a8cce4';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(ahead ? 'AHEAD OF PACE' : 'BEHIND PACE', x + 108, y + 42);

    // Owned refits & feats summary line
    var refCount = state.ownedRefits ? state.ownedRefits.length : 0;
    ctx.fillStyle = '#8cb6d6';
    ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('REFITS: ' + refCount + '/' + Aurora.REFITS.length + '   FEATS: ' + state.feats.getUnlockedCount() + '/' + Aurora.FEATS.length, x + 12, y + 66);
    ctx.restore();
  };

  HudRenderer.prototype._drawLeftTapes = function (ctx, plane, storm) {
    var x = 18, y = 112, w = 136, h = 232;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 224, 210, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    var kts = Math.round(plane.speed * 1.94384);
    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('AIRSPEED', x + 12, y + 18);
    ctx.fillStyle = plane.stallWarning ? '#ff5c5c' : '#eefaff';
    ctx.font = '800 22px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(kts + ' KT', x + 12, y + 41);

    // Throttle gauge
    this._drawBar(ctx, x + 12, y + 57, w - 24, 11, plane.throttle, plane.boosting ? '#ff9d3b' : '#3bf0b8',
      'THR ' + Math.round(plane.throttle * 100) + '%' + (plane.boosting ? ' BOOST' : ''));

    // Fuel gauge
    var fuelPct = Aurora.clamp(plane.fuel / Math.max(1, plane.maxFuel), 0, 1);
    this._drawBar(ctx, x + 12, y + 101, w - 24, 11, fuelPct, fuelPct < 0.22 ? '#ff5e4d' : '#ffd24d',
      'FUEL ' + Math.round(fuelPct * 100) + '%');

    // Wing Icing gauge
    var icePct = Aurora.clamp(plane.icing / 100, 0, 1);
    var iceCol = icePct > 0.55 ? '#ff6454' : icePct > 0.28 ? '#6fe0ff' : '#3ac8ff';
    this._drawBar(ctx, x + 12, y + 145, w - 24, 11, icePct, iceCol,
      'WING ICE ' + Math.round(plane.icing) + '%');

    // Boost / Thermal De-ice reserve
    this._drawBar(ctx, x + 12, y + 189, w - 24, 10, plane.boostEnergy, '#ff8d3b',
      'THERMAL BOOST');

    ctx.restore();
  };

  HudRenderer.prototype._drawBar = function (ctx, x, y, w, h, frac, color, label) {
    ctx.fillStyle = '#a8cce4';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(label, x, y - 4);
    roundRect(ctx, x, y + 2, w, h, 3);
    ctx.fillStyle = 'rgba(20, 38, 66, 0.85)';
    ctx.fill();
    if (frac > 0.01) {
      roundRect(ctx, x, y + 2, Math.max(4, w * Aurora.clamp(frac, 0, 1)), h, 3);
      ctx.fillStyle = color;
      ctx.fill();
    }
  };

  HudRenderer.prototype._drawRightTapes = function (ctx, plane, storm) {
    var w = 136, h = 190;
    var x = this.w - w - 18, y = 175;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.68)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 224, 210, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('ALTITUDE', x + 12, y + 20);
    ctx.fillStyle = '#eefaff';
    ctx.font = '800 24px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(Math.round(plane.pos.y) + ' M', x + 12, y + 45);

    ctx.fillStyle = '#9ec6e0';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('AGL ' + Math.round(plane.agl) + ' m', x + 12, y + 66);

    var vsiStr = (plane.vsi >= 0 ? '+' : '') + plane.vsi.toFixed(1) + ' m/s';
    ctx.fillStyle = plane.vsi < -8 ? '#ff8b4d' : '#58ffd0';
    ctx.fillText('VSI ' + vsiStr, x + 12, y + 84);

    // Solar wind gust indicator
    ctx.fillStyle = '#7bd9f5';
    ctx.fillText('SOLAR GUST', x + 12, y + 114);
    var gx = plane.gustVec.x;
    var gMag = Math.abs(gx);
    ctx.fillStyle = gMag > 6 ? '#df86ff' : '#a8d8f0';
    ctx.font = '700 12px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText((gx >= 0 ? 'E ' : 'W ') + gMag.toFixed(1) + ' m/s', x + 12, y + 132);

    // Animated wind vector arrow
    var ax = x + w * 0.5, ay = y + 158;
    var arrowLen = Aurora.clamp(gx * 3.8, -42, 42);
    ctx.strokeStyle = gMag > 6 ? '#df86ff' : '#58e8ff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(ax - arrowLen * 0.5, ay);
    ctx.lineTo(ax + arrowLen * 0.5, ay);
    ctx.stroke();
    var dir = arrowLen >= 0 ? 1 : -1;
    if (Math.abs(arrowLen) > 4) {
      ctx.beginPath();
      ctx.moveTo(ax + arrowLen * 0.5, ay);
      ctx.lineTo(ax + arrowLen * 0.5 - dir * 7, ay - 5);
      ctx.lineTo(ax + arrowLen * 0.5 - dir * 7, ay + 5);
      ctx.closePath();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fill();
    }
    ctx.restore();
  };

  HudRenderer.prototype._drawMinimap = function (ctx, state) {
    var mw = 216, mh = 186;
    var x = this.w - mw - 18, y = this.h - mh - 16;
    var sortie = state.sortie;
    var totalZ = sortie.length + 320;

    ctx.save();
    roundRect(ctx, x, y, mw, mh, 9);
    ctx.fillStyle = 'rgba(5, 13, 28, 0.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 232, 200, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Title bar
    ctx.fillStyle = '#58ffd0';
    ctx.font = '700 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('FJORD RADAR & PROFILE', x + 10, y + 15);

    // Top-down map viewport (left 136px)
    var mapX = x + 10, mapY = y + 22, mapW = 132, mapH = 114;
    ctx.fillStyle = 'rgba(10, 26, 52, 0.85)';
    ctx.fillRect(mapX, mapY, mapW, mapH);

    function toMap(wx, wz) {
      var nx = Aurora.clamp((wx + 520) / 1040, 0, 1);
      var nz = Aurora.clamp((160 - wz) / totalZ, 0, 1);
      return { x: mapX + nx * mapW, y: mapY + mapH - nz * mapH };
    }

    // Fjord centerline ribbon
    ctx.strokeStyle = 'rgba(92, 198, 255, 0.4)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    for (var i = 0; i <= 24; i++) {
      var wz = -i * (totalZ / 24);
      var cx = state.terrain.fjordCenterX(wz);
      var pt = toMap(cx, wz);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Ice Runway bar
    var rwPt = toMap(sortie.runway.x, sortie.runway.z);
    ctx.strokeStyle = '#38ffba';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(rwPt.x, rwPt.y - 6);
    ctx.lineTo(rwPt.x, rwPt.y + 6);
    ctx.stroke();

    // 4 Beacons on minimap
    for (var b = 0; b < state.beacons.beacons.length; b++) {
      var bc = state.beacons.beacons[b];
      var bp = toMap(bc.pos.x, bc.pos.z);
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = bc.rescued ? '#2ef5a8' : '#ff9230';
      ctx.fill();
    }

    // Icebreaker ship marker on minimap (cyan diamond)
    if (state.rescue && state.rescue.ship && state.rescue.ship.visible) {
      var sp = toMap(state.rescue.ship.pos.x, state.rescue.ship.pos.z);
      ctx.fillStyle = '#3ef2d6';
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y - 4.5);
      ctx.lineTo(sp.x + 4, sp.y);
      ctx.lineTo(sp.x, sp.y + 4.5);
      ctx.lineTo(sp.x - 4, sp.y);
      ctx.closePath();
      ctx.fill();
    }

    // Ghost Rival dot
    var rp = toMap(state.rival.pos.x, state.rival.pos.z);
    ctx.beginPath();
    ctx.arc(rp.x, rp.y, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = state.rival.tier.hex;
    ctx.fill();

    // Player chevron
    var pp = toMap(state.plane.pos.x, state.plane.pos.z);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(state.plane.heading);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Right-side Vertical Course Profile (alt vs progress)
    var profX = x + 150, profY = y + 22, profW = 56, profH = 114;
    ctx.fillStyle = 'rgba(9, 20, 42, 0.85)';
    ctx.fillRect(profX, profY, profW, profH);
    ctx.strokeStyle = 'rgba(90, 200, 230, 0.25)';
    ctx.strokeRect(profX, profY, profW, profH);

    // Icing zone line (~95m)
    var iceY = profY + profH - (95 / 170) * profH;
    ctx.strokeStyle = 'rgba(110, 218, 255, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(profX, iceY); ctx.lineTo(profX + profW, iceY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Beacon altitudes along profile
    for (var k = 0; k < state.beacons.beacons.length; k++) {
      var bk = state.beacons.beacons[k];
      var nz2 = Aurora.clamp((160 - bk.pos.z) / totalZ, 0, 1);
      var bx2 = profX + 6 + nz2 * (profW - 12);
      var by2 = profY + profH - Aurora.clamp(bk.pos.y / 170, 0, 1) * (profH - 8) - 4;
      ctx.fillStyle = bk.rescued ? '#2ef5a8' : '#ff9230';
      ctx.fillRect(bx2 - 2.5, by2 - 2.5, 5, 5);
    }
    var pNz = Aurora.clamp((160 - state.plane.pos.z) / totalZ, 0, 1);
    var pPx = profX + 6 + pNz * (profW - 12);
    var pPy = profY + profH - Aurora.clamp(state.plane.pos.y / 170, 0, 1) * (profH - 8) - 4;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pPx, pPy, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Bottom status bar inside minimap card
    var remDist = Math.max(0, Math.round(state.plane.pos.z - sortie.runway.z));
    ctx.fillStyle = '#a8d2ea';
    ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('RWY DIST: ' + remDist + ' m', x + 10, y + 154);
    ctx.fillStyle = state.beacons.allCleared() ? '#38ffba' : '#ffad54';
    ctx.fillText(state.beacons.allCleared() ? 'CLEARED TO LAND · ALIGN RWY' : 'FOLLOW FLARE RINGS', x + 10, y + 170);
    ctx.restore();
  };

  HudRenderer.prototype._drawRescueSystemsCard = function (ctx, state) {
    var rs = state.rescue;
    var mv = state.medevac;
    if (!rs) return;
    var x = 18, y = 356, w = 272, h = 232;
    ctx.save();
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = 'rgba(5, 13, 28, 0.80)';
    ctx.fill();
    ctx.strokeStyle = (mv && mv.thermal.active) ? 'rgba(255, 224, 102, 0.62)' : 'rgba(72, 232, 200, 0.44)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Header + ABOARD counter
    ctx.fillStyle = '#58ffd0';
    ctx.font = '800 10px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('RESCUE & MEDEVAC (8)', x + 10, y + 15);

    ctx.fillStyle = '#ffd966';
    ctx.textAlign = 'right';
    ctx.fillText('ABOARD ' + rs.hoist.aboardCount, x + w - 10, y + 15);
    ctx.textAlign = 'left';

    // 1. HOIST [H]
    var hoistLabel, hoistCol;
    if (rs.hoist.active) {
      hoistLabel = 'WINCHING ' + Math.round(rs.hoist.progress * 100) + '%';
      hoistCol = '#38ffba';
    } else if (rs.hoist.inRangeBeacon) {
      hoistLabel = 'IN RANGE — PRESS H';
      hoistCol = '#ffd966';
    } else {
      hoistLabel = 'STANDBY (LOW & SLOW)';
      hoistCol = '#8fb8d6';
    }
    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('HOIST [H]', x + 10, y + 32);
    ctx.fillStyle = hoistCol;
    ctx.fillText(hoistLabel, x + 76, y + 32);
    if (rs.hoist.active) {
      roundRect(ctx, x + 10, y + 37, w - 20, 5, 2.5);
      ctx.fillStyle = 'rgba(20, 42, 68, 0.9)';
      ctx.fill();
      roundRect(ctx, x + 10, y + 37, Math.max(6, (w - 20) * Aurora.clamp(rs.hoist.progress, 0, 1)), 5, 2.5);
      ctx.fillStyle = '#38ffba';
      ctx.fill();
    }

    // 2. SONAR [F]
    var sonarLine, sonarCol;
    if (rs.sonar.lockTimer > 0 && rs.sonar.lockBeacon) {
      var bName = rs.sonar.lockBeacon.def.name.toUpperCase();
      if (bName.length > 14) bName = bName.slice(0, 14);
      sonarLine = 'LOCK ' + bName + ' ' + rs.sonar.lockDist + 'm';
      sonarCol = '#38f2ff';
    } else if (rs.sonar.cooldown > 0.1) {
      sonarLine = 'RECHARGE ' + rs.sonar.cooldown.toFixed(1) + 's';
      sonarCol = '#9ac0d8';
    } else {
      sonarLine = 'READY — PRESS F';
      sonarCol = '#58ffd0';
    }
    ctx.fillStyle = '#7bd9f5';
    ctx.fillText('SONAR [F]', x + 10, y + 57);
    ctx.fillStyle = sonarCol;
    ctx.fillText(sonarLine, x + 76, y + 57);
    if (rs.sonar.lockTimer > 0 && rs.sonar.lockBeacon) {
      ctx.fillStyle = '#9fefff';
      ctx.font = '600 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText('BRG ' + String(rs.sonar.lockBearingDeg).padStart(3, '0') + '° · LOCK ' + rs.sonar.lockTimer.toFixed(1) + 's', x + 76, y + 69);
      ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    }

    // 3. FLARES [G]
    ctx.fillStyle = '#7bd9f5';
    ctx.fillText('FLARE [G]', x + 10, y + 86);
    var litTag = rs.flares.active.length > 0 ? (' · ' + rs.flares.active.length + ' LIT') : '';
    ctx.fillStyle = rs.flares.active.length > 0 ? '#ffe07d' : '#d6eefc';
    ctx.fillText(rs.flares.remaining + '/' + rs.flares.maxCount + litTag, x + 76, y + 86);
    for (var fi = 0; fi < Math.min(10, rs.flares.maxCount); fi++) {
      ctx.fillStyle = fi < rs.flares.remaining ? '#ffd457' : 'rgba(120, 154, 184, 0.28)';
      ctx.fillRect(x + 178 + fi * 7.5, y + 78, 5, 8);
    }

    // 4. AURORA FORECAST
    var fc = rs.forecast;
    ctx.fillStyle = '#7bd9f5';
    ctx.fillText('FORECAST', x + 10, y + 105);
    ctx.fillStyle = fc.color;
    ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(fc.hudLine.slice(0, 29), x + 76, y + 105);

    // 5. ICEBREAKER RENDEZVOUS
    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('SHIP', x + 10, y + 124);
    var shipStr = rs.ship.cooldown > 0.1
      ? ('REFUELED · CD ' + Math.ceil(rs.ship.cooldown) + 's')
      : (rs.ship.name.toUpperCase() + ' · ' + Math.round(rs.ship.distToPlane) + 'm');
    ctx.fillStyle = rs.ship.distToPlane < 450 ? '#3ef2d6' : '#a8d0ea';
    ctx.fillText(shipStr, x + 76, y + 124);

    // Subtle divider between base SAR (1-5) and v3 Medevac/FLIR/Cache (6-8)
    ctx.strokeStyle = 'rgba(92, 206, 232, 0.22)';
    ctx.beginPath();
    ctx.moveTo(x + 10, y + 134);
    ctx.lineTo(x + w - 10, y + 134);
    ctx.stroke();

    // 6. FLIR THERMAL CAMERA [V]
    ctx.fillStyle = '#7bd9f5';
    ctx.fillText('FLIR [V]', x + 10, y + 150);
    if (mv) {
      ctx.fillStyle = mv.thermal.active ? '#ffe066' : '#96bcd8';
      ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(mv.getThermalHudLine().slice(0, 30), x + 76, y + 150);
    }

    // 7. MEDEVAC TRIAGE + CABIN STABILIZATION
    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('TRIAGE', x + 10, y + 169);
    if (mv) {
      var nl = mv.triage.nearestLevel || Aurora.TRIAGE_LEVELS.STABLE;
      var tCamp = mv.triage.nearestBeacon ? mv.triage.nearestBeacon.def.name.toUpperCase().slice(0, 14) : 'ALL CLEAR';
      ctx.fillStyle = mv.triage.nearestBeacon ? nl.color : '#58ffd0';
      ctx.fillText((mv.triage.nearestBeacon ? (nl.label + ' · ' + tCamp) : 'ALL CAMPS CLEARED'), x + 76, y + 169);

      ctx.fillStyle = mv.triage.aboard > 0 ? '#78ffcb' : '#8fb8d6';
      ctx.font = '600 9px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(mv.getCabinStatusLine(), x + 10, y + 186);
    }

    // 8. SUPPLY CACHE DROP [B]
    ctx.fillStyle = '#7bd9f5';
    ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText('CACHE [B]', x + 10, y + 206);
    if (mv) {
      var dropTag = mv.caches.active.length > 0 ? (' · ' + mv.caches.active.length + ' CHUTE') : (mv.caches.deliveredCount > 0 ? (' · ' + mv.caches.deliveredCount + ' SUP') : '');
      ctx.fillStyle = mv.caches.active.length > 0 ? '#66f2ff' : '#d6eefc';
      ctx.fillText(mv.caches.remaining + '/' + mv.caches.maxCount + dropTag, x + 76, y + 206);
      for (var ci = 0; ci < Math.min(6, mv.caches.maxCount); ci++) {
        ctx.fillStyle = ci < mv.caches.remaining ? '#58ffd0' : 'rgba(120, 154, 184, 0.28)';
        ctx.fillRect(x + 196 + ci * 10, y + 198, 7, 8);
      }
    }

    ctx.restore();
  };

  HudRenderer.prototype._drawControlsHint = function (ctx, state) {
    var text = 'WASD/ARROWS FLY · SHIFT/CTRL THR · SPACE BOOST · H HOIST · F SONAR · G FLARE · V FLIR · B CACHE · C CAM · M MOUSE' +
      (state.mouseSteer ? ' [ON]' : '') + ' · P PAUSE · R RETRY';
    ctx.save();
    ctx.font = '600 9.5px ui-monospace, Menlo, Consolas, monospace';
    var tw = ctx.measureText(text).width + 18;
    roundRect(ctx, 18, this.h - 32, tw, 20, 5);
    ctx.fillStyle = 'rgba(5, 13, 28, 0.65)';
    ctx.fill();
    ctx.fillStyle = 'rgba(176, 218, 240, 0.85)';
    ctx.fillText(text, 27, this.h - 18);
    ctx.restore();
  };

  // --- IMMERSIVE COCKPIT CANOPY & BACKLIT INSTRUMENT GLARESHIELD ---
  HudRenderer.prototype._drawCockpitFrame = function (ctx, state) {
    var w = this.w, h = this.h;
    var ice = Aurora.clamp(state.plane.icing / 100, 0, 1);

    ctx.save();
    // Ice-frost vignette around windshield corners (intensifies with wing icing)
    var frostAlpha = 0.14 + ice * 0.36;
    var rg = ctx.createRadialGradient(w * 0.5, h * 0.44, h * 0.28, w * 0.5, h * 0.44, w * 0.65);
    rg.addColorStop(0, 'rgba(180, 235, 255, 0)');
    rg.addColorStop(0.75, 'rgba(155, 224, 255, ' + (frostAlpha * 0.35).toFixed(3) + ')');
    rg.addColorStop(1, 'rgba(195, 240, 255, ' + frostAlpha.toFixed(3) + ')');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    // Wind-streaked snow droplets on cockpit glass during storms
    if (state.storm.snowDensity > 0.3) {
      ctx.strokeStyle = 'rgba(220, 244, 255, ' + (0.28 * state.storm.snowDensity).toFixed(2) + ')';
      ctx.lineWidth = 1.4;
      var t = state.simTime * 2.4;
      for (var s = 0; s < 26; s++) {
        var sx = ((s * 173.3 + t * 180) % (w + 80)) - 40;
        var sy = ((s * 97.1 + t * 240) % (h * 0.72));
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 18 - state.plane.gustVec.x * 1.4, sy + 24);
        ctx.stroke();
      }
    }

    // Dark riveted canopy frame & struts
    ctx.fillStyle = '#09101d';
    ctx.strokeStyle = '#1d2d46';
    ctx.lineWidth = 2;

    // Top brow frame
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(w, 0);
    ctx.lineTo(w, 28); ctx.lineTo(w * 0.76, 12);
    ctx.lineTo(w * 0.24, 12); ctx.lineTo(0, 28);
    ctx.closePath();
    ctx.fill();

    // Left & right angled A-pillars
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(54, 0); ctx.lineTo(132, h * 0.75); ctx.lineTo(0, h * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w, 0); ctx.lineTo(w - 54, 0); ctx.lineTo(w - 132, h * 0.75); ctx.lineTo(w, h * 0.75);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle thin center-right compass mullion bar
    ctx.fillStyle = 'rgba(12, 20, 34, 0.88)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 5, 0);
    ctx.lineTo(w * 0.5 + 5, 0);
    ctx.lineTo(w * 0.5 + 8, 56);
    ctx.lineTo(w * 0.5 - 8, 56);
    ctx.closePath();
    ctx.fill();

    // Windshield wiper blade resting / sweeping low-left
    var wipeAng = -0.35 + Math.sin(state.simTime * (state.storm.tier >= 2 ? 4.2 : 1.5)) * 0.38;
    ctx.save();
    ctx.translate(w * 0.26, h * 0.73);
    ctx.rotate(wipeAng);
    ctx.strokeStyle = '#1b2638';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10, -135);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  };

  HudRenderer.prototype._drawCockpitPanel = function (ctx, state) {
    var w = this.w, h = this.h;
    var plane = state.plane;
    var panelTop = h * 0.715;

    ctx.save();
    // Angled matte instrument glareshield silhouette
    var grad = ctx.createLinearGradient(0, panelTop, 0, h);
    grad.addColorStop(0, '#142034');
    grad.addColorStop(0.14, '#0a1220');
    grad.addColorStop(1, '#060b14');

    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, panelTop + 18);
    ctx.lineTo(w * 0.14, panelTop);
    ctx.lineTo(w * 0.86, panelTop);
    ctx.lineTo(w, panelTop + 18);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Cyan-emerald subtle cockpit rim reflection from aurora overhead
    ctx.strokeStyle = 'rgba(66, 224, 210, 0.42)';
    ctx.lineWidth = 2;
    ctx.stroke();

    var cy = panelTop + (h - panelTop) * 0.55;
    var r = Math.min(68, (h - panelTop) * 0.39);

    // 1. Airspeed Dial (far-left)
    var kts = plane.speed * 1.94384;
    this._drawDial(ctx, w * 0.20, cy, r, 'AIRSPEED', Math.round(kts) + ' KT',
      Aurora.clamp(kts / 220, 0, 1), '#3ff2c8', plane.stallWarning ? '#ff5544' : null);

    // 2. Attitude Horizon Ball (ADI)
    this._drawAdiDial(ctx, w * 0.35, cy, r * 1.08, plane);

    // 3. HSI / Tactical Fjord Radar Scope (center)
    this._drawCockpitRadar(ctx, w * 0.50, cy, r * 1.08, state);

    // 4. Altimeter Dial
    this._drawDial(ctx, w * 0.65, cy, r, 'ALTITUDE', Math.round(plane.pos.y) + ' M',
      Aurora.clamp(plane.pos.y / 300, 0, 1), '#66d6ff', plane.agl < 18 ? '#ff9d3b' : null);

    // 5. Right Systems & Annunciator Caution Cluster
    var sx = w * 0.745, sy = panelTop + 20, sw = w * 0.22, sh = h - panelTop - 32;
    roundRect(ctx, sx, sy, sw, sh, 8);
    ctx.fillStyle = 'rgba(5, 11, 22, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(72, 198, 220, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    var fuelPct = Aurora.clamp(plane.fuel / Math.max(1, plane.maxFuel), 0, 1);
    var icePct = Aurora.clamp(plane.icing / 100, 0, 1);
    this._drawBar(ctx, sx + 12, sy + 22, sw - 24, 10, plane.throttle, '#3bf0b8', 'TWIN TURBOPROP ' + Math.round(plane.throttle * 100) + '%');
    this._drawBar(ctx, sx + 12, sy + 56, sw - 24, 10, fuelPct, fuelPct < 0.25 ? '#ff5544' : '#ffd24d', 'FUEL RESERVE ' + Math.round(fuelPct * 100) + '%');
    this._drawBar(ctx, sx + 12, sy + 90, sw - 24, 10, icePct, icePct > 0.45 ? '#ff6454' : '#6be4ff', 'WING ICING ' + Math.round(plane.icing) + '%');

    // Illuminated Master Caution Annunciator Lamps
    var lamps = [
      { label: 'SOLAR GUST', on: state.storm.tier >= 1, col: '#d878ff' },
      { label: 'WING ICE',   on: plane.icing >= 35,     col: '#ff8a38' },
      { label: 'BOOST HEAT', on: plane.boosting || plane.boostEnergy > 0.5, col: '#35f5aa' },
      { label: 'STALL WARN', on: plane.stallWarning,    col: '#ff4848' }
    ];
    var lw = (sw - 30) * 0.5;
    for (var i = 0; i < lamps.length; i++) {
      var lx = sx + 12 + (i % 2) * (lw + 6);
      var ly = sy + 114 + Math.floor(i / 2) * 24;
      var L = lamps[i];
      roundRect(ctx, lx, ly, lw, 19, 4);
      ctx.fillStyle = L.on ? L.col : 'rgba(24, 38, 60, 0.7)';
      ctx.fill();
      ctx.fillStyle = L.on ? '#050b14' : '#4a6484';
      ctx.font = '800 9.5px ui-monospace, Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(L.label, lx + lw * 0.5, ly + 13);
    }
    ctx.textAlign = 'left';

    ctx.restore();
  };

  HudRenderer.prototype._drawDial = function (ctx, cx, cy, r, title, valStr, frac, col, warnCol) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#060e1c';
    ctx.fill();
    ctx.strokeStyle = warnCol || 'rgba(84, 214, 232, 0.55)';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Tick marks around 240-deg arc
    var startA = Math.PI * 0.75, span = Math.PI * 1.5;
    for (var i = 0; i <= 12; i++) {
      var a = startA + (i / 12) * span;
      ctx.strokeStyle = i >= 10 ? '#ff8b3d' : 'rgba(160, 220, 240, 0.65)';
      ctx.lineWidth = i % 3 === 0 ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 12), cy + Math.sin(a) * (r - 12));
      ctx.lineTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
      ctx.stroke();
    }

    // Glowing needle
    var na = startA + frac * span;
    ctx.strokeStyle = warnCol || col;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
    ctx.stroke();
    ctx.fillStyle = '#e8fbff';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#89bdd8';
    ctx.font = '700 9px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy - r * 0.36);

    ctx.fillStyle = warnCol || '#eefaff';
    ctx.font = '800 13px ui-monospace, Menlo, Consolas, monospace';
    ctx.fillText(valStr, cx, cy + r * 0.58);
    ctx.restore();
  };

  HudRenderer.prototype._drawAdiDial = function (ctx, cx, cy, r, plane) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(-plane.bank);
    var py = plane.pitch * 115;

    ctx.fillStyle = '#153a6e';
    ctx.fillRect(-r - 20, -r - 40 + py, r * 2 + 40, r + 40);
    ctx.fillStyle = '#241a2b';
    ctx.fillRect(-r - 20, py, r * 2 + 40, r + 60);

    ctx.strokeStyle = '#62ffd4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r, py); ctx.lineTo(r, py);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(220, 250, 255, 0.7)';
    ctx.lineWidth = 1.2;
    for (var s = -2; s <= 2; s++) {
      if (s === 0) continue;
      ctx.beginPath();
      ctx.moveTo(-18, py + s * 18); ctx.lineTo(18, py + s * 18);
      ctx.stroke();
    }
    ctx.restore();

    // Outer ADI bezel & fixed wings
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(84, 214, 232, 0.65)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.strokeStyle = '#ffaa38';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy); ctx.lineTo(cx - 8, cy);
    ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 26, cy);
    ctx.stroke();
    ctx.fillStyle = '#ffaa38';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  HudRenderer.prototype._drawCockpitRadar = function (ctx, cx, cy, r, state) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#04121b';
    ctx.fill();
    ctx.strokeStyle = '#38f5be';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Range rings
    ctx.strokeStyle = 'rgba(56, 245, 190, 0.24)';
    ctx.lineWidth = 1;
    for (var k = 1; k <= 2; k++) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * (k / 3), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r);
    ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy);
    ctx.stroke();

    // Rotating radar sweep
    var sweep = (state.simTime * 1.9) % (Math.PI * 2);
    ctx.strokeStyle = 'rgba(56, 245, 190, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
    ctx.stroke();

    // Plot beacons relative to aircraft heading
    var scale = r / 1800;
    var ch = Math.cos(state.plane.heading), sh = Math.sin(state.plane.heading);
    for (var i = 0; i < state.beacons.beacons.length; i++) {
      var b = state.beacons.beacons[i];
      var dx = b.pos.x - state.plane.pos.x;
      var dz = b.pos.z - state.plane.pos.z;
      var rx = dx * ch + dz * sh;
      var ry = -dx * sh + dz * ch;
      var px = cx + rx * scale;
      var py = cy + ry * scale;
      if (Math.hypot(px - cx, py - cy) < r - 5) {
        ctx.fillStyle = b.rescued ? '#38ffba' : '#ff9330';
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Plot icebreaker ship on cockpit radar (cyan diamond)
    if (state.rescue && state.rescue.ship && state.rescue.ship.visible) {
      var sdx = state.rescue.ship.pos.x - state.plane.pos.x;
      var sdz = state.rescue.ship.pos.z - state.plane.pos.z;
      var srx = sdx * ch + sdz * sh;
      var sry = -sdx * sh + sdz * ch;
      var spx = cx + srx * scale;
      var spy = cy + sry * scale;
      if (Math.hypot(spx - cx, spy - cy) < r - 5) {
        ctx.fillStyle = '#3ef2d6';
        ctx.beginPath();
        ctx.moveTo(spx, spy - 4); ctx.lineTo(spx + 4, spy); ctx.lineTo(spx, spy + 4); ctx.lineTo(spx - 4, spy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Center plane dot
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 4, cy + 4); ctx.lineTo(cx - 4, cy + 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#58ffd0';
    ctx.font = '700 8.5px ui-monospace, Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IFR RADAR', cx, cy + r - 8);
    ctx.restore();
  };

  HudRenderer.prototype._drawCockpitSideReadouts = function (ctx, state) {
    var plane = state.plane;
    var rs = state.rescue;
    var mv = state.medevac;
    var fcStr = rs ? ('FORECAST: ' + rs.forecast.hudLine) : 'FORECAST NOMINAL';
    var fcCol = rs ? rs.forecast.color : '#9ee2ff';
    var sonarStr = 'SONAR [F] READY';
    if (rs && rs.sonar.lockTimer > 0 && rs.sonar.lockBeacon) {
      sonarStr = 'SONAR LOCK: ' + rs.sonar.lockBeacon.def.name.toUpperCase() + ' ' + rs.sonar.lockDist + 'm ' +
        String(rs.sonar.lockBearingDeg).padStart(3, '0') + '°';
    } else if (rs && rs.sonar.cooldown > 0.1) {
      sonarStr = 'SONAR CD ' + rs.sonar.cooldown.toFixed(1) + 's';
    }
    var flirStr = mv
      ? ('FLIR [V]: ' + (mv.thermal.active ? (mv.thermal.signaturesCount + ' SIGS · ' + mv.thermal.nearestName.toUpperCase() + ' ' + mv.thermal.nearestDist + 'm') : 'STANDBY'))
      : 'FLIR [V] STANDBY';
    var cabStr = mv ? mv.getCabinStatusLine() : 'CABIN: STANDBY';
    var cacheStr = mv ? ('CACHE [B] ' + mv.caches.remaining + '/' + mv.caches.maxCount) : 'CACHE [B] 4/4';

    var line1 = fcStr + '  ·  GUST ' + Math.abs(plane.gustVec.x).toFixed(1) + ' m/s';
    var line2 = sonarStr + '  ·  HOIST [H] ABOARD ' + (rs ? rs.hoist.aboardCount : 0) +
      '  ·  FLARES [G] ' + (rs ? rs.flares.remaining : 6);
    var line3 = flirStr + '  ·  ' + cabStr + '  ·  ' + cacheStr;

    ctx.save();
    ctx.font = '700 9.5px ui-monospace, Menlo, Consolas, monospace';
    var tw = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width, ctx.measureText(line3).width) + 28;
    roundRect(ctx, this.w * 0.5 - tw * 0.5, 68, tw, 49, 6);
    ctx.fillStyle = 'rgba(6, 14, 30, 0.80)';
    ctx.fill();
    ctx.strokeStyle = (mv && mv.thermal.active) ? 'rgba(255, 224, 102, 0.55)' : 'rgba(72, 224, 210, 0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = fcCol;
    ctx.fillText(line1, this.w * 0.5, 81);
    ctx.fillStyle = '#7cefff';
    ctx.fillText(line2, this.w * 0.5, 95);
    ctx.fillStyle = (mv && mv.thermal.active) ? '#ffe066' : '#78ffcb';
    ctx.fillText(line3, this.w * 0.5, 109);
    ctx.restore();
  };

  HudRenderer.prototype._drawBannersAndToasts = function (ctx, state) {
    var cx = this.w * 0.5;
    var plane = state.plane;

    // Critical warnings
    var warn = null;
    if (plane.stallWarning) warn = 'STALL WARNING — LOWER NOSE / ADD THROTTLE';
    else if (plane.icing >= 65) warn = 'SEVERE WING ICING — DESCEND OR PRESS SPACE THERMAL BOOST';
    else if (plane.fuel / Math.max(1, plane.maxFuel) < 0.16) warn = 'LOW FUEL — THREAD BEACON OR REDUCE THROTTLE';

    if (warn) {
      ctx.save();
      ctx.font = '800 13px ui-monospace, Menlo, Consolas, monospace';
      var ww = ctx.measureText(warn).width + 28;
      var wy = state.cameraMode === 'cockpit' ? 124 : 78;
      roundRect(ctx, cx - ww * 0.5, wy, ww, 28, 6);
      ctx.fillStyle = 'rgba(180, 28, 28, 0.85)';
      ctx.fill();
      ctx.strokeStyle = '#ff9d76';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#fff5f0';
      ctx.textAlign = 'center';
      ctx.fillText(warn, cx, wy + 18);
      ctx.restore();
    }

    // Event banner (e.g., "BEACON RESCUED! BULLSEYE DROP +500")
    if (state.banner && state.banner.ttl > 0) {
      ctx.save();
      ctx.globalAlpha = Aurora.clamp(state.banner.ttl * 1.4, 0, 1);
      ctx.font = '800 15px ui-monospace, Menlo, Consolas, monospace';
      var bw = Math.max(260, ctx.measureText(state.banner.title).width + 36);
      var by = 114;
      roundRect(ctx, cx - bw * 0.5, by, bw, 46, 8);
      ctx.fillStyle = 'rgba(7, 24, 42, 0.86)';
      ctx.fill();
      ctx.strokeStyle = state.banner.color || '#38ffba';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = state.banner.color || '#38ffba';
      ctx.textAlign = 'center';
      ctx.fillText(state.banner.title, cx, by + 20);
      ctx.fillStyle = '#dff6ff';
      ctx.font = '600 11px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(state.banner.sub || '', cx, by + 36);
      ctx.restore();
    }

    // Unlocked Feat Toasts (top-right under rival card)
    var toasts = state.feats.toasts;
    for (var i = 0; i < Math.min(2, toasts.length); i++) {
      var t = toasts[i];
      var tx = this.w - 284, ty = 100 + i * 52;
      ctx.save();
      ctx.globalAlpha = Aurora.clamp(t.ttl, 0, 1);
      roundRect(ctx, tx, ty, 266, 44, 7);
      ctx.fillStyle = 'rgba(10, 26, 46, 0.88)';
      ctx.fill();
      ctx.strokeStyle = '#ffd257';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.fillStyle = '#ffd257';
      ctx.font = '800 11px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText('FEAT UNLOCKED · ' + t.name.toUpperCase(), tx + 12, ty + 18);
      ctx.fillStyle = '#cbe7f8';
      ctx.font = '600 10px ui-monospace, Menlo, Consolas, monospace';
      ctx.fillText(t.desc.slice(0, 40), tx + 12, ty + 34);
      ctx.restore();
    }
  };

  Aurora.HudRenderer = HudRenderer;
})(window);
