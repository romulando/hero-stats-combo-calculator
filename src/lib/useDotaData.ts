"use client";
// Carrega /api/dota uma única vez, guarda em localStorage e aplica os ajustes finos.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AbilityDef, Hero } from "@/types/dota";
import type { DotaDataPayload, GameInfo } from "@/lib/normalize";
import { applyOverrides } from "@/data/abilitiesData";
import { PAYLOAD_SCHEMA } from "@/lib/payloadSchema";
import { applyDotaConstants } from "@/lib/dotaMath";

// Chave fixa: a validade do cache é decidida pelo PAYLOAD_SCHEMA gravado no próprio payload.
const STORAGE_KEY = "dota-calc:data";
const OLD_KEYS = ["dota-calc:data:v1", "dota-calc:data:v2", "dota-calc:data:v3"];
const TTL_MS = 12 * 60 * 60 * 1000;

interface Stored {
  savedAt: number;
  payload: DotaDataPayload;
}

function readCache(): DotaDataPayload | null {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k); // libera o espaço dos formatos antigos
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (Date.now() - stored.savedAt > TTL_MS) return null;
    if (stored.payload?.schema !== PAYLOAD_SCHEMA) return null; // formato antigo: baixa de novo
    return stored.payload;
  } catch {
    return null;
  }
}

function writeCache(payload: DotaDataPayload) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: Date.now(), payload } satisfies Stored));
  } catch {
    // Cota do localStorage cheia: segue só com o cache em memória.
  }
}

export interface DotaData {
  heroes: Hero[];
  abilities: Map<string, AbilityDef>;
  heroAbilities: Record<string, string[]>;
  source: DotaDataPayload["source"] | "cache";
  fetchedAt: string;
  liquipediaFetchedAt: string;
  game?: GameInfo;
}

export function useDotaData() {
  const [payload, setPayload] = useState<DotaDataPayload | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (mode: "normal" | "tudo" | "jogo" = "normal") => {
    setLoading(true);
    setError(null);
    // Com cache local: mostra na hora e revalida em segundo plano (pega atualizações da Liquipedia sem esperar 12h).
    const force = mode !== "normal";
    const cached = force ? null : readCache();
    if (cached) {
      setPayload(cached);
      setFromCache(true);
      setLoading(false);
    }
    try {
      const url = mode === "tudo" ? "/api/dota?refresh=1" : mode === "jogo" ? "/api/dota?game=1" : "/api/dota";
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as DotaDataPayload;
      const changed =
        !cached ||
        cached.liquipediaFetchedAt !== data.liquipediaFetchedAt ||
        cached.game?.readAt !== data.game?.readAt ||
        cached.source !== data.source ||
        force;
      if (changed) {
        setPayload(data);
        setFromCache(false);
      }
      writeCache(data);
    } catch (err) {
      if (!cached) setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const data = useMemo<DotaData | null>(() => {
    if (!payload) return null;
    applyDotaConstants(payload.constants); // conversões de atributo do patch (Liquipedia)
    const abilities = new Map<string, AbilityDef>();
    for (const [key, ab] of Object.entries(payload.abilities)) abilities.set(key, applyOverrides(ab as AbilityDef));
    return {
      heroes: payload.heroes,
      abilities,
      heroAbilities: payload.heroAbilities,
      source: fromCache ? "cache" : payload.source,
      fetchedAt: payload.fetchedAt,
      liquipediaFetchedAt: payload.liquipediaFetchedAt,
      game: payload.game,
    };
  }, [payload, fromCache]);

  return { data, loading, error, reload: () => load("tudo"), readGame: () => load("jogo") };
}
