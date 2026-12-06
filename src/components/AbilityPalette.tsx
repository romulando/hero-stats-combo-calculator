"use client";
import type { AbilityDef, HeroLevelStats } from "@/types/dota";
import { valueAtLevel } from "@/lib/dotaMath";
import { fmt, fmtAttackTime, fmtSec } from "@/lib/format";
import { aoeInfo, castRangeInfo } from "@/lib/abilityInfo";
import { AbilityIcon, DamageBadge } from "./ui";

/** Contador de almas do Necromastery (Shadow Fiend), mostrado no card da habilidade. */
export interface SoulsState {
  souls: number;
  max: number;
  damagePerSoul: number;
  onChange: (souls: number) => void;
}

export function AbilityPalette({
  abilities,
  levels,
  onLevelChange,
  onAdd,
  souls,
}: {
  abilities: AbilityDef[];
  levels: Record<string, number>;
  onLevelChange: (key: string, level: number) => void;
  onAdd: (ability: AbilityDef) => void;
  souls?: SoulsState;
}) {
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        {abilities.map((ab) => {
          const lvl = levels[ab.key] ?? 1;
          const dmg = valueAtLevel(ab.damageByLevel, lvl) + (souls?.souls ?? 0) * (ab.damagePerSoul ?? 0);
          const mana = valueAtLevel(ab.manaCostByLevel, lvl);
          const cd = valueAtLevel(ab.cooldownByLevel, lvl);
          const dim = ab.isPassive || ab.damageSource === "none";
          const range = castRangeInfo(ab, lvl);
          const aoe = aoeInfo(ab, lvl);
          return (
            <div
              key={ab.key}
              className={`group flex gap-3 rounded-lg p-2.5 ring-1 transition-colors ${
                dim ? "bg-ink-900/40 ring-ink-800" : "bg-ink-900/80 ring-ink-700 hover:ring-ink-500"
              }`}
            >
              <button
                type="button"
                onClick={() => onAdd(ab)}
                title={ab.description || ab.name}
                className="relative shrink-0"
              >
                <AbilityIcon
                  src={ab.img}
                  alt={ab.name}
                  className={`h-14 w-14 rounded-md ring-1 ring-black/60 ${dim ? "opacity-60 grayscale-[40%]" : ""}`}
                />
                <span className="absolute inset-0 grid place-items-center rounded-md bg-black/60 text-2xl font-bold text-bone opacity-0 transition-opacity group-hover:opacity-100">
                  +
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-bone">{ab.name}</span>
                  {ab.isPassive && <span className="text-[10px] uppercase text-fog">passiva</span>}
                  {!!ab.fromGame?.length && (
                    <span
                      className="shrink-0 rounded bg-dota-gold/15 px-1 text-[9px] font-semibold uppercase tracking-wider text-dota-gold"
                      title={`Dos arquivos do jogo: ${ab.fromGame.join(", ")}.`}
                    >
                      Jogo
                    </span>
                  )}
                  {!!ab.fromLiquipedia?.length && (
                    <span
                      className="ml-auto shrink-0 rounded bg-ink-700/70 px-1 text-[9px] font-semibold uppercase tracking-wider text-fog"
                      title={`Da Liquipedia: ${ab.fromLiquipedia.join(", ")}. O resto vem do jogo ou do dotaconstants.`}
                    >
                      LQ
                    </span>
                  )}
                </div>
                {/* Duas linhas de altura fixa: o texto não quebra, então o seletor abaixo não sai do lugar. */}
                <div className="mt-1 flex h-5 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11px] text-mist">
                  <DamageBadge type={ab.damageSource === "none" ? null : ab.damageType} />
                  {ab.compute ? (
                    <span className="text-bone/80">fórmula</span>
                  ) : dmg > 0 ? (
                    <span className="font-semibold text-bone">{fmt(dmg)} dano</span>
                  ) : null}
                  {mana > 0 && <span className="text-int">{fmt(mana)} mana</span>}
                </div>
                <div className="h-4 truncate text-[11px] leading-4 text-mist">
                  {cd > 0 && <span>CD {fmt(cd, cd % 1 ? 1 : 0)}s</span>}
                </div>
                <div className="mt-1.5">
                  {souls && ab.key === "nevermore_necromastery" ? (
                    <SoulsControl {...souls} />
                  ) : (
                    <LevelPips max={ab.maxLevel} value={lvl} onChange={(l) => onLevelChange(ab.key, l)} />
                  )}
                </div>
                <div className="mt-1.5 flex min-h-11 flex-wrap content-start items-center gap-x-2.5 gap-y-0.5 border-t border-ink-700/70 pt-1.5 text-[10.5px] text-fog">
                  <span
                    title={`Cast point / backswing — ${
                      ab.animationSource === "liquipedia"
                        ? "backswing da Liquipedia"
                        : ab.animationSource === "manual"
                          ? "backswing ajustado manualmente"
                          : `backswing sem dado (N/A) — o cálculo usa ${fmtSec(ab.castBackswing)} como reserva`
                    }`}
                  >
                    Cast <span className="text-mist">{fmtSec(ab.castPoint)}</span> /{" "}
                    {ab.animationSource === "default" ? (
                      // Sem dado em nenhuma fonte: mostra N/A* (o cálculo usa 0,5s como reserva; ajustável no ⚙ da etapa).
                      <span className="text-mist">N/A*</span>
                    ) : (
                      <>
                        <span className="text-mist">{fmtSec(ab.castBackswing)}</span>
                        {ab.backswingEstimated && "*"}
                      </>
                    )}
                  </span>
                  {range && (
                    <span>
                      {range.label} <span className="text-mist">{range.value}</span>
                      {range.reach && (
                        <span className="text-cyan-300" title={range.reachHint}>
                          {" "}
                          → {range.reach}
                        </span>
                      )}
                    </span>
                  )}
                  {aoe && (
                    <span>
                      {aoe.label} <span className="text-mist">{aoe.value}</span>
                    </span>
                  )}
                  {ab.charge && (
                    <span className="rounded bg-cyan-400/10 px-1.5 text-cyan-300 ring-1 ring-cyan-400/30" title={ab.charge.hint}>
                      {ab.charge.kind === "time"
                        ? `⏱ Carga ${fmt(ab.charge.min, 1)}–${fmt(ab.charge.max, 1)}s`
                        : `↔ Distância até ${fmt(ab.charge.max)}`}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-fog">
        Selo <b>Jogo</b>: dados do Dota instalado · selo <b>LQ</b>: Liquipedia (passe o mouse para ver os campos) ·
        N/A* = sem backswing em nenhuma fonte (o cálculo usa 0,5s; ajuste no ⚙ da etapa). Clique no ícone para
        adicionar ao combo.
      </p>
    </div>
  );
}

/** Card do Ataque Básico (fica separado da lista de habilidades). */
export function BasicAttackCard({ stats, onAddAttack }: { stats: HeroLevelStats; onAddAttack: (count: number) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-ink-900/80 p-2.5 ring-1 ring-ink-700">
      <div className="grid h-10 w-10 place-items-center rounded-md bg-physical/15 text-lg ring-1 ring-physical/40">⚔</div>
      <div className="mr-auto">
        <div className="text-sm font-semibold">Ataque Básico</div>
        <div className="text-[11px] text-mist">
          {fmt(stats.attackAvg, 1)} dano físico · {fmtAttackTime(stats.attackTime)}s por ataque
        </div>
      </div>
      {[1, 3, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onAddAttack(n)}
          className="rounded-md bg-physical/15 px-3 py-1.5 text-xs font-semibold text-physical ring-1 ring-physical/40 transition-colors hover:bg-physical/25"
        >
          + {n === 1 ? "Adicionar Ataque Básico" : `${n} ataques`}
        </button>
      ))}
    </div>
  );
}

export function LevelPips({ max, value, onChange }: { max: number; value: number; onChange: (l: number) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Nível da habilidade">
      <StepButton label="Diminuir nível da skill" disabled={value <= 1} onClick={() => onChange(value - 1)}>
        −
      </StepButton>
      {Array.from({ length: max }, (_, i) => i + 1).map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => onChange(l)}
          title={`Nível ${l}`}
          className={`h-3 rounded-sm transition-colors ${max > 4 ? "w-2.5" : "w-4"} ${
            l <= value ? "bg-dota-gold shadow-[0_0_6px_var(--color-dota-gold)]" : "bg-ink-600 hover:bg-ink-500"
          }`}
        />
      ))}
      <StepButton label="Aumentar nível da skill" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </StepButton>
      <span className="ml-1 w-3 text-[11px] font-semibold tabular-nums text-dota-gold">{value}</span>
    </div>
  );
}

