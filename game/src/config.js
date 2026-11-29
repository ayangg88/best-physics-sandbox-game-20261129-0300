// Tumbleworks — shared tuning constants and palette. Pure data, no DOM.
export const WORLD = {
  gravity: 900, // px/s^2 at gravity scale 1
  substeps: 4, // physics substeps per frame (dt = 1/240; tall stacks need it)
  velocityIterations: 10,
  positionIterations: 1,
  maxBodies: 160,
  dragStiffness: 0.6, // mouse-spring stiffness per substep
  dragDamping: 0.9,
  sleepSpeed: 14, // px/s below which a body starts dozing off
  sleepTime: 0.6, // seconds of calm before a body dozes
};

export const PALETTE = {
  skyTop: '#1d2b53',
  skyMid: '#4a4a8a',
  skyLow: '#c86b98',
  hillFar: '#3b3b6d',
  hillNear: '#2c2c55',
  floor: '#241f3a',
  floorEdge: '#4d4a7a',
  grid: 'rgba(255,255,255,0.05)',
  ink: '#f4f1ff',
  inkDim: '#b9b4d6',
  accent: '#ffd166',
  danger: '#ef476f',
};

export const TOOLS = [
  { id: 'ball', label: 'Ball', hint: 'Bouncy rubber ball', shape: 'circle', r: 22, rest: 0.55, fric: 0.4, color: '#ffd166', key: '1' },
  { id: 'bouncy', label: 'Superball', hint: 'Extra-bouncy, light', shape: 'circle', r: 16, rest: 0.92, fric: 0.25, color: '#06d6a0', key: '2' },
  { id: 'crate', label: 'Crate', hint: 'Wooden box, stacks well', shape: 'box', w: 46, h: 46, rest: 0.15, fric: 0.7, color: '#c98f4e', key: '3' },
  { id: 'plank', label: 'Plank', hint: 'Long beam for bridges', shape: 'box', w: 120, h: 16, rest: 0.1, fric: 0.6, color: '#e07a5f', key: '4' },
  { id: 'tri', label: 'Wedge', hint: 'Triangle ramp', shape: 'poly', r: 34, rest: 0.2, fric: 0.55, color: '#118ab2', key: '5' },
  { id: 'heavy', label: 'Wrecker', hint: 'Heavy iron ball — smashes things', shape: 'circle', r: 30, rest: 0.1, fric: 0.5, color: '#3d405b', density: 6, key: '6' },
  { id: 'balloon', label: 'Balloon', hint: 'Floats up, pops on spikes', shape: 'circle', r: 20, rest: 0.6, fric: 0.2, color: '#ef476f', float: true, key: '7' },
  { id: 'bomb', label: 'Bomb', hint: 'Click to detonate — boom', shape: 'circle', r: 18, rest: 0.3, fric: 0.4, color: '#22223b', key: '8' },
  { id: 'grab', label: 'Grab', hint: 'Drag & fling anything', shape: null, key: '0' },
  { id: 'eraser', label: 'Erase', hint: 'Click a body to remove it', shape: null, key: '9' },
];

export const PRESETS = [
  { id: 'tower', label: 'Tower', hint: 'Stack a wobbly tower' },
  { id: 'pyramid', label: 'Pyramid', hint: 'Classic pyramid' },
  { id: 'domino', label: 'Dominoes', hint: 'A run ready to topple' },
  { id: 'bridge', label: 'Bridge', hint: 'Planks over two pillars' },
  { id: 'avalanche', label: 'Avalanche', hint: 'Rain down 40 balls' },
  { id: 'pendulum', label: 'Wrecker', hint: 'Swinging iron ball' },
];

export const SHOT_NAMES = ['1-start.jpg', '2-play.jpg', '3-end.jpg', '4-chaos.jpg'];
