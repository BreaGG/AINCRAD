/* ===========================================================================
   CharacterFactory — builds every living thing (player, townsfolk, wildlife
   and monsters) from soft, rounded low-poly primitives (capsules, spheres and
   ellipsoids rather than cubes) for a warm lo-fi look. Each model keeps a
   self-contained animation function and a hit-flash helper.
   =========================================================================== */

import * as THREE from 'three';
import { rand, choose, lerp, clamp, TAU } from '../core/Utils.js';

const RED = new THREE.Color(0xff3020);

function mesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function box(w, h, d, mat) { return mesh(new THREE.BoxGeometry(w, h, d), mat); }
function ball(r, mat, w = 12, h = 9) { return mesh(new THREE.SphereGeometry(r, w, h), mat); }
function ellipsoid(rx, ry, rz, mat, w = 12, h = 9) {
  const m = ball(1, mat, w, h); m.scale.set(rx, ry, rz); return m;
}
function cyl(rt, rb, h, mat, seg = 10) { return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); }
function cone(r, h, mat, seg = 10) { return mesh(new THREE.ConeGeometry(r, h, seg), mat); }
function capsule(radius, totalH, mat, rs = 8, cs = 3) {
  const len = Math.max(0.02, totalH - radius * 2);
  return mesh(new THREE.CapsuleGeometry(radius, len, cs, rs), mat);
}

/* A capsule limb that hangs from a joint, so rotating the pivot swings it. */
function limb(radius, height, mat, jx, jy, jz) {
  const pivot = new THREE.Group();
  pivot.position.set(jx, jy, jz);
  const m = capsule(radius, height, mat);
  m.position.y = -height / 2;
  pivot.add(m);
  pivot.userData.mesh = m;
  pivot.userData.height = height;
  return pivot;
}

class MatPool {
  constructor() { this.mats = []; }
  make(opts) {
    const m = new THREE.MeshStandardMaterial(opts);
    m.userData.baseEmissive = m.emissive.clone();
    this.mats.push(m);
    return m;
  }
  flasher() {
    const mats = this.mats;
    return (a) => { for (const m of mats) m.emissive.copy(m.userData.baseEmissive).lerp(RED, a); };
  }
}

function finalize(group, flash, height, animate) {
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, flash, height, animate };
}

/* ---------------------------------------------------------------- weapons */
function makeSword(pool, s = 1) {
  const g = new THREE.Group();
  const steel = pool.make({ color: 0xcfd6dd, metalness: 0.9, roughness: 0.3 });
  const gold = pool.make({ color: 0xb9962e, metalness: 0.8, roughness: 0.4 });
  const blade = box(0.07 * s, 1.0 * s, 0.18 * s, steel); blade.position.y = 0.6 * s; g.add(blade);
  const tip = cone(0.1 * s, 0.26 * s, steel, 4); tip.position.y = 1.18 * s; g.add(tip);
  const guard = cyl(0.05 * s, 0.05 * s, 0.5 * s, gold, 8); guard.rotation.z = Math.PI / 2; guard.position.y = 0.06 * s; g.add(guard);
  const grip = cyl(0.045 * s, 0.045 * s, 0.32 * s, gold, 8); grip.position.y = -0.12 * s; g.add(grip);
  const pommel = ball(0.07 * s, gold, 8, 6); pommel.position.y = -0.3 * s; g.add(pommel);
  return g;
}

function makeShield(pool, s = 1) {
  const g = new THREE.Group();
  const wood = pool.make({ color: 0x6a4a2c, roughness: 0.8 });
  const rim = pool.make({ color: 0xb9b3a6, metalness: 0.7, roughness: 0.4 });
  const body = cyl(0.45 * s, 0.45 * s, 0.1 * s, wood, 16); body.rotation.x = Math.PI / 2; g.add(body);
  const boss = ball(0.11 * s, rim, 10, 7); boss.position.z = 0.07 * s; g.add(boss);
  return g;
}

