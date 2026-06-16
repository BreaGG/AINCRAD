/* ===========================================================================
   Aincrad — the floating fortress itself: colossal metallic pillars that
   hold up the floor above, an underside ceiling lost in haze, and the distant
   outer wall that encloses this self-contained world.
   =========================================================================== */

import * as THREE from 'three';
import { WORLD } from '../core/Config.js';
import { rand } from '../core/Utils.js';

export class Aincrad {
  constructor(terrain) {
    this.terrain = terrain;
    this.group = new THREE.Group();
    this.obstacles = []; // {x, z, r} for player collision

    this._materials();
    this._buildPillars();
    this._buildCeiling();
    this._buildOuterWall();
  }

  _materials() {
    this.steel = new THREE.MeshStandardMaterial({
      color: 0x4a5260, metalness: 0.85, roughness: 0.42,
    });
    this.steelDark = new THREE.MeshStandardMaterial({
      color: 0x2c323d, metalness: 0.8, roughness: 0.55,
    });
    this.seam = new THREE.MeshStandardMaterial({
      color: 0x16323b, emissive: 0x6fe3ff, emissiveIntensity: 0.9, roughness: 0.5, metalness: 0.6,
    });
  }

  _buildPillars() {
    const spots = [
      [330, 360], [-390, 210], [270, -430],
      [-320, -540], [500, -120], [-540, -260], [120, 560],
    ];
    for (const [x, z] of spots) {
      this.group.add(this._pillar(x, z));
      this.obstacles.push({ x, z, r: 46 });
    }
  }

  _pillar(x, z) {
    const g = new THREE.Group();
    const baseY = this.terrain.getHeight(x, z) - 4;
    const top = WORLD.ceilingY;
    const height = top - baseY;

    // main tapering shaft
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(24, 34, height, 18, 1, true),
      this.steel
    );
    shaft.position.y = baseY + height / 2;
    g.add(shaft);

    // inner core so the open-ended shaft never shows through
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(20, 28, height, 12),
      this.steelDark
    );
    core.position.y = baseY + height / 2;
    g.add(core);

    // flared foot
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(36, 58, 26, 18), this.steelDark);
    foot.position.y = baseY + 13;
    g.add(foot);

    // buttress fins around the base
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const fin = new THREE.Mesh(new THREE.BoxGeometry(8, 70, 26), this.steel);
      fin.position.set(Math.cos(a) * 40, baseY + 35, Math.sin(a) * 40);
      fin.rotation.y = -a;
      g.add(fin);
    }

    // glowing seam rings climbing the shaft (fade out into the mist above)
    for (let y = baseY + 40; y < top - 30; y += 70) {
      const r = THREE.MathUtils.lerp(33, 24, (y - baseY) / height);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.6, 0.9, 6, 28), this.seam);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      g.add(ring);
    }

    // vertical light seams
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(1.2, height * 0.9, 1.2), this.seam);
      seam.position.set(Math.cos(a) * 29, baseY + height / 2, Math.sin(a) * 29);
      g.add(seam);
    }

    return g;
  }

  _buildCeiling() {
    // underside of the next floor — a vast dark grid far overhead
    const cv = document.createElement('canvas');
    cv.width = cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#11151c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(120,150,170,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(40, 40);

    const mat = new THREE.MeshStandardMaterial({
      map: tex, color: 0x2a3038, roughness: 0.9, metalness: 0.3,
      emissive: 0x223040, emissiveIntensity: 0.25,
      side: THREE.DoubleSide, fog: true,
    });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.size * 2.2, WORLD.size * 2.2), mat);
    ceil.rotation.x = Math.PI / 2; // face downward
    ceil.position.y = WORLD.ceilingY;
    this.group.add(ceil);

    // sparse structural ribs hanging just below the ceiling
    const ribMat = this.steelDark;
    for (let i = 0; i < 10; i++) {
      const rib = new THREE.Mesh(
        new THREE.BoxGeometry(rand(40, 90), 24, WORLD.size * 1.6),
        ribMat
      );
      rib.position.set(rand(-WORLD.half, WORLD.half), WORLD.ceilingY - 22, rand(-WORLD.half, WORLD.half));
      rib.rotation.y = rand(0, Math.PI);
      this.group.add(rib);
    }
  }

  _buildOuterWall() {
    // the far enclosing wall of the floor, mostly drowned in haze
    const r = WORLD.half + 120;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x6b6253, roughness: 1.0, metalness: 0.0, side: THREE.BackSide,
    });
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 360, 64, 1, true), mat);
    wall.position.y = 120;
    this.group.add(wall);
  }
}
