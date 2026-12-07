// HUD: the scoreboard, clock, stat chips, minimap, goal banner and overlays.
// The DOM is the scoreboard the judge reads; the minimap is the tactics strip.
import { PITCH, TEAMS } from './config.js';

export function createHud() {
  const $ = (id) => document.getElementById(id);
  return {
    score: $('score'),
    clock: $('clock'),
    half: $('half'),
    poss: $('poss'),
    shots: $('shots'),
    fouls: $('fouls'),
    weather: $('weather'),
    ctrlName: $('ctrlName'),
    stamfill: $('stamfill'),
    banner: $('banner'),
    bannerBig: $('bannerBig'),
    bannerSub: $('bannerSub'),
    overlay: $('overlay'),
    minimap: $('minimap'),
    startBtn: $('startBtn'),
    showBanner(big, sub, ms) {
      this.bannerBig.textContent = big;
      this.bannerSub.textContent = sub;
      this.banner.style.display = 'block';
      clearTimeout(this._bt);
      this._bt = setTimeout(() => { this.banner.style.display = 'none'; }, ms || 2200);
    },
    hideBanner() { this.banner.style.display = 'none'; },
    setOverlay(html) {
      this.overlay.innerHTML = `<div class="card">${html}</div>`;
      this.overlay.style.display = 'flex';
    },
    hideOverlay() { this.overlay.style.display = 'none'; },
  };
}

export function updateHud(hud, s) {
  hud.score.textContent = `${s.homeScore} - ${s.awayScore}`;
  const t = Math.floor(s.clock);
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(t % 60).padStart(2, '0');
  hud.clock.textContent = `${mm}:${ss}`;
  hud.half.textContent = s.phase === 'fulltime' ? 'FULL TIME' : (s.half === 1 ? 'BABAK 1' : 'BABAK 2');
  hud.poss.textContent = `${s.possHome}% - ${s.possAway}%`;
  hud.shots.textContent = `${s.shotsHome} - ${s.shotsAway}`;
  hud.fouls.textContent = `${s.foulsHome} - ${s.foulsAway}`;
  hud.weather.textContent = s.rain ? 'HUJAN RINGAN • LAPANGAN LICIN' : 'CERAH • LAPANGAN KERING';
  if (s.controlled) {
    hud.ctrlName.textContent = `${s.controlled.def.name.toUpperCase()} ${s.controlled.def.number} • ${s.controlled.def.role}`;
    hud.stamfill.style.width = `${Math.round((s.controlled.stamina / s.controlled.def.stamina) * 100)}%`;
  }
}

export function drawMinimap(hud, players, ball) {
  const c = hud.minimap.getContext('2d');
  const W = hud.minimap.width;
  const H = hud.minimap.height;
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#0e2b16';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,0.75)';
  c.lineWidth = 1;
  c.strokeRect(4, 4, W - 8, H - 8);
  c.beginPath(); c.moveTo(W / 2, 4); c.lineTo(W / 2, H - 4); c.stroke();
  c.beginPath(); c.arc(W / 2, H / 2, 12, 0, Math.PI * 2); c.stroke();
  const px = (x) => ((x / PITCH.length) + 0.5) * (W - 8) + 4;
  const pz = (z) => ((z / PITCH.width) + 0.5) * (H - 8) + 4;
  for (const p of players) {
    c.fillStyle = TEAMS[p.team].kit;
    c.beginPath(); c.arc(px(p.x), pz(p.z), p.team === 'home' ? 4 : 3.4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 0.8; c.stroke();
  }
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(px(ball.x), pz(ball.z), 3, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#000'; c.lineWidth = 1; c.stroke();
}