/* ---------------------------------------------------------------- humanoid */
export function buildHumanoid(opts = {}) {
  const pool = new MatPool();
  const skin = pool.make({ color: opts.skin ?? 0xd8a878, roughness: 0.75 });
  const shirt = pool.make({ color: opts.shirt ?? choose([0x4a6b8a, 0x7a4a3a, 0x4a7a4a, 0x6a5a8a]), roughness: 0.85 });
  const pants = pool.make({ color: opts.pants ?? 0x3a3530, roughness: 0.9 });
  const hairC = pool.make({ color: opts.hair ?? choose([0x2a1a10, 0x5a3a1a, 0x101010, 0x8a7a5a]), roughness: 0.9 });
  const s = opts.scale ?? 1;

  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root);
  root.scale.setScalar(s);

  const torso = capsule(0.3, 1.05, shirt); torso.scale.set(1.08, 1, 0.72); torso.position.y = 1.3; root.add(torso);
  const hips = ellipsoid(0.32, 0.26, 0.26, pants); hips.position.y = 0.92; root.add(hips);
  const neck = cyl(0.1, 0.1, 0.16, skin, 8); neck.position.y = 1.74; root.add(neck);
  const head = ball(0.25, skin, 14, 10); head.position.y = 1.95; root.add(head);
  const hair = ball(0.27, hairC, 12, 9); hair.scale.set(1, 0.7, 1); hair.position.y = 2.02; root.add(hair);
  const nose = ball(0.05, skin, 6, 5); nose.position.set(0, 1.95, 0.25); root.add(nose);

  if (opts.helmet) {
    hair.visible = false;
    head.material = opts.helmetMat || hairC;
    const helm = ball(0.27, opts.helmetMat || hairC, 12, 9); helm.scale.set(1, 0.7, 1); helm.position.y = 2.04; root.add(helm);
  }

  const lLeg = limb(0.12, 0.92, pants, 0.16, 0.92, 0); root.add(lLeg);
  const rLeg = limb(0.12, 0.92, pants, -0.16, 0.92, 0); root.add(rLeg);
  const lArm = limb(0.1, 0.78, shirt, 0.44, 1.68, 0); root.add(lArm);
  const rArm = limb(0.1, 0.78, shirt, -0.44, 1.68, 0); root.add(rArm);

  // soft feet
  for (const leg of [lLeg, rLeg]) {
    const foot = ellipsoid(0.13, 0.1, 0.22, pants); foot.position.set(0, -0.9, 0.08); leg.add(foot);
  }

  if (opts.sword) { const sw = makeSword(pool, 1); sw.position.y = -0.76; sw.rotation.x = -0.2; rArm.add(sw); }
  if (opts.shield) { const sh = makeShield(pool, 1); sh.position.set(0, -0.58, 0.14); lArm.add(sh); }
  if (opts.cloak) {
    const cloak = cone(0.5, 1.25, pool.make({ color: opts.cloak, roughness: 0.85 }), 10);
    cloak.scale.set(1.1, 1, 0.55); cloak.position.set(0, 1.2, -0.26); root.add(cloak);
  }

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, guard = 0, elapsed = 0 } = ctx;
    const sw = Math.sin(phase);
    lLeg.rotation.x = sw * 0.6 * loco;
    rLeg.rotation.x = -sw * 0.6 * loco;
    lArm.rotation.x = -sw * 0.5 * loco;
    lArm.rotation.z = 0; rArm.rotation.z = 0; torso.rotation.y = 0;
    root.position.y = Math.abs(Math.sin(phase)) * 0.05 * loco + Math.sin(elapsed * 1.6) * 0.01;

    if (attack > 0) {
      const a = attack;
      const swing = a < 0.3 ? lerp(0.2, -2.1, a / 0.3) : lerp(-2.1, 1.3, (a - 0.3) / 0.7);
      rArm.rotation.x = swing; rArm.rotation.z = -0.35;
      torso.rotation.y = lerp(0.35, -0.45, a);
    } else {
      rArm.rotation.x = sw * 0.5 * loco;
    }
    if (guard > 0 && attack <= 0) {
      lArm.rotation.x = lerp(lArm.rotation.x, -1.5, guard);
      lArm.rotation.z = lerp(0, 0.4, guard);
    }
  };

  return finalize(g, flash, 2.3 * s, animate);
}

