import { Game } from "./core/Game.js";
import { Renderer } from "./render/Renderer.js";
import { UI } from "./ui/UI.js";
import { loadAssets } from "./utils/assets.js";

const ui = new UI();
let game = null;
let renderer = null;
let unsubscribe = null;

function vibrateFor(event) {
  if (!("vibrate" in navigator)) return;
  if (event.type === "selection") navigator.vibrate(12);
  if (event.type === "recruit" || event.type === "fortify") navigator.vibrate(24);
  if (event.type === "battle") navigator.vibrate(event.victory ? [25, 30, 35] : [45, 35, 45]);
}

function createGame() {
  unsubscribe?.();
  game = new Game(Date.now());
  ui.resetOutcome();

  unsubscribe = game.subscribe((state, event) => {
    renderer?.setState(state, event);
    ui.render(state, event);
    vibrateFor(event);
  });
}

async function boot() {
  try {
    const assets = await loadAssets((progress, assetId) => {
      ui.setLoadingProgress(progress, assetId);
    });

    const canvas = document.querySelector("#game-canvas");
    renderer = new Renderer(canvas, assets, (cellId) => game?.handleCellTap(cellId));
    createGame();

    ui.bindHandlers({
      play: () => {
        ui.showGame();
        requestAnimationFrame(() => {
          renderer.resize();
          ui.openTutorial(false);
        });
      },
      recruit: () => game?.recruit(),
      fortify: () => game?.fortify(),
      endTurn: () => game?.endTurn(),
      restart: () => {
        createGame();
        ui.showGame();
        requestAnimationFrame(() => renderer.resize());
      },
    });

    window.setTimeout(() => ui.showStart(), 260);
  } catch (error) {
    console.error(error);
    ui.showFatal(error);
  }
}

window.addEventListener("resize", () => renderer?.resize(), { passive: true });
window.addEventListener("orientationchange", () => {
  window.setTimeout(() => renderer?.resize(), 120);
});

boot();
