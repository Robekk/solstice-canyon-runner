// flight.js — the simulation: throttle, pitch and bank traded against
// speed, a wing that stalls honestly, fuel and engine temperature that
// turn a sortie into decisions, parachute crates, and landings that
// are judged the way a strip pilot would judge them.

import { SIM, FUEL, WIND, SCORE, clamp } from './config.js';
import {
  terrainHeight,
  surfaceHeight,
  isRiver,
  onRunway,
  runwayStart,
  freshRings,
  ringCrossed,
  thermalLiftAt,
  dustDevilAt,
  VILLAGE,
} from './world.js';

export function newFlight(options = {}) {
  const start = runwayStart();
  return {
    mode: 'ready', // ready | flying | landed | scored | crashed
    x: start.x,
    y: start.y + SIM.gearHeight,
    z: start.z,
    heading: start.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    vy: 0,
    throttle: 0,
    onGround: true,
    stalled: false,
    buffet: 0,
    fuel: options.fuel ?? 1,
    temp: 0.25,
    damage: 0,
    time: 0,
    startTick: -1,
    tick: 0,
    rings: freshRings(),
    ringCount: options.ringCount ?? 6,
    ringsPassed: 0,
    nextRing: 0,
    cratesLeft: options.crates ?? 0,
    crates: [],
    cratesScored: 0,
    cratePoints: 0,
    thermalLift: 0,
    windX: WIND.baseX,
    windZ: WIND.baseZ,
    landing: null,
    score: null,
    message: '',
    messageUntil: 0,
    sunT: options.sunT ?? 0.12,
    sunRate: options.sunRate ?? 1 / 260,
    dustTrail: 0,
    flare: 0,
  };
}

export function windAt(time) {
  const gust = Math.sin((time / WIND.gustPeriod) * Math.PI * 2) * WIND.gustAmp;
  return { x: WIND.baseX + gust, z: WIND.baseZ + gust * 0.4 };
}

function say(s, text, seconds = 3) {
  s.message = text;
  s.messageUntil = s.time + seconds;
}

export function dropCrate(s) {
  if (s.mode !== 'flying' || s.cratesLeft <= 0) return false;
  s.cratesLeft -= 1;
  const fx = Math.sin(s.heading);
  const fz = -Math.cos(s.heading);
  s.crates.push({
    x: s.x + fx * 4,
    y: s.y - 3,
    z: s.z + fz * 4,
    vx: fx * s.speed * 0.55,
    vz: fz * s.speed * 0.55,
    vy: -1,
    landed: false,
    points: 0,
    label: '',
  });
  say(s, 'Crate away — watch the drift', 2.5);
  return true;
}

function stepCrates(s, dt) {
  const wind = windAt(s.time);
  for (const c of s.crates) {
    if (c.landed) continue;
    c.vy = Math.max(c.vy - 6 * dt, -4.6); // parachute settles
    c.vx += (wind.x * 0.85 - c.vx) * 0.7 * dt;
    c.vz += (wind.z * 0.85 - c.vz) * 0.7 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.z += c.vz * dt;
    const ground = surfaceHeight(c.x, c.z);
    if (c.y <= ground + 1) {
      c.y = ground + 1;
      c.landed = true;
      let best = Infinity;
      let padName = '';
      for (const pad of VILLAGE.pads) {
        const d = Math.hypot(c.x - pad.x, c.z - pad.z);
        if (d < best) {
          best = d;
          padName = pad.name;
        }
      }
      if (best <= 25) {
        c.points = SCORE.crateBullseye;
        c.label = 'bullseye';
        s.flare = 1;
      } else if (best <= 70) {
        c.points = SCORE.crateNear;
        c.label = 'near';
        s.flare = 0.7;
      } else if (best <= 160) {
        c.points = SCORE.crateFar;
        c.label = 'far';
      } else {
        c.points = 0;
        c.label = 'missed';
      }
      s.cratesScored += 1;
      s.cratePoints += c.points;
      say(
        s,
        c.points > 0
          ? `${padName}: ${c.label} +${c.points}`
          : 'Crate lost in the rocks',
        3.5,
      );
    }
  }
}

