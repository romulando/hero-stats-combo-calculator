// Dados da Liquipedia sempre disponíveis e atualizados sozinhos. SÓ SERVIDOR.
//
// getLiquipediaData() responde na hora com o melhor dado que tiver:
//   memória → .cache/liquipedia.json (disco, sobrevive a reinícios) → src/data/liquipedia/*.json (reserva do repositório)
// Se o dado tiver mais de 24h, busca a Liquipedia de novo EM SEGUNDO PLANO (4 requisições) e grava em memória e no disco.
// Assim, uma mudança na Liquipedia (ex.: força base 19 → 18) aparece sozinha em até 24h, ou na hora com ↻ Atualizar.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import bundledHeroes from "@/data/liquipedia/heroes.json";
import bundledAbilities from "@/data/liquipedia/abilities.json";
import bundledConstants from "@/data/liquipedia/constants.json";
import { scrapeLiquipedia, type LiquipediaData } from "./liquipedia";

export const LIQUIPEDIA_TTL_MS = 24 * 60 * 60 * 1000; // atualiza 1x por dia
const RETRY_AFTER_FAILURE_MS = 30 * 60 * 1000; // falhou: tenta de novo em 30 min
const MIN_FORCED_INTERVAL_MS = 10 * 60 * 1000; // ↻ Atualizar: no máximo 1 busca a cada 10 min
const CACHE_FILE = path.join(process.cwd(), ".cache", "liquipedia.json");

type HeroRef = { name: string; localized_name: string };

let memory: LiquipediaData | null = null;
let refreshing: Promise<void> | null = null;
/** Próxima busca automática permitida (evita insistir quando a Liquipedia falha). */
let nextAutoAttempt = 0;
let lastForced = 0;

/** Reserva embutida no repositório (gerada por npm run scrape:liquipedia). */
function bundled(): LiquipediaData {
  return {
    source: bundledHeroes.source,
    license: bundledHeroes.license,
    fetchedAt: bundledHeroes.fetchedAt,
    heroes: bundledHeroes.heroes as LiquipediaData["heroes"],
    abilities: bundledAbilities.abilities as LiquipediaData["abilities"],
    constants: bundledConstants.constants as LiquipediaData["constants"],
  };
}

async function readDiskCache(): Promise<LiquipediaData | null> {
  try {
    const data = JSON.parse(await readFile(CACHE_FILE, "utf8")) as LiquipediaData;
    return data.heroes && data.abilities && data.constants ? data : null;
  } catch {
    return null;
  }
}

const age = (d: LiquipediaData) => Date.now() - new Date(d.fetchedAt).getTime();
const newest = (...list: (LiquipediaData | null)[]) =>
  list.filter((d): d is LiquipediaData => !!d).sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0];

function refresh(heroes: HeroRef[]): Promise<void> {
  if (refreshing) return refreshing;
  nextAutoAttempt = Date.now() + RETRY_AFTER_FAILURE_MS;
  refreshing = (async () => {
    try {
      const { data, missing } = await scrapeLiquipedia(heroes, (m) => console.log(`[liquipedia] ${m}`));
      memory = data;
      await mkdir(path.dirname(CACHE_FILE), { recursive: true });
      await writeFile(CACHE_FILE, JSON.stringify(data));
      console.log(
        `[liquipedia] atualizado: ${Object.keys(data.heroes).length} heróis, ${Object.keys(data.abilities).length} habilidades` +
          (missing.length ? ` (sem página: ${missing.join(", ")})` : ""),
      );
    } catch (err) {
      console.warn("[liquipedia] falha ao atualizar, mantendo os dados atuais (nova tentativa em 30 min):", (err as Error).message);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/**
 * Dados da Liquipedia para montar o payload.
 * `force` (botão ↻ Atualizar): espera a busca terminar, se a última tentativa tiver mais de 10 min.
 */
export async function getLiquipediaData(heroes: HeroRef[], { force = false } = {}): Promise<LiquipediaData> {
  if (!memory) memory = newest(await readDiskCache(), bundled());

  const now = Date.now();
  if (force && now - lastForced > MIN_FORCED_INTERVAL_MS) {
    lastForced = now;
    await refresh(heroes);
  } else if (age(memory) > LIQUIPEDIA_TTL_MS && now >= nextAutoAttempt) {
    void refresh(heroes); // em segundo plano: a resposta atual usa o dado que já temos
  }
  return memory;
}
