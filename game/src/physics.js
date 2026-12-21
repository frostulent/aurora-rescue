/* ============================================================================
 * AURORA RESCUE — 6-DOF Arcade-Sim Flight Physics, Fuel, Icing & Ice Runway
 * Models airspeed, pitch/roll/bank-to-turn yaw, lift/stall, thermal boost,
 * wing icing accretion/de-icing, solar wind gusts, and ski-float landings.
 * ========================================================================== */
(function (global) {
  'use strict';

  var Aurora = global.Aurora;

  function FlightPhysics() {
    this.pos = new THREE.Vector3(0, 82, 0);
    this.vel = new THREE.Vector3(0, 0, -56);
    this.heading = 0;       // rad: 0 = North (-Z), +PI/2 = East (+X)
    this.pitch = 0;         // rad: + = nose up
    this.bank = 0;          // rad: + = right wing down
    this.speed = 56;        // m/s (~109 kts)
    this.vsi = 0;           // vertical speed m/s
    this.agl = 82;          // height above terrain/ice

    this.throttle = 0.72;
    this.boosting = false;
    this.boostEnergy = 1.0;

    this.fuel = 100;
    this.maxFuel = 100;
    this.icing = 0;         // 0..100 %
    this.stallWarning = false;

    this.gustVec = new THREE.Vector2(0, 0); // lateral X, vertical Y gust
    this.turbulence = 0;

    this.onRunway = false;
    this.landed = false;
    this.touchdownSink = 0;
    this.crashed = false;
    this.failReason = '';

    // Animated control surfaces (-1..1)
    this.aileron = 0;
    this.elevator = 0;
    this.rudder = 0;
    this.propAngle = 0;
  }

  FlightPhysics.prototype.reset = function (sortie, refitStats) {
    var mods = refitStats || Aurora.computeRefitStats([]);
    this.pos.set(0, 82, 0);
    this.heading = 0;
    this.pitch = -0.02;
    this.bank = 0;
    this.speed = 56;
    this.vsi = 0;
    this.agl = 82;
    this.vel.set(0, 0, -56);

    this.throttle = 0.72;
    this.boosting = false;
    this.boostEnergy = 1.0;

    this.maxFuel = (sortie ? sortie.fuelStart : 100) * mods.maxFuelMult;
    this.fuel = this.maxFuel;
    this.icing = 0;
    this.stallWarning = false;
    this.gustVec.set(0, 0);
    this.turbulence = 0;

    this.onRunway = false;
    this.landed = false;
    this.touchdownSink = 0;
    this.crashed = false;
    this.failReason = '';
    this.aileron = 0;
    this.elevator = 0;
    this.rudder = 0;
  };

  FlightPhysics.prototype.addFuel = function (amount) {
    this.fuel = Math.min(this.maxFuel, this.fuel + amount);
  };

  FlightPhysics.prototype.update = function (dt, input, storm, terrain, runway, refitStats, simTime, beaconsCleared, forecastGustMult) {
    if (this.crashed || this.landed) return;
    dt = Math.min(dt, 0.05);

    var mods = refitStats || Aurora.computeRefitStats([]);
    var st = storm || Aurora.STORMS[0];

    // 1. Throttle & Space Boost / Thermal De-Ice
    if (input.throttleDelta !== 0) {
      this.throttle = Aurora.clamp(this.throttle + input.throttleDelta * dt * 0.58, 0.0, 1.0);
    }
    var wantBoost = !!input.boost && this.fuel > 0.5 && this.boostEnergy > 0.05;
    this.boosting = wantBoost;
    if (wantBoost) {
      this.boostEnergy = Math.max(0, this.boostEnergy - dt * 0.32);
    } else {
      this.boostEnergy = Math.min(1, this.boostEnergy + dt * 0.19);
    }

    // 2. Solar Wind Gusts & Storm Turbulence
    var gustWave = Math.sin(simTime * st.gustFreq * 2.1) * 0.65 + Math.sin(simTime * st.gustFreq * 4.7 + 1.3) * 0.35;
    var gustMag = st.gustStrength * mods.gustResistMult * (forecastGustMult || 1.0);
    var altFactor = Aurora.clamp(this.pos.y / 90, 0.25, 1.35);
    this.gustVec.set(
      gustWave * gustMag * altFactor,
      Math.cos(simTime * st.gustFreq * 3.1) * gustMag * 0.22 * altFactor
    );
    this.turbulence = st.turbulence * mods.gustResistMult;

    // 3. Wing Icing Model (builds at high altitude & in snowstorms; melts low or on boost heat)
    var iceAltZone = Aurora.smoothstep(68, 128, this.pos.y);
    var iceBuild = st.icingRate * (0.28 + 0.95 * iceAltZone) * mods.icingRateMult;
    var iceMelt = (this.pos.y < 52 ? 1.5 : 0.35) * mods.deiceMeltMult;
    if (this.boosting) iceMelt += 11.5 * mods.deiceMeltMult;
    this.icing = Aurora.clamp(this.icing + (iceBuild - iceMelt) * dt, 0, 100);
    var iceFrac = this.icing / 100;

    // 4. Control Inputs -> Pitch, Bank, Coordinated Turn
    var agility = mods.agilityMult * (1 - iceFrac * 0.32);
    var targetBankRate = input.roll * 1.95 * agility;
    var targetPitchRate = input.pitch * 1.25 * agility;

    if (this.onRunway) {
      // On-ice rollout steering & gentle leveling
      this.bank = Aurora.lerp(this.bank, 0, Math.min(1, dt * 6));
      this.pitch = Aurora.lerp(this.pitch, 0.02, Math.min(1, dt * 5));
      this.heading = Aurora.wrapAngle(this.heading + input.roll * dt * 0.45);
      this.aileron = input.roll;
      this.elevator = input.pitch;
      this.rudder = input.roll;
    } else {
      // Bank with gentle self-leveling when stick released
      if (Math.abs(input.roll) > 0.02) {
        this.bank = Aurora.clamp(this.bank + targetBankRate * dt, -1.08, 1.08);
      } else {
        this.bank = Aurora.lerp(this.bank, 0, Math.min(1, dt * 1.55));
      }

      // Pitch with gentle stability trim + turbulence jostle
      var turbPitch = Math.sin(simTime * 8.3) * this.turbulence * 0.16;
      var turbRoll = Math.cos(simTime * 7.1 + 0.7) * this.turbulence * 0.24;
      if (Math.abs(input.pitch) > 0.02) {
        this.pitch = Aurora.clamp(this.pitch + (targetPitchRate + turbPitch) * dt, -0.68, 0.62);
      } else {
        this.pitch = Aurora.lerp(this.pitch, -0.015, Math.min(1, dt * 0.9)) + turbPitch * dt;
      }
      this.bank = Aurora.clamp(this.bank + turbRoll * dt, -1.12, 1.12);

      // Bank-coupled turn rate + subtle yaw trim
      var turnRate = Math.sin(this.bank) * 0.92 * (54 / Math.max(30, this.speed)) + (input.yaw || 0) * 0.4;
      this.heading = Aurora.wrapAngle(this.heading + turnRate * dt);

      this.aileron = Aurora.lerp(this.aileron, input.roll, Math.min(1, dt * 10));
      this.elevator = Aurora.lerp(this.elevator, input.pitch, Math.min(1, dt * 10));
      this.rudder = Aurora.lerp(this.rudder, Aurora.clamp(this.bank * 0.7, -1, 1), Math.min(1, dt * 8));
    }

    // 5. Thrust, Drag, Gravity & Stall Dynamics
    var hasFuel = this.fuel > 0.01;
    var thrustForce = hasFuel ? (16 + this.throttle * 34) * mods.thrustMult : 0;
    if (this.boosting) thrustForce += 24 * mods.boostMult;

    var dragCoeff = 0.0092 * (1 + iceFrac * 0.42 + Math.abs(this.bank) * 0.12);
    var drag = dragCoeff * this.speed * this.speed;
    var gravAlongNose = -14.5 * Math.sin(this.pitch);

    if (this.onRunway) {
      // Strong ski-on-ice braking when throttle low or runway cleared
      var brakeDecel = (beaconsCleared ? 22 : 10) * mods.brakeMult + (1 - this.throttle) * 14;
      this.speed = Math.max(0, this.speed - brakeDecel * dt + (this.throttle > 0.65 && hasFuel ? thrustForce * 0.55 * dt : 0));
    } else {
      var accel = thrustForce - drag + gravAlongNose;
      this.speed = Aurora.clamp(this.speed + accel * dt, 18, 108);
    }

    // Stall check
    var stallSpeed = 29 * mods.stallSpeedMult * (1 + iceFrac * 0.28);
    this.stallWarning = !this.onRunway && this.speed < stallSpeed + 5;
    var stallSink = 0;
    if (!this.onRunway && this.speed < stallSpeed) {
      stallSink = (stallSpeed - this.speed) * 0.75;
      this.pitch = Aurora.lerp(this.pitch, -0.25, Math.min(1, dt * 1.4));
    }

    // 6. Fuel Consumption
    if (hasFuel && !this.onRunway) {
      var burn = (0.34 + this.throttle * 0.68 + (this.boosting ? 1.05 : 0)) * mods.fuelBurnMult;
      this.fuel = Math.max(0, this.fuel - burn * dt);
    }

    // 7. Integrate 3D Velocity & Position
    var cosP = Math.cos(this.pitch);
    var fx = Math.sin(this.heading) * cosP;
    var fy = Math.sin(this.pitch);
    var fz = -Math.cos(this.heading) * cosP;

    var vx = fx * this.speed + (this.onRunway ? 0 : this.gustVec.x);
    var vy = this.onRunway ? 0 : (fy * this.speed + this.gustVec.y - stallSink - iceFrac * 3.4);
    var vz = fz * this.speed;

    // Gentle ground-effect cushion near runway ice
    if (!this.onRunway && this.pos.y < 14 && vy < 0 && this.speed > 32) {
      vy *= 0.86;
    }

    this.vel.set(vx, vy, vz);
    this.vsi = vy;
    this.pos.x += vx * dt;
    this.pos.y += vy * dt;
    this.pos.z += vz * dt;

    // Ceiling clamp
    if (this.pos.y > 290) {
      this.pos.y = 290;
      if (this.pitch > 0) this.pitch *= 0.8;
    }

    // Advance propeller spin
    this.propAngle += dt * (28 + this.throttle * 34 + (this.boosting ? 22 : 0));

    // 8. Ice Runway Touchdown & Terrain Clearance Checks
    var groundY = terrain ? terrain.heightAt(this.pos.x, this.pos.z) : 0;
    var planeClearance = 2.45; // bottom of amphibious floats
    this.agl = Math.max(0, this.pos.y - groundY - planeClearance);

    var overRunway = false;
    if (runway) {
      var halfW = runway.width * 0.65;
      var halfL = runway.length * 0.56;
      if (Math.abs(this.pos.x - runway.x) <= halfW && Math.abs(this.pos.z - runway.z) <= halfL) {
        overRunway = true;
      }
    }

    if (this.onRunway) {
      this.pos.y = planeClearance;
      if (!overRunway && this.speed > 18) {
        this.onRunway = false;
      } else if (beaconsCleared && this.speed <= 16) {
        this.landed = true;
        this.speed = 0;
      }
      return;
    }

    if (this.pos.y <= groundY + planeClearance) {
      var sink = Math.max(0, -vy);
      var maxSafeSink = 10.5 * mods.landingToleranceMult;
      var maxSafeBank = 0.48 * mods.landingToleranceMult;

      if (overRunway && sink <= maxSafeSink && Math.abs(this.bank) <= maxSafeBank) {
        // Successful ski-float touchdown on the lit ice runway!
        this.pos.y = planeClearance;
        this.onRunway = true;
        this.touchdownSink = sink;
        this.throttle = Math.min(this.throttle, 0.15);
        if (beaconsCleared && this.speed <= 22) {
          this.landed = true;
          this.speed = 0;
        }
      } else if (groundY <= 0.4 && sink <= 6.5 * mods.landingToleranceMult && Math.abs(this.bank) <= 0.35 && this.speed < 66) {
        // Amphibious seaplane bounce/skim off frozen fjord ice!
        this.pos.y = groundY + planeClearance + 0.6;
        this.pitch = Math.max(0.08, this.pitch + 0.12);
        this.speed = Math.max(30, this.speed * 0.9);
      } else {
        this.pos.y = groundY + planeClearance;
        this.crashed = true;
        this.failReason = overRunway
          ? 'Hard ice-runway impact (' + sink.toFixed(1) + ' m/s sink rate) — flare nose gently before touchdown.'
          : 'Terrain impact on arctic ridge — watch altimeter and fjord clearance.';
      }
    }

    // Fuel exhaustion crash check when unable to glide
    if (this.fuel <= 0 && this.speed <= 22 && !this.onRunway && this.agl < 8) {
      this.crashed = true;
      this.failReason = 'Fuel exhausted before reaching the ice runway — throttle smoothly and hit beacons for bonus reserve.';
    }
  };

  Aurora.FlightPhysics = FlightPhysics;
})(window);
