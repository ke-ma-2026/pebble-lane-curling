// Pebble Lane Curling — the AI skip.
// One job: pick a shot for the team to play. It reads the sheet, decides
// between a draw (to the button / behind a guard), a takeout (hit the
// opponent's closest stone out) and a guard, then returns aim/power/spin
// with a difficulty-sized error. No DOM.
import { CENTER_X, HACK_Y, HOUSE, PHYSICS, STONE_R } from './config.js';
import { distToButton, isInHouse, scoreEnd } from './physics.js';
import { clamp, gaussian } from './rng.js';

/**
 * Choose a shot. state: { stones, team, rng, difficulty }.
 * Returns { power 0..100, aimDeg, spin -1|0|1, sweep (bool), intent }.
 * aimDeg is measured from the hack (CENTER_X, HACK_Y) toward a target
 * point: aim at the target, then curl is applied by the physics.
 */
export function chooseShot({ stones, team, rng, difficulty }) {
  const opp = team === 'red' ? 'yellow' : 'red';
  const live = stones.filter((s) => !s.out);
  const inHouse = live.filter(isInHouse);
  const oppBest = inHouse.filter((s) => s.team === opp)
    .sort((a, b) => distToButton(a) - distToButton(b))[0] || null;
  const myBest = inHouse.filter((s) => s.team === team)
    .sort((a, b) => distToButton(a) - distToButton(b))[0] || null;
  const current = scoreEnd(live);

  let target, power, spin, intent;
  const button = { x: HOUSE.x, y: HOUSE.y };

  if (oppBest && (!myBest || distToButton(oppBest) < distToButton(myBest))) {
    // We are losing the house: take the opponent's closest stone out.
    // Aim straight at it, hard, with no curl.
    target = { x: oppBest.x, y: oppBest.y };
    power = 88; spin = 0; intent = 'takeout';
  } else if (!myBest && inHouse.length === 0) {
    // Empty house: draw to the button, gentle curl for style.
    target = button;
    power = 62; spin = rng() < 0.5 ? -1 : 1; intent = 'draw';
  } else if (current.winner === team && current.points >= 2) {
    // Already scoring two or more: protect it with a guard in front.
    target = { x: HOUSE.x + (rng() < 0.5 ? -70 : 70), y: HOUSE.y + 150 };
    power = 52; spin = 0; intent = 'guard';
  } else {
    // Draw behind / beside the closest stone, or to the button.
    const anchor = myBest || oppBest || button;
    target = { x: clamp(anchor.x + (rng() < 0.5 ? -26 : 26), HOUSE.x - 90, HOUSE.x + 90), y: anchor.y - 12 };
    power = 64; spin = rng() < 0.5 ? -1 : 1; intent = 'draw';
  }

  // Aim from the hack at the target point.
  const dx = target.x - CENTER_X, dy = HACK_Y - target.y;
  let aimDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
  // A curling stone curls toward its spin as it slows, so aim slightly
  // against the curl: the physics bends it back onto the target line.
  aimDeg += -spin * 2.2;
  // Difficulty error.
  aimDeg += gaussian(rng) * difficulty.aimErr;
  power = clamp(power + gaussian(rng) * difficulty.powerErr, 15, 100);
  aimDeg = clamp(aimDeg, -PHYSICS.maxAimDeg, PHYSICS.maxAimDeg);
  return { power, aimDeg, spin, intent, target };
}

/** Should the AI sweep this delivery? Sweep when the stone is short. */
export function aiShouldSweep(stone, difficulty, rng) {
  if (!stone.moving) return false;
  // Project: will it reach the house? Rough stopping distance from speed.
  const speed = Math.hypot(stone.vx, stone.vy);
  const stopDist = (speed * speed) / (2 * PHYSICS.friction);
  const distToHouse = Math.max(0, stone.y - HOUSE.y);
  return distToHouse > stopDist * 0.92 && rng() < difficulty.sweepSkill + 0.3;
}
