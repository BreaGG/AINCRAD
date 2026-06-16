/* ===========================================================================
   Environment — the warm gradient sky dome, the low melancholic sun, fog,
   drifting clouds and floating motes of pollen that sell the living air.
   =========================================================================== */

import * as THREE from 'three';
import { ATMOSPHERE, WORLD } from '../core/Config.js';
import { rand } from '../core/Utils.js';

function softTexture(size = 64, core = 1.0) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(255,255,255,${core})`);
  g.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.sunDir = new THREE.Vector3(
      ATMOSPHERE.sunDir.x, ATMOSPHERE.sunDir.y, ATMOSPHERE.sunDir.z
    ).normalize();

    scene.fog = new THREE.FogExp2(ATMOSPHERE.fogColor, ATMOSPHERE.fogDensity);
    scene.background = new THREE.Color(ATMOSPHERE.fogColor);

    this._buildSky();
    this._buildLights();
    this._buildClouds();
    this._buildMotes();
  }

  _buildSky() {
    const uniforms = {
      top: { value: new THREE.Color(ATMOSPHERE.skyTop) },
      horizon: { value: new THREE.Color(ATMOSPHERE.skyHorizon) },
      sunCol: { value: new THREE.Color(ATMOSPHERE.sunColor) },
      sunDir: { value: this.sunDir.clone() },
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms,
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 top; uniform vec3 horizon; uniform vec3 sunCol; uniform vec3 sunDir;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(horizon, top, pow(h, 0.7));
          float s = max(dot(d, normalize(sunDir)), 0.0);
          col += sunCol * pow(s, 350.0) * 1.5;   // sun disc
          col += sunCol * pow(s, 6.0) * 0.22;    // broad warm glow
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 16), mat);
    this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }

  _buildLights() {
    const hemi = new THREE.HemisphereLight(0xcfe0ff, 0x4a5538, 0.65);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(ATMOSPHERE.sunColor, 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 520;
    const s = 110;
    sun.shadow.camera.left = -s;
    sun.shadow.camera.right = s;
    sun.shadow.camera.top = s;
    sun.shadow.camera.bottom = -s;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;

    // a soft warm fill so shadowed faces don't read as black
    const fill = new THREE.DirectionalLight(0xffe6c0, 0.25);
    fill.position.set(-this.sunDir.x, 0.3, -this.sunDir.z);
    this.scene.add(fill);
  }

  _buildClouds() {
    const tex = softTexture(128, 0.9);
    this.clouds = new THREE.Group();
    const mat = new THREE.SpriteMaterial({
      map: tex,
      color: 0xfff4e2,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      fog: false,
    });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(mat.clone());
      const ang = rand(0, Math.PI * 2);
      const dist = rand(500, 1500);
      s.position.set(Math.cos(ang) * dist, rand(230, 430), Math.sin(ang) * dist);
      const sc = rand(220, 520);
      s.scale.set(sc, sc * rand(0.45, 0.7), 1);
      s.userData.drift = rand(2, 7);
      this.clouds.add(s);
    }
    this.scene.add(this.clouds);
  }

  _buildMotes() {
    const count = 500;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    this.moteVel = new Float32Array(count * 3);
    this.moteRange = 90;
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rand(-this.moteRange, this.moteRange);
      pos[i * 3 + 1] = rand(1, 40);
      pos[i * 3 + 2] = rand(-this.moteRange, this.moteRange);
      this.moteVel[i * 3] = rand(-0.5, 0.5);
      this.moteVel[i * 3 + 1] = rand(0.2, 0.8);
      this.moteVel[i * 3 + 2] = rand(-0.5, 0.5);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 1.1,
      map: softTexture(32),
      color: 0xfff0cf,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.motes = new THREE.Points(geo, mat);
    this.motes.frustumCulled = false;
    this.scene.add(this.motes);
  }

  /* Keep sky, sun-shadow frustum, clouds and motes centred on the player. */
  update(dt, elapsed, camPos, playerPos) {
    this.sky.position.copy(camPos);

    // follow the player with the shadow-casting sun
    this.sun.position.copy(playerPos).addScaledVector(this.sunDir, 240);
    this.sun.target.position.copy(playerPos);
    this.sun.target.updateMatrixWorld();

    for (const c of this.clouds.children) {
      c.position.x += c.userData.drift * dt;
      if (c.position.x > 1600) c.position.x = -1600;
    }

    // drift the motes and wrap them in a moving box around the player
    const p = this.motes.geometry.attributes.position;
    const r = this.moteRange;
    this.motes.position.set(playerPos.x, 0, playerPos.z);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i) + this.moteVel[i * 3] * dt;
      let y = p.getY(i) + this.moteVel[i * 3 + 1] * dt;
      let z = p.getZ(i) + this.moteVel[i * 3 + 2] * dt;
      if (y > 42) { y = 1; }
      if (x > r) x -= 2 * r; else if (x < -r) x += 2 * r;
      if (z > r) z -= 2 * r; else if (z < -r) z += 2 * r;
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
  }
}
