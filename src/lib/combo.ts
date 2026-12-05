// Fábricas de etapas do combo.
import type { AbilityDef, AbilityStep, HeroLevelStats } from "@/types/dota";

let counter = 0;
const uid = () => `step-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/** Nível de skill máximo possível para o nível do herói (padrão do seletor). */
export function suggestedAbilityLevel(ability: AbilityDef, heroLevel: number): number {
  const L = Math.max(1, heroLevel);
  if (ability.maxLevel === 4) return Math.min(4, Math.max(1, Math.floor((L + 1) / 2)));
  if (ability.maxLevel === 3) return Math.min(3, Math.max(1, Math.floor(L / 6)));
  return ability.maxLevel;
}

export function createAbilityStep(ability: AbilityDef, abilityLevel: number): AbilityStep {
  return {
    id: uid(),
    abilityKey: ability.key,
    name: ability.name,
    icon: ability.img,
    abilityLevel,
    damageType: ability.damageType ?? "magical",
    damageByLevel: ability.damageByLevel,
    manaCostByLevel: ability.manaCostByLevel,
    castPoint: ability.castPoint,
    castBackswing: ability.castBackswing,
    damageDuration: ability.damageDuration,
    projectileSpeed: ability.projectileSpeed,
    overrides: {},
    params: {
      ...Object.fromEntries((ability.params ?? []).map((p) => [p.key, p.default])),
      ...(ability.charge ? { charge: ability.charge.default } : {}),
    },
  };
}

export function createBasicAttackStep(stats: HeroLevelStats): AbilityStep {
  return {
    id: uid(),
    abilityKey: "",
    name: "Ataque Básico",
    abilityLevel: 1,
    damageType: "physical",
    damageByLevel: [],
    manaCostByLevel: [],
    castPoint: stats.attackPoint,
    castBackswing: stats.attackBackswing,
    isBasicAttack: true,
    overrides: {},
    params: {},
  };
}

export const cloneStep = (step: AbilityStep): AbilityStep => ({
  ...step,
  id: uid(),
  overrides: { ...step.overrides },
  params: { ...step.params },
});
