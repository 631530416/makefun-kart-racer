// Lantern Lagoon Kart: names, colours, tracks and tuning in one place.
// Everything here is original: the lagoon, the racers and the items are ours.

export const GAME_TITLE = 'Lantern Lagoon Kart';
export const KART_COUNT = 8;
export const ROAD_HALF_WIDTH = 82;
export const SAMPLE_COUNT = 720;

export const RACERS = [
  { name: 'You', color: '#ffcf3f', trim: '#e4572e', helmet: '#fff3d6' },
  { name: 'Pip', color: '#ef476f', trim: '#8e1e46', helmet: '#ffe3ec' },
  { name: 'Miso', color: '#06d6a0', trim: '#04785c', helmet: '#dcfff2' },
  { name: 'Taro', color: '#7b61ff', trim: '#4630a8', helmet: '#e6e0ff' },
  { name: 'Juno', color: '#118ab2', trim: '#0a4d66', helmet: '#d8f4ff' },
  { name: 'Kiko', color: '#ff8fab', trim: '#c2436b', helmet: '#fff0f3' },
  { name: 'Bram', color: '#8ac926', trim: '#4c7312', helmet: '#f2ffd8' },
  { name: 'Sable', color: '#f4f1de', trim: '#3d405b', helmet: '#3d405b' },
];

export const PLAYER_COLORS = ['#ffcf3f', '#ef476f', '#06d6a0', '#118ab2', '#7b61ff', '#ff8fab'];

export const DIFFICULTIES = [
  { id: 'chill', label: 'Chill', aiSpeed: 0.9, aiItemRate: 0.6 },
  { id: 'pro', label: 'Pro', aiSpeed: 0.985, aiItemRate: 1 },
  { id: 'turbo', label: 'Turbo', aiSpeed: 1.045, aiItemRate: 1.35 },
];

export const ITEM_DEFS = {
  pepper: { label: 'Turbo Pepper', icon: '🌶', blurb: 'A fiery burst of speed' },
  bubble: { label: 'Seeker Bubble', icon: '🫧', blurb: 'Homes in on the kart ahead' },
  jelly: { label: 'Jelly Peel', icon: '🍮', blurb: 'Drop it behind you' },
  shield: { label: 'Bubble Shield', icon: '🛡', blurb: 'Blocks one hit' },
  comet: { label: 'Comet Lantern', icon: '☄', blurb: 'Briefly unstoppable' },
};

// Control points of each closed circuit, in world pixels. The spline through
// them is the racing surface; shortcutFrom/shortcutTo are lap fractions whose
// chord is a dirt cut across a hairpin, marked in the world with lanterns.
export const TRACKS = [
  {
    id: 'lagoon',
    name: 'Lantern Lagoon',
    tagline: 'Sunset water, wide sweepers, one sneaky dirt cut.',
    points: [
      [0, -980], [680, -920], [1180, -520], [980, -60], [1300, 420],
      [860, 880], [180, 760], [-240, 1080], [-880, 820], [-1200, 260],
      [-820, -180], [-1180, -640], [-620, -1010],
    ],
    shortcutFrom: 0.235,
    shortcutTo: 0.345,
    itemRows: [0.09, 0.31, 0.52, 0.74, 0.92],
    boostPads: [
      { at: 0.16, lateral: -34 }, { at: 0.29, lateral: 0, onShortcut: true },
      { at: 0.46, lateral: 36 }, { at: 0.64, lateral: -36 }, { at: 0.83, lateral: 30 },
    ],
    palette: {
      ground: '#0e7c86', groundDeep: '#0a5f6b', shore: '#f2d492', road: '#46536b',
      roadAlt: '#4c5a73', curbA: '#ff6b4a', curbB: '#fff3d6', line: '#ffe9a8',
      dirt: '#c98d54', decor: 'lantern', sky: '#ffd9a0',
    },
  },
  {
    id: 'ridge',
    name: 'Moonmelon Ridge',
    tagline: 'A tight night ridge. Drift early, drift often.',
    points: [
      [0, -900], [560, -760], [420, -300], [980, -180], [1120, 340],
      [620, 520], [760, 980], [60, 860], [-420, 1080], [-980, 720],
      [-760, 180], [-1220, -240], [-820, -720], [-360, -520],
    ],
    shortcutFrom: 0.545,
    shortcutTo: 0.645,
    itemRows: [0.07, 0.27, 0.47, 0.68, 0.88],
    boostPads: [
      { at: 0.13, lateral: 32 }, { at: 0.36, lateral: -32 },
      { at: 0.595, lateral: 0, onShortcut: true }, { at: 0.78, lateral: 34 },
      { at: 0.96, lateral: -28 },
    ],
    palette: {
      ground: '#2c2757', groundDeep: '#211d45', shore: '#8f86c9', road: '#3a3f5c',
      roadAlt: '#41476a', curbA: '#ffd166', curbB: '#6a4c93', line: '#cdb4ff',
      dirt: '#7a5c8f', decor: 'melon', sky: '#cdb4ff',
    },
  },
];

export const TUNING = {
  maxSpeed: 452,
  reverseSpeed: 150,
  acceleration: 340,
  brakeDeceleration: 560,
  drag: 0.55,
  steerRate: 2.75,
  driftSteerBonus: 1.45,
  offroadSpeedFactor: 0.52,
  dirtSpeedFactor: 0.8,
  boostSpeed: 640,
  driftChargeSeconds: [0.55, 1.15],
  driftBoostSeconds: [0.75, 1.35],
  spinSeconds: 1.05,
};

// Small deterministic RNG so screenshot staging and decor are reproducible.
export function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

export function formatRaceTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}
