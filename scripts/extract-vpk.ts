// Lê os dados do Dota 2 INSTALADO (pak01_dir.vpk) e grava src/data/vpk/*.json.
// SOMENTE LEITURA nos arquivos do jogo: nunca grava, altera ou toca no processo do Dota.
// Uso: npm run extract:vpk  (pasta diferente: variável DOTA_DIR apontando para ".../dota 2 beta/game/dota")
import fs from "node:fs";
import path from "node:path";

const CANDIDATES = [
  process.env.DOTA_DIR,
  "D:/Steam/steamapps/common/dota 2 beta/game/dota",
  "C:/Program Files (x86)/Steam/steamapps/common/dota 2 beta/game/dota",
];
const dir = CANDIDATES.find((d) => d && fs.existsSync(path.join(d, "pak01_dir.vpk")));
if (!dir) throw new Error("Dota 2 não encontrado. Defina DOTA_DIR com a pasta .../dota 2 beta/game/dota");

/* -------------------------------- VPK --------------------------------- */
interface Entry { idx: number; off: number; len: number; preStart: number; pre: number }
const index = fs.readFileSync(path.join(dir, "pak01_dir.vpk"));
if (index.readUInt32LE(0) !== 0x55aa1234) throw new Error("pak01_dir.vpk com formato inesperado");
const header = index.readUInt32LE(4) === 2 ? 28 : 12;
const treeSize = index.readUInt32LE(8);
const files = new Map<string, Entry>();
let p = header;
const str = () => {
  const end = index.indexOf(0, p);
  const s = index.toString("utf8", p, end);
  p = end + 1;
  return s;
};
for (let ext; (ext = str()); )
  for (let folder; (folder = str()); )
    for (let name; (name = str()); ) {
      const pre = index.readUInt16LE(p + 4);
      const entry = { idx: index.readUInt16LE(p + 6), off: index.readUInt32LE(p + 8), len: index.readUInt32LE(p + 12) };
      p += 18;
      files.set(`${folder}/${name}.${ext}`, { ...entry, preStart: p, pre });
      p += pre;
    }

function read(name: string): string {
  const f = files.get(name);
  if (!f) throw new Error(`Arquivo ausente no VPK: ${name}`);
  const parts = [index.subarray(f.preStart, f.preStart + f.pre)];
  if (f.len) {
    const inDir = f.idx === 0x7fff;
    const archive = inDir ? "pak01_dir.vpk" : `pak01_${String(f.idx).padStart(3, "0")}.vpk`;
    const fd = fs.openSync(path.join(dir!, archive), "r");
    const data = Buffer.alloc(f.len);
    fs.readSync(fd, data, 0, f.len, (inDir ? header + treeSize : 0) + f.off);
    fs.closeSync(fd);
    parts.push(data);
  }
  return Buffer.concat(parts).toString("utf8");
}

/* ----------------------------- KeyValues ------------------------------ */
type KV = { [key: string]: string | KV };
function parseKV(text: string): KV {
  const tokens = [...text.matchAll(/\/\/[^\n]*|"([^"]*)"|([{}])/g)].filter((m) => m[1] !== undefined || m[2]);
  let i = 0;
  const object = (): KV => {
    const out: KV = {};
    while (i < tokens.length) {
      const key = tokens[i++];
      if (key[2] === "}") break;
      const value = tokens[i++];
      if (!value) break;
      out[key[1]] = value[2] === "{" ? object() : value[1];
    }
    return out;
  };
  return object();
}
const asKV = (v: string | KV | undefined): KV => (v && typeof v === "object" ? v : {});
const findKey = (o: KV, key: string): KV | undefined => {
  if (o[key]) return asKV(o[key]);
  for (const v of Object.values(o)) {
    const found = typeof v === "object" ? findKey(v, key) : undefined;
    if (found) return found;
  }
};

/* ------------------------------ extração ------------------------------ */
// Campo do app → chave no jogo. Só os campos já comparados com o app.
const HERO_FIELDS: Record<string, string> = {
  base_health: "StatusHealth", base_mana: "StatusMana", projectile_speed: "ProjectileSpeed",
  base_str: "AttributeBaseStrength", str_gain: "AttributeStrengthGain",
  base_agi: "AttributeBaseAgility", agi_gain: "AttributeAgilityGain",
  base_int: "AttributeBaseIntelligence", int_gain: "AttributeIntelligenceGain",
  base_attack_min: "AttackDamageMin", base_attack_max: "AttackDamageMax",
  base_armor: "ArmorPhysical", attack_rate: "AttackRate", attack_point: "AttackAnimationPoint",
  base_attack_speed: "BaseAttackSpeed", move_speed: "MovementSpeed", attack_range: "AttackRange",
  base_health_regen: "StatusHealthRegen", base_mana_regen: "StatusManaRegen",
};

