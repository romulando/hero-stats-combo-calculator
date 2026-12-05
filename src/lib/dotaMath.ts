// Funções puras com todas as fórmulas do app (atributos por nível, BAT/AS, armadura e combo).
import type {
  AbilityDef,
  AbilityStep,
  ComboResult,
  ComboStepResult,
  DamageType,
  Hero,
  HeroLevelStats,
  TargetSettings,
} from "@/types/dota";
import lqConstants from "@/data/liquipedia/constants.json";

/**
 * Conversões de atributo do patch atual, vindas da Liquipedia ({{G|bonus health}} etc.).
 * Começam com a reserva do repositório (src/data/liquipedia/constants.json) e são atualizadas com os valores ao vivo
 * do payload por applyDotaConstants() (chamado em useDotaData). Os números após `??` são a última reserva.
 */
const LIQUIPEDIA = lqConstants.constants as Partial<Record<string, number>>;
export const DOTA_CONSTANTS = {
  HP_PER_STR: LIQUIPEDIA.HP_PER_STR ?? 20,
  HP_REGEN_PER_STR: LIQUIPEDIA.HP_REGEN_PER_STR ?? 0.1,
  MANA_PER_INT: LIQUIPEDIA.MANA_PER_INT ?? 12,
  MANA_REGEN_PER_INT: LIQUIPEDIA.MANA_REGEN_PER_INT ?? 0.05,
  ARMOR_PER_AGI: LIQUIPEDIA.ARMOR_PER_AGI ?? 1 / 6,
  ATTACK_SPEED_PER_AGI: LIQUIPEDIA.ATTACK_SPEED_PER_AGI ?? 1,
  /** Dano por ponto do atributo primário (STR/AGI/INT). */
  DAMAGE_PER_PRIMARY: LIQUIPEDIA.DAMAGE_PER_PRIMARY ?? 1,
  /** Multiplicador de dano de heróis Universais sobre (STR + AGI + INT). */
  UNIVERSAL_DAMAGE_MULTIPLIER: LIQUIPEDIA.UNIVERSAL_DAMAGE_MULTIPLIER ?? 0.45,
  DEFAULT_BASE_ATTACK_SPEED: 100,
  MIN_ATTACK_SPEED: 20,
  MAX_ATTACK_SPEED: 700,
  MAX_LEVEL: 30,
};

/** Campos que a Liquipedia pode atualizar (os demais são limites fixos do app). */
const LIVE_CONSTANT_KEYS = [
  "HP_PER_STR",
  "HP_REGEN_PER_STR",
  "MANA_PER_INT",
  "MANA_REGEN_PER_INT",
  "ARMOR_PER_AGI",
  "ATTACK_SPEED_PER_AGI",
  "DAMAGE_PER_PRIMARY",
  "UNIVERSAL_DAMAGE_MULTIPLIER",
] as const;

/** Aplica as constantes recebidas no payload (Liquipedia ao vivo). Valores ausentes ou inválidos são ignorados. */
export function applyDotaConstants(constants: Partial<Record<string, number>> | undefined) {
  for (const key of LIVE_CONSTANT_KEYS) {
    const v = constants?.[key];
    if (typeof v === "number" && Number.isFinite(v)) DOTA_CONSTANTS[key] = v;
  }
}

export const DEFAULT_TARGET: TargetSettings = { magicResist: 0.25, armor: 0, distance: 600 };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Multiplicador de nível dos atributos: o ganho só entra a partir do nível 2. */
export const levelMultiplier = (level: number) => Math.max(0, level - 1);

/** Níveis em que o +2 em todos os atributos entra sozinho (o 18 vai para a ultimate). */
const ATTRIBUTE_BONUS_LEVELS = [15, 16, 17, 19, 20, 21, 22];
const ATTRIBUTE_BONUS_PER_LEVEL = 2;

/**
 * Bônus acumulado do "Attribute Bonus" numa build normal (pontos nas habilidades primeiro).
 * Invoker fica de fora: com Quas/Wex/Exort os níveis são outros e não temos o dado.
 */
export function attributeBonusAtLevel(hero: Hero, level: number) {
  if (hero.shortName === "invoker") return 0;
  return ATTRIBUTE_BONUS_PER_LEVEL * ATTRIBUTE_BONUS_LEVELS.filter((l) => l <= level).length;
}

