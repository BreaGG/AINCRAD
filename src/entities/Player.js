/* ===========================================================================
   Player — third-person hero: camera rig, movement (walk/sprint/roll),
   sword attacks, shield guard, stamina and health.
   =========================================================================== */

import * as THREE from 'three';
import { buildHumanoid } from './CharacterFactory.js';
import { clamp, damp, approachAngle, lerp } from '../core/Utils.js';
import { WORLD } from '../core/Config.js';

export class Player {
  constructor(scene, input, terrain, camera, spawn) {
    this.input = input;
    this.terrain = terrain;
    this.camera = camera;

    this.pos = spawn.clone();
    this.pos.y = terrain.getHeight(spawn.x, spawn.z);
    this.vel = new THREE.Vector3();
    this.yaw = Math.PI;          // face toward the plaza on spawn
    this.radius = 0.6;

    this.camYaw = Math.PI;
    this.camPitch = 0.32;
    this.camDist = 7.5;

    this.maxHp = 100; this.hp = 100;
    this.maxSp = 100; this.sp = 100;
    this.alive = true;

    this.gait = 0;
    this.speedNow = 0;

    // combat state
    this.attacking = false; this.attackTime = 0; this.attackDur = 0.5; this.swingApplied = false;
    this.guarding = false; this.guardAmt = 0;
    this.rolling = false; this.rollTime = 0; this.rollDur = 0.45; this.rollDir = new THREE.Vector3(0, 0, 1);
    this.invuln = 0; this.hurt = 0;

    this.attackReach = 3.6;
    this.attackArc = Math.PI * 0.62;
    this.attackDamage = 28;

    this.model = buildHumanoid({
      scale: 1.05, sword: true, shield: true, cloak: 0x39506b,
      skin: 0xe0b48a, shirt: 0x32506e, pants: 0x2a2622, hair: 0x2b1d12,
    });
    scene.add(this.model.group);

    this._tmp = new THREE.Vector3();
  }

