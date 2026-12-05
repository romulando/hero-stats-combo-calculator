// Tipos centrais do app: heróis, status por nível, habilidades e combo.

export type PrimaryAttr = "str" | "agi" | "int" | "all";
export type DamageType = "magical" | "physical" | "pure";

/** Herói com os campos base do OpenDota (`heroStats` / dotaconstants `heroes.json`). */
export interface Hero {
  id: number;
  /** Nome interno, ex.: `npc_dota_hero_antimage`. */
  name: string;
  /** Nome curto, ex.: `antimage` (também é o nome do arquivo do retrato). */
  shortName: string;
  localized_name: string;
  primary_attr: PrimaryAttr;
  attack_type: "Melee" | "Ranged";
  roles: string[];
  base_health: number;
  base_health_regen: number;
  base_mana: number;
  base_mana_regen: number;
  base_armor: number;
  base_mr: number;
  base_attack_min: number;
  base_attack_max: number;
  base_str: number;
  base_agi: number;
  base_int: number;
  str_gain: number;
  agi_gain: number;
  int_gain: number;
  attack_range: number;
  projectile_speed: number;
  /** BAT (Base Attack Time) — no dataset do OpenDota é `attack_rate`. */
  attack_rate: number;
  /** Attack speed base (normalmente 100). No dataset vem como `base_attack_time`. */
  base_attack_speed: number;
  attack_point: number;
  /** Backswing do ataque (Liquipedia `atkbacks`); ausente se a fonte não trouxer. */
  attack_backswing?: number;
  move_speed: number;
  /** De onde vieram os status base: jogo instalado (VPK), Liquipedia ou OpenDota (reserva). */
  statsSource: "jogo" | "liquipedia" | "opendota";
  /** Patch dos dados da Liquipedia (ex.: "7.41f"). */
  statsPatch?: string;
  /** Nomes alternativos para busca (ex.: "sf", "nevermore"). */
  aliases: string[];
}

/** Status completos do herói em um nível `L` (0..30). */
export interface HeroLevelStats {
  level: number;
  str: number;
  agi: number;
  int: number;
  hp: number;
  hpRegen: number;
  mana: number;
  manaRegen: number;
  armor: number;
  /** Redução de dano físico causada pela armadura (0..1, pode ser negativa). */
  physicalReduction: number;
  attackMin: number;
  attackMax: number;
  attackAvg: number;
  /** Dano vindo do atributo primário (somado ao base). */
  attackBonusFromAttr: number;
  bat: number;
  attackSpeed: number;
  attackTime: number;
  attacksPerSecond: number;
  /** Attack point escalado pela velocidade de ataque. */
  attackPoint: number;
  /** Backswing do ataque escalado pela velocidade de ataque (ou resto do ciclo, se desconhecido). */
  attackBackswing: number;
  attackBackswingEstimated: boolean;
  moveSpeed: number;
  /** Almas do Necromastery (só Shadow Fiend). */
  souls?: number;
}

/** Parâmetro numérico extra editável de uma habilidade (ex.: almas do SF). */
export interface AbilityParam {
  key: string;
  label: string;
  default: number;
  min?: number;
  max?: number;
  step?: number;
}

/**
 * Carga de magias que escalam com preparo/canalização ou distância
 * (ex.: Unstable Concoction, Sacred Arrow, Powershot, Illuminate).
 * O valor escolhido fica em `step.params.charge`.
 */
export interface AbilityCharge {
  /** `time`: o herói gasta esse tempo antes de soltar. `distance`: distância percorrida pelo projétil. */
  kind: "time" | "distance";
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  hint?: string;
}

/** Efeito de controle aplicado ao alvo (stun, root, etc.). */
export interface DisableEffect {
  label: string;
  duration: number;
}

/** Contexto passado para fórmulas de dano dependentes do herói/alvo. */
export interface DamageContext {
  abilityLevel: number;
  stats: HeroLevelStats;
  hero: Hero;
  params: Record<string, number>;
  /** Atributos crus (attrib) da habilidade, já convertidos para número por nível. */
  attr: (key: string, level?: number) => number;
  /** Atributo da Liquipedia pelo nome do trait (ex.: c.lq("Damage")); 0 se não existir. */
  lq: (trait: string, level?: number) => number;
}

export interface DamageComputation {
  damage: number;
  /** Explicação curta exibida ao usuário. */
  detail?: string;
  /** Pode sobrescrever a duração do dano (ex.: Omnislash depende do nível). */
  damageDuration?: number;
  /** Stun/root/etc. resultante (pode depender da carga). */
  disable?: DisableEffect;
}

