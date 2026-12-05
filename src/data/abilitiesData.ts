// Ajustes finos de habilidades para heróis icônicos.
//
// Os números base (dano, mana, cooldown, cast point) vêm dos dados do OpenDota/dotaconstants.
// Aqui ficam o que os dados NÃO trazem: backswing, DoTs, canalizações, atrasos,
// fórmulas que dependem do herói/alvo e mecânicas de combo.
// Para mapear um herói novo, basta adicionar entradas com a chave interna da habilidade.
import type { AbilityDef, DamageContext } from "@/types/dota";

type Override = Partial<AbilityDef> | ((base: AbilityDef) => Partial<AbilityDef>);

/** Heróis com mapeamento completo (exibidos com selo "Mapeado"). */
export const MAPPED_HEROES = [
  "invoker",
  "lina",
  "lion",
  "juggernaut",
  "antimage",
  "zuus",
  "tiny",
  "queenofpain",
  "nevermore",
  "crystal_maiden",
  "sven",
  "skywrath_mage",
] as const;

const noDamage: Partial<AbilityDef> = { damageByLevel: [], damageSource: "none" };

/** Fração 0..1 da carga em relação ao máximo. */
const ratio = (value: number, max: number) => (max > 0 ? Math.min(1, Math.max(0, value / max)) : 1);
const lerp = (min: number, max: number, f: number) => min + (max - min) * f;
const pct = (f: number) => `${Math.round(f * 100)}%`;