/* ---------------------------------------------------------------- quadruped */
function buildQuadruped(opts) {
  const pool = new MatPool();
  const body = pool.make({ color: opts.color, roughness: 0.85 });
  const dark = pool.make({ color: opts.dark ?? opts.color, roughness: 0.85 });
  const s = opts.scale ?? 1;

  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root); root.scale.setScalar(s);

  const len = opts.len ?? 1.6, hgt = opts.bodyH ?? 0.7, wid = opts.wid ?? 0.6;
  const legLen = opts.legLen ?? 0.85;
  const torsoY = legLen + hgt * 0.2;

  const torso = ellipsoid(wid * 0.55, hgt * 0.55, len * 0.55, body, 14, 10);
  torso.position.set(0, torsoY, 0); root.add(torso);

  const neck = capsule(wid * 0.24, len * 0.5, body);
  neck.position.set(0, torsoY + hgt * 0.35, len * 0.45);
  neck.rotation.x = -0.7; root.add(neck);
  const head = ellipsoid(wid * 0.3, hgt * 0.32, len * 0.34, body, 12, 9);
  head.position.set(0, torsoY + hgt * 0.62, len * 0.66); root.add(head);
  const snout = ellipsoid(wid * 0.16, hgt * 0.18, len * 0.18, body, 10, 8);
  snout.position.set(0, torsoY + hgt * 0.5, len * 0.86); root.add(snout);

  const lw = wid * 0.22;
  const fl = limb(lw, legLen, dark, wid * 0.32, legLen + hgt * 0.05, len * 0.32);
  const fr = limb(lw, legLen, dark, -wid * 0.32, legLen + hgt * 0.05, len * 0.32);
  const bl = limb(lw, legLen, dark, wid * 0.32, legLen + hgt * 0.05, -len * 0.32);
  const br = limb(lw, legLen, dark, -wid * 0.32, legLen + hgt * 0.05, -len * 0.32);
  root.add(fl, fr, bl, br);

  const tailMat = opts.tailColor ? pool.make({ color: opts.tailColor, roughness: 0.85 }) : body;
  const tail = limb(lw * 0.7, len * 0.4, tailMat, 0, torsoY + hgt * 0.25, -len * 0.5);
  tail.rotation.x = 0.8; root.add(tail);

  opts.decorate?.(root, { pool, torsoY, head, len, hgt, wid, body, dark });

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, elapsed = 0 } = ctx;
    const a = Math.sin(phase), b = Math.sin(phase + Math.PI);
    fl.rotation.x = a * 0.7 * loco; br.rotation.x = a * 0.7 * loco;
    fr.rotation.x = b * 0.7 * loco; bl.rotation.x = b * 0.7 * loco;
    root.position.y = Math.abs(a) * 0.04 * loco;
    tail.rotation.z = Math.sin(elapsed * 4) * 0.2;
    head.rotation.x = attack > 0 ? lerp(0, 0.9, Math.sin(attack * Math.PI)) : 0;
  };

  return finalize(g, flash, (torsoY + hgt) * s + 0.4, animate);
}

export function buildDeer() {
  return buildQuadruped({
    color: 0xa9794a, dark: 0x8a6038, tailColor: 0xf0e8d8,
    len: 1.5, bodyH: 0.6, wid: 0.5, legLen: 1.0, scale: 1,
    decorate: (root, h) => {
      const ant = h.pool.make({ color: 0x6a5436, roughness: 0.9 });
      for (const sgn of [-1, 1]) {
        const base = limb(0.05, 0.5, ant, sgn * 0.12, h.torsoY + h.hgt * 0.92, h.len * 0.6);
        base.rotation.set(-0.3, 0, sgn * 0.4);
        const tine = cyl(0.035, 0.05, 0.3, ant, 6); tine.position.set(0, -0.35, 0); tine.rotation.z = -sgn * 0.7;
        base.add(tine);
        root.add(base);
        const ear = ellipsoid(0.05, 0.12, 0.04, h.body, 8, 6);
        ear.position.set(sgn * 0.16, h.torsoY + h.hgt * 0.78, h.len * 0.6); ear.rotation.z = sgn * 0.5;
        root.add(ear);
      }
    },
  });
}

