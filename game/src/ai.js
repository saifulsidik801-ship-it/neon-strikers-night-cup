// Opponent + teammate AI: small named state machines, per the enemy-AI skill.
// Perception (ball, carrier, goal, stamina) -> one intent -> motion. Attacks
// are telegraphed: a carrier winds up before a shot, a presser commits and
// cannot instantly turn, so the player can read and answer every archetype.
import { PITCH, TEAMS, FORMATION } from './config.js';
import { moveToward } from './players.js';

const STATES = ['chase', 'contain', 'support', 'press', 'shoot', 'dribble', 'recover', 'line', 'rush'];

// A legal move with its telegraph, active window and recovery (moves as data).
const MOVES = {
  shoot: { windup: 0.5, cooldown: 1.2, range: 22 },
  pass: { windup: 0.12, cooldown: 0.7, range: 30 },
  tackle: { windup: 0.18, cooldown: 1.0, range: 1.6 },
};

export function createAi() {
  return { timers: new Map() };
}

function goalX(teamKey, half) {
  // The goal the team attacks this half (sides swap at half-time).
  const dir = TEAMS[teamKey].attackDir * (half === 1 ? 1 : -1);
  return dir * (PITCH.length / 2);
}

function ownGoalX(teamKey, half) {
  return -goalX(teamKey, half);
}

export function updateAi(p, ctx, dt) {
  const { players, ball, half, controlled } = ctx;
  if (p === controlled) return; // the human (or bot) drives this one
  p.stateTime += dt;
  const gx = goalX(p.team, half);
  const ogx = ownGoalX(p.team, half);
  const ballD = Math.hypot(ball.x - p.x, ball.z - p.z);
  const carrier = ball.owner;
  const isCarrier = carrier === p;

  // Goalkeeper: hold the line, rush only on a close 1v1.
  if (p.def.role === 'GK') {
    updateGoalkeeper(p, ctx, dt, ogx);
    return;
  }

  if (isCarrier) {
    updateCarrier(p, ctx, dt, gx);
    return;
  }

  // Off the ball: the nearest teammate chases, the next contains goal-side,
  // the rest support in open space. Defenders press only when close.
  const mates = players.filter((q) => q.team === p.team && q.def.role !== 'GK');
  const sorted = [...mates].sort((a, b) =>
    Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z));
  const rank = sorted.indexOf(p);
  if (rank === 0) {
    setState(p, 'chase');
    moveToward(p, ball.x, ball.z, dt, ballD > 12);
    if (ballD < MOVES.tackle.range && ball.owner && ball.owner.team !== p.team) {
      tryTackle(p, ctx);
    }
  } else if (rank === 1) {
    setState(p, 'contain');
    // Goal-side: between the ball and our own goal, 6 units off the carrier.
    const tx = ball.x + (ogx - ball.x) * 0.18;
    const tz = ball.z * 0.8;
    moveToward(p, tx, tz, dt, false);
  } else {
    setState(p, 'support');
    // Hold the formation shape and drift only part-way toward the ball.
    // (The old target — a fixed offset from the ball for every supporter —
    // pulled all nine of them into one clump around the ball in 11v11.)
    const spot = FORMATION[p.index];
    const anchorX = -TEAMS[p.team].attackDir * (PITCH.length / 2)
      + TEAMS[p.team].attackDir * spot.x;
    const tx = anchorX + (ball.x - anchorX) * 0.35;
    const tz = spot.z + (ball.z - spot.z) * 0.35;
    moveToward(p, tx, tz, dt, false);
  }
}

