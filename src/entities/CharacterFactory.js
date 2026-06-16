/* ===========================================================================
   CharacterFactory — builds every living thing (player, townsfolk, wildlife
   and monsters) from primitive geometry, each with a self-contained animation
   function and a hit-flash helper. No external model assets required.
   =========================================================================== */

import * as THREE from 'three';
import { rand, choose, lerp, clamp, TAU } from '../core/Utils.js';

const RED = new THREE.Color(0xff3020);

function box(w, h, d, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

/* A limb that hangs from a joint so rotating the pivot swings it naturally. */
function limb(w, h, d, mat, jx, jy, jz) {
  const pivot = new THREE.Group();
  pivot.position.set(jx, jy, jz);
  const mesh = box(w, h, d, mat);
  mesh.position.y = -h / 2;
  pivot.add(mesh);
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
    return (a) => {
      for (const m of mats) m.emissive.copy(m.userData.baseEmissive).lerp(RED, a);
    };
  }
}

function finalize(group, flash, height, animate) {
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { group, flash, height, animate };
}

/* ---------------------------------------------------------------- weapons */
function makeSword(pool, scale = 1) {
  const g = new THREE.Group();
  const steel = pool.make({ color: 0xcfd6dd, metalness: 0.9, roughness: 0.3 });
  const gold = pool.make({ color: 0xb9962e, metalness: 0.8, roughness: 0.4 });
  const blade = box(0.09 * scale, 1.15 * scale, 0.2 * scale, steel);
  blade.position.y = 0.62 * scale; g.add(blade);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.1 * scale, 0.25 * scale, 4), steel);
  tip.position.y = 1.27 * scale; g.add(tip);
  const guard = box(0.5 * scale, 0.09 * scale, 0.12 * scale, gold);
  guard.position.y = 0.04 * scale; g.add(guard);
  const hilt = box(0.08 * scale, 0.35 * scale, 0.08 * scale, gold);
  hilt.position.y = -0.16 * scale; g.add(hilt);
  return g;
}

function makeShield(pool, scale = 1) {
  const g = new THREE.Group();
  const wood = pool.make({ color: 0x6a4a2c, roughness: 0.8 });
  const rim = pool.make({ color: 0xb9b3a6, metalness: 0.7, roughness: 0.4 });
  const body = box(0.7 * scale, 0.95 * scale, 0.12 * scale, wood);
  g.add(body);
  const boss = new THREE.Mesh(new THREE.SphereGeometry(0.13 * scale, 10, 8), rim);
  boss.position.z = 0.08 * scale; g.add(boss);
  return g;
}