export const ABILITY_OVERRIDES: Record<string, Override> = {
  /* ------------------------------- Lina ------------------------------- */
  lina_dragon_slave: { castBackswing: 0.75 },
  lina_light_strike_array: { castBackswing: 0.75, note: "Dano 0.5s após o cast point." },
  lina_laguna_blade: { castBackswing: 0.5, note: "Dano com atraso de 0.25s." },
  lina_flame_cloak: { castPoint: 0, castBackswing: 0, ...noDamage },

  /* ------------------------------- Lion ------------------------------- */
  lion_impale: { castBackswing: 0.5 },
  lion_voodoo: { castBackswing: 0.5, ...noDamage },
  lion_mana_drain: { castBackswing: 0, ...noDamage, note: "Canalização de 5s (prende o herói)." },
  lion_finger_of_death: {
    castBackswing: 0.5,
    params: [{ key: "kills", label: "Abates acumulados", default: 0, min: 0, max: 100 }],
    compute: (c: DamageContext) => {
      const base = c.attr("damage");
      const perKill = c.attr("damage_per_kill");
      return { damage: base + perKill * c.params.kills, detail: `${base} + ${perKill} × ${c.params.kills} abates` };
    },
  },

  /* ---------------------------- Juggernaut ---------------------------- */
  juggernaut_blade_fury: {
    castBackswing: 0,
    compute: (c) => {
      const dps = c.attr("blade_fury_damage");
      const dur = c.attr("duration");
      return { damage: dps * dur, detail: `${dps} DPS × ${dur}s`, damageDuration: dur };
    },
  },
  juggernaut_healing_ward: { castBackswing: 0.5, ...noDamage },
  juggernaut_omni_slash: {
    castBackswing: 0,
    isChanneled: true,
    note: "Usa o dano de ataque e a velocidade de ataque do herói. O herói fica ocupado durante o Omnislash.",
    compute: (c) => {
      const dur = c.attr("duration");
      const as = Math.min(700, c.stats.attackSpeed + c.attr("bonus_attack_speed"));
      const interval = c.stats.bat / (as / 100) / c.attr("attack_rate_multiplier");
      const slashes = Math.floor(dur / interval) + 1;
      const perSlash = c.stats.attackAvg + c.attr("bonus_damage");
      return {
        damage: slashes * perSlash,
        detail: `${slashes} golpes × ${perSlash.toFixed(0)} (ataque + bônus), 1 golpe a cada ${interval.toFixed(2)}s`,
        damageDuration: dur,
      };
    },
  },

  /* ----------------------------- Anti-Mage ---------------------------- */
  antimage_mana_break: {
    castPoint: 0,
    castBackswing: 0,
    note: "Proc por ataque: adicione após cada Ataque Básico.",
    params: [{ key: "targetMaxMana", label: "Mana máx. do alvo", default: 1000, min: 0, max: 5000, step: 50 }],
    compute: (c) => {
      const burn = c.attr("mana_per_hit") + (c.attr("mana_per_hit_pct") / 100) * c.params.targetMaxMana;
      const pct = c.attr("percent_damage_per_burn") / 100;
      return { damage: burn * pct, detail: `Queima ${burn.toFixed(0)} de mana × ${pct * 100}%` };
    },
  },
  antimage_blink: { castBackswing: 0.5, ...noDamage },
  antimage_counterspell: { castPoint: 0, castBackswing: 0, ...noDamage },
  antimage_mana_void: {
    castBackswing: 0.6,
    params: [{ key: "missingMana", label: "Mana faltando no alvo", default: 500, min: 0, max: 5000, step: 50 }],
    compute: (c) => {
      const perMana = c.attr("mana_void_damage_per_mana");
      return { damage: perMana * c.params.missingMana, detail: `${perMana} × ${c.params.missingMana} de mana faltando` };
    },
  },

  /* -------------------------------- Zeus ------------------------------ */
  zuus_arc_lightning: { castBackswing: 0.6 },
  zuus_lightning_bolt: { castBackswing: 0.6 },
  zuus_heavenly_jump: { castPoint: 0, castBackswing: 0 },
  zuus_thundergods_wrath: { castBackswing: 0.6 },
  zuus_cloud: { castBackswing: 0.5, ...noDamage, note: "Nimbus: raios periódicos (não somados ao combo)." },
  zuus_lightning_hands: { castPoint: 0, castBackswing: 0, ...noDamage },
  zuus_static_field: {
    castPoint: 0,
    castBackswing: 0,
    damageType: "magical",
    note: "Proc passivo: adicione após cada magia lançada.",
    params: [{ key: "targetHp", label: "HP atual do alvo", default: 1500, min: 0, max: 10000, step: 50 }],
    compute: (c) => {
      const pct = c.attr("damage_health_pct");
      return { damage: (pct / 100) * c.params.targetHp, detail: `${pct}% de ${c.params.targetHp} HP` };
    },
  },

  /* -------------------------------- Tiny ------------------------------ */
  tiny_avalanche: { castPoint: 0, castBackswing: 0.5, damageDuration: 1.5 },
  tiny_toss: (b) => ({
    castPoint: 0,
    castBackswing: 0,
    damageDelay: b.attribs.duration?.[0] ?? 1.1,
    note: "Dano ao aterrissar (após o tempo de voo).",
  }),
  tiny_tree_grab: { castBackswing: 0.3, ...noDamage },
  tiny_tree_channel: { ...noDamage },
  tiny_toss_tree: {
    castBackswing: 0.3,
    projectileSpeed: 900,
    damageType: "physical",
    compute: (c) => {
      const bonus = c.attr("bonus_damage");
      return { damage: c.stats.attackAvg + bonus, detail: `Ataque médio + ${bonus}` };
    },
  },

  /* --------------------------- Queen of Pain -------------------------- */
  queenofpain_shadow_strike: {
    castBackswing: 0.588,
    compute: (c) => {
      const strike = c.attr("strike_damage");
      const tick = c.attr("duration_damage");
      const dur = c.attr("duration");
      const ticks = Math.floor(dur / c.attr("damage_interval"));
      return {
        damage: strike + tick * ticks,
        detail: `${strike} impacto + ${ticks} ticks × ${tick}`,
        damageDuration: dur,
      };
    },
  },
  queenofpain_blink: { castBackswing: 0.567, ...noDamage },
  queenofpain_scream_of_pain: { castBackswing: 0.6 },
  queenofpain_sonic_wave: { castBackswing: 0.588 },

  /* --------------------------- Shadow Fiend --------------------------- */
  ...Object.fromEntries(
    [1, 2, 3].map((i) => [
      `nevermore_shadowraze${i}`,
      ((b: AbilityDef) => ({
        castBackswing: 0.83,
        stack: { key: "sf_raze", bonusByLevel: b.attribs.stack_bonus_damage ?? [], window: b.attribs.duration?.[0] ?? 6 },
        damagePerSoul: b.attribs.damage_per_soul?.[0] ?? 0,
        note: "Cada alma soma dano; razes seguidas acumulam dano extra.",
      })) as Override,
    ]),
  ),
  nevermore_frenzy: { castPoint: 0, castBackswing: 0, ...noDamage },
  nevermore_requiem: {
    castBackswing: 0.5,
    note: "1 linha por alma; alvos colados no SF recebem várias linhas.",
    params: [{ key: "lines", label: "Linhas que acertam o alvo", default: 10, min: 0, max: 20 }],
    compute: (c) => {
      const perLine = c.attr("__damage");
      return { damage: perLine * c.params.lines, detail: `${perLine} × ${c.params.lines} linhas` };
    },
  },

  /* --------------------------- Crystal Maiden ------------------------- */
  crystal_maiden_crystal_nova: { castBackswing: 0.6 },
  crystal_maiden_frostbite: {
    castBackswing: 0.5,
    compute: (c) => {
      const dps = c.attr("damage_per_second");
      const dur = c.attr("duration");
      return { damage: dps * dur, detail: `${dps} DPS × ${dur}s`, damageDuration: dur };
    },
  },
  crystal_maiden_crystal_clone: { castPoint: 0, castBackswing: 0, ...noDamage },
  crystal_maiden_freezing_field: {
    castPoint: 0,
    castBackswing: 0,
    isChanneled: true,
    note: "Canalizado: ~100 explosões aleatórias em 10s.",
    params: [{ key: "hits", label: "Explosões que acertam", default: 30, min: 0, max: 100 }],
    compute: (c) => {
      const per = c.attr("damage");
      const dur = c.attr("abilityduration") || 10;
      return { damage: per * c.params.hits, detail: `${per} × ${c.params.hits} explosões`, damageDuration: dur };
    },
  },

  /* ------------------------------ Invoker ----------------------------- */
  invoker_quas: { castPoint: 0, castBackswing: 0, ...noDamage },
  invoker_wex: { castPoint: 0, castBackswing: 0, ...noDamage },
  invoker_exort: { castPoint: 0, castBackswing: 0, ...noDamage },
  invoker_invoke: { castPoint: 0, castBackswing: 0, ...noDamage, note: "Instantâneo." },
  invoker_cold_snap: {
    castBackswing: 0.3,
    params: [{ key: "procs", label: "Procs extras", default: 4, min: 0, max: 20 }],
    compute: (c) => {
      const dmg = c.attr("freeze_damage");
      const procs = 1 + c.params.procs;
      return { damage: dmg * procs, detail: `${dmg} × ${procs} congelamentos`, damageDuration: c.attr("duration") };
    },
  },
  invoker_ghost_walk: { castBackswing: 0.3, ...noDamage },
  invoker_tornado: {
    castBackswing: 0.3,
    note: "Dano ao final do levantamento.",
    compute: (c) => {
      const base = c.attr("base_damage");
      const wex = c.attr("wex_damage");
      return { damage: base + wex, detail: `${base} base + ${wex} (Wex)`, damageDuration: c.attr("lift_duration") };
    },
  },
  invoker_emp: {
    castBackswing: 0.3,
    params: [{ key: "targetMana", label: "Mana atual do alvo", default: 1000, min: 0, max: 5000, step: 50 }],
    compute: (c) => {
      const burn = Math.min(c.attr("mana_burned"), c.params.targetMana);
      const pct = c.attr("damage_per_mana_pct") / 100;
      return { damage: burn * pct, detail: `Queima ${burn} de mana × ${pct * 100}%` };
    },
  },
  invoker_alacrity: { castBackswing: 0.3, ...noDamage },
  invoker_chaos_meteor: {
    castBackswing: 0.3,
    projectileSpeed: undefined,
    params: [{ key: "impacts", label: "Impactos de rolagem", default: 3, min: 1, max: 12 }],
    compute: (c) => {
      const main = c.attr("main_damage");
      const burnDps = c.attr("burn_dps");
      const burnDur = c.attr("burn_duration");
      return {
        damage: main * c.params.impacts + burnDps * burnDur,
        detail: `${main} × ${c.params.impacts} impactos + queimadura ${burnDps} × ${burnDur}s`,
        damageDuration: c.params.impacts * c.attr("damage_interval") + burnDur,
      };
    },
  },
  invoker_sun_strike: { castBackswing: 0.3, note: "Dano após 1.7s de atraso." },
  invoker_forge_spirit: { castBackswing: 0.3, ...noDamage },
  invoker_ice_wall: {
    castBackswing: 0.3,
    projectileSpeed: undefined,
    params: [{ key: "seconds", label: "Segundos no muro", default: 2, min: 0, max: 11, step: 0.5 }],
    compute: (c) => {
      const dps = c.attr("damage_per_second");
      return { damage: dps * c.params.seconds, detail: `${dps} DPS × ${c.params.seconds}s`, damageDuration: c.params.seconds };
    },
  },
  invoker_deafening_blast: { castBackswing: 0.3 },

  /* -------------------------------- Sven ------------------------------ */
  sven_storm_bolt: { castBackswing: 0.5 },
  sven_warcry: { castPoint: 0, castBackswing: 0, ...noDamage },
  sven_gods_strength: { castBackswing: 0.3, ...noDamage },

  /* ---------------------------- Skywrath Mage ------------------------- */
  skywrath_mage_arcane_bolt: {
    castBackswing: 0.5,
    note: "Escala com a Inteligência do herói no nível.",
    compute: (c) => {
      const base = c.attr("bolt_damage");
      const mult = c.attr("int_multiplier");
      return { damage: base + mult * c.stats.int, detail: `${base} + ${mult} × ${c.stats.int.toFixed(0)} INT` };
    },
  },
  skywrath_mage_concussive_shot: { castBackswing: 0.5 },
  skywrath_mage_ancient_seal: (b) => ({
    castBackswing: 0.5,
    ...noDamage,
    magicResistReductionByLevel: (b.attribs.resist_debuff ?? []).map((v) => Math.abs(v) / 100),
    debuffDurationByLevel: b.attribs.seal_duration ?? [],
    note: "Reduz a resistência mágica do alvo para as magias seguintes.",
  }),
  skywrath_mage_mystic_flare: { castBackswing: 0.5, damageDuration: 2, note: "Dano total em 2s (alvo único)." },

  /* ------------- Magias com carga (preparo / canalização / distância) ------------- */
  alchemist_unstable_concoction: (b) => {
    const max = b.attribs.brew_time?.[0] ?? 5;
    return {
      // A etapa representa preparo + arremesso: usa os tempos do Throw (Liquipedia: 0.2 + 0.5).
      castPoint: 0.2,
      castBackswing: 0.5,
      lockAnimation: true,
      projectileSpeed: 900,
      damageType: "physical",
      charge: { kind: "time", label: "Tempo de preparo", min: 0, max, step: 0.1, default: max, hint: "Em 5,5s a poção explode no próprio Alchemist." },
      note: "Preparo + arremesso (cast point 0,2s do Throw). Dano e stun crescem com o tempo de preparo.",
      compute: (c) => {
        const t = c.params.charge;
        const f = ratio(t, max);
        const damage = lerp(c.attr("min_damage"), c.attr("max_damage"), f);
        const stun = lerp(c.attr("min_stun"), c.attr("max_stun"), f);
        return { damage, detail: `${pct(f)} do preparo (${t.toFixed(1)}s de ${max}s)`, disable: { label: "Stun", duration: stun } };
      },
    };
  },
  alchemist_unstable_concoction_throw: { ...noDamage, note: "Representado pela etapa Unstable Concoction (preparo + arremesso)." },

  mirana_arrow: (b) => {
    const maxRange = b.attribs.arrow_range?.[0] ?? 3000;
    const fullAt = b.attribs.arrow_max_stunrange?.[0] ?? 1500;
    return {
      castBackswing: 0.5,
      charge: {
        kind: "distance",
        label: "Distância percorrida",
        min: 0,
        max: maxRange,
        step: 50,
        default: fullAt,
        hint: `Dano bônus e stun máximos a partir de ${fullAt} de distância.`,
      },
      compute: (c) => {
        const d = c.params.charge;
        const f = ratio(d, fullAt);
        const base = c.attr("__damage");
        const bonus = c.attr("arrow_bonus_damage") * f;
        const stun = lerp(c.attr("arrow_min_stun"), c.attr("arrow_max_stun"), f);
        return {
          damage: base + bonus,
          detail: `${base} + ${bonus.toFixed(0)} bônus (${pct(f)} em ${d}u)`,
          disable: { label: "Stun", duration: stun },
        };
      },
    };
  },

  windrunner_powershot: (b) => {
    const max = b.attribs.abilitychanneltime?.[0] ?? 1;
    return {
      castBackswing: 0.5,
      isChanneled: false,
      damageDuration: undefined,
      charge: { kind: "time", label: "Tempo carregando", min: 0, max, step: 0.05, default: max },
      note: "Dano proporcional ao tempo carregando (até 1s).",
      compute: (c) => {
        const f = ratio(c.params.charge, max);
        const full = c.attr("powershot_damage");
        return { damage: full * f, detail: `${pct(f)} de ${full}` };
      },
    };
  },

  keeper_of_the_light_illuminate: (b) => {
    const max = b.attribs.max_channel_time?.[0] ?? 3;
    return {
      castBackswing: 0.3,
      isChanneled: false,
      damageDuration: undefined,
      charge: { kind: "time", label: "Tempo canalizando", min: 0, max, step: 0.1, default: max },
      compute: (c) => {
        const f = ratio(c.params.charge, max);
        const full = c.attr("total_damage");
        return { damage: full * f, detail: `${pct(f)} de ${full} (${c.params.charge.toFixed(1)}s de ${max}s)` };
      },
    };
  },

  hoodwink_sharpshooter: (b) => {
    const max = b.attribs.max_charge_time?.[0] ?? 3;
    return {
      castBackswing: 0.3,
      charge: { kind: "time", label: "Tempo carregando", min: 0, max, step: 0.1, default: max },
      compute: (c) => {
        const f = ratio(c.params.charge, max);
        const basePower = c.attr("base_power");
        const power = basePower + (1 - basePower) * f;
        return {
          damage: c.attr("max_damage") * power,
          detail: `${pct(power)} de potência (${c.params.charge.toFixed(1)}s de ${max}s)`,
          disable: { label: "Lentidão + Break", duration: c.attr("max_slow_debuff_duration") * power },
        };
      },
    };
  },

  oracle_fortunes_end: (b) => {
    const max = b.attribs.channel_time?.[0] ?? 2.5;
    return {
      castBackswing: 0.3,
      isChanneled: false,
      damageDuration: undefined,
      charge: { kind: "time", label: "Tempo canalizando", min: 0, max, step: 0.1, default: max },
      note: "O dano é fixo; a duração do root cresce com a canalização.",
      compute: (c) => {
        const f = ratio(c.params.charge, max);
        const root = lerp(c.attr("minimum_purge_duration"), c.attr("maximum_purge_duration"), f);
        return { damage: c.attr("damage"), detail: `${pct(f)} da canalização`, disable: { label: "Root", duration: root } };
      },
    };
  },

  primal_beast_onslaught: (b) => {
    const max = b.attribs.max_charge_time?.[0] ?? 1.7;
    return {
      castBackswing: 0,
      damageType: "physical",
      charge: { kind: "time", label: "Tempo carregando", min: 0, max, step: 0.1, default: max },
      note: "A carga aumenta a distância da investida; dano e stun são fixos.",
      compute: (c) => ({
        damage: c.attr("knockback_damage"),
        detail: `Investida após ${c.params.charge.toFixed(1)}s de carga`,
        disable: { label: "Stun", duration: c.attr("stun_duration") },
      }),
    };
  },
};

