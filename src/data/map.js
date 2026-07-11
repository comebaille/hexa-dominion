export const MAP_RADIUS = 2;

export const DIRECTIONS = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export const FACTIONS = Object.freeze({
  player: {
    id: "player",
    name: "Couronne Azur",
    shortName: "Azur",
    color: "#55d7e8",
    glow: "rgba(85, 215, 232, 0.48)",
    unitAsset: "unitBlue",
  },
  amber: {
    id: "amber",
    name: "Couronne Ambre",
    shortName: "Ambre",
    color: "#ffc454",
    glow: "rgba(255, 196, 84, 0.48)",
    unitAsset: "unitYellow",
  },
  violet: {
    id: "violet",
    name: "Couronne Améthyste",
    shortName: "Améthyste",
    color: "#e58cf4",
    glow: "rgba(229, 140, 244, 0.48)",
    unitAsset: "unitPink",
  },
  neutral: {
    id: "neutral",
    name: "Gardiens libres",
    shortName: "Libre",
    color: "#b8d195",
    glow: "rgba(184, 209, 149, 0.34)",
    unitAsset: "unitGreen",
  },
});

export const TERRAIN_TYPES = Object.freeze({
  grass: {
    id: "grass",
    name: "Plaine solaire",
    shortName: "Plaine",
    asset: "terrainGrass",
    decorAsset: "treeGreen",
    income: 1,
    defense: 0,
    command: 0,
  },
  autumn: {
    id: "autumn",
    name: "Bosquet d'ambre",
    shortName: "Bosquet",
    asset: "terrainAutumn",
    decorAsset: "treeAutumn",
    income: 0,
    defense: 1,
    command: 0,
  },
  sand: {
    id: "sand",
    name: "Dunes dorées",
    shortName: "Dunes",
    asset: "terrainSand",
    decorAsset: "cactus",
    income: 1,
    defense: 0,
    command: 0,
  },
  stone: {
    id: "stone",
    name: "Ruines de basalte",
    shortName: "Ruines",
    asset: "terrainStone",
    decorAsset: "rockStone",
    income: 0,
    defense: 2,
    command: 0,
  },
  magic: {
    id: "magic",
    name: "Faille d'éther",
    shortName: "Éther",
    asset: "terrainMagic",
    decorAsset: "magicBush",
    income: 0,
    defense: 0,
    command: 1,
  },
});

const TERRAIN_ROTATION = [
  "stone", "autumn", "grass",
  "sand", "grass", "magic", "autumn",
  "stone", "grass", "magic", "grass", "sand",
  "autumn", "grass", "stone", "sand",
  "grass", "autumn", "magic",
];

const ISLAND_NAMES = [
  "Bastion du Zénith", "Aubeclaire", "Veille-Corail",
  "Rive des Brumes", "Observatoire Lumen", "Crique d'Or", "Pointe Astrale",
  "Marches d'Ivoire", "Cœur de l'Archipel", "Nœud Céleste", "Jardin d'Écume", "Falaises Saphir",
  "Baie des Lucioles", "Passage du Levant", "Couronne Sylvestre", "Dunes de Verre",
  "Havre Azur", "Pont des Astres", "Sanctuaire Améthyste",
];

const STARTS = Object.freeze({
  "-2,2": { owner: "player", units: 5, capitalFor: "player", terrain: "grass" },
  "-1,1": { owner: "player", units: 3, terrain: "autumn" },
  "2,-2": { owner: "amber", units: 5, capitalFor: "amber", terrain: "sand" },
  "1,-1": { owner: "amber", units: 3, terrain: "grass" },
  "0,2": { owner: "violet", units: 5, capitalFor: "violet", terrain: "magic" },
  "1,1": { owner: "violet", units: 3, terrain: "stone" },
});

export function cellKey(q, r) {
  return `${q},${r}`;
}

export function axialDistance(a, b) {
  return (
    Math.abs(a.q - b.q)
    + Math.abs(a.q + a.r - b.q - b.r)
    + Math.abs(a.r - b.r)
  ) / 2;
}

export function getNeighborKeys(cell) {
  return DIRECTIONS.map(([dq, dr]) => cellKey(cell.q + dq, cell.r + dr));
}

export function getDefense(cell) {
  const terrain = TERRAIN_TYPES[cell.terrain];
  return terrain.defense + (cell.fortified ? 1 : 0) + (cell.capitalFor ? 1 : 0);
}

export function getFactionCells(state, factionId) {
  return state.cells.filter((cell) => cell.owner === factionId);
}

export function calculateIncome(state, factionId) {
  return getFactionCells(state, factionId).reduce(
    (total, cell) => total + 1 + TERRAIN_TYPES[cell.terrain].income,
    0,
  );
}

export function calculateCommandBonus(state, factionId) {
  return Math.min(
    2,
    getFactionCells(state, factionId).reduce(
      (total, cell) => total + TERRAIN_TYPES[cell.terrain].command,
      0,
    ),
  );
}

function createCoordinates() {
  const coordinates = [];
  for (let q = -MAP_RADIUS; q <= MAP_RADIUS; q += 1) {
    const rMin = Math.max(-MAP_RADIUS, -q - MAP_RADIUS);
    const rMax = Math.min(MAP_RADIUS, -q + MAP_RADIUS);
    for (let r = rMin; r <= rMax; r += 1) {
      coordinates.push({ q, r });
    }
  }
  return coordinates.sort((a, b) => a.r - b.r || a.q - b.q);
}

export function createInitialState(rng) {
  const cells = createCoordinates().map(({ q, r }, index) => {
    const key = cellKey(q, r);
    const start = STARTS[key];
    const terrain = start?.terrain ?? TERRAIN_ROTATION[index];

    return {
      id: key,
      key,
      q,
      r,
      name: ISLAND_NAMES[index],
      terrain,
      owner: start?.owner ?? "neutral",
      units: start?.units ?? rng.int(1, 3),
      capitalFor: start?.capitalFor ?? null,
      fortified: false,
    };
  });

  return {
    seed: rng.state,
    turn: 1,
    phase: "player",
    status: "playing",
    actions: 3,
    selectedId: null,
    cells,
    factions: {
      player: { gold: 8, eliminated: false },
      amber: { gold: 7, eliminated: false },
      violet: { gold: 7, eliminated: false },
    },
    stats: {
      battles: 0,
      victories: 0,
      territoriesTaken: 0,
    },
    log: ["Votre bannière flotte sur l'archipel."],
  };
}
