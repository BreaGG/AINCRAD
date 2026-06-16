/* ===========================================================================
   main — entry point. Boots the Game and surfaces fatal errors to the screen.
   =========================================================================== */

import { Game } from './Game.js';

function fail(msg) {
  const loading = document.getElementById('loading');
  if (loading) {
    loading.innerHTML =
      `<div class="loader-text" style="max-width:560px;text-align:center;line-height:1.6">${msg}</div>`;
  }
  console.error(msg);
}

try {
  // Verify WebGL is available before we build anything.
  const test = document.createElement('canvas');
  const gl = test.getContext('webgl2') || test.getContext('webgl');
  if (!gl) {
    fail('WebGL is not available in this browser. Try a recent version of Chrome, Firefox or Edge.');
  } else {
    new Game();
  }
} catch (err) {
  fail('Failed to enter Aincrad: ' + (err && err.message ? err.message : err));
  throw err;
}