function judgeTouchdown(s, sink, ground) {
  const onStrip = onRunway(s.x, s.z, 2);
  const centreOff = Math.abs(s.x - 618);
  const headingErr = Math.abs(((s.heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const aligned = headingErr < 0.22 || headingErr > Math.PI * 2 - 0.22;
  if (!onStrip || !aligned || sink > SIM.hardSink || s.speed > 44) {
    s.mode = 'crashed';
    s.damage = 1;
    s.y = ground + 1.2;
    say(
      s,
      isRiver(s.x, s.z)
        ? 'Ditched in the river'
        : !onStrip
          ? 'Came down in the rocks'
          : sink > SIM.hardSink
            ? 'Gear folded — too hard'
            : 'Arrived sideways',
      6,
    );
    return;
  }
  const sinkScore = clamp(1 - sink / SIM.hardSink, 0, 1);
  const centreScore = clamp(1 - centreOff / 22, 0, 1);
  const speedScore = clamp(1 - Math.abs(s.speed - 26) / 26, 0, 1);
  const points = Math.round(
    SCORE.landingMax * (0.45 * sinkScore + 0.3 * centreScore + 0.25 * speedScore),
  );
  s.landing = { sink, centreOff, points, firm: sink > SIM.firmSink };
  if (sink > SIM.firmSink) {
    s.damage = clamp(s.damage + 0.35, 0, 1);
    say(s, 'Firm arrival — airframe bent', 4);
  } else {
    say(s, 'Greased it on', 4);
  }
  s.mode = 'landed';
  s.onGround = true;
  s.y = ground + SIM.gearHeight;
  s.pitch = 0;
  s.roll = 0;
}

export function finalScore(s) {
  const ringPoints = s.ringsPassed * SCORE.ring;
  const landingPoints = s.landing ? s.landing.points : 0;
  const elapsed = Math.max(0, s.time - (s.startTick >= 0 ? s.startTick * SIM.dt : 0));
  const timeBonus = Math.max(0, Math.round(900 - elapsed * SCORE.timeBonusPerSecond));
  const duskBonus = Math.round(
    (ringPoints + s.cratePoints + landingPoints) * SCORE.duskMultiplierMax * s.sunT,
  );
  const damagePenalty = Math.round(s.damage * 900);
  const total = Math.max(
    0,
    ringPoints + s.cratePoints + landingPoints + timeBonus + duskBonus - damagePenalty,
  );
  const grade =
    total >= 9500 ? 'S' : total >= 7600 ? 'A' : total >= 5800 ? 'B' : total >= 4000 ? 'C' : 'D';
  return { ringPoints, cratePoints: s.cratePoints, landingPoints, timeBonus, duskBonus, damagePenalty, total, grade };
}

export function stepFlight(s, input) {
  const dt = SIM.dt;
  s.tick += 1;
  s.time += dt;
  s.sunT = clamp(s.sunT + s.sunRate * dt, 0, 1);
  const wind = windAt(s.time);
  s.windX = wind.x;
  s.windZ = wind.z;
  s.flare = Math.max(0, s.flare - dt * 0.4);
  stepCrates(s, dt);
  if (s.mode === 'crashed' || s.mode === 'scored') return s;

  // Throttle and engine state.
  s.throttle = clamp(s.throttle + (input.throttleIn || 0) * dt * 0.9, 0, 1);
  const overheated = s.temp > FUEL.tempLimit;
  const power =
    s.fuel > 0 ? s.throttle * (1 - s.damage * 0.45) * (overheated ? 0.62 : 1) : 0;
  s.fuel = clamp(
    s.fuel - dt * (FUEL.idleBurn + power * power * FUEL.fullBurn),
    0,
    1,
  );
  const tempTarget = power > 0.85 ? 1.25 : power > 0.4 ? 0.55 : 0.2;
  s.temp += clamp(tempTarget - s.temp, -FUEL.tempFall * dt, FUEL.tempRise * dt);

  // Controls: pitch and bank ease toward the pilot's input.
  const pitchTarget = (input.pitchIn || 0) * SIM.maxPitch;
  const rollTarget = (input.rollIn || 0) * SIM.maxRoll;
  s.pitch += (pitchTarget - s.pitch) * Math.min(1, dt * 4.2);
  s.roll += (rollTarget - s.roll) * Math.min(1, dt * 3.4);

  const ground = surfaceHeight(s.x, s.z);

  if (s.onGround) {
    // Ground roll: throttle accelerates, brake stops, pitch rotates.
    const accel = power * SIM.thrustAccel - (input.brake ? 7 : 0.6);
    s.speed = clamp(s.speed + accel * dt, 0, SIM.maxSpeed);
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    s.x += fx * s.speed * dt;
    s.z += fz * s.speed * dt;
    s.y = surfaceHeight(s.x, s.z) + SIM.gearHeight;
    s.dustTrail = s.speed > 8 ? 1 : Math.max(0, s.dustTrail - dt);
    if (s.speed >= SIM.rotateSpeed && s.pitch > 0.1) {
      s.onGround = false;
      s.mode = 'flying';
      if (s.startTick < 0) s.startTick = s.tick;
      s.vy = 2.2;
      say(s, 'Airborne — canyon ahead', 2.5);
    }
    if (s.mode === 'landed' && s.speed < 1.2) {
      s.mode = 'scored';
      s.score = finalScore(s);
    }
    if (!onRunway(s.x, s.z, 30) && s.speed > 12) {
      s.mode = 'crashed';
      s.damage = 1;
      say(s, 'Ran off the mesa edge', 5);
    }
    return s;
  }

  // Airborne: energy trades between speed and height.
  const lift = thermalLiftAt(s.x, s.y, s.z);
  s.thermalLift = lift;
  const wasStalled = s.stalled;
  s.stalled = s.speed < SIM.stallSpeed && s.pitch > 0.1;
  if (s.stalled) {
    s.pitch -= dt * 1.4; // the nose drops on its own
    s.buffet = 1;
    if (!wasStalled) say(s, 'Stall — nose down, ease off', 2.5);
  } else {
    s.buffet = Math.max(0, s.buffet - dt * 2);
  }

  // Dust devils shove the airframe around.
  let devilPush = 0;
  for (const d of dustDevilAt(s.time)) {
    const dist = Math.hypot(s.x - d.x, s.z - d.z);
    if (dist < d.radius && s.y < d.top) {
      devilPush = 1 - dist / d.radius;
      s.roll += Math.sin(s.time * 9) * devilPush * dt * 2.4;
      s.pitch += Math.cos(s.time * 7.3) * devilPush * dt * 1.2;
      if (devilPush > 0.5 && s.time > s.messageUntil) say(s, 'Dust devil!', 1.6);
    }
  }

  const drag = SIM.dragK * s.speed * s.speed;
  const climbTrade = SIM.gravity * Math.sin(s.pitch) * SIM.climbEnergyK;
  s.speed = clamp(
    s.speed + (power * SIM.thrustAccel - drag - climbTrade) * dt,
    0,
    SIM.maxSpeed,
  );
  s.heading += s.roll * SIM.turnRate * clamp(s.speed / 40, 0.4, 1.3) * dt;
  const sink = s.stalled ? 6.5 : Math.max(0, (SIM.stallSpeed - s.speed) * 0.12);
  s.vy = Math.sin(s.pitch) * s.speed * 0.92 + lift - sink + devilPush * 1.5;

  const prevX = s.x;
  const prevY = s.y;
  const prevZ = s.z;
  const fx = Math.sin(s.heading);
  const fz = -Math.cos(s.heading);
  s.x += (fx * s.speed * Math.cos(s.pitch) + wind.x * 0.35) * dt;
  s.z += (fz * s.speed * Math.cos(s.pitch) + wind.z * 0.35) * dt;
  s.y += s.vy * dt;
  s.dustTrail = Math.max(0, s.dustTrail - dt * 0.5);

  // Ring course progress.
  if (s.nextRing < s.ringCount) {
    const ring = s.rings[s.nextRing];
    if (ring && ringCrossed(ring, prevX, prevY, prevZ, s.x, s.y, s.z)) {
      ring.passed = true;
      s.ringsPassed += 1;
      s.nextRing += 1;
      say(
        s,
        s.nextRing >= s.ringCount
          ? 'All rings — bring her home'
          : `Ring ${s.ringsPassed}/${s.ringCount}`,
        2.5,
      );
    }
  }

  // Terrain contact.
  const groundNow = surfaceHeight(s.x, s.z);
  if (s.y <= groundNow + SIM.gearHeight) {
    const sinkRate = Math.max(0, -s.vy);
    if (onRunway(s.x, s.z, 26) && sinkRate <= SIM.hardSink + 1.5 && s.speed < 46) {
      judgeTouchdown(s, sinkRate, groundNow);
    } else if (s.vy < -1 || s.speed > 20) {
      judgeTouchdown(s, Math.max(sinkRate, SIM.hardSink + 1), groundNow);
    } else {
      s.y = groundNow + SIM.gearHeight;
    }
  }
  if (s.y > 1400) s.y = 1400;
  return s;
}

export function objectiveText(s, mission) {
  if (s.mode === 'ready') return 'Throttle up (W or Shift), rotate at 55 kt';
  if (s.mode === 'crashed') return 'Sortie over — press R to fly again';
  if (s.mode === 'scored') return 'Sortie scored — press R to fly again';
  if (s.mode === 'landed') return 'Roll out and brake (Space)';
  if (mission.kind === 'drop') {
    if (s.cratesLeft > 0) return `Drop ${s.cratesLeft} crate${s.cratesLeft > 1 ? 's' : ''} on the village pads (Space)`;
    return 'Crates away — land on the mesa strip';
  }
  if (s.nextRing < s.ringCount) return `Ring ${s.ringsPassed + 1} of ${s.ringCount} — follow the amber pillar`;
  return 'All rings banked — land on the mesa strip';
}

export function targetPoint(s, mission) {
  if (mission.kind === 'drop' && s.cratesLeft > 0) {
    const pad = VILLAGE.pads[s.cratesScored % VILLAGE.pads.length];
    return { x: pad.x, y: surfaceHeight(pad.x, pad.z) + 30, z: pad.z, label: pad.name };
  }
  if (s.nextRing < s.ringCount) {
    const r = s.rings[s.nextRing];
    return { x: r.x, y: r.y, z: r.z, label: `Ring ${s.nextRing + 1}` };
  }
  return { x: 618, y: 330, z: -1500, label: 'Mesa strip' };
}
