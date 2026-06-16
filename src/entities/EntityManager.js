/* ===========================================================================
   EntityManager — spawns and runs the living ecosystem: townsfolk who wander
   the streets, wildlife that grazes and flees, and monsters that hunt the
   player. Also resolves the player's sword strikes and spawns hit effects.
   =========================================================================== */

import * as THREE from 'three';
import { POP, TOWN, WORLD } from '../core/Config.js';
import { rand, randInt, choose, clamp, TAU, angleDelta } from '../core/Utils.js';
import {
  buildHumanoid, buildDeer, buildBoar,
  buildDireWolf, buildGolem, buildFallenKnight, buildSpider,
} from './CharacterFactory.js';

const NAMES = ['Aldric', 'Mira', 'Tomas', 'Sasha', 'Ben', 'Lena', 'Garr', 'Eun',
  'Pell', 'Rosa', 'Kibaou', 'Yuli', 'Dale', 'Nim', 'Orin', 'Vesa'];
const ROLES = ['Merchant', 'Blacksmith', 'Guard', 'Farmer', 'Innkeeper', 'Traveler', 'Healer', 'Hunter'];

const STATS = {
  deer: { hp: 30, speed: 6.5, radius: 0.7, animal: true, flee: 16 },
  boar: { hp: 55, speed: 5.5, radius: 0.8, animal: true, flee: 12 },
  wolf: { hp: 60, speed: 7.6, radius: 0.7, enemy: true, aggro: 34, range: 2.7, dmg: 10, cd: 1.4, adur: 0.5 },
  spider: { hp: 70, speed: 6.6, radius: 0.9, enemy: true, aggro: 30, range: 2.7, dmg: 12, cd: 1.5, adur: 0.6 },
  knight: { hp: 130, speed: 4.6, radius: 0.7, enemy: true, aggro: 28, range: 3.0, dmg: 18, cd: 1.8, adur: 0.7 },
  golem: { hp: 230, speed: 2.3, radius: 1.7, enemy: true, aggro: 24, range: 4.2, dmg: 28, cd: 2.6, adur: 1.1 },
};

const BUILDERS = {
  deer: buildDeer, boar: buildBoar, wolf: buildDireWolf,
  spider: buildSpider, knight: buildFallenKnight, golem: buildGolem,
};

export class EntityManager {
  constructor(scene, terrain, town, obstacles, hud) {
    this.scene = scene;
    this.terrain = terrain;
    this.town = town;
    this.obstacles = obstacles;
    this.hud = hud;

    this.entities = [];
    this.effects = [];
    this._tmp = new THREE.Vector3();
    this._refillTimer = 0;

    this._spawnInitial();
  }

  /* -------------------------------------------------------------- spawning */
  _spawnInitial() {
    for (let i = 0; i < POP.npcs; i++) this._spawnNPC();
    for (let i = 0; i < POP.deer; i++) this.spawn('deer');
    for (let i = 0; i < POP.boar; i++) this.spawn('boar');
    for (let i = 0; i < POP.wolves; i++) this.spawn('wolf');
    for (let i = 0; i < POP.spiders; i++) this.spawn('spider');
    for (let i = 0; i < POP.knights; i++) this.spawn('knight');
    for (let i = 0; i < POP.golems; i++) this.spawn('golem');
  }

  _spawnNPC() {
    const base = choose(this.town.npcSpawns);
    const home = base.clone();
    home.y = this.terrain.getHeight(home.x, home.z);
    const guard = Math.random() < 0.2;
    const model = buildHumanoid({
      sword: guard, shield: guard, helmet: guard,
      cloak: Math.random() < 0.4 ? choose([0x6a3a3a, 0x3a4a6a, 0x4a5a3a, 0x5a4a6a]) : null,
      shirt: choose([0x8a5a3a, 0x4a6b8a, 0x6a7a4a, 0x7a5a8a, 0x9a8a5a]),
    });
    this.scene.add(model.group);
    const e = this._mkEntity('npc', model, home);
    e.isNPC = true;
    e.name = choose(NAMES);
    e.role = guard ? 'Guard' : choose(ROLES);
    e.speed = 1.7; e.radius = 0.5;
    e.home = home; e.wanderR = 16;
    this._pickWander(e);
    this.entities.push(e);
    return e;
  }

