// Pebble Lane Curling — game loop and state machine.
// One job: run a full match. Start screen -> 8 ends (8 stones a team an
// end, alternating, hammer last) -> end-of-end scoring -> results, with an
// extra end on a tie. Player vs AI (Red vs Yellow) or Player vs Player.
import { CANVAS_W, CANVAS_H, CENTER_X, HACK_Y, HOUSE, PHYSICS, STONE_R, SHEET, ENDS_PER_MATCH, STONES_PER_TEAM_PER_END, DIFFICULTY } from './config.js';
import { mulberry32, clamp } from './rng.js';
import { makeStone, deliver, stepStone, collideStones, checkOutOfBounds, distToButton, isInHouse, scoreEnd } from './physics.js';
import { drawSheet } from './render.js';
import { SoundBank } from './audio.js';
import { chooseShot, aiShouldSweep } from './ai.js';
import { stagedState } from './shots.js';

const $ = (id) => document.getElementById(id);
const canvas = $('sheet');
const ctx = canvas.getContext('2d');
const sounds = new SoundBank();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1);
const shot = params.get('shot');

const state = {
  screen: 'start', phase: 'menu',
  mode: 'ai', difficulty: 'medium', matchEnds: ENDS_PER_MATCH,
  end: 1, scores: { red: 0, yellow: 0 }, endScores: [],
  hammer: 'red', stones: [], throwIndex: 0, throwOrder: [],
  currentTeam: 'red', aimDeg: 0, power: 62, charging: false, chargeDir: 1,
  spin: 0, sweeping: false, movingStone: null, brushTrail: [], shotStone: null,
  message: 'Welcome to Pebble Lane!',
  lastEndResult: null, winner: null,
  rng: mulberry32(seed), aiTimer: 0, lastImpact: 0, deliveredStone: null,
  frozen: false, // ?shot= staging: render a frozen state, never advance it
};

const other = (t) => (t === 'red' ? 'yellow' : 'red');
const teamName = (t) => (t === 'red' ? 'Red' : 'Yellow');

// ---------- match setup ----------
function buildThrowOrder() {
  const order = [];
  const first = other(state.hammer);
  for (let i = 0; i < STONES_PER_TEAM_PER_END * 2; i++) {
    order.push(i % 2 === 0 ? first : other(first));
  }
  state.throwOrder = order;
  state.currentTeam = order[0];
}

function startMatch() {
  state.end = 1; state.scores = { red: 0, yellow: 0 }; state.endScores = [];
  state.hammer = 'red'; state.winner = null; state.lastEndResult = null;
  startEnd();
  state.screen = 'play'; state.phase = 'aim';
  showScreen('play');
  setMessage(`${teamName(state.currentTeam)} to play — End 1. ${teamName(state.hammer)} holds the hammer.`);
  sounds.click();
}

function startEnd() {
  state.stones = []; state.throwIndex = 0; state.brushTrail = [];
  state.movingStone = null; state.shotStone = null; state.sweeping = false;
  buildThrowOrder();
  state.phase = 'aim';
}

// ---------- delivery ----------
function deliverStone(power, aimDeg, spin) {
  const stone = makeStone(state.currentTeam, CENTER_X, HACK_Y);
  deliver(stone, power, aimDeg, spin);
  state.stones.push(stone);
  state.movingStone = stone;
  state.deliveredStone = stone;
  state.phase = 'sliding';
  state.throwIndex++;
  sounds.delivery();
  setMessage(`${teamName(stone.team)} delivers — power ${Math.round(power)}%, ${spin === 1 ? 'curling right' : spin === -1 ? 'curling left' : 'straight'}.`);
  updateHUD();
}

function playerDeliver() {
  if (state.screen !== 'play' || state.phase !== 'aim') return;
  if (state.mode === 'ai' && state.currentTeam === 'yellow') return; // AI's turn
  sounds.ensure();
  deliverStone(state.power, state.aimDeg, state.spin);
}

function aiDeliver() {
  const shotChoice = chooseShot({
    stones: state.stones, team: 'yellow',
    rng: state.rng, difficulty: DIFFICULTY[state.difficulty],
  });
  state.aimDeg = shotChoice.aimDeg; state.power = shotChoice.power; state.spin = shotChoice.spin;
  setMessage(`Yellow AI plays a ${shotChoice.intent} — power ${Math.round(shotChoice.power)}%.`);
  updateHUD();
  deliverStone(shotChoice.power, shotChoice.aimDeg, shotChoice.spin);
}