  get forward() { return new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw)); }
  get facingVec() { return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }

  update(dt, elapsed, obstacles) {
    if (!this.alive) { this._updateCamera(dt); return; }
    const inp = this.input;

    // ---- camera orbit ----
    const sens = 0.0024;
    this.camYaw -= inp.mouseDX * sens;
    this.camPitch = clamp(this.camPitch + inp.mouseDY * sens, -0.25, 1.25);
    if (inp.wheel) this.camDist = clamp(this.camDist + inp.wheel * 0.8, 4, 13);

    // ---- gather movement intent ----
    const fwd = new THREE.Vector3(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));
    const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
    let mx = 0, mz = 0;
    if (inp.isDown('KeyW')) mz += 1;
    if (inp.isDown('KeyS')) mz -= 1;
    // A/D are inverted on purpose
    if (inp.isDown('KeyD')) mx -= 1;
    if (inp.isDown('KeyA')) mx += 1;
    const move = this._tmp.set(0, 0, 0).addScaledVector(fwd, mz).addScaledVector(right, mx);
    const moving = move.lengthSq() > 0.001;
    if (moving) move.normalize();

    // ---- actions ----
    this.guarding = inp.guarding && this.sp > 1 && !this.attacking && !this.rolling;
    this.guardAmt = damp(this.guardAmt, this.guarding ? 1 : 0, 18, dt);

    if (inp.attackQueued && !this.attacking && !this.rolling && this.sp >= 10) {
      this.attacking = true; this.attackTime = 0; this.swingApplied = false; this.sp -= 10;
    }
    if (inp.rollQueued && !this.rolling && this.sp >= 22) {
      this.rolling = true; this.rollTime = 0; this.sp -= 22;
      this.rollDir.copy(moving ? move : this.facingVec).normalize();
      this.invuln = Math.max(this.invuln, 0.34);
    }

    // ---- determine speed ----
    let speed = 0;
    const wantSprint = inp.isDown('ShiftLeft') || inp.isDown('ShiftRight');
    let base = 6.0;
    if (this.guarding) base = 3.0;
    let sprint = false;
    if (wantSprint && moving && this.sp > 0 && !this.guarding) { base = 10.0; sprint = true; }

    if (this.rolling) {
      this.rollTime += dt;
      const k = 1 - this.rollTime / this.rollDur;
      speed = 16 * clamp(k + 0.2, 0, 1);
      this.vel.copy(this.rollDir).multiplyScalar(speed);
      if (this.rollTime >= this.rollDur) this.rolling = false;
    } else if (moving) {
      speed = base;
      this.vel.copy(move).multiplyScalar(speed);
    } else {
      this.vel.set(0, 0, 0);
    }
    this.speedNow = speed;

    // ---- stamina ----
    if (sprint) this.sp -= 16 * dt;
    else if (!this.rolling) this.sp += 14 * dt;
    this.sp = clamp(this.sp, 0, this.maxSp);

    // ---- integrate + collide ----
    this.pos.addScaledVector(this.vel, dt);
    this._collide(obstacles);
    const lim = WORLD.half - 6;
    this.pos.x = clamp(this.pos.x, -lim, lim);
    this.pos.z = clamp(this.pos.z, -lim, lim);
    this.pos.y = this.terrain.getHeight(this.pos.x, this.pos.z);

    // ---- facing ----
    let desiredYaw = this.yaw;
    if (this.attacking || this.guarding) desiredYaw = this.camYaw;
    else if (this.rolling) desiredYaw = Math.atan2(this.rollDir.x, this.rollDir.z);
    else if (moving) desiredYaw = Math.atan2(move.x, move.z);
    this.yaw = approachAngle(this.yaw, desiredYaw, 12 * dt);

    // ---- attack timer ----
    if (this.attacking) {
      this.attackTime += dt;
      if (this.attackTime >= this.attackDur) this.attacking = false;
    }
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurt > 0) this.hurt -= dt;

    // ---- animation ----
    this.gait += speed * dt * 1.15;
    const loco = clamp(speed / 6, 0, 1.4);
    this.model.group.position.copy(this.pos);
    this.model.group.rotation.y = this.yaw;
    this.model.animate({
      phase: this.gait, loco,
      attack: this.attacking ? this.attackTime / this.attackDur : 0,
      guard: this.guardAmt,
      elapsed,
    });
    this.model.flash(clamp(this.hurt * 3, 0, 0.8));

    this._updateCamera(dt);
  }

  _collide(obstacles) {
    for (let pass = 0; pass < 2; pass++) {
      for (const o of obstacles) {
        const dx = this.pos.x - o.x, dz = this.pos.z - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + this.radius;
        if (d < min && d > 0.0001) {
          const push = (min - d);
          this.pos.x += (dx / d) * push;
          this.pos.z += (dz / d) * push;
        }
      }
    }
  }

  _updateCamera(dt) {
    const target = this._tmp.set(this.pos.x, this.pos.y + 1.5, this.pos.z);
    const cp = Math.cos(this.camPitch);
    const dir = new THREE.Vector3(
      -Math.sin(this.camYaw) * cp,
      Math.sin(this.camPitch),
      -Math.cos(this.camYaw) * cp
    );
    const desired = target.clone().addScaledVector(dir, this.camDist);
    const gh = this.terrain.getHeight(desired.x, desired.z) + 1.3;
    if (desired.y < gh) desired.y = gh;
    this.camera.position.lerp(desired, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(target);
  }

  /* Returns true exactly once per swing, at the moment the blade connects. */
  strikeFrame() {
    if (this.attacking && !this.swingApplied && this.attackTime >= this.attackDur * 0.3) {
      this.swingApplied = true;
      return true;
    }
    return false;
  }

  takeDamage(amount, fromPos) {
    if (!this.alive || this.invuln > 0) return 0;
    let dmg = amount;
    // shield guard: heavy reduction within a frontal cone, paid in stamina
    if (this.guardAmt > 0.5 && fromPos) {
      const toAtk = new THREE.Vector3(fromPos.x - this.pos.x, 0, fromPos.z - this.pos.z).normalize();
      if (toAtk.dot(this.facingVec) > 0.3) {
        dmg *= 0.2;
        this.sp = clamp(this.sp - amount * 0.8, 0, this.maxSp);
      }
    }
    this.hp = clamp(this.hp - dmg, 0, this.maxHp);
    this.hurt = 0.35;
    this.invuln = 0.45;
    // knockback
    if (fromPos) {
      const kb = new THREE.Vector3(this.pos.x - fromPos.x, 0, this.pos.z - fromPos.z).normalize();
      this.pos.addScaledVector(kb, 0.6);
    }
    if (this.hp <= 0) this.alive = false;
    return dmg;
  }

  respawn(spawn) {
    this.alive = true;
    this.hp = this.maxHp; this.sp = this.maxSp;
    this.pos.copy(spawn); this.pos.y = this.terrain.getHeight(spawn.x, spawn.z);
    this.attacking = this.rolling = false;
    this.invuln = 1.0;
  }
}
