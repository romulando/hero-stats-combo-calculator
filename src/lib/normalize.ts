// Converte os dados crus do OpenDota / dotaconstants para os tipos do app.
// Roda no servidor (API route) — o cliente só recebe o resultado compacto.
import type { AbilityDef, DamageType, Hero, PrimaryAttr } from "@/types/dota";
import { STEAM_CDN } from "./cdn";
import { buildHeroAliases } from "@/data/heroAliases";
import { PAYLOAD_SCHEMA } from "./payloadSchema";
// Dados da Liquipedia (fonte principal; CC-BY-SA 3.0). Chegam por parâmetro: ao vivo (liquipediaCache.ts) ou a reserva.
import type { LiquipediaAbility, LiquipediaData, LiquipediaHero } from "./liquipedia";

// Dados do jogo instalado (npm run extract:vpk): valem mais que Liquipedia/OpenDota nos campos que trazem.
import vpkHeroes from "@/data/vpk/heroes.json";
import vpkAbilities from "@/data/vpk/abilities.json";
// Qual valor do jogo é o dano de cada habilidade (conferido um a um contra os dados anteriores).
import vpkDamageKeys from "@/data/vpkDamageKeys.json";
import type { GameAbility, VpkData } from "./vpk";

export { STEAM_CDN };

/** Reserva do repositório; a rota passa a leitura mais recente do jogo. */
const RESERVE_GAME = { heroes: vpkHeroes.heroes, abilities: vpkAbilities.abilities } as unknown as Pick<
  VpkData,
  "heroes" | "abilities"
>;
const DAMAGE_KEYS = vpkDamageKeys as Record<string, { damage?: string; perSecond?: string; duration?: string }>;

/** Dano total pelo jogo: o valor direto, ou por segundo × duração. */
function gameDamage(key: string, game: GameAbility | undefined): number[] | undefined {
  const map = DAMAGE_KEYS[key];
  const get = (name: string | undefined) => (name ? game?.values?.[name] : undefined);
  const direct = get(map?.damage);
  if (direct) return direct;
  const dps = get(map?.perSecond);
  const dur = get(map?.duration);
  if (!dps || !dur) return undefined;
  const at = (a: number[], i: number) => a[Math.min(i, a.length - 1)];
  return Array.from({ length: Math.max(dps.length, dur.length) }, (_, i) => Math.round(at(dps, i) * at(dur, i)));
}

export const DEFAULT_CAST_POINT = 0.3;
export const DEFAULT_BACKSWING = 0.5;

/* ----------------------------- tipos crus ----------------------------- */

type RawValue = string | number | (string | number)[] | undefined | null | false;

export interface RawHero {
  id: number;
  name: string;
  localized_name: string;
  primary_attr: string;
  attack_type: string;
  roles?: string[];
  img?: string;
  [key: string]: unknown;
}

export interface RawAbility {
  dname?: string;
  behavior?: string | string[];
  dmg_type?: string;
  desc?: string;
  attrib?: { key: string; header?: string; value: RawValue; generated?: boolean }[];
  mc?: RawValue;
  cd?: RawValue;
  img?: string;
  dmg?: RawValue;
}

/** Ability serializável (sem funções) que trafega na API. */
export type SerializableAbility = Omit<AbilityDef, "compute">;

export interface GameInfo {
  origin: "lido" | "reserva";
  gameFilesDate: string;
  readAt: string;
  error?: string;
}

export interface DotaDataPayload {
  /** Versão do formato (PAYLOAD_SCHEMA): caches com outra versão são descartados. */
  schema: number;
  heroes: Hero[];
  abilities: Record<string, SerializableAbility>;
  /** shortName do herói → chaves das habilidades na ordem do jogo. */
  heroAbilities: Record<string, string[]>;
  source: "live" | "snapshot";
  fetchedAt: string;
  /** Conversões de atributo do patch (Liquipedia {{G|...}}): HP_PER_STR, ARMOR_PER_AGI... */
  constants: Record<string, number>;
  /** Quando os dados da Liquipedia foram buscados. */
  liquipediaFetchedAt: string;
  /** Leitura do Dota instalado (acrescentado pela rota). */
  game?: GameInfo;
}

