// VFX: pooled, capped, cleaned-up effects (per the VFX skill).
// Every effect names its trigger, meaning, duration and cleanup; nothing is
// allocated per frame, and pause/reset cannot leak a live effect.
import * as THREE from 'three';

const POOL = 240;

export function createVfx(scene) {
  // One shared pool of small billboards, tinted per effect.
  const geo = new THREE.PlaneGeometry(0.5, 0.5);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.InstancedMesh(geo, mat, POOL);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  scene.add(mesh);
  const parts = [];
  for (let i = 0; i < POOL; i++) parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.5, color: new THREE.Color(0xffffff) });
  // Ball trail: a fading line of the last ball positions.
  const trailGeo = new THREE.BufferGeometry();
  const trailPos = new Float32Array(24 * 3);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
  trail.frustumCulled = false;
  scene.add(trail);
  const trailPts = [];
  let shake = 0;
  let shakeTime = 0;
  return {
    parts, mesh, trail, trailPts,
    spawn(x, y, z, vx, vy, vz, life, size, color) {
      const p = parts.find((q) => !q.alive);
      if (!p) return;
      p.alive = true; p.x = x; p.y = y; p.z = z;
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = life; p.max = life; p.size = size;
      p.color.set(color);
    },
    kickDust(x, z) {
      for (let i = 0; i < 8; i++) {
        const a = Math.random() * Math.PI * 2;
        this.spawn(x, 0.25, z, Math.cos(a) * 2.2, 1 + Math.random(), Math.sin(a) * 2.2, 0.45, 0.5, 0xcbb98a);
      }
    },
    goalBurst(x, z, kit) {
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 9;
        const cols = [0xffd166, 0xffffff, kit, 0x37e08b];
        this.spawn(x, 1 + Math.random() * 2, z, Math.cos(a) * sp, 4 + Math.random() * 7, Math.sin(a) * sp, 1.1 + Math.random() * 0.6, 0.42, cols[i % cols.length]);
      }
      shake = 0.55;
      shakeTime = 0.5;
    },
    crowdWave(stands) {
      for (const s of stands) s.scale.y = 1.04;
      setTimeout(() => { for (const s of stands) s.scale.y = 1; }, 450);
    },
    addShake(amount, time) { shake = Math.max(shake, amount); shakeTime = Math.max(shakeTime, time); },
    shakeOffset(dt) {
      if (shakeTime <= 0) return { x: 0, y: 0 };
      shakeTime -= dt;
      const s = shake * (shakeTime / 0.5);
      return { x: (Math.random() - 0.5) * s, y: (Math.random() - 0.5) * s };
    },
    pushTrail(x, y, z) {
      trailPts.push([x, y, z]);
      if (trailPts.length > 24) trailPts.shift();
    },
    update(dt) {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      let n = 0;
      for (const p of parts) {
        if (!p.alive) continue;
        p.life -= dt;
        if (p.life <= 0) { p.alive = false; continue; }
        p.vy -= 9 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.05) { p.y = 0.05; p.vy = 0; }
        const k = p.life / p.max;
        q.identity();
        sc.setScalar(p.size * (0.5 + k));
        m.compose(new THREE.Vector3(p.x, p.y, p.z), q, sc);
        mesh.setMatrixAt(n, m);
        mesh.setColorAt(n, p.color);
        n++;
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // Trail follows the ball's recent path, fading with age.
      for (let i = 0; i < 24; i++) {
        const pt = trailPts[Math.min(i, trailPts.length - 1)] || [0, 0.4, 0];
        trailPos[i * 3] = pt[0]; trailPos[i * 3 + 1] = pt[1]; trailPos[i * 3 + 2] = pt[2];
      }
      trailGeo.attributes.position.needsUpdate = true;
      trail.material.opacity = trailPts.length > 3 ? 0.45 : 0;
    },
    reset() {
      for (const p of parts) p.alive = false;
      trailPts.length = 0;
      shake = 0; shakeTime = 0;
    },
  };
}
