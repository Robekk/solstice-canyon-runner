// hud.js — the pilot's readouts: big cyan altitude, speed and heading,
// a compass tape, fuel and temperature bars, a variometer, a canyon
// minimap and a pointer that always knows where the job is.

import { VIEW, PALETTE, clamp } from './config.js';
import { riverCenterX, VILLAGE } from './world.js';
import { objectiveText, targetPoint } from './flight.js';

const W = VIEW.width;
const H = VIEW.height;

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,14,28,0.66)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(125,249,255,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function readout(ctx, x, y, label, value, unit) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(190,240,255,0.75)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText(label, x, y);
  ctx.fillStyle = PALETTE.hudCyan;
  ctx.font = '700 34px ui-monospace, monospace';
  ctx.fillText(value, x, y + 34);
  const valueWidth = ctx.measureText(value).width;
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(190,240,255,0.85)';
  ctx.fillText(unit, x + valueWidth + 6, y + 34);
}

export function headingDegrees(heading) {
  return Math.round((((heading * 180) / Math.PI) % 360 + 360) % 360);
}

function drawCompass(ctx, s) {
  const cx = W / 2;
  const cy = 34;
  const half = 190;
  panel(ctx, cx - half, cy - 16, half * 2, 34);
  const deg = headingDegrees(s.heading);
  ctx.save();
  ctx.beginPath();
  ctx.rect(cx - half + 4, cy - 14, half * 2 - 8, 30);
  ctx.clip();
  ctx.font = '700 15px ui-monospace, monospace';
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 15) {
    const shown = ((deg + d) % 360 + 360) % 360;
    const x = cx + d * 3.1;
    const snapped = ((Math.round(shown / 15) * 15) % 360 + 360) % 360;
    const label =
      snapped === 0 ? 'N' : snapped === 90 ? 'E' : snapped === 180 ? 'S' : snapped === 270 ? 'W' : String(Math.round(snapped / 10));
    ctx.fillStyle = shown % 90 === 0 ? '#ffd166' : 'rgba(190,240,255,0.85)';
    ctx.fillText(label, x, cy + 6);
    ctx.fillRect(x - 0.5, cy + 10, 1, 5);
  }
  ctx.restore();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy - 16);
  ctx.lineTo(cx + 6, cy - 16);
  ctx.lineTo(cx, cy - 7);
  ctx.closePath();
  ctx.fill();
}

function drawMinimap(ctx, s, mission) {
  const mx = 18;
  const my = H - 178;
  const mw = 150;
  const mh = 160;
  panel(ctx, mx, my, mw, mh);
  const toMap = (x, z) => [
    mx + mw / 2 + (x / 3400) * (mw / 2),
    my + mh / 2 + (z / 3400) * (mh / 2),
  ];
  ctx.strokeStyle = 'rgba(15,200,200,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -3200; z <= 3200; z += 160) {
    const [px, py] = toMap(riverCenterX(z), z);
    if (z === -3200) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  const [rx, ry] = toMap(618, -1500);
  ctx.fillStyle = '#f4ead2';
  ctx.fillRect(rx - 2, ry - 8, 4, 16);
  const [vx, vy] = toMap(VILLAGE.x, VILLAGE.z);
  ctx.fillStyle = '#ffb020';
  ctx.beginPath();
  ctx.arc(vx, vy, 3.4, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < s.ringCount; i++) {
    const r = s.rings[i];
    if (!r) continue;
    const [px, py] = toMap(r.x, r.z);
    ctx.beginPath();
    ctx.arc(px, py, i === s.nextRing ? 4.4 : 3, 0, Math.PI * 2);
    ctx.fillStyle = r.passed ? '#40e0c4' : i === s.nextRing ? '#ffd166' : 'rgba(255,176,32,0.6)';
    ctx.fill();
  }
  const target = targetPoint(s, mission);
  const [tx, ty] = toMap(target.x, target.z);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(tx, ty, 7, 0, Math.PI * 2);
  ctx.stroke();
  const [px, py] = toMap(s.x, s.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.heading);
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(4.6, 5);
  ctx.lineTo(-4.6, 5);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(190,240,255,0.8)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CANYON', mx + 8, my + 16);
}