/* ------------------------------ helpers ------------------------------- */

/** "100 150 200" | ["100","150"] | "-20%" → [100, 150, 200] */
export function parseValues(value: RawValue): number[] {
  if (value === undefined || value === null || value === false) return [];
  const parts = Array.isArray(value) ? value : String(value).trim().split(/\s+/);
  return parts.map((p) => parseFloat(String(p).replace(",", "."))).filter((n) => Number.isFinite(n));
}

const num = (v: unknown, fallback = 0) => {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : fallback;
};

const DAMAGE_TYPES: Record<string, DamageType> = { Magical: "magical", Physical: "physical", Pure: "pure" };
const ATTRS: PrimaryAttr[] = ["str", "agi", "int", "all"];

/* ------------------------------- heróis ------------------------------- */

export function normalizeHero(raw: RawHero, lq?: LiquipediaHero, gameStats?: Record<string, number>): Hero {
  const shortName = raw.name.replace("npc_dota_hero_", "");
  const lqNum = (field: string) => (typeof lq?.[field] === "number" ? (lq[field] as number) : undefined);
  const game = gameStats ?? RESERVE_GAME.heroes[shortName];
  /** Jogo (VPK) primeiro, depois Liquipedia; sem o campo, usa o OpenDota. */
  const stat = (field: string, fallback = 0) => game?.[field] ?? lqNum(field) ?? num(raw[field], fallback);
  // No OpenDota, `base_attack_time` guarda o attack speed base (100), não o BAT.
  const baseAS = game?.base_attack_speed ?? lqNum("base_attack_speed") ?? num(raw.base_attack_time, 100);
  const primary = lq?.primary_attr ?? raw.primary_attr;
  return {
    id: raw.id,
    name: raw.name,
    shortName,
    localized_name: raw.localized_name,
    primary_attr: (ATTRS.includes(primary as PrimaryAttr) ? primary : "all") as PrimaryAttr,
    attack_type: raw.attack_type === "Ranged" ? "Ranged" : "Melee",
    roles: raw.roles ?? [],
    base_health: stat("base_health", 120),
    base_health_regen: stat("base_health_regen"),
    base_mana: stat("base_mana", 75),
    base_mana_regen: stat("base_mana_regen"),
    base_armor: stat("base_armor"),
    base_mr: num(raw.base_mr, 25),
    base_attack_min: stat("base_attack_min"),
    base_attack_max: stat("base_attack_max"),
    base_str: stat("base_str"),
    base_agi: stat("base_agi"),
    base_int: stat("base_int"),
    str_gain: stat("str_gain"),
    agi_gain: stat("agi_gain"),
    int_gain: stat("int_gain"),
    attack_range: stat("attack_range"),
    projectile_speed: stat("projectile_speed"),
    attack_rate: stat("attack_rate", 1.7),
    base_attack_speed: baseAS >= 50 ? baseAS : 100,
    attack_point: stat("attack_point", 0.4),
    attack_backswing: lqNum("attack_backswing"),
    move_speed: stat("move_speed"),
    statsSource: game ? "jogo" : lq ? "liquipedia" : "opendota",
    statsPatch: lq?.patch,
    aliases: buildHeroAliases(shortName, raw.localized_name, Array.isArray(raw.aliases) ? (raw.aliases as string[]) : []),
  };
}

/* ----------------------------- habilidades ---------------------------- */

const EXCLUDED_DAMAGE_KEY =
  /pct|percent|reduction|amp|bonus|outgoing|incoming|threshold|scepter|shard|per_|_per|radius|range|duration|interval|tooltip|heal|barrier|block|reflect|return|creep|building|illusion|min_|max_|_min|_max|multiplier|chance|crit|delay|tick|speed|resist|armor|spell_|attack_damage|trigger|self/;

