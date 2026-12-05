"use client";
import { useEffect, useState } from "react";
import type { AbilityCharge, AbilityDef, AbilityStep, ComboStepResult, DamageType } from "@/types/dota";
import { DAMAGE_COLOR, DAMAGE_LABEL, DAMAGE_TYPES, fmt, fmtSec } from "@/lib/format";
import { AbilityIcon, DamageBadge, NumberField } from "./ui";
import { LevelPips, StepButton } from "./AbilityPalette";

interface Props {
  results: ComboStepResult[];
  abilities: Map<string, AbilityDef>;
  onUpdate: (id: string, patch: Partial<AbilityStep>) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
  onMove: (from: number, to: number) => void;
}

export function ComboSequence({ results, abilities, onUpdate, onRemove, onDuplicate, onMove }: Props) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Só a alça (⋮⋮ + número) habilita o arraste; assim sliders e campos da etapa não puxam a linha.
  const [armedId, setArmedId] = useState<string | null>(null);
  useEffect(() => {
    const disarm = () => setArmedId(null);
    window.addEventListener("pointerup", disarm);
    return () => window.removeEventListener("pointerup", disarm);
  }, []);

  if (results.length === 0) {
    return (
      <div className="grid place-items-center rounded-lg border border-dashed border-ink-600 px-4 py-10 text-center">
        <p className="font-display text-sm tracking-wider text-mist">Sequência vazia</p>
        <p className="mt-1 text-xs text-fog">Clique nas habilidades ou em “Adicionar Ataque Básico” para montar o combo.</p>
      </div>
    );
  }

  return (
    <ol className="space-y-1.5">
      {results.map((r, i) => {
        const { step } = r;
        const ability = step.abilityKey ? abilities.get(step.abilityKey) : undefined;
        const isOpen = expanded === step.id;
        const warn = r.cooldownWarning || r.levelWarning;
        return (
          <li
            key={step.id}
            draggable={armedId === step.id}
            onDragStart={(e) => {
              if (armedId !== step.id) {
                e.preventDefault();
                return;
              }
              setDragIndex(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIndex(i);
            }}
            onDragLeave={() => setOverIndex((o) => (o === i ? null : o))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== i) onMove(dragIndex, i);
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
              setArmedId(null);
            }}
            className={`rounded-lg bg-ink-900/80 ring-1 transition-all ${
              overIndex === i && dragIndex !== i ? "ring-dota-gold" : "ring-ink-700"
            } ${dragIndex === i ? "opacity-40" : ""}`}
            style={{ borderLeft: `3px solid ${r.rawDamage > 0 ? DAMAGE_COLOR[step.damageType] : "var(--color-ink-600)"}` }}
          >
            <div className="flex items-center gap-2.5 p-2">
              <span
                className="flex w-7 shrink-0 cursor-grab touch-none items-center gap-0.5 rounded py-2 text-xs font-bold text-fog select-none hover:bg-ink-700 hover:text-bone active:cursor-grabbing"
                title="Arraste para reordenar"
                onPointerDown={() => setArmedId(step.id)}
                onPointerUp={() => setArmedId(null)}
              >
                <span className="text-[10px] leading-none opacity-60">⋮⋮</span>
                {i + 1}
              </span>
              {step.isBasicAttack ? (
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded bg-physical/15 ring-1 ring-physical/40">⚔</div>
              ) : (
                <AbilityIcon src={step.icon} alt={step.name} className="h-9 w-9 shrink-0 rounded ring-1 ring-black/60" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-semibold">{step.name}</span>
                  {!step.isBasicAttack && <span className="text-[11px] font-semibold text-dota-gold">Nv {step.abilityLevel}</span>}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-mist">
                  <span className="tabular-nums">
                    {fmtSec(r.start)} → impacto {fmtSec(r.hitTime)}
                    {r.damageEnd > r.hitTime && ` → ${fmtSec(r.damageEnd)}`}
                  </span>
                  {r.manaCost > 0 && <span className="text-int">{fmt(r.manaCost)} mana</span>}
                  {r.disable && r.disable.duration > 0 && (
                    <span className="font-semibold text-dota-gold">
                      💫 {r.disable.label} {fmtSec(r.disable.duration)}
                    </span>
                  )}
                  {r.detail && <span className="truncate text-fog">· {r.detail}</span>}
                </div>
                {warn && <div className="text-[11px] text-amber-400">⚠ {[r.cooldownWarning, r.levelWarning].filter(Boolean).join(" · ")}</div>}
              </div>
              <div className="text-right">
                {r.rawDamage > 0 ? (
                  <>
                    <div className="text-sm font-bold tabular-nums" style={{ color: DAMAGE_COLOR[step.damageType] }}>
                      {fmt(r.effectiveDamage)}
                    </div>
                    <div className="text-[10.5px] tabular-nums text-fog">bruto {fmt(r.rawDamage)}</div>
                  </>
                ) : (
                  <div className="text-xs text-fog">sem dano</div>
                )}
              </div>
              <div className="flex shrink-0 items-center">
                <IconBtn label="Subir" disabled={i === 0} onClick={() => onMove(i, i - 1)}>
                  ↑
                </IconBtn>
                <IconBtn label="Descer" disabled={i === results.length - 1} onClick={() => onMove(i, i + 1)}>
                  ↓
                </IconBtn>
                <IconBtn label="Duplicar" onClick={() => onDuplicate(step.id)}>
                  ⧉
                </IconBtn>
                <IconBtn label="Ajustar" active={isOpen} onClick={() => setExpanded(isOpen ? null : step.id)}>
                  ⚙
                </IconBtn>
                <IconBtn label="Remover" danger onClick={() => onRemove(step.id)}>
                  ✕
                </IconBtn>
              </div>
            </div>

            {ability?.charge && (
              <ChargeControl
                charge={ability.charge}
                value={step.params.charge ?? ability.charge.default}
                onChange={(v) => onUpdate(step.id, { params: { ...step.params, charge: v } })}
              />
            )}

            {isOpen && (
              <div className="space-y-3 border-t border-ink-700 p-3">
                {ability && ability.maxLevel > 1 && (
                  <div className="flex items-center gap-3 text-xs text-mist">
                    Nível da skill
                    <LevelPips max={ability.maxLevel} value={step.abilityLevel} onChange={(l) => onUpdate(step.id, { abilityLevel: l })} />
                  </div>
                )}
                {ability?.note && <p className="text-xs text-mist">ℹ {ability.note}</p>}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {!step.isBasicAttack && (
                    <label className="block text-xs text-mist">
                      <span className="mb-1 block">Tipagem</span>
                      <select
                        className="num-input text-sm"
                        value={step.damageType}
                        onChange={(e) => onUpdate(step.id, { damageType: e.target.value as DamageType })}
                      >
                        {DAMAGE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {DAMAGE_LABEL[t]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <NumberField
                    label="Dano bruto"
                    value={step.overrides.damage}
                    placeholder={fmt(r.rawDamage)}
                    onChange={(v) => onUpdate(step.id, { overrides: { ...step.overrides, damage: v } })}
                  />
                  {!step.isBasicAttack && (
                    <>
                      <NumberField
                        label="Cast point"
                        suffix="s"
                        step={0.05}
                        min={0}
                        value={step.overrides.castPoint}
                        placeholder={String(step.castPoint)}
                        onChange={(v) => onUpdate(step.id, { overrides: { ...step.overrides, castPoint: v } })}
                      />
                      <NumberField
                        label="Backswing"
                        suffix="s"
                        step={0.05}
                        min={0}
                        value={step.overrides.castBackswing}
                        placeholder={
                          ability?.animationSource === "default" ? `N/A (usa ${ability.castBackswing})` : String(ability?.castBackswing ?? step.castBackswing)
                        }
                        onChange={(v) => onUpdate(step.id, { overrides: { ...step.overrides, castBackswing: v } })}
                      />
                      <NumberField
                        label={ability?.isChanneled ? "Canalização" : "Duração do dano"}
                        suffix="s"
                        step={0.1}
                        min={0}
                        value={step.overrides.damageDuration}
                        placeholder={String(fmt(r.damageEnd - r.hitTime, 2))}
                        onChange={(v) => onUpdate(step.id, { overrides: { ...step.overrides, damageDuration: v } })}
                      />
                    </>
                  )}
                </div>
                {ability?.params && ability.params.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ability.params.map((p) => (
                      <NumberField
                        key={p.key}
                        label={p.label}
                        value={step.params[p.key]}
                        step={p.step ?? 1}
                        min={p.min}
                        max={p.max}
                        onChange={(v) => onUpdate(step.id, { params: { ...step.params, [p.key]: v ?? p.default } })}
                      />
                    ))}
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] text-fog">
                  <span>
                    <DamageBadge type={step.damageType} muted /> resistência mágica aplicada: {fmt(r.appliedMagicResist * 100, 1)}%
                  </span>
                  {Object.values(step.overrides).some((v) => v !== undefined) && (
                    <button type="button" className="text-dota-gold hover:underline" onClick={() => onUpdate(step.id, { overrides: {} })}>
                      Restaurar valores padrão
                    </button>
                  )}
                </div>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function IconBtn({
  children,
  label,
  onClick,
  disabled,
  danger,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid h-7 w-7 place-items-center rounded text-sm transition-colors disabled:opacity-25 ${
        active ? "bg-dota-gold/20 text-dota-gold" : danger ? "text-fog hover:bg-physical/15 hover:text-physical" : "text-fog hover:bg-ink-700 hover:text-bone"
      }`}
    >
      {children}
    </button>
  );
}

/** Controle da carga (tempo de preparo ou distância) de uma etapa, sempre visível. */
function ChargeControl({
  charge,
  value,
  onChange,
}: {
  charge: AbilityCharge;
  value: number;
  onChange: (v: number) => void;
}) {
  const isTime = charge.kind === "time";
  const clampRound = (v: number) => {
    const clamped = Math.min(charge.max, Math.max(charge.min, v));
    return Number((Math.round(clamped / charge.step) * charge.step).toFixed(3));
  };
  // − / + pulam 10% da faixa (0,5s no Alchemist, 300u na Mirana); o slider usa o passo fino.
  const jump = (charge.max - charge.min) / 10;
  const fill = `${((value - charge.min) / (charge.max - charge.min || 1)) * 100}%`;
  const display = isTime ? `${fmt(value, 1)}s` : `${fmt(value)}u`;
  return (
    <div className="flex items-center gap-2 border-t border-ink-700/70 px-3 py-2" title={charge.hint}>
      <span className="w-36 shrink-0 text-[11px] font-semibold text-cyan-300">
        {isTime ? "⏱" : "↔"} {charge.label}
      </span>
      <StepButton label="Diminuir" disabled={value <= charge.min} onClick={() => onChange(clampRound(value - jump))}>
        −
      </StepButton>
      <input
        type="range"
        min={charge.min}
        max={charge.max}
        step={charge.step}
        value={value}
        onChange={(e) => onChange(clampRound(Number(e.target.value)))}
        className="level-slider flex-1"
        style={{ "--fill": fill } as React.CSSProperties}
        aria-label={charge.label}
      />
      <StepButton label="Aumentar" disabled={value >= charge.max} onClick={() => onChange(clampRound(value + jump))}>
        +
      </StepButton>
      <span className="w-14 text-right text-xs font-bold tabular-nums text-bone">{display}</span>
    </div>
  );
}
