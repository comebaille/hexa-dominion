import {
  FACTIONS,
  TERRAIN_TYPES,
  calculateIncome,
  getDefense,
  getNeighborKeys,
} from "../data/map.js";
import { estimateAttack } from "../systems/combat.js";

const OUTCOME_ICONS = {
  victory: new URL(
    "../../public/assets/third-party/kenney-board-game-icons/PNG/Default (64px)/crown_a.png",
    import.meta.url,
  ).href,
  defeat: new URL(
    "../../public/assets/third-party/kenney-board-game-icons/PNG/Default (64px)/skull.png",
    import.meta.url,
  ).href,
};

export class UI {
  constructor() {
    this.loadingScreen = document.querySelector("#loading-screen");
    this.loadingBar = document.querySelector("#loading-bar");
    this.loadingLabel = document.querySelector("#loading-label");
    this.startScreen = document.querySelector("#start-screen");
    this.gameApp = document.querySelector("#game-app");
    this.playButton = document.querySelector("#play-button");
    this.rulesButton = document.querySelector("#rules-button");
    this.creditsButton = document.querySelector("#credits-button");
    this.menuButton = document.querySelector("#menu-button");
    this.goldValue = document.querySelector("#gold-value");
    this.actionValue = document.querySelector("#action-value");
    this.territoryValue = document.querySelector("#territory-value");
    this.capitalProgress = document.querySelector("#capital-progress");
    this.turnBanner = document.querySelector("#turn-banner strong");
    this.phaseBanner = document.querySelector("#phase-banner");
    this.selectionKicker = document.querySelector("#selection-kicker");
    this.selectionName = document.querySelector("#selection-name");
    this.selectionMeta = document.querySelector("#selection-meta");
    this.selectionPower = document.querySelector("#selection-power");
    this.tacticalHint = document.querySelector("#tactical-hint p");
    this.hintDot = document.querySelector(".hint-dot");
    this.recruitButton = document.querySelector("#recruit-button");
    this.fortifyButton = document.querySelector("#fortify-button");
    this.endTurnButton = document.querySelector("#end-turn-button");
    this.endTurnDetail = document.querySelector("#end-turn-detail");
    this.turnLabel = document.querySelector("#turn-label");
    this.logMessage = document.querySelector("#log-message");
    this.toast = document.querySelector("#toast");
    this.tutorialDialog = document.querySelector("#tutorial-dialog");
    this.helpDialog = document.querySelector("#help-dialog");
    this.creditsDialog = document.querySelector("#credits-dialog");
    this.outcomeDialog = document.querySelector("#outcome-dialog");
    this.restartButton = document.querySelector("#restart-button");
    this.restartButtonHelp = document.querySelector("#restart-button-help");
    this.tutorialClose = document.querySelector("#tutorial-close");
    this.outcomeIcon = document.querySelector("#outcome-icon");
    this.outcomeKicker = document.querySelector("#outcome-kicker");
    this.outcomeTitle = document.querySelector("#outcome-title");
    this.outcomeCopy = document.querySelector("#outcome-copy");
    this.outcomeTurn = document.querySelector("#outcome-turn");
    this.outcomeTerritories = document.querySelector("#outcome-territories");
    this.outcomeBattles = document.querySelector("#outcome-battles");
    this.toastTimer = 0;
    this.lastOutcome = null;
  }

  bindHandlers(handlers) {
    this.playButton.addEventListener("click", handlers.play);
    this.recruitButton.addEventListener("click", handlers.recruit);
    this.fortifyButton.addEventListener("click", handlers.fortify);
    this.endTurnButton.addEventListener("click", handlers.endTurn);

    this.rulesButton.addEventListener("click", () => this.openTutorial(true));
    this.creditsButton.addEventListener("click", () => this._openDialog(this.creditsDialog));
    this.menuButton.addEventListener("click", () => this._openDialog(this.helpDialog));

    this.restartButton.addEventListener("click", () => {
      this.outcomeDialog.close();
      handlers.restart();
    });

    this.restartButtonHelp.addEventListener("click", () => {
      this.helpDialog.close();
      handlers.restart();
    });

    this.tutorialClose.addEventListener("click", () => {
      try {
        localStorage.setItem("hexa-dominion-tutorial", "seen");
      } catch {
        // Le tutoriel reste non bloquant si le stockage privé est indisponible.
      }
    });
  }

