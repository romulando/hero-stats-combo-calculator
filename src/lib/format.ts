import type { DamageType, PrimaryAttr } from "@/types/dota";

export const fmt = (n: number, digits = 0) =>
  Number.isFinite(n) ? n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "—";

export const fmtSec = (n: number, digits = 2) => `${fmt(n, digits)}s`;

/** Tempo por ataque como no jogo: 2 casas, 5 na terceira sobe (1,065 → 1,07; 1,064 → 1,06). Só na exibição. */
export const fmtAttackTime = (n: number) => fmt(n + 1e-9, 2);

export const ATTR_LABEL: Record<PrimaryAttr, string> = {
  str: "Força",
  agi: "Agilidade",
  int: "Inteligência",
  all: "Universal",
};

export const ATTR_COLOR: Record<PrimaryAttr, string> = {
  str: "var(--color-str)",
  agi: "var(--color-agi)",
  int: "var(--color-int)",
  all: "var(--color-uni)",
};

export const DAMAGE_LABEL: Record<DamageType, string> = {
  magical: "Mágico",
  physical: "Físico",
  pure: "Puro",
};

export const DAMAGE_COLOR: Record<DamageType, string> = {
  magical: "var(--color-magical)",
  physical: "var(--color-physical)",
  pure: "var(--color-pure)",
};

export const DAMAGE_TYPES: DamageType[] = ["magical", "physical", "pure"];