/**
 * Atributos no nível L.
 * STR(L) = base_str + str_gain × max(0, L − 1) + attributeBonusAtLevel(L)  (idem AGI / INT)
 * Retorna o valor com decimal; para HP, mana e exibição use wholeAttribute().
 */
export function attributesAtLevel(hero: Hero, level: number) {
  const m = levelMultiplier(level);
  const bonus = attributeBonusAtLevel(hero, level);
  return {
    str: hero.base_str + hero.str_gain * m + bonus,
    agi: hero.base_agi + hero.agi_gain * m + bonus,
    int: hero.base_int + hero.int_gain * m + bonus,
  };
}

/**
 * Parte inteira do atributo: é o que o jogo mostra e o que conta para HP (SF Lv 2: 21,7 STR → 21 → 620 HP).
 * Armadura e attack speed usam o valor com decimal (SF: 1,24s no Lv 2).
 * A folga evita que um total exato caia um ponto por erro de ponto flutuante (45,9999… → 46).
 */
export const wholeAttribute = (value: number) => Math.floor(value + 1e-6);

/** Dano de ataque somado pelo atributo primário. */
export function primaryAttributeDamage(hero: Hero, attrs: { str: number; agi: number; int: number }) {
  switch (hero.primary_attr) {
    case "str":
      return DOTA_CONSTANTS.DAMAGE_PER_PRIMARY * attrs.str;
    case "agi":
      return DOTA_CONSTANTS.DAMAGE_PER_PRIMARY * attrs.agi;
    case "int":
      return DOTA_CONSTANTS.DAMAGE_PER_PRIMARY * attrs.int;
    case "all":
      return DOTA_CONSTANTS.UNIVERSAL_DAMAGE_MULTIPLIER * (attrs.str + attrs.agi + attrs.int);
  }
}

/**
 * Multiplicador de dano físico pela armadura.
 * Mult = 1 − (0.06 × Armadura) / (1 + 0.06 × |Armadura|)
 */
export function armorMultiplier(armor: number) {
  return 1 - (0.06 * armor) / (1 + 0.06 * Math.abs(armor));
}

/** AttackTime = BAT / (AS / 100) */
export const attackTimeFor = (bat: number, attackSpeed: number) => bat / (attackSpeed / 100);

/**
 * Status completos do herói no nível L (0..30).
 * - Nível 0: valores crus do dataset (sem bônus de atributos nem ganhos de nível).
 * - Nível 1..30: fórmulas da seção 3 da especificação.
 */
export function computeHeroStats(hero: Hero, level: number, bonusAttackSpeed = 0, bonusDamage = 0): HeroLevelStats {
  const L = clamp(Math.round(level), 0, DOTA_CONSTANTS.MAX_LEVEL);
  const attrs = attributesAtLevel(hero, L);
  const raw = L === 0;
  const C = DOTA_CONSTANTS;

  const hp = hero.base_health + (raw ? 0 : C.HP_PER_STR * wholeAttribute(attrs.str));
  const hpRegen = hero.base_health_regen + (raw ? 0 : C.HP_REGEN_PER_STR * attrs.str);
  const mana = hero.base_mana + (raw ? 0 : C.MANA_PER_INT * wholeAttribute(attrs.int));
  const manaRegen = hero.base_mana_regen + (raw ? 0 : C.MANA_REGEN_PER_INT * attrs.int);
  const armor = hero.base_armor + (raw ? 0 : C.ARMOR_PER_AGI * attrs.agi);

  const attackBonusFromAttr = raw ? 0 : primaryAttributeDamage(hero, attrs);
  // bonusDamage: dano extra fora dos atributos (ex.: almas do SF); não vale no Lv 0 (valores crus).
  const extraDamage = raw ? 0 : bonusDamage;
  const attackMin = hero.base_attack_min + attackBonusFromAttr + extraDamage;
  const attackMax = hero.base_attack_max + attackBonusFromAttr + extraDamage;

  const baseAS = hero.base_attack_speed || C.DEFAULT_BASE_ATTACK_SPEED;
  const attackSpeed = clamp(
    baseAS + (raw ? 0 : C.ATTACK_SPEED_PER_AGI * attrs.agi) + bonusAttackSpeed,
    C.MIN_ATTACK_SPEED,
    C.MAX_ATTACK_SPEED,
  );
  const bat = hero.attack_rate;
  const attackTime = attackTimeFor(bat, attackSpeed);

  return {
    level: L,
    ...attrs,
    hp,
    hpRegen,
    mana,
    manaRegen,
    armor,
    physicalReduction: 1 - armorMultiplier(armor),
    attackMin,
    attackMax,
    attackAvg: (attackMin + attackMax) / 2,
    attackBonusFromAttr,
    bat,
    attackSpeed,
    attackTime,
    attacksPerSecond: 1 / attackTime,
    attackPoint: hero.attack_point / (attackSpeed / 100),
    // Backswing do ataque (Liquipedia), escalado pela AS como o attack point; sem dado, usa o resto do ciclo.
    attackBackswing:
      hero.attack_backswing !== undefined
        ? hero.attack_backswing / (attackSpeed / 100)
        : Math.max(0, attackTime - hero.attack_point / (attackSpeed / 100)),
    attackBackswingEstimated: hero.attack_backswing === undefined,
    moveSpeed: hero.move_speed,
  };
}

