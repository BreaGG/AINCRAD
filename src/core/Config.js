/* ===========================================================================
   Config — central tunable constants for the floor.
   =========================================================================== */

export const WORLD = {
  size: 1400,          // full width/depth of the playable plate
  half: 700,
  segments: 220,       // terrain mesh resolution
  waterLevel: 0,
  baseHeight: 7,       // constant lift so most land sits above the water
  ceilingY: 640,       // underside of the floor above
};

export const TOWN = {
  x: 0,
  z: -230,
  radius: 96,          // flattened build radius
  height: 7,
  wallRadius: 112,
};

/* Sun / sky / atmosphere — a warm, low, late-afternoon light. */
export const ATMOSPHERE = {
  fogColor: 0xe7d6b6,
  fogDensity: 0.0023,
  // sun direction (points from world toward the sun)
  sunDir: { x: -0.55, y: 0.42, z: -0.62 },
  sunColor: 0xfff0d2,
  skyTop: 0x6f9bd1,
  skyHorizon: 0xe7d6b6,
};

/* Spawn budgets for the living ecosystem. */
export const POP = {
  npcs: 16,
  deer: 12,
  boar: 9,
  wolves: 8,
  golems: 3,
  knights: 4,
  spiders: 4,
};
