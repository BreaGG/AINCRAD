/* ===========================================================================
   Terrain — rolling grasslands, carved river valleys and a flattened town
   plaza. A single shared height function keeps every object grounded.
   =========================================================================== */

import * as THREE from 'three';
import { WORLD, TOWN } from '../core/Config.js';
import { fbm, lerp, smoothstep, clamp } from '../core/Utils.js';

/* The river meanders across the floor; its centre-line is a function of x. */
export function riverCenter(x) {
  return 70 * Math.sin(x * 0.0032) + 28 * Math.sin(x * 0.011 + 1.3);
}

/* Authoritative ground height for any world coordinate. */
export function heightAt(x, z) {
  let h = WORLD.baseHeight;
  h += (fbm(x * 0.0015, z * 0.0015, 4) * 0.5 + 0.45) * 64; // broad rolling hills
  h += fbm(x * 0.006, z * 0.006, 3) * 9;                   // medium undulation
  h += fbm(x * 0.028, z * 0.028, 2) * 1.8;                 // fine detail

  // Carve the river bed below the water line.
  const d = Math.abs(z - riverCenter(x));
  const halfW = 17;
  if (d < halfW) {
    const t = d / halfW;
    h -= (1 - t * t) * 11;
  }

  // Flatten the town plaza (done last so the streets stay level).
  const td = Math.hypot(x - TOWN.x, z - TOWN.z);
  const f = smoothstep(TOWN.radius + 24, TOWN.radius - 28, td);
  h = lerp(h, TOWN.height, f);
  return h;
}

export class Terrain {
  constructor() {
    this.group = new THREE.Group();
    this._buildGround();
    this._buildWater();
  }

  getHeight(x, z) { return heightAt(x, z); }

  getSlope(x, z) {
    const e = 1.5;
    const hx = heightAt(x + e, z) - heightAt(x - e, z);
    const hz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.hypot(hx, hz) / (2 * e); // rise over run
  }

  isUnderwater(x, z) { return heightAt(x, z) < WORLD.waterLevel + 0.4; }

  _buildGround() {
    const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, WORLD.segments, WORLD.segments);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, heightAt(x, z));
    }
    geo.computeVertexNormals();

    // Per-vertex colouring: sand by the water, grass on the flats, rock on
    // steep faces and dry stone on the high ridges.
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const grassA = new THREE.Color(0x4a6b2b);
    const grassB = new THREE.Color(0x6f8a3e);
    const sand = new THREE.Color(0xc7b487);
    const rock = new THREE.Color(0x6d685f);
    const dry = new THREE.Color(0x8a8458);
    const nrm = geo.attributes.normal;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const flatness = nrm.getY(i); // 1 = flat, ->0 = vertical
      const patch = fbm(x * 0.05, z * 0.05, 2) * 0.5 + 0.5;
      c.copy(grassA).lerp(grassB, patch);

      // dry the grass toward higher ground
      const alt = clamp((y - 34) / 30, 0, 1);
      c.lerp(dry, alt * 0.6);

      // steep faces become rocky
      const steep = clamp((0.82 - flatness) / 0.4, 0, 1);
      c.lerp(rock, steep);

      // sandy banks just above the water
      const bank = 1 - smoothstep(WORLD.waterLevel + 0.2, WORLD.waterLevel + 2.6, y);
      c.lerp(sand, clamp(bank, 0, 1) * (1 - steep));

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.97,
      metalness: 0.0,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = false;
    this.group.add(this.mesh);
  }

  _buildWater() {
    const geo = new THREE.PlaneGeometry(WORLD.size, WORLD.size, 96, 96);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.MeshStandardMaterial({
      color: 0x2f6f86,
      transparent: true,
      opacity: 0.82,
      roughness: 0.12,
      metalness: 0.15,
    });

    // Inject gentle, layered sine waves without losing Three's lighting + fog.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };
      shader.vertexShader =
        'uniform float uTime;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float wv = sin(position.x * 0.08 + uTime * 1.1) * 0.16
                    + sin(position.z * 0.11 + uTime * 0.9) * 0.16
                    + sin((position.x + position.z) * 0.05 + uTime * 0.7) * 0.10;
           transformed.y += wv;`
        );
      mat.userData.shader = shader;
    };

    this.water = new THREE.Mesh(geo, mat);
    this.water.position.y = WORLD.waterLevel;
    this.water.receiveShadow = false;
    this.group.add(this.water);
  }

  update(dt, elapsed) {
    const shader = this.water.material.userData.shader;
    if (shader) shader.uniforms.uTime.value = elapsed;
  }
}