/** Tabela de progressão completa (Lv 0 a 30). */
export function computeProgression(hero: Hero): HeroLevelStats[] {
  return Array.from({ length: DOTA_CONSTANTS.MAX_LEVEL + 1 }, (_, L) => computeHeroStats(hero, L));
}

/** Valor por nível de uma lista (usa o último disponível se faltar). */
export function valueAtLevel(values: number[] | undefined, level: number): number {
  if (!values || values.length === 0) return 0;
  return values[clamp(level - 1, 0, values.length - 1)] ?? 0;
}

/** Nível mínimo do herói para ter a habilidade no nível informado. */
export function requiredHeroLevel(ability: AbilityDef, abilityLevel: number): number | null {
  if (ability.maxLevel === 4) return abilityLevel * 2 - 1; // 1, 3, 5, 7
  if (ability.maxLevel === 3) return abilityLevel * 6; // ultimate: 6, 12, 18
  return null;
}

/** Combina resistência base com reduções (multiplicativo, como no jogo). */
export function combineMagicResist(base: number, reductions: number[]) {
  return 1 - reductions.reduce((acc, r) => acc * (1 + r), 1 - base);
}

export interface SimulateOptions {
  hero: Hero;
  stats: HeroLevelStats;
  abilities: Map<string, AbilityDef>;
  cancelBackswing: boolean;
  target: TargetSettings;
}

interface TimingInfo {
  castPoint: number;
  backswing: number;
  channel: number;
  actionTime: number;
  backswingCut: boolean;
}

/** Tempo que cada etapa ocupa antes da próxima ação começar (seção 4.3). */
function stepTiming(
  step: AbilityStep,
  next: AbilityStep | undefined,
  ability: AbilityDef | undefined,
  channel: number,
  chargeTime: number,
  stats: HeroLevelStats,
  cancelBackswing: boolean,
): TimingInfo {
  if (step.isBasicAttack) {
    const castPoint = stats.attackPoint;
    const backswing = stats.attackBackswing;
    const fullAnimation = castPoint + backswing;
    // Último golpe: só precisa do attack point para o dano sair.
    if (!next) return { castPoint, backswing, channel: 0, actionTime: castPoint, backswingCut: true };
    // Ataques seguidos são limitados pelo AttackTime (BAT / AS), cortar backswing não acelera.
    if (next.isBasicAttack) return { castPoint, backswing, channel: 0, actionTime: stats.attackTime, backswingCut: false };
    // Ataque → magia: dá para cancelar a pós-animação; sem cortar, espera a animação inteira (point + backswing).
    return cancelBackswing
      ? { castPoint, backswing, channel: 0, actionTime: castPoint, backswingCut: true }
      : { castPoint, backswing, channel: 0, actionTime: fullAnimation, backswingCut: false };
  }

  // Tempos atuais da habilidade (dados atualizados valem também para combos já salvos).
  const castPoint = step.overrides.castPoint ?? ability?.castPoint ?? step.castPoint;
  const backswing = step.overrides.castBackswing ?? ability?.castBackswing ?? step.castBackswing;
  // Carga (preparo) acontece antes do cast point de soltar a magia.
  const actionTime = chargeTime + castPoint + channel + (cancelBackswing ? 0 : backswing);
  return { castPoint, backswing, channel, actionTime, backswingCut: cancelBackswing && backswing > 0 };
}