  spawn(kind, atPos = null) {
    const st = STATS[kind];
    const pos = atPos || this._findSpawn(kind);
    const model = BUILDERS[kind]();
    this.scene.add(model.group);
    const e = this._mkEntity(kind, model, pos);
    e.maxHp = e.hp = st.hp;
    e.speed = st.speed; e.radius = st.radius;
    e.isAnimal = !!st.animal; e.isEnemy = !!st.enemy;
    e.fleeRange = st.flee || 0;
    e.aggro = st.aggro || 0; e.range = st.range || 0;
    e.dmg = st.dmg || 0; e.cd = st.cd || 0; e.adur = st.adur || 0.5;
    e.home = pos.clone(); e.wanderR = e.isEnemy ? 26 : 40;
    this._pickWander(e);
    this.entities.push(e);
    return e;
  }

  _mkEntity(kind, model, pos) {
    return {
      kind, model, group: model.group,
      pos: pos.clone(), vel: new THREE.Vector3(),
      yaw: rand(0, TAU),
      maxHp: 1, hp: 1, alive: true,
      isNPC: false, isAnimal: false, isEnemy: false,
      state: 'wander', stateTime: rand(0, 3),
      wanderTarget: pos.clone(),
      gait: rand(0, 10), speedNow: 0,
      attacking: false, attackTime: 0, adur: 0.5, attackApplied: false, attackTimer: rand(0, 1),
      hurt: 0, dead: false, deathTime: 0,
    };
  }

  _findSpawn(kind) {
    const enemy = STATS[kind].enemy;
    for (let t = 0; t < 30; t++) {
      const x = rand(-WORLD.half + 30, WORLD.half - 30);
      const z = rand(-WORLD.half + 30, WORLD.half - 30);
      const dTown = Math.hypot(x - TOWN.x, z - TOWN.z);
      if (enemy && dTown < 180) continue;     // monsters live in the wild
      if (!enemy && dTown < 130) continue;    // wildlife keeps its distance too
      if (dTown > WORLD.half) continue;
      const y = this.terrain.getHeight(x, z);
      if (y < WORLD.waterLevel + 0.6) continue;
      if (this.terrain.getSlope(x, z) > 0.8) continue;
      return new THREE.Vector3(x, y, z);
    }
    return new THREE.Vector3(rand(-200, 200), 0, rand(200, 400));
  }

  _pickWander(e) {
    const a = rand(0, TAU), r = rand(4, e.wanderR);
    const x = clamp(e.home.x + Math.cos(a) * r, -WORLD.half + 5, WORLD.half - 5);
    const z = clamp(e.home.z + Math.sin(a) * r, -WORLD.half + 5, WORLD.half - 5);
    e.wanderTarget.set(x, this.terrain.getHeight(x, z), z);
    e.stateTime = rand(2, 6);
  }

  /* -------------------------------------------------------------- update */
  update(dt, elapsed, player) {
    for (const e of this.entities) {
      if (e.dead) { this._updateDeath(e, dt); continue; }
      if (e.isNPC) this._npc(e, dt, player);
      else if (e.isAnimal) this._animal(e, dt, player);
      else if (e.isEnemy) this._enemy(e, dt, player);
      this._integrate(e, dt);
      this._animateEntity(e, dt, elapsed, player);
    }
    this._updateEffects(dt);
    this._refill(dt, player);
    this._cull();
  }

  _npc(e, dt, player) {
    const toP = this._tmp.set(player.pos.x - e.pos.x, 0, player.pos.z - e.pos.z);
    const dist = toP.length();
    if (dist < 6 && player.alive) {
      e.speedNow = 0; e.vel.set(0, 0, 0);
      e.yaw = Math.atan2(toP.x, toP.z);
      return;
    }
    e.stateTime -= dt;
    if (e.stateTime <= 0) {
      if (e.state === 'wander') { e.state = 'pause'; e.stateTime = rand(1.5, 4); e.vel.set(0, 0, 0); e.speedNow = 0; }
      else { e.state = 'wander'; this._pickWander(e); }
    }
    if (e.state === 'wander') this._seek(e, e.wanderTarget, e.speed);
    else { e.vel.set(0, 0, 0); e.speedNow = 0; }
  }

  _animal(e, dt, player) {
    const toP = this._tmp.set(player.pos.x - e.pos.x, 0, player.pos.z - e.pos.z);
    const dist = toP.length();
    if (dist < e.fleeRange && player.alive) {
      // flee directly away, a touch faster
      const away = e.wanderTarget.set(
        e.pos.x - toP.x, 0, e.pos.z - toP.z
      );
      this._seekPoint(e, away.x, away.z, e.speed * 1.25);
      e.state = 'flee'; e.stateTime = 1.5;
      return;
    }
    e.stateTime -= dt;
    if (e.stateTime <= 0) {
      if (e.state === 'graze' || e.state === 'flee') { e.state = 'wander'; this._pickWander(e); }
      else { e.state = 'graze'; e.stateTime = rand(2, 5); e.vel.set(0, 0, 0); e.speedNow = 0; }
    }
    if (e.state === 'wander') {
      if (this._seek(e, e.wanderTarget, e.speed * 0.6)) this._pickWander(e);
    } else { e.vel.set(0, 0, 0); e.speedNow = 0; }
  }

