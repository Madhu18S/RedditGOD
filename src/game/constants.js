export const DIRS = [
  { name: 'N', dx: 0, dz: -1, yaw: Math.PI },
  { name: 'E', dx: 1, dz: 0, yaw: Math.PI / 2 },
  { name: 'S', dx: 0, dz: 1, yaw: 0 },
  { name: 'W', dx: -1, dz: 0, yaw: -Math.PI / 2 },
];

export const INVENTORY_CAPACITY = 8;

export const PARTS = {
  spring: {
    id: 'spring',
    name: 'Coil Spring',
    icon: '🌀',
    color: 0xf59e0b,
    shortDesc: 'Compresses & launches objects vertically/forward',
    apocDesc: 'Flings zombies & deflects hazards upward',
    rare: false,
    defaultParam: { tension: 1.2 },
    paramLabel: 'Tension',
    paramKey: 'tension',
    min: 0.6,
    max: 2.0,
    step: 0.2,
  },
  fan: {
    id: 'fan',
    name: 'Turbo Fan',
    icon: '💨',
    color: 0x34d399,
    shortDesc: 'Generates aerodynamic force stream along beam',
    apocDesc: 'Blows back hordes & lifts floating platforms',
    rare: false,
    defaultParam: { speed: 1.2 },
    paramLabel: 'Fan Speed',
    paramKey: 'speed',
    min: 0.6,
    max: 2.0,
    step: 0.2,
  },
  conveyor: {
    id: 'conveyor',
    name: 'Conveyor Belt',
    icon: '➡️',
    color: 0x38bdf8,
    shortDesc: 'Continuously transports rolling/sliding objects',
    apocDesc: 'Pushes enemies & drains flood debris',
    rare: false,
    defaultParam: { beltSpeed: 1.2 },
    paramLabel: 'Belt Speed',
    paramKey: 'beltSpeed',
    min: 0.6,
    max: 2.0,
    step: 0.2,
  },
  ramp: {
    id: 'ramp',
    name: 'Steel Ramp',
    icon: '📐',
    color: 0x94a3b8,
    shortDesc: 'Angled truss guide for elevation & trick shots',
    apocDesc: 'Elevates shelter & redirects falling meteors',
    rare: false,
    defaultParam: { angle: 1.0 },
    paramLabel: 'Slope Boost',
    paramKey: 'angle',
    min: 0.6,
    max: 1.6,
    step: 0.2,
  },
  magnet: {
    id: 'magnet',
    name: 'Pulse Magnet',
    icon: '🧲',
    color: 0xf43f5e,
    shortDesc: 'Attracts or repels metallic cores & crates',
    apocDesc: 'Pulls armored zombies or repels meteors',
    rare: true,
    defaultParam: { polarity: 1 }, // +1 Attract, -1 Repel
    paramLabel: 'Polarity (+Attract / -Repel)',
    paramKey: 'polarity',
    min: -1,
    max: 1,
    step: 2,
  },
  gear: {
    id: 'gear',
    name: 'Mech Gear',
    icon: '⚙️',
    color: 0xfbbf24,
    shortDesc: 'Rotates & transfers torque/momentum to objects',
    apocDesc: 'Grinds incoming threats & drives defense shafts',
    rare: true,
    defaultParam: { ratio: 1.2 },
    paramLabel: 'Gear Ratio',
    paramKey: 'ratio',
    min: 0.6,
    max: 2.0,
    step: 0.2,
  },
  switch: {
    id: 'switch',
    name: 'Relay Switch',
    icon: '🎚️',
    color: 0xc084fc,
    shortDesc: 'Physical lever that powers wired components',
    apocDesc: 'Triggers alarms, doors & electric shock traps',
    rare: true,
    defaultParam: { power: 1.0 },
    paramLabel: 'Relay Gain',
    paramKey: 'power',
    min: 1.0,
    max: 2.0,
    step: 0.5,
  },
};

export const CHEMICALS = {
  volt9: {
    id: 'volt9',
    name: 'Volt-9',
    icon: '⚡',
    color: 0xfacc15,
    hex: '#facc15',
    rare: false,
    desc: 'Produces electrical charge; powers doors & magnets',
  },
  cryogel: {
    id: 'cryogel',
    name: 'Cryogel',
    icon: '❄️',
    color: 0x22d3ee,
    hex: '#22d3ee',
    rare: false,
    desc: 'Rapidly cools surfaces into low-friction ice',
  },
  pyrofluid: {
    id: 'pyrofluid',
    name: 'Pyrofluid',
    icon: '🔥',
    color: 0xff5722,
    hex: '#ff5722',
    rare: false,
    desc: 'Intense heat burst; powers rockets & melts frost',
  },
  flexium: {
    id: 'flexium',
    name: 'Flexium',
    icon: '🟣',
    color: 0xc084fc,
    hex: '#c084fc',
    rare: false,
    desc: 'Creates high-elasticity bounce surfaces',
  },
  aerogel: {
    id: 'aerogel',
    name: 'Aerogel-X',
    icon: '🪶',
    color: 0x6ee7b7,
    hex: '#6ee7b7',
    rare: true,
    desc: 'Reduces object weight; pairs with fans for lift',
  },
  catalyst7: {
    id: 'catalyst7',
    name: 'Catalyst-7',
    icon: '🧬',
    color: 0xf472b6,
    hex: '#f472b6',
    rare: true,
    desc: 'Accelerates reactions & amplifies mechanism speed',
  },
};