function drawTargetPointer(ctx, s, mission, project) {
  const target = targetPoint(s, mission);
  const dist = Math.hypot(target.x - s.x, target.z - s.z);
  const p = project ? project(target.x, target.y, target.z) : null;
  ctx.textAlign = 'center';
  if (p && p.x > 40 && p.x < W - 40 && p.y > 60 && p.y < H - 60) {
    // The next ring already draws its own amber circle; the HUD only
    // adds the distance above it instead of a second ring.
    const isRing = mission.kind !== 'drop' && s.nextRing < s.ringCount;
    if (!isRing) {
      ctx.strokeStyle = 'rgba(255,209,102,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillText(`${Math.round(dist)} m`, p.x, p.y - (isRing ? 44 : 24));
  } else {
    const bearing = Math.atan2(target.x - s.x, -(target.z - s.z));
    let rel = bearing - s.heading;
    rel = ((rel + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    const cx = W / 2;
    const cy = H * 0.42;
    const ax = cx + Math.sin(rel) * 150;
    const ay = cy - Math.cos(rel) * 60;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(8, 8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.font = '700 14px ui-monospace, monospace';
    ctx.fillText(`${target.label} ${Math.round(dist)} m`, ax, ay + 26);
  }
}

export function drawHud(ctx, s, mission, viewMode, project) {
  const altFt = Math.round(s.y * 3.281);
  const spdKt = Math.round(s.speed * 1.944);
  const hdg = headingDegrees(s.heading);
  panel(ctx, 18, 18, 330, 118);
  readout(ctx, 34, 46, 'ALTITUDE', String(altFt), 'FT');
  readout(ctx, 168, 46, 'SPEED', String(spdKt), 'KT');
  readout(ctx, 262, 46, 'HEADING', String(hdg).padStart(3, '0'), '°');
  ctx.fillStyle = 'rgba(190,240,255,0.85)';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const vario = `${s.vy >= 0 ? '+' : ''}${s.vy.toFixed(1)} m/s`;
  ctx.fillText(`VARIO ${vario}`, 34, 122);
  ctx.fillText(`WIND ${s.windX.toFixed(1)}E ${s.windZ.toFixed(1)}S`, 150, 122);
  if (s.thermalLift > 0.4) {
    ctx.fillStyle = '#5ee88a';
    ctx.fillText(`THERMAL +${s.thermalLift.toFixed(1)}`, 262, 122);
  }
  drawCompass(ctx, s);

  // Right-hand systems panel: fuel, temperature, throttle, score.
  const px = W - 238;
  panel(ctx, px, 18, 220, 158);
  ctx.fillStyle = 'rgba(190,240,255,0.85)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillText('FUEL', px + 16, 44);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(px + 16, 50, 188, 11);
  ctx.fillStyle = s.fuel < 0.18 ? '#ff5a3d' : '#ffb020';
  ctx.fillRect(px + 16, 50, 188 * clamp(s.fuel, 0, 1), 11);
  ctx.fillStyle = 'rgba(190,240,255,0.85)';
  ctx.fillText('ENGINE TEMP', px + 16, 84);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(px + 16, 90, 188, 11);
  ctx.fillStyle = s.temp > 1 ? '#ff5a3d' : '#ff9a3d';
  ctx.fillRect(px + 16, 90, 188 * clamp(s.temp / 1.3, 0, 1), 11);
  ctx.fillStyle = 'rgba(190,240,255,0.85)';
  ctx.fillText('THROTTLE', px + 16, 124);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(px + 16, 130, 188, 11);
  ctx.fillStyle = '#7df9ff';
  ctx.fillRect(px + 16, 130, 188 * s.throttle, 11);
  ctx.fillStyle = '#ffd166';
  ctx.font = '700 16px ui-monospace, monospace';
  const liveScore =
    s.ringsPassed * 1200 + s.cratePoints + (s.landing ? s.landing.points : 0);
  ctx.fillText(`SCORE ${liveScore}`, px + 16, 166);

  drawMinimap(ctx, s, mission);
  drawTargetPointer(ctx, s, mission, project);

  // Objective and message lines, centred low; in the cockpit they sit
  // above the instrument panel instead of across it.
  const objectiveY = viewMode === 'cockpit' ? H * 0.685 : H - 64;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,14,28,0.6)';
  const objective = objectiveText(s, mission);
  ctx.font = '600 17px system-ui, sans-serif';
  const ow = ctx.measureText(objective).width + 36;
  ctx.beginPath();
  ctx.roundRect(W / 2 - ow / 2, objectiveY, ow, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(objective, W / 2, objectiveY + 21);
  if (s.time < s.messageUntil && s.message) {
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillStyle = '#7df9ff';
    ctx.fillText(s.message, W / 2, objectiveY - 14);
  }
  if (s.stalled) {
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = Math.floor(s.time * 4) % 2 ? '#ffb020' : '#ff5a3d';
    ctx.fillText('STALL', W / 2, 96);
  }
  ctx.fillStyle = 'rgba(230,240,255,0.75)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    `${mission.name} · ${viewMode === 'cockpit' ? 'COCKPIT' : 'CHASE'} · C camera · H help`,
    W - 18,
    H - 14,
  );
}

export function drawScoreCard(ctx, s, mission) {
  if (s.mode !== 'scored' || !s.score) return;
  const sc = s.score;
  const x = W / 2 - 230;
  const y = H / 2 - 168;
  panel(ctx, x, y, 460, 336);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`${mission.name} — ${sc.grade}`, W / 2, y + 48);
  ctx.font = '600 17px ui-monospace, monospace';
  ctx.fillStyle = '#eaf6ff';
  const rows = [
    ['Rings', sc.ringPoints],
    ['Supply drops', sc.cratePoints],
    ['Landing', sc.landingPoints],
    ['Time bonus', sc.timeBonus],
    ['Dusk bonus', sc.duskBonus],
    ['Damage', -sc.damagePenalty],
  ];
  rows.forEach(([label, value], i) => {
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 60, y + 96 + i * 32);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), x + 400, y + 96 + i * 32);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7df9ff';
  ctx.font = '800 26px ui-monospace, monospace';
  ctx.fillText(`TOTAL ${sc.total}`, W / 2, y + 310);
}
