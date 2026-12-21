/* ============================================================================
 * AURORA RESCUE — Pure WebAudio Procedural Sound Engine (Zero External Files)
 * Synthesizes twin turboprop engines, arctic wind/storm howl, beacon proximity
 * sonar pings, rescue drop chimes, warning beeps, thunder & runway touchdown.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function SoundEngine() {
    this.ctx = null;
    this.muted = false;
    this.ready = false;
    this.pingTimer = 0;
    this.warnTimer = 0;
  }

  SoundEngine.prototype.init = function () {
    if (this.ready || this.muted) return;
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.28;
      this.master.connect(this.ctx.destination);

      // Twin turboprop hum (two detuned sawtooth oscillators through warm lowpass)
      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 260;

      this.engGain = this.ctx.createGain();
      this.engGain.gain.value = 0.0;

      this.osc1 = this.ctx.createOscillator();
      this.osc1.type = 'sawtooth';
      this.osc1.frequency.value = 54;

      this.osc2 = this.ctx.createOscillator();
      this.osc2.type = 'triangle';
      this.osc2.frequency.value = 82;

      this.osc1.connect(this.engFilter);
      this.osc2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master);
      this.osc1.start();
      this.osc2.start();

      // Arctic Wind / Storm Howl (looping noise buffer through bandpass filter)
      var len = this.ctx.sampleRate * 2;
      var buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      this.windSrc = this.ctx.createBufferSource();
      this.windSrc.buffer = buf;
      this.windSrc.loop = true;

      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 420;
      this.windFilter.Q.value = 1.6;

      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;

      this.windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.master);
      this.windSrc.start();

      this.ready = true;
    } catch (e) {
      // Safe no-op in headless or locked-audio environments
    }
  };

  SoundEngine.prototype.unlock = function () {
    if (!this.ready) this.init();
    if (this.ctx && this.ctx.state === 'suspended') {
      try { this.ctx.resume(); } catch (e) {}
    }
  };

  SoundEngine.prototype.setMuted = function (m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.05);
    }
  };

  SoundEngine.prototype.update = function (dt, mode, plane, storm, activeBeacon) {
    if (!this.ready || !this.ctx || this.muted) return;
    var now = this.ctx.currentTime;
    var flying = mode === 'flying';

    var targetEng = flying ? (0.14 + plane.throttle * 0.22 + (plane.boosting ? 0.14 : 0)) : 0.02;
    var targetFreq = 46 + plane.throttle * 48 + (plane.boosting ? 26 : 0);
    this.engGain.gain.setTargetAtTime(targetEng, now, 0.08);
    this.osc1.frequency.setTargetAtTime(targetFreq, now, 0.08);
    this.osc2.frequency.setTargetAtTime(targetFreq * 1.52, now, 0.08);
    this.engFilter.frequency.setTargetAtTime(220 + plane.throttle * 260 + (plane.boosting ? 320 : 0), now, 0.08);

    var windLvl = flying ? (0.04 + (plane.speed / 120) * 0.14 + (storm ? storm.tier * 0.06 : 0)) : 0.02;
    this.windGain.gain.setTargetAtTime(windLvl, now, 0.1);
    this.windFilter.frequency.setTargetAtTime(320 + plane.speed * 5.2 + (storm ? storm.tier * 140 : 0), now, 0.1);

    // Subtle beacon proximity radar sonar ping
    if (flying && activeBeacon) {
      var d = plane.pos.distanceTo(activeBeacon.pos);
      if (d < 460) {
        this.pingTimer -= dt;
        if (this.pingTimer <= 0) {
          var prox = 1 - Aurora.clamp(d / 460, 0, 1);
          this.pingTimer = Aurora.lerp(1.1, 0.22, prox);
          this._playTone(720 + prox * 340, 0.07, 'sine', 0.12);
        }
      }
    }

    // Stall / high-icing cockpit caution beep
    if (flying && (plane.stallWarning || plane.icing > 72)) {
      this.warnTimer -= dt;
      if (this.warnTimer <= 0) {
        this.warnTimer = 0.52;
        this._playTone(plane.stallWarning ? 980 : 620, 0.09, 'square', 0.09);
      }
    }
  };

  SoundEngine.prototype._playTone = function (freq, dur, type, vol, delay) {
    if (!this.ready || !this.ctx || this.muted) return;
    var t0 = this.ctx.currentTime + (delay || 0);
    var osc = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  };

  SoundEngine.prototype.playBeaconRescue = function (bullseye) {
    this._playTone(523.25, 0.18, 'triangle', 0.26, 0.00);
    this._playTone(659.25, 0.20, 'triangle', 0.26, 0.09);
    this._playTone(783.99, 0.24, 'triangle', 0.28, 0.18);
    if (bullseye) this._playTone(1046.5, 0.34, 'sine', 0.30, 0.27);
  };

  SoundEngine.prototype.playRefitSelect = function () {
    this._playTone(440, 0.12, 'triangle', 0.22, 0.0);
    this._playTone(660, 0.18, 'triangle', 0.24, 0.08);
  };

  SoundEngine.prototype.playTouchdown = function () {
    this._playTone(120, 0.32, 'sawtooth', 0.24, 0.0);
    this._playTone(523.25, 0.22, 'sine', 0.22, 0.12);
    this._playTone(783.99, 0.35, 'sine', 0.24, 0.26);
    this._playTone(1046.5, 0.45, 'sine', 0.26, 0.40);
  };

  SoundEngine.prototype.playCrash = function () {
    this._playTone(140, 0.45, 'sawtooth', 0.32, 0.0);
    this._playTone(72, 0.55, 'square', 0.24, 0.06);
  };

  SoundEngine.prototype.playSonarPing = function () {
    this._playTone(1180, 0.16, 'sine', 0.24, 0.0);
    this._playTone(1180, 0.22, 'sine', 0.10, 0.26);
  };

  SoundEngine.prototype.playFlareDrop = function () {
    this._playTone(540, 0.08, 'triangle', 0.18, 0.0);
    this._playTone(880, 0.14, 'sine', 0.14, 0.05);
  };

  SoundEngine.prototype.playHoistStart = function () {
    this._playTone(340, 0.14, 'triangle', 0.18, 0.0);
    this._playTone(460, 0.16, 'triangle', 0.16, 0.10);
  };

  SoundEngine.prototype.playHoistComplete = function () {
    this._playTone(587.33, 0.16, 'triangle', 0.24, 0.0);
    this._playTone(783.99, 0.18, 'triangle', 0.26, 0.09);
    this._playTone(1174.66, 0.30, 'sine', 0.28, 0.18);
  };

  SoundEngine.prototype.playShipRefuel = function () {
    this._playTone(185, 0.35, 'sawtooth', 0.18, 0.0);
    this._playTone(523.25, 0.20, 'sine', 0.20, 0.12);
    this._playTone(659.25, 0.24, 'sine', 0.22, 0.24);
  };

  SoundEngine.prototype.playThermalToggle = function (active) {
    this._playTone(active ? 860 : 520, 0.09, 'sine', 0.16, 0.0);
    this._playTone(active ? 1140 : 390, 0.12, 'triangle', 0.14, 0.06);
  };

  SoundEngine.prototype.playCacheDrop = function () {
    this._playTone(390, 0.10, 'triangle', 0.18, 0.0);
    this._playTone(280, 0.14, 'sine', 0.14, 0.07);
  };

  SoundEngine.prototype.playCacheDelivered = function () {
    this._playTone(587.33, 0.14, 'triangle', 0.22, 0.0);
    this._playTone(880.0, 0.22, 'sine', 0.24, 0.09);
  };

  Aurora.SoundEngine = SoundEngine;
})(window);
