// Demo bot: drives the controlled player through the SAME input object a
// human uses (see input.js botDrive). It perceives the same game state a
// player sees — ball, carrier, goal, stamina — and picks one intent at a
// time. Bot play is real play: real inputs, real timing, real goals.
import { PITCH } from './config.js';
import { botDrive } from './input.js';

export function createBot() {
  return { nextDecision: 0, plan: null };
}

export function botTick(bot, game, input, dt) {
  const s = game.state;
  if (s.phase === 'title') {
    game.startMatch();
    return;
  }
  if (s.phase !== 'play') return;
  const me = s.controlled;
  if (!me) return;
  const ball = game.ball;
  const gx = game.attackGoalX('home');
  const goalD = Math.hypot(gx - me.x, 0 - me.z);
  const move = { x: 0, y: 0, sprint: false };
  let action = null;

  if (ball.owner === me) {
    // With the ball: dribble at the goal, shoot in range, pass only when a
    // defender is right on top of us. (Passing at the first presser, 5 units
    // out, meant the bot never carried the ball into range — proven: home
    // 0 shots in a full match while the away AI shot 62 times.)
    const pressers = game.players.filter((q) => q.team !== 'home'
      && Math.hypot(q.x - me.x, q.z - me.z) < 3.0);
    if (goalD < 23 && Math.abs(me.z) < 13) {
      // Aim at the far corner, low and hard.
      const cornerZ = me.z > 0 ? -3.4 : 3.4;
      action = { shootAt: { x: gx, z: cornerZ } };
    } else if (pressers.length > 0) {
      action = 'pass';
    } else {
      move.x = Math.sign(gx - me.x);
      move.y = (0 - me.z) * 0.12 + (me.index % 2 === 0 ? -0.8 : 0.8);
      move.sprint = me.stamina > 55 && goalD > 16;
    }
  } else if (ball.owner && ball.owner.team === 'home') {
    // A mate has it: move into open space ahead of the ball.
    const dir = Math.sign(gx - ball.x) || 1;
    move.x = Math.sign((ball.x + dir * 12) - me.x);
    move.y = Math.sign((ball.z + (me.index % 2 === 0 ? 9 : -9)) - me.z);
  } else {
    // Chasing: close down the ball, goal-side when beaten. Tackle when the
    // carrier is within reach (Space doubles as a tackle off the ball).
    const d = Math.hypot(ball.x - me.x, ball.z - me.z);
    move.x = Math.sign(ball.x - me.x);
    move.y = Math.sign(ball.z - me.z);
    move.sprint = d > 12 && me.stamina > 40;
    if (ball.owner && ball.owner.team !== 'home' && d < 1.6) action = 'pass';
  }
  botDrive(input, move, action);
}
