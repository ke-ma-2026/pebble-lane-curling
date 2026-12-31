// Pebble Lane Curling — pure physics and scoring.
// One job: how a stone slides, curls, collides and scores. No DOM, no
// canvas, no audio — so Node can import and test it directly.
//
// A stone: { x, y, vx, vy, spin (-1 left, 0 straight, +1 right), team,
//   moving, out, swept }
// Spin is the handle the thrower turns: it makes the stone curl left or
// right as it slides. Sweeping (the brush) melts the ice ahead of the
// stone: less friction (it travels farther) and less curl (straighter).
import { HOUSE, PHYSICS, SHEET, STONE_R, HOG_Y, BACK_Y } from './config.js';

export function makeStone(team, x, y) {
  return { team, x, y, vx: 0, vy: 0, spin: 0, moving: false, out: false, swept: false };
}

/** Launch a stone from the hack. aimDeg: left(-)/right(+) of straight up. */
export function deliver(stone, power, aimDeg, spin) {
  const speed = PHYSICS.minSpeed + (PHYSICS.maxSpeed - PHYSICS.minSpeed) * (power / 100);
  const a = (aimDeg * Math.PI) / 180;
  stone.vx = Math.sin(a) * speed;
  stone.vy = -Math.cos(a) * speed;
  stone.spin = spin;
  stone.moving = true;
}

/** Advance one stone by dt seconds. Returns true while it is still moving. */
export function stepStone(stone, dt, sweeping) {
  if (!stone.moving) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
    return false;
  }
  const friction = sweeping ? PHYSICS.frictionSweeping : PHYSICS.friction;
  const curl = sweeping ? PHYSICS.curlSweeping : PHYSICS.curl;
  // Curl: lateral acceleration perpendicular to travel, scaled by speed.
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const curlAccel = stone.spin * curl * (speed / PHYSICS.maxSpeed);
  // Perpendicular unit (-uy, ux): for a stone travelling up (-y) this is +x.
  stone.vx += -uy * curlAccel * dt;
  stone.vy += ux * curlAccel * dt;
  // Friction: slow along the direction of travel.
  const newSpeed = Math.max(0, speed - friction * dt);
  const s2 = Math.hypot(stone.vx, stone.vy) || 1;
  stone.vx = (stone.vx / s2) * newSpeed;
  stone.vy = (stone.vy / s2) * newSpeed;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.swept = stone.swept || sweeping;
  if (newSpeed <= PHYSICS.stopSpeed) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  }
  return stone.moving;
}

/** Resolve all pairwise collisions. Returns total impact speed (for sound). */
export function collideStones(stones) {
  let impact = 0;
  const live = stones.filter((s) => !s.out);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = STONE_R * 2;
      if (dist === 0 || dist >= min) continue;
      const nx = dx / dist, ny = dy / dist;
      // Push apart so stones never overlap.
      const overlap = (min - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      // Elastic collision along the normal, equal masses.
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel >= 0) continue; // separating already
      const impulse = (-(1 + PHYSICS.restitution) * rel) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      impact = Math.max(impact, -rel);
      a.moving = a.moving || Math.hypot(a.vx, a.vy) > PHYSICS.stopSpeed;
      b.moving = b.moving || Math.hypot(b.vx, b.vy) > PHYSICS.stopSpeed;
    }
  }
  return impact;
}

/** Is a stone still in bounds once it has stopped? */
export function checkOutOfBounds(stone) {
  if (stone.out) return true;
  const inSheetX = stone.x > SHEET.x + STONE_R && stone.x < SHEET.x + SHEET.w - STONE_R;
  const pastBack = stone.y < BACK_Y;
  const shortOfHog = stone.y > HOG_Y; // never crossed the hog line
  if (!inSheetX || pastBack || shortOfHog) {
    stone.out = true;
    stone.moving = false;
    return true;
  }
  return false;
}

export function distToButton(stone) {
  return Math.hypot(stone.x - HOUSE.x, stone.y - HOUSE.y);
}

/** A stone counts if any part of it lies in the house. */
export function isInHouse(stone) {
  return !stone.out && distToButton(stone) <= HOUSE.r12 + STONE_R;
}

/**
 * Score one end. Returns { winner: 'red'|'yellow'|null, points,
 * scored: stones that scored (closest first), ranked: all in-house
 * stones closest-first }. Winner scores every one of its stones that is
 * closer to the button than the opponent's closest stone.
 */
export function scoreEnd(stones) {
  const ranked = stones
    .filter(isInHouse)
    .map((s) => ({ stone: s, d: distToButton(s) }))
    .sort((a, b) => a.d - b.d);
  if (ranked.length === 0) return { winner: null, points: 0, scored: [], ranked: [] };
  const winner = ranked[0].stone.team;
  const scored = [];
  for (const entry of ranked) {
    if (entry.stone.team === winner) scored.push(entry.stone);
    else break;
  }
  return { winner, points: scored.length, scored, ranked: ranked.map((r) => r.stone) };
}