const findTrait = (traits: Record<string, number[]> | undefined, re: RegExp) =>
  traits ? Object.entries(traits).find(([name, v]) => re.test(name) && v.some((x) => x > 0))?.[1] : undefined;

/** Sobe e depois desce (ou o contrário): quase sempre erro de digitação na wiki (ex.: 570/6850/800). */
const zigzag = (v: number[]) => {
  const steps = v.slice(1).map((x, i) => Math.sign(x - v[i])).filter((s) => s !== 0);
  return steps.some((s) => s > 0) && steps.some((s) => s < 0);
};

/** Dano pela Liquipedia: trait "Damage" ou "Damage per Second" × "Duration" (DoT). */
function liquipediaDamage(traits: Record<string, number[]> | undefined) {
  const found = findTrait(traits, /^damage$/i);
  const direct = found && !zigzag(found) ? found : undefined;
  if (direct) return { damageByLevel: direct, damageDuration: undefined as number | undefined };
  const dps = findTrait(traits, /^damage per second$/i);
  const dur = findTrait(traits, /^(duration|debuff duration|burn duration)$/i);
  if (dps && dur) {
    const len = Math.max(dps.length, dur.length);
    const at = (a: number[], i: number) => a[Math.min(i, a.length - 1)];
    return {
      damageByLevel: Array.from({ length: len }, (_, i) => Math.round(at(dps, i) * at(dur, i))),
      damageDuration: Math.max(...dur),
    };
  }
  return null;
}

/** Descobre o dano por nível a partir de `dmg` ou dos atributos (dotaconstants). */
function inferDamage(raw: RawAbility, attribs: Record<string, number[]>) {
  const dmg = parseValues(raw.dmg);
  if (dmg.some((d) => d > 0)) return { damageByLevel: dmg, damageDuration: undefined as number | undefined };

  const keys = Object.keys(attribs).filter((k) => attribs[k].some((v) => v > 0));
  const direct =
    keys.find((k) => k === "damage") ??
    keys.find((k) => k.endsWith("_damage") && !EXCLUDED_DAMAGE_KEY.test(k)) ??
    keys.find((k) => k.startsWith("damage") && !EXCLUDED_DAMAGE_KEY.test(k) && k !== "damage_per_second");
  if (direct) return { damageByLevel: attribs[direct], damageDuration: undefined };

  // Dano por segundo × duração (DoT).
  const dpsKey = keys.find((k) => /damage_per_second|(^|_)dps$/.test(k));
  if (dpsKey) {
    const durKey = ["duration", "abilityduration", "burn_duration"].find((k) => attribs[k]?.length);
    const dur = durKey ? attribs[durKey] : [];
    const len = Math.max(attribs[dpsKey].length, dur.length);
    if (dur.length) {
      const total = Array.from({ length: len }, (_, i) => {
        const d = attribs[dpsKey][Math.min(i, attribs[dpsKey].length - 1)];
        const s = dur[Math.min(i, dur.length - 1)];
        return Math.round(d * s);
      });
      return { damageByLevel: total, damageDuration: Math.max(...dur) };
    }
  }
  return { damageByLevel: [] as number[], damageDuration: undefined };
}

const NOT_PROJECTILE =
  /move|attack|slow|turn|cast|bonus|aspd|ms$|hop|drag_speed|formation|charge|leap|dash|rush|walk|dive|pounce|burrow|rotat|min_|max_|return|pull|scepter|intelligence|spread|river|jetpack|curse|berserk|flurry|roared|kill_radius|airtime|sai_swap|dist_change|grapple|latch|golem|eidolon|dirt|frost_bonus|current/;

function inferProjectileSpeed(attribs: Record<string, number[]>) {
  const key =
    (attribs.projectile_speed ? "projectile_speed" : undefined) ??
    Object.keys(attribs).find((k) => /(^|_)speed$/.test(k) && !NOT_PROJECTILE.test(k));
  const v = key ? attribs[key][0] : undefined;
  return v && v >= 300 ? v : undefined;
}

