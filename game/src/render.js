// render.js — a software-3D canvas renderer for the canyon: strata
// mesas and a teal river under a setting sun, the mesa runway with
// PAPI lights, amber rings with a light pillar, dust-spiral thermals,
// the adobe village, and a cream biplane drawn as a projected mesh.
// The cockpit view adds six lit gauges over the same world.

import { VIEW, PALETTE, RUNWAY, WORLD, clamp, lerp, mixColor, rgb } from './config.js';
import {
  terrainHeight,
  surfaceHeight,
  isRiver,
  riverDistance,
  riverCenterX,
  THERMALS,
  dustDevilAt,
  villageHouses,
  bridgeSpan,
  treeSpots,
  VILLAGE,
} from './world.js';
import { hash2 } from './random.js';

const DUSK = {
  rockLit: [150, 62, 58],
  rockMid: [118, 58, 66],
  rockShade: [52, 30, 58],
  strataBand: [168, 92, 62],
  plateauTop: [138, 82, 62],
  river: [10, 96, 110],
};

function duskMix(color, duskColor, sunT) {
  return mixColor(color, duskColor, sunT * 0.55);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = VIEW.width;
  const H = VIEW.height;
  const cam = { heading: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };
  const village = villageHouses();

  function buildCamera(s, viewMode) {
    const fx = Math.sin(s.heading);
    const fz = -Math.cos(s.heading);
    if (viewMode === 'cockpit') {
      cam.heading = s.heading;
      cam.pitch = s.pitch;
      cam.roll = s.roll;
      cam.x = s.x + fx * 0.6;
      cam.y = s.y + 1.25;
      cam.z = s.z + fz * 0.6;
      cam.lookX = s.x + fx * 120;
      cam.lookY = s.y + Math.sin(s.pitch) * 120;
      cam.lookZ = s.z + fz * 120;
    } else {
      if (!cam.init) {
        // First frame (or a fresh mission): snap behind the plane
        // instead of swinging in from wherever the camera was.
        cam.heading = s.heading;
        cam.pitch = s.pitch * 0.55;
        cam.roll = s.roll * 0.38;
        cam.init = true;
      }
      const turn = ((s.heading - cam.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      cam.heading += turn * 0.08;
      cam.pitch += (s.pitch * 0.55 - cam.pitch) * 0.07;
      cam.roll += (s.roll * 0.38 - cam.roll) * 0.09;
      const bx = Math.sin(cam.heading);
      const bz = -Math.cos(cam.heading);
      cam.x = s.x - bx * VIEW.chaseBack;
      cam.y = s.y + VIEW.chaseUp - Math.sin(cam.pitch) * 6;
      cam.z = s.z - bz * VIEW.chaseBack;
      cam.lookX = s.x + fx * 34;
      cam.lookY = s.y + 1 + Math.sin(s.pitch) * 30;
      cam.lookZ = s.z + fz * 34;
    }
    let fxv = cam.lookX - cam.x;
    let fyv = cam.lookY - cam.y;
    let fzv = cam.lookZ - cam.z;
    const fl = Math.hypot(fxv, fyv, fzv) || 1;
    fxv /= fl; fyv /= fl; fzv /= fl;
    let rx = -fzv;
    let rz = fxv;
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl; rz /= rl;
    // Up = right x forward (right is horizontal, so this points skyward),
    // then roll the pair around forward.
    let ux = -rz * fyv;
    let uy = rz * fxv - rx * fzv;
    let uz = rx * fyv;
    const ul = Math.hypot(ux, uy, uz) || 1;
    ux /= ul; uy /= ul; uz /= ul;
    const cr = Math.cos(cam.roll);
    const sr = Math.sin(cam.roll);
    cam.f = [fxv, fyv, fzv];
    cam.r = [rx * cr + ux * sr, uy * sr, rz * cr + uz * sr];
    cam.u = [ux * cr - rx * sr, uy * cr, uz * cr - rz * sr];
    return cam;
  }

  function project(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const depth = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    if (depth < 1.4) return null;
    const px = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
    const py = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
    return {
      x: W / 2 + (px / depth) * VIEW.focal,
      y: H / 2 - (py / depth) * VIEW.focal,
      depth,
      scale: VIEW.focal / depth,
    };
  }

  function poly(points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSky(s) {
    const top = mixColor(PALETTE.skyTop, [16, 18, 48], s.sunT);
    const mid = mixColor(PALETTE.skyMid, [96, 48, 74], s.sunT);
    const low = mixColor(PALETTE.skyLow, [232, 116, 64], s.sunT);
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    grad.addColorStop(0, rgb(top));
    grad.addColorStop(0.55, rgb(mid));
    grad.addColorStop(1, rgb(low));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // The low sun, west over the canyon mouth.
    const elev = lerp(0.2, 0.03, s.sunT);
    const sunDir = [-0.74, elev, -0.62];
    const sp = project(
      cam.x + sunDir[0] * 4000,
      cam.y + sunDir[1] * 4000,
      cam.z + sunDir[2] * 4000,
    );
    if (sp) {
      const halo = ctx.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, 190);
      halo.addColorStop(0, 'rgba(255,214,140,0.85)');
      halo.addColorStop(0.35, 'rgba(255,160,84,0.35)');
      halo.addColorStop(1, 'rgba(255,140,70,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sp.x - 200, sp.y - 200, 400, 400);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 34, 0, Math.PI * 2);
      ctx.fillStyle = rgb(PALETTE.sunCore);
      ctx.fill();
    }
    // Apricot clouds on a slow deterministic ring, high and soft.
    for (let i = 0; i < 11; i++) {
      const a = i * 2.399 + 0.7;
      const cx = Math.cos(a) * 2900;
      const cz = Math.sin(a) * 2900;
      const cy = 700 + hash2(i, 3) * 320;
      const p = project(cam.x + cx, cy, cam.z + cz);
      if (!p) continue;
      const w = 130 * p.scale * 2.2;
      ctx.fillStyle = `rgba(255,${Math.round(196 - s.sunT * 40)},150,0.28)`;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(
          p.x + (k - 1.5) * w * 0.42,
          p.y + (k % 2) * 7 - (k === 1 ? w * 0.08 : 0),
          w * 0.5,
          w * 0.24,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }

  function terrainColor(x, z, h, slopeEast, depth) {
    const d = riverDistance(x, z);
    let base;
    if (d < 58 && h < WORLD.floorY + 14) {
      const foam = hash2(Math.floor(x / 22), Math.floor(z / 22), 61) > 0.86;
      base = foam ? PALETTE.riverFoam : duskMix(PALETTE.river, DUSK.river, lastSunT);
    } else {
      // A smooth height ramp with thin dark strata seams, so the walls
      // read as layered rock instead of a checkerboard.
      const t = clamp((h - WORLD.floorY) / (WORLD.plateauY - WORLD.floorY), 0, 1);
      base = mixColor(
        duskMix(PALETTE.rockMid, DUSK.rockMid, lastSunT),
        duskMix(PALETTE.rockLit, DUSK.rockLit, lastSunT),
        t,
      );
      base = mixColor(base, duskMix(PALETTE.strataBand, DUSK.strataBand, lastSunT), clamp((t - 0.35) * 1.6, 0, 0.55));
      if (h > WORLD.plateauY - 16) base = duskMix(PALETTE.plateauTop, DUSK.plateauTop, lastSunT);
      if (h < WORLD.floorY + 22) base = mixColor(base, [226, 178, 116], 0.5);
      const seam = (h / WORLD.strataStep) % 1;
      const seamShade = seam < 0.22 ? 0.72 : 1;
      // West-facing slopes catch the sun; east faces fall into plum
      // shade. Quantised to six steps so the walls band like rock
      // instead of shimmering per quad.
      const rawShade = clamp(0.86 + slopeEast * 0.55, 0.5, 1.16);
      const shade = (Math.round(rawShade * 10) / 10) * seamShade;
      base = [
        clamp(Math.round(base[0] * shade), 0, 255),
        clamp(Math.round(base[1] * shade), 0, 255),
        clamp(Math.round(base[2] * shade), 0, 255),
      ];
    }
    // Aerial perspective: far mesas melt into the apricot haze.
    const fog = clamp((depth / VIEW.terrainRadius) ** 2, 0, 1) * 0.5;
    return mixColor(base, mixColor(PALETTE.skyLow, [232, 116, 64], lastSunT), fog);
  }

  let lastSunT = 0.12;

  function terrainLayer(s, step, radius, minRadius) {
    // One heightfield layer on a shared grid; quads reuse corners
    // instead of re-sampling the noise field four times each.
    const cx = Math.round(s.x / step) * step;
    const cz = Math.round(s.z / step) * step;
    const n = Math.floor(radius / step);
    const size = n * 2 + 1;
    const heights = new Float32Array(size * size);
    const points = new Array(size * size);
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = cx + (i - n) * step;
        const z = cz + (j - n) * step;
        const h = terrainHeight(x, z);
        heights[j * size + i] = h;
        points[j * size + i] = project(x, h, z);
      }
    }
    const quads = [];
    for (let j = 0; j < size - 1; j++) {
      for (let i = 0; i < size - 1; i++) {
        const qx = cx + (i - n) * step + step / 2;
        const qz = cz + (j - n) * step + step / 2;
        if (minRadius > 0 && Math.hypot(qx - s.x, qz - s.z) < minRadius) continue;
        const p0 = points[j * size + i];
        const p1 = points[j * size + i + 1];
        const p2 = points[(j + 1) * size + i + 1];
        const p3 = points[(j + 1) * size + i];
        if (!p0 || !p1 || !p2 || !p3) continue;
        const depth = (p0.depth + p1.depth + p2.depth + p3.depth) / 4;
        if (depth > radius + 300) continue;
        // Skip quads entirely off-screen; most of the grid is.
        const minX = Math.min(p0.x, p1.x, p2.x, p3.x);
        const maxX = Math.max(p0.x, p1.x, p2.x, p3.x);
        const minY = Math.min(p0.y, p1.y, p2.y, p3.y);
        const maxY = Math.max(p0.y, p1.y, p2.y, p3.y);
        if (maxX < 0 || minX > W || maxY < 0 || minY > H) continue;
        const h = heights[j * size + i];
        const hWest = heights[j * size + Math.max(0, i - 1)];
        const hEast = heights[j * size + Math.min(size - 1, i + 1)];
        const slopeEast = (hWest - hEast) / (2 * step);
        quads.push({ pts: [p0, p1, p2, p3], depth, x: qx, z: qz, h, slopeEast });
      }
    }
    quads.sort((a, b) => b.depth - a.depth);
    // Consecutive quads of one colour share a single fill call: the
    // painter order is unchanged, the rasteriser just sees fewer,
    // larger paths.
    let currentFill = null;
    for (const q of quads) {
      const fill = rgb(terrainColor(q.x, q.z, q.h, q.slopeEast, q.depth));
      if (fill !== currentFill) {
        if (currentFill !== null) ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = fill;
        currentFill = fill;
      }
      ctx.moveTo(q.pts[0].x, q.pts[0].y);
      ctx.lineTo(q.pts[1].x, q.pts[1].y);
      ctx.lineTo(q.pts[2].x, q.pts[2].y);
      ctx.lineTo(q.pts[3].x, q.pts[3].y);
      ctx.closePath();
    }
    if (currentFill !== null) ctx.fill();
  }

  function drawTerrain(s) {
    lastSunT = s.sunT;
    // Two layers keep overdraw low: a coarse far ring of mesas melting
    // into haze, then the fine canyon floor and walls the pilot reads.
    terrainLayer(s, 210, 2900, 1180);
    terrainLayer(s, VIEW.terrainStep, 1250, 0);
  }

  function cameraSpace(x, y, z) {
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    return {
      cx: dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2],
      cy: dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2],
      depth: dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2],
    };
  }

  function clipNearPlane(points) {
    // Sutherland-Hodgman against depth >= 1.6, so a quad straddling
    // the camera (the runway under the chase view) still draws.
    const NEAR = 1.6;
    const out = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const aIn = a.depth >= NEAR;
      const bIn = b.depth >= NEAR;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        const t = (NEAR - a.depth) / (b.depth - a.depth);
        out.push({
          cx: a.cx + (b.cx - a.cx) * t,
          cy: a.cy + (b.cy - a.cy) * t,
          depth: NEAR,
        });
      }
    }
    return out;
  }

  function groundQuad(x, z, w, l, heading, y, fill) {
    const fx = Math.sin(heading);
    const fz = -Math.cos(heading);
    const rx = Math.cos(heading);
    const rz = Math.sin(heading);
    const corners = [
      [x - rx * w / 2 - fx * l / 2, z - rz * w / 2 - fz * l / 2],
      [x + rx * w / 2 - fx * l / 2, z + rz * w / 2 - fz * l / 2],
      [x + rx * w / 2 + fx * l / 2, z + rz * w / 2 + fz * l / 2],
      [x - rx * w / 2 + fx * l / 2, z - rz * w / 2 + fz * l / 2],
    ];
    const clipped = clipNearPlane(corners.map(([px, pz]) => cameraSpace(px, y, pz)));
    if (clipped.length < 3) return;
    const pts = clipped.map(p => ({
      x: W / 2 + (p.cx / p.depth) * VIEW.focal,
      y: H / 2 - (p.cy / p.depth) * VIEW.focal,
    }));
    poly(pts, fill);
  }

  function drawRunway(s) {
    const y = WORLD.plateauY + 0.4;
    groundQuad(RUNWAY.x, RUNWAY.z, RUNWAY.width, RUNWAY.length, 0, y, '#3c3444');
    // Threshold piano keys at both ends.
    for (const endSign of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const x = RUNWAY.x - RUNWAY.width / 2 + 5 + i * 7;
        const z = RUNWAY.z + endSign * (RUNWAY.length / 2 - 16);
        groundQuad(x, z, 3.4, 26, 0, y + 0.15, '#f4ead2');
      }
    }
    for (let z = -RUNWAY.length / 2 + 60; z < RUNWAY.length / 2 - 40; z += 62) {
      groundQuad(RUNWAY.x, RUNWAY.z + z, 1.6, 30, 0, y + 0.15, '#f4ead2');
    }
    // Edge lights, glowing harder as the sun drops.
    const glow = 0.35 + s.sunT * 0.65;
    for (let z = -RUNWAY.length / 2; z <= RUNWAY.length / 2; z += 72) {
      for (const side of [-1, 1]) {
        const p = project(RUNWAY.x + side * (RUNWAY.width / 2 + 2), y + 1.2, RUNWAY.z + z);
        if (!p) continue;
        const r = clamp(2.4 * p.scale, 1.2, 5);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,190,90,${0.16 * glow})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,214,140,${glow})`;
        ctx.fill();
      }
    }
    drawPapi(s);
    drawWindsock(s);
  }

  function drawPapi(s) {
    // Four lamps beside the south threshold; whites count the glidepath.
    const thresholdZ = RUNWAY.z + RUNWAY.length / 2;
    const dist = Math.max(40, s.z - thresholdZ);
    const heightAbove = s.y - WORLD.plateauY;
    const angle = Math.atan2(heightAbove, dist) * (180 / Math.PI);
    const whites = angle > 3.4 ? 4 : angle > 3.0 ? 3 : angle > 2.6 ? 2 : angle > 2.2 ? 1 : 0;
    // Dark backing plate so the lamp row reads against sunlit rock.
    const plateL = project(RUNWAY.x - RUNWAY.width / 2 - 6.5, WORLD.plateauY + 1.6, thresholdZ - 26);
    const plateR = project(RUNWAY.x - RUNWAY.width / 2 - 22.5, WORLD.plateauY + 1.6, thresholdZ - 26);
    if (plateL && plateR) {
      const pr = clamp(4.4 * plateL.scale, 2.2, 10);
      ctx.fillStyle = 'rgba(24,16,28,0.82)';
      ctx.beginPath();
      ctx.roundRect(Math.min(plateL.x, plateR.x) - pr, plateL.y - pr, Math.abs(plateR.x - plateL.x) + pr * 2, pr * 2, pr * 0.6);
      ctx.fill();
    }
    for (let i = 0; i < 4; i++) {
      const p = project(RUNWAY.x - RUNWAY.width / 2 - 9 - i * 3.4, WORLD.plateauY + 1.6, thresholdZ - 26);
      if (!p) continue;
      const r = clamp(4.4 * p.scale, 2.2, 10);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = i < whites ? 'rgba(255,246,218,0.20)' : 'rgba(255,74,61,0.20)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = i < whites ? '#fff6da' : '#ff4a3d';
      ctx.fill();
    }
  }

  function drawWindsock(s) {
    const x = RUNWAY.x + RUNWAY.width / 2 + 14;
    const z = RUNWAY.z + RUNWAY.length / 2 - 40;
    const base = project(x, WORLD.plateauY, z);
    const top = project(x, WORLD.plateauY + 9, z);
    if (!base || !top) return;
    ctx.strokeStyle = '#e8ddc4';
    ctx.lineWidth = clamp(1.4 * top.scale, 1, 3);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    const tip = project(x + s.windX * 1.6, WORLD.plateauY + 8.4, z + s.windZ * 1.6);
    if (tip) {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.strokeStyle = '#ff7a2e';
      ctx.lineWidth = clamp(2.6 * top.scale, 1.4, 5);
      ctx.stroke();
    }
  }

  function drawRings(s) {
    for (let i = 0; i < s.ringCount; i++) {
      const ring = s.rings[i];
      if (!ring) continue;
      const isNext = i === s.nextRing && !ring.passed;
      const rx = Math.cos(ring.heading);
      const rz = Math.sin(ring.heading);
      const pts = [];
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const px = ring.x + rx * Math.cos(a) * ring.radius;
        const pz = ring.z + rz * Math.cos(a) * ring.radius;
        const py = ring.y + Math.sin(a) * ring.radius;
        const p = project(px, py, pz);
        if (p) pts.push(p);
      }
      if (pts.length < 8) continue;
      const centre = project(ring.x, ring.y, ring.z);
      if (isNext && centre) {
        // Light pillar so the next ring reads across the canyon.
        const groundP = project(ring.x, surfaceHeight(ring.x, ring.z), ring.z);
        const topP = project(ring.x, ring.y + 55, ring.z);
        if (groundP && topP) {
          ctx.beginPath();
          ctx.moveTo(groundP.x, groundP.y);
          ctx.lineTo(topP.x, topP.y);
          ctx.strokeStyle = `rgba(255,176,32,${0.22 + 0.1 * Math.sin(s.time * 3)})`;
          ctx.lineWidth = clamp(7 * centre.scale, 2.4, 10);
          ctx.stroke();
        }
        // Chevrons above the ring, pointing the way in.
        ctx.fillStyle = 'rgba(255,214,120,0.95)';
        const cw = clamp(10 * centre.scale, 5, 20);
        for (let c = 0; c < 2; c++) {
          const cy = centre.y - ring.radius * centre.scale - 14 - c * cw * 0.9;
          ctx.beginPath();
          ctx.moveTo(centre.x - cw, cy);
          ctx.lineTo(centre.x, cy + cw * 0.7);
          ctx.lineTo(centre.x + cw, cy);
          ctx.lineTo(centre.x + cw, cy - cw * 0.32);
          ctx.lineTo(centre.x, cy + cw * 0.36);
          ctx.lineTo(centre.x - cw, cy - cw * 0.32);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (const p of pts) ctx.lineTo(p.x, p.y);
      ctx.strokeStyle = ring.passed
        ? 'rgba(64,224,196,0.55)'
        : isNext
          ? 'rgba(255,196,64,0.98)'
          : 'rgba(255,150,40,0.75)';
      ctx.lineWidth = clamp((isNext ? 5.2 : 3.4) * (centre ? centre.scale : 1), 1.6, 8);
      ctx.stroke();
      if (isNext && centre) {
        ctx.beginPath();
        ctx.arc(centre.x, centre.y, clamp(3 * centre.scale, 1.5, 5), 0, Math.PI * 2);
        ctx.fillStyle = '#fff3c4';
        ctx.fill();
      }
    }
  }

  function drawSpiralColumn(x, z, radius, top, time, color, speed) {
    const base = surfaceHeight(x, z);
    // Rotating arc segments read as rising air; full ellipses read as
    // rings, so each level draws a partial arc whose phase turns.
    for (let i = 0; i < 4; i++) {
      const h = base + 30 + i * ((top - base) / 6);
      const p = project(x, h, z);
      if (!p) continue;
      const r = radius * p.scale * (0.3 + i * 0.07);
      const phase = time * speed * 1.6 + i * 1.7;
      ctx.strokeStyle = color;
      ctx.lineWidth = clamp(2.2 * p.scale, 1, 4);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.2, 0, phase, phase + Math.PI * 1.25);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r * 0.72, r * 0.15, 0, phase + 2.6, phase + 2.6 + Math.PI * 0.9);
      ctx.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const t = (time * 0.24 + i / 7) % 1;
      const a = time * speed * 2 + i * 2.4;
      const px = x + Math.cos(a) * radius * 0.55;
      const pz = z + Math.sin(a) * radius * 0.55;
      const py = base + 16 + t * (top - base - 30);
      const p = project(px, py, pz);
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, clamp(2.2 * p.scale, 1, 4), 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }

  function drawThermalsAndDevils(s) {
    for (const t of THERMALS) {
      if (Math.hypot(s.x - t.x, s.z - t.z) > 2800) continue;
      drawSpiralColumn(t.x, t.z, t.radius, t.top, s.time, 'rgba(255,150,60,0.42)', 1.4);
    }
    for (const d of dustDevilAt(s.time)) {
      drawSpiralColumn(d.x, d.z, d.radius, d.top, s.time, 'rgba(232,196,150,0.5)', 3.4);
    }
  }

  function drawBridge() {
    const b = bridgeSpan();
    const deck = [
      project(b.x1, b.y, b.z - 5),
      project(b.x2, b.y, b.z - 5),
      project(b.x2, b.y, b.z + 5),
      project(b.x1, b.y, b.z + 5),
    ];
    if (deck.some(p => !p)) return;
    poly(deck, '#8a5a3c');
    for (const tx of [b.x1 + 30, b.x2 - 30]) {
      const top = project(tx, b.y + 34, b.z);
      const foot = project(tx, terrainHeight(tx, b.z), b.z);
      if (!top || !foot) continue;
      ctx.strokeStyle = '#6e452c';
      ctx.lineWidth = clamp(3 * top.scale, 1.4, 5);
      ctx.beginPath();
      ctx.moveTo(foot.x, foot.y);
      ctx.lineTo(top.x, top.y);
      ctx.stroke();
    }
    const mid = project((b.x1 + b.x2) / 2, b.y + 4, b.z);
    const t1 = project(b.x1 + 30, b.y + 34, b.z);
    const t2 = project(b.x2 - 30, b.y + 34, b.z);
    if (mid && t1 && t2) {
      ctx.strokeStyle = 'rgba(240,220,190,0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(t1.x, t1.y);
      ctx.lineTo(mid.x, mid.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.stroke();
    }
  }

  function drawVillage(s) {
    for (const pad of VILLAGE.pads) {
      const y = surfaceHeight(pad.x, pad.z) + 0.6;
      const pts = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const p = project(pad.x + Math.cos(a) * 24, y, pad.z + Math.sin(a) * 24);
        if (p) pts.push(p);
      }
      if (pts.length > 6) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (const p of pts) ctx.lineTo(p.x, p.y);
        ctx.strokeStyle = 'rgba(255,240,200,0.9)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }
    if (s.flare > 0.05) {
      const pad = VILLAGE.pads[0];
      const p = project(pad.x, surfaceHeight(pad.x, pad.z) + 26, pad.z);
      if (p) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26 * s.flare + 6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(120,255,170,${0.35 * s.flare})`;
        ctx.fill();
      }
    }
    const sorted = [...village.houses].sort(
      (a, b) =>
        Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z),
    );
    for (const house of sorted) {
      const { x, z, y, w, h, d } = house;
      const corners = [
        [x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2],
        [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2],
        [x - w / 2, y + h, z - d / 2], [x + w / 2, y + h, z - d / 2],
        [x + w / 2, y + h, z + d / 2], [x - w / 2, y + h, z + d / 2],
      ].map(([px, py, pz]) => project(px, py, pz));
      if (corners.some(p => !p)) continue;
      poly([corners[4], corners[5], corners[6], corners[7]], rgb(PALETTE.villageRoof));
      poly([corners[0], corners[1], corners[5], corners[4]], rgb(PALETTE.villageWall));
      poly([corners[1], corners[2], corners[6], corners[5]], rgb(mixColor(PALETTE.villageWall, PALETTE.rockShade, 0.25)));
      if (s.sunT > 0.4 && house.lit) {
        const win = project(x, y + h * 0.55, z - d / 2 - 0.4);
        if (win) {
          ctx.fillStyle = 'rgba(255,206,110,0.95)';
          const ws = clamp(2.6 * win.scale, 1.4, 5);
          ctx.fillRect(win.x - ws / 2, win.y - ws / 2, ws, ws);
        }
      }
    }
  }

  function drawTrees(s) {
    const spots = treeSpots(s.x, s.z, 1500);
    for (const t of spots) {
      const base = project(t.x, t.y, t.z);
      const top = project(t.x, t.y + t.s, t.z);
      if (!base || !top) continue;
      const w = clamp(t.s * 0.42 * base.scale, 1.4, 12);
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(46,74,52,0.92)';
      ctx.fill();
    }
  }

  function planeBasis(s) {
    const ch = Math.cos(s.heading);
    const sh = Math.sin(s.heading);
    const cp = Math.cos(s.pitch);
    const sp = Math.sin(s.pitch);
    const cr = Math.cos(s.roll);
    const sr = Math.sin(s.roll);
    const fwd = [sh * cp, sp, -ch * cp];
    const right0 = [ch, 0, sh];
    const up0 = [
      right0[1] * fwd[2] - right0[2] * fwd[1],
      right0[2] * fwd[0] - right0[0] * fwd[2],
      right0[0] * fwd[1] - right0[1] * fwd[0],
    ];
    const right = [
      right0[0] * cr + up0[0] * sr,
      right0[1] * cr + up0[1] * sr,
      right0[2] * cr + up0[2] * sr,
    ];
    const up = [
      up0[0] * cr - right0[0] * sr,
      up0[1] * cr - right0[1] * sr,
      up0[2] * cr - right0[2] * sr,
    ];
    return { fwd, right, up };
  }

  function planePoint(s, basis, lx, ly, lz) {
    return project(
      s.x + basis.right[0] * lx + basis.up[0] * ly + basis.fwd[0] * lz,
      s.y + basis.right[1] * lx + basis.up[1] * ly + basis.fwd[1] * lz,
      s.z + basis.right[2] * lx + basis.up[2] * ly + basis.fwd[2] * lz,
    );
  }

  function drawPlaneMesh(s) {
    const basis = planeBasis(s);
    const P = (lx, ly, lz) => planePoint(s, basis, lx, ly, lz);
    const buffetX = s.buffet > 0 ? Math.sin(s.time * 40) * 0.06 * s.buffet : 0;
    const parts = [];
    const quad = (a, b, c, d, fill) => {
      const pts = [P(...a), P(...b), P(...c), P(...d)];
      if (pts.some(p => !p)) return;
      parts.push({ pts, fill, depth: pts.reduce((t, p) => t + p.depth, 0) / 4 });
    };
    const bx = buffetX;
    // Fuselage: cream tapered body, nose at +z.
    quad([-0.55 + bx, 0.35, 3.1], [0.55 + bx, 0.35, 3.1], [0.2, 0.5, -3.4], [-0.2, 0.5, -3.4], rgb(PALETTE.planeBody));
    quad([-0.55 + bx, -0.4, 3.1], [-0.55 + bx, 0.35, 3.1], [-0.2, 0.5, -3.4], [-0.2, -0.1, -3.4], rgb(mixColor(PALETTE.planeBody, PALETTE.rockShade, 0.22)));
    quad([0.55 + bx, 0.35, 3.1], [0.55 + bx, -0.4, 3.1], [0.2, -0.1, -3.4], [0.2, 0.5, -3.4], rgb(mixColor(PALETTE.planeBody, PALETTE.rockShade, 0.12)));
    // Upper wing vermilion, lower wing ochre.
    quad([-4.9, 1.12, 1.6], [4.9, 1.12, 1.6], [4.9, 1.12, 0.1], [-4.9, 1.12, 0.1], rgb(PALETTE.planeWingTop));
    quad([-4.3, -0.28, 1.5], [4.3, -0.28, 1.5], [4.3, -0.28, 0.1], [-4.3, -0.28, 0.1], rgb(PALETTE.planeWingLow));
    // Tail feathers.
    quad([-1.7, 0.42, -3.3], [1.7, 0.42, -3.3], [1.7, 0.42, -4.1], [-1.7, 0.42, -4.1], rgb(PALETTE.planeWingTop));
    quad([0, 0.4, -3.2], [0, 1.5, -3.9], [0, 0.4, -4.2], [0, 0.4, -3.2], rgb(PALETTE.planeWingTop));
    parts.sort((a, b) => b.depth - a.depth);
    for (const part of parts) poly(part.pts, part.fill);
    // Vermilion cheatline along the fuselage spine.
    const stripeA = P(bx, 0.52, 1.2);
    const stripeB = P(0, 0.54, -2.6);
    if (stripeA && stripeB) {
      ctx.strokeStyle = rgb(PALETTE.planeWingTop);
      ctx.lineWidth = clamp(0.2 * stripeA.scale, 1.6, 5);
      ctx.beginPath();
      ctx.moveTo(stripeA.x, stripeA.y);
      ctx.lineTo(stripeB.x, stripeB.y);
      ctx.stroke();
    }
    // Struts, gear, pilot and the lit instrument coaming.
    ctx.strokeStyle = 'rgba(70,44,30,0.9)';
    ctx.lineWidth = 1.6;
    for (const sx of [-2.3, 2.3, -3.7, 3.7]) {
      const a = P(sx, 1.1, 0.8);
      const b = P(sx * 0.92, -0.26, 0.8);
      if (a && b) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    const pilot = P(0, 0.78, -0.4);
    if (pilot) {
      ctx.beginPath();
      ctx.arc(pilot.x, pilot.y, clamp(0.34 * pilot.scale, 2, 9), 0, Math.PI * 2);
      ctx.fillStyle = '#7a4a2e';
      ctx.fill();
    }
    const panel = P(0, 0.55, 0.35);
    if (panel) {
      ctx.fillStyle = 'rgba(125,249,255,0.9)';
      const w = clamp(0.7 * panel.scale, 3, 16);
      ctx.fillRect(panel.x - w / 2, panel.y - w / 4, w, w / 2);
    }
    for (const wx of [-1.1, 1.1]) {
      const legTop = P(wx * 0.55, -0.3, 1.1);
      const wheel = P(wx, -1.18, 1.2);
      if (legTop && wheel) {
        ctx.strokeStyle = 'rgba(70,44,30,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(legTop.x, legTop.y);
        ctx.lineTo(wheel.x, wheel.y);
        ctx.stroke();
      }
      if (wheel) {
        ctx.beginPath();
        ctx.arc(wheel.x, wheel.y, clamp(0.33 * wheel.scale, 1.8, 8), 0, Math.PI * 2);
        ctx.fillStyle = '#2c2430';
        ctx.fill();
      }
    }
    if (s.cratesLeft > 0) {
      const crate = P(0, -0.85, -0.2);
      if (crate) {
        const w = clamp(0.8 * crate.scale, 3, 18);
        ctx.fillStyle = '#a8763e';
        ctx.fillRect(crate.x - w / 2, crate.y - w / 2, w, w * 0.8);
      }
    }
    // Propeller disc, blurred by throttle.
    const nose = P(bx, 0, 3.35);
    if (nose) {
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, clamp(1.0 * nose.scale, 3, 26), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(240,230,210,${0.08 + s.throttle * 0.13})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(nose.x, nose.y, clamp(0.16 * nose.scale, 1.4, 5), 0, Math.PI * 2);
      ctx.fillStyle = '#3a2c22';
      ctx.fill();
    }
    drawPlaneShadowAndTrails(s, basis);
  }

  function drawPlaneShadowAndTrails(s, basis) {
    const gy = surfaceHeight(s.x, s.z);
    const shadow = project(s.x + 6, gy + 0.5, s.z + 4);
    if (shadow && s.y - gy < 500) {
      const r = clamp(5.4 * shadow.scale, 3, 40) * clamp(1 - (s.y - gy) / 600, 0.3, 1);
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, r, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30,16,30,0.32)';
      ctx.fill();
    }
    if (s.damage > 0.3) {
      for (let i = 1; i <= 9; i++) {
        const back = i * 3.4;
        const p = planePoint(s, basis, Math.sin(s.time * 3 + i) * 0.4, 0.2 + i * 0.14, -3 - back);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp((0.5 + i * 0.22) * p.scale, 2, 22), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(60,52,60,${0.4 - i * 0.035})`;
        ctx.fill();
      }
    }
    if (s.dustTrail > 0.05) {
      for (let i = 1; i <= 7; i++) {
        const p = planePoint(s, basis, (hash2(i, 9) - 0.5) * 2, -1 + i * 0.1, -2 - i * 2.6);
        if (!p) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp((0.6 + i * 0.3) * p.scale, 2, 20), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(214,164,110,${0.34 * s.dustTrail})`;
        ctx.fill();
      }
    }
  }

  function drawCrates(s) {
    for (const c of s.crates) {
      const p = project(c.x, c.y, c.z);
      if (!p) continue;
      const w = clamp(1.1 * p.scale, 2.5, 18);
      if (!c.landed) {
        ctx.beginPath();
        ctx.arc(p.x, p.y - w * 0.9, w * 0.85, Math.PI, 0);
        ctx.fillStyle = '#f2e3c2';
        ctx.fill();
        ctx.strokeStyle = 'rgba(90,60,30,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.8, p.y - w * 0.9);
        ctx.lineTo(p.x, p.y);
        ctx.moveTo(p.x + w * 0.8, p.y - w * 0.9);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
      }
      ctx.fillStyle = '#a8763e';
      ctx.fillRect(p.x - w / 2, p.y - w / 2, w, w * 0.8);
    }
  }

  function drawGauge(cx, cy, r, label, needleAngle, ticks) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#f6ecd2';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#241a20';
    ctx.stroke();
    ctx.strokeStyle = '#4a3826';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= ticks; i++) {
      const a = Math.PI * 0.75 + (i / ticks) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleAngle) * r * 0.72, cy + Math.sin(needleAngle) * r * 0.72);
    ctx.strokeStyle = '#c23b22';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = '#241a20';
    ctx.fill();
    ctx.fillStyle = '#4a3826';
    ctx.font = `600 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy + r * 0.62);
  }

  function drawCockpitPanel(s) {
    // Nose and prop over the panel, wing tips at the edges.
    ctx.fillStyle = 'rgba(38,26,24,0.92)';
    ctx.beginPath();
    ctx.moveTo(W * 0.36, H);
    ctx.lineTo(W * 0.44, H * 0.8);
    ctx.lineTo(W * 0.56, H * 0.8);
    ctx.lineTo(W * 0.64, H);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.82, 58, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(240,230,210,${0.12 + s.throttle * 0.16})`;
    ctx.fill();
    ctx.fillStyle = rgb(PALETTE.planeWingLow);
    ctx.fillRect(0, H * 0.945, W * 0.11, 10);
    ctx.fillRect(W * 0.89, H * 0.945, W * 0.11, 10);
    // The panel itself.
    const panelY = H * 0.735;
    ctx.fillStyle = '#241a20';
    ctx.beginPath();
    ctx.roundRect(W * 0.16, panelY, W * 0.68, H * 0.265, 18);
    ctx.fill();
    ctx.strokeStyle = '#4a3226';
    ctx.lineWidth = 2;
    ctx.stroke();
    const gy = panelY + 74;
    const r = 44;
    const xs = [0.235, 0.345, 0.455, 0.565, 0.675, 0.775].map(f => W * f);
    // Attitude ball.
    ctx.save();
    ctx.beginPath();
    ctx.arc(xs[0], gy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(xs[0], gy);
    ctx.rotate(-s.roll);
    ctx.fillStyle = '#7ec8e8';
    ctx.fillRect(-r, -r + s.pitch * r * 1.4, r * 2, r);
    ctx.fillStyle = '#b07a44';
    ctx.fillRect(-r, s.pitch * r * 1.4, r * 2, r);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(xs[0], gy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#241a20';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#f6ecd2';
    ctx.font = `600 ${Math.round(r * 0.3)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ATT', xs[0], gy + r * 0.62);
    const dial = frac => Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    drawGauge(xs[1], gy, r, 'KT', dial(s.speed * 1.944 / 140), 7);
    drawGauge(xs[2], gy, r, 'ALT', dial(((s.y * 3.281) % 1000) / 1000), 10);
    drawGauge(xs[3], gy, r, 'HDG', dial((((s.heading * 180) / Math.PI) % 360 + 360) % 360 / 360), 12);
    drawGauge(xs[4], gy, r, 'VSI', dial(clamp(s.vy / 14 + 0.5, 0, 1)), 6);
    drawGauge(xs[5], gy, r, 'ENG', dial(s.temp / 1.3), 6);
    // Fuel strip and warning lamps under the gauges.
    const stripX = W * 0.24;
    const stripY = panelY + 138;
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(stripX, stripY, W * 0.3, 12);
    ctx.fillStyle = s.fuel < 0.18 ? '#ff5a3d' : '#ffb020';
    ctx.fillRect(stripX, stripY, W * 0.3 * clamp(s.fuel, 0, 1), 12);
    ctx.fillStyle = '#f6ecd2';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FUEL', stripX, stripY + 30);
    const lamps = [
      ['STALL', s.stalled, '#ffb020'],
      ['TEMP', s.temp > 1, '#ff5a3d'],
      ['FUEL', s.fuel < 0.18, '#ff5a3d'],
      ['LIFT', s.thermalLift > 0.5, '#5ee88a'],
    ];
    lamps.forEach(([name, on, color], i) => {
      const lx = W * 0.58 + i * 62;
      ctx.beginPath();
      ctx.arc(lx, stripY + 6, 8, 0, Math.PI * 2);
      ctx.fillStyle = on ? color : '#3a2a20';
      ctx.fill();
      ctx.fillStyle = '#f6ecd2';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(name, lx, stripY + 30);
    });
    // Throttle quadrant.
    const qx = W * 0.80;
    ctx.fillStyle = '#3a2a20';
    ctx.fillRect(qx, panelY + 30, 14, 110);
    ctx.fillStyle = '#c23b22';
    ctx.fillRect(qx - 5, panelY + 30 + (1 - s.throttle) * 96, 24, 14);
    ctx.fillStyle = '#f6ecd2';
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', qx + 7, panelY + 162);
  }

  function render(s, viewMode) {
    buildCamera(s, viewMode);
    drawSky(s);
    drawTerrain(s);
    drawRunway(s);
    drawBridge();
    drawVillage(s);
    drawTrees(s);
    drawThermalsAndDevils(s);
    drawRings(s);
    drawCrates(s);
    if (viewMode === 'cockpit') {
      drawCockpitPanel(s);
    } else {
      drawPlaneMesh(s);
    }
    return { project };
  }

  function resetCamera() {
    cam.init = false;
  }

  return { render, project, resetCamera };
}