export function buildBoar() {
  return buildQuadruped({
    color: 0x4a3a30, dark: 0x352922,
    len: 1.5, bodyH: 0.75, wid: 0.7, legLen: 0.6, scale: 1,
    decorate: (root, h) => {
      const tuskMat = h.pool.make({ color: 0xe8e0c8, roughness: 0.5 });
      const mane = capsule(0.1, h.len * 0.6, h.pool.make({ color: 0x2a2018, roughness: 0.95 }));
      mane.rotation.x = Math.PI / 2; mane.position.set(0, h.torsoY + h.hgt * 0.6, 0.05); root.add(mane);
      for (const sgn of [-1, 1]) {
        const t = cone(0.045, 0.3, tuskMat, 6);
        t.position.set(sgn * 0.15, h.torsoY + h.hgt * 0.42, h.len * 0.9);
        t.rotation.x = -2.4; root.add(t);
      }
    },
  });
}

/* ---------------------------------------------------------------- monsters */
export function buildDireWolf() {
  return buildQuadruped({
    color: 0x3b3f47, dark: 0x24272d, tailColor: 0x2a2d33,
    len: 1.9, bodyH: 0.7, wid: 0.6, legLen: 0.95, scale: 1.55,
    decorate: (root, h) => {
      const eyeMat = h.pool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.5 });
      const earMat = h.pool.make({ color: 0x24272d, roughness: 0.9 });
      for (const sgn of [-1, 1]) {
        const ear = cone(0.1, 0.28, earMat, 6);
        ear.position.set(sgn * 0.16, h.torsoY + h.hgt * 0.95, h.len * 0.55); ear.rotation.z = sgn * 0.3;
        root.add(ear);
        const eye = ball(0.06, eyeMat, 8, 6);
        eye.position.set(sgn * 0.16, h.torsoY + h.hgt * 0.6, h.len * 0.82); root.add(eye);
      }
    },
  });
}

export function buildGolem() {
  const pool = new MatPool();
  const stone = pool.make({ color: 0x5b5750, roughness: 1.0, flatShading: true });
  const stone2 = pool.make({ color: 0x46433d, roughness: 1.0, flatShading: true });
  const core = pool.make({ color: 0x401a00, emissive: 0xff7a1e, emissiveIntensity: 1.4 });
  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root);

  // chunky faceted rock body (icosahedra, not cubes)
  const body = mesh(new THREE.IcosahedronGeometry(1.25, 0), stone);
  body.scale.set(1.0, 1.15, 0.8); body.position.y = 2.7; root.add(body);
  const chest = mesh(new THREE.IcosahedronGeometry(0.45, 0), core);
  chest.position.set(0, 2.7, 0.7); root.add(chest);
  const head = mesh(new THREE.IcosahedronGeometry(0.62, 0), stone2);
  head.position.y = 4.15; root.add(head);
  const eye = ball(0.12, core, 8, 6); eye.position.set(0, 4.2, 0.5); root.add(eye);

  const lLeg = limb(0.42, 1.7, stone2, 0.55, 1.7, 0); root.add(lLeg);
  const rLeg = limb(0.42, 1.7, stone2, -0.55, 1.7, 0); root.add(rLeg);
  const lArm = limb(0.34, 2.0, stone, 1.35, 3.5, 0); root.add(lArm);
  const rArm = limb(0.34, 2.0, stone, -1.35, 3.5, 0); root.add(rArm);
  for (const arm of [lArm, rArm]) {
    const fist = mesh(new THREE.IcosahedronGeometry(0.55, 0), stone); fist.position.y = -2.0; arm.add(fist);
  }

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, elapsed = 0 } = ctx;
    const sw = Math.sin(phase * 0.7);
    lLeg.rotation.x = sw * 0.4 * loco; rLeg.rotation.x = -sw * 0.4 * loco;
    lArm.rotation.x = -sw * 0.25 * loco;
    root.position.y = Math.abs(sw) * 0.06 * loco;
    if (attack > 0) {
      const a = attack;
      rArm.rotation.x = a < 0.4 ? lerp(0, -2.4, a / 0.4) : lerp(-2.4, 1.0, (a - 0.4) / 0.6);
    } else {
      rArm.rotation.x = sw * 0.25 * loco + Math.sin(elapsed) * 0.03;
    }
  };
  return finalize(g, flash, 4.7, animate);
}

