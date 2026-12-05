"use client";
import { useEffect, useMemo, useState } from "react";
import type { AbilityDef, AbilityStep, Hero, HeroLevelStats, TargetSettings } from "@/types/dota";
import { armorMultiplier, simulateCombo } from "@/lib/dotaMath";
import { cloneStep, createAbilityStep, createBasicAttackStep, suggestedAbilityLevel } from "@/lib/combo";
import { fmt } from "@/lib/format";
import { AbilityPalette, BasicAttackCard, type SoulsState } from "./AbilityPalette";
import { ComboSequence } from "./ComboSequence";
import { ComboSummary, ComboTimeline } from "./ComboSummary";
import { NumberField, Toggle } from "./ui";

interface Props {
  hero: Hero;
  stats: HeroLevelStats;
  heroAbilities: AbilityDef[];
  allAbilities: Map<string, AbilityDef>;
  steps: AbilityStep[];
  setSteps: (updater: (prev: AbilityStep[]) => AbilityStep[]) => void;
  cancelBackswing: boolean;
  setCancelBackswing: (v: boolean) => void;
  target: TargetSettings;
  setTarget: (t: TargetSettings) => void;
  /** Só para o Shadow Fiend. */
  souls?: SoulsState;
}

export function ComboBuilder({
  hero,
  stats,
  heroAbilities,
  allAbilities,
  steps,
  setSteps,
  cancelBackswing,
  setCancelBackswing,
  target,
  setTarget,
  souls,
}: Props) {
  const [levels, setLevels] = useState<Record<string, number>>({});
  const [showHidden, setShowHidden] = useState(false);

  // Ao trocar herói/nível, sugere o nível máximo possível de cada skill.
  useEffect(() => {
    setLevels(Object.fromEntries(heroAbilities.map((a) => [a.key, suggestedAbilityLevel(a, stats.level)])));
  }, [heroAbilities, stats.level]);

  const visibleAbilities = useMemo(() => {
    // Necromastery é "Hidden" nos dados, mas precisa aparecer por causa do contador de almas.
    const list = showHidden
      ? heroAbilities
      : heroAbilities.filter(
          (a) => !a.isHidden || a.damageSource !== "none" || hero.shortName === "invoker" || a.key === "nevermore_necromastery",
        );
    // Habilidades com dano primeiro, passivas por último.
    return [...list].sort((a, b) => Number(a.isPassive) - Number(b.isPassive));
  }, [heroAbilities, showHidden, hero.shortName]);
  const hiddenCount = heroAbilities.length - visibleAbilities.length;

  const result = useMemo(
    () => simulateCombo(steps, { hero, stats, abilities: allAbilities, cancelBackswing, target }),
    [steps, hero, stats, allAbilities, cancelBackswing, target],
  );

  const update = (id: string, patch: Partial<AbilityStep>) =>
    setSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));

  return (
    <section className="panel space-y-4 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="panel-title text-sm">Construtor de Combo</h2>
        <span className="text-xs text-fog">Herói nível {stats.level === 0 ? "Base" : stats.level}</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        {/* Coluna esquerda: alvo/configurações → ataque básico → habilidades */}
        <div className="space-y-4">
          <div className="space-y-3 rounded-lg bg-ink-900/60 p-3 ring-1 ring-ink-700">
            <Toggle
              checked={cancelBackswing}
              onChange={setCancelBackswing}
              label="Cortar Pós-Animação (Cancelar Backswing)"
              description={
                <>
                  Cada magia consome só o <b>cast point</b>; o backswing é cortado pelo próximo comando.
                  {result.backswingSavings > 0 && (
                    <span className="text-dota-gold"> Economia neste combo: {fmt(result.backswingSavings, 2)}s.</span>
                  )}
                </>
              }
            />
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-mist">Alvo</h3>
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label="Resist. mágica"
                  suffix="%"
                  value={Math.round(target.magicResist * 1000) / 10}
                  step={1}
                  onChange={(v) => setTarget({ ...target, magicResist: (v ?? 0) / 100 })}
                />
                <NumberField label="Armadura" value={target.armor} step={1} onChange={(v) => setTarget({ ...target, armor: v ?? 0 })} />
                <NumberField
                  label="Distância"
                  suffix="u"
                  value={target.distance}
                  step={50}
                  min={0}
                  onChange={(v) => setTarget({ ...target, distance: v ?? 0 })}
                />
              </div>
              <p className="mt-1.5 text-[11px] text-fog">
                Multiplicador físico: {fmt(armorMultiplier(target.armor) * 100, 1)}% · Mágico: {fmt((1 - target.magicResist) * 100, 1)}% · A
                distância define o tempo de viagem de projéteis.
              </p>
            </div>
          </div>

          <BasicAttackCard
            stats={stats}
            onAddAttack={(n) => setSteps((prev) => [...prev, ...Array.from({ length: n }, () => createBasicAttackStep(stats))])}
          />

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-mist">Habilidades</h3>
              {(hiddenCount > 0 || showHidden) && (
                <button type="button" onClick={() => setShowHidden(!showHidden)} className="text-[11px] text-dota-gold hover:underline">
                  {showHidden ? "Ocultar extras" : `Mostrar ${hiddenCount} oculta(s)`}
                </button>
              )}
            </div>
            <AbilityPalette
              abilities={visibleAbilities}
              souls={souls}
              levels={levels}
              onLevelChange={(key, l) => setLevels((p) => ({ ...p, [key]: l }))}
              onAdd={(ab) => setSteps((prev) => [...prev, createAbilityStep(ab, levels[ab.key] ?? 1)])}
            />
          </div>
        </div>

        {/* Coluna direita: sequência → resumo do combo */}
        <div className="space-y-4">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-mist">Sequência do combo ({steps.length})</h3>
              {steps.length > 0 && (
                <button type="button" onClick={() => setSteps(() => [])} className="text-[11px] text-fog hover:text-physical">
                  Limpar combo
                </button>
              )}
            </div>
            <ComboSequence
              results={result.steps}
              abilities={allAbilities}
              onUpdate={update}
              onRemove={(id) => setSteps((prev) => prev.filter((s) => s.id !== id))}
              onDuplicate={(id) =>
                setSteps((prev) => {
                  const i = prev.findIndex((s) => s.id === id);
                  return i < 0 ? prev : [...prev.slice(0, i + 1), cloneStep(prev[i]), ...prev.slice(i + 1)];
                })
              }
              onMove={(from, to) =>
                setSteps((prev) => {
                  if (to < 0 || to >= prev.length) return prev;
                  const next = [...prev];
                  const [item] = next.splice(from, 1);
                  next.splice(to, 0, item);
                  return next;
                })
              }
            />
          </div>

          <div className="space-y-3 border-t border-ink-700 pt-4">
            <h3 className="panel-title">Resumo do combo</h3>
            <ComboSummary result={result} cancelBackswing={cancelBackswing} />
          </div>
        </div>
      </div>

      {result.steps.length > 0 && (
        <div className="space-y-3 border-t border-ink-700 pt-4">
          <h3 className="panel-title">Linha do tempo</h3>
          <ComboTimeline result={result} />
        </div>
      )}
    </section>
  );
}
