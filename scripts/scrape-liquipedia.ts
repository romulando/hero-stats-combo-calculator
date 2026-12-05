// Atualiza a RESERVA da Liquipedia guardada no repositório (src/data/liquipedia/*.json) e mostra as diferenças
// com o OpenDota/dotaconstants. O app já atualiza a Liquipedia sozinho (src/lib/liquipediaCache.ts); este script só
// serve para manter a reserva offline em dia (ex.: depois de um patch, antes de um commit).
//
// Uso: npm run scrape:liquipedia   (4 requisições à API da Liquipedia, com pausa entre elas)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { scrapeLiquipedia } from "../src/lib/liquipedia";
import { normalizeAbility, type RawAbility, type RawHero } from "../src/lib/normalize";

const root = process.cwd();
const outDir = path.join(root, "src", "data", "liquipedia");
const readJson = async <T,>(file: string) => JSON.parse(await readFile(path.join(root, file), "utf8")) as T;

async function main() {
  const heroes = await readJson<RawHero[]>("src/data/snapshot/heroes.json");
  const rawAbilities = await readJson<Record<string, RawAbility>>("src/data/snapshot/abilities.json");

  const { data, missing } = await scrapeLiquipedia(heroes, console.log);
  const meta = { source: data.source, license: data.license, fetchedAt: data.fetchedAt };
  await mkdir(outDir, { recursive: true });
  const write = (file: string, body: object) => writeFile(path.join(outDir, file), JSON.stringify({ ...meta, ...body }, null, 1));
  await write("heroes.json", { heroes: data.heroes });
  await write("abilities.json", { abilities: data.abilities });
  await write("constants.json", { constants: data.constants });

  console.log(
    `\nLiquipedia: ${Object.keys(data.heroes).length} heróis, ${Object.keys(data.abilities).length} habilidades, ` +
      `${Object.keys(data.constants).length} constantes.`,
  );
  console.log("Constantes:", JSON.stringify(data.constants));
  if (missing.length) console.warn(`Páginas não encontradas (${missing.length}): ${missing.join(", ")}`);

  // ---- Diferenças com o OpenDota/dotaconstants (o app usa a Liquipedia) ----
  const heroDiffs: string[] = [];
  for (const h of heroes) {
    const lq = data.heroes[h.name.replace("npc_dota_hero_", "")];
    if (!lq) continue;
    for (const [field, v] of Object.entries(lq)) {
      if (typeof v !== "number" || !(field in h)) continue;
      const od = field === "base_attack_speed" ? h.base_attack_time : h[field];
      if (typeof od === "number" && Math.abs(od - v) > 1e-6) heroDiffs.push(`${h.localized_name}.${field}: ${od} → ${v}`);
    }
  }
  const same = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  const abilityDiffs: Record<string, string[]> = { dano: [], mana: [], cooldown: [], "cast point": [] };
  let withLq = 0;
  for (const [key, raw] of Object.entries(rawAbilities)) {
    const lq = data.abilities[key];
    if (!lq) continue;
    withLq++;
    const before = normalizeAbility(key, raw, undefined, null);
    const after = normalizeAbility(key, raw, lq, null);
    const name = raw.dname ?? key;
    if (before.damageByLevel.length && !same(before.damageByLevel, after.damageByLevel))
      abilityDiffs.dano.push(`${name}: ${before.damageByLevel.join("/")} → ${after.damageByLevel.join("/")}`);
    if (before.manaCostByLevel.length && !same(before.manaCostByLevel, after.manaCostByLevel))
      abilityDiffs.mana.push(`${name}: ${before.manaCostByLevel.join("/")} → ${after.manaCostByLevel.join("/")}`);
    if (before.cooldownByLevel.length && !same(before.cooldownByLevel, after.cooldownByLevel))
      abilityDiffs.cooldown.push(`${name}: ${before.cooldownByLevel.join("/")} → ${after.cooldownByLevel.join("/")}`);
    if (Math.abs(before.castPoint - after.castPoint) > 1e-6) abilityDiffs["cast point"].push(`${name}: ${before.castPoint} → ${after.castPoint}`);
  }
  console.log(`\nHeróis — diferenças OpenDota → Liquipedia (${heroDiffs.length}):\n  ${heroDiffs.join("\n  ")}`);
  console.log(`\nHabilidades com dados da Liquipedia: ${withLq}/${Object.keys(rawAbilities).length}`);
  for (const [field, list] of Object.entries(abilityDiffs)) {
    console.log(`\n${field} — dotaconstants → Liquipedia (${list.length}):\n  ${list.slice(0, 40).join("\n  ")}${list.length > 40 ? "\n  …" : ""}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