export function buildFallenKnight() {
  const pool = new MatPool();
  const armorMat = pool.make({ color: 0x2b2f38, metalness: 0.8, roughness: 0.45 });
  const m = buildHumanoid({
    scale: 1.15, sword: true, shield: true,
    skin: 0x2b2f38, shirt: 0x33373f, pants: 0x24272d,
    helmet: true, helmetMat: armorMat,
  });
  // helmet crest + glowing visor
  const eyePool = new MatPool();
  const eyeMat = eyePool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.6 });
  const root = m.group.children[0];
  const crest = cone(0.08, 0.4, armorMat, 6); crest.position.set(0, 2.28, -0.02); root.add(crest);
  for (const sgn of [-1, 1]) {
    const eye = ball(0.045, eyeMat, 6, 5); eye.position.set(sgn * 0.09, 1.96, 0.22); root.add(eye);
  }
  const baseFlash = m.flash, eyeFlash = eyePool.flasher();
  m.flash = (a) => { baseFlash(a); eyeFlash(a); };
  return m;
}

export function buildSpider() {
  const pool = new MatPool();
  const body = pool.make({ color: 0x1d1a22, roughness: 0.7 });
  const eyeMat = pool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.4 });
  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root);

  const abd = ellipsoid(1.0, 0.8, 1.2, body, 14, 10); abd.position.set(0, 1.0, -0.7); root.add(abd);
  const ceph = ball(0.62, body, 12, 9); ceph.position.set(0, 1.0, 0.6); root.add(ceph);
  for (const sgn of [-1, 1]) {
    const eye = ball(0.09, eyeMat, 8, 6); eye.position.set(sgn * 0.2, 1.15, 1.05); root.add(eye);
    const eye2 = ball(0.06, eyeMat, 6, 5); eye2.position.set(sgn * 0.32, 1.05, 0.92); root.add(eye2);
  }

  const legs = [];
  for (let i = 0; i < 4; i++) {
    for (const sgn of [-1, 1]) {
      const ang = (i - 1.5) * 0.45;
      const leg = new THREE.Group();
      leg.position.set(sgn * 0.5, 1.0, Math.cos(ang) * 0.4 + (i - 1.5) * 0.3);
      const upper = capsule(0.09, 1.0, body);
      upper.position.set(sgn * 0.5, 0.1, 0);
      upper.rotation.z = sgn * (Math.PI / 2 - 0.4);
      leg.add(upper);
      const lower = capsule(0.07, 0.9, body); lower.position.set(sgn * 0.95, -0.4, 0); lower.rotation.z = sgn * 0.4;
      leg.add(lower);
      leg.rotation.y = sgn * ang;
      root.add(leg);
      legs.push({ leg, sgn, ph: i });
    }
  }

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0 } = ctx;
    for (const L of legs) {
      L.leg.rotation.x = Math.sin(phase * 1.5 + L.ph + (L.sgn > 0 ? Math.PI : 0)) * 0.4 * (0.4 + loco);
    }
    root.position.y = attack > 0 ? Math.sin(attack * Math.PI) * 0.4 : 0;
    ceph.rotation.x = attack > 0 ? -Math.sin(attack * Math.PI) * 0.5 : 0;
  };
  return finalize(g, flash, 2.0, animate);
}
