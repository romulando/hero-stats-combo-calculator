"use client";
import { useMemo, useState } from "react";
import type { Hero, PrimaryAttr } from "@/types/dota";
import { ATTR_COLOR, ATTR_LABEL } from "@/lib/format";
import { MAPPED_HEROES } from "@/data/abilitiesData";
import { AttrIcon, HeroPortrait } from "./ui";
import { searchKey } from "@/data/heroAliases";

const FILTERS: (PrimaryAttr | "mapped")[] = ["str", "agi", "int", "all", "mapped"];
const mapped = new Set<string>(MAPPED_HEROES);

export function HeroList({
  heroes,
  selected,
  onSelect,
}: {
  heroes: Hero[];
  selected: string | null;
  onSelect: (shortName: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<PrimaryAttr | "mapped" | null>(null);

  // Índice de busca: nome, nome interno e apelidos (ex.: "sf", "nevermore" → Shadow Fiend), sem acento/pontuação.
  const searchIndex = useMemo(
    () =>
      new Map(
        heroes.map((h) => [
          h.id,
          { name: searchKey(h.localized_name), aliases: [h.shortName, ...(h.aliases ?? [])].map(searchKey) },
        ]),
      ),
    [heroes],
  );

  const visible = useMemo(() => {
    const q = searchKey(query);
    const scored: { hero: Hero; score: number }[] = [];
    for (const h of heroes) {
      if (filter === "mapped" && !mapped.has(h.shortName)) continue;
      if (filter && filter !== "mapped" && h.primary_attr !== filter) continue;
      if (!q) {
        scored.push({ hero: h, score: 0 });
        continue;
      }
      const idx = searchIndex.get(h.id)!;
      // 0 = apelido exato (sf, qop) · 1 = nome começa com · 2 = apelido começa com · 3 = contém
      const score = idx.aliases.includes(q) || idx.name === q
        ? 0
        : idx.name.startsWith(q)
          ? 1
          : idx.aliases.some((a) => a.startsWith(q))
            ? 2
            : idx.name.includes(q) || (q.length >= 3 && idx.aliases.some((a) => a.includes(q)))
              ? 3
              : -1;
      if (score >= 0) scored.push({ hero: h, score });
    }
    return scored.sort((a, b) => a.score - b.score).map((s) => s.hero);
  }, [heroes, query, filter, searchIndex]);

  return (
    <div className="panel flex h-full flex-col overflow-hidden">
      <div className="space-y-3 border-b border-ink-700 p-3">
        <div className="flex items-baseline justify-between">
          <h2 className="panel-title">Heróis</h2>
          <span className="text-xs text-fog">
            {visible.length}/{heroes.length}
          </span>
        </div>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar herói ou apelido (sf, qop, wk)…"
          className="w-full rounded-md border border-ink-600 bg-ink-900 px-3 py-2 text-sm placeholder:text-fog focus:border-dota-gold focus:outline-none"
        />
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => {
            const active = filter === f;
            const color = f === "mapped" ? "var(--color-dota-gold)" : ATTR_COLOR[f];
            return (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(active ? null : f)}
                className="flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  color: active ? "#0b0d12" : color,
                  background: active ? color : "transparent",
                  boxShadow: `inset 0 0 0 1px ${color}`,
                }}
              >
                {f !== "mapped" && !active && <AttrIcon attr={f} size={7} />}
                {f === "mapped" ? "★ Mapeados" : ATTR_LABEL[f]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="scroll-thin grid min-h-0 flex-1 auto-rows-max grid-cols-3 content-start gap-2 overflow-y-auto p-3 sm:grid-cols-4 lg:grid-cols-3">
        {visible.map((h) => {
          const isSel = h.shortName === selected;
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => onSelect(h.shortName)}
              title={`${h.localized_name} — ${ATTR_LABEL[h.primary_attr]}`}
              className={`group relative aspect-video overflow-hidden rounded-md text-left ring-1 transition-all ${
                isSel ? "ring-2 ring-dota-gold" : "ring-ink-700 hover:ring-ink-500"
              }`}
            >
              <HeroPortrait
                hero={h}
                className={`absolute inset-0 h-full w-full transition-all duration-300 ${
                  isSel ? "" : "brightness-75 saturate-75 group-hover:brightness-100 group-hover:saturate-100"
                }`}
              />
              <div className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/95 to-transparent px-1.5 pt-4 pb-1">
                <AttrIcon attr={h.primary_attr} size={6} />
                <span className="truncate text-[10.5px] font-semibold leading-tight">{h.localized_name}</span>
              </div>
              {mapped.has(h.shortName) && (
                <span className="absolute top-1 right-1 text-[10px] text-dota-gold drop-shadow" title="Habilidades mapeadas">
                  ★
                </span>
              )}
            </button>
          );
        })}
        {visible.length === 0 && <p className="col-span-full py-8 text-center text-sm text-fog">Nenhum herói encontrado.</p>}
      </div>
    </div>
  );
}
