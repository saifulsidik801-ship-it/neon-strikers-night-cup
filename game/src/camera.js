// Camera: one authoritative follow target, smoothed independently of the
// jittery render state, clamped to the pitch, with shake as a temporary
// modifier layered on top (per the camera-controls skill).
import * as THREE from 'three';
import { PITCH } from './config.js';

export function createCamera(renderer) {
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  const target = new THREE.Vector3(0, 0, 0); // smoothed look-at point
  const pos = new THREE.Vector3(0, 17, 22); // smoothed camera position
  let wide = false;
  return {
    camera,
    // Broadcast establishing shot: the whole pitch, both goals, all 10
    // players in frame (?cam=wide). The game still plays live underneath;
    // only the camera is wide, so a cover shot shows the full match.
    setWide(w) {
      wide = !!w;
      if (wide) { target.set(0, 0, 0); pos.set(0, 34, 40); }
    },
    update(ball, controlled, dt, shakeOffset, ballSpeed) {
      const w = renderer.domElement.clientWidth || 1280;
      const h = renderer.domElement.clientHeight || 720;
      if (camera.aspect !== w / h) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      if (wide) {
        pos.x += (0 - pos.x) * Math.min(1, dt * 2);
        pos.y += (34 - pos.y) * Math.min(1, dt * 2);
        pos.z += (40 - pos.z) * Math.min(1, dt * 2);
        camera.position.set(pos.x, pos.y, pos.z);
        camera.lookAt(0, 0, 0);
        return;
      }
      // Frame the ball first, the controlled player second.
      const fx = ball.x * 0.72 + (controlled ? controlled.x * 0.28 : 0);
      const fz = ball.z * 0.6 + (controlled ? controlled.z * 0.4 : 0);
      target.x += (fx - target.x) * Math.min(1, dt * 3.2);
      target.z += (fz - target.z) * Math.min(1, dt * 3.2);
      target.x = Math.max(-24, Math.min(24, target.x));
      target.z = Math.max(-12, Math.min(12, target.z));
      // Pull back a little when the ball flies, so a fast shot stays in frame.
      const dist = 22 + Math.min(6, ballSpeed * 0.18);
      const height = 17 + Math.min(4, ballSpeed * 0.12);
      const px = target.x * 0.55;
      const pz = target.z + dist * 0.62;
      pos.x += (px - pos.x) * Math.min(1, dt * 2.6);
      pos.y += (height - pos.y) * Math.min(1, dt * 2.6);
      pos.z += (pz - pos.z) * Math.min(1, dt * 2.6);
      camera.position.set(pos.x + shakeOffset.x, pos.y + shakeOffset.y, pos.z);
      camera.lookAt(target.x, 0.5, target.z);
    },
    reset() {
      target.set(0, 0, 0);
      pos.set(0, 17, 22);
    },
  };
}

// Raycast a screen point onto the pitch plane (for mouse aim).
export function screenToPitch(camera, nx, ny) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  if (ray.ray.intersectPlane(plane, hit)) {
    return {
      x: Math.max(-PITCH.length / 2, Math.min(PITCH.length / 2, hit.x)),
      z: Math.max(-PITCH.width / 2, Math.min(PITCH.width / 2, hit.z)),
    };
  }
  return null;
}