function updateCarrier(p, ctx, dt, gx) {
  const { ball } = ctx;
  const goalD = Math.hypot(gx - p.x, 0 - p.z);
  const pressers = ctx.players.filter((q) => q.team !== p.team
    && Math.hypot(q.x - p.x, q.z - p.z) < 5);
  // Shoot: in range, roughly in front of goal, after a short windup telegraph.
  // The windup is sticky: once the carrier plants for a shot, he holds the
  // telegraph until it completes. (The old code reset the timer on entering
  // 'shoot', then fell through to dribble the next frame and reset it again,
  // so no AI carrier ever shot — proven by two straight 0-0, 0-shot matches.)
  if (p.state === 'shoot') {
    if (p.stateTime > MOVES.shoot.windup) {
      ctx.shoot(p, gx);
      setState(p, 'recover');
      p.stateTime = 0;
    }
    return;
  }
  if (goalD < MOVES.shoot.range && Math.abs(p.z) < 13 && p.stateTime > 0.2) {
    setState(p, 'shoot');
    return;
  }
  // Pass: pressed, or a mate is clearly open ahead.
  if (pressers.length > 0 || (goalD > 26 && p.stateTime > 2.5)) {
    const mate = bestPassTarget(p, ctx);
    if (mate && p.stateTime > MOVES.pass.windup) {
      ctx.pass(p, mate);
      setState(p, 'recover');
      p.stateTime = 0;
      return;
    }
  }
  // Otherwise dribble at the goal, with a sidestep when blocked.
  setState(p, 'dribble');
  const dz = Math.abs(p.z) > 12 ? -Math.sign(p.z) * 4 : (p.index % 2 === 0 ? 3 : -3);
  moveToward(p, gx, p.z * 0.4 + dz * 0.4, dt, goalD > 18 && p.stamina > 40);
  ball.x = p.x + p.facing * 0.9;
  ball.z = p.z;
  ball.y = 0.35;
  ball.vx = 0;
  ball.vz = 0;
}

function updateGoalkeeper(p, ctx, dt, ogx) {
  const { ball } = ctx;
  // A goalkeeper who claims the ball distributes it: hold briefly, then pass
  // to the most open teammate. A keeper who never releases it deadlocks the
  // match, so this is a hard rule, not a preference.
  if (ball.owner === p) {
    if (p.stateTime > 0.8) {
      const mate = bestPassTarget(p, ctx);
      if (mate) {
        ctx.pass(p, mate);
        setState(p, 'recover');
        p.stateTime = 0;
        return;
      }
    }
    setState(p, 'line');
    return;
  }
  const ballD = Math.hypot(ball.x - p.x, ball.z - p.z);
  const danger = Math.abs(ball.x - ogx) < 14 && Math.abs(ball.z) < 12;
  if (danger && ball.vx !== 0 && Math.sign(ball.vx) === Math.sign(ogx - ball.x)) {
    setState(p, 'rush');
    // Come off the line to cut the angle, but never more than 5 units out:
    // a keeper who charges to the ball covers the whole mouth (proven: 48
    // shots, 0 goals — the rush let him smother everything).
    const rx = ogx + Math.sign(ball.x - ogx) * Math.min(5, Math.abs(ball.x - ogx));
    // Track only 60% of the ball's lateral position: a keeper who mirrors
    // the ball's z exactly covers the whole mouth (proven: 63 shots, 1 goal).
    // At 60% the far corner beats him and the middle is his.
    moveToward(p, rx, ball.z * 0.6, dt, false);
  } else {
    setState(p, 'line');
    // Shuffle along the line, tracking the ball's angle.
    const tz = Math.max(-4, Math.min(4, ball.z * 0.45));
    moveToward(p, ogx + Math.sign(-ogx) * 1.2, tz, dt, false);
  }
  if (ballD < 1.3 && !ball.owner) {
    ctx.claimBall(p);
  }
}

function bestPassTarget(p, ctx) {
  const mates = ctx.players.filter((q) => q.team === p.team && q !== p && q.def.role !== 'GK');
  let best = null;
  let bestScore = -Infinity;
  for (const m of mates) {
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d > MOVES.pass.range || d < 3) continue;
    const ahead = (m.x - p.x) * p.facing;
    const pressure = ctx.players.filter((q) => q.team !== p.team
      && Math.hypot(q.x - m.x, q.z - m.z) < 4).length;
    const score = ahead * 0.6 + d * 0.1 - pressure * 8;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}

function tryTackle(p, ctx) {
  if (p.tackleCooldown > 0) return;
  p.tackleCooldown = MOVES.tackle.cooldown;
  const carrier = ctx.ball.owner;
  if (!carrier || carrier.team === p.team) return;
  // A tackle wins the ball; a tired tackler mistimes it and stumbles.
  const win = p.stamina > 25 && Math.random() < 0.72;
  if (win) {
    ctx.winBall(p);
  } else {
    p.stamina = Math.max(0, p.stamina - 12);
    if (ctx.foul) ctx.foul(p.team); // mistimed tackle: a foul on the stat sheet
    setState(p, 'recover');
    p.stateTime = 0;
  }
}

function setState(p, state) {
  if (p.state !== state) {
    p.state = state;
    p.stateTime = 0;
  }
}

export { STATES, MOVES };
