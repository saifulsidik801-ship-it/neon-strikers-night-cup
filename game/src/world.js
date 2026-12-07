// World: the pitch, goals, stands, floodlights, rain and sky.
// Textures are AI-generated photographs (assets/pitch.jpg, assets/crowd.jpg);
// the net is a thin prop texture, the players are AI character sprites.
import * as THREE from 'three';
import { PITCH } from './config.js';

export function createWorld(scene, textures) {
  const group = new THREE.Group();
  scene.add(group);

  // Pitch: the AI night-pitch photograph, mapped exactly to the real pitch
  // size, so the painted lines sit on the physics boundaries and goals.
  const pitchGeo = new THREE.PlaneGeometry(PITCH.length, PITCH.width);
  const pitchMat = new THREE.MeshStandardMaterial({ map: textures.pitch, roughness: 0.9 });
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.rotation.x = -Math.PI / 2;
  pitch.receiveShadow = true;
  group.add(pitch);

  // Apron: dark surround so the pitch sits in a stadium bowl.
  const apronGeo = new THREE.PlaneGeometry(190, 150);
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x0d1420, roughness: 1 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  group.add(apron);

  // Goals: white frames + net planes on both ends.
  const goals = [];
  for (const side of [-1, 1]) {
    const goal = buildGoal(side, textures);
    group.add(goal.group);
    goals.push(goal);
  }

  // Stands: four sloped banks wrapped in the AI crowd photograph.
  const stands = buildStands(group, textures.crowd);

  // Floodlights: four towers with glowing panels + real lights.
  const lights = buildFloodlights(group);

  // Rain: a streak field, visible when MATCH.rain is on.
  const rain = buildRain(group);

  // Soft night sky + fog for depth.
  scene.background = new THREE.Color(0x05070d);
  scene.fog = new THREE.Fog(0x0a1020, 90, 190);

  return { group, goals, stands, lights, rain };
}

function buildGoal(side, textures) {
  const group = new THREE.Group();
  const x = side * (PITCH.length / 2);
  const hw = PITCH.goalWidth / 2;
  const h = PITCH.goalHeight;
  const d = PITCH.goalDepth;
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const postGeo = new THREE.CylinderGeometry(0.14, 0.14, h, 10);
  for (const z of [-hw, hw]) {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, h / 2, z);
    group.add(post);
  }
  const barGeo = new THREE.CylinderGeometry(0.14, 0.14, PITCH.goalWidth, 10);
  const bar = new THREE.Mesh(barGeo, postMat);
  bar.rotation.x = Math.PI / 2;
  bar.position.set(x, h, 0);
  group.add(bar);
  // Net: back + sides + top, semi-transparent grid prop texture.
  const netTex = makeNetTexture();
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false,
  });
  const back = new THREE.Mesh(new THREE.PlaneGeometry(PITCH.goalWidth, h), netMat);
  back.position.set(x + side * d, h / 2, 0);
  back.rotation.y = Math.PI / 2;
  group.add(back);
  for (const z of [-hw, hw]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(d, h), netMat);
    sideNet.position.set(x + side * d / 2, h / 2, z);
    sideNet.rotation.y = side === 1 ? 0 : Math.PI;
    group.add(sideNet);
  }
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(PITCH.goalWidth, d), netMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(x + side * d / 2, h, 0);
  group.add(topNet);
  return { group, side, x, mouthZ: [-hw, hw] };
}

let netTextureCache = null;
function makeNetTexture() {
  if (netTextureCache) return netTextureCache;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 1;
  for (let i = 0; i <= 64; i += 8) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  netTextureCache = tex;
  return tex;
}

function buildStands(group, crowdTex) {
  const stands = [];
  const defs = [
    { w: 120, h: 16, pos: [0, 8, -36], rotX: -0.5, rotY: 0 },
    { w: 120, h: 16, pos: [0, 8, 36], rotX: 0.5, rotY: Math.PI },
    { w: 84, h: 16, pos: [-52, 8, 0], rotX: -0.5, rotY: Math.PI / 2 },
    { w: 84, h: 16, pos: [52, 8, 0], rotX: -0.5, rotY: -Math.PI / 2 },
  ];
  for (const d of defs) {
    const tex = crowdTex.clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), mat);
    mesh.position.set(...d.pos);
    mesh.rotation.set(d.rotX, d.rotY, 0);
    group.add(mesh);
    stands.push(mesh);
  }
  return stands;
}

function buildFloodlights(group) {
  const lights = [];
  const spots = [[-40, -30], [40, -30], [-40, 30], [40, 30]];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.7 });
  const panelMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 });
  for (const [x, z] of spots) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 26, 8), poleMat);
    pole.position.set(x, 13, z);
    group.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 3.4, 0.4), panelMat);
    panel.position.set(x, 26.5, z);
    panel.lookAt(0, 0, 0);
    group.add(panel);
    const spot = new THREE.SpotLight(0xfff6d8, 350, 120, 0.75, 0.5, 1.2);
    spot.position.set(x, 26, z);
    spot.target.position.set(0, 0, 0);
    group.add(spot);
    group.add(spot.target);
    lights.push(spot);
  }
  const hemi = new THREE.HemisphereLight(0x8fb4ff, 0x1a2410, 0.5);
  group.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 0.45);
  dir.position.set(20, 40, 10);
  group.add(dir);
  return { spots: lights, hemi, dir };
}

function buildRain(group) {
  const count = 900;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 120;
    pos[i * 3 + 1] = Math.random() * 30;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xbfd9ff, size: 0.28, transparent: true, opacity: 0.55, sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  points.visible = false;
  group.add(points);
  return {
    points,
    update(dt) {
      const a = geo.attributes.position;
      for (let i = 0; i < count; i++) {
        let y = a.getY(i) - dt * 26;
        if (y < 0) y = 30;
        a.setY(i, y);
      }
      a.needsUpdate = true;
    },
  };
}
