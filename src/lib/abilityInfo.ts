// Extrai alcance de conjuração e área de efeito dos atributos crus da habilidade.
import type { AbilityDef } from "@/types/dota";
import { valueAtLevel } from "./dotaMath";

export interface AbilityRangeInfo {
  label: string;
  value: string;
  /** Até onde a magia realmente chega, quando passa do alcance de conjuração (ex.: Earth Spike 650 → 925). */
  reach?: number;
  reachHint?: string;
}

const AOE_PRIORITY = ["area_of_effect", "radius", "aoe", "aoe_radius"];
const AOE_EXCLUDED =
  /vision|sight|search|leash|roaming|spawn|collision|vector|tree|max_|min_|bonus|proximity|free_pathing|soul_collection|half|speed_aoe|ramp|attack_radius|cast_radius|start_radius|grow/;
const RANGE_EXCLUDED = /min|max|bonus|attack|cast|vision|break|search|leash|self/;
const REACH_EXCLUDED =
  /knockback|pull|break|hop|cleave|vision|min_|max_|give_up|vector|leap|jump|shard|end_distance|spawn|fish|ghostship|shackle|fake|projectile_body|drain|drag|restoration|splash|bonus|scepter/;

/**
 * Alcance real de magias em linha/projétil, que pode passar do alcance de conjuração:
 * - `length_buffer` soma ao alcance (Earth Spike do Lion: 650 + 275 = 925);
 * - `length`, `travel_distance`, `*_distance` ou `*_range` do projétil dão o comprimento total.
 */
function lineReach(ability: AbilityDef, level: number, castRange: number): { reach: number; hint: string } | null {
  const a = ability.attribs;
  if (a.length_buffer) {
    const buffer = valueAtLevel(a.length_buffer, level);
    if (buffer > 0) return { reach: castRange + buffer, hint: `${castRange} de conjuração + ${buffer} de extensão (length_buffer)` };
  }
  const key =
    ["length", "travel_distance"].find((k) => a[k]) ??
    Object.keys(a).find((k) => (k.endsWith("_distance") || k.endsWith("_range")) && k !== "abilitycastrange" && !REACH_EXCLUDED.test(k) && !/cast|attack|search|leash/.test(k));
  if (!key) return null;
  const reach = valueAtLevel(a[key], level);
  return reach > castRange ? { reach, hint: `Comprimento total da magia (${key})` } : null;
}

/** Alcance de conjuração no nível (ou distância de habilidades sem alvo, ex.: Shadowraze). */
export function castRangeInfo(ability: AbilityDef, level: number): AbilityRangeInfo | null {
  if (ability.isPassive) return null;
  const castRange = ability.attribs.abilitycastrange;
  if (castRange) {
    const v = valueAtLevel(castRange, level);
    if (v > 0) {
      const line = lineReach(ability, level, v);
      return { label: "Alcance", value: String(v), reach: line?.reach, reachHint: line?.hint };
    }
    // Alcance 0 em magia com alvo = global (ex.: Sun Strike); ignora saltos instantâneos.
    const targeted =
      ability.behaviors.some((b) => b === "Point Target" || b === "Unit Target") &&
      !ability.behaviors.includes("Instant Cast");
    if (targeted) return { label: "Alcance", value: "Global" };
  }
  const distKey = Object.keys(ability.attribs).find((k) => k.endsWith("_range") && !RANGE_EXCLUDED.test(k));
  if (distKey) {
    const v = valueAtLevel(ability.attribs[distKey], level);
    if (v > 0) return { label: "Distância", value: String(v) };
  }
  return null;
}

/** Raio da área de efeito no nível (ou largura, para ondas como Dragon Slave). */
export function aoeInfo(ability: AbilityDef, level: number): AbilityRangeInfo | null {
  const keys = Object.keys(ability.attribs).filter((k) => !k.startsWith("__"));
  const key =
    AOE_PRIORITY.find((k) => keys.includes(k)) ??
    keys.find((k) => (k.endsWith("_radius") || k.endsWith("_aoe") || k.includes("aoe_radius")) && !AOE_EXCLUDED.test(k));
  if (key) {
    const v = valueAtLevel(ability.attribs[key], level);
    if (v > 0) return { label: "AoE", value: String(v) };
  }
  const widthStart = keys.find((k) => /width(_initial|_start)?$/.test(k) && !/end/.test(k));
  if (widthStart) {
    const start = valueAtLevel(ability.attribs[widthStart], level);
    const endKey = keys.find((k) => /width_end$/.test(k));
    const end = endKey ? valueAtLevel(ability.attribs[endKey], level) : 0;
    if (start > 0) return { label: "Largura", value: end > 0 && end !== start ? `${start}→${end}` : String(start) };
  }
  return null;
}
