// Match content: the two named squads, the pitch, the rules.
// Every player is a designed character with a name, number, role and stats;
// the AI art sprites (player-home.png / player-away.png) are their faces.
export const PITCH = {
  length: 68, // x: goal to goal
  width: 44, // z: touchline to touchline
  goalWidth: 10, // z span of the goal mouth
  goalHeight: 3,
  goalDepth: 2.4,
};

export const MATCH = {
  halfSeconds: 90,
  halves: 2,
  rain: true, // light rain: ball runs a touch slower, streaks visible
  ballFriction: 0.62, // per-second velocity retention on grass
  rainFriction: 0.55,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'MERAH FC',
    short: 'MER',
    kit: '#e11d2e',
    kitDark: '#8f0f1c',
    sprite: 'assets/player-home.png',
    attackDir: 1, // attacks +x in the first half
    players: [
      { name: 'Agus', number: 1, role: 'GK', pace: 7.5, shot: 2, pass: 8, stamina: 95 },
      { name: 'Dedi', number: 4, role: 'DF', pace: 8.4, shot: 5, pass: 8, stamina: 92 },
      { name: 'Sakti', number: 8, role: 'MF', pace: 9.2, shot: 7, pass: 9, stamina: 90 },
      { name: 'Bimo', number: 7, role: 'MF', pace: 9.6, shot: 8, pass: 9, stamina: 88 },
      { name: 'Raka', number: 9, role: 'FW', pace: 10.2, shot: 10, pass: 7, stamina: 86 },
    ],
  },
  away: {
    id: 'away',
    name: 'BIRU UTD',
    short: 'BIR',
    kit: '#1f6feb',
    kitDark: '#123a7a',
    sprite: 'assets/player-away.png',
    attackDir: -1, // attacks -x in the first half
    players: [
      { name: 'Budi', number: 1, role: 'GK', pace: 7.5, shot: 2, pass: 8, stamina: 95 },
      { name: 'Eko', number: 5, role: 'DF', pace: 8.4, shot: 5, pass: 8, stamina: 92 },
      { name: 'Yoga', number: 6, role: 'MF', pace: 9.2, shot: 7, pass: 9, stamina: 90 },
      { name: 'Rian', number: 11, role: 'MF', pace: 9.5, shot: 8, pass: 9, stamina: 88 },
      { name: 'Fajar', number: 10, role: 'FW', pace: 10.0, shot: 10, pass: 7, stamina: 86 },
    ],
  },
};

// Kickoff shape, relative to the team's own goal (defending -x * attackDir).
// [x offset from own goal line, z] — GK deep, two defenders, two midfielders,
// striker on the centre spot. Mirrored per team by attackDir.
export const FORMATION = [
  { x: 3, z: 0 }, // GK
  { x: 15, z: -10 }, // DF
  { x: 15, z: 10 }, // DF (second defender plays higher on the right)
  { x: 26, z: 0 }, // MF
  { x: 27, z: 0 }, // FW — 7 units from the centre spot, so the defending
  // striker starts outside the centre circle and cannot steal the kickoff
];

export const COLORS = {
  sky: 0x05070d,
  fog: 0x0a1020,
  grassLine: 0xffffff,
  homeRing: 0xffd166,
  awayRing: 0x7fb4ff,
};