/* ---------------------------------------------------------------- humanoid */
export function buildHumanoid(opts = {}) {
  const pool = new MatPool();
  const skin = pool.make({ color: opts.skin ?? 0xd8a878, roughness: 0.8 });
  const shirt = pool.make({ color: opts.shirt ?? choose([0x4a6b8a, 0x7a4a3a, 0x4a7a4a, 0x6a5a8a]), roughness: 0.85 });
  const pants = pool.make({ color: opts.pants ?? 0x3a3530, roughness: 0.9 });
  const hairC = pool.make({ color: opts.hair ?? choose([0x2a1a10, 0x5a3a1a, 0x101010, 0x8a7a5a]), roughness: 0.9 });
  const s = opts.scale ?? 1;

  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root); // bobbing root
  root.scale.setScalar(s);

  const torso = box(0.7, 0.9, 0.4, shirt); torso.position.y = 1.32; root.add(torso);
  const hips = box(0.66, 0.3, 0.4, pants); hips.position.y = 0.92; root.add(hips);
  const head = box(0.44, 0.44, 0.44, skin); head.position.y = 1.92; root.add(head);
  const hair = box(0.5, 0.2, 0.5, hairC); hair.position.y = 2.12; root.add(hair);
  if (opts.helmet) { hair.visible = false; head.material = opts.helmetMat || hairC; }

  const lLeg = limb(0.24, 0.95, 0.28, pants, 0.18, 0.92, 0); root.add(lLeg);
  const rLeg = limb(0.24, 0.95, 0.28, pants, -0.18, 0.92, 0); root.add(rLeg);
  const lArm = limb(0.2, 0.82, 0.24, shirt, 0.46, 1.7, 0); root.add(lArm);
  const rArm = limb(0.2, 0.82, 0.24, shirt, -0.46, 1.7, 0); root.add(rArm);

  if (opts.sword) {
    const sw = makeSword(pool, 1);
    sw.position.y = -0.82; sw.rotation.x = -0.2;
    rArm.add(sw);
  }
  if (opts.shield) {
    const sh = makeShield(pool, 1);
    sh.position.set(0, -0.6, 0.16); sh.rotation.x = 1.5;
    lArm.add(sh);
  }
  if (opts.cloak) {
    const cloak = box(0.78, 1.1, 0.12, pool.make({ color: opts.cloak, roughness: 0.85 }));
    cloak.position.set(0, 1.2, -0.28); root.add(cloak);
  }

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, guard = 0, elapsed = 0 } = ctx;
    const sw = Math.sin(phase);
    lLeg.rotation.x = sw * 0.6 * loco;
    rLeg.rotation.x = -sw * 0.6 * loco;
    lArm.rotation.x = -sw * 0.5 * loco;
    lArm.rotation.z = 0;
    rArm.rotation.z = 0;
    torso.rotation.y = 0;
    root.position.y = Math.abs(Math.sin(phase)) * 0.05 * loco + Math.sin(elapsed * 1.6) * 0.01;

    // right arm: attack overrides, else guard, else walk swing
    if (attack > 0) {
      let a = attack;
      let swing = a < 0.3 ? lerp(0.2, -2.1, a / 0.3) : lerp(-2.1, 1.3, (a - 0.3) / 0.7);
      rArm.rotation.x = swing;
      rArm.rotation.z = -0.35;
      torso.rotation.y = lerp(0.35, -0.45, a);
    } else {
      rArm.rotation.x = sw * 0.5 * loco;
    }
    if (guard > 0 && attack <= 0) {
      lArm.rotation.x = lerp(lArm.rotation.x, -1.5, guard);
      lArm.rotation.z = lerp(0, 0.4, guard);
    }
  };

  const height = 2.3 * s;
  return finalize(g, flash, height, animate);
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
  const torso = box(wid, hgt, len, body); torso.position.y = opts.legLen ?? 0.85; root.add(torso);
  const torsoY = torso.position.y;

  // neck + head toward +z (front)
  const neck = box(wid * 0.6, hgt * 0.6, len * 0.35, body);
  neck.position.set(0, torsoY + hgt * 0.4, len * 0.5);
  neck.rotation.x = -0.5; root.add(neck);
  const head = box(wid * 0.6, hgt * 0.55, len * 0.4, body);
  head.position.set(0, torsoY + hgt * 0.6, len * 0.62 + 0.1); root.add(head);

  const legLen = opts.legLen ?? 0.85;
  const lw = wid * 0.26;
  const fl = limb(lw, legLen, lw, dark, wid * 0.32, legLen, len * 0.34);
  const fr = limb(lw, legLen, lw, dark, -wid * 0.32, legLen, len * 0.34);
  const bl = limb(lw, legLen, lw, dark, wid * 0.32, legLen, -len * 0.34);
  const br = limb(lw, legLen, lw, dark, -wid * 0.32, legLen, -len * 0.34);
  root.add(fl, fr, bl, br);

  const tail = limb(lw * 0.7, len * 0.4, lw * 0.7, opts.tailColor ? pool.make({ color: opts.tailColor, roughness: 0.85 }) : body, 0, torsoY + hgt * 0.3, -len * 0.5);
  tail.rotation.x = 0.8; root.add(tail);

  opts.decorate?.(root, { box, pool, torsoY, head, len, hgt, wid });

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, elapsed = 0 } = ctx;
    const a = Math.sin(phase), b = Math.sin(phase + Math.PI);
    fl.rotation.x = a * 0.7 * loco;
    br.rotation.x = a * 0.7 * loco;
    fr.rotation.x = b * 0.7 * loco;
    bl.rotation.x = b * 0.7 * loco;
    root.position.y = Math.abs(a) * 0.04 * loco;
    tail.rotation.z = Math.sin(elapsed * 4) * 0.2;
    head.rotation.x = attack > 0 ? lerp(0, 0.9, Math.sin(attack * Math.PI)) : 0;
  };

  const height = (torsoY + hgt) * s + 0.4;
  return finalize(g, flash, height, animate);
}