export function getMixKey(c1, c2) {
  return [c1, c2].sort().join('+');
}

export function resolveMixture(c1, c2) {
  const key = getMixKey(c1, c2);
  const presets = {
    'aerogel+fan': { name: 'Lift Cushion', icon: '🎈', color: 0x6ee7b7, desc: 'Ultra-light floating airflow' },
    'cryogel+volt9': { name: 'Superconductor', icon: '⚡', color: 0x38bdf8, desc: 'Zero-loss electromagnetic surge' },
    'pyrofluid+volt9': { name: 'Plasma Arc', icon: '🌩️', color: 0xfb923c, desc: 'Heated electric propulsion' },
    'flexium+pyrofluid': { name: 'Vulcan Rubber', icon: '☄️', color: 0xf97316, desc: 'Hot high-bounce kinetic burst' },
    'aerogel+flexium': { name: 'Feather Bounce', icon: '🫧', color: 0xa78bfa, desc: 'Low-gravity elastic launch' },
    'catalyst7+pyrofluid': { name: 'Thermal Surge', icon: '💥', color: 0xef4444, desc: '2x explosive rocket thrust' },
    'catalyst7+volt9': { name: 'Overclock Charge', icon: '🔋', color: 0xeab308, desc: 'Doubles wired mechanism power' },
    'aerogel+cryogel': { name: 'Cryo-Cloud', icon: '🌫️', color: 0x67e8f9, desc: 'Levitation + ice slick surface' },
    'cryogel+flexium': { name: 'Glacier Elastic', icon: '🧊', color: 0x818cf8, desc: 'Frictionless bounce pad' },
    'catalyst7+flexium': { name: 'Hyper-Coil', icon: '🌀', color: 0xe879f9, desc: '1.8x elastic restitution' },
  };
  if (presets[key]) return { id: key, ...presets[key], parts: [c1, c2] };
  const a = CHEMICALS[c1];
  const b = CHEMICALS[c2];
  return {
    id: key,
    name: `${a.name.split('-')[0]}-${b.name.split('-')[0]} Compound`,
    icon: a.icon,
    color: a.color,
    desc: `Combines ${a.name} + ${b.name} effects`,
    parts: [c1, c2],
  };
}

export const CHALLENGES = [
  {
    id: 'impossible_basket',
    title: 'Challenge 01 — The Impossible Basket',
    parComponents: 8,
    desc: 'Launch the dynamic steel sphere over the barrier into the elevated Basket using ≤ 8 components.',
    hint: 'Try Ramp → Coil Spring (or Flexium-Spring) → Turbo Fan → elevated Basket!',
    start: { x: -4.8, y: 2.2, z: 0 },
    goalType: 'basket',
    goalPos: { x: 4.8, y: 2.6, z: 0 },
    barrier: { x: 0.4, y: 1.2, z: 0, w: 0.6, h: 2.4, d: 4.0 },
  },
  {
    id: 'chemical_chaos',
    title: 'Challenge 02 — Chemical Chaos',
    parComponents: 9,
    desc: 'Activate all 3 physical Relay Switches in one run using at least 1 chemical attachment!',
    hint: 'Attach Pyrofluid/Flexium/Aerogel-X to boost range, or wire switches to fans & magnets!',
    start: { x: -5.0, y: 1.8, z: -2.4 },
    goalType: 'switches',
    requireChemical: true,
    switches: [
      { x: -1.6, y: 0.45, z: -2.4 },
      { x: 1.6, y: 0.45, z: 0 },
      { x: 4.5, y: 0.45, z: 2.4 },
    ],
  },
  {
    id: 'great_escape',
    title: 'Challenge 03 — The Great Escape',
    parComponents: 10,
    desc: 'Trigger the Vault Relay Switch & deliver the Power Core through the massive Vault Door (≤ 10 components).',
    hint: 'Route the ball into the green Vault Switch (or wire a Relay Switch to the Vault Door) to slide it open!',
    start: { x: -5.0, y: 2.0, z: 0 },
    goalType: 'vault',
    vaultSwitch: { x: 0, y: 0.45, z: -2.6 },
    vaultDoor: { x: 3.4, y: 1.5, z: 0 },
    goalPos: { x: 5.2, y: 0.6, z: 0 },
  },
];

export const APOCALYPSE_EVENTS = [
  {
    id: 'zombie_invasion',
    name: 'Zombie Invasion',
    icon: '🧟',
    banner: 'Zombie Horde incoming — Springs, Fans, Gears & Pyro traps hold the perimeter!',
    color: 0x22c55e,
  },
  {
    id: 'great_flood',
    name: 'The Great Flood',
    icon: '🌊',
    banner: 'Rising Floodwaters — Use Aerogel-X + Fans for lift & Conveyors to pump debris!',
    color: 0x0ea5e9,
  },
  {
    id: 'the_freeze',
    name: 'The Freeze',
    icon: '🥶',
    banner: 'Sub-zero Blizzard freezes unheated traps — Power heaters with Pyrofluid & Volt-9!',
    color: 0x67e8f9,
  },
  {
    id: 'meteor_storm',
    name: 'Meteor Storm',
    icon: '☄️',
    banner: 'Physics Meteors falling! Use Repel Magnets, Ramps & Switch Shields to deflect impacts!',
    color: 0xf97316,
  },
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
