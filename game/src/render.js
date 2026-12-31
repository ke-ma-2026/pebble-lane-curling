// Pebble Lane Curling — canvas renderer.
// One job: draw the sheet from above. Everything else (menus, scoreboard,
// buttons) is DOM in index.html; this file only paints the ice.
import { CANVAS_W, CANVAS_H, CENTER_X, HACK_Y, HOG_Y, BACK_Y, HOUSE, SHEET, STONE_R, TEAMS } from './config.js';
import { distToButton } from './physics.js';

function iceGradient(ctx) {
  const g = ctx.createLinearGradient(SHEET.x, 0, SHEET.x + SHEET.w, 0);
  g.addColorStop(0, '#cfe8f2'); g.addColorStop(0.5, '#e8f4f8'); g.addColorStop(1, '#cfe8f2');
  return g;
}

export function drawSheet(ctx, state) {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  // Table / arena background.
  const bg = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  bg.addColorStop(0, '#1d3a4a'); bg.addColorStop(1, '#12242e');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Sheet.
  ctx.fillStyle = iceGradient(ctx);
  ctx.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  // Pebble speckle.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 260; i++) {
    const px = SHEET.x + 8 + ((i * 97) % (SHEET.w - 16));
    const py = SHEET.y + 8 + ((i * 61) % (SHEET.h - 16));
    ctx.fillRect(px, py, 2, 2);
  }
  // Sheet border and centre line.
  ctx.strokeStyle = '#2b6cb0'; ctx.lineWidth = 3;
  ctx.strokeRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
  ctx.strokeStyle = 'rgba(43,108,176,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(CENTER_X, SHEET.y); ctx.lineTo(CENTER_X, SHEET.y + SHEET.h); ctx.stroke();

  // Back line, tee line, hog lines.
  ctx.strokeStyle = '#d23b2e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(SHEET.x, BACK_Y); ctx.lineTo(SHEET.x + SHEET.w, BACK_Y); ctx.stroke();
  ctx.strokeStyle = '#2b6cb0';
  ctx.beginPath(); ctx.moveTo(SHEET.x, HOUSE.y); ctx.lineTo(SHEET.x + SHEET.w, HOUSE.y); ctx.stroke();
  ctx.strokeStyle = '#d23b2e'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(SHEET.x, HOG_Y); ctx.lineTo(SHEET.x + SHEET.w, HOG_Y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(SHEET.x, SHEET.y + SHEET.h - 110); ctx.lineTo(SHEET.x + SHEET.w, SHEET.y + SHEET.h - 110); ctx.stroke();

  // The house: 12ft red, 8ft white, 4ft blue, button.
  const rings = [
    [HOUSE.r12, '#d23b2e'], [HOUSE.r8, '#f4f7f8'], [HOUSE.r4, '#2b6cb0'], [HOUSE.button, '#f4f7f8'],
  ];
  for (const [r, colour] of rings) {
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(HOUSE.x, HOUSE.y, HOUSE.r12, 0, Math.PI * 2); ctx.stroke();

  // Hack (footholds) at the delivery end.
  ctx.fillStyle = '#37474f';
  ctx.fillRect(CENTER_X - 34, HACK_Y - 6, 24, 12);
  ctx.fillRect(CENTER_X + 10, HACK_Y - 6, 24, 12);

  // Brush trail: fading strokes left by sweeping.
  for (const t of state.brushTrail || []) {
    ctx.strokeStyle = `rgba(180,120,40,${t.alpha * 0.55})`;
    ctx.lineWidth = 10; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(t.x - 14, t.y); ctx.lineTo(t.x + 14, t.y); ctx.stroke();
  }

  // Aim line while the player is aiming (before delivery).
  if (state.screen === 'play' && !state.movingStone && state.phase === 'aim') {
    const a = (state.aimDeg * Math.PI) / 180;
    const len = 430;
    const x2 = CENTER_X + Math.sin(a) * len;
    const y2 = HACK_Y - Math.cos(a) * len;
    ctx.strokeStyle = state.currentTeam === 'red' ? 'rgba(210,59,46,0.85)' : 'rgba(180,140,0,0.9)';
    ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    ctx.beginPath(); ctx.moveTo(CENTER_X, HACK_Y); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    // Curl hint: a curved ghost of the expected path.
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(CENTER_X, HACK_Y);
    const bend = state.spin * 46;
    ctx.quadraticCurveTo(CENTER_X + bend * 0.4, HACK_Y - 220, x2 + bend, y2 - 40);
    ctx.stroke();
    // Target marker.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(x2 + bend, y2 - 40, 5, 0, Math.PI * 2); ctx.fill();
  }

  // Stones, closest to the button drawn last (on top).
  const stones = [...(state.stones || [])].filter((s) => !s.out)
    .sort((a, b) => distToButton(a) - distToButton(b));
  for (const s of stones) drawStone(ctx, s, state);

  // The stone about to be delivered, sitting on the hack.
  if (state.screen === 'play' && state.phase === 'aim') {
    drawStone(ctx, { x: CENTER_X, y: HACK_Y, team: state.currentTeam, moving: false }, state, true);
  }

  // Broom over the moving stone while sweeping.
  if (state.sweeping && state.movingStone) {
    const s = state.movingStone;
    ctx.save(); ctx.translate(s.x, s.y - 26); ctx.rotate(0.5);
    ctx.fillStyle = '#8d5a2b'; ctx.fillRect(-3, -26, 6, 30);
    ctx.fillStyle = '#f2c230'; ctx.fillRect(-16, -34, 32, 12);
    ctx.restore();
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
    ctx.strokeText('SWEEPING', s.x, s.y + 40);
    ctx.fillStyle = '#fff';
    ctx.fillText('SWEEPING', s.x, s.y + 40);
  }
}

function drawStone(ctx, s, state, isHack = false) {
  const team = TEAMS[s.team];
  const r = STONE_R;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(s.x + 2, s.y + 3, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body.
  const g = ctx.createRadialGradient(s.x - 4, s.y - 5, 2, s.x, s.y, r);
  g.addColorStop(0, '#8a9299'); g.addColorStop(0.6, '#5d666e'); g.addColorStop(1, '#3c434a');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1;
  ctx.stroke();
  // Coloured handle / band.
  ctx.fillStyle = team.colour;
  ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(s.x, s.y, r * 0.28, 0, Math.PI * 2); ctx.fill();
  // Shot-stone marker: the closest stone in the house gets a star.
  if (!isHack && state.shotStone === s) {
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('★', s.x, s.y - r - 4);
  }
}
