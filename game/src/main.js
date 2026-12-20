// main.js — boot, input and the fixed-step loop. Keyboard and mouse
// fly the biplane; the menu picks a contract; staged ?shot= states
// park the plane for screenshots.

import { SIM, clamp } from './config.js';
import { newFlight, stepFlight, dropCrate } from './flight.js';
import { MISSIONS, missionByIndex } from './missions.js';
import { createRenderer } from './render.js';
import { drawHud, drawScoreCard } from './hud.js';
import { createAudio } from './audio.js';
import { applyShot, shotMissionIndex } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const renderer = createRenderer(canvas);
const audio = createAudio();
const menu = document.getElementById('menu');
const help = document.getElementById('help');

let missionIndex = 0;
let mission = missionByIndex(0);
let state = null;
let viewMode = 'chase';
let paused = false;
let flying = false;
const keys = new Set();
const mouse = { x: 0, y: 0, movedAt: -10, down: false };

function startMission(i) {
  missionIndex = i;
  mission = missionByIndex(i);
  state = newFlight({
    fuel: mission.fuel,
    ringCount: mission.ringCount,
    crates: mission.crates,
    sunT: mission.sunT,
    sunRate: mission.sunRate,
  });
  viewMode = 'chase';
  paused = false;
  flying = true;
  renderer.resetCamera();
  menu.style.display = 'none';
  help.style.display = 'none';
  audio.unlock();
}

function readInput(now) {
  const input = { pitchIn: 0, rollIn: 0, throttleIn: 0, brake: 0 };
  if (keys.has('ArrowUp')) input.pitchIn += 1;
  if (keys.has('ArrowDown')) input.pitchIn -= 1;
  if (keys.has('ArrowRight')) input.rollIn += 1;
  if (keys.has('ArrowLeft')) input.rollIn -= 1;
  if (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight')) input.throttleIn += 1;
  if (keys.has('KeyS') || keys.has('ControlLeft') || keys.has('ControlRight')) input.throttleIn -= 1;
  if (keys.has('Space')) input.brake = 1;
  const mouseFresh = now - mouse.movedAt < 2.5 || mouse.down;
  if (mouseFresh && flying) {
    const rect = canvas.getBoundingClientRect();
    const relX = (mouse.x - rect.left) / rect.width - 0.5;
    const relY = (mouse.y - rect.top) / rect.height - 0.5;
    input.rollIn += clamp(relX * 2.4, -1, 1);
    input.pitchIn += clamp(-relY * 2.4, -1, 1);
  }
  input.pitchIn = clamp(input.pitchIn, -1, 1);
  input.rollIn = clamp(input.rollIn, -1, 1);
  return input;
}

window.addEventListener('keydown', e => {
  if (e.code === 'Space') e.preventDefault();
  if (keys.has(e.code)) return;
  keys.add(e.code);
  if (!state) return;
  if (e.code === 'KeyC') viewMode = viewMode === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyP' || e.code === 'Escape') paused = !paused;
  if (e.code === 'KeyR') startMission(missionIndex);
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyH') {
    help.style.display = help.style.display === 'none' ? 'flex' : 'none';
  }
  if (e.code === 'Space' || e.code === 'KeyB') {
    if (state.mode === 'flying' && dropCrate(state)) audio.drop();
  }
  const picks = { Digit1: 0, Digit2: 1, Digit3: 2, Digit0: 3 };
  if (e.code in picks) startMission(picks[e.code]);
  if (e.code === 'Enter' && !flying) startMission(missionIndex);
});

window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.movedAt = performance.now() / 1000;
});
window.addEventListener('mousedown', () => {
  mouse.down = true;
  audio.unlock();
});
window.addEventListener('mouseup', () => {
  mouse.down = false;
});

menu.querySelectorAll('button[data-mission]').forEach(btn => {
  btn.addEventListener('click', () => startMission(Number(btn.dataset.mission)));
});

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
let shotFrames = 0;

if (shotName) {
  missionIndex = shotMissionIndex(shotName);
  mission = missionByIndex(missionIndex);
  state = newFlight({
    fuel: mission.fuel,
    ringCount: mission.ringCount,
    crates: mission.crates,
    sunT: mission.sunT,
    sunRate: 0,
  });
  viewMode = applyShot(state, shotName);
  flying = true;
  menu.style.display = 'none';
} else {
  startMission(0);
  flying = false;
  menu.style.display = 'flex';
}

window.__game = {
  startMission,
  debugState() {
    if (!state) return {};
    return {
      mode: state.mode,
      x: Math.round(state.x),
      y: Math.round(state.y),
      z: Math.round(state.z),
      speed: Math.round(state.speed),
      heading: Number(state.heading.toFixed(3)),
      ringsPassed: state.ringsPassed,
      fuel: Number(state.fuel.toFixed(3)),
      onGround: state.onGround,
    };
  },
};

let last = performance.now();
let accumulator = 0;
let prevRings = 0;
let prevCrates = 0;
let prevMode = 'ready';

function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let elapsed = Math.min(0.25, (nowMs - last) / 1000);
  last = nowMs;
  if (!state) return;

  if (shotName) {
    state.time += elapsed;
    const { project } = renderer.render(state, viewMode);
    drawHud(ctx, state, mission, viewMode, project);
    shotFrames += 1;
    if (shotFrames >= 3) window.__shotReady = true;
    return;
  }

  if (flying && !paused) {
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= SIM.dt && steps < 40) {
      stepFlight(state, readInput(now));
      accumulator -= SIM.dt;
      steps += 1;
    }
    if (state.ringsPassed > prevRings) audio.ring();
    if (state.cratesScored > prevCrates) audio.ring();
    if (state.mode === 'landed' && prevMode === 'flying') {
      audio.touchdown(state.landing && state.landing.firm);
    }
    if (state.mode === 'crashed' && prevMode !== 'crashed') audio.crash();
    if (state.mode === 'scored' && prevMode !== 'scored') audio.score();
    prevRings = state.ringsPassed;
    prevCrates = state.cratesScored;
    prevMode = state.mode;
    audio.update(state);
  }

  const { project } = renderer.render(state, viewMode);
  drawHud(ctx, state, mission, viewMode, project);
  drawScoreCard(ctx, state, mission);
  if (paused) {
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffe9b8';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — P to resume', canvas.width / 2, canvas.height / 2);
  }
}

requestAnimationFrame(frame);