export function buildDeer() {
  return buildQuadruped({
    color: 0xa9794a, dark: 0x8a6038, tailColor: 0xf0e8d8,
    len: 1.5, bodyH: 0.6, wid: 0.5, legLen: 1.0, scale: 1,
    decorate: (root, h) => {
      const ant = h.pool.make({ color: 0x6a5436, roughness: 0.9 });
      for (const sgn of [-1, 1]) {
        const base = limb(0.07, 0.5, 0.07, ant, sgn * 0.12, h.torsoY + h.hgt * 0.9, h.len * 0.62);
        base.rotation.set(-0.3, 0, sgn * 0.4);
        const tine = box(0.06, 0.3, 0.06, ant); tine.position.set(0, -0.4, 0); tine.rotation.z = -sgn * 0.7;
        base.add(tine);
        root.add(base);
      }
    },
  });
}

export function buildBoar() {
  return buildQuadruped({
    color: 0x4a3a30, dark: 0x352922,
    len: 1.5, bodyH: 0.75, wid: 0.7, legLen: 0.6, scale: 1,
    decorate: (root, h) => {
      const tusk = h.pool.make({ color: 0xe8e0c8, roughness: 0.5 });
      const mane = box(0.1, 0.4, h.len * 0.5, h.pool.make({ color: 0x2a2018, roughness: 0.95 }));
      mane.position.set(0, h.torsoY + h.hgt * 0.55, 0.05); root.add(mane);
      for (const sgn of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), tusk);
        t.position.set(sgn * 0.15, h.torsoY + h.hgt * 0.4, h.len * 0.7);
        t.rotation.x = -2.4; root.add(t);
      }
    },
  });
}

/* ---------------------------------------------------------------- monsters */
export function buildDireWolf() {
  const m = buildQuadruped({
    color: 0x3b3f47, dark: 0x24272d, tailColor: 0x2a2d33,
    len: 1.9, bodyH: 0.7, wid: 0.6, legLen: 0.95, scale: 1.55,
    decorate: (root, h) => {
      const eyeMat = h.pool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.5 });
      for (const sgn of [-1, 1]) {
        const ear = box(0.12, 0.3, 0.06, h.pool.make({ color: 0x24272d, roughness: 0.9 }));
        ear.position.set(sgn * 0.16, h.torsoY + h.hgt * 0.95, h.len * 0.58); ear.rotation.z = sgn * 0.3;
        root.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), eyeMat);
        eye.position.set(sgn * 0.16, h.torsoY + h.hgt * 0.62, h.len * 0.78); root.add(eye);
      }
    },
  });
  return m;
}

