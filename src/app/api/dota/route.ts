// GET /api/dota — heróis + habilidades normalizados.
// Busca dados ao vivo (OpenDota + dotaconstants) e cai no snapshot local se falhar.
import { NextResponse } from "next/server";
import { buildPayload, type DotaDataPayload, type RawAbility, type RawHero } from "@/lib/normalize";
import { PAYLOAD_SCHEMA } from "@/lib/payloadSchema";
import snapshotHeroes from "@/data/snapshot/heroes.json";
import snapshotAbilities from "@/data/snapshot/abilities.json";
import snapshotHeroAbilities from "@/data/snapshot/hero_abilities.json";

const HERO_STATS_URL = "https://api.opendota.com/api/heroStats";
const CONSTANTS_URL = "https://raw.githubusercontent.com/odota/dotaconstants/master/build";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h

let memoryCache: { payload: DotaDataPayload; expires: number } | null = null;

async function getJson<T>(url: string): Promise<T> {
  // no-store: o abilities.json passa de 2 MB (limite do data cache do Next); o cache fica em memória.
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function loadLive(): Promise<DotaDataPayload> {
  const [heroes, abilities, heroAbilities] = await Promise.all([
    getJson<RawHero[]>(HERO_STATS_URL),
    getJson<Record<string, RawAbility>>(`${CONSTANTS_URL}/abilities.json`),
    getJson<Record<string, { abilities?: string[] }>>(`${CONSTANTS_URL}/hero_abilities.json`),
  ]);
  if (!Array.isArray(heroes) || heroes.length < 100) throw new Error("heroStats incompleto");
  return buildPayload(heroes, abilities, heroAbilities, "live");
}

function loadSnapshot(): DotaDataPayload {
  return buildPayload(
    snapshotHeroes as unknown as RawHero[],
    snapshotAbilities as unknown as Record<string, RawAbility>,
    snapshotHeroAbilities as Record<string, string[]>,
    "snapshot",
  );
}

export async function GET(request: Request) {
  const forceSnapshot = new URL(request.url).searchParams.get("source") === "snapshot";

  // Só reaproveita o cache em memória se ele foi montado com o formato atual do payload.
  if (!forceSnapshot && memoryCache && memoryCache.expires > Date.now() && memoryCache.payload.schema === PAYLOAD_SCHEMA) {
    return respond(memoryCache.payload);
  }

  let payload: DotaDataPayload;
  if (forceSnapshot) {
    payload = loadSnapshot();
  } else {
    try {
      payload = await loadLive();
      memoryCache = { payload, expires: Date.now() + CACHE_TTL_MS };
    } catch (err) {
      console.warn("[api/dota] falha ao buscar dados ao vivo, usando snapshot:", (err as Error).message);
      payload = loadSnapshot();
      memoryCache = { payload, expires: Date.now() + 10 * 60 * 1000 }; // tenta de novo em 10 min
    }
  }
  return respond(payload);
}

function respond(payload: DotaDataPayload) {
  // no-store: o cliente já guarda o payload no localStorage (validado pelo PAYLOAD_SCHEMA) e o servidor em memória.
  // Cache HTTP aqui fazia o navegador reaproveitar respostas antigas (até 24h) depois de mudanças no formato.
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