/** Definição normalizada de uma habilidade (vinda dos dados + ajustes finos). */
export interface AbilityDef {
  key: string;
  name: string;
  img: string;
  description: string;
  damageType: DamageType | null;
  behaviors: string[];
  isPassive: boolean;
  isHidden: boolean;
  maxLevel: number;
  damageByLevel: number[];
  manaCostByLevel: number[];
  cooldownByLevel: number[];
  castPoint: number;
  castBackswing: number;
  /** Atraso entre o fim do cast point e o dano (ex.: Light Strike Array 0.5s). */
  damageDelay?: number;
  /** Duração de DoT / canalização após o dano começar. */
  damageDuration?: number;
  /** Habilidade canalizada: o herói fica preso durante `damageDuration`. */
  isChanneled?: boolean;
  projectileSpeed?: number;
  /** Valores crus por nível (para fórmulas). */
  attribs: Record<string, number[]>;
  /** Origem do valor de dano: mapeado à mão, Liquipedia, inferido do dotaconstants ou sem dano. */
  damageSource: "mapped" | "jogo" | "liquipedia" | "auto" | "none";
  /** Atributos da Liquipedia ({{Spellcard}} traitN/valueN), ex.: { "Damage": [65,125,185,245] }. */
  lqTraits?: Record<string, number[]>;
  /** Campos que vieram da Liquipedia (mana, cooldown, dano, cast point, alcance). */
  fromLiquipedia?: string[];
  /** Campos que vieram dos arquivos do jogo (VPK). */
  fromGame?: string[];
  /** Indica se cast point / backswing são estimados (não vêm dos dados). */
  backswingEstimated: boolean;
  /** De onde vêm os tempos de animação: Liquipedia, ajuste manual ou padrão estimado. */
  animationSource: "liquipedia" | "manual" | "default";
  /** Mantém o backswing do ajuste manual mesmo com dado da Liquipedia (ex.: Concoction usa o do Throw). */
  lockAnimation?: boolean;
  note?: string;
  params?: AbilityParam[];
  compute?: (ctx: DamageContext) => DamageComputation;
  /** Debuff no alvo que reduz a resistência mágica (valores positivos, ex.: 0.28 = −28%). */
  magicResistReductionByLevel?: number[];
  debuffDurationByLevel?: number[];
  /** Magia com carga (tempo de preparo ou distância) que altera dano/stun. */
  charge?: AbilityCharge;
  /** Dano extra acumulativo para usos repetidos (ex.: Shadowraze). */
  stack?: { key: string; bonusByLevel: number[]; window: number };
  /** Dano extra por alma do Necromastery (Shadowraze). */
  damagePerSoul?: number;
}

/** Etapa do combo — segue a estrutura `AbilityStep` da especificação. */
export interface AbilityStep {
  id: string;
  /** Chave da habilidade de origem (vazia em ataques básicos). */
  abilityKey: string;
  name: string;
  icon?: string;
  abilityLevel: number;
  damageType: DamageType;
  damageByLevel: number[];
  manaCostByLevel: number[];
  castPoint: number;
  castBackswing: number;
  damageDuration?: number;
  projectileSpeed?: number;
  isBasicAttack?: boolean;
  /** Ajustes manuais feitos pelo usuário nesta etapa. */
  overrides: {
    damage?: number;
    castPoint?: number;
    castBackswing?: number;
    damageDuration?: number;
  };
  params: Record<string, number>;
}

export interface TargetSettings {
  /** Resistência mágica do alvo (0..1). Padrão 0.25. */
  magicResist: number;
  /** Armadura física do alvo. */
  armor: number;
  /** Distância até o alvo (para tempo de viagem de projéteis). */
  distance: number;
}

export interface ComboStepResult {
  step: AbilityStep;
  index: number;
  start: number;
  /** Tempo gasto carregando/preparando antes do cast point. */
  chargeTime: number;
  castPointEnd: number;
  /** Fim da ação (quando a próxima ação começa). */
  actionEnd: number;
  /** Fim da animação completa (cast point + backswing), mesmo se cortada. */
  fullAnimationEnd: number;
  backswingCut: boolean;
  hitTime: number;
  damageEnd: number;
  damageType: DamageType;
  rawDamage: number;
  effectiveDamage: number;
  manaCost: number;
  detail?: string;
  cooldownWarning?: string;
  levelWarning?: string;
  appliedMagicResist: number;
  disable?: DisableEffect;
}

export interface ComboResult {
  steps: ComboStepResult[];
  raw: Record<DamageType, number>;
  effective: Record<DamageType, number>;
  rawTotal: number;
  effectiveTotal: number;
  manaRequired: number;
  manaAvailable: number;
  manaEnough: boolean;
  executionTime: number;
  totalDamageDuration: number;
  /** Tempo economizado ao cortar backswing (comparado a não cortar). */
  backswingSavings: number;
  dpsRaw: number;
  dpsEffective: number;
  armorMultiplier: number;
  /** Soma dos controles por tipo (ex.: { Stun: 4.2, Root: 1.5 }). */
  disableTotals: Record<string, number>;
}
