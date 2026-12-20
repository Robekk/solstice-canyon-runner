// shots.js — staged screenshot states: ?shot=cover|takeoff|cockpit|
// landing parks the biplane in a deterministic moment of the real
// game, so the screenshots are honest renders of this code.

import { RUNWAY, WORLD } from './config.js';
import { riverCenterX } from './world.js';

export const SHOT_NAMES = ['cover', 'takeoff', 'cockpit', 'landing'];

function airborne(s, x, y, z, heading, speed) {
  s.mode = 'flying';
  s.onGround = false;
  s.x = x;
  s.y = y;
  s.z = z;
  s.heading = heading;
  s.speed = speed;
  s.startTick = 0;
  s.tick = 2400;
  s.time = 40;
}

export function applyShot(s, name) {
  if (name === 'cover') {
    // Banked over the river bend, ring two dead ahead, thermal rising.
    const ring = s.rings[1];
    const fx = Math.sin(ring.heading);
    const fz = -Math.cos(ring.heading);
    airborne(s, ring.x - fx * 235, ring.y + 7, ring.z - fz * 235, ring.heading, 48);
    s.roll = 0.38;
    s.pitch = 0.03;
    s.throttle = 0.82;
    s.fuel = 0.82;
    s.temp = 0.5;
    s.sunT = 0.38;
    s.rings[0].passed = true;
    s.ringsPassed = 1;
    s.nextRing = 1;
    s.thermalLift = 2.4;
    s.vy = 2.6;
    return 'chase';
  }
  if (name === 'takeoff') {
    // Rotation on the mesa strip: dust behind, strip and canyon ahead.
    airborne(s, RUNWAY.x, WORLD.plateauY + 9, RUNWAY.z + 70, 0, 34);
    s.pitch = 0.17;
    s.roll = 0.05;
    s.throttle = 1;
    s.fuel = 0.97;
    s.temp = 0.62;
    s.sunT = 0.2;
    s.dustTrail = 1;
    s.vy = 3.4;
    return 'chase';
  }
  if (name === 'cockpit') {
    // On final in the cockpit: six gauges lit, PAPI and strip centred.
    airborne(s, RUNWAY.x, WORLD.plateauY + 38, RUNWAY.z + 520, 0, 30);
    s.pitch = -0.05;
    s.roll = 0.02;
    s.throttle = 0.36;
    s.fuel = 0.54;
    s.temp = 0.44;
    s.sunT = 0.52;
    s.vy = -1.8;
    for (const r of s.rings) r.passed = true;
    s.ringsPassed = s.ringCount;
    s.nextRing = s.ringCount;
    return 'cockpit';
  }
  if (name === 'landing') {
    // Dusk short final: edge lights on, village lit, rings banked.
    airborne(s, RUNWAY.x - 6, WORLD.plateauY + 27, RUNWAY.z + 430, 0, 29);
    s.pitch = -0.04;
    s.roll = -0.04;
    s.throttle = 0.3;
    s.fuel = 0.47;
    s.temp = 0.4;
    s.sunT = 0.84;
    s.vy = -1.5;
    for (const r of s.rings) r.passed = true;
    s.ringsPassed = s.ringCount;
    s.nextRing = s.ringCount;
    return 'chase';
  }
  return 'chase';
}

export function shotMissionIndex(name) {
  return 0; // every staged shot flies the Ring Run contract
}

export function canyonMidX(z) {
  return riverCenterX(z);
}
