export const COMMUNITY_BLACK_BOXES = [
  {
    id: 'bb-mad-trickshot',
    title: "u/MadEngineer's 6-Part Chemical Trickshot",
    author: 'u/MadEngineer',
    challengeId: 'impossible_basket',
    metrics: { efficiency: 68, reliability: 100, creativity: 96, conservation: 68, total: 332 },
    parts: [
      { uid: 'p1', x: -4.8, y: 0, z: 0, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.4 }, infusionId: 'cryogel' },
      { uid: 'p2', x: -3.2, y: 0, z: 0, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.4 }, infusionId: null },
      { uid: 'p3', x: -1.6, y: 0, z: 0, partId: 'spring', dir: 1, param: { tension: 1.0 }, infusionId: null },
      { uid: 'p4', x: 1.6, y: 1.6, z: 0, partId: 'fan', dir: 1, param: { speed: 1.2 }, infusionId: 'aerogel' },
      { uid: 'p5', x: -2.4, y: 0, z: -1.6, partId: 'gear', dir: 1, param: { ratio: 1.4 }, infusionId: null },
      { uid: 'p6', x: -4.8, y: 0, z: 1.6, partId: 'switch', dir: 1, param: { power: 1.5 }, infusionId: null },
    ],
    wires: [{ fromUid: 'p6', toUid: 'p4' }],
    trajectory: [],
  },
  {
    id: 'bb-minimal-basket',
    title: "u/MinimalistSnoo's 3-Part Basket Sniper",
    author: 'u/MinimalistSnoo',
    challengeId: 'impossible_basket',
    metrics: { efficiency: 95, reliability: 100, creativity: 72, conservation: 95, total: 362 },
    parts: [
      { uid: 'm1', x: -4.8, y: 0, z: 0, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.4 }, infusionId: null },
      { uid: 'm2', x: -3.2, y: 0, z: 0, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.4 }, infusionId: null },
      { uid: 'm3', x: -1.6, y: 0, z: 0, partId: 'spring', dir: 1, param: { tension: 1.0 }, infusionId: null },
    ],
    wires: [],
    trajectory: [],
  },
  {
    id: 'bb-chem-cascade',
    title: "u/ChemAlchemist's 3-Switch Relay Chain",
    author: 'u/ChemAlchemist',
    challengeId: 'chemical_chaos',
    metrics: { efficiency: 78, reliability: 100, creativity: 94, conservation: 82, total: 354 },
    parts: [
      { uid: 'c1', x: -4.8, y: 0, z: -2.4, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.6 }, infusionId: 'cryogel' },
      { uid: 'c2', x: -3.2, y: 0, z: -2.4, partId: 'conveyor', dir: 1, param: { beltSpeed: 1.6 }, infusionId: null },
      { uid: 'c3', x: -1.6, y: 0, z: -2.4, partId: 'conveyor', dir: 2, param: { beltSpeed: 1.4 }, infusionId: null },
      { uid: 'c4', x: 1.6, y: 0, z: 0, partId: 'conveyor', dir: 2, param: { beltSpeed: 1.4 }, infusionId: null },
      { uid: 'c5', x: 1.6, y: 0, z: 2.4, partId: 'fan', dir: 1, param: { speed: 1.6 }, infusionId: 'aerogel' },
    ],
    wires: [],
    trajectory: [],
  },
];

export function createBlackBoxRecord({ title, author = 'u/You', challengeId, placedParts, wires, metrics, trajectory }) {
  return {
    id: 'bb-' + Date.now(),
    title,
    author,
    challengeId,
    createdAt: new Date().toISOString(),
    metrics,
    parts: placedParts.map((p) => ({
      uid: p.uid,
      x: Number(p.x.toFixed(2)),
      y: Number(p.y.toFixed(2)),
      z: Number(p.z.toFixed(2)),
      partId: p.partId,
      dir: p.dir,
      param: { ...p.param },
      infusionId: p.infusionId || null,
    })),
    wires: wires.map((w) => ({ fromUid: w.fromUid, toUid: w.toUid })),
    trajectory: trajectory.slice(0, 180),
  };
}

export function encodeBlackBoxCode(bb) {
  try {
    return btoa(unescape(encodeURIComponent(JSON.stringify(bb))));
  } catch {
    return JSON.stringify(bb);
  }
}

export function decodeBlackBoxCode(str) {
  const trimmed = str.trim();
  if (trimmed.startsWith('{')) {
    return JSON.parse(trimmed);
  }
  return JSON.parse(decodeURIComponent(escape(atob(trimmed))));
}