// ---------- sweeping ----------
function setSweeping(on) {
  if (state.phase !== 'sliding' || !state.movingStone) on = false;
  // Sweeping stops once the stone reaches the house.
  if (on && state.movingStone && distToButton(state.movingStone) <= HOUSE.r12 + 20) on = false;
  if (on === state.sweeping) return;
  state.sweeping = on;
  if (on) sounds.startSweep(); else sounds.stopSweep();
  updateHUD();
}

// ---------- turn / end flow ----------
function finishThrow() {
  const stone = state.deliveredStone;
  sounds.stopSweep(); state.sweeping = false;
  // Out-of-bounds: the delivered stone must cross the hog line and stay
  // on the sheet; any stone knocked out of the sides or past the back
  // line is removed too.
  for (const s of state.stones) {
    if (s === stone) checkOutOfBounds(s);
    else if (!s.out && (s.x <= SHEET.x + STONE_R || s.x >= SHEET.x + SHEET.w - STONE_R || s.y < 52)) { s.out = true; }
  }
  state.stones = state.stones.filter((s) => !s.out);
  state.movingStone = null;
  // Shot stone: closest in the house.
  const inHouse = state.stones.filter(isInHouse).sort((a, b) => distToButton(a) - distToButton(b));
  state.shotStone = inHouse[0] || null;
  if (stone && !stone.out && isInHouse(stone)) sounds.success();
  if (state.throwIndex >= STONES_PER_TEAM_PER_END * 2) { finishEnd(); return; }
  state.currentTeam = state.throwOrder[state.throwIndex];
  state.phase = 'aim';
  state.aimDeg = 0; state.spin = 0;
  setMessage(`${teamName(state.currentTeam)} to play — stone ${state.throwIndex + 1} of 16.`);
  updateHUD();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  state.lastEndResult = result;
  if (result.winner) {
    state.scores[result.winner] += result.points;
    setMessage(`End ${state.end}: ${teamName(result.winner)} scores ${result.points}!`);
  } else {
    setMessage(`End ${state.end}: blank end — no score.`);
  }
  state.endScores.push({ red: result.winner === 'red' ? result.points : 0, yellow: result.winner === 'yellow' ? result.points : 0, winner: result.winner });
  // Hammer: goes to the team that did not score; a blank end keeps it.
  const nextHammer = result.winner ? other(result.winner) : state.hammer;
  state._nextHammer = nextHammer;
  state.phase = 'end'; state.screen = 'end';
  sounds.endFanfare();
  updateHUD();
  showEndOverlay(result);
}

function nextEnd() {
  sounds.click();
  if (state.end >= state.matchEnds) {
    if (state.scores.red === state.scores.yellow) {
      // Tie after the last end: one extra end decides it.
      state.matchEnds += 1;
      state.end += 1; state.hammer = state._nextHammer;
      startEnd(); state.screen = 'play';
      showScreen('play');
      setMessage(`Tied ${state.scores.red}–${state.scores.yellow} — extra end! ${teamName(state.hammer)} holds the hammer.`);
      updateHUD();
      return;
    }
    showResults();
    return;
  }
  state.end += 1; state.hammer = state._nextHammer;
  startEnd(); state.screen = 'play';
  showScreen('play');
  setMessage(`End ${state.end} — ${teamName(state.currentTeam)} to play. ${teamName(state.hammer)} holds the hammer.`);
  updateHUD();
}

function showResults() {
  state.winner = state.scores.red > state.scores.yellow ? 'red' : 'yellow';
  state.screen = 'results'; state.phase = 'results';
  $('resultsTitle').textContent = `${teamName(state.winner)} wins ${state.scores.red}–${state.scores.yellow}!`;
  const rows = state.endScores.map((e, i) =>
    `<tr><td>End ${i + 1}</td><td>${e.red}</td><td>${e.yellow}</td><td>${e.winner ? teamName(e.winner) : '—'}</td></tr>`).join('');
  $('resultsTable').innerHTML =
    `<tr><th>End</th><th>Red</th><th>Yellow</th><th>Scored</th></tr>${rows}` +
    `<tr class="total"><td>Total</td><td>${state.scores.red}</td><td>${state.scores.yellow}</td><td>${teamName(state.winner)}</td></tr>`;
  showScreen('results');
  sounds.endFanfare();
}

// ---------- HUD / screens ----------
function setMessage(m) { state.message = m; const el = $('message'); if (el) el.textContent = m; }

