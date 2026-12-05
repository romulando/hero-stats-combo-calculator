// Busca na Liquipedia (fonte principal dos status dos heróis) e salva em src/data/liquipedia/:
// - heroes.json     → status base de cada herói ({{Hero infobox}}: atributos, ganhos, dano, armadura, regen,
//                     velocidade, alcance, BAT, attack point/backswing...). Tem prioridade sobre o OpenDota.
// - abilities.json  → cast point / cast backswing de cada habilidade ({{Spellcard}}).
// - constants.json  → conversões de atributo do patch atual ({{G|bonus health}} etc.: HP por STR, armadura por AGI...).
// Ao final, mostra as diferenças entre a Liquipedia e o snapshot do OpenDota.
//
// Uso: npm run scrape:liquipedia
// Conteúdo da Liquipedia sob licença CC-BY-SA 3.0 (https://liquipedia.net/dota2).
// Respeita os termos da API: User-Agent identificado, gzip e no máximo 1 requisição a cada 2s.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "src", "data", "liquipedia");
const API = "https://liquipedia.net/dota2/api.php";
const USER_AGENT = "HeroStatsComboCalculator/1.0 (local non-commercial fan tool)";
const BATCH = 50; // limite do MediaWiki para conteúdo de várias páginas por requisição
const DELAY_MS = 2500;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Nome do herói no app → título da página na Liquipedia, quando diferem. */
const TITLE_ALIASES = { "Ring Master": "Ringmaster" };
/** Backswing acima disso não é animação (ex.: tempo de carga do Sharpshooter); descarta. */
const MAX_BACKSWING = 3;

/** Primeiro número de um valor de template ("0.3", "0.3/0.2", "0.3 (0.2 tal)"). Ignora valores com templates. */
function firstNumber(value) {
  if (value === undefined) return undefined;
  const clean = value.replace(/<!--[\s\S]*?-->/g, "").trim();
  if (!clean || clean.startsWith("{{")) return undefined;
  const m = clean.match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : undefined;
}