  setLoadingProgress(progress, assetId) {
    const percent = Math.round(progress * 100);
    this.loadingBar.style.width = `${percent}%`;
    this.loadingLabel.textContent = `Chargement des atlas… ${percent}%`;
    this.loadingLabel.dataset.asset = assetId;
  }

  showFatal(error) {
    this.loadingBar.style.width = "100%";
    this.loadingBar.style.background = "#ff756f";
    this.loadingLabel.textContent = `Chargement interrompu : ${error.message}`;
  }

  showStart() {
    this.loadingScreen.classList.add("is-hidden");
    this.startScreen.classList.remove("is-hidden");
  }

  showGame() {
    this.startScreen.classList.add("is-hidden");
    this.gameApp.classList.remove("is-hidden");
    this.gameApp.setAttribute("aria-hidden", "false");
  }

  openTutorial(force = false) {
    if (!force) {
      try {
        if (localStorage.getItem("hexa-dominion-tutorial") === "seen") return;
      } catch {
        // Le tutoriel peut tout de même être affiché.
      }
    }
    this._openDialog(this.tutorialDialog);
  }

  render(state, event = { type: "update" }) {
    const playerCells = state.cells.filter((cell) => cell.owner === "player");
    const defeatedRivals = ["amber", "violet"].filter(
      (factionId) => state.factions[factionId].eliminated,
    ).length;

    this.goldValue.textContent = String(state.factions.player.gold);
    this.actionValue.textContent = String(state.actions);
    this.territoryValue.textContent = String(playerCells.length);
    this.capitalProgress.textContent = `${defeatedRivals}/2`;
    this.turnBanner.textContent = String(state.turn);
    this.turnLabel.textContent = `TOUR ${state.turn}`;
    this.logMessage.textContent = state.log[0] ?? "L'archipel attend vos ordres.";
    this.endTurnDetail.textContent = `Revenu estimé +${calculateIncome(state, "player")}`;

    const selected = state.cells.find((cell) => cell.id === state.selectedId);
    this._renderSelection(state, selected);

    const playerTurn = state.phase === "player" && state.status === "playing";
    this.phaseBanner.classList.toggle("is-hidden", state.phase !== "ai");
    this.endTurnButton.disabled = !playerTurn;
    this.recruitButton.disabled = !(
      playerTurn
      && selected?.owner === "player"
      && state.actions > 0
      && state.factions.player.gold >= 3
      && selected.units < 9
    );
    this.fortifyButton.disabled = !(
      playerTurn
      && selected?.owner === "player"
      && state.actions > 0
      && state.factions.player.gold >= 3
      && !selected.fortified
    );

    if (event.message && this._shouldToast(event)) {
      this.showToast(event.message, event.tone ?? "neutral");
    }

    if (state.status !== "playing" && this.lastOutcome !== state.status) {
      this.lastOutcome = state.status;
      window.setTimeout(() => this.showOutcome(state), 520);
    }
  }

