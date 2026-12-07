// Ball: physics, possession, goals and restarts.
// The ball is a free body until a player claims it; a claim needs the ball
// slow and close, so a loose ball is genuinely contestable.
import * as THREE from 'three';
import { PITCH, MATCH } from './config.js';

export function createBall(scene) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.35 }),
  );
  mesh.castShadow = true;
  scene.add(mesh);
  // Contact shadow: a dark disc that shrinks as the ball rises.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  scene.add(shadow);
  return {
    mesh, shadow,
    x: 0, z: 0, y: 0.38,
    vx: 0, vz: 0, vy: 0,
    owner: null, // the player dribbling it, or null while loose
    lastTouch: null,
  };
}

export function updateBall(ball, dt, onGoal) {
  if (ball.owner) {
    // Dribbling: the ball travels with its owner, whoever that is (a
    // midfielder, a striker, or a goalkeeper who just claimed it).
    ball.x = ball.owner.x + ball.owner.facing * 0.9;
    ball.z = ball.owner.z;
    ball.y = 0.35;
    ball.vx = 0;
    ball.vz = 0;
    ball.vy = 0;
    ball.mesh.position.set(ball.x, ball.y, ball.z);
    ball.shadow.position.set(ball.x, 0.02, ball.z);
    ball.shadow.material.opacity = 0.35;
    return;
  }
  const friction = MATCH.rain ? MATCH.rainFriction : MATCH.ballFriction;
  const keep = Math.pow(friction, dt);
  ball.vx *= keep;
  ball.vz *= keep;
  ball.x += ball.vx * dt;
  ball.z += ball.vz * dt;
  // Height: a shot rises, then falls back under gravity.
  if (ball.y > 0.38 || ball.vy !== 0) {
    ball.vy -= 22 * dt;
    ball.y += ball.vy * dt;
    if (ball.y < 0.38) { ball.y = 0.38; ball.vy = 0; }
  }
  // Goal frame: posts and crossbar deflect the ball.
  const gx = PITCH.length / 2;
  const hw = PITCH.goalWidth / 2;
  for (const side of [-1, 1]) {
    if (Math.sign(ball.x) === side && Math.abs(ball.x) > gx - 0.4 && Math.abs(ball.x) < gx + 0.4
      && Math.abs(ball.z) < hw + 0.4 && ball.y < PITCH.goalHeight) {
      // Inside the mouth and below the bar: it may be a goal.
      if (Math.abs(ball.z) < hw - 0.2) {
        // keep flying; goal is judged when it crosses the line
      } else {
        ball.vx = -ball.vx * 0.55; // off the post
        ball.x = side * (gx - 0.5);
      }
    }
  }
  // Out of bounds: touchline / goal line (not a goal) -> quick restart.
  const mx = PITCH.length / 2 + 3;
  const mz = PITCH.width / 2 + 3;
  if (Math.abs(ball.x) > mx || Math.abs(ball.z) > mz) {
    return 'out';
  }
  // Goal: the whole ball over the line, inside the posts, under the bar.
  if (Math.abs(ball.x) > gx + 0.6 && Math.abs(ball.z) < hw && ball.y < PITCH.goalHeight) {
    onGoal(ball.x); // the ball's x: onGoal derives the side and scorer from it
    return 'goal';
  }
  ball.mesh.position.set(ball.x, ball.y, ball.z);
  const h = Math.max(0, ball.y - 0.38);
  ball.shadow.position.set(ball.x, 0.02, ball.z);
  ball.shadow.material.opacity = Math.max(0.08, 0.35 - h * 0.12);
  const s = Math.max(0.4, 1 - h * 0.18);
  ball.shadow.scale.set(s, s, 1);
  return 'play';
}

export function kickBall(ball, fromX, fromZ, toX, toZ, speed, lift) {
  const dx = toX - fromX;
  const dz = toZ - fromZ;
  const d = Math.hypot(dx, dz) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * speed;
  ball.vz = (dz / d) * speed;
  ball.vy = lift || 0;
  ball.x = fromX + (dx / d) * 0.8;
  ball.z = fromZ + (dz / d) * 0.8;
}

// A player claims a loose ball that is slow and within reach.
export function tryClaim(ball, players) {
  if (ball.owner) return;
  const speed = Math.hypot(ball.vx, ball.vz);
  if (speed > 12) return;
  let best = null;
  let bestD = 1.5;
  for (const p of players) {
    const d = Math.hypot(p.x - ball.x, p.z - ball.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    ball.owner = best;
    best.hasBall = true;
    ball.lastTouch = best;
    ball.vx = 0;
    ball.vz = 0;
    ball.vy = 0;
  }
}

export function releaseBall(ball) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
}