function updateHUD() {
  $('endLabel').textContent = `End ${state.end} / ${state.matchEnds}`;
  $('scoreRed').textContent = state.scores.red;
  $('scoreYellow').textContent = state.scores.yellow;
  $('hammerLabel').textContent = `Hammer: ${teamName(state.hammer)} 🔨`;
  $('turnLabel').textContent = state.phase === 'aim'
    ? `${teamName(state.currentTeam)} to play`
    : state.phase === 'sliding' ? `${teamName(state.currentTeam)} sliding…` : state.message;
  const redLeft = STONES_PER_TEAM_PER_END - state.stones.filter((s) => s.team === 'red').length;
  const yelLeft = STONES_PER_TEAM_PER_END - state.stones.filter((s) => s.team === 'yellow').length;
  $('stonesRed').textContent = '●'.repeat(Math.max(0, redLeft));
  $('stonesYellow').textContent = '●'.repeat(Math.max(0, yelLeft));
  $('aimVal').textContent = `${state.aimDeg > 0 ? '+' : ''}${state.aimDeg.toFixed(1)}°`;
  $('powerVal').textContent = `${Math.round(state.power)}%`;
  $('powerFill').style.width = `${state.power}%`;
  $('spinLabel').textContent = state.spin === 1 ? 'Curl right ↷' : state.spin === -1 ? 'Curl left ↶' : 'Straight';
  $('deliverBtn').disabled = !(state.screen === 'play' && state.phase === 'aim' && !(state.mode === 'ai' && state.currentTeam === 'yellow'));
  $('sweepBtn').disabled = !(state.phase === 'sliding' && state.movingStone);
  $('sweepBtn').classList.toggle('active', state.sweeping);
  document.querySelectorAll('[data-spin]').forEach((b) => b.classList.toggle('active', Number(b.dataset.spin) === state.spin));
}

function showScreen(name) {
  for (const id of ['startScreen', 'endOverlay', 'resultsScreen', 'helpOverlay']) {
    $(id).classList.toggle('hidden', id !== `${name}Screen` && id !== `${name}Overlay`);
  }
  // startScreen / endOverlay / resultsScreen are the three overlays.
  $('startScreen').classList.toggle('hidden', name !== 'start');
  $('endOverlay').classList.toggle('hidden', name !== 'end');
  $('resultsScreen').classList.toggle('hidden', name !== 'results');
  $('helpOverlay').classList.toggle('hidden', name !== 'help');
}

function showEndOverlay(result) {
  $('endTitle').textContent = result.winner
    ? `End ${state.end}: ${teamName(result.winner)} scores ${result.points}`
    : `End ${state.end}: Blank end`;
  $('endDetail').textContent = result.winner
    ? `${result.points} ${teamName(result.winner)} stone(s) closer to the button than Yellow's best. Total — Red ${state.scores.red}, Yellow ${state.scores.yellow}.`
    : `No stone in the house. Total — Red ${state.scores.red}, Yellow ${state.scores.yellow}. Hammer stays with ${teamName(state.hammer)}.`;
  showScreen('end');
}

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!state.frozen) {
  if (state.phase === 'charging' && state.charging) {
    state.power += state.chargeDir * 95 * dt;
    if (state.power >= 100) { state.power = 100; state.chargeDir = -1; }
    if (state.power <= 20) { state.power = 20; state.chargeDir = 1; }
    updateHUD();
  }
  if (state.phase === 'sliding' && state.movingStone) {
    const aiTurn = state.mode === 'ai' && state.movingStone.team === 'yellow';
    if (aiTurn) setSweeping(aiShouldSweep(state.movingStone, DIFFICULTY[state.difficulty], state.rng));
    // Step every moving stone (a collision can set another stone moving).
    for (const s of state.stones) {
      if (s.moving) stepStone(s, dt, s === state.movingStone && state.sweeping);
    }
    const still = state.movingStone.moving;
    // Brush trail while sweeping.
    if (state.sweeping) {
      const s = state.movingStone;
      state.brushTrail.push({ x: s.x + (Math.random() - 0.5) * 30, y: s.y - 18, alpha: 1 });
      if (state.brushTrail.length > 40) state.brushTrail.shift();
    }
    for (const t of state.brushTrail) t.alpha -= dt * 0.25;
    state.brushTrail = state.brushTrail.filter((t) => t.alpha > 0);
    const impact = collideStones(state.stones);
    if (impact > 40 && now - state.lastImpact > 120) {
      state.lastImpact = now; sounds.collision(impact);
    }
    const anyMoving = state.stones.some((s) => s.moving);
    if (!still && !anyMoving) finishThrow();
  }
  if (state.phase === 'aim' && state.mode === 'ai' && state.currentTeam === 'yellow' && state.screen === 'play') {
    state.aiTimer += dt;
    if (state.aiTimer > 0.9) { state.aiTimer = 0; state.phase = 'ai'; aiDeliver(); }
  } else {
    state.aiTimer = 0;
  }
  }
  drawSheet(ctx, state);
  requestAnimationFrame(loop);
}

