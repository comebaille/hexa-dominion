import { getDefense, getNeighborKeys } from "../data/map.js";

function getFrontierCells(state, factionId) {
  const byId = new Map(state.cells.map((cell) => [cell.id, cell]));
  return state.cells.filter((cell) => (
    cell.owner === factionId
    && getNeighborKeys(cell).some((key) => byId.get(key)?.owner !== factionId)
  ));
}

export function chooseAIAction(state, factionId, rng) {
  const byId = new Map(state.cells.map((cell) => [cell.id, cell]));
  const frontier = getFrontierCells(state, factionId);
  const faction = state.factions[factionId];
  const attackCandidates = [];

  for (const source of frontier) {
    if (source.units < 2) continue;
    for (const neighborId of getNeighborKeys(source)) {
      const target = byId.get(neighborId);
      if (!target || target.owner === factionId) continue;

      let priority = target.owner === "neutral" ? 1.2 : 0;
      if (target.owner === "player") priority += 0.7;
      if (target.capitalFor) priority += 3.5;
      const score = (
        source.units - 1
        - target.units
        - getDefense(target)
        + priority
        + rng.next() * 1.4
      );
      attackCandidates.push({ type: "attack", sourceId: source.id, targetId: target.id, score });
    }
  }

  attackCandidates.sort((a, b) => b.score - a.score);
  const bestAttack = attackCandidates[0];

  if (bestAttack && (bestAttack.score >= -0.6 || rng.next() > 0.62)) {
    return bestAttack;
  }

  if (faction.gold >= 3 && frontier.length > 0) {
    const recruitTarget = [...frontier]
      .filter((cell) => cell.units < 9)
      .sort((a, b) => a.units - b.units || rng.next() - 0.5)[0];
    if (recruitTarget) return { type: "recruit", targetId: recruitTarget.id };
  }

  if (faction.gold >= 3 && frontier.length > 0) {
    const fortifyTarget = [...frontier]
      .filter((cell) => !cell.fortified)
      .sort((a, b) => Number(Boolean(b.capitalFor)) - Number(Boolean(a.capitalFor)))[0];
    if (fortifyTarget) return { type: "fortify", targetId: fortifyTarget.id };
  }

  if (bestAttack) return bestAttack;
  return { type: "pass" };
}
