/* ===========================================================================
   Nature — instanced forests, boulders, bushes and a field of swaying grass
   that clothes the grasslands. Heavy use of InstancedMesh keeps it cheap.
   =========================================================================== */

import * as THREE from 'three';
import { WORLD } from '../core/Config.js';
import { rand, choose, TAU, clamp } from '../core/Utils.js';

function crossPlanes(w, h) {
  const positions = new Float32Array([
    -w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0,
    0, 0, -w / 2, 0, 0, w / 2, 0, h, w / 2, 0, h, -w / 2,
  ]);
  const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1]);
  const index = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function grassTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  for (let i = 0; i < 7; i++) {
    const x = 8 + i * 7 + rand(-2, 2);
    const g = ctx.createLinearGradient(0, 64, 0, 10);
    g.addColorStop(0, '#33491c');
    g.addColorStop(1, '#7fa23e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.quadraticCurveTo(x + rand(-6, 6), 30, x + rand(-3, 3), rand(6, 20));
    ctx.lineTo(x + 2.4, rand(8, 22));
    ctx.quadraticCurveTo(x + 3, 34, x + 3.5, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Nature {
  constructor(terrain, exclusions = []) {
    this.terrain = terrain;
    this.exclusions = exclusions;
    this.group = new THREE.Group();
    this.obstacles = [];
    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();

    this._buildBroadleaf();
    this._buildPines();
    this._buildRocks();
    this._buildBushes();
    this._buildGrass();

    // ensure every instanced buffer is uploaded on the first frame
    this.group.traverse((o) => {
      if (o.isInstancedMesh) {
        o.instanceMatrix.needsUpdate = true;
        if (o.instanceColor) o.instanceColor.needsUpdate = true;
      }
    });
  }

  _excluded(x, z, pad = 0) {
    for (const e of this.exclusions) {
      if (Math.hypot(x - e.x, z - e.z) < e.r + pad) return true;
    }
    return false;
  }

  _placements(count, { maxSlope = 0.7, minH = 0.6, pad = 4, tries = 4 } = {}) {
    const out = [];
    for (let i = 0; i < count; i++) {
      for (let t = 0; t < tries; t++) {
        const x = rand(-WORLD.half + 20, WORLD.half - 20);
        const z = rand(-WORLD.half + 20, WORLD.half - 20);
        const y = this.terrain.getHeight(x, z);
        if (y < WORLD.waterLevel + minH) continue;
        if (this.terrain.getSlope(x, z) > maxSlope) continue;
        if (this._excluded(x, z, pad)) continue;
        out.push({ x, y, z });
        break;
      }
    }
    return out;
  }

  _buildBroadleaf() {
    const spots = this._placements(700, { maxSlope: 0.55, pad: 5 });
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.5, 4, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3f29, roughness: 0.95 });
    const foliGeo = new THREE.IcosahedronGeometry(2.6, 0);
    const foliMat = new THREE.MeshStandardMaterial({ color: 0x4f7030, roughness: 0.95, flatShading: true });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const foliage = new THREE.InstancedMesh(foliGeo, foliMat, spots.length);
    foliage.instanceColor = null;
    trunks.castShadow = foliage.castShadow = true;

    const d = this._dummy;
    spots.forEach((p, i) => {
      const s = rand(0.8, 1.5);
      d.position.set(p.x, p.y + 2 * s, p.z);
      d.rotation.set(0, rand(0, TAU), 0);
      d.scale.set(s, s, s);
      d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);

      d.position.set(p.x, p.y + 4 * s + 0.6, p.z);
      d.rotation.set(rand(0, 0.4), rand(0, TAU), rand(0, 0.4));
      d.scale.set(s * rand(0.9, 1.25), s * rand(0.9, 1.2), s * rand(0.9, 1.25));
      d.updateMatrix();
      foliage.setMatrixAt(i, d.matrix);
      this._color.setHSL(0.25 + rand(-0.03, 0.05), 0.45, rand(0.28, 0.42));
      foliage.setColorAt(i, this._color);
    });
    this.group.add(trunks, foliage);
  }

  _buildPines() {
    const spots = this._placements(420, { maxSlope: 0.75, pad: 4 });
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.4, 5, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3320, roughness: 0.95 });
    const coneGeo = new THREE.ConeGeometry(2.4, 7, 7);
    const coneMat = new THREE.MeshStandardMaterial({ color: 0x2f4a26, roughness: 0.95, flatShading: true });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
    const cones = new THREE.InstancedMesh(coneGeo, coneMat, spots.length);
    trunks.castShadow = cones.castShadow = true;

    const d = this._dummy;
    spots.forEach((p, i) => {
      const s = rand(0.8, 1.6);
      d.position.set(p.x, p.y + 2.5 * s, p.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(s, s, s); d.updateMatrix();
      trunks.setMatrixAt(i, d.matrix);

      d.position.set(p.x, p.y + 6 * s, p.z);
      d.rotation.set(0, rand(0, TAU), 0);
      d.scale.set(s, s * rand(0.9, 1.2), s); d.updateMatrix();
      cones.setMatrixAt(i, d.matrix);
      this._color.setHSL(0.3, 0.4, rand(0.2, 0.3));
      cones.setColorAt(i, this._color);
    });
    this.group.add(trunks, cones);
  }

  _buildRocks() {
    const spots = this._placements(260, { maxSlope: 1.5, minH: -2, pad: 3 });
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x76726a, roughness: 1.0, flatShading: true });
    const rocks = new THREE.InstancedMesh(geo, mat, spots.length);
    rocks.castShadow = rocks.receiveShadow = true;
    const d = this._dummy;
    spots.forEach((p, i) => {
      const s = rand(0.6, 4.2);
      d.position.set(p.x, p.y + s * 0.4, p.z);
      d.rotation.set(rand(0, TAU), rand(0, TAU), rand(0, TAU));
      d.scale.set(s, s * rand(0.6, 1), s * rand(0.8, 1.2));
      d.updateMatrix();
      rocks.setMatrixAt(i, d.matrix);
      this._color.setHSL(0.08, 0.05, rand(0.34, 0.5));
      rocks.setColorAt(i, this._color);
      if (s > 2.6) this.obstacles.push({ x: p.x, z: p.z, r: s * 0.8 });
    });
    this.group.add(rocks);
  }

  _buildBushes() {
    const spots = this._placements(360, { maxSlope: 0.6, pad: 3 });
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0x46632c, roughness: 1, flatShading: true });
    const bushes = new THREE.InstancedMesh(geo, mat, spots.length);
    bushes.castShadow = true;
    const d = this._dummy;
    spots.forEach((p, i) => {
      const s = rand(0.7, 1.6);
      d.position.set(p.x, p.y + s * 0.5, p.z);
      d.rotation.set(0, rand(0, TAU), 0);
      d.scale.set(s * 1.3, s, s * 1.3); d.updateMatrix();
      bushes.setMatrixAt(i, d.matrix);
      this._color.setHSL(0.27, 0.4, rand(0.24, 0.34));
      bushes.setColorAt(i, this._color);
    });
    this.group.add(bushes);
  }

  _buildGrass() {
    const count = 9000;
    const geo = crossPlanes(1.1, 1.0);
    const tex = grassTexture();
    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaMap: tex, alphaTest: 0.45, side: THREE.DoubleSide,
      roughness: 1.0, color: 0x9fbf6a,
    });
    this.grass = new THREE.InstancedMesh(geo, mat, count);
    this.grass.castShadow = false;
    this.grass.receiveShadow = false;
    const d = this._dummy;
    let n = 0;
    for (let i = 0; i < count * 3 && n < count; i++) {
      const x = rand(-WORLD.half + 10, WORLD.half - 10);
      const z = rand(-WORLD.half + 10, WORLD.half - 10);
      const y = this.terrain.getHeight(x, z);
      if (y < WORLD.waterLevel + 0.5) continue;
      if (this.terrain.getSlope(x, z) > 0.6) continue;
      if (this._excluded(x, z, 2)) continue;
      const s = rand(0.7, 1.7);
      d.position.set(x, y, z);
      d.rotation.set(0, rand(0, TAU), 0);
      d.scale.set(s, s * rand(0.8, 1.4), s);
      d.updateMatrix();
      this.grass.setMatrixAt(n, d.matrix);
      this._color.setHSL(0.22 + rand(-0.02, 0.06), 0.45, rand(0.36, 0.5));
      this.grass.setColorAt(n, this._color);
      n++;
    }
    this.grass.count = n;
    this.group.add(this.grass);

    // gentle wind sway applied to the whole field via a vertex offset
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         float sway = sin(uTime * 1.6 + instanceMatrix[3].x * 0.5 + instanceMatrix[3].z * 0.5);
         transformed.x += sway * uv.y * 0.25;`
      );
      mat.userData.shader = shader;
    };
  }

  update(dt, elapsed) {
    const shader = this.grass?.material.userData.shader;
    if (shader) shader.uniforms.uTime.value = elapsed;
  }
}
