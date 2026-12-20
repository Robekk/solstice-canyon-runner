// world.js — the canyon itself: a teal river winding between red
// strata mesas, a plateau runway, an adobe cliff village, a rope
// bridge, thermal columns and dust devils. All heights are analytic,
// so the flight model and the renderer always agree.

import { WORLD, RUNWAY, smoothstep, clamp } from './config.js';
import { fbm, hash2 } from './random.js';

export function riverCenterX(z) {
  return 430 * Math.sin(z * 0.00085) + 190 * Math.sin(z * 0.0021 + 1.7);
}

export function riverDistance(x, z) {
  return Math.abs(x - riverCenterX(z));
}

function mesaHeight(x, z) {
  const d = riverDistance(x, z);
  const wall = smoothstep(WORLD.wallStart, WORLD.wallTop, d);
  let h = WORLD.floorY + wall * (WORLD.plateauY - WORLD.floorY);
  // Rolling relief on the plateau and the floor, kept off the river.
  h += fbm(x * 0.0016, z * 0.0016, 11) * 46 * wall;
  h += fbm(x * 0.004, z * 0.004, 23) * 9 * (1 - wall);
  // Terrace the walls into strata benches.
  const band = Math.round(h / WORLD.strataStep) * WORLD.strataStep;
  h = h + (band - h) * 0.55 * wall;
  return h;
}

function runwayBlend(x, z) {
  // 1 on the strip and along its approach and departure corridors, so
  // plateau relief never pokes through the PAPI glidepath; fading to
  // 0 at the mesa edge of the apron.
  const dx = Math.abs(x - RUNWAY.x) / (RUNWAY.width * 2.8);
  const beyond = Math.max(0, Math.abs(z - RUNWAY.z) - (RUNWAY.length / 2 + 480));
  const dz = beyond / 300;
  const m = Math.max(dx, dz);
  return 1 - smoothstep(0.5, 1.05, m);
}

export function terrainHeight(x, z) {
  const half = WORLD.size / 2;
  const cx = clamp(x, -half, half);
  const cz = clamp(z, -half, half);
  let h = mesaHeight(cx, cz);
  const blend = runwayBlend(cx, cz);
  if (blend > 0) h = h + (WORLD.plateauY - h) * blend;
  return h;
}

export function isRiver(x, z) {
  return riverDistance(x, z) < 58 && terrainHeight(x, z) < WORLD.floorY + 14;
}

export function surfaceHeight(x, z) {
  return isRiver(x, z) ? WORLD.riverY : terrainHeight(x, z);
}

export function onRunway(x, z, margin = 0) {
  return (
    Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + margin &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2 + margin
  );
}

export function runwayStart() {
  return {
    x: RUNWAY.x,
    z: RUNWAY.z + RUNWAY.startBack,
    y: WORLD.plateauY,
    heading: RUNWAY.heading,
  };
}

// The ring course runs down the canyon, following the river's S-bends.
export const RING_COURSE = buildRingCourse();

function buildRingCourse() {
  const rings = [];
  const zs = [-980, -560, -150, 260, 660, 1050, 1420, 1780];
  for (let i = 0; i < zs.length; i++) {
    const z = zs[i];
    const x = riverCenterX(z) + (i % 2 === 0 ? 60 : -70);
    const y = WORLD.floorY + 150 + (i % 3) * 55;
    const aheadX = riverCenterX(z - 60);
    const heading = Math.atan2(x - aheadX, 60);
    rings.push({ x, y, z, heading, radius: 26, passed: false });
  }
  return rings;
}

export function freshRings() {
  return RING_COURSE.map(r => ({ ...r, passed: false }));
}

// Crossing test: did the segment a->b pass through the ring's disc?
export function ringCrossed(ring, ax, ay, az, bx, by, bz) {
  const nx = Math.sin(ring.heading);
  const nz = -Math.cos(ring.heading);
  const da = (ax - ring.x) * nx + (az - ring.z) * nz;
  const db = (bx - ring.x) * nx + (bz - ring.z) * nz;
  if (da === 0 || da * db > 0) return false;
  const t = da / (da - db);
  const px = ax + (bx - ax) * t;
  const py = ay + (by - ay) * t;
  const pz = az + (bz - az) * t;
  const dx = px - ring.x;
  const dy = py - ring.y;
  const dz = pz - ring.z;
  return dx * dx + dy * dy + dz * dz <= ring.radius * ring.radius;
}