  _enemy(e, dt, player) {
    e.attackTimer -= dt;
    const toP = this._tmp.set(player.pos.x - e.pos.x, 0, player.pos.z - e.pos.z);
    const dist = toP.length();
    const canSee = player.alive && dist < e.aggro;

    if (e.attacking) {
      e.vel.set(0, 0, 0); e.speedNow = 0;
      e.yaw = Math.atan2(toP.x, toP.z);
      e.attackTime += dt;
      // strike frame: deal damage once if the player is still in reach + front
      if (!e.attackApplied && e.attackTime >= e.adur * 0.45) {
        e.attackApplied = true;
        if (dist < e.range + 1.0) {
          const dealt = player.takeDamage(e.dmg, e.pos);
          if (dealt > 0) this.hud.damageNumber(player.pos, Math.round(dealt), 'player-hurt');
        }
      }
      if (e.attackTime >= e.adur) e.attacking = false;
      return;
    }

    if (canSee) {
      e.state = 'chase';
      if (dist <= e.range) {
        e.vel.set(0, 0, 0); e.speedNow = 0;
        e.yaw = Math.atan2(toP.x, toP.z);
        if (e.attackTimer <= 0) {
          e.attacking = true; e.attackTime = 0; e.attackApplied = false; e.attackTimer = e.cd;
        }
      } else {
        this._seekPoint(e, player.pos.x, player.pos.z, e.speed);
      }
    } else {
      // lost the player — wander near home
      if (e.state === 'chase') { e.state = 'wander'; this._pickWander(e); }
      e.stateTime -= dt;
      if (e.stateTime <= 0) this._pickWander(e);
      if (this._seek(e, e.wanderTarget, e.speed * 0.4)) this._pickWander(e);
    }
  }

