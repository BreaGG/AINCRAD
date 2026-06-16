/* ===========================================================================
   HUD — vitals, compass, location, combat log, and world-projected labels
   (NPC names, enemy health bars and floating damage numbers).
   =========================================================================== */

import * as THREE from 'three';
import { TOWN, WORLD } from '../core/Config.js';
import { clamp } from '../core/Utils.js';

const DISPLAY = {
  wolf: 'Dire Wolf', knight: 'Fallen Knight', golem: 'Stone Golem',
  spider: 'Cave Spider', deer: 'Deer', boar: 'Wild Boar',
};
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export class HUD {
  constructor() {
    this.hpFill = document.getElementById('hp-fill');
    this.hpText = document.getElementById('hp-text');
    this.stFill = document.getElementById('st-fill');
    this.locName = document.getElementById('location-name');
    this.compass = document.getElementById('compass-dir');
    this.reticle = document.getElementById('reticle');
    this.logEl = document.getElementById('log');
    this.worldUI = document.getElementById('world-ui');

    this.flash = document.createElement('div');
    this.flash.id = 'hurt-flash';
    document.getElementById('app').appendChild(this.flash);

    this.labels = new Map();
    this.damageNums = [];
    this._v = new THREE.Vector3();
    this._lastHp = 100;
  }

  log(text, cls = '') {
    const line = document.createElement('div');
    line.className = 'log-line ' + cls;
    line.textContent = text;
    this.logEl.appendChild(line);
    while (this.logEl.children.length > 5) this.logEl.removeChild(this.logEl.firstChild);
    setTimeout(() => {
      line.classList.add('fade');
      setTimeout(() => line.remove(), 600);
    }, 4200);
  }

  damageNumber(worldPos, amount, cls = '', heightOffset = 1.6) {
    const el = document.createElement('div');
    el.className = 'damage-number ' + cls;
    el.textContent = amount;
    this.worldUI.appendChild(el);
    this.damageNums.push({
      el,
      world: new THREE.Vector3(worldPos.x, worldPos.y + heightOffset, worldPos.z),
      life: 0.9, max: 0.9,
    });
  }

  _project(world, camera, W, H) {
    this._v.copy(world).project(camera);
    if (this._v.z > 1) return null; // behind the camera
    return {
      x: (this._v.x * 0.5 + 0.5) * W,
      y: (-this._v.y * 0.5 + 0.5) * H,
    };
  }

  update(dt, player, manager, camera) {
    const W = window.innerWidth, H = window.innerHeight;

    // vitals
    this.hpFill.style.width = `${(player.hp / player.maxHp) * 100}%`;
    this.hpText.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
    this.stFill.style.width = `${(player.sp / player.maxSp) * 100}%`;

    // hurt flash
    this.flash.classList.toggle('on', player.hurt > 0.15);
    this.reticle.classList.toggle('attacking', player.attacking);

    // compass + location
    const deg = ((player.camYaw * 180) / Math.PI % 360 + 360) % 360;
    this.compass.textContent = DIRS[Math.round(deg / 45) % 8];
    this.locName.textContent = this._locationName(player.pos);

    // floating damage numbers
    for (let i = this.damageNums.length - 1; i >= 0; i--) {
      const d = this.damageNums[i];
      d.life -= dt;
      const k = clamp(d.life / d.max, 0, 1);
      const p = this._project(d.world, camera, W, H);
      if (p && d.life > 0) {
        d.el.style.left = `${p.x}px`;
        d.el.style.top = `${p.y - (1 - k) * 46}px`;
        d.el.style.opacity = k > 0.4 ? 1 : k / 0.4;
      } else {
        d.el.style.opacity = 0;
      }
      if (d.life <= 0) { d.el.remove(); this.damageNums.splice(i, 1); }
    }

    // entity labels
    const seen = new Set();
    for (const e of manager.entities) {
      if (e.dead) continue;
      const dist = Math.hypot(e.pos.x - player.pos.x, e.pos.z - player.pos.z);
      const show = e.isNPC ? dist < 24
        : e.isEnemy ? dist < e.aggro + 8
          : (e.hurt > 0 || dist < 12);
      if (!show) continue;
      const p = this._project(this._v.set(e.pos.x, e.pos.y + e.model.height, e.pos.z), camera, W, H);
      if (!p) continue;
      seen.add(e);
      let L = this.labels.get(e);
      if (!L) { L = this._makeLabel(e); this.labels.set(e, L); }
      L.el.style.left = `${p.x}px`;
      L.el.style.top = `${p.y}px`;
      if (L.fill) L.fill.style.width = `${clamp((e.hp / e.maxHp) * 100, 0, 100)}%`;
    }
    for (const [e, L] of this.labels) {
      if (!seen.has(e)) { L.el.remove(); this.labels.delete(e); }
    }

    this._lastHp = player.hp;
  }

  _makeLabel(e) {
    const el = document.createElement('div');
    el.className = 'entity-label ' + (e.isNPC ? 'npc' : 'enemy');
    const name = document.createElement('div');
    name.className = 'ename';
    name.textContent = e.isNPC ? `${e.name} · ${e.role}` : (DISPLAY[e.kind] || e.kind);
    el.appendChild(name);
    let fill = null;
    if (!e.isNPC) {
      const track = document.createElement('div');
      track.className = 'ehp-track';
      fill = document.createElement('div');
      fill.className = 'ehp-fill';
      track.appendChild(fill);
      el.appendChild(track);
    }
    this.worldUI.appendChild(el);
    return { el, fill };
  }

  _locationName(pos) {
    const dTown = Math.hypot(pos.x - TOWN.x, pos.z - TOWN.z);
    if (dTown < TOWN.wallRadius + 24) return 'The Town of Beginnings';
    const h = pos.y;
    if (h > 48) return 'The Misty Highlands';
    if (dTown > WORLD.half * 0.62) return 'The Frontier';
    if (h < WORLD.waterLevel + 1.5) return "The Riverside";
    return 'The Grasslands';
  }

  clearLabels() {
    for (const [, L] of this.labels) L.el.remove();
    this.labels.clear();
  }
}