/** Aplica os ajustes finos sobre a habilidade normalizada. */
export function applyOverrides(base: AbilityDef): AbilityDef {
  const entry = ABILITY_OVERRIDES[base.key];
  if (!entry) return base;
  const patch = typeof entry === "function" ? entry(base) : entry;
  const hasMappedDamage = patch.compute !== undefined || patch.damageByLevel !== undefined;
  // `__damage` dá acesso ao dano base por nível dentro de `compute`.
  const attribs = { ...base.attribs, __damage: base.damageByLevel };

  // Backswing: Liquipedia (dado real) vence a estimativa manual, salvo `lockAnimation`.
  const fromLiquipedia = base.animationSource === "liquipedia";
  const useManualBackswing = patch.castBackswing !== undefined && (!fromLiquipedia || patch.lockAnimation);
  const castBackswing = useManualBackswing ? patch.castBackswing! : base.castBackswing;
  const animationSource: AbilityDef["animationSource"] = useManualBackswing ? "manual" : base.animationSource;

  // O jogo manda: ajuste manual de cast point e tipo de dano só vale quando o VPK não tem o campo.
  const gameHas = (label: string) => base.fromGame?.includes(label);

  return {
    ...base,
    ...patch,
    ...(gameHas("cast point") && { castPoint: base.castPoint }),
    attribs,
    castBackswing,
    animationSource,
    backswingEstimated: animationSource !== "liquipedia",
    damageType: (gameHas("tipo de dano") ? base.damageType : patch.damageType) ?? base.damageType ?? (patch.compute ? "magical" : null),
    damageSource:
      patch.damageSource ?? (hasMappedDamage ? "mapped" : base.damageSource === "auto" ? "mapped" : base.damageSource),
    note: patch.note ?? base.note,
  };
}