function SoulsControl({ souls, max, damagePerSoul, onChange }: SoulsState) {
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <StepButton label="Diminuir 1 alma" disabled={souls <= 0} onClick={() => onChange(souls - 1)}>
          −
        </StepButton>
        <input
          type="range"
          min={0}
          max={max}
          value={souls}
          onChange={(e) => onChange(Number(e.target.value))}
          className="level-slider min-w-0 flex-1"
          style={{ "--fill": `${(souls / max) * 100}%` } as React.CSSProperties}
          aria-label="Almas do Necromastery"
        />
        <StepButton label="Aumentar 1 alma" disabled={souls >= max} onClick={() => onChange(souls + 1)}>
          +
        </StepButton>
      </div>
      <div className="mt-1 text-[11px] text-mist">
        <span className="font-semibold text-dota-gold">{souls}</span>/{max} almas · +{fmt(souls * damagePerSoul)} de dano
        de ataque
      </div>
    </div>
  );
}

/** Botão compacto de − / + usado nos seletores de nível. */
export function StepButton({
  children,
  label,
  onClick,
  disabled,
  size = "sm",
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`grid shrink-0 place-items-center rounded font-bold leading-none text-mist ring-1 ring-ink-600 transition-colors hover:bg-ink-700 hover:text-dota-gold disabled:pointer-events-none disabled:opacity-30 ${
        size === "md" ? "h-8 w-8 text-lg" : "h-5 w-5 text-sm"
      }`}
    >
      {children}
    </button>
  );
}