/** Extrai blocos {{Nome ... }} respeitando templates aninhados. */
function templateBlocks(text, name) {
  const blocks = [];
  const re = new RegExp(`\\{\\{\\s*${name}\\s*\\n`, "g");
  let m;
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

/** Campos do {{Hero infobox}} → campos do app. */
const INFOBOX_FIELDS = {
  strbase: "base_str", strgain: "str_gain", agibase: "base_agi", agigain: "agi_gain", intbase: "base_int", intgain: "int_gain",
  atkmin: "base_attack_min", atkmax: "base_attack_max", hpregen: "base_health_regen", mpregen: "base_mana_regen",
  armor: "base_armor", movespeed: "move_speed", atkspeed: "base_attack_speed", atkrange: "attack_range",
  atkpoint: "attack_point", atkbacks: "attack_backswing", bat: "attack_rate", "projectile speed": "projectile_speed",
  turnrate: "turn_rate",
};
const PRIMARY = { strength: "str", agility: "agi", intelligence: "int", universal: "all" };

/** Constantes globais ({{G|chave}}) → nome no app. */
const CONSTANT_KEYS = {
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

/** Expande {{G|...}} numa única requisição e devolve as constantes numéricas. */
async function fetchConstants() {
  const keys = Object.keys(CONSTANT_KEYS);
  const url = new URL(API);
  url.search = new URLSearchParams({
    action: "expandtemplates",
    prop: "wikitext",
    format: "json",
    formatversion: "2",
    text: keys.map((k) => `${k}=={{G|${k}}}`).join("\n"),
  }).toString();
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" } });
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  const text = (await res.json()).expandtemplates?.wikitext ?? "";
  const out = {};
  for (const line of String(text).split("\n")) {
    const [k, v] = line.split("==");
    const n = Number(v);
    if (CONSTANT_KEYS[k] && v !== "" && Number.isFinite(n)) out[CONSTANT_KEYS[k]] = n;
  }
  return out;
}

/** Lê os parâmetros de primeiro nível ("| chave = valor") de um bloco. */
function params(block) {
  const out = {};
  for (const line of block.split("\n")) {
    const m = line.match(/^\|\s*([^=|]+?)\s*=\s*(.*)$/);
    if (m && !(m[1] in out)) out[m[1].toLowerCase()] = m[2];
  }
  return out;
}

async function fetchPages(titles) {
  const url = new URL(API);
  url.search = new URLSearchParams({
    action: "query",
    prop: "revisions",
    rvprop: "content",
    rvslots: "main",
    format: "json",
    redirects: "1",
    titles: titles.join("|"),
  }).toString();
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" } });
  if (!res.ok) throw new Error(`Liquipedia HTTP ${res.status}`);
  const json = await res.json();
  const pages = Object.values(json.query?.pages ?? {});
  const redirects = Object.fromEntries((json.query?.redirects ?? []).map((r) => [r.to, r.from]));
  const normalized = Object.fromEntries((json.query?.normalized ?? []).map((n) => [n.to, n.from]));
  return pages.map((p) => ({
    requested: normalized[redirects[p.title] ?? p.title] ?? redirects[p.title] ?? p.title,
    title: p.title,
    missing: "missing" in p,
    text: p.revisions?.[0]?.slots?.main?.["*"] ?? "",
  }));
}

const heroes = JSON.parse(await readFile(path.join(root, "src", "data", "snapshot", "heroes.json"), "utf8"));
const byTitle = new Map(
  heroes.map((h) => [TITLE_ALIASES[h.localized_name] ?? h.localized_name, h.name.replace("npc_dota_hero_", "")]),
);
const titles = [...byTitle.keys()];

const meta = { source: "https://liquipedia.net/dota2", license: "CC-BY-SA 3.0", fetchedAt: new Date().toISOString() };
const result = { heroes: {}, abilities: {} };
const missing = [];

for (let i = 0; i < titles.length; i += BATCH) {
  if (i > 0) await sleep(DELAY_MS);
  const batch = titles.slice(i, i + BATCH);
  const pages = await fetchPages(batch);
  for (const page of pages) {
    const shortName = byTitle.get(page.requested) ?? byTitle.get(page.title);
    if (page.missing || !page.text || !shortName) {
      missing.push(page.requested);
      continue;
    }
    const info = params(templateBlocks(page.text, "Hero infobox")[0] ?? "");
    const hero = { patch: info.ctrlver?.trim() || undefined };
    const primary = PRIMARY[info.primary?.trim().toLowerCase()];
    if (primary) hero.primary_attr = primary;
    for (const [from, to] of Object.entries(INFOBOX_FIELDS)) {
      const v = firstNumber(info[from]);
      if (v !== undefined) hero[to] = v;
    }
    result.heroes[shortName] = hero;
    // {{Spellcard alias}} (ex.: Shadowraze 1/2/3) herda os tempos do próximo {{Spellcard}} completo.
    const cards = [
      ...templateBlocks(page.text, "Spellcard alias").map((b) => ({ b, alias: true, at: page.text.indexOf(b) })),
      ...templateBlocks(page.text, "Spellcard").map((b) => ({ b, alias: false, at: page.text.indexOf(b) })),
    ].sort((x, y) => x.at - y.at);
    let pendingAliases = [];
    for (const card of cards) {
      const p = params(card.b);
      const key = p.intern?.trim();
      if (!key) continue;
      if (card.alias) {
        pendingAliases.push(key);
        continue;
      }
      const castPoint = firstNumber(p["cast point"]);
      let castBackswing = firstNumber(p["cast backswing"]);
      if (castBackswing !== undefined && castBackswing > MAX_BACKSWING) castBackswing = undefined;
      if (castPoint !== undefined || castBackswing !== undefined) {
        for (const k of [key, ...pendingAliases]) result.abilities[k] ??= { castPoint, castBackswing };
      }
      pendingAliases = [];
    }
  }
  console.log(`Lote ${i / BATCH + 1}: ${pages.length} páginas`);
}

await sleep(DELAY_MS);
const constants = await fetchConstants();

await mkdir(outDir, { recursive: true });
const write = (file, data) => writeFile(path.join(outDir, file), JSON.stringify({ ...meta, ...data }, null, 1));
await write("heroes.json", { heroes: result.heroes });
await write("abilities.json", { abilities: result.abilities });
await write("constants.json", { constants });
console.log(
  `Liquipedia: ${Object.keys(result.heroes).length} heróis, ${Object.keys(result.abilities).length} habilidades com tempos de animação,` +
    ` ${Object.keys(constants).length} constantes.`,
);
console.log("Constantes:", JSON.stringify(constants));

// Diferenças entre a Liquipedia e o snapshot do OpenDota (para conferência).
const diffs = [];
for (const h of heroes) {
  const lq = result.heroes[h.name.replace("npc_dota_hero_", "")];
  if (!lq) continue;
  for (const [field, v] of Object.entries(lq)) {
    if (typeof v !== "number" || !(field in h)) continue;
    const od = field === "base_attack_speed" ? h.base_attack_time : h[field];
    if (typeof od === "number" && Math.abs(od - v) > 1e-6) diffs.push(`${h.localized_name}.${field}: OpenDota ${od} → Liquipedia ${v}`);
  }
}
console.log(diffs.length ? `Diferenças OpenDota → Liquipedia (${diffs.length}):\n  ${diffs.join("\n  ")}` : "Sem diferenças com o OpenDota.");
if (missing.length) console.warn(`Páginas não encontradas (${missing.length}): ${missing.join(", ")}`);
