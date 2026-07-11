import { getDefense } from "../data/map.js";

export function estimateAttack(source, target) {
  if (!source || !target || source.units < 2) return 0;

  const attackers = source.units - 1;
  const defense = target.units + getDefense(target);
  let victories = 0;
  let outcomes = 0;

  for (let attackRoll = 0; attackRoll <= 2; attackRoll += 1) {
    for (let defenseRoll = 0; defenseRoll <= 1; defenseRoll += 1) {
      outcomes += 1;
      if (attackers + attackRoll > defense + defenseRoll) victories += 1;
    }
  }

  const exact = Math.round((victories / outcomes) * 100);
  return Math.max(8, Math.min(92, exact));
}

export function resolveBattle(source, target, rng) {
  const previousOwner = target.owner;
  const committed = source.units - 1;
  const attackRoll = rng.int(0, 2);
  const defenseRoll = rng.int(0, 1);
  const attackPower = committed + attackRoll;
  const defensePower = target.units + getDefense(target) + defenseRoll;
  const victory = attackPower > defensePower;

  source.units = 1;

  if (victory) {
    target.owner = source.owner;
    target.units = Math.max(1, Math.min(7, attackPower - defensePower + 1));
    target.fortified = false;
  } else {
    const attrition = Math.max(0, Math.floor(committed / 3));
    target.units = Math.max(1, target.units - attrition);
  }

  return {
    victory,
    previousOwner,
    committed,
    attackPower,
    defensePower,
    attackRoll,
    defenseRoll,
  };
}