// ---------- input ----------
function bindInput() {
  $('aimSlider').addEventListener('input', (e) => { state.aimDeg = Number(e.target.value); updateHUD(); });
  $('powerSlider').addEventListener('input', (e) => { state.power = Number(e.target.value); updateHUD(); });
  document.querySelectorAll('[data-spin]').forEach((b) => b.addEventListener('click', () => {
    state.spin = Number(b.dataset.spin); sounds.click(); updateHUD();
  }));
  $('deliverBtn').addEventListener('click', playerDeliver);
  const sweep = $('sweepBtn');
  sweep.addEventListener('pointerdown', () => setSweeping(true));
  ['pointerup', 'pointerleave'].forEach((ev) => sweep.addEventListener(ev, () => setSweeping(false)));
  $('muteBtn').addEventListener('click', () => {
    sounds.setMuted(!sounds.muted);
    $('muteBtn').textContent = sounds.muted ? '🔇 Sound off' : '🔊 Sound on';
  });
  $('helpBtn').addEventListener('click', () => showScreen('help'));
  $('closeHelp').addEventListener('click', () => showScreen(state.screen === 'start' ? 'start' : 'play'));
  $('startBtn').addEventListener('click', () => {
    state.mode = document.querySelector('input[name="mode"]:checked').value;
    state.difficulty = $('difficulty').value;
    state.matchEnds = Number($('ends').value);
    startMatch();
  });
  $('nextEndBtn').addEventListener('click', nextEnd);
  $('playAgainBtn').addEventListener('click', () => { sounds.click(); startMatch(); });
  $('menuBtn').addEventListener('click', () => { state.screen = 'start'; state.phase = 'menu'; showScreen('start'); });
  $('menuBtn2').addEventListener('click', () => { state.screen = 'start'; state.phase = 'menu'; showScreen('start'); });

  canvas.addEventListener('click', (e) => {
    if (state.phase !== 'aim') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
    const y = ((e.clientY - rect.top) / rect.height) * CANVAS_H;
    const dx = x - CENTER_X, dy = HACK_Y - y;
    if (dy > 50) state.aimDeg = clamp((Math.atan2(dx, dy) * 180) / Math.PI, -PHYSICS.maxAimDeg, PHYSICS.maxAimDeg);
    $('aimSlider').value = state.aimDeg; updateHUD();
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat) { if (e.code === 'KeyS') setSweeping(true); return; }
    if (state.screen === 'play' && state.phase === 'aim') {
      if (e.code === 'ArrowLeft') { state.aimDeg = clamp(state.aimDeg - 0.5, -PHYSICS.maxAimDeg, PHYSICS.maxAimDeg); }
      if (e.code === 'ArrowRight') { state.aimDeg = clamp(state.aimDeg + 0.5, -PHYSICS.maxAimDeg, PHYSICS.maxAimDeg); }
      if (e.code === 'ArrowUp') state.power = clamp(state.power + 2, 20, 100);
      if (e.code === 'ArrowDown') state.power = clamp(state.power - 2, 20, 100);
      if (e.code === 'KeyQ') state.spin = -1;
      if (e.code === 'KeyE') state.spin = 1;
      if (e.code === 'KeyR') state.spin = 0;
      if (e.code === 'Space') { e.preventDefault(); state.charging = true; state.phase = 'charging'; }
      $('aimSlider').value = state.aimDeg; $('powerSlider').value = state.power; updateHUD();
    }
    if (e.code === 'KeyS') setSweeping(true);
    if (e.code === 'KeyM') $('muteBtn').click();
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space' && state.phase === 'charging') {
      state.charging = false; state.phase = 'aim'; playerDeliver();
    }
    if (e.code === 'KeyS') setSweeping(false);
  });
  document.addEventListener('pointerdown', () => sounds.ensure(), { once: true });
}

// ---------- boot ----------
function boot() {
  bindInput();
  if (shot) {
    // Deterministic screenshot staging: a real game state, frozen.
    const staged = stagedState(shot);
    Object.assign(state, staged);
    state.frozen = true;
    setMessage(state.message);
    if (state.movingStone) state.movingStone.moving = false;
    if (shot === 'start') showScreen('start');
    else if (shot === 'end') { showEndOverlay(state.lastEndResult || { winner: 'red', points: 2 }); }
    else if (shot === 'results') showResults();
    else showScreen('play');
    updateHUD();
  } else {
    showScreen('start');
    updateHUD();
  }
  requestAnimationFrame(loop);
}
boot();
