// Converte os dados crus do OpenDota / dotaconstants para os tipos do app.
// Roda no servidor (API route) — o cliente só recebe o resultado compacto.
import type { AbilityDef, DamageType, Hero, PrimaryAttr } from "@/types/dota";
import { STEAM_CDN } from "./cdn";
import { buildHeroAliases } from "@/data/heroAliases";
// Dados raspados da Liquipedia (npm run scrape:liquipedia) — CC-BY-SA 3.0.
// heroes.json: status base dos heróis (prioridade sobre o OpenDota); abilities.json: tempos de animação.
import lqHeroes from "@/data/liquipedia/heroes.json";
import lqAbilities from "@/data/liquipedia/abilities.json";
import { PAYLOAD_SCHEMA } from "./payloadSchema";

export { STEAM_CDN };

/** Status do {{Hero infobox}} da Liquipedia, já com os nomes de campo do app. */
type LiquipediaHero = Partial<Record<string, number>> & { patch?: string; primary_attr?: string };
const LQ = {
  heroes: lqHeroes.heroes as unknown as Record<string, LiquipediaHero>,
  abilities: lqAbilities.abilities as Record<string, { castPoint?: number; castBackswing?: number }>,
};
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

export interface DotaDataPayload {
  /** Versão do formato (PAYLOAD_SCHEMA): caches com outra versão são descartados. */
  schema: number;
  heroes: Hero[];
  abilities: Record<string, SerializableAbility>;
  /** shortName do herói → chaves das habilidades na ordem do jogo. */
  heroAbilities: Record<string, string[]>;
  source: "live" | "snapshot";
  fetchedAt: string;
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

export function normalizeHero(raw: RawHero): Hero {
  const shortName = raw.name.replace("npc_dota_hero_", "");
  const lq = LQ.heroes[shortName];
  /** Liquipedia primeiro; sem o campo, usa o OpenDota. */
  const stat = (field: string, fallback = 0) => lq?.[field] ?? num(raw[field], fallback);
  // No OpenDota, `base_attack_time` guarda o attack speed base (100), não o BAT.
  const baseAS = lq?.base_attack_speed ?? num(raw.base_attack_time, 100);
  const primary = lq?.primary_attr ?? raw.primary_attr;
  return {
    id: raw.id,
    name: raw.name,
    shortName,
    localized_name: raw.localized_name,
    primary_attr: (ATTRS.includes(primary as PrimaryAttr) ? primary : "all") as PrimaryAttr,
    attack_type: raw.attack_type === "Ranged" ? "Ranged" : "Melee",
    roles: raw.roles ?? [],
    base_health: num(raw.base_health, 120),
    base_health_regen: stat("base_health_regen"),
    base_mana: num(raw.base_mana, 75),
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
    attack_backswing: lq?.attack_backswing,
    move_speed: stat("move_speed"),
    statsSource: lq ? "liquipedia" : "opendota",
    statsPatch: lq?.patch,
    aliases: buildHeroAliases(shortName, raw.localized_name, Array.isArray(raw.aliases) ? (raw.aliases as string[]) : []),
  };
}

/* ----------------------------- habilidades ---------------------------- */

const EXCLUDED_DAMAGE_KEY =
  /pct|percent|reduction|amp|bonus|outgoing|incoming|threshold|scepter|shard|per_|_per|radius|range|duration|interval|tooltip|heal|barrier|block|reflect|return|creep|building|illusion|min_|max_|_min|_max|multiplier|chance|crit|delay|tick|speed|resist|armor|spell_|attack_damage|trigger|self/;

/** Descobre o dano por nível a partir de `dmg` ou dos atributos. */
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

export function normalizeAbility(key: string, raw: RawAbility): SerializableAbility {
  const behaviors = Array.isArray(raw.behavior) ? raw.behavior : raw.behavior ? [raw.behavior] : [];
  const attribs: Record<string, number[]> = {};
  for (const a of raw.attrib ?? []) {
    const values = parseValues(a.value);
    if (values.length) attribs[a.key] = values;
  }

  const manaCostByLevel = parseValues(raw.mc);
  const cooldownByLevel = parseValues(raw.cd);
  const { damageByLevel, damageDuration } = inferDamage(raw, attribs);
  const hasDamage = damageByLevel.some((d) => d > 0);
  const isChanneled = behaviors.includes("Channeled");
  const channelTime = attribs.abilitychanneltime?.[0] ?? (isChanneled ? attribs.duration?.[0] : undefined);

  const lengths = [damageByLevel, manaCostByLevel, cooldownByLevel, ...Object.values(attribs)]
    .map((a) => a.length)
    .filter((l) => l > 1);
  const maxLevel = Math.min(9, Math.max(1, ...lengths));

  // Cast point: dados do jogo (dotaconstants) → Liquipedia → padrão. Backswing: Liquipedia → padrão estimado.
  const lq = LQ.abilities[key];
  const castPoint = attribs.abilitycastpoint?.[0] ?? lq?.castPoint;
  const lqBackswing = lq?.castBackswing;

  return {
    key,
    name: raw.dname ?? key,
    img: raw.img ? `${STEAM_CDN}${raw.img}` : "",
    description: (raw.desc ?? "").slice(0, 420),
    damageType: raw.dmg_type ? (DAMAGE_TYPES[raw.dmg_type] ?? null) : hasDamage ? "magical" : null,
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
    damageSource: hasDamage ? "auto" : "none",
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
): DotaDataPayload {
  const heroes = rawHeroes
    .map(normalizeHero)
    .sort((a, b) => a.localized_name.localeCompare(b.localized_name));

  const abilities: Record<string, SerializableAbility> = {};
  const heroAbilities: Record<string, string[]> = {};
  for (const hero of heroes) {
    const entry = rawHeroAbilities[hero.name];
    const list = (Array.isArray(entry) ? entry : (entry?.abilities ?? [])).filter(
      (a) => a && a !== "generic_hidden" && rawAbilities[a],
    );
    heroAbilities[hero.shortName] = list;
    for (const key of list) abilities[key] ??= normalizeAbility(key, rawAbilities[key]);
  }

  return { schema: PAYLOAD_SCHEMA, heroes, abilities, heroAbilities, source, fetchedAt: new Date().toISOString() };
}
