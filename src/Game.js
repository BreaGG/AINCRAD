/* ===========================================================================
   Game — boots the renderer, assembles the floor, and runs the main loop:
   state machine for title / playing / paused / dead, plus combat wiring.
   =========================================================================== */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { WORLD, TOWN } from './core/Config.js';
import { Input } from './core/Input.js';
import { Terrain } from './world/Terrain.js';
import { Environment } from './world/Environment.js';
import { Aincrad } from './world/Aincrad.js';
import { Town } from './world/Town.js';
import { Nature } from './world/Nature.js';
import { Player } from './entities/Player.js';
import { EntityManager } from './entities/EntityManager.js';
import { HUD } from './ui/HUD.js';

export class Game {
  constructor() {
    this.state = 'title';
    this.clock = new THREE.Clock();
    this._titleAngle = 0;

    this._initRenderer();
    this._buildWorld();
    this._initUI();

    document.getElementById('loading').classList.add('hidden');

    window.addEventListener('resize', () => this._onResize());
    this._loop = this._loop.bind(this);
    this.renderer.setAnimationLoop(this._loop);
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 6000);
    this.camera.position.set(TOWN.x, 40, TOWN.z + 80);

    // ---- lo-fi post-processing: a soft dreamy bloom over the warm world ----
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      0.5,  // strength
      0.7,  // radius
      0.82  // luminance threshold — only bright/emissive things glow
    );
    this.composer.addPass(bloom);
    this.composer.addPass(new OutputPass());
    this.bloom = bloom;
  }

  _buildWorld() {
    this.terrain = new Terrain();
    this.scene.add(this.terrain.group);

    this.environment = new Environment(this.scene);

    this.aincrad = new Aincrad(this.terrain);
    this.scene.add(this.aincrad.group);

    this.town = new Town(this.terrain);
    this.scene.add(this.town.group);

    const exclusions = [
      { x: TOWN.x, z: TOWN.z, r: TOWN.wallRadius + 16 },
      ...this.aincrad.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r + 14 })),
    ];
    this.nature = new Nature(this.terrain, exclusions);
    this.scene.add(this.nature.group);

    this.obstacles = [
      ...this.town.obstacles,
      ...this.aincrad.obstacles,
      ...this.nature.obstacles,
    ];

    this.input = new Input(this.renderer.domElement);
    this.input.onLockChange = (locked) => this._onLockChange(locked);

    this.hud = new HUD();
    this.player = new Player(this.scene, this.input, this.terrain, this.camera, this.town.playerSpawn);
    this.manager = new EntityManager(this.scene, this.terrain, this.town, this.obstacles, this.hud);
  }

  _initUI() {
    document.getElementById('start-btn').addEventListener('click', () => this._start());
    document.getElementById('resume-btn').addEventListener('click', () => this._resume());
    document.getElementById('respawn-btn').addEventListener('click', () => this._respawn());
  }

  _start() {
    document.getElementById('title').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('reticle').classList.remove('hidden');
    this.state = 'playing';
    this.input.requestLock();
    this.hud.log('Floor 1 awaits. Beware the wilds beyond the walls.', 'good');
  }

  _resume() {
    document.getElementById('pause').classList.add('hidden');
    this.state = 'playing';
    this.input.requestLock();
  }

  _respawn() {
    document.getElementById('death').classList.add('hidden');
    this.player.respawn(this.town.playerSpawn);
    this.state = 'playing';
    this.input.requestLock();
    this.hud.log('You awaken in the town once more.', 'good');
  }

  _onLockChange(locked) {
    if (!locked && this.state === 'playing') {
      // pointer released (Esc) while alive -> pause
      this.state = 'paused';
      document.getElementById('pause').classList.remove('hidden');
    }
  }

  _onDeath() {
    this.state = 'dead';
    this.input.releaseLock();
    document.getElementById('death').classList.remove('hidden');
    this.hud.log('You have fallen...', 'combat');
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  _loop() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();

    if (this.state === 'playing') {
      this.player.update(dt, elapsed, this.obstacles);
      if (this.player.strikeFrame()) this.manager.applyPlayerStrike(this.player);
      this.manager.update(dt, elapsed, this.player);
      if (!this.player.alive) this._onDeath();
    } else if (this.state === 'title') {
      this._titleCamera(dt);
    }

    // ambient world systems keep breathing in every state
    this.terrain.update(dt, elapsed);
    this.town.update(dt, elapsed);
    this.nature.update(dt, elapsed);
    this.environment.update(dt, elapsed, this.camera.position, this.player.pos);

    this.input.endFrame();
    this.composer.render();

    // HUD projection runs after render so camera matrices are current
    if (this.state === 'playing' || this.state === 'paused') {
      this.hud.update(dt, this.player, this.manager, this.camera);
    }
  }

  _titleCamera(dt) {
    this._titleAngle += dt * 0.08;
    const R = 86;
    const cx = TOWN.x + Math.cos(this._titleAngle) * R;
    const cz = TOWN.z + Math.sin(this._titleAngle) * R;
    const cy = this.terrain.getHeight(cx, cz) + 34;
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(TOWN.x, this.terrain.getHeight(TOWN.x, TOWN.z) + 8, TOWN.z);
  }
}
