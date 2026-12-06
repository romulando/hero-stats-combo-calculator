"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AbilityStep, TargetSettings } from "@/types/dota";
import { useDotaData } from "@/lib/useDotaData";
import { computeHeroStats, DEFAULT_TARGET } from "@/lib/dotaMath";
import { createAbilityStep, createBasicAttackStep, suggestedAbilityLevel } from "@/lib/combo";
import { ATTACK, COMBO_PRESETS } from "@/data/comboPresets";
import { HeroList } from "./HeroList";
import { AttributeCards, HeroHeader, LevelSelector, ProgressionTable, StatsGrid } from "./HeroStatsPanel";
import { ComboBuilder } from "./ComboBuilder";

const UI_KEY = "dota-calc:ui:v1";
const DEFAULT_HERO = "lina";

interface UiState {
  hero: string;
  level: number;
  /** Almas do Necromastery (só Shadow Fiend). */
  souls: number;
  cancelBackswing: boolean;
  target: TargetSettings;
  combos: Record<string, AbilityStep[]>;
}

const DEFAULT_UI: UiState = { hero: DEFAULT_HERO, level: 12, souls: 0, cancelBackswing: true, target: DEFAULT_TARGET, combos: {} };

export function CalculatorApp() {
  const { data, loading, error, reload, readGame } = useDotaData();
  const [ui, setUi] = useState<UiState>(DEFAULT_UI);
  const [restored, setRestored] = useState(false);

  // Restaura a última sessão (herói, nível, combos e alvo).
  useEffect(() => {
    try {
      const saved = localStorage.getItem(UI_KEY);
      const restoredUi: UiState = saved ? { ...DEFAULT_UI, ...(JSON.parse(saved) as Partial<UiState>) } : DEFAULT_UI;
      // Link direto: ?hero=alchemist abre o app nesse herói.
      const heroParam = new URLSearchParams(window.location.search).get("hero");
      setUi(heroParam ? { ...restoredUi, hero: heroParam } : restoredUi);
    } catch {
      /* ignora estado corrompido */
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    try {
      localStorage.setItem(UI_KEY, JSON.stringify(ui));
    } catch {
      /* sem espaço */
    }
  }, [ui, restored]);

  const hero = useMemo(() => data?.heroes.find((h) => h.shortName === ui.hero) ?? data?.heroes[0] ?? null, [data, ui.hero]);
  // Necromastery: Liquipedia primeiro, dotaconstants como reserva.
  const necro = hero?.shortName === "nevermore" ? data?.abilities.get("nevermore_necromastery") : undefined;
  const maxSouls = necro?.lqTraits?.["Max Stacks"]?.[0] ?? necro?.attribs.necromastery_max_souls?.[0] ?? 0;
  const damagePerSoul =
    necro?.lqTraits?.["Attack Damage Bonus per Stack"]?.[0] ?? necro?.attribs.necromastery_damage_per_soul?.[0] ?? 0;
  const souls = Math.min(ui.souls, maxSouls);
  const stats = useMemo(
    () => (hero ? { ...computeHeroStats(hero, ui.level, 0, souls * damagePerSoul), souls } : null),
    [hero, ui.level, souls, damagePerSoul],
  );
  const heroAbilities = useMemo(
    () =>
      hero && data
        ? (data.heroAbilities[hero.shortName] ?? []).map((k) => data.abilities.get(k)).filter((a) => a !== undefined)
        : [],
    [hero, data],
  );

  const steps = hero ? (ui.combos[hero.shortName] ?? []) : [];
  const setSteps = useCallback(
    (updater: (prev: AbilityStep[]) => AbilityStep[]) => {
      if (!hero) return;
      setUi((prev) => ({ ...prev, combos: { ...prev.combos, [hero.shortName]: updater(prev.combos[hero.shortName] ?? []) } }));
    },
    [hero],
  );

  const loadPreset = useCallback(() => {
    if (!hero || !stats || !data) return;
    const preset = COMBO_PRESETS[hero.shortName];
    if (!preset) return;
    const built = preset.flatMap((key) => {
      if (key === ATTACK) return [createBasicAttackStep(stats)];
      const ab = data.abilities.get(key);
      return ab ? [createAbilityStep(ab, suggestedAbilityLevel(ab, stats.level))] : [];
    });
    setSteps(() => built);
  }, [hero, stats, data, setSteps]);

  // Primeiro acesso: já abre com um combo de exemplo.
  useEffect(() => {
    if (restored && data && hero && stats && Object.keys(ui.combos).length === 0 && COMBO_PRESETS[hero.shortName]) loadPreset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, data]);

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-5">
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-dota-red">Dota 2</p>
          <h1 className="font-display text-2xl font-bold tracking-wide text-bone sm:text-3xl">Hero Stats &amp; Combo Calculator</h1>
        </div>
        {data && (
          <div className="flex items-center gap-3 text-xs text-fog">
            <span className="flex items-center gap-1.5">
              {data.game && (
                <>
                  <span
                    className={data.game.error || data.game.origin === "reserva" ? "text-amber-400" : "text-dota-gold"}
                    title={data.game.error ?? `Arquivos do Dota de ${new Date(data.game.gameFilesDate).toLocaleString("pt-BR")}`}
                  >
                    {data.game.error
                      ? "Jogo não lido, usando dados salvos"
                      : data.game.origin === "reserva"
                        ? "Jogo: dados salvos"
                        : `Jogo · ${new Date(data.game.readAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`}
                  </span>
                  <span className="text-ink-500">|</span>
                </>
              )}
              <span className={`h-2 w-2 rounded-full ${data.source === "snapshot" ? "bg-amber-400" : "bg-agi"}`} />
              <span title="Liquipedia: fonte principal (status, habilidades, constantes); atualiza sozinha a cada 24h">
                Liquipedia · {new Date(data.liquipediaFetchedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </span>
              <span className="text-ink-500">|</span>
              <span title="OpenDota/dotaconstants: lista de heróis, habilidades e reservas">
                OpenDota {data.source === "live" ? "ao vivo" : data.source === "cache" ? "(cache local)" : "(snapshot offline)"} ·{" "}
                {new Date(data.fetchedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
              </span>
            </span>
            <button
              type="button"
              onClick={readGame}
              title="Procura o Dota instalado e lê os dados de novo (somente leitura)"
              className="rounded px-2 py-1 text-dota-gold ring-1 ring-dota-gold/40 hover:bg-dota-gold/15 disabled:opacity-50"
              disabled={loading}
            >
              Ler dados do jogo
            </button>
            <button
              type="button"
              onClick={reload}
              title="Busca de novo jogo, OpenDota e Liquipedia (a Liquipedia no máximo 1x a cada 10 min)"
              className="rounded px-2 py-1 text-mist ring-1 ring-ink-600 hover:text-bone disabled:opacity-50"
              disabled={loading}
            >
              ↻ Atualizar
            </button>
          </div>
        )}
      </header>

      {loading && !data && (
        <div className="panel grid h-[60vh] place-items-center">
          <div className="text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-ink-600 border-t-dota-red" />
            <p className="mt-3 font-display text-sm tracking-widest text-mist">Carregando heróis…</p>
          </div>
        </div>
      )}
      {error && !data && (
        <div className="panel p-6 text-center">
          <p className="text-physical">Falha ao carregar dados: {error}</p>
          <button type="button" onClick={reload} className="mt-3 rounded bg-dota-red px-3 py-1.5 text-sm font-semibold">
            Tentar novamente
          </button>
        </div>
      )}

      {data && hero && stats && (
        <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
          <aside className="h-[420px] lg:sticky lg:top-4 lg:h-[calc(100vh-2rem)]">
            <HeroList heroes={data.heroes} selected={hero.shortName} onSelect={(h) => setUi((p) => ({ ...p, hero: h }))} />
          </aside>

          <main className="min-w-0 space-y-4">
            <HeroHeader hero={hero} />
            <LevelSelector level={ui.level} onChange={(l) => setUi((p) => ({ ...p, level: l }))} />
            <AttributeCards hero={hero} stats={stats} />
            <StatsGrid hero={hero} stats={stats} />
            <ProgressionTable hero={hero} level={ui.level} onSelect={(l) => setUi((p) => ({ ...p, level: l }))} />

            {COMBO_PRESETS[hero.shortName] && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={loadPreset}
                  className="rounded-md bg-dota-gold/15 px-3 py-1.5 text-xs font-semibold text-dota-gold ring-1 ring-dota-gold/40 hover:bg-dota-gold/25"
                >
                  ★ Carregar combo sugerido
                </button>
              </div>
            )}
            <ComboBuilder
              hero={hero}
              stats={stats}
              heroAbilities={heroAbilities}
              allAbilities={data.abilities}
              steps={steps}
              setSteps={setSteps}
              cancelBackswing={ui.cancelBackswing}
              setCancelBackswing={(v) => setUi((p) => ({ ...p, cancelBackswing: v }))}
              target={ui.target}
              setTarget={(t) => setUi((p) => ({ ...p, target: t }))}
              souls={
                maxSouls > 0
                  ? { souls, max: maxSouls, damagePerSoul, onChange: (v) => setUi((p) => ({ ...p, souls: v })) }
                  : undefined
              }
            />
          </main>
        </div>
      )}

      <footer className="mt-6 border-t border-ink-800 pt-3 text-center text-[11px] text-fog">
        Dados de heróis e habilidades: arquivos do Dota 2 instalado, com OpenDota / dotaconstants como reserva · Backswing
        e constantes:{" "}
        <a href="https://liquipedia.net/dota2" target="_blank" rel="noreferrer" className="text-mist underline hover:text-bone">
          Liquipedia
        </a>{" "}
        (CC-BY-SA 3.0) · Dota 2 é marca da Valve.
      </footer>
    </div>
  );
}