function inferDelay(attribs: Record<string, number[]>) {
  const key = Object.keys(attribs).find(
    (k) => (/(^|_)delay(_time)?$/.test(k) || k === "land_time") && !/jump|anim|frostbite|formation|root/.test(k),
  );
  const v = key ? attribs[key][0] : undefined;
  return v && v > 0 && v < 10 ? v : undefined;
}

export function normalizeAbility(
  key: string,
  raw: RawAbility,
  lq?: LiquipediaAbility,
  /** `null`: ignora os dados do jogo (usado no relatório da Liquipedia). */
  gameData: GameAbility | null = RESERVE_GAME.abilities[key] ?? null,
): SerializableAbility {
  const behaviors = Array.isArray(raw.behavior) ? raw.behavior : raw.behavior ? [raw.behavior] : [];
  const attribs: Record<string, number[]> = {};
  for (const a of raw.attrib ?? []) {
    const values = parseValues(a.value);
    if (values.length) attribs[a.key] = values;
  }

  // Jogo (VPK) primeiro, depois Liquipedia, depois dotaconstants.
  // `fromGame` e `fromLiquipedia` listam o que veio de cada um (mostrado na UI).
  const game = gameData ?? undefined;
  const fromGame: string[] = [];
  const fromLiquipedia: string[] = [];
  // Nº de níveis pelos dados do jogo: a Liquipedia às vezes acrescenta o valor com Aghanim (ex.: 100/105/110/115/115).
  const rawMax = Math.max(1, ...[parseValues(raw.dmg), parseValues(raw.mc), parseValues(raw.cd), ...Object.values(attribs)].map((a) => a.length));
  const clip = (v: number[] | undefined) => (v && rawMax > 1 && v.length > rawMax ? v.slice(0, rawMax) : v);
  const prefer = <T,>(label: string, gameValue: T | undefined, lqValue: T | undefined, fallback: T): T => {
    const inGame = Array.isArray(gameValue) ? gameValue.length > 0 : gameValue !== undefined;
    if (inGame) {
      fromGame.push(label);
      return gameValue as T;
    }
    const ok = Array.isArray(lqValue) ? lqValue.length > 0 : lqValue !== undefined;
    if (ok) fromLiquipedia.push(label);
    return ok ? (lqValue as T) : fallback;
  };
  // Nº de níveis: antes de misturar os valores do jogo, para listas extras (talentos) não criarem níveis.
  const baseAttribLengths = Object.values(attribs).map((a) => a.length);
  // Valores do jogo por cima dos atributos que o app já conhece (as fórmulas usam `c.attr`).
  for (const name of Object.keys(attribs)) {
    const value = clip(game?.values?.[name.toLowerCase()]);
    if (value?.length) attribs[name] = value;
  }
  const manaCostByLevel = prefer("mana", clip(game?.manaCostByLevel), clip(lq?.manaCostByLevel), parseValues(raw.mc));
  const cooldownByLevel = prefer("cooldown", clip(game?.cooldownByLevel), clip(lq?.cooldownByLevel), parseValues(raw.cd));
  const lqRange = lq?.castRangeByLevel?.some((r) => r > 0) ? clip(lq.castRangeByLevel) : undefined;
  const castRange = prefer("alcance", clip(game?.castRangeByLevel), lqRange, undefined);
  if (castRange) attribs.abilitycastrange = castRange;
  const gameDmg = clip(gameDamage(key, game));
  const lqDamageRaw = liquipediaDamage(lq?.traits);
  const lqDamage = lqDamageRaw && { ...lqDamageRaw, damageByLevel: clip(lqDamageRaw.damageByLevel)! };
  const fallbackDamage = lqDamage ?? inferDamage(raw, attribs);
  // O jogo só troca o número; a duração do dano continua a mesma (usada na linha do tempo).
  const damageByLevel = gameDmg ?? fallbackDamage.damageByLevel;
  const damageDuration = fallbackDamage.damageDuration;
  if (gameDmg) fromGame.push("dano");
  else if (lqDamage) fromLiquipedia.push("dano");
  const hasDamage = damageByLevel.some((d) => d > 0);
  const isChanneled = behaviors.includes("Channeled");
  const channelTime = attribs.abilitychanneltime?.[0] ?? (isChanneled ? attribs.duration?.[0] : undefined);

  const lengths = [damageByLevel.length, manaCostByLevel.length, cooldownByLevel.length, ...baseAttribLengths].filter(
    (l) => l > 1,
  );
  const maxLevel = Math.min(9, Math.max(1, ...lengths));

  // Cast point e backswing: Liquipedia → dotaconstants (só cast point) → padrão estimado.
  const castPoint = prefer("cast point", game?.castPoint, lq?.castPoint, attribs.abilitycastpoint?.[0]);
  const lqBackswing = lq?.castBackswing;
  const usesType = hasDamage || !!raw.dmg_type;
  const knownType = prefer<DamageType | undefined>(
    "tipo de dano",
    usesType ? (game?.damageType as DamageType | undefined) : undefined,
    usesType ? lq?.damageType : undefined,
    raw.dmg_type ? DAMAGE_TYPES[raw.dmg_type] : undefined,
  );

  return {
    key,
    name: raw.dname ?? key,
    img: raw.img ? `${STEAM_CDN}${raw.img}` : "",
    description: (raw.desc ?? "").slice(0, 420),
    damageType: knownType ?? (!raw.dmg_type && hasDamage ? "magical" : null),
    behaviors,
    isPassive: behaviors.includes("Passive"),
    isHidden: behaviors.includes("Hidden"),
    maxLevel,
    damageByLevel,
    manaCostByLevel,
    cooldownByLevel,
    castPoint: castPoint ?? DEFAULT_CAST_POINT,
    castBackswing: lqBackswing ?? DEFAULT_BACKSWING,
    damageDelay: inferDelay(attribs),
    damageDuration: isChanneled ? channelTime : damageDuration,
    isChanneled: isChanneled || undefined,
    projectileSpeed: inferProjectileSpeed(attribs),
    attribs,
    damageSource: !hasDamage ? "none" : gameDmg ? "jogo" : lqDamage ? "liquipedia" : "auto",
    lqTraits: lq?.traits,
    fromLiquipedia,
    fromGame,
    backswingEstimated: lqBackswing === undefined,
    animationSource: lqBackswing !== undefined ? "liquipedia" : "default",
  };
}

