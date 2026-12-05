// GET /api/dota — heróis + habilidades normalizados.
// - OpenDota + dotaconstants: lista de heróis, habilidades e reservas (cache em memória de 6h; falhou → snapshot local).
// - Liquipedia: fonte principal dos números (status, mana, CD, dano, tempos, constantes), atualizada sozinha a cada 24h
//   em segundo plano (src/lib/liquipediaCache.ts).
// - Jogo instalado (VPK): vale mais que os dois; lido no `npm run dev`/`start` e pelo botão (src/lib/vpkCache.ts).
// ?game=1 (botão "Ler dados do jogo"): relê só o Dota instalado.
// ?refresh=1 (botão ↻ Atualizar): busca tudo de novo (a Liquipedia no máximo 1x a cada 10 min).
// ?source=snapshot: força o snapshot offline do OpenDota.
import { NextResponse } from "next/server";
import { buildPayload, type DotaDataPayload, type RawAbility, type RawHero } from "@/lib/normalize";
import { getLiquipediaData } from "@/lib/liquipediaCache";
import { PAYLOAD_SCHEMA } from "@/lib/payloadSchema";
import { getVpkData } from "@/lib/vpkCache";
import snapshotHeroes from "@/data/snapshot/heroes.json";
import snapshotAbilities from "@/data/snapshot/abilities.json";
import snapshotHeroAbilities from "@/data/snapshot/hero_abilities.json";

const HERO_STATS_URL = "https://api.opendota.com/api/heroStats";
const CONSTANTS_URL = "https://raw.githubusercontent.com/odota/dotaconstants/master/build";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h

interface RawData {
  heroes: RawHero[];
  abilities: Record<string, RawAbility>;
  heroAbilities: Record<string, string[] | { abilities?: string[] }>;
  source: DotaDataPayload["source"];
}

let rawCache: { data: RawData; expires: number } | null = null;
/** Payload montado, reaproveitado enquanto os dados crus e a versão da Liquipedia forem os mesmos. */
let payloadCache: { raw: RawData; liquipediaFetchedAt: string; gameReadAt: string; payload: DotaDataPayload } | null = null;

async function getJson<T>(url: string): Promise<T> {
  // no-store: o abilities.json passa de 2 MB (limite do data cache do Next); o cache fica em memória.
  const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json() as Promise<T>;
}

async function loadLive(): Promise<RawData> {
  const [heroes, abilities, heroAbilities] = await Promise.all([
    getJson<RawHero[]>(HERO_STATS_URL),
    getJson<Record<string, RawAbility>>(`${CONSTANTS_URL}/abilities.json`),
    getJson<Record<string, { abilities?: string[] }>>(`${CONSTANTS_URL}/hero_abilities.json`),
  ]);
  if (!Array.isArray(heroes) || heroes.length < 100) throw new Error("heroStats incompleto");
  return { heroes, abilities, heroAbilities, source: "live" };
}

function loadSnapshot(): RawData {
  return {
    heroes: snapshotHeroes as unknown as RawHero[],
    abilities: snapshotAbilities as unknown as Record<string, RawAbility>,
    heroAbilities: snapshotHeroAbilities as Record<string, string[]>,
    source: "snapshot",
  };
}

async function getRawData(force: boolean): Promise<RawData> {
  if (!force && rawCache && rawCache.expires > Date.now()) return rawCache.data;
  try {
    const data = await loadLive();
    rawCache = { data, expires: Date.now() + CACHE_TTL_MS };
    return data;
  } catch (err) {
    console.warn("[api/dota] falha ao buscar dados ao vivo, usando snapshot:", (err as Error).message);
    const data = loadSnapshot();
    rawCache = { data, expires: Date.now() + 10 * 60 * 1000 }; // tenta de novo em 10 min
    return data;
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const force = params.get("refresh") === "1";
  const raw = params.get("source") === "snapshot" ? loadSnapshot() : await getRawData(force);
  const lq = await getLiquipediaData(raw.heroes, { force });
  const game = getVpkData({ force: force || params.get("game") === "1" });

  if (
    !payloadCache ||
    payloadCache.raw !== raw ||
    payloadCache.liquipediaFetchedAt !== lq.fetchedAt ||
    payloadCache.gameReadAt !== game.readAt ||
    payloadCache.payload.schema !== PAYLOAD_SCHEMA
  ) {
    payloadCache = {
      raw,
      liquipediaFetchedAt: lq.fetchedAt,
      gameReadAt: game.readAt,
      payload: buildPayload(raw.heroes, raw.abilities, raw.heroAbilities, raw.source, lq, game),
    };
  }
  // no-store: o cliente já guarda o payload no localStorage (validado pelo PAYLOAD_SCHEMA) e o servidor em memória.
  // Cache HTTP aqui fazia o navegador reaproveitar respostas antigas (até 24h) depois de mudanças no formato.
  const { origin, gameFilesDate, readAt, error } = game;
  return NextResponse.json({ ...payloadCache.payload, game: { origin, gameFilesDate, readAt, error } }, { headers: { "Cache-Control": "no-store" } });
}