  /* steer toward a point; returns true when arrived */
  _seek(e, pt, speed) { return this._seekPoint(e, pt.x, pt.z, speed); }
  _seekPoint(e, tx, tz, speed) {
    const dx = tx - e.pos.x, dz = tz - e.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.6) { e.vel.set(0, 0, 0); e.speedNow = 0; return true; }
    e.vel.set((dx / d) * speed, 0, (dz / d) * speed);
    e.speedNow = speed;
    e.yaw = Math.atan2(dx, dz);
    return false;
  }

  _integrate(e, dt) {
    e.pos.addScaledVector(e.vel, dt);
    // light obstacle avoidance
    for (const o of this.obstacles) {
      const dx = e.pos.x - o.x, dz = e.pos.z - o.z;
      const d = Math.hypot(dx, dz);
      const min = o.r + e.radius;
      if (d < min && d > 0.0001) {
        e.pos.x += (dx / d) * (min - d);
        e.pos.z += (dz / d) * (min - d);
      }
    }
    const lim = WORLD.half - 4;
    e.pos.x = clamp(e.pos.x, -lim, lim);
    e.pos.z = clamp(e.pos.z, -lim, lim);
    e.pos.y = this.terrain.getHeight(e.pos.x, e.pos.z);
  }

  _animateEntity(e, dt, elapsed, player) {
    e.gait += e.speedNow * dt * 1.3;
    const norm = STATS[e.kind]?.speed || e.speed || 4;
    const loco = clamp(e.speedNow / norm, 0, 1.3);
    e.group.position.copy(e.pos);
    e.group.rotation.y = e.yaw;
    e.model.animate({
      phase: e.gait, loco,
      attack: e.attacking ? e.attackTime / e.adur : 0,
      elapsed,
    });
    if (e.hurt > 0) { e.hurt -= dt; e.model.flash(clamp(e.hurt * 4, 0, 1)); }
  }

  /* -------------------------------------------------------------- combat */
  applyPlayerStrike(player) {
    const reach = player.attackReach, arc = player.attackArc;
    const f = player.facingVec;
    let hits = 0;
    for (const e of this.entities) {
      if (e.dead || !e.alive || e.isNPC) continue;
      const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > reach + e.radius) continue;
      const dot = (dx / d) * f.x + (dz / d) * f.z;
      if (dot < Math.cos(arc)) continue;
      const dmg = Math.round(player.attackDamage * rand(0.85, 1.15));
      const crit = Math.random() < 0.18;
      const finalDmg = crit ? Math.round(dmg * 1.7) : dmg;
      this._hurtEntity(e, finalDmg, player.pos, crit);
      hits++;
    }
    if (hits > 0) this.spawnSlash(player.pos, player.yaw);
    return hits;
  }

  _hurtEntity(e, dmg, fromPos, crit) {
    e.hp -= dmg;
    e.hurt = 0.28;
    this.hud.damageNumber(e.pos, dmg, crit ? 'crit' : '', e.model.height);
    this.spawnHit(e.pos, e.model.height * 0.55);
    // knockback + aggro
    const kx = e.pos.x - fromPos.x, kz = e.pos.z - fromPos.z;
    const kd = Math.hypot(kx, kz) || 1;
    e.pos.x += (kx / kd) * 0.5; e.pos.z += (kz / kd) * 0.5;
    if (e.isAnimal) { e.state = 'flee'; e.stateTime = 2; }
    if (e.isEnemy) { e.state = 'chase'; }
    if (e.hp <= 0 && !e.dead) this._kill(e);
  }

  _kill(e) {
    e.dead = true; e.alive = false; e.deathTime = 0; e.vel.set(0, 0, 0);
    const label = e.kind === 'wolf' ? 'Dire Wolf'
      : e.kind === 'knight' ? 'Fallen Knight'
        : e.kind.charAt(0).toUpperCase() + e.kind.slice(1);
    if (e.isEnemy) this.hud.log(`You slayed a ${label}.`, 'combat');
    this._needRefill = true;
  }

  _updateDeath(e, dt) {
    e.deathTime += dt;
    const t = e.deathTime;
    // topple over, then sink and remove
    e.group.rotation.z = Math.min(Math.PI / 2, t * 4);
    if (t > 0.6) e.group.position.y = e.pos.y - (t - 0.6) * 1.5;
    if (t > 1.6) e._remove = true;
  }

  _cull() {
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e._remove) {
        this.scene.remove(e.group);
        e.group.traverse((o) => {
          if (!o.isMesh) return;
          o.geometry.dispose?.();
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose?.());
          else o.material?.dispose?.();
        });
        this.entities.splice(i, 1);
      }
    }
  }

  _count(pred) { let n = 0; for (const e of this.entities) if (!e.dead && pred(e)) n++; return n; }

  _refill(dt, player) {
    this._refillTimer -= dt;
    if (this._refillTimer > 0) return;
    this._refillTimer = 3;
    const want = {
      deer: POP.deer, boar: POP.boar, wolf: POP.wolves,
      spider: POP.spiders, knight: POP.knights, golem: POP.golems,
    };
    for (const kind in want) {
      const have = this._count((e) => e.kind === kind);
      if (have < want[kind]) {
        // spawn out of immediate view
        for (let t = 0; t < 8; t++) {
          const p = this._findSpawn(kind);
          if (Math.hypot(p.x - player.pos.x, p.z - player.pos.z) > 110) { this.spawn(kind, p); break; }
        }
      }
    }
  }

  /* -------------------------------------------------------------- effects */
  spawnHit(pos, h = 1) {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + h, pos.z);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false });
    const parts = [];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mat);
      const v = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1.2), rand(-1, 1)).normalize().multiplyScalar(rand(3, 7));
      parts.push({ m, v }); g.add(m);
    }
    this.scene.add(g);
    this.effects.push({ g, mat, parts, life: 0.45, max: 0.45, kind: 'hit' });
  }

  spawnSlash(pos, yaw) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xbfefff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const geo = new THREE.RingGeometry(1.4, 2.4, 16, 1, -0.9, 1.8);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, pos.y + 1.2, pos.z);
    m.rotation.y = -yaw;
    m.rotation.x = Math.PI / 2;
    this.scene.add(m);
    this.effects.push({ g: m, mat, life: 0.22, max: 0.22, kind: 'slash' });
  }

  _updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      const k = clamp(fx.life / fx.max, 0, 1);
      fx.mat.opacity = k * (fx.kind === 'slash' ? 0.85 : 1);
      if (fx.kind === 'hit') {
        for (const p of fx.parts) {
          p.m.position.addScaledVector(p.v, dt);
          p.v.y -= 9 * dt;
        }
      } else if (fx.kind === 'slash') {
        fx.g.scale.setScalar(1 + (1 - k) * 0.8);
      }
      if (fx.life <= 0) {
        this.scene.remove(fx.g);
        if (fx.g.geometry) fx.g.geometry.dispose();
        fx.mat.dispose();
        this.effects.splice(i, 1);
      }
    }
  }
}
