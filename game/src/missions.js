// missions.js — the job board on the mesa strip: three contracts with
// different goals, plus free flight over the canyon.

export const MISSIONS = [
  {
    id: 'ring-run',
    name: 'Ring Run',
    kind: 'rings',
    brief:
      'Thread six amber rings down the canyon, ride the thermals off the benches, and put her back on the mesa strip.',
    ringCount: 6,
    crates: 0,
    fuel: 1,
    sunT: 0.12,
    sunRate: 1 / 300,
  },
  {
    id: 'village-drop',
    name: 'Village Drop',
    kind: 'drop',
    brief:
      'Two supply crates for the adobe village on the west wall. Low and slow, mind the east breeze — the parachutes drift.',
    ringCount: 0,
    crates: 2,
    fuel: 1,
    sunT: 0.3,
    sunRate: 1 / 280,
  },
  {
    id: 'golden-dash',
    name: 'Golden Dash',
    kind: 'rings',
    brief:
      'Four rings on 42% fuel while the sun drops. Cruise lean, climb shallow, glide the descents — dusk pays a bonus.',
    ringCount: 4,
    crates: 0,
    fuel: 0.42,
    sunT: 0.45,
    sunRate: 1 / 170,
  },
  {
    id: 'free-flight',
    name: 'Free Flight',
    kind: 'free',
    brief:
      'No clock, no contract. Chase the river bends, surf a thermal, and land when the light goes.',
    ringCount: 8,
    crates: 2,
    fuel: 1,
    sunT: 0.18,
    sunRate: 1 / 420,
  },
];

export function missionByIndex(i) {
  return MISSIONS[Math.max(0, Math.min(MISSIONS.length - 1, i))];
}

export function gradeWord(grade) {
  return {
    S: 'S — canyon legend',
    A: 'A — strip pilot',
    B: 'B — steady hand',
    C: 'C — got her home',
    D: 'D — walked away',
  }[grade] || grade;
}
