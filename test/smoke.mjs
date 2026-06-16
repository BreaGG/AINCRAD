/* ===========================================================================
   Headless smoke test.

   The game runs in the browser, but this stubs a minimal DOM so the whole
   floor can be assembled and the game loop ticked under Node — catching
   runtime regressions (bad Three.js usage, undefined refs, broken AI) without
   needing a GPU. Requires `npm install` (three) first. Run with `npm test`.
   =========================================================================== */

// ---- minimal DOM / window stubs -------------------------------------------
function makeCtx() {
  const grad = { addColorStop() {} };
  return {
    fillRect() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    stroke() {}, fill() {}, quadraticCurveTo() {}, closePath() {}, arc() {},
    createLinearGradient() { return grad; }, createRadialGradient() { return grad; },
    set fillStyle(v) {}, set strokeStyle(v) {}, set lineWidth(v) {},
  };
}
function makeCanvas() { return { width: 0, height: 0, getContext() { return makeCtx(); } }; }
function fakeEl() {
  return {
    children: [],
    classList: { add() {}, remove() {}, toggle() {} },
    style: {}, textContent: '', innerHTML: '',
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); },
    remove() {}, addEventListener() {},
    get firstChild() { return this.children[0]; },
  };
}
global.document = {
  createElement(tag) { return tag === 'canvas' ? makeCanvas() : fakeEl(); },
  getElementById() { return fakeEl(); },
  addEventListener() {},
};
global.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} };
global.setTimeout = () => 0;

// ---- imports ---------------------------------------------------------------
const THREE = await import('three');
const { Terrain } = await import('../src/world/Terrain.js');
const { Environment } = await import('../src/world/Environment.js');
const { Aincrad } = await import('../src/world/Aincrad.js');
const { Town } = await import('../src/world/Town.js');
const { Nature } = await import('../src/world/Nature.js');
const { Player } = await import('../src/entities/Player.js');
const { EntityManager } = await import('../src/entities/EntityManager.js');
const { HUD } = await import('../src/ui/HUD.js');
const { TOWN } = await import('../src/core/Config.js');

let ok = true;
const assert = (cond, msg) => { if (!cond) { ok = false; console.error('  ✗ ' + msg); } else { console.log('  ✓ ' + msg); } };

// ---- fake input ------------------------------------------------------------
let walk = false;
const input = {
  mouseDX: 0, mouseDY: 0, wheel: 0, guarding: false, attackQueued: false, rollQueued: false,
  isDown(c) { return walk && c === 'KeyW'; },
  endFrame() { this.attackQueued = false; this.rollQueued = false; this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0; },
  requestLock() {}, releaseLock() {},
};

// ---- build the world -------------------------------------------------------
const scene = new THREE.Scene();
const terrain = new Terrain(); scene.add(terrain.group);
const environment = new Environment(scene);
const aincrad = new Aincrad(terrain); scene.add(aincrad.group);
const town = new Town(terrain); scene.add(town.group);
const exclusions = [
  { x: TOWN.x, z: TOWN.z, r: TOWN.wallRadius + 16 },
  ...aincrad.obstacles.map((o) => ({ x: o.x, z: o.z, r: o.r + 14 })),
];
const nature = new Nature(terrain, exclusions); scene.add(nature.group);
const obstacles = [...town.obstacles, ...aincrad.obstacles, ...nature.obstacles];

const camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 6000);
const hud = new HUD();
const player = new Player(scene, input, terrain, camera, town.playerSpawn);
const manager = new EntityManager(scene, terrain, town, obstacles, hud);

console.log('\nWorld assembly');
assert(manager.entities.length > 40, `populated with ${manager.entities.length} entities`);
assert(obstacles.length > 50, `${obstacles.length} collision obstacles registered`);
assert(Number.isFinite(terrain.getHeight(10, 10)), 'terrain height function returns finite values');

// ---- tick the loop ---------------------------------------------------------
let elapsed = 0;
for (let i = 0; i < 600; i++) {
  const dt = 1 / 60; elapsed += dt;
  walk = i > 30;
  if (i % 45 === 0) input.attackQueued = true;
  if (i % 120 === 0) input.guarding = true; else if (i % 120 === 5) input.guarding = false;
  input.mouseDX = Math.sin(i * 0.05) * 4;

  player.update(dt, elapsed, obstacles);
  if (player.strikeFrame()) manager.applyPlayerStrike(player);
  manager.update(dt, elapsed, player);
  environment.update(dt, elapsed, camera.position, player.pos);
  terrain.update(dt, elapsed); town.update(dt, elapsed); nature.update(dt, elapsed);
  hud.update(dt, player, manager, camera);
  input.endFrame();
}
console.log('\nSimulated 600 frames of play');
assert(Number.isFinite(player.pos.x) && Number.isFinite(player.pos.y), 'player position stays finite');
assert(player.pos.y === terrain.getHeight(player.pos.x, player.pos.z), 'player stays grounded on the terrain');

// ---- combat paths ----------------------------------------------------------
const enemy = manager.entities.find((e) => e.isEnemy);
enemy.pos.copy(player.pos); enemy.pos.x += 2;
player.yaw = Math.atan2(enemy.pos.x - player.pos.x, enemy.pos.z - player.pos.z);
player.attacking = true; player.attackTime = 0.2; player.swingApplied = false;
const hpBefore = enemy.hp;
const hits = manager.applyPlayerStrike(player);
console.log('\nCombat');
assert(hits === 1 && enemy.hp < hpBefore, 'player sword strike damages a nearby enemy');

manager._hurtEntity(enemy, 9999, player.pos, true);
assert(enemy.dead === true, 'lethal damage kills the enemy');
for (let i = 0; i < 130; i++) manager.update(1 / 60, elapsed += 1 / 60, player);
assert(manager.entities.length > 40, 'ecosystem refills after a death');

player.invuln = 0;
player.takeDamage(9999, enemy.pos);
assert(player.alive === false, 'lethal damage downs the player');
player.respawn(town.playerSpawn);
assert(player.alive === true && player.hp === player.maxHp, 'player respawns at full health');

console.log('\n' + (ok ? 'SMOKE TEST PASSED ✅' : 'SMOKE TEST FAILED ❌'));
process.exit(ok ? 0 : 1);
