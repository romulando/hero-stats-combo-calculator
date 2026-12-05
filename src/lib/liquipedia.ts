// Leitura da Liquipedia (fonte principal dos dados do app). SÓ SERVIDOR.
// Usado pela API (atualização automática, ver liquipediaCache.ts) e por `npm run scrape:liquipedia`.
//
// Lê, de cada página de herói:
//  - {{Hero infobox}} → status base (atributos, ganhos, dano, armadura, regen, velocidade, BAT, attack point/backswing...)
//  - {{Spellcard}}    → por habilidade: mana (mp), cooldown (cd), cast point/backswing, cast range, tipo de dano e
//                       os atributos "traitN = nome / valueN = 10/20/30"
// e expande as constantes globais {{G|...}} (HP por força, armadura por agilidade...).
//
// Termos da API: User-Agent identificado, gzip, no máximo 1 requisição a cada 2s. São 4 requisições no total
// (3 lotes de 50 páginas + 1 de constantes). Não transforme isso em uma requisição por herói.
// Conteúdo da Liquipedia sob licença CC-BY-SA 3.0 (https://liquipedia.net/dota2).
import type { DamageType } from "@/types/dota";

const API = "https://liquipedia.net/dota2/api.php";
const USER_AGENT = "HeroStatsComboCalculator/1.0 (local non-commercial fan tool)";
const BATCH = 50; // limite do MediaWiki para conteúdo de várias páginas por requisição
export const LIQUIPEDIA_DELAY_MS = 2500;
/** Nome do herói no OpenDota → título da página na Liquipedia, quando diferem. */
const TITLE_ALIASES: Record<string, string> = { "Ring Master": "Ringmaster" };
/** Backswing acima disso não é animação (ex.: tempo de carga do Sharpshooter); descarta. */
const MAX_BACKSWING = 3;

export interface LiquipediaHero {
  patch?: string;
  primary_attr?: string;
  [field: string]: number | string | undefined;
}

export interface LiquipediaAbility {
  castPoint?: number;
  castBackswing?: number;
  manaCostByLevel?: number[];
  cooldownByLevel?: number[];
  castRangeByLevel?: number[];
  damageType?: DamageType;
  /** "Damage" → [65, 125, 185, 245], "First Radius" → [275]... (só valores numéricos simples). */
  traits?: Record<string, number[]>;
}

export interface LiquipediaData {
  source: string;
  license: string;
  fetchedAt: string;
  heroes: Record<string, LiquipediaHero>;
  abilities: Record<string, LiquipediaAbility>;
  constants: Record<string, number>;
}

/** Campos do {{Hero infobox}} → campos do app (Hero). */
const INFOBOX_FIELDS: Record<string, string> = {
  strbase: "base_str", strgain: "str_gain", agibase: "base_agi", agigain: "agi_gain", intbase: "base_int", intgain: "int_gain",
  atkmin: "base_attack_min", atkmax: "base_attack_max", hpregen: "base_health_regen", mpregen: "base_mana_regen",
  armor: "base_armor", movespeed: "move_speed", atkspeed: "base_attack_speed", atkrange: "attack_range",
  atkpoint: "attack_point", atkbacks: "attack_backswing", bat: "attack_rate", "projectile speed": "projectile_speed",
  turnrate: "turn_rate",
};
const PRIMARY: Record<string, string> = { strength: "str", agility: "agi", intelligence: "int", universal: "all" };

/** Constantes globais ({{G|chave}}) → nome em DOTA_CONSTANTS. */
const CONSTANT_KEYS: Record<string, string> = {
  "health": "BASE_HEALTH",
  "mana": "BASE_MANA",
  "magic resistance": "BASE_MAGIC_RESIST",
  "bonus health": "HP_PER_STR",
  "bonus health regeneration flat": "HP_REGEN_PER_STR",
  "bonus mana": "MANA_PER_INT",
  "bonus mana regeneration flat": "MANA_REGEN_PER_INT",
  "bonus magic resistance": "MAGIC_RESIST_PER_INT",
  "bonus armor": "ARMOR_PER_AGI",
  "bonus attack speed": "ATTACK_SPEED_PER_AGI",
  "bonus damage": "DAMAGE_PER_PRIMARY",
  "bonus universal damage": "UNIVERSAL_DAMAGE_MULTIPLIER",
};

