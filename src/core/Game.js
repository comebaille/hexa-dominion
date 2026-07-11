import {
  FACTIONS,
  calculateCommandBonus,
  calculateIncome,
  cellKey,
  createInitialState,
  getFactionCells,
  getNeighborKeys,
} from "../data/map.js";
import { chooseAIAction } from "../systems/ai.js";
import { estimateAttack, resolveBattle } from "../systems/combat.js";
import { Random } from "../utils/random.js";

const wait = (duration) => new Promise((resolve) => window.setTimeout(resolve, duration));

export class Game {
  constructor(seed = Date.now()) {
    this.rng = new Random(seed);
    this.state = createInitialState(this.rng);
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.state, { type: "init" });
    return () => this.listeners.delete(listener);
  }

  getState() {
    return this.state;
  }

  getCell(id) {
    return this.state.cells.find((cell) => cell.id === id) ?? null;
  }

  getPlayerIncome() {
    return calculateIncome(this.state, "player");
  }

  getAttackChance(sourceId, targetId) {
    return estimateAttack(this.getCell(sourceId), this.getCell(targetId));
  }

  handleCellTap(id) {
    if (this.state.status !== "playing") return;
    if (this.state.phase !== "player") {
      this._notify("Les couronnes rivales jouent leur tour.", "neutral");
      return;
    }

    const target = this.getCell(id);
    if (!target) return;

    if (target.owner === "player") {
      this.state.selectedId = target.id;
      this._emit({ type: "selection", cellId: target.id });
      return;
    }

    const source = this.getCell(this.state.selectedId);
    if (!source || source.owner !== "player") {
      this._notify("Sélectionnez d'abord une île bleue.", "neutral");
      return;
    }

    if (!this._areNeighbors(source, target)) {
      this._notify("Cette île n'est pas voisine de votre position.", "neutral");
      return;
    }

    if (this.state.actions < 1) {
      this._notify("Plus aucun ordre disponible ce tour.", "bad");
      return;
    }

    if (source.units < 2) {
      this._notify("Il faut au moins 2 unités pour attaquer.", "bad");
      return;
    }

    this.state.actions -= 1;
    this.state.stats.battles += 1;
    const event = this._attack(source, target, "player");
    this.state.selectedId = event.victory ? target.id : source.id;
    this._emit(event);
  }

  recruit() {
    const cell = this.getCell(this.state.selectedId);
    if (!this._canUsePlayerAction(cell)) return false;
    if (this.state.factions.player.gold < 3) {
      this._notify("Il vous manque des éclats.", "bad");
      return false;
    }
    if (cell.units >= 9) {
      this._notify("Cette garnison est déjà au maximum.", "neutral");
      return false;
    }

    this.state.factions.player.gold -= 3;
    this.state.actions -= 1;
    cell.units = Math.min(9, cell.units + 2);
    const message = `Deux sentinelles rejoignent ${cell.name}.`;
    this._record(message);
    this._emit({ type: "recruit", cellId: cell.id, factionId: "player", message, tone: "good" });
    return true;
  }

  fortify() {
    const cell = this.getCell(this.state.selectedId);
    if (!this._canUsePlayerAction(cell)) return false;
    if (this.state.factions.player.gold < 3) {
      this._notify("Il vous manque des éclats.", "bad");
      return false;
    }
    if (cell.fortified) {
      this._notify("Une tour protège déjà cette île.", "neutral");
      return false;
    }

    this.state.factions.player.gold -= 3;
    this.state.actions -= 1;
    cell.fortified = true;
    const message = `${cell.name} gagne une tour de garde.`;
    this._record(message);
    this._emit({ type: "fortify", cellId: cell.id, factionId: "player", message, tone: "good" });
    return true;
  }

  async endTurn() {
    if (this.state.status !== "playing" || this.state.phase !== "player") return;

    this.state.phase = "ai";
    this.state.selectedId = null;
    this._record("Les couronnes rivales manœuvrent…");
    this._emit({ type: "phase", phase: "ai" });
    await wait(320);

    for (const factionId of ["amber", "violet"]) {
      if (this.state.factions[factionId].eliminated || this.state.status !== "playing") continue;

      for (let step = 0; step < 2; step += 1) {
        const action = chooseAIAction(this.state, factionId, this.rng);
        const event = this._performAIAction(factionId, action);
        if (event) this._emit(event);
        if (this.state.status !== "playing") break;
        await wait(390);
      }
    }

    if (this.state.status !== "playing") return;

    const playerIncome = this._collectIncome("player");
    for (const factionId of ["amber", "violet"]) {
      if (!this.state.factions[factionId].eliminated) this._collectIncome(factionId);
    }

    this.state.turn += 1;
    const bonus = calculateCommandBonus(this.state, "player");
    this.state.actions = 3 + bonus;
    this.state.phase = "player";
    const bonusCopy = bonus > 0 ? ` et +${bonus} ordre d'éther` : "";
    const message = `Tour ${this.state.turn} — +${playerIncome} éclats${bonusCopy}.`;
    this._record(message);
    this._emit({
      type: "turnStart",
      phase: "player",
      income: playerIncome,
      commandBonus: bonus,
      message,
      tone: "good",
    });
  }

  _canUsePlayerAction(cell) {
    if (this.state.status !== "playing" || this.state.phase !== "player") return false;
    if (!cell || cell.owner !== "player") {
      this._notify("Sélectionnez une île bleue.", "neutral");
      return false;
    }
    if (this.state.actions < 1) {
      this._notify("Plus aucun ordre disponible ce tour.", "bad");
      return false;
    }
    return true;
  }

  _areNeighbors(a, b) {
    return getNeighborKeys(a).includes(cellKey(b.q, b.r));
  }

  _attack(source, target, factionId) {
    const chance = estimateAttack(source, target);
    const result = resolveBattle(source, target, this.rng);
    let message;

    if (result.victory) {
      if (factionId === "player") {
        this.state.stats.victories += 1;
        this.state.stats.territoriesTaken += 1;
      }
      message = factionId === "player"
        ? `${target.name} rejoint la Couronne Azur.`
        : `${FACTIONS[factionId].shortName} s'empare de ${target.name}.`;
      const capitalMessage = this._handleCapitalCapture(target, factionId, result.previousOwner);
      if (capitalMessage) message = capitalMessage;
    } else {
      message = factionId === "player"
        ? `L'assaut sur ${target.name} est repoussé.`
        : `${target.name} résiste à la Couronne ${FACTIONS[factionId].shortName}.`;
    }

    this._record(message);
    return {
      type: "battle",
      sourceId: source.id,
      targetId: target.id,
      factionId,
      victory: result.victory,
      chance,
      message,
      tone: result.victory ? "good" : "bad",
      outcome: this.state.status,
    };
  }

  _handleCapitalCapture(target, attackerId, previousOwner) {
    const defeatedId = target.capitalFor;
    if (!defeatedId || defeatedId === attackerId) return null;
    if (this.state.factions[defeatedId]?.eliminated) return null;
    if (previousOwner !== defeatedId) return null;

    this.state.factions[defeatedId].eliminated = true;

    if (defeatedId === "player") {
      this.state.status = "defeat";
      this.state.phase = "complete";
      return "La capitale Azur est tombée. L'archipel est perdu.";
    }

    for (const cell of this.state.cells) {
      if (cell.owner !== defeatedId) continue;
      cell.owner = attackerId;
      cell.units = Math.max(1, Math.min(3, cell.units));
      cell.fortified = false;
    }

    const defeatedName = FACTIONS[defeatedId].shortName;
    const attackerName = FACTIONS[attackerId].shortName;
    const allRivalsDefeated = ["amber", "violet"].every(
      (factionId) => this.state.factions[factionId].eliminated,
    );

    if (allRivalsDefeated && !this.state.factions.player.eliminated) {
      this.state.status = "victory";
      this.state.phase = "complete";
      return "Les trois couronnes s'unissent sous votre bannière. Victoire !";
    }

    return `${attackerName} fait tomber la capitale ${defeatedName} !`;
  }

  _performAIAction(factionId, action) {
    const faction = this.state.factions[factionId];
    if (action.type === "attack") {
      const source = this.getCell(action.sourceId);
      const target = this.getCell(action.targetId);
      if (!source || !target || source.units < 2) return null;
      return this._attack(source, target, factionId);
    }

    if (action.type === "recruit" && faction.gold >= 3) {
      const target = this.getCell(action.targetId);
      if (!target || target.owner !== factionId) return null;
      faction.gold -= 3;
      target.units = Math.min(9, target.units + 2);
      const message = `${FACTIONS[factionId].shortName} recrute à ${target.name}.`;
      this._record(message);
      return { type: "recruit", cellId: target.id, factionId, message };
    }

    if (action.type === "fortify" && faction.gold >= 3) {
      const target = this.getCell(action.targetId);
      if (!target || target.owner !== factionId || target.fortified) return null;
      faction.gold -= 3;
      target.fortified = true;
      const message = `${FACTIONS[factionId].shortName} fortifie ${target.name}.`;
      this._record(message);
      return { type: "fortify", cellId: target.id, factionId, message };
    }

    return null;
  }

  _collectIncome(factionId) {
    const income = calculateIncome(this.state, factionId);
    this.state.factions[factionId].gold += income;
    return income;
  }

  _record(message) {
    this.state.log.unshift(message);
    this.state.log.length = Math.min(this.state.log.length, 8);
  }

  _notify(message, tone) {
    this._record(message);
    this._emit({ type: "toast", message, tone });
  }

  _emit(event) {
    for (const listener of this.listeners) listener(this.state, event);
  }
}
