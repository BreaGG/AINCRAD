/* ===========================================================================
   Town — the Town of Beginnings. A walled settlement of timber-and-plaster
   houses around a fountain plaza, with a blacksmith's forge, a tavern and a
   stone chapel. Exposes spawn points and collision footprints.
   =========================================================================== */

import * as THREE from 'three';
import { TOWN } from '../core/Config.js';
import { rand, choose, TAU } from '../core/Utils.js';

/* A simple gable roof as a triangular prism (ridge runs along X). */
function gableRoof(w, d, h, material) {
  const hw = w / 2, hd = d / 2;
  const v = new Float32Array([
    -hw, 0, -hd,  hw, 0, -hd,  hw, 0, hd,  -hw, 0, hd, // 0..3 base
    -hw, h, 0,    hw, h, 0,                            // 4,5 ridge
  ]);
  const idx = [
    0, 1, 5, 0, 5, 4,   // slope -z
    2, 3, 4, 2, 4, 5,   // slope +z
    1, 2, 5,            // gable +x
    3, 0, 4,            // gable -x
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* A rounded rectangle footprint (in the XY shape plane). */
function roundedRectShape(w, d, r) {
  r = Math.min(r, w / 2, d / 2);
  const x = -w / 2, y = -d / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

/* A soft building block: rounded vertical corners + beveled top/bottom edges.
   Footprint is w (x) by d (z); extruded to height h with its base at y = 0. */
function roundedBuilding(w, d, h, r, material, bevel = 0.14) {
  const shape = roundedRectShape(w, d, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.1, h - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 3,
  });
  geo.rotateX(-Math.PI / 2);            // stand the prism upright (extrude -> +Y)
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0); // base at y = 0
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export class Town {
  constructor(terrain) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    this.obstacles = [];
    this.npcSpawns = [];
    this.flickerLights = [];

    this.cx = TOWN.x;
    this.cz = TOWN.z;
    this.baseY = terrain.getHeight(TOWN.x, TOWN.z);

    this._materials();
    this._buildPlaza();
    this._buildFountain();
    this._buildHouses();
    this._buildLandmarks();
    this._buildWall();
    this._buildLamps();
    this._scatterNpcSpawns();

    // player begins just inside the gate, looking in at the plaza
    this.playerSpawn = new THREE.Vector3(this.cx + 6, this.baseY, this.cz + 70);
  }

  _materials() {
    this.plaster = new THREE.MeshStandardMaterial({ color: 0xe8dcc2, roughness: 0.95 });
    this.plaster2 = new THREE.MeshStandardMaterial({ color: 0xd8c6a4, roughness: 0.95 });
    this.beam = new THREE.MeshStandardMaterial({ color: 0x5a3f29, roughness: 0.85 });
    this.roof = new THREE.MeshStandardMaterial({ color: 0x7d3b2e, roughness: 0.85, side: THREE.DoubleSide });
    this.roof2 = new THREE.MeshStandardMaterial({ color: 0x5f6b54, roughness: 0.85, side: THREE.DoubleSide });
    this.stone = new THREE.MeshStandardMaterial({ color: 0x8d8d86, roughness: 1.0 });
    this.stoneDark = new THREE.MeshStandardMaterial({ color: 0x6f6f68, roughness: 1.0 });
    this.window = new THREE.MeshStandardMaterial({
      color: 0x3a2c18, emissive: 0xffb24d, emissiveIntensity: 0.6, roughness: 0.4,
    });
    this.wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 });
  }

  _buildPlaza() {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(46, 40),
      new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 1.0 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(this.cx, this.baseY + 0.06, this.cz);
    disc.receiveShadow = true;
    this.group.add(disc);
  }

  _buildFountain() {
    const g = new THREE.Group();
    g.position.set(this.cx, this.baseY, this.cz);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(7, 7.6, 1.6, 24), this.stone);
    basin.position.y = 0.8; basin.castShadow = true; basin.receiveShadow = true;
    g.add(basin);
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(6.4, 6.4, 0.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x3a7f96, transparent: true, opacity: 0.8, roughness: 0.1 })
    );
    water.position.y = 1.5; g.add(water);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 3.4, 12), this.stoneDark);
    col.position.y = 3; col.castShadow = true; g.add(col);
    const top = new THREE.Mesh(new THREE.SphereGeometry(1.2, 12, 10), this.stone);
    top.position.y = 5; g.add(top);
    this.group.add(g);
    this.obstacles.push({ x: this.cx, z: this.cz, r: 8.2 });
  }

  _house(x, z, faceAngle) {
    const g = new THREE.Group();
    const gy = this.terrain.getHeight(x, z);
    g.position.set(x, gy, z);
    g.rotation.y = faceAngle;

    const w = rand(8, 12), d = rand(8, 11), wallH = rand(5, 7);
    const storeys = Math.random() < 0.35 ? 2 : 1;
    const H = wallH * storeys;
    const plaster = Math.random() < 0.5 ? this.plaster : this.plaster2;
    const roofMat = Math.random() < 0.6 ? this.roof : this.roof2;

    const walls = roundedBuilding(w, d, H, 0.8, plaster);
    g.add(walls);

    // a soft timber band between storeys (rounded, not a sharp box)
    if (storeys === 2) {
      const sill = roundedBuilding(w + 0.2, d + 0.2, 0.5, 0.25, this.beam);
      sill.position.y = wallH - 0.25; g.add(sill);
    }

    // roof with eaves + a rounded ridge cap
    const roofH = rand(2.6, 4);
    const r = gableRoof(w + 1.1, d + 1.1, roofH, roofMat);
    r.position.y = H;
    g.add(r);
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, w + 1.2, 8), this.beam);
    ridge.rotation.z = Math.PI / 2; ridge.position.y = H + roofH - 0.1; g.add(ridge);

    // door (on the facing side, +z)
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3, 0.3), this.wood);
    door.position.set(0, 1.5, d / 2 + 0.05); g.add(door);

    // windows
    for (const sx of [-1, 1]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.25), this.window);
      win.position.set(sx * (w / 4), wallH * 0.55, d / 2 + 0.04); g.add(win);
      if (storeys === 2) {
        const win2 = win.clone(); win2.position.y = wallH + wallH * 0.5; g.add(win2);
      }
    }

    // occasional chimney
    if (Math.random() < 0.6) {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3, 1.1), this.stoneDark);
      ch.position.set(rand(-w / 4, w / 4), H + roofH * 0.6, rand(-d / 4, d / 4));
      ch.castShadow = true; g.add(ch);
    }

    this.group.add(g);
    this.obstacles.push({ x, z, r: Math.max(w, d) / 2 + 0.4 });
    return g;
  }

  _buildHouses() {
    // two rings of dwellings around the plaza, each facing inward
    const rings = [{ r: 60, n: 8 }, { r: 86, n: 11 }];
    for (const ring of rings) {
      for (let i = 0; i < ring.n; i++) {
        const a = (i / ring.n) * TAU + (ring.r > 70 ? 0.28 : 0);
        const x = this.cx + Math.cos(a) * ring.r + rand(-3, 3);
        const z = this.cz + Math.sin(a) * ring.r + rand(-3, 3);
        // leave a corridor for the southern gate (facing +z)
        if (Math.abs(a - Math.PI / 2) < 0.34) continue;
        this._house(x, z, Math.atan2(this.cz - z, this.cx - x) + Math.PI / 2);
      }
    }
  }

  _buildLandmarks() {
    // ---- Blacksmith with a glowing forge ----
    const bx = this.cx - 64, bz = this.cz - 6;
    this._house(bx, bz, Math.PI / 2);
    const forgeY = this.terrain.getHeight(bx + 7, bz);
    const forge = roundedBuilding(3, 3, 2.4, 0.6, this.stoneDark);
    forge.position.set(bx + 8, forgeY, bz);
    this.group.add(forge);
    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff5a1e, emissive: 0xff5a1e, emissiveIntensity: 1.8 })
    );
    ember.scale.set(1, 0.6, 1);
    ember.position.set(bx + 8, forgeY + 1.7, bz);
    this.group.add(ember);
    const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 0.7), this.stoneDark);
    anvil.position.set(bx + 6, forgeY + 0.7, bz + 3); anvil.castShadow = true;
    this.group.add(anvil);
    const forgeLight = new THREE.PointLight(0xff6a2a, 2.2, 26, 2);
    forgeLight.position.set(bx + 8, forgeY + 2.4, bz);
    this.group.add(forgeLight);
    this.flickerLights.push({ light: forgeLight, base: 2.2, mesh: ember });
    this.obstacles.push({ x: bx + 8, z: bz, r: 2.5 });

    // ---- Tavern (larger, with a hanging sign) ----
    const tx = this.cx + 58, tz = this.cz - 30;
    const tav = this._house(tx, tz, -Math.PI / 2);
    tav.scale.set(1.4, 1.25, 1.4);
    const signPost = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 0.3), this.beam);
    signPost.position.set(tx, this.terrain.getHeight(tx, tz) + 2, tz + 8);
    this.group.add(signPost);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(3, 1.6, 0.2),
      new THREE.MeshStandardMaterial({ color: 0x3a2c18, roughness: 0.8 }));
    sign.position.set(tx + 1.3, this.terrain.getHeight(tx, tz) + 3, tz + 8);
    this.group.add(sign);

    // ---- Chapel with spire ----
    const cxp = this.cx - 4, czp = this.cz - 92;
    const cgy = this.terrain.getHeight(cxp, czp);
    const chapel = roundedBuilding(14, 22, 12, 1.3, this.stone);
    chapel.position.set(cxp, cgy, czp);
    this.group.add(chapel);
    const cRoof = gableRoof(15, 23, 6, this.roof2);
    cRoof.position.set(cxp, cgy + 12, czp);
    this.group.add(cRoof);
    const tower = roundedBuilding(6, 6, 20, 1.1, this.stone);
    tower.position.set(cxp, cgy, czp + 11);
    this.group.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(4.6, 9, 6), this.roof);
    spire.position.set(cxp, cgy + 24.5, czp + 11);
    this.group.add(spire);
    // rose window
    const rose = new THREE.Mesh(new THREE.CircleGeometry(1.8, 16),
      new THREE.MeshStandardMaterial({ color: 0x2a2030, emissive: 0x8fb6ff, emissiveIntensity: 0.5 }));
    rose.position.set(cxp, cgy + 8, czp + 11.05);
    this.group.add(rose);
    this.obstacles.push({ x: cxp, z: czp, r: 13 });
    this.obstacles.push({ x: cxp, z: czp + 11, r: 4 });

    // ---- Market stalls near the plaza ----
    const awn = [0xb24b3a, 0x3a6db2, 0x4aa05a, 0xc7a23a];
    for (let i = 0; i < 5; i++) {
      const a = rand(0, TAU), rr = rand(20, 30);
      const sx = this.cx + Math.cos(a) * rr, sz = this.cz + Math.sin(a) * rr;
      const sgy = this.terrain.getHeight(sx, sz);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 1.6), this.wood);
      counter.position.set(sx, sgy + 0.55, sz); counter.castShadow = true;
      this.group.add(counter);
      const awnMesh = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 2.2),
        new THREE.MeshStandardMaterial({ color: choose(awn), roughness: 0.8 }));
      awnMesh.position.set(sx, sgy + 2.6, sz); awnMesh.rotation.x = 0.18;
      this.group.add(awnMesh);
      for (const sgn of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), this.beam);
        post.position.set(sx + sgn * 1.6, sgy + 1.3, sz - 0.9);
        this.group.add(post);
      }
      this.obstacles.push({ x: sx, z: sz, r: 2 });
    }
  }

  _buildWall() {
    const R = TOWN.wallRadius;
    const seg = 56;
    const wallMat = this.stone;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      // gate gap to the south (+z)
      if (Math.abs(((a - Math.PI / 2 + Math.PI) % TAU) - Math.PI) < 0.22) continue;
      const x = this.cx + Math.cos(a) * R;
      const z = this.cz + Math.sin(a) * R;
      const gy = this.terrain.getHeight(x, z);
      const block = new THREE.Mesh(new THREE.BoxGeometry(R * TAU / seg + 0.6, 6, 3), wallMat);
      block.position.set(x, gy + 3, z);
      block.rotation.y = -a + Math.PI / 2;
      block.castShadow = true; block.receiveShadow = true;
      this.group.add(block);
      // overlapping collision circles make the ring solid except at the gate
      this.obstacles.push({ x, z, r: 6.5 });
    }
    // gate towers
    for (const sgn of [-1, 1]) {
      const a = Math.PI / 2 + sgn * 0.24;
      const x = this.cx + Math.cos(a) * R, z = this.cz + Math.sin(a) * R;
      const gy = this.terrain.getHeight(x, z);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 12, 12), this.stone);
      t.position.set(x, gy + 6, z); t.castShadow = true; t.receiveShadow = true;
      this.group.add(t);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4, 12), this.roof2);
      cap.position.set(x, gy + 14, z); this.group.add(cap);
      this.obstacles.push({ x, z, r: 3.8 });
    }
  }

  _buildLamps() {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3;
      const x = this.cx + Math.cos(a) * 40, z = this.cz + Math.sin(a) * 40;
      const gy = this.terrain.getHeight(x, z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 4.5, 8), this.beam);
      post.position.set(x, gy + 2.25, z); post.castShadow = true;
      this.group.add(post);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8),
        new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffcf7a, emissiveIntensity: 1.4 }));
      lamp.position.set(x, gy + 4.7, z);
      this.group.add(lamp);
    }
  }

  _scatterNpcSpawns() {
    for (let i = 0; i < 40; i++) {
      const a = rand(0, TAU), r = rand(6, TOWN.wallRadius - 14);
      this.npcSpawns.push(new THREE.Vector3(
        this.cx + Math.cos(a) * r, 0, this.cz + Math.sin(a) * r
      ));
    }
  }

  update(dt, elapsed) {
    for (const f of this.flickerLights) {
      const k = 0.75 + Math.sin(elapsed * 9 + f.base) * 0.12 + Math.random() * 0.1;
      f.light.intensity = f.base * k;
      if (f.mesh) f.mesh.material.emissiveIntensity = 1.2 + k * 0.6;
    }
  }
}
