// Every number worth tuning lives here. Rename the game by changing NAME.
export const NAME = 'Fadeout';
export const MAP_R = 64; // playable radius in metres
export const LIVES = 3;
export const TICK = 1 / 60;

export const MOVE = { walk: 2.5, run: 5.4, crouch: 1.5, accel: 17, jump: 5.4, gravity: 15, radius: 0.34 };
export const BODY = { stand: 1.78, crouch: 1.14 };
export const GUN = { speed: 78, drop: 6, rate: 0.15, mag: 20, reserve: 40, maxReserve: 80, reload: 1.5, spread: 0.007, runSpread: 0.028, zero: 26 };
export const BALLOON = { speed: 15, drop: 11, count: 2, max: 3, radius: 3.1 };
export const HIT = { down: 1.3, protect: 3 }; // seconds on the ground, then seconds of protection
export const FOG_GRACE = 5; // seconds outside the circle before a life goes

// Each step: wait, then shrink to r over `shrink` seconds.
export const ZONE = [
  { wait: 45, shrink: 25, r: 40 },
  { wait: 32, shrink: 20, r: 25 },
  { wait: 26, shrink: 18, r: 14 },
  { wait: 22, shrink: 15, r: 6 },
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
export const MAX_PLAYERS = 8;
export const BOT_NAMES = ['Rook', 'Juniper', 'Moss', 'Ash', 'Wren', 'Flint', 'Hazel'];
