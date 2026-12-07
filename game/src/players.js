// Players: AI-art character sprites on the pitch, with movement, stamina,
// a number label above the head and a ring under the controlled player.
// A sprite is a designed character; the number is a label, not the character.
import * as THREE from 'three';
import { PITCH, TEAMS, FORMATION } from './config.js';

export function createPlayers(scene, textures) {
  const players = [];
  for (const teamKey of ['home', 'away']) {
    const team = TEAMS[teamKey];
    team.players.forEach((def, i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: textures[teamKey], transparent: true, depthWrite: false,
      }));
      sprite.scale.set(1.4, 2.8, 1);
      scene.add(sprite);
      const label = makeNumberLabel(def.number, team.kit);
      scene.add(label);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.0, 1.22, 32),
        new THREE.MeshBasicMaterial({ color: teamKey === 'home' ? 0xffd166 : 0x7fb4ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.03;
      scene.add(ring);
      players.push({
        team: teamKey,
        def,
        index: i,
        sprite,
        label,
        ring,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        facing: team.attackDir,
        stamina: def.stamina,
        hasBall: false,
        tackleCooldown: 0,
        bobPhase: Math.random() * 6.28, // run-cycle phase, random per player
        animT: Math.random() * 6.28, // idle-breath clock, random per player
        state: 'idle',
        stateTime: 0,
        targetX: 0,
        targetZ: 0,
      });
    });
  }
  return players;
}

function makeNumberLabel(number, kit) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.beginPath();
  g.arc(32, 32, 26, 0, Math.PI * 2);
  g.fillStyle = 'rgba(3,8,20,0.85)';
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = kit;
  g.stroke();
  g.fillStyle = '#fff';
  g.font = '900 30px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(number), 32, 34);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sprite.scale.set(1.05, 1.05, 1);
  return sprite;
}

// Place both teams in their kickoff shape. `homeKicksOff` picks who starts.
export function resetFormation(players, homeKicksOff) {
  for (const p of players) {
    const team = TEAMS[p.team];
    const ownGoalX = -team.attackDir * (PITCH.length / 2);
    const spot = FORMATION[p.index];
    p.x = ownGoalX + team.attackDir * spot.x;
    p.z = spot.z;
    p.vx = 0;
    p.vz = 0;
    p.facing = team.attackDir;
    p.hasBall = false;
    p.state = 'idle';
    p.stateTime = 0;
    p.tackleCooldown = 1.0; // kickoff grace: no instant steal off the restart
    // The kicking team's striker starts on the ball.
    if (p.def.role === 'FW' && ((p.team === 'home') === homeKicksOff)) {
      p.x = team.attackDir * -0.5;
      p.z = 0;
    }
    p.stamina = p.def.stamina;
  }
}

export function updatePlayerVisual(p, controlled, dt) {
  // Run cycle: the sprite bobs and sways with its stride, so a sprinting
  // player reads as running instead of gliding cardboard. Speed comes from
  // frame displacement; the phase is random per player so the team never
  // bobs in sync like a marching band. Idle players only breathe.
  if (p.px === undefined) { p.px = p.x; p.pz = p.z; }
  const dx = p.x - p.px;
  const dz = p.z - p.pz;
  p.px = p.x;
  p.pz = p.z;
  const speed = dt > 0 ? Math.hypot(dx, dz) / dt : 0;
  const run = Math.min(1, speed / 9); // 0 idle, 1 full sprint
  p.bobPhase = (p.bobPhase || 0) + dt * (2 + speed * 1.4);
  p.animT = (p.animT || 0) + dt;
  const bob = Math.abs(Math.sin(p.bobPhase)) * 0.14 * run + Math.sin(p.animT * 1.6) * 0.012;
  const sway = Math.sin(p.bobPhase) * 0.06 * run;
  p.sprite.position.set(p.x, 1.4 + bob, p.z);
  p.sprite.material.rotation = sway;
  p.sprite.scale.set(1.4, 2.8 * (1 + Math.sin(p.bobPhase * 2) * 0.015 * run), 1);
  p.label.position.set(p.x, 3.15 + bob, p.z);
  p.ring.position.set(p.x, 0.03, p.z);
  p.ring.material.opacity = controlled ? 0.9 : 0;
}

// Move a player toward (tx, tz) at a speed that stamina shapes. Returns the
// distance left to the target.
export function moveToward(p, tx, tz, dt, sprint) {
  const dx = tx - p.x;
  const dz = tz - p.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.05) return dist;
  let speed = p.def.pace;
  const tired = p.stamina < 30;
  if (tired) speed *= 0.72;
  if (sprint && p.stamina > 0) {
    speed *= 1.42;
    p.stamina = Math.max(0, p.stamina - dt * 26);
  } else {
    p.stamina = Math.min(p.def.stamina, p.stamina + dt * 9);
  }
  if (p.hasBall) speed *= 0.92;
  const step = Math.min(dist, speed * dt);
  p.x += (dx / dist) * step;
  p.z += (dz / dist) * step;
  p.facing = dx !== 0 ? Math.sign(dx) : p.facing;
  clampToPitch(p);
  return dist - step;
}

export function clampToPitch(p) {
  const mx = PITCH.length / 2 + 4;
  const mz = PITCH.width / 2 + 4;
  p.x = Math.max(-mx, Math.min(mx, p.x));
  p.z = Math.max(-mz, Math.min(mz, p.z));
}

export function controlledPlayer(players, teamKey, ball) {
  // The human controls the teammate closest to the ball on their team.
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== teamKey) continue;
    const d = Math.hypot(p.x - ball.x, p.z - ball.z);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