/** "75 85 95" → [75, 85, 95]; vazio se não houver número. Aceita "chave" "1 2" ou "chave" { "value" "1 2" }. */
function numbers(v: string | KV | undefined): number[] {
  const raw = typeof v === "object" ? v.value : v;
  if (typeof raw !== "string" || !raw.trim()) return [];
  const list = raw.trim().split(/\s+/).map(Number);
  return list.every(Number.isFinite) ? list : [];
}
const positive = (list: number[]) => (list.some((n) => n > 0) ? list : []);

const DAMAGE_TYPES: Record<string, string> = {
  DAMAGE_TYPE_MAGICAL: "magical", DAMAGE_TYPE_PHYSICAL: "physical", DAMAGE_TYPE_PURE: "pure",
};
/** Campos no topo da habilidade que também são valores (nomes em minúsculas, como no dotaconstants). */
const TOP_VALUES = ["AbilityDamage", "AbilityDuration", "AbilityChannelTime", "AbilityCastRange", "AbilityCastPoint"];

interface GameAbility {
  values?: Record<string, number[]>;
  manaCostByLevel?: number[];
  cooldownByLevel?: number[];
  castPoint?: number;
  castRangeByLevel?: number[];
  damageType?: string;
}

const heroDir = "scripts/npc/heroes/";
const defaults = asKV(asKV(parseKV(read(`${heroDir}npc_dota_hero_base.txt`)).DOTAHeroes).npc_dota_hero_base);
const heroes: Record<string, Record<string, number>> = {};
const abilities: Record<string, GameAbility> = {};

for (const file of [...files.keys()].filter((f) => /^scripts\/npc\/heroes\/npc_dota_hero_\w+\.txt$/.test(f))) {
  const unit = path.basename(file, ".txt");
  if (unit === "npc_dota_hero_base" || unit === "npc_dota_hero_target_dummy") continue;
  const root = parseKV(read(file));
  const own = asKV(asKV(root.DOTAHeroes)[unit]);
  if (!Object.keys(own).length) continue;
  const merged = { ...defaults, ...own };
  const stats: Record<string, number> = {};
  for (const [field, key] of Object.entries(HERO_FIELDS)) {
    const n = Number(merged[key]);
    if (merged[key] !== undefined && Number.isFinite(n)) stats[field] = Math.round(n * 10000) / 10000;
  }
  heroes[unit.replace("npc_dota_hero_", "")] = stats;

  for (const [key, def] of Object.entries(findKey(root, "AbilityDefinitions") ?? {})) {
    const d = asKV(def);
    const values = asKV(d.AbilityValues);
    const get = (k: string) => numbers(d[k] ?? values[k]);

    const all: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(values)) if (numbers(v).length) all[k.toLowerCase()] = numbers(v);
    for (const k of TOP_VALUES) if (get(k).length) all[k.toLowerCase()] = get(k);

    // Mana, cooldown e alcance zerados costumam significar "outro mecanismo" (cargas etc.): ficam com a reserva.
    const mana = positive(get("AbilityManaCost"));
    const cooldown = positive(get("AbilityCooldown"));
    // Valores enormes (999999) significam "global/sem limite" e não servem como alcance.
    const castRange = positive(get("AbilityCastRange")).filter((r) => r < 20000);
    const castPoint = get("AbilityCastPoint")[0];
    const damageType = typeof d.AbilityUnitDamageType === "string" ? DAMAGE_TYPES[d.AbilityUnitDamageType] : undefined;
    const entry: GameAbility = {
      ...(Object.keys(all).length && { values: all }),
      ...(mana.length && { manaCostByLevel: mana }),
      ...(cooldown.length && { cooldownByLevel: cooldown }),
      ...(castPoint !== undefined && { castPoint }),
      ...(castRange.length && { castRangeByLevel: castRange }),
      ...(damageType && { damageType }),
    };
    if (Object.keys(entry).length) abilities[key] = entry;
  }
}

if (Object.keys(heroes).length < 110) throw new Error(`Só ${Object.keys(heroes).length} heróis lidos; nada foi gravado.`);

const meta = {
  source: "Dota 2 instalado (pak01_dir.vpk, somente leitura)",
  gameFilesDate: fs.statSync(path.join(dir, "pak01_dir.vpk")).mtime.toISOString(),
};
const out = path.join(process.cwd(), "src/data/vpk");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "heroes.json"), JSON.stringify({ ...meta, heroes }, null, 1) + "\n");
fs.writeFileSync(path.join(out, "abilities.json"), JSON.stringify({ ...meta, abilities }, null, 1) + "\n");
console.log(`VPK: ${Object.keys(heroes).length} heróis e ${Object.keys(abilities).length} habilidades → src/data/vpk/`);
