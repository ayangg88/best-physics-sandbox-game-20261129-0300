// Tumbleworks — shared constants and tool catalogue.
// Vanilla JS, no dependencies. World units are canvas pixels; time is seconds.

export const WORLD_W = 1280;
export const WORLD_H = 480;
export const FLOOR_TOP = 444; // y of the ground surface
export const FLOOR_H = 36;
export const GRAVITY = 900; // px / s^2
export const SUBSTEPS = 4; // 4 substeps per frame -> dt = 1/240
export const FRAME_DT = 1 / 60;
export const RESTITUTION_MIN_SPEED = 60; // px/s approach needed before bounce

// Spawn-size wheel range.
export const SCALE_MIN = 0.5;
export const SCALE_MAX = 2.2;

// Drag: pointer spring toward the grabbed body.
export const DRAG_STIFFNESS = 0.6; // lerp per substep toward spring velocity
export const DRAG_TRACK = 14; // spring velocity gain
export const FLING_MIN_SPEED = 240; // px/s pointer speed needed to fling
export const FLING_FACTOR = 0.9;

// Bomb behaviour.
export const BOMB_FUSE_MS = 650;
export const BOMB_RADIUS = 250;
export const BOMB_POWER = 2600; // impulse scale at the centre

// Balloon behaviour.
export const BALLOON_MAX_RISE = 140; // capped upward speed px/s
export const BALLOON_LIFT = 620; // upward accel px/s^2

// Palette — dusk playground.
export const COLORS = {
  skyTop: '#2b2350',
  skyMid: '#7a4a7d',
  skyLow: '#e8805a',
  sun: '#ffd9a0',
  hillFar: '#4a3560',
  hillNear: '#33254a',
  floor: '#241a33',
  floorTop: '#4d3a5e',
  ball: '#ff5d73',
  superball: '#ffd23f',
  crate: '#e07840',
  crateEdge: '#8a3d1c',
  plank: '#c89b5a',
  plankEdge: '#7a5a28',
  wedge: '#4ecdc4',
  wrecker: '#3a3f4a',
  wreckerEdge: '#14161c',
  balloon: '#ff6b9d',
  bomb: '#22222c',
  ghost: 'rgba(255,255,255,0.35)',
};

// The ten tools, keys 1-9 then 0. `make` names the body factory in world.js.
export const TOOLS = [
  { id: 'ball', key: '1', label: 'Ball', hint: 'Bouncy ball' },
  { id: 'superball', key: '2', label: 'Superball', hint: 'Extra bouncy' },
  { id: 'crate', key: '3', label: 'Crate', hint: 'Wooden crate' },
  { id: 'plank', key: '4', label: 'Plank', hint: 'Long beam' },
  { id: 'wedge', key: '5', label: 'Wedge', hint: 'Triangle ramp' },
  { id: 'wrecker', key: '6', label: 'Wrecker', hint: 'Heavy steel ball' },
  { id: 'balloon', key: '7', label: 'Balloon', hint: 'Floats upward' },
  { id: 'bomb', key: '8', label: 'Bomb', hint: 'Explodes after 0.65s' },
  { id: 'grab', key: '9', label: 'Grab', hint: 'Drag and fling bodies' },
  { id: 'erase', key: '0', label: 'Erase', hint: 'Remove a body' },
];

// Six one-click scenes.
export const PRESETS = [
  { id: 'tower', label: 'Tower' },
  { id: 'pyramid', label: 'Pyramid' },
  { id: 'dominoes', label: 'Dominoes' },
  { id: 'bridge', label: 'Bridge' },
  { id: 'avalanche', label: 'Avalanche' },
  { id: 'pendulum', label: 'Pendulum' },
];

// Body defaults per kind: radius/size, restitution, friction, density.
export const KIND = {
  ball: { r: 22, rest: 0.55, fric: 0.35, dens: 1.0, color: COLORS.ball },
  superball: { r: 16, rest: 0.92, fric: 0.25, dens: 1.0, color: COLORS.superball },
  crate: { w: 46, h: 46, rest: 0.12, fric: 0.55, dens: 1.0, color: COLORS.crate },
  plank: { w: 120, h: 16, rest: 0.08, fric: 0.6, dens: 0.8, color: COLORS.plank },
  wedge: { r: 34, rest: 0.2, fric: 0.5, dens: 1.0, color: COLORS.wedge },
  wrecker: { r: 30, rest: 0.15, fric: 0.4, dens: 6.0, color: COLORS.wrecker },
  balloon: { r: 20, rest: 0.4, fric: 0.2, dens: 0.12, color: COLORS.balloon },
  bomb: { r: 18, rest: 0.25, fric: 0.4, dens: 1.2, color: COLORS.bomb },
};