// Thermal columns rise off sunlit benches; dust devils wander the floor.
export const THERMALS = [
  { x: -320, z: -760, radius: 95, strength: 4.2, top: 640 },
  { x: -330, z: -210, radius: 85, strength: 3.6, top: 580 },
  { x: 390, z: 380, radius: 100, strength: 4.6, top: 680 },
  { x: -260, z: 920, radius: 90, strength: 3.8, top: 600 },
  { x: 300, z: 1500, radius: 95, strength: 4.0, top: 620 },
];

export function thermalLiftAt(x, y, z) {
  let lift = 0;
  for (const t of THERMALS) {
    const dx = x - t.x;
    const dz = z - t.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < t.radius * t.radius && y < t.top) {
      const core = 1 - Math.sqrt(d2) / t.radius;
      lift = Math.max(lift, t.strength * (0.35 + 0.65 * core));
    }
  }
  return lift;
}

export function dustDevilAt(time) {
  // Two devils drift slowly along the canyon floor, deterministic in time.
  const devils = [];
  for (let i = 0; i < 2; i++) {
    const phase = time * 0.011 + i * 2.4;
    const z = Math.sin(phase) * 1500 + (i === 0 ? -400 : 700);
    const x = riverCenterX(z) + Math.cos(phase * 1.7) * 150;
    devils.push({ x, z, radius: 42, top: 420, spin: time * 2.2 + i * 3 });
  }
  return devils;
}

// The adobe village clings to the west wall; its pads take the crates.
export const VILLAGE = {
  x: riverCenterX(430) - 265,
  z: 430,
  pads: [
    { x: riverCenterX(430) - 240, z: 400, name: 'Lower Pad' },
    { x: riverCenterX(430) - 300, z: 470, name: 'Upper Pad' },
  ],
};

export function villageHouses() {
  const houses = [];
  const baseY = terrainHeight(VILLAGE.x, VILLAGE.z);
  for (let i = 0; i < 14; i++) {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const x = VILLAGE.x + col * 26 - 52 + hash2(i, 3) * 8;
    const z = VILLAGE.z + row * 30 - 30 + hash2(i, 5) * 8;
    houses.push({
      x,
      z,
      y: terrainHeight(x, z),
      w: 16 + hash2(i, 7) * 8,
      h: 9 + hash2(i, 11) * 7,
      d: 14 + hash2(i, 13) * 6,
      lit: hash2(i, 17) > 0.35,
    });
  }
  return { houses, baseY };
}

export const BRIDGE = { z: -320, deckY: 236 };

export function bridgeSpan() {
  const cx = riverCenterX(BRIDGE.z);
  return { x1: cx - 330, x2: cx + 330, z: BRIDGE.z, y: BRIDGE.deckY };
}

export function treeSpots(cx, cz, radius) {
  // Deterministic scrub pines on the benches near a centre point.
  const spots = [];
  const cell = 90;
  const x0 = Math.floor((cx - radius) / cell);
  const x1 = Math.floor((cx + radius) / cell);
  const z0 = Math.floor((cz - radius) / cell);
  const z1 = Math.floor((cz + radius) / cell);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gz = z0; gz <= z1; gz++) {
      if (hash2(gx, gz, 41) < 0.62) continue;
      const x = gx * cell + hash2(gx, gz, 43) * cell;
      const z = gz * cell + hash2(gx, gz, 47) * cell;
      const h = terrainHeight(x, z);
      if (h < WORLD.floorY + 30 || onRunway(x, z, 60)) continue;
      spots.push({ x, z, y: h, s: 7 + hash2(gx, gz, 53) * 6 });
    }
  }
  return spots;
}
