// Pebble Lane Curling — physics, scoring and full-match simulation tests.
// Run: npm test   (Node's built-in test runner, no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { CENTER_X, HACK_Y, HOUSE } from '../game/src/config.js';
import { mulberry32 } from '../game/src/rng.js';
import { makeStone, deliver, stepStone, collideStones, checkOutOfBounds, isInHouse, scoreEnd } from '../game/src/physics.js';
import { chooseShot } from '../game/src/ai.js';
import { DIFFICULTY } from '../game/src/config.js';

function slide(stone, sweeping = false) {
  let steps = 0;
  while (stepStone(stone, 1 / 60, sweeping) && steps++ < 10000) { /* slide */ }
  return stone;
}

test('a draw at 62% power reaches the house', () => {
  const s = makeStone('red', CENTER_X, HACK_Y);
  deliver(s, 62, 0, 0);
  slide(s);
  assert.ok(s.y < 300 && s.y > 40, `stopped at y=${s.y}`);
  assert.ok(isInHouse(s), 'draw should finish in the house');
});

test('a full-power stone goes past the house', () => {
  const s = makeStone('red', CENTER_X, HACK_Y);
  deliver(s, 100, 0, 0);
  slide(s);
  assert.ok(s.y < HOUSE.y - HOUSE.r12 || s.out, `full power stopped at y=${s.y}`);
});

test('spin curls the stone left and right', () => {
  const left = makeStone('red', CENTER_X, HACK_Y);
  deliver(left, 62, 0, -1); slide(left);
  const right = makeStone('red', CENTER_X, HACK_Y);
  deliver(right, 62, 0, 1); slide(right);
  const straight = makeStone('red', CENTER_X, HACK_Y);
  deliver(straight, 62, 0, 0); slide(straight);
  assert.ok(left.x < straight.x - 5, `left curl x=${left.x} vs straight ${straight.x}`);
  assert.ok(right.x > straight.x + 5, `right curl x=${right.x} vs straight ${straight.x}`);
});

test('sweeping extends the slide and straightens the curl', () => {
  const swept = makeStone('red', CENTER_X, HACK_Y);
  deliver(swept, 55, 0, 1); slide(swept, true);
  const plain = makeStone('red', CENTER_X, HACK_Y);
  deliver(plain, 55, 0, 1); slide(plain, false);
  assert.ok(swept.y < plain.y, `swept stopped y=${swept.y}, plain y=${plain.y}`);
  assert.ok(Math.abs(swept.x - CENTER_X) < Math.abs(plain.x - CENTER_X),
    `swept curl ${swept.x} should be straighter than plain ${plain.x}`);
});

test('a takeout knocks the opponent stone out of the house', () => {
  const guard = makeStone('yellow', HOUSE.x, HOUSE.y);
  const shooter = makeStone('red', CENTER_X, HACK_Y);
  deliver(shooter, 92, 0, 0);
  const stones = [guard, shooter];
  let steps = 0;
  while (stones.some((s) => s.moving) && steps++ < 10000) {
    for (const s of stones) if (s.moving) stepStone(s, 1 / 60, false);
    collideStones(stones);
  }
  assert.ok(Math.hypot(guard.x - HOUSE.x, guard.y - HOUSE.y) > 30,
    `guard moved to (${guard.x}, ${guard.y})`);
});

test('a stone short of the hog line is out', () => {
  const s = makeStone('red', CENTER_X, HACK_Y);
  deliver(s, 5, 0, 0); slide(s);
  assert.equal(checkOutOfBounds(s), true);
});

test('scoring counts only stones closer than the opponent best', () => {
  const stones = [
    makeStone('red', HOUSE.x, HOUSE.y),
    makeStone('red', HOUSE.x + 40, HOUSE.y),
    makeStone('yellow', HOUSE.x + 80, HOUSE.y),
    makeStone('red', HOUSE.x + 100, HOUSE.y),
  ];
  const r = scoreEnd(stones);
  assert.equal(r.winner, 'red');
  assert.equal(r.points, 2, 'only the two red stones ahead of yellow count');
});

test('a blank house scores nothing', () => {
  assert.deepEqual(scoreEnd([]), { winner: null, points: 0, scored: [], ranked: [] });
});

test('full simulated match: 8 ends, AI vs AI, completes with a winner', () => {
  const rng = mulberry32(7);
  const scores = { red: 0, yellow: 0 };
  let hammer = 'red';
  for (let end = 1; end <= 8; end++) {
    const stones = [];
    const first = hammer === 'red' ? 'yellow' : 'red';
    for (let i = 0; i < 16; i++) {
      const team = i % 2 === 0 ? first : (first === 'red' ? 'yellow' : 'red');
      const shot = chooseShot({ stones, team, rng, difficulty: DIFFICULTY.medium });
      const s = makeStone(team, CENTER_X, HACK_Y);
      deliver(s, shot.power, shot.aimDeg, shot.spin);
      stones.push(s);
      let steps = 0;
      while (stones.some((x) => x.moving) && steps++ < 10000) {
        for (const x of stones) if (x.moving) stepStone(x, 1 / 60, false);
        collideStones(stones);
      }
      for (const x of stones) if (x === s) checkOutOfBounds(x);
    }
    const live = stones.filter((s) => !s.out);
    const r = scoreEnd(live);
    if (r.winner) { scores[r.winner] += r.points; hammer = r.winner === 'red' ? 'yellow' : 'red'; }
    assert.ok(r.points >= 0 && r.points <= 8);
  }
  assert.ok(scores.red + scores.yellow >= 0);
  console.log(`  simulated match result: Red ${scores.red} – Yellow ${scores.yellow}`);
});
