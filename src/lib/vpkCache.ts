// Dados do jogo usados pelo app (SÓ servidor). Lidos no `npm run dev`/`start` e pelo botão "Ler dados do jogo".
//   .cache/vpk.json (última leitura boa) → src/data/vpk/*.json (reserva do repositório)
import fs from "node:fs";
import path from "node:path";
import { readVpkData, type VpkData } from "./vpk";
import reserveHeroes from "../data/vpk/heroes.json";
import reserveAbilities from "../data/vpk/abilities.json";

const FORMAT = 1;
const CACHE_FILE = path.join(process.cwd(), ".cache", "vpk.json");

export interface GameData extends VpkData {
  /** "lido": leitura desta máquina; "reserva": dados salvos no repositório. */
  origin: "lido" | "reserva";
  /** Por que a última tentativa de leitura falhou. */
  error?: string;
}

const reserve = (): VpkData => ({
  source: reserveHeroes.source,
  gameFilesDate: reserveHeroes.gameFilesDate,
  readAt: reserveHeroes.gameFilesDate,
  heroes: reserveHeroes.heroes as VpkData["heroes"],
  abilities: reserveAbilities.abilities as unknown as VpkData["abilities"],
});

/** Procura o Dota, lê e guarda em .cache/vpk.json. */
export function refreshVpkCache(): VpkData {
  const data = readVpkData();
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify({ format: FORMAT, data }));
  return data;
}

let memo: { mtime: number; data: VpkData } | null = null;

function cached(): VpkData | null {
  try {
    const mtime = fs.statSync(CACHE_FILE).mtimeMs;
    if (memo?.mtime !== mtime) {
      const stored = JSON.parse(fs.readFileSync(CACHE_FILE, "utf8")) as { format: number; data: VpkData };
      if (stored.format !== FORMAT) return null;
      memo = { mtime, data: stored.data };
    }
    return memo.data;
  } catch {
    return null;
  }
}

/** `force`: relê o jogo agora. Se falhar, segue com a última leitura boa e informa o erro. */
export function getVpkData({ force = false } = {}): GameData {
  let error: string | undefined;
  if (force) {
    try {
      return { ...refreshVpkCache(), origin: "lido" };
    } catch (err) {
      error = (err as Error).message;
      console.warn("[vpk] não foi possível ler o jogo:", error);
    }
  }
  const last = cached();
  return last ? { ...last, origin: "lido", error } : { ...reserve(), origin: "reserva", error };
}
