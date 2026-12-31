// Pebble Lane Curling — sheet geometry and tuning constants.
// One job: every number the physics, AI and renderer share, so a tweak
// in one place changes the whole game consistently.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// Sheet (top-down, delivery at the bottom, house at the top).
export const SHEET = { x: 40, y: 20, w: 1000, h: 680 };
export const CENTER_X = SHEET.x + SHEET.w / 2; // 540
export const HOUSE = { x: CENTER_X, y: 150, r12: 150, r8: 105, r4: 62, button: 20 };
export const HACK_Y = 648;      // where a stone starts its delivery
export const HOG_Y = 540;       // a stone must cross this line or it is removed
export const BACK_Y = 52;       // back line: a stone past it is out of play
export const STONE_R = 18;

export const TEAMS = {
  red:    { name: 'Red',    colour: '#d23b2e', dark: '#8f1f16', label: 'RED' },
  yellow: { name: 'Yellow', colour: '#f2c230', dark: '#9a7410', label: 'YELLOW' },
};

export const ENDS_PER_MATCH = 8;
export const STONES_PER_TEAM_PER_END = 8;

// Physics tuning (screen-space, per second).
export const PHYSICS = {
  // Delivery speed for power 0..100 (px/s). At friction 200, a 62% draw
  // travels ~485 px — hack (648) to the button (150) — a takeout needs 85+.
  minSpeed: 180,
  maxSpeed: 600,
  // Ice friction: deceleration px/s^2. Sweeping melts the pebble, so the
  // stone slides farther and straighter.
  friction: 200,
  frictionSweeping: 130,
  // Curl: lateral acceleration (px/s^2) at full speed, scaled by speed.
  // Positive spin curls right (clockwise), negative curls left.
  curl: 30,
  curlSweeping: 10,
  // Aim: degrees left/right of straight up the sheet.
  maxAimDeg: 9,
  stopSpeed: 3,
  restitution: 0.88,
};

// AI difficulty: aim/power error (standard deviations) and sweep skill.
export const DIFFICULTY = {
  easy:   { label: 'Easy',   aimErr: 2.6, powerErr: 9, sweepSkill: 0.25 },
  medium: { label: 'Medium', aimErr: 1.4, powerErr: 5, sweepSkill: 0.6 },
  hard:   { label: 'Hard',   aimErr: 0.7, powerErr: 2.5, sweepSkill: 0.9 },
};
