// config.js — tuning constants for Solstice Canyon Runner.
// Every number the flight model, the world builder and the renderer
// share lives here, so a balance change touches one file.

export const SIM = {
  dt: 1 / 60, // fixed simulation step, seconds
  gravity: 9.81,
  rotateSpeed: 27, // m/s where the biplane leaves the mesa strip
  stallSpeed: 23, // m/s below which the wing quits at high pitch
  maxSpeed: 64, // m/s, about 124 knots flat out
  cruiseSpeed: 46,
  thrustAccel: 15.5, // m/s^2 at full throttle before drag
  dragK: 0.0038, // quadratic drag coefficient
  climbEnergyK: 0.62, // speed traded for climb, and back in a dive
  turnRate: 0.85, // heading change per radian of bank, per second
  maxPitch: 0.52, // radians, about 30 degrees
  maxRoll: 0.95, // radians, about 54 degrees of bank
  gearHeight: 2.1, // metres from belly reference to wheel contact
  hardSink: 4.6, // m/s sink at touchdown that folds the gear
  firmSink: 2.4, // m/s sink that still counts as a firm arrival
};

export const FUEL = {
  idleBurn: 0.0016, // tank fraction per second at idle
  fullBurn: 0.021, // extra fraction per second at full throttle
  tempRise: 0.055, // engine temperature gain per second flat out
  tempFall: 0.04, // cooling per second at cruise power
  tempLimit: 1.0, // above this the engine loses a third of its power
};

export const WORLD = {
  size: 6400, // playable square, metres; the canyon runs north-south
  floorY: 42, // canyon floor height beside the river
  riverY: 40, // water surface height
  plateauY: 318, // mesa-top height where the runway sits
  wallStart: 150, // distance from the river where the walls begin
  wallTop: 620, // distance where the plateau levels off
  strataStep: 26, // metres per visible rock band
};

export const RUNWAY = {
  x: 618, // centre of the mesa strip, east of the canyon
  z: -1500,
  heading: 0, // the strip runs north; heading 0 faces -z
  length: 720,
  width: 44,
  startBack: 300, // start point, metres south of centre
};

export const WIND = {
  baseX: 2.6, // steady breeze blowing east, m/s
  baseZ: 1.1, // and slightly south
  gustAmp: 1.4,
  gustPeriod: 17, // seconds per gust cycle
};

export const SCORE = {
  ring: 1200,
  crateBullseye: 1600, // crate inside 25 m of the pad centre
  crateNear: 800, // inside 70 m
  crateFar: 250, // inside 160 m
  landingMax: 2400,
  timeBonusPerSecond: 6,
  duskMultiplierMax: 0.5, // +50% as the sun sets
};

export const VIEW = {
  width: 1280,
  height: 720,
  focal: 640, // perspective focal length in pixels
  chaseBack: 21, // metres behind the plane
  chaseUp: 7.5, // metres above the plane
  terrainStep: 56, // metres between near heightfield samples
  terrainRadius: 2300, // haze distance for aerial perspective
};

export const PALETTE = {
  // Golden-hour canyon: vermilion rock against a teal river.
  rockLit: [228, 87, 46],
  rockMid: [196, 96, 52],
  rockShade: [91, 42, 74],
  strataBand: [242, 165, 65],
  plateauTop: [214, 132, 74],
  river: [15, 163, 163],
  riverFoam: [214, 246, 240],
  skyTop: [38, 44, 92],
  skyMid: [150, 84, 96],
  skyLow: [252, 176, 92],
  sunCore: [255, 236, 180],
  planeBody: [255, 243, 214],
  planeWingTop: [228, 87, 46],
  planeWingLow: [242, 165, 65],
  ringAmber: [255, 176, 32],
  hudCyan: '#7df9ff',
  villageWall: [246, 226, 190],
  villageRoof: [160, 74, 52],
};

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mixColor(c1, c2, t) {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
  ];
}

export function rgb(c, alpha = 1) {
  return alpha >= 1
    ? `rgb(${c[0]},${c[1]},${c[2]})`
    : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}
