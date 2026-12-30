// Every number worth tuning lives here. Rename the game by changing NAME.
export const NAME = 'Fadeout';
export const MAP_R = 110; // playable radius in metres
export const LIVES = 3;
export const TICK = 1 / 60;

export const MOVE = { walk: 2.5, run: 5.8, crouch: 1.5, accel: 17, jump: 5.4, gravity: 15, radius: 0.34, steep: 0.66 };
export const BODY = { stand: 1.78, crouch: 1.14 };
/* The guns. rate: seconds between shots. zero: distance at which paint lands on the crosshair. loud: how far it is heard.
   zoom: how much Aim magnifies. scope: a proper scope picture. head: lives a head hit costs. Everyone always has the pistol. */
export const GUNS = {
  pistol: { name: 'Sidekick', kind: 'Pistol', speed: 74, drop: 6, rate: 0.27, mag: 12, reserve: Infinity, reload: 1.1, spread: 0.009, run: 0.022, zero: 24, life: 1.6, loud: 34, kick: 0.012, zoom: 1.3 },
  smg: { name: 'Hornet', kind: 'SMG', speed: 78, drop: 6, rate: 0.085, mag: 30, reserve: 60, reload: 1.6, spread: 0.018, run: 0.02, zero: 22, life: 1.2, loud: 40, kick: 0.006, zoom: 1.3 },
  rifle: { name: 'Ranger', kind: 'Rifle', speed: 100, drop: 5.5, rate: 0.13, mag: 25, reserve: 50, reload: 1.8, spread: 0.007, run: 0.03, zero: 40, life: 1.8, loud: 52, kick: 0.01, zoom: 1.7 },
  shotgun: { name: 'Thumper', kind: 'Shotgun', speed: 66, drop: 7, rate: 0.85, mag: 5, reserve: 15, reload: 2, spread: 0.05, run: 0.015, zero: 14, life: 0.42, loud: 55, kick: 0.045, zoom: 1.2, pellets: 8 },
  marksman: { name: 'Falcon', kind: 'Marksman', speed: 135, drop: 5, rate: 0.36, mag: 10, reserve: 20, reload: 2, spread: 0.012, run: 0.045, zero: 60, life: 1.8, loud: 62, kick: 0.022, zoom: 3, scope: true },
  sniper: { name: 'Longshot', kind: 'Sniper', speed: 200, drop: 4, rate: 1.35, mag: 5, reserve: 10, reload: 2.6, spread: 0.045, run: 0.06, zero: 90, life: 1.7, loud: 85, kick: 0.05, zoom: 6, scope: true, head: 2 },
};
export const GUN_KEYS = Object.keys(GUNS); // the order is part of the network messages: add new guns at the end
export const LOOT = { smg: 5, rifle: 5, shotgun: 4, marksman: 3, sniper: 2 }; // how common each is on the ground
export const SWAP = 0.4; // seconds to change guns
export const LOOT_BACK = 50; // seconds before an emptied spot gets a new gun
export const BALLOON = { speed: 15, drop: 11, count: 2, max: 3, radius: 3.1 };
export const HIT = { down: 1.3, protect: 3 }; // seconds on the ground, then seconds of protection
export const FOG_GRACE = 5; // seconds outside the circle before a life goes

// Each step: wait, then shrink to r over `shrink` seconds.
export const ZONE = [
  { wait: 55, shrink: 35, r: 68 },
  { wait: 35, shrink: 28, r: 40 },
  { wait: 28, shrink: 22, r: 21 },
  { wait: 22, shrink: 16, r: 8 },
  { wait: 14, shrink: 18, r: 0 },
];
export const FINAL_STEP = 3; // from this step on nobody is moved to a new spot after a hit

export const COLORS = [
  { name: 'Magenta', hex: '#ff2e8a' },
  { name: 'Cyan', hex: '#12c8e6' },
  { name: 'Yellow', hex: '#ffd21c' },
  { name: 'Lime', hex: '#7be01f' },
  { name: 'Violet', hex: '#8f5bff' },
  { name: 'Orange', hex: '#ff7a1a' },
  { name: 'Blue', hex: '#3570ff' },
  { name: 'White', hex: '#f2f2f2' },
];
export const PRACTICE_BOTS = 5;
export const MAX_PLAYERS = 8;
export const BOT_NAMES = ['Rook', 'Juniper', 'Moss', 'Ash', 'Wren', 'Flint', 'Hazel', 'Briar'];
