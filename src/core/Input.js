/* ===========================================================================
   Input — keyboard state, pointer-lock mouse look, and click actions.
   =========================================================================== */

export class Input {
  constructor(domElement) {
    this.dom = domElement;
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.locked = false;

    // edge-triggered action flags consumed once per frame
    this.attackQueued = false;
    this.rollQueued = false;
    this.guarding = false;

    this._onLockChange = this._onLockChange.bind(this);
    this._bind();
  }

  _bind() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') this.rollQueued = true;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));

    // Avoid the browser context menu so right-click can be "guard".
    this.dom.addEventListener('contextmenu', (e) => e.preventDefault());

    this.dom.addEventListener('mousedown', (e) => {
      if (!this.locked) return;
      if (e.button === 0) this.attackQueued = true;
      if (e.button === 2) this.guarding = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.guarding = false;
    });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.mouseDX += e.movementX || 0;
      this.mouseDY += e.movementY || 0;
    });

    this.dom.addEventListener('wheel', (e) => {
      this.wheel += Math.sign(e.deltaY);
    }, { passive: true });

    document.addEventListener('pointerlockchange', this._onLockChange);
  }

  _onLockChange() {
    this.locked = document.pointerLockElement === this.dom;
    if (this.onLockChange) this.onLockChange(this.locked);
  }

  requestLock() {
    if (this.dom.requestPointerLock) this.dom.requestPointerLock();
  }

  releaseLock() {
    if (document.exitPointerLock) document.exitPointerLock();
  }

  isDown(code) { return this.keys.has(code); }

  /* Consume per-frame accumulated values; call once at the end of update. */
  endFrame() {
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
    this.attackQueued = false;
    this.rollQueued = false;
  }
}