  _renderSelection(state, selected) {
    if (!selected) {
      this.selectionKicker.textContent = state.phase === "ai"
        ? "Tour des couronnes rivales"
        : "Aucun territoire sélectionné";
      this.selectionName.textContent = state.phase === "ai"
        ? "Observez leurs manœuvres"
        : "Choisissez une île bleue";
      this.selectionMeta.textContent = state.phase === "ai"
        ? "Votre prochain tour commencera après leurs deux ordres."
        : "Puis touchez une case voisine pour l'attaquer.";
      this.selectionPower.classList.add("is-hidden");
      this.tacticalHint.textContent = state.phase === "ai"
        ? "Les rivalités se résolvent automatiquement."
        : "Touchez un territoire bleu pour préparer un ordre.";
      this.hintDot.style.background = state.phase === "ai" ? "#ffc454" : "#55d7e8";
      return;
    }

    const faction = FACTIONS[selected.owner];
    const terrain = TERRAIN_TYPES[selected.terrain];
    const income = 1 + terrain.income;
    const commandCopy = terrain.command > 0 ? " · +1 ordre" : "";
    this.selectionKicker.textContent = `${faction.name} · ${terrain.shortName}`;
    this.selectionName.textContent = selected.name;
    this.selectionMeta.textContent = `Défense +${getDefense(selected)} · Revenu +${income}${commandCopy}`;
    this.selectionPower.classList.remove("is-hidden");
    this.selectionPower.querySelector("strong").textContent = String(selected.units);

    if (selected.owner !== "player") {
      this.tacticalHint.textContent = "Sélectionnez une île bleue avant de lancer l'assaut.";
      this.hintDot.style.background = faction.color;
      return;
    }

    if (state.actions < 1) {
      this.tacticalHint.textContent = "Aucun ordre restant : terminez le tour.";
      this.hintDot.style.background = "#ff756f";
      return;
    }

    if (selected.units < 2) {
      this.tacticalHint.textContent = "Recrutez : une unité doit toujours garder l'île.";
      this.hintDot.style.background = "#ffc454";
      return;
    }

    const byId = new Map(state.cells.map((cell) => [cell.id, cell]));
    const chances = getNeighborKeys(selected)
      .map((id) => byId.get(id))
      .filter((cell) => cell && cell.owner !== "player")
      .map((cell) => estimateAttack(selected, cell));
    const bestChance = chances.length > 0 ? Math.max(...chances) : 0;
    this.tacticalHint.textContent = bestChance > 0
      ? `Touchez une île voisine — meilleure chance ${bestChance} %.`
      : "Aucune frontière hostile autour de cette île.";
    this.hintDot.style.background = faction.color;
  }

  _shouldToast(event) {
    if (event.type === "toast" || event.type === "turnStart") return true;
    if (event.type === "battle" && event.factionId === "player") return true;
    return (event.type === "recruit" || event.type === "fortify")
      && event.factionId === "player";
  }

  showToast(message, tone = "neutral") {
    window.clearTimeout(this.toastTimer);
    this.toast.textContent = message;
    this.toast.dataset.tone = tone;
    this.toast.classList.add("is-visible");
    this.toastTimer = window.setTimeout(() => {
      this.toast.classList.remove("is-visible");
    }, 2200);
  }

  showOutcome(state) {
    const victory = state.status === "victory";
    const territories = state.cells.filter((cell) => cell.owner === "player").length;
    this.outcomeIcon.src = victory ? OUTCOME_ICONS.victory : OUTCOME_ICONS.defeat;
    this.outcomeKicker.textContent = victory ? "Les trois couronnes sont réunies" : "La bannière Azur s'est éteinte";
    this.outcomeTitle.textContent = victory ? "Domination totale" : "Capitale perdue";
    this.outcomeCopy.textContent = victory
      ? "L'archipel reconnaît votre règne. Chaque île porte désormais la lumière Azur."
      : "Les rivaux ont brisé votre ligne de défense. Une nouvelle stratégie peut encore changer l'histoire.";
    this.outcomeTurn.textContent = String(state.turn);
    this.outcomeTerritories.textContent = String(territories);
    this.outcomeBattles.textContent = String(state.stats.battles);
    this._openDialog(this.outcomeDialog);
  }

  resetOutcome() {
    this.lastOutcome = null;
  }

  _openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
  }
}