/** Dano bruto da etapa + duração efetiva + explicação. */
function stepDamage(
  step: AbilityStep,
  ability: AbilityDef | undefined,
  opts: SimulateOptions,
  params: Record<string, number>,
) {
  if (step.isBasicAttack) {
    return {
      damage: step.overrides.damage ?? opts.stats.attackAvg,
      detail: `Dano médio de ataque (${opts.stats.attackMin.toFixed(0)}–${opts.stats.attackMax.toFixed(0)})`,
      damageDuration: 0,
    };
  }
  const duration = step.overrides.damageDuration ?? step.damageDuration ?? 0;
  if (step.overrides.damage !== undefined) {
    return { damage: step.overrides.damage, detail: "Dano ajustado manualmente", damageDuration: duration };
  }
  if (ability?.compute) {
    const res = ability.compute({
      abilityLevel: step.abilityLevel,
      stats: opts.stats,
      hero: opts.hero,
      params,
      attr: (key, level = step.abilityLevel) => valueAtLevel(ability.attribs[key], level),
      lq: (trait, level = step.abilityLevel) => valueAtLevel(ability.lqTraits?.[trait], level),
    });
    return {
      damage: res.damage,
      detail: res.detail,
      damageDuration: step.overrides.damageDuration ?? res.damageDuration ?? duration,
      disable: res.disable,
    };
  }
  const base = valueAtLevel(step.damageByLevel, step.abilityLevel);
  const souls = opts.stats.souls ?? 0;
  if (ability?.damagePerSoul && souls > 0) {
    return {
      damage: base + souls * ability.damagePerSoul,
      detail: `${base} + ${souls} almas × ${ability.damagePerSoul}`,
      damageDuration: duration,
    };
  }
  return { damage: base, detail: undefined, damageDuration: duration };
}

/** Valor de carga da etapa (tempo de preparo ou distância), limitado à faixa da habilidade. */
export function chargeValue(step: AbilityStep, ability: AbilityDef | undefined): number {
  if (!ability?.charge) return 0;
  const c = ability.charge;
  return clamp(step.params.charge ?? c.default, c.min, c.max);
}