/** Monta o payload final a partir dos JSONs crus. */
export function buildPayload(
  rawHeroes: RawHero[],
  rawAbilities: Record<string, RawAbility>,
  rawHeroAbilities: Record<string, string[] | { abilities?: string[] }>,
  source: DotaDataPayload["source"],
  lq: LiquipediaData,
  game: Pick<VpkData, "heroes" | "abilities"> = RESERVE_GAME,
): DotaDataPayload {
  const heroes = rawHeroes
    .map((raw) => {
      const shortName = raw.name.replace("npc_dota_hero_", "");
      return normalizeHero(raw, lq.heroes[shortName], game.heroes[shortName]);
    })
    .sort((a, b) => a.localized_name.localeCompare(b.localized_name));

  const abilities: Record<string, SerializableAbility> = {};
  const heroAbilities: Record<string, string[]> = {};
  for (const hero of heroes) {
    const entry = rawHeroAbilities[hero.name];
    const list = (Array.isArray(entry) ? entry : (entry?.abilities ?? [])).filter(
      (a) => a && a !== "generic_hidden" && rawAbilities[a],
    );
    heroAbilities[hero.shortName] = list;
    for (const key of list) abilities[key] ??= normalizeAbility(key, rawAbilities[key], lq.abilities[key], game.abilities[key] ?? null);
  }

  return {
    schema: PAYLOAD_SCHEMA,
    heroes,
    abilities,
    heroAbilities,
    source,
    fetchedAt: new Date().toISOString(),
    constants: lq.constants,
    liquipediaFetchedAt: lq.fetchedAt,
  };
}
