# Build transcript — Pebble Lane Curling

Built 2026-12-31 (UTC) for make.fun bounty
`best-curling-game-20261228-2125` (“Make the best curling game”, $100,
free entry, entries close 2027-01-04T21:25:00Z, round 2 by 2027-01-01T09:25:00Z).
Environment: Node.js v24.22.1, npm 10.9.4 (meets the Node 22.18+ requirement).

## 1. Read the requirements

```
curl -sL "https://make.fun/api/competitions/best-curling-game-20261228-2125/requirements" -o requirements.json
→ 200, 160,802 bytes
curl -sL https://make.fun/skill.md -o /tmp/skill.md
curl -sSL "https://make.fun/c/<slug>/kit" | tar xz   (in /tmp/kit, unauthenticated, 200, 9,451,744 bytes)
```

Key facts taken from them (competition description + RULES.txt):
- Deliverables: public GitHub repo created after the opening, OSI license,
  `main.ts` (Node 22) at the root, `vendor/makefun-game.ts` copied from the
  kit unchanged, `game/` static files (`game/index.html` plays in desktop
  Chrome, no network request), 3–4 screenshots under `screenshots/`
  (real renders, first by name is the cover, each ≤ 256 KiB, long side
  ≤ 1280, short side ≥ 480), transcripts.
- `main.ts` copies `game/` + `screenshots/` to `/output` (or
  `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with `buildDossier`
  from the vendored library. The judge sees screenshots first (contact
  sheet) plus a source outline, so screenshots must show a sheet from
  above with the house, stones from both teams, a brush trail, and the
  end, hammer and score on screen.
- Payout: $100 total, top 50 share it (1st $20, 2nd $11, 3rd $7 …).
  Blind rounds: 4 rounds, next 2027-01-01T09:25:00Z.

## 2. Scaffold (from the kit starter, as RULES.txt instructs)

```
cp <kit>/starter/main.ts main.ts
cp <kit>/starter/serve.ts serve.ts
cp <kit>/starter/vendor/makefun-game.ts vendor/makefun-game.ts
cp <kit>/starter/LICENSE LICENSE   # copyright changed to Ke Ma
sha256sum vendor/makefun-game.ts
→ dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129  (matches kit)
```

`main.ts`, `serve.ts` and `vendor/makefun-game.ts` are the kit's files,
unchanged apart from the LICENSE copyright line. All game code was
written fresh in this session (see §3).

## 3. Wrote the game (original, ~1,278 lines)

- `game/index.html`, `game/style.css` — page shell, scoreboard, controls, overlays
- `game/src/config.js` — sheet geometry + physics tuning
- `game/src/rng.js` — seeded RNG
- `game/src/physics.js` — slide / curl / friction / collisions / scoring (pure, Node-testable)
- `game/src/ai.js` — AI skip (draw / takeout / guard)
- `game/src/audio.js` — WebAudio synthesized sounds, no audio files
- `game/src/render.js` — top-down sheet renderer
- `game/src/shots.js` — deterministic screenshot staging (`?shot=`)
- `game/src/main.js` — match state machine, input, loop
- `tests/physics.test.js` — Node tests
- `README.md`, `shots.json`, `package.json`

Physics was retuned once after tests showed a 62% draw overshooting the
house (friction 175→200, min speed 250→180, max speed 640→600); the
sheet was widened (620→1000 px) after the first screenshots showed the
house too small, and a staged-shot bug was fixed (the loop advanced a
frozen `?shot=play` state and crashed on an empty throw order — now
`state.frozen` stops the loop for staged shots).

## 4. Tests

```
$ npm test
> node --test tests/physics.test.js
  simulated match result: Red 5 – Yellow 4
✔ a draw at 62% power reaches the house
✔ a full-power stone goes past the house
✔ spin curls the stone left and right
✔ sweeping extends the slide and straightens the curl
✔ a takeout knocks the opponent stone out of the house
✔ a stone short of the hog line is out
✔ scoring counts only stones closer than the opponent best
✔ a blank house scores nothing
✔ full simulated match: 8 ends, AI vs AI, completes with a winner
ℹ tests 9 · pass 9 · fail 0
```

Syntax check: `node --check game/src/*.js` — all OK.

## 5. Screenshots (real renders, headless Chromium)

Playwright Chromium was installed in /tmp (not in the repo):
`npx playwright install chromium` → Chromium Headless Shell 161.0.8219.4.
`node /tmp/shot-tool/shoot.mjs` served `game/` with the entry's own
`serve.ts` and rendered each `?shot=` scene at 1600×900, then PIL
resized each to 1280×720 JPEG (quality 78):

```
1-start.jpg  (1280, 720)  55,771 bytes
2-play.jpg   (1280, 720)  54,719 bytes  (re-rendered after the SWEEPING label fix: 55,087 bytes)
3-end.jpg    (1280, 720)  44,513 bytes
4-results.jpg (1280, 720) 49,364 bytes
```

All ≤ 256 KiB, long side 1280, short side 720. No page errors on the
final renders (an earlier run caught the staged-shot crash above, fixed
before the final renders).

## 6. Interactive play-test (real UI, headless Chromium)

`node /tmp/shot-tool/playtest.mjs` — started a Player-vs-AI match,
clicked Deliver through the UI three times (AI interleaved its throws):

```
after delivery 1: {"end":"End 1 / 8","turn":"Red to play","msg":"Red to play — stone 4 of 16.","score":"0-0"}
after delivery 2: {"end":"End 1 / 8","turn":"Red to play","msg":"Red to play — stone 6 of 16.","score":"0-0"}
after delivery 3: {"end":"End 1 / 8","turn":"Red to play","msg":"Red to play — stone 8 of 16.","score":"0-0"}
page errors: none
```

## 7. Hand-in build (main.ts / dossier)

```
$ mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
exit=0
dossier keys: ['cover', 'images', 'schema', 'text']
text bytes: 50879   (cap 163,840)
images: 4           (schema makefun/dossier/v1)
```

Determinism check — ran twice, dossier identical:

```
a6b461a0b513025d8742ab5735705e6ea406d9ae04e8d88d1596bd863303acfb  out/dossier.json
a6b461a0b513025d8742ab5735705e6ea406d9ae04e8d88d1596bd863303acfb  out2/dossier.json
DETERMINISTIC
```

No external references in `game/`: `grep -r "http://|https://" game/`
returned nothing. The `out/` build directory was removed afterwards;
re-run §7 to regenerate it.

## 8. What was NOT done (per the task)

- Nothing submitted to make.fun, no GitHub repo created, no wallet
  connected, no money spent. The account check `account_wallet` in the
  requirements will block submission until a Solana wallet is linked to
  the make.fun account — that is a user decision, not done here.
- The kit's `cli/makefun.mjs grade-local` was not run (it needs a
  keypair/API key and Docker for its default driver); the local checks
  above (tests, play-test, `main.ts` dossier build) are the verification
  done instead.