/** Simula o combo completo: dano por tipagem, mana, tempos e timeline. */
export function simulateCombo(steps: AbilityStep[], opts: SimulateOptions): ComboResult {
  const { stats, abilities, target, hero } = opts;
  const raw: Record<DamageType, number> = { magical: 0, physical: 0, pure: 0 };
  const effective: Record<DamageType, number> = { magical: 0, physical: 0, pure: 0 };
  const armorMult = armorMultiplier(target.armor);
  const results: ComboStepResult[] = [];
  const lastCast = new Map<string, number>();
  const stackHits = new Map<string, number[]>();
  const debuffs: { from: number; to: number; reduction: number }[] = [];
  const disableTotals: Record<string, number> = {};

  let t = 0;
  let tNoCancel = 0;
  let manaRequired = 0;

  steps.forEach((step, index) => {
    const ability = step.abilityKey ? abilities.get(step.abilityKey) : undefined;
    const next = steps[index + 1];
    const charge = chargeValue(step, ability);
    const chargeTime = ability?.charge?.kind === "time" ? charge : 0;
    const travelDistance = ability?.charge?.kind === "distance" ? charge : target.distance;
    const dmg = stepDamage(step, ability, opts, { ...step.params, charge });
    // Canalizações (e habilidades que prendem o herói, ex.: Omnislash) ocupam a duração inteira.
    const channel = ability?.isChanneled ? (dmg.damageDuration ?? 0) : 0;
    const timing = stepTiming(step, next, ability, channel, chargeTime, stats, opts.cancelBackswing);
    tNoCancel += stepTiming(step, next, ability, channel, chargeTime, stats, false).actionTime;

    const start = t;
    const castPointEnd = start + chargeTime + timing.castPoint;
    const projectileSpeed = step.isBasicAttack
      ? hero.attack_type === "Ranged" && hero.projectile_speed > 0
        ? hero.projectile_speed
        : undefined
      : step.projectileSpeed;
    const travel = projectileSpeed ? travelDistance / projectileSpeed : 0;
    const delay = ability?.damageDelay ?? 0;
    const hitTime = castPointEnd + delay + travel;

    let rawDamage = dmg.damage;
    let detail = dmg.detail;

    // Bônus acumulativo (ex.: Shadowraze empilhado).
    if (ability?.stack && rawDamage > 0) {
      const hits = (stackHits.get(ability.stack.key) ?? []).filter((h) => hitTime - h <= ability.stack!.window);
      const bonus = hits.length * valueAtLevel(ability.stack.bonusByLevel, step.abilityLevel);
      if (bonus > 0) {
        rawDamage += bonus;
        detail = `${detail ? detail + " · " : ""}+${bonus} por ${hits.length} acúmulo(s)`;
      }
      stackHits.set(ability.stack.key, [...hits, hitTime]);
    }

    // Debuffs de resistência mágica ativos no momento do impacto.
    const activeReductions = debuffs.filter((d) => hitTime >= d.from && hitTime <= d.to).map((d) => d.reduction);
    const appliedMagicResist = combineMagicResist(target.magicResist, activeReductions);

    const effectiveDamage =
      step.damageType === "magical"
        ? rawDamage * (1 - appliedMagicResist)
        : step.damageType === "physical"
          ? rawDamage * armorMult
          : rawDamage;

    raw[step.damageType] += rawDamage;
    effective[step.damageType] += effectiveDamage;

    if (ability?.magicResistReductionByLevel) {
      debuffs.push({
        from: hitTime,
        to: hitTime + valueAtLevel(ability.debuffDurationByLevel, step.abilityLevel),
        reduction: valueAtLevel(ability.magicResistReductionByLevel, step.abilityLevel),
      });
    }

    if (dmg.disable && dmg.disable.duration > 0) {
      disableTotals[dmg.disable.label] = (disableTotals[dmg.disable.label] ?? 0) + dmg.disable.duration;
    }

    const manaCost = step.isBasicAttack ? 0 : valueAtLevel(step.manaCostByLevel, step.abilityLevel);
    manaRequired += manaCost;

    // Avisos de recarga e nível mínimo.
    let cooldownWarning: string | undefined;
    if (ability) {
      const cd = valueAtLevel(ability.cooldownByLevel, step.abilityLevel);
      const prev = lastCast.get(ability.key);
      if (prev !== undefined && cd > 0 && start - prev < cd) {
        cooldownWarning = `Em recarga: faltam ${(cd - (start - prev)).toFixed(1)}s (CD ${cd}s)`;
      }
      lastCast.set(ability.key, start);
    }
    let levelWarning: string | undefined;
    if (ability && stats.level > 0) {
      const req = requiredHeroLevel(ability, step.abilityLevel);
      if (req !== null && stats.level < req) levelWarning = `Requer herói nível ${req}+ para skill nível ${step.abilityLevel}`;
    }

    const damageEnd = hitTime + (dmg.damageDuration ?? 0);
    const actionEnd = start + timing.actionTime;
    results.push({
      step,
      index,
      start,
      chargeTime,
      castPointEnd,
      actionEnd,
      fullAnimationEnd: castPointEnd + timing.channel + timing.backswing,
      backswingCut: timing.backswingCut,
      hitTime,
      damageEnd,
      damageType: step.damageType,
      rawDamage,
      effectiveDamage,
      manaCost,
      detail,
      cooldownWarning,
      levelWarning,
      appliedMagicResist,
      disable: dmg.disable,
    });
    t = actionEnd;
  });

  const rawTotal = raw.magical + raw.physical + raw.pure;
  const effectiveTotal = effective.magical + effective.physical + effective.pure;
  const executionTime = t;
  const totalDamageDuration = results.reduce((m, r) => Math.max(m, r.damageEnd), 0);

  return {
    steps: results,
    raw,
    effective,
    rawTotal,
    effectiveTotal,
    manaRequired,
    manaAvailable: stats.mana,
    manaEnough: manaRequired <= stats.mana,
    executionTime,
    totalDamageDuration,
    backswingSavings: Math.max(0, tNoCancel - executionTime),
    dpsRaw: totalDamageDuration > 0 ? rawTotal / totalDamageDuration : 0,
    dpsEffective: totalDamageDuration > 0 ? effectiveTotal / totalDamageDuration : 0,
    armorMultiplier: armorMult,
    disableTotals,
  };
}
