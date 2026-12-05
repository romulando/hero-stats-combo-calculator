// Gera o snapshot estático (fallback offline) a partir do OpenDota / dotaconstants.
// Uso: npm run snapshot
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "src", "data", "snapshot");

const HERO_STATS_URL = "https://api.opendota.com/api/heroStats";
const CONSTANTS = "https://raw.githubusercontent.com/odota/dotaconstants/master/build";

const HERO_FIELDS = [
  "id", "name", "localized_name", "primary_attr", "attack_type", "roles", "img", "icon",
  "base_health", "base_health_regen", "base_mana", "base_mana_regen", "base_armor", "base_mr",
  "base_attack_min", "base_attack_max", "base_str", "base_agi", "base_int",
  "str_gain", "agi_gain", "int_gain", "attack_range", "projectile_speed",
  "attack_rate", "base_attack_time", "attack_point", "move_speed", "turn_rate", "aliases",
];
const ABILITY_FIELDS = ["dname", "behavior", "dmg_type", "bkbpierce", "desc", "attrib", "mc", "cd", "img", "dmg"];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => k in obj).map((k) => [k, obj[k]]));

const [heroStats, abilities, heroAbilities] = await Promise.all([
  getJson(HERO_STATS_URL),
  getJson(`${CONSTANTS}/abilities.json`),
  getJson(`${CONSTANTS}/hero_abilities.json`),
]);

const heroes = heroStats.map((h) => pick(h, HERO_FIELDS)).sort((a, b) => a.id - b.id);

const heroAbilityLists = {};
const usedAbilities = {};
for (const [heroName, entry] of Object.entries(heroAbilities)) {
  const list = (entry.abilities ?? []).filter((a) => a && a !== "generic_hidden" && abilities[a]);
  heroAbilityLists[heroName] = list;
  for (const a of list) usedAbilities[a] = pick(abilities[a], ABILITY_FIELDS);
}

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "heroes.json"), JSON.stringify(heroes));
await writeFile(path.join(outDir, "abilities.json"), JSON.stringify(usedAbilities));
await writeFile(path.join(outDir, "hero_abilities.json"), JSON.stringify(heroAbilityLists));
await writeFile(
  path.join(outDir, "meta.json"),
  JSON.stringify({ generatedAt: new Date().toISOString(), heroes: heroes.length, abilities: Object.keys(usedAbilities).length }, null, 2),
);
console.log(`Snapshot: ${heroes.length} heróis, ${Object.keys(usedAbilities).length} habilidades -> ${outDir}`);
