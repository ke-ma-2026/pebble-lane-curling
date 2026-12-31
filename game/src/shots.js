// Pebble Lane Curling — deterministic screenshot staging.
// One job: given ?shot=start|play|end|results (&seed=), put the game in a
// real, playable state that shows the game at its best. The screenshots
// under screenshots/ are real renders of these states, never composites.
import { CENTER_X, HACK_Y, HOUSE } from './config.js';
import { makeStone } from './physics.js';

function stone(team, x, y) {
  const s = makeStone(team, x, y);
  s.moving = false;
  return s;
}

/** Build a staged state for a screenshot. Returns a partial state object. */
export function stagedState(shot) {
  switch (shot) {
    case 'play': {
      // Mid-end: stones from both teams in the house, a brush trail behind
      // a sweeping stone, end 3, score on screen.
      const stones = [
        stone('red', HOUSE.x, HOUSE.y + 6),
        stone('red', HOUSE.x - 52, HOUSE.y - 38),
        stone('yellow', HOUSE.x + 34, HOUSE.y - 52),
        stone('yellow', HOUSE.x + 68, HOUSE.y + 44),
        stone('red', HOUSE.x - 88, HOUSE.y + 78),
        stone('yellow', HOUSE.x - 30, HOUSE.y + 118),
        stone('red', HOUSE.x + 110, HOUSE.y - 90),
        stone('yellow', HOUSE.x - 120, HOUSE.y - 20),
      ];
      const moving = stone('yellow', CENTER_X + 40, 330);
      moving.moving = true; moving.vx = 6; moving.vy = -180; moving.spin = 1;
      stones.push(moving);
      return {
        screen: 'play', phase: 'sliding', end: 3,
        scores: { red: 2, yellow: 1 }, hammer: 'yellow',
        stones, movingStone: moving, sweeping: true, currentTeam: 'yellow',
        throwIndex: 9, aimDeg: 1.5, spin: 1, power: 68,
        brushTrail: [
          { x: CENTER_X + 30, y: 520, alpha: 0.9 }, { x: CENTER_X + 34, y: 480, alpha: 0.7 },
          { x: CENTER_X + 38, y: 440, alpha: 0.5 }, { x: CENTER_X + 40, y: 400, alpha: 0.3 },
          { x: CENTER_X + 42, y: 360, alpha: 0.15 },
        ],
        message: 'Yellow to play — sweeping to the button!',
      };
    }
    case 'end': {
      // End of an end: scoring stones highlighted, end summary on screen.
      const stones = [
        stone('red', HOUSE.x, HOUSE.y + 4),
        stone('red', HOUSE.x - 40, HOUSE.y - 30),
        stone('yellow', HOUSE.x + 58, HOUSE.y + 30),
        stone('red', HOUSE.x + 90, HOUSE.y - 70),
        stone('yellow', HOUSE.x - 80, HOUSE.y + 90),
      ];
      return {
        screen: 'end', phase: 'end', end: 5,
        scores: { red: 4, yellow: 3 }, hammer: 'red',
        stones, currentTeam: 'red', throwIndex: 16,
        lastEndResult: { winner: 'red', points: 2, scored: [stones[0], stones[1]] },
        message: 'End 5: Red scores 2!',
      };
    }
    case 'results': {
      return {
        screen: 'results', phase: 'results', end: 8,
        scores: { red: 7, yellow: 5 }, hammer: 'red',
        stones: [
          stone('red', HOUSE.x, HOUSE.y), stone('yellow', HOUSE.x + 60, HOUSE.y - 40),
          stone('red', HOUSE.x - 50, HOUSE.y + 50),
        ],
        currentTeam: 'red', throwIndex: 16,
        endScores: [
          { red: 1, yellow: 0, winner: 'red' }, { red: 0, yellow: 2, winner: 'yellow' },
          { red: 2, yellow: 0, winner: 'red' }, { red: 0, yellow: 1, winner: 'yellow' },
          { red: 2, yellow: 0, winner: 'red' }, { red: 0, yellow: 0, winner: null },
          { red: 1, yellow: 0, winner: 'red' }, { red: 1, yellow: 2, winner: 'yellow' },
        ],
        winner: 'red',
        message: 'Red wins 7–5!',
      };
    }
    case 'start':
    default:
      return { screen: 'start', phase: 'menu' };
  }
}
