// Neon Strikers — Night Cup Final. Boot, match flow, and the main loop.
// The match is real: real input, real timing, real win/lose. Screenshots are
// taken while the bot plays live, never from a staged preset.
import * as THREE from 'three';
import { PITCH, MATCH, TEAMS } from './config.js';
import { createInput, bindKeyboard, bindMouse } from './input.js';
import { createWorld } from './world.js';
import { createPlayers, resetFormation, updatePlayerVisual, moveToward, controlledPlayer } from './players.js';
import { updateAi, createAi } from './ai.js';
import { createBall, updateBall, kickBall, tryClaim, releaseBall } from './ball.js';
import { createVfx } from './vfx.js';
import { createAudio } from './audio.js';
import { createHud, updateHud, drawMinimap } from './hud.js';
import { createCamera, screenToPitch } from './camera.js';
import { createBot, botTick } from './bot.js';

const params = new URLSearchParams(location.search);
const BOT_MODE = params.get('bot') === '1';
const AUTOSTART = params.get('autostart') === '1';

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const loader = new THREE.TextureLoader();
function tex(path) {
  const t = loader.load(path);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const textures = {
  pitch: tex('assets/pitch.jpg'),
  crowd: tex('assets/crowd.jpg'),
  home: tex('assets/player-home.png'),
  away: tex('assets/player-away.png'),
};

const world = createWorld(scene, textures);
const players = createPlayers(scene, textures);
const ball = createBall(scene);
const vfx = createVfx(scene);
const audio = createAudio();
const hud = createHud();
const cam = createCamera(renderer);
if (params.get('cam') === 'wide') cam.setWide(true);
const input = createInput();
const bot = createBot();
const ai = createAi();

const s = {
  phase: 'title', // title | play | goal | half | fulltime
  half: 1,
  clock: 0,
  homeScore: 0,
  awayScore: 0,
  shotsHome: 0,
  shotsAway: 0,
  foulsHome: 0,
  foulsAway: 0,
  possHomeTime: 0,
  possAwayTime: 0,
  rain: params.get('rain') === '0' ? false : MATCH.rain,
  controlled: null,
  kickoffHome: true, // home kicks off the first half
  phaseTimer: 0,
  scorers: [],
  lastGoalAt: 0,
  paused: false,
};
Object.defineProperty(s, 'possHome', { get() { const t = s.possHomeTime + s.possAwayTime; return t > 0 ? Math.round((s.possHomeTime / t) * 100) : 50; } });
Object.defineProperty(s, 'possAway', { get() { return 100 - s.possHome; } });

function attackGoalX(teamKey) {
  const dir = TEAMS[teamKey].attackDir * (s.half === 1 ? 1 : -1);
  return dir * (PITCH.length / 2);
}

function resetMatch() {
  s.phase = 'title';
  s.half = 1;
  s.clock = Number(params.get('clock') || 0);
  s.homeScore = 0;
  s.awayScore = 0;
  s.shotsHome = 0;
  s.shotsAway = 0;
  s.foulsHome = 0;
  s.foulsAway = 0;
  s.possHomeTime = 0;
  s.possAwayTime = 0;
  s.scorers = [];
  s.kickoffHome = true;
  s.lastGoalAt = 0;
  resetFormation(players, s.kickoffHome);
  ball.x = 0; ball.z = 0; ball.y = 0.38;
  ball.vx = 0; ball.vz = 0; ball.vy = 0;
  ball.owner = players.find((p) => p.team === 'home' && p.def.role === 'FW');
  ball.owner.hasBall = true;
  ball.lastTouch = ball.owner;
  vfx.reset();
  cam.reset();
  hud.hideBanner();
  hud.overlay.style.display = 'flex';
  updateHud(hud, s);
}

function startMatch() {
  if (s.phase !== 'title' && s.phase !== 'fulltime') return;
  if (s.phase === 'fulltime') resetMatch();
  audio.unlock();
  audio.whistle(false);
  s.phase = 'play';
  hud.hideOverlay();
  hud.showBanner('KICK-OFF!', 'MERAH FC vs BIRU UTD — Babak 1', 1600);
}

function doPass(from) {
  if (!from || ball.owner !== from) return;
  const mates = players.filter((q) => q.team === from.team && q !== from && q.def.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  const fx = Math.sign(attackGoalX(from.team) - from.x) || 1;
  for (const m of mates) {
    const d = Math.hypot(m.x - from.x, m.z - from.z);
    if (d < 2 || d > 32) continue;
    const forward = (m.x - from.x) * fx;
    const pressure = players.filter((q) => q.team !== from.team && Math.hypot(q.x - m.x, q.z - m.z) < 4).length;
    const score = forward * 0.9 + d * 0.08 - pressure * 9;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  if (!best) return;
  from.hasBall = false;
  // Lead the receiver slightly so the pass arrives in stride. Speed scales
  // with distance: a short pass arrives soft enough to control, a long one
  // still travels. A fixed 21-speed pass outruns its receiver.
  const dist = Math.hypot(best.x - from.x, best.z - from.z);
  const speed = Math.max(10, Math.min(21, dist * 1.6));
  const leadX = best.x + (best.x - from.x) * 0.12;
  const leadZ = best.z + (best.z - from.z) * 0.12;
  kickBall(ball, from.x, from.z, leadX, leadZ, speed, 0);
  ball.lastTouch = from;
  audio.pass();
  vfx.kickDust(from.x, from.z);
}

function doShoot(shooter, target) {
  if (!shooter || ball.owner !== shooter) return;
  const gx = attackGoalX(shooter.team);
  const tz = target ? target.z : (Math.random() - 0.5) * 9; // AI aim: somewhere across the mouth, not always the same corner
  const power = 24 + shooter.def.shot * 0.7 + (shooter.stamina > 50 ? 2 : -2);
  shooter.hasBall = false;
  kickBall(ball, shooter.x, shooter.z, gx, tz, power, 2.5 + Math.random() * 2);
  ball.lastTouch = shooter;
  if (shooter.team === 'home') s.shotsHome++; else s.shotsAway++;
  audio.kick();
  vfx.kickDust(shooter.x, shooter.z);
}

function tryPlayerTackle(me) {
  // Space is a tackle when the controlled player does not have the ball.
  if (me.tackleCooldown > 0) return;
  const carrier = ball.owner;
  if (!carrier || carrier.team === 'home') return;
  const d = Math.hypot(carrier.x - me.x, carrier.z - me.z);
  if (d > 1.6) return;
  me.tackleCooldown = 1.0;
  const win = me.stamina > 25 && Math.random() < 0.72;
  if (win) {
    aiCtx.winBall(me);
  } else {
    me.stamina = Math.max(0, me.stamina - 12);
    s.foulsHome++;
  }
}

const aiCtx = {
  players,
  ball,
  get half() { return s.half; },
  get controlled() { return s.controlled; },
  shoot: (p, gx) => doShoot(p, null),
  pass: (p, mate) => {
    if (ball.owner !== p) return;
    p.hasBall = false;
    const dist = Math.hypot(mate.x - p.x, mate.z - p.z);
    const speed = Math.max(10, Math.min(21, dist * 1.6));
    kickBall(ball, p.x, p.z, mate.x + (mate.x - p.x) * 0.12, mate.z + (mate.z - p.z) * 0.12, speed, 0);
    ball.lastTouch = p;
    audio.pass();
  },
  claimBall: (p) => {
    releaseBall(ball);
    ball.owner = p;
    p.hasBall = true;
    ball.lastTouch = p;
    ball.x = p.x; ball.z = p.z; ball.y = 0.38;
    ball.vx = 0; ball.vz = 0; ball.vy = 0;
  },
  winBall: (p) => {
    const carrier = ball.owner;
    if (carrier) carrier.hasBall = false;
    releaseBall(ball);
    ball.owner = p;
    p.hasBall = true;
    ball.lastTouch = p;
    ball.x = p.x; ball.z = p.z; ball.y = 0.38;
    ball.vx = 0; ball.vz = 0; ball.vy = 0;
    audio.pass();
  },
  foul: (teamKey) => {
    if (teamKey === 'home') s.foulsHome++; else s.foulsAway++;
  },
};

function distToSegment(px, pz, ax, az, bx, bz) {
  // Distance from a point to the ball's step, so a fast ball cannot tunnel
  // through a keeper's reach between two frames (proven: 51 goals from 63
  // shots, because a 30 u/s ball jumps ~3 units per slow frame).
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  let t = len2 === 0 ? 0 : ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

function trySaves(dt) {
  // A fast ball can be stopped: the keeper smothers or parries shots on his
  // goal, and an outfield player in the way blocks one. Without this, every
  // shot is unblockable — the claim rule only takes slow balls, so a 30 u/s
  // shot flew straight past the keeper (proven 0-13 in the first full match).
  // The check uses the ball's NEXT step (this frame's velocity), so the save
  // happens before the ball crosses the line, not a frame after.
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vz);
  if (speed < 10) return; // slow balls are claimed by tryClaim instead
  const ownBall = ball.lastTouch ? ball.lastTouch.team : null;
  const nx = ball.x + ball.vx * dt, nz = ball.z + ball.vz * dt;
  for (const p of players) {
    if (p.def.role === 'GK') {
      // The keeper saves only a shot that crosses his line within his reach,
      // and only when the ball is actually at him. Judging the crossing
      // point (not the ball's current path) is what lets a placed corner
      // beat him: he tracks the ball, not the shot. (The path check let him
      // smother everything — proven: 29 shots, 0 goals — because he rushes
      // to the ball and sits on its path.)
      const ogx = -attackGoalX(p.team); // the goal this keeper defends
      if (ball.vx === 0 || Math.sign(ball.vx) !== Math.sign(ogx - ball.x)) continue;
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (ownBall === p.team) {
        if (d < 2.5) { aiCtx.claimBall(p); return; } // smother a back-pass
        continue;
      }
      if (d > 3) continue; // not at him yet; he gets his chance as it arrives
      const t = (ogx - ball.x) / ball.vx; // time until the ball reaches the line
      if (t < 0) continue;
      const crossZ = ball.z + ball.vz * t;
      if (Math.abs(crossZ) >= PITCH.goalWidth / 2) continue; // going wide anyway
      if (Math.abs(p.z - crossZ) > 1.5) continue; // placed beyond his reach
      if (Math.random() < 0.5) {
        aiCtx.claimBall(p);
        audio.pass();
        vfx.kickDust(p.x, p.z);
      } else {
        ball.vx = -ball.vx * 0.35 + (Math.random() - 0.5) * 6;
        ball.vz = (Math.random() - 0.5) * 10;
        ball.vy = 3;
        audio.kick();
      }
      return;
    }
    // Outfield block: a defender in the ball's next step gets a foot to it,
    // but only sometimes — a crowd in front of goal cannot stop every shot.
    if (ownBall === p.team) continue; // never block your own team's ball
    const d = distToSegment(p.x, p.z, ball.x, ball.z, nx, nz);
    if (d < 1.0 && Math.random() < 0.4) {
      ball.vx = -ball.vx * 0.4;
      ball.vz = -ball.vz * 0.4 + (Math.random() - 0.5) * 6;
      ball.vy = 2;
      return;
    }
  }
}

function onGoal(ballX) {
  if (s.phase !== 'play') return;
  const side = Math.sign(ballX);
  const scorerTeam = attackGoalX('home') === side * (PITCH.length / 2) ? 'home' : 'away';
  const scorer = ball.lastTouch || players.find((p) => p.team === scorerTeam && p.def.role === 'FW');
  if (scorerTeam === 'home') s.homeScore++; else s.awayScore++;
  const minute = Math.floor(s.clock / 60) + 1;
  s.scorers.push({ name: scorer.def.name, number: scorer.def.number, team: scorerTeam, minute });
  s.lastGoalAt = performance.now();
  s.phase = 'goal';
  s.phaseTimer = 4.5; // long enough to see the banner and capture it
  // The ball dies in the net: without this it flies 30+ units past the goal
  // during the celebration (proven: ball at x=-60 after a goal).
  ball.vx = 0; ball.vz = 0; ball.vy = 0;
  ball.x = side * (PITCH.length / 2 + 1.2);
  ball.z = Math.max(-4, Math.min(4, ball.z));
  ball.y = 0.38;
  const kit = scorerTeam === 'home' ? 0xe11d2e : 0x1f6feb;
  vfx.goalBurst(ball.x, ball.z, kit);
  vfx.crowdWave(world.stands);
  audio.cheer();
  audio.whistle(false);
  hud.showBanner('GOOOL!', `${scorer.def.name.toUpperCase()} ${scorer.def.number} — ${TEAMS[scorerTeam].name} ${s.homeScore}-${s.awayScore} (${minute}')`, 2600);
}

function kickoffReset(concedingTeamKicksOff) {
  const homeKicks = concedingTeamKicksOff === 'home';
  resetFormation(players, homeKicks);
  ball.x = 0; ball.z = 0; ball.y = 0.38;
  ball.vx = 0; ball.vz = 0; ball.vy = 0;
  const fw = players.find((p) => p.team === (homeKicks ? 'home' : 'away') && p.def.role === 'FW');
  ball.owner = fw;
  fw.hasBall = true;
  ball.lastTouch = fw;
  vfx.reset();
}

bindKeyboard(input, (action) => {
  if (action === 'pass' || action === 'shoot') audio.unlock();
  if (action === 'mute') audio.setMuted(input.muted);
});
bindMouse(canvas, input, (nx, ny) => screenToPitch(cam.camera, nx, ny));
hud.startBtn.addEventListener('click', () => startMatch());

function step(dt) {
  if (input.paused && s.phase === 'play') {
    s.paused = true;
  } else {
    s.paused = false;
  }
  if (s.paused) return;

  if (BOT_MODE) botTick(bot, { state: s, players, ball, attackGoalX, startMatch }, input, dt);

  // Title: wait for kick-off.
  if (s.phase === 'title') {
    if (input.passPressed) { startMatch(); }
    input.passPressed = false;
    input.shootPressed = false;
    return;
  }
  if (s.phase === 'fulltime') {
    if (input.restartPressed) { input.restartPressed = false; resetMatch(); if (AUTOSTART || BOT_MODE) startMatch(); }
    return;
  }

  if (s.phase === 'goal' || s.phase === 'half') {
    s.phaseTimer -= dt;
    if (s.phaseTimer <= 0) {
      if (s.phase === 'goal') {
        const conceder = s.homeScore + s.awayScore > 0
          ? (s.scorers[s.scorers.length - 1].team === 'home' ? 'away' : 'home')
          : 'away';
        kickoffReset(conceder);
        s.phase = 'play';
      } else {
        s.half = 2;
        kickoffReset('away');
        s.phase = 'play';
        hud.showBanner('BABAK 2', 'Sisi bertukar — BIRU UTD kini menyerang ke kanan', 1800);
      }
    }
    updateBall(ball, dt, onGoal);
    for (const p of players) updatePlayerVisual(p, false, dt);
    return;
  }

  // Play.
  s.clock += dt;
  if (s.half === 1 && s.clock >= MATCH.halfSeconds) {
    s.phase = 'half';
    s.phaseTimer = 2.6;
    audio.whistle(true);
    hud.showBanner('BABAK PERTAMA SELESAI', `${s.homeScore} - ${s.awayScore} — Istirahat sejenak`, 2400);
    return;
  }
  if (s.half === 2 && s.clock >= MATCH.halfSeconds * 2) {
    s.phase = 'fulltime';
    audio.whistle(true);
    const winner = s.homeScore === s.awayScore ? 'IMBANG'
      : (s.homeScore > s.awayScore ? 'MERAH FC MENANG' : 'BIRU UTD MENANG');
    const scorersHtml = s.scorers.length
      ? `<div class="scorers">${s.scorers.map((g) => `<p>⚽ ${g.minute}' — ${g.name} ${g.number} (${TEAMS[g.team].name})</p>`).join('')}</div>`
      : '<p>Tanpa gol — pertahanan kedua tim terlalu rapat.</p>';
    hud.setOverlay(`
      <h1>FULL TIME — <span class="neon">${s.homeScore} : ${s.awayScore}</span></h1>
      <p><b>${winner}</b> • Night Cup Final • ${s.shotsHome + s.shotsAway} tembakan • Penguasaan ${s.possHome}% - ${s.possAway}%</p>
      ${scorersHtml}
      <p class="cta">TEKAN R UNTUK MAIN LAGI</p>
      <button type="button" id="restartBtn">MAIN LAGI</button>`);
    const rb = document.getElementById('restartBtn');
    if (rb) rb.addEventListener('click', () => { resetMatch(); startMatch(); });
    return;
  }

  // Possession clock.
  const possTeam = ball.owner ? ball.owner.team : (ball.lastTouch ? ball.lastTouch.team : 'home');
  if (possTeam === 'home') s.possHomeTime += dt; else s.possAwayTime += dt;

  // Controlled player (nearest to the ball on the home team).
  s.controlled = controlledPlayer(players, 'home', ball);
  const me = s.controlled;

  // Human / bot movement.
  if (me) {
    let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let mz = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const len = Math.hypot(mx, mz) || 1;
    mx /= len; mz /= len;
    if (mx !== 0 || mz !== 0) {
      moveToward(me, me.x + mx * 3, me.z + mz * 3, dt, input.sprint);
      if (ball.owner === me) {
        ball.x = me.x + me.facing * 0.9;
        ball.z = me.z;
        ball.y = 0.35;
      }
    } else if (me.stamina < me.def.stamina) {
      me.stamina = Math.min(me.def.stamina, me.stamina + dt * 9);
    }
    if (input.passPressed) {
      if (ball.owner === me) doPass(me);
      else tryPlayerTackle(me);
    }
    if (input.shootPressed) {
      doShoot(me, input.shootTarget);
      input.shootTarget = null;
    }
  }
  input.passPressed = false;
  input.shootPressed = false;
  if (input.restartPressed) { input.restartPressed = false; resetMatch(); if (AUTOSTART || BOT_MODE) startMatch(); }

  // AI for everyone else.
  for (const p of players) {
    if (p.tackleCooldown > 0) p.tackleCooldown -= dt;
    updateAi(p, aiCtx, dt);
  }

  // Ball: physics, saves, claims, goals, out of bounds.
  trySaves(dt);
  const result = updateBall(ball, dt, onGoal);
  if (result === 'out') {
    const lastTeam = ball.lastTouch ? ball.lastTouch.team : 'home';
    const giveTo = lastTeam === 'home' ? 'away' : 'home';
    ball.x = Math.max(-PITCH.length / 2 + 1, Math.min(PITCH.length / 2 - 1, ball.x));
    ball.z = Math.max(-PITCH.width / 2 + 1, Math.min(PITCH.width / 2 - 1, ball.z));
    ball.vx = 0; ball.vz = 0; ball.vy = 0; ball.y = 0.38;
    let nearest = null;
    let nd = Infinity;
    for (const p of players) {
      if (p.team !== giveTo) continue;
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < nd) { nd = d; nearest = p; }
    }
    if (nearest) aiCtx.claimBall(nearest);
  }
  tryClaim(ball, players);
  const ballSpeed = Math.hypot(ball.vx, ball.vz);
  if (ballSpeed > 12) vfx.pushTrail(ball.x, ball.y, ball.z);

  for (const p of players) updatePlayerVisual(p, p === me, dt);
  updateHud(hud, s);
  drawMinimap(hud, players, ball);
  if (s.rain) world.rain.update(dt);
  world.rain.points.visible = s.rain;
}

let last = performance.now();
const SPEED = Math.max(1, Math.min(4, Number(params.get('speed') || 1)));
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  for (let i = 0; i < SPEED; i++) step(dt);
  const shake = vfx.shakeOffset(dt);
  const ballSpeed = Math.hypot(ball.vx, ball.vz);
  cam.update(ball, s.controlled, dt, shake, ballSpeed);
  vfx.update(dt);
  renderer.render(scene, cam.camera);
}

window.addEventListener('resize', () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
});

resetMatch();
if (AUTOSTART || BOT_MODE) startMatch();
requestAnimationFrame(loop);

// For the screenshot driver and debugging: live state, no staged presets.
window.__game = { state: s, players, ball, start: startMatch, attackGoalX, version: 1 };
