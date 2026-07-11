const fromHexPack = (file) => new URL(
  `../../public/assets/third-party/kenney-hexagon-tiles/Tiles/${file}`,
  import.meta.url,
).href;

const fromBoardIcons = (file) => new URL(
  `../../public/assets/third-party/kenney-board-game-icons/PNG/Default (64px)/${file}`,
  import.meta.url,
).href;

const fromAdventureUi = (file) => new URL(
  `../../public/assets/third-party/kenney-ui-adventure/PNG/Default/${file}`,
  import.meta.url,
).href;

export const ASSET_URLS = Object.freeze({
  terrainWater: fromHexPack("tileWater_full.png"),
  terrainGrass: fromHexPack("tileGrass_full.png"),
  terrainAutumn: fromHexPack("tileAutumn_full.png"),
  terrainSand: fromHexPack("tileSand_full.png"),
  terrainStone: fromHexPack("tileStone_full.png"),
  terrainMagic: fromHexPack("tileMagic_full.png"),
  treeGreen: fromHexPack("treeGreen_high.png"),
  treeAutumn: fromHexPack("treeAutumn_mid.png"),
  cactus: fromHexPack("treeCactus_2.png"),
  rockStone: fromHexPack("rockStone_moss2.png"),
  magicBush: fromHexPack("bushMagic.png"),
  unitBlue: fromHexPack("alienBlue.png"),
  unitYellow: fromHexPack("alienYellow.png"),
  unitPink: fromHexPack("alienPink.png"),
  unitGreen: fromHexPack("alienGreen.png"),
  iconCrown: fromBoardIcons("crown_a.png"),
  iconTower: fromBoardIcons("structure_watchtower.png"),
  iconShield: fromBoardIcons("shield.png"),
  iconFlag: fromBoardIcons("flag_triangle.png"),
  selectionHex: fromAdventureUi("hexagon_grey_green.png"),
});

function loadImage(id, url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve([id, image]);
    image.onerror = () => reject(new Error(`Impossible de charger l'asset ${id}: ${url}`));
    image.src = url;
  });
}

export async function loadAssets(onProgress = () => {}) {
  const entries = Object.entries(ASSET_URLS);
  const assets = {};
  let loaded = 0;

  await Promise.all(entries.map(async ([id, url]) => {
    const [assetId, image] = await loadImage(id, url);
    assets[assetId] = image;
    loaded += 1;
    onProgress(loaded / entries.length, assetId);
  }));

  return Object.freeze(assets);
}