const DAMAGE_TYPES: Record<string, DamageType> = { magical: "magical", physical: "physical", pure: "pure" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const stripComments = (v: string) => v.replace(/<!--[\s\S]*?-->/g, "").trim();

/** Primeiro número de um valor ("0.3", "0.3/0.2", "0.3 (0.2 tal)"). Ignora valores com templates. */
export function firstNumber(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const clean = stripComments(value);
  if (!clean || clean.startsWith("{{")) return undefined;
  const m = clean.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

/**
 * Valores por nível: "90/100/110/120" → [90, 100, 110, 120]. Só aceita números simples (com "s" opcional).
 * Valores em % (ex.: mana "35%" = porcentagem da mana, não valor fixo) são descartados.
 */
export function levelValues(value: string | undefined): number[] | undefined {
  if (value === undefined) return undefined;
  const clean = stripComments(value);
  if (!clean || clean.includes("{{") || clean.includes("[[")) return undefined;
  const parts = clean.split("/").map((p) => p.trim());
  if (!parts.every((p) => /^-?\d+(?:\.\d+)?\s*s?$/.test(p))) return undefined;
  return parts.map((p) => parseFloat(p));
}

/** Extrai blocos {{Nome ... }} respeitando templates aninhados. */
export function templateBlocks(text: string, name: string): string[] {
  const blocks: string[] = [];
  const re = new RegExp(`\\{\\{\\s*${name}\\s*\\n`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let depth = 0;
    let i = m.index;
    for (; i < text.length - 1; i++) {
      if (text[i] === "{" && text[i + 1] === "{") {
        depth++;
        i++;
      } else if (text[i] === "}" && text[i + 1] === "}") {
        depth--;
        i++;
        if (depth === 0) break;
      }
    }
    blocks.push(text.slice(m.index, i + 1));
  }
  return blocks;
}

/** Parâmetros de primeiro nível ("| chave = valor") de um bloco; a primeira ocorrência vence. */
export function params(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of block.split("\n")) {
    const m = line.match(/^\|\s*([^=|]+?)\s*=\s*(.*)$/);
    if (m && !(m[1].toLowerCase() in out)) out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

async function apiGet(query: Record<string, string>) {
  const url = new URL(API);
  url.search = new URLSearchParams({ format: "json", formatversion: "2", ...query }).toString();
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" },
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  return res.json();
}

async function fetchPages(titles: string[]) {
  const json = await apiGet({ action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: titles.join("|") });
  const redirects: Record<string, string> = Object.fromEntries((json.query?.redirects ?? []).map((r: { from: string; to: string }) => [r.to, r.from]));
  const normalized: Record<string, string> = Object.fromEntries(
    (json.query?.normalized ?? []).map((n: { from: string; to: string }) => [n.to, n.from]),
  );
  return (json.query?.pages ?? []).map((p: { title: string; missing?: boolean; revisions?: { slots?: { main?: { content?: string } } }[] }) => ({
    requested: normalized[redirects[p.title] ?? p.title] ?? redirects[p.title] ?? p.title,
    title: p.title,
    missing: !!p.missing,
    text: p.revisions?.[0]?.slots?.main?.content ?? "",
  }));
}

async function fetchConstants(): Promise<Record<string, number>> {
  const keys = Object.keys(CONSTANT_KEYS);
  const json = await apiGet({ action: "expandtemplates", prop: "wikitext", text: keys.map((k) => `${k}=={{G|${k}}}`).join("\n") });
  const out: Record<string, number> = {};
  for (const line of String(json.expandtemplates?.wikitext ?? "").split("\n")) {
    const [k, v] = line.split("==");
    const n = Number(v);
    if (CONSTANT_KEYS[k] && v !== "" && Number.isFinite(n)) out[CONSTANT_KEYS[k]] = n;
  }
  return out;
}

function parseHero(text: string): LiquipediaHero | undefined {
  const block = templateBlocks(text, "Hero infobox")[0];
  if (!block) return undefined;
  const info = params(block);
  const hero: LiquipediaHero = { patch: info.ctrlver?.trim() || undefined };
  const primary = PRIMARY[info.primary?.trim().toLowerCase() ?? ""];
  if (primary) hero.primary_attr = primary;
  for (const [from, to] of Object.entries(INFOBOX_FIELDS)) {
    const v = firstNumber(info[from]);
    if (v !== undefined) hero[to] = v;
  }
  return hero;
}

function parseSpellcard(block: string): { key?: string; data: LiquipediaAbility } {
  const p = params(block);
  const data: LiquipediaAbility = {};
  data.castPoint = firstNumber(p["cast point"]);
  const backswing = firstNumber(p["cast backswing"]);
  data.castBackswing = backswing !== undefined && backswing <= MAX_BACKSWING ? backswing : undefined;
  data.manaCostByLevel = levelValues(p.mp);
  data.cooldownByLevel = levelValues(p.cd);
  data.castRangeByLevel = levelValues(p["cast range"]);
  const dmgType = p.damage0?.match(/magical|physical|pure/i)?.[0].toLowerCase();
  if (dmgType) data.damageType = DAMAGE_TYPES[dmgType];
  const traits: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(p)) {
    const m = k.match(/^trait(\d+)$/);
    if (!m) continue;
    const name = v.split(";")[0].trim();
    const values = levelValues(p[`value${m[1]}`]);
    if (name && values && !(name in traits)) traits[name] = values;
  }
  if (Object.keys(traits).length) data.traits = traits;
  for (const k of Object.keys(data) as (keyof LiquipediaAbility)[]) if (data[k] === undefined) delete data[k];
  return { key: p.intern?.trim(), data };
}

/** Habilidades da página; {{Spellcard alias}} (ex.: Shadowraze 1/2/3) herda os dados do próximo {{Spellcard}}. */
function parseAbilities(text: string, out: Record<string, LiquipediaAbility>) {
  const cards = [
    ...templateBlocks(text, "Spellcard alias").map((b) => ({ b, alias: true, at: text.indexOf(b) })),
    ...templateBlocks(text, "Spellcard").map((b) => ({ b, alias: false, at: text.indexOf(b) })),
  ].sort((x, y) => x.at - y.at);
  let pendingAliases: string[] = [];
  for (const card of cards) {
    const { key, data } = parseSpellcard(card.b);
    if (!key) continue;
    if (card.alias) {
      pendingAliases.push(key);
      continue;
    }
    if (Object.keys(data).length) for (const k of [key, ...pendingAliases]) out[k] ??= data;
    pendingAliases = [];
  }
}

/**
 * Busca tudo na Liquipedia: 3 lotes de páginas de heróis + 1 requisição de constantes, com pausa entre elas.
 * `heroes`: lista de { name: "npc_dota_hero_x", localized_name } (do OpenDota ou do snapshot).
 */
export async function scrapeLiquipedia(
  heroes: { name: string; localized_name: string }[],
  log: (msg: string) => void = () => {},
): Promise<{ data: LiquipediaData; missing: string[] }> {
  const byTitle = new Map(heroes.map((h) => [TITLE_ALIASES[h.localized_name] ?? h.localized_name, h.name.replace("npc_dota_hero_", "")]));
  const titles = [...byTitle.keys()];
  const data: LiquipediaData = {
    source: "https://liquipedia.net/dota2",
    license: "CC-BY-SA 3.0",
    fetchedAt: new Date().toISOString(),
    heroes: {},
    abilities: {},
    constants: {},
  };
  const missing: string[] = [];
  for (let i = 0; i < titles.length; i += BATCH) {
    if (i > 0) await sleep(LIQUIPEDIA_DELAY_MS);
    const pages = await fetchPages(titles.slice(i, i + BATCH));
    for (const page of pages) {
      const shortName = byTitle.get(page.requested) ?? byTitle.get(page.title);
      const hero = page.missing || !shortName ? undefined : parseHero(page.text);
      if (!hero || !shortName) {
        missing.push(page.requested);
        continue;
      }
      data.heroes[shortName] = hero;
      parseAbilities(page.text, data.abilities);
    }
    log(`Liquipedia: lote ${i / BATCH + 1} (${pages.length} páginas)`);
  }
  await sleep(LIQUIPEDIA_DELAY_MS);
  data.constants = await fetchConstants();
  // Resultado incompleto (site fora do ar, página renomeada em massa...) não deve substituir dados bons.
  if (Object.keys(data.heroes).length < heroes.length * 0.9) {
    throw new Error(`Liquipedia incompleta: ${Object.keys(data.heroes).length}/${heroes.length} heróis`);
  }
  return { data, missing };
}