export function buildGolem() {
  const pool = new MatPool();
  const stone = pool.make({ color: 0x5b5750, roughness: 1.0, flatShading: true });
  const stone2 = pool.make({ color: 0x46433d, roughness: 1.0, flatShading: true });
  const core = pool.make({ color: 0x401a00, emissive: 0xff7a1e, emissiveIntensity: 1.4 });
  const s = 1;
  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root); root.scale.setScalar(s);

  const body = box(2.0, 2.2, 1.4, stone); body.position.y = 2.6; root.add(body);
  const cracks = box(0.5, 1.2, 0.2, core); cracks.position.set(0, 2.6, 0.72); root.add(cracks);
  const head = box(1.0, 0.9, 1.0, stone2); head.position.y = 4.1; root.add(head);
  const eye = box(0.6, 0.18, 0.1, core); eye.position.set(0, 4.15, 0.5); root.add(eye);

  const lLeg = limb(0.7, 1.6, 0.8, stone2, 0.55, 1.6, 0); root.add(lLeg);
  const rLeg = limb(0.7, 1.6, 0.8, stone2, -0.55, 1.6, 0); root.add(rLeg);
  const lArm = limb(0.6, 2.0, 0.7, stone, 1.3, 3.4, 0); root.add(lArm);
  const rArm = limb(0.6, 2.0, 0.7, stone, -1.3, 3.4, 0); root.add(rArm);
  const lFist = box(0.9, 0.8, 0.9, stone); lFist.position.y = -2.0; lArm.add(lFist);
  const rFist = box(0.9, 0.8, 0.9, stone); rFist.position.y = -2.0; rArm.add(rFist);

  const flash = pool.flasher();
  const animate = (ctx) => {
    const { phase = 0, loco = 0, attack = 0, elapsed = 0 } = ctx;
    const sw = Math.sin(phase * 0.7);
    lLeg.rotation.x = sw * 0.4 * loco;
    rLeg.rotation.x = -sw * 0.4 * loco;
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
  const armor = pool.make({ color: 0x2b2f38, metalness: 0.8, roughness: 0.45 });
  const armorMat = armor;
  const m = buildHumanoid({
    scale: 1.15, sword: true, shield: true,
    skin: 0x2b2f38, shirt: 0x33373f, pants: 0x24272d,
    helmet: true, helmetMat: armorMat,
  });
  // glowing eye slit + plume on the helmet
  const eyePool = new MatPool();
  const eyeMat = eyePool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.6 });
  const slit = box(0.34, 0.07, 0.05, eyeMat);
  slit.position.set(0, 1.92, 0.23);
  m.group.children[0].add(slit);
  // chain the eye flasher into the model flasher
  const baseFlash = m.flash;
  const eyeFlash = eyePool.flasher();
  m.flash = (a) => { baseFlash(a); eyeFlash(a); };
  return m;
}

export function buildSpider() {
  const pool = new MatPool();
  const body = pool.make({ color: 0x1d1a22, roughness: 0.7 });
  const joint = pool.make({ color: 0x12101a, roughness: 0.8 });
  const eyeMat = pool.make({ color: 0x200000, emissive: 0xff2a18, emissiveIntensity: 1.4 });
  const s = 1;
  const g = new THREE.Group();
  const root = new THREE.Group(); g.add(root); root.scale.setScalar(s);

  const abd = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 10), body);
  abd.scale.set(1, 0.8, 1.2); abd.position.set(0, 1.0, -0.7); root.add(abd);
  const ceph = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), body);
  ceph.position.set(0, 1.0, 0.6); root.add(ceph);
  for (const sgn of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeMat);
    eye.position.set(sgn * 0.2, 1.15, 1.05); root.add(eye);
  }

  const legs = [];
  for (let i = 0; i < 4; i++) {
    for (const sgn of [-1, 1]) {
      const ang = (i - 1.5) * 0.45;
      const hipx = sgn * 0.5, hipz = Math.cos(ang) * 0.4 + (i - 1.5) * 0.3;
      const leg = new THREE.Group();
      leg.position.set(hipx, 1.0, hipz);
      const upper = box(0.12, 0.12, 1.0, joint);
      upper.position.set(sgn * 0.5, 0.1, 0); upper.rotation.z = sgn * 0.5;
      leg.add(upper);
      const lower = box(0.1, 0.9, 0.1, joint);
      lower.position.set(sgn * 0.95, -0.4, 0); lower.rotation.z = sgn * 0.4;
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
