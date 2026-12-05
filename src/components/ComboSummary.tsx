"use client";
import type { ComboResult } from "@/types/dota";
import { DAMAGE_COLOR, DAMAGE_LABEL, DAMAGE_TYPES, fmt, fmtSec } from "@/lib/format";

export function ComboSummary({ result, cancelBackswing }: { result: ComboResult; cancelBackswing: boolean }) {
  const total = result.effectiveTotal;
  const manaPct = result.manaAvailable > 0 ? Math.min(100, (result.manaRequired / result.manaAvailable) * 100) : 100;

  return (
    // @container: o layout se adapta à largura da coluna em que o resumo está, não à tela.
    <div className="@container space-y-3">
      {/* Dano por tipagem */}
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        {DAMAGE_TYPES.map((t) => (
          <div key={t} className="rounded-lg bg-ink-900/80 p-3 ring-1 ring-ink-700" style={{ borderTop: `2px solid ${DAMAGE_COLOR[t]}` }}>
            <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: DAMAGE_COLOR[t] }}>
              {DAMAGE_LABEL[t]}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{fmt(result.effective[t])}</div>
            <div className="text-[11px] tabular-nums text-fog">bruto {fmt(result.raw[t])}</div>
          </div>
        ))}
        <div className="rounded-lg bg-gradient-to-br from-dota-red/25 to-ink-900 p-3 ring-1 ring-dota-red/50">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-bone">Dano total</div>
          <div className="mt-1 font-display text-2xl font-bold tabular-nums text-bone">{fmt(result.effectiveTotal)}</div>
          <div className="text-[11px] tabular-nums text-mist">bruto {fmt(result.rawTotal)}</div>
        </div>
      </div>

      {total > 0 && (
        <div className="flex h-3 overflow-hidden rounded-full bg-ink-800 ring-1 ring-ink-700" aria-label="Distribuição do dano efetivo">
          {DAMAGE_TYPES.map((t) =>
            result.effective[t] > 0 ? (
              <div
                key={t}
                title={`${DAMAGE_LABEL[t]}: ${fmt((result.effective[t] / total) * 100, 1)}%`}
                style={{ width: `${(result.effective[t] / total) * 100}%`, background: DAMAGE_COLOR[t] }}
              />
            ) : null,
          )}
        </div>
      )}

      <div className="grid gap-2 @3xl:grid-cols-2">
        {/* Mana */}
        <div className={`rounded-lg p-3 ring-1 ${result.manaEnough ? "bg-ink-900/80 ring-ink-700" : "bg-physical/10 ring-physical/60"}`}>
          <div className="flex items-baseline justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-int">Mana necessária</span>
            <span className="text-sm tabular-nums">
              <b className={result.manaEnough ? "text-bone" : "text-physical"}>{fmt(result.manaRequired)}</b>
              <span className="text-fog"> / {fmt(result.manaAvailable)}</span>
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-800">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${manaPct}%`, background: result.manaEnough ? "var(--color-int)" : "var(--color-physical)" }}
            />
          </div>
          <p className={`mt-1.5 text-xs ${result.manaEnough ? "text-mist" : "font-semibold text-physical"}`}>
            {result.manaEnough
              ? `Sobram ${fmt(result.manaAvailable - result.manaRequired)} de mana.`
              : `⚠ Faltam ${fmt(result.manaRequired - result.manaAvailable)} de mana neste nível!`}
          </p>
        </div>

        {/* Tempos */}
        <div className="grid grid-cols-3 gap-2 rounded-lg bg-ink-900/80 p-3 ring-1 ring-ink-700">
          <Metric label="Execução" value={fmtSec(result.executionTime)} hint="Soma dos tempos de conjuração/ataque até soltar a última ação" />
          <Metric label="Dano completo" value={fmtSec(result.totalDamageDuration)} hint="Instante em que todo o dano (inclusive DoTs) termina de entrar" />
          <Metric
            label="DPS do combo"
            value={result.totalDamageDuration > 0 ? fmt(result.dpsEffective) : "—"}
            sub={result.totalDamageDuration > 0 ? `bruto ${fmt(result.dpsRaw)}` : undefined}
            hint="Dano total ÷ tempo até o dano completar"
          />
          {Object.keys(result.disableTotals).length > 0 && (
            <p className="col-span-3 flex flex-wrap gap-x-3 text-xs">
              {Object.entries(result.disableTotals).map(([label, total]) => (
                <span key={label} className="text-dota-gold">
                  💫 {label} total <b className="tabular-nums">{fmtSec(total)}</b>
                </span>
              ))}
            </p>
          )}
          <p className="col-span-3 text-[11px] text-fog">
            {cancelBackswing
              ? result.backswingSavings > 0
                ? `✂ Cortar o backswing economiza ${fmtSec(result.backswingSavings)} neste combo.`
                : "✂ Backswing cortado (nenhuma economia neste combo)."
              : `Animação completa. Cortando o backswing você economizaria ${fmtSec(result.backswingSavings)}.`}
          </p>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, sub, hint }: { label: string; value: string; sub?: string; hint?: string }) {
  return (
    <div title={hint}>
      <div className="text-[10.5px] uppercase tracking-wider text-fog">{label}</div>
      <div className="text-xl font-bold tabular-nums text-bone">{value}</div>
      {sub && <div className="text-[10.5px] tabular-nums text-fog">{sub}</div>}
    </div>
  );
}

function niceStep(span: number) {
  const steps = [0.1, 0.25, 0.5, 1, 2, 2.5, 5, 10];
  return steps.find((s) => span / s <= 10) ?? 20;
}

export function ComboTimeline({ result }: { result: ComboResult }) {
  if (result.steps.length === 0) return null;
  const end = Math.max(
    0.5,
    result.totalDamageDuration,
    result.executionTime,
    ...result.steps.map((s) => s.fullAnimationEnd),
  );
  const scale = (t: number) => `${(t / end) * 100}%`;
  const width = (a: number, b: number) => `${(Math.max(0, b - a) / end) * 100}%`;
  const step = niceStep(end);
  const ticks = Array.from({ length: Math.floor(end / step) + 1 }, (_, i) => +(i * step).toFixed(2));

  return (
    <div className="rounded-lg bg-ink-900/80 p-3 ring-1 ring-ink-700">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-mist">
        <Legend swatch={<span className="h-2.5 w-4 rounded-sm bg-cyan-400/70" />} label="Carga / preparo" />
        <Legend swatch={<span className="h-2.5 w-4 rounded-sm bg-dota-gold" />} label="Cast point" />
        <Legend swatch={<span className="h-2.5 w-4 rounded-sm bg-ink-500" />} label="Animação / canalização" />
        <Legend swatch={<span className="dashed-backswing h-2.5 w-4 rounded-sm" />} label="Backswing cortado" />
        <Legend swatch={<span className="h-px w-4 bg-bone/60" />} label="Viagem / atraso" />
        <Legend swatch={<span className="h-2.5 w-4 rounded-sm bg-magical" />} label="Dano (cor = tipagem)" />
      </div>

      <div className="relative">
        {/* grade */}
        <div className="pointer-events-none absolute inset-y-0 right-0 left-28">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-y-0 border-l border-ink-700/70" style={{ left: scale(t) }} />
          ))}
          <div className="absolute inset-y-0 border-l-2 border-dota-red/70" style={{ left: scale(result.executionTime) }} title="Fim da execução" />
          {result.totalDamageDuration > 0 && (
            <div className="absolute inset-y-0 border-l-2 border-dashed border-dota-gold/70" style={{ left: scale(result.totalDamageDuration) }} title="Dano completo" />
          )}
        </div>

        <div className="space-y-1">
          {result.steps.map((s) => {
            const color = s.rawDamage > 0 ? DAMAGE_COLOR[s.damageType] : "var(--color-fog)";
            return (
              <div key={s.step.id} className="flex items-center gap-2">
                <div className="w-26 shrink-0 truncate text-[11px] text-mist" title={s.step.name}>
                  <span className="text-fog">{s.index + 1}.</span> {s.step.name}
                </div>
                <div className="relative h-6 flex-1">
                  {s.chargeTime > 0 && (
                    <div
                      className="absolute top-1.5 h-3 rounded-l-sm bg-cyan-400/70"
                      style={{ left: scale(s.start), width: width(s.start, s.start + s.chargeTime) }}
                      title={`Carga ${fmtSec(s.chargeTime)}`}
                    />
                  )}
                  <div
                    className={`absolute top-1.5 h-3 bg-dota-gold ${s.chargeTime > 0 ? "" : "rounded-l-sm"}`}
                    style={{ left: scale(s.start + s.chargeTime), width: width(s.start + s.chargeTime, s.castPointEnd) }}
                  />
                  <div className="absolute top-1.5 h-3 bg-ink-500" style={{ left: scale(s.castPointEnd), width: width(s.castPointEnd, s.actionEnd) }} />
                  {s.backswingCut && s.fullAnimationEnd > s.actionEnd && (
                    <div
                      className="dashed-backswing absolute top-4 h-1.5 rounded-r-sm opacity-60"
                      style={{ left: scale(s.actionEnd), width: width(s.actionEnd, s.fullAnimationEnd) }}
                    />
                  )}
                  {s.hitTime > s.castPointEnd && (
                    <div className="absolute top-1 h-px bg-bone/70" style={{ left: scale(s.castPointEnd), width: width(s.castPointEnd, s.hitTime) }} />
                  )}
                  {s.damageEnd > s.hitTime && (
                    <div
                      className="absolute top-2 h-2 rounded-sm opacity-70"
                      style={{ left: scale(s.hitTime), width: width(s.hitTime, s.damageEnd), background: color }}
                    />
                  )}
                  <div
                    className="absolute top-1.5 h-3 w-3 -translate-x-1/2 rotate-45 rounded-[2px] ring-1 ring-black"
                    style={{ left: scale(s.hitTime), background: color }}
                    title={`Impacto em ${fmtSec(s.hitTime)} — ${fmt(s.effectiveDamage)} efetivo`}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="relative mt-1 ml-28 h-4">
          {ticks.map((t) => (
            <span key={t} className="absolute -translate-x-1/2 text-[10px] tabular-nums text-fog" style={{ left: scale(t) }}>
              {t}s
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Legend({ swatch, label }: { swatch: React.ReactNode; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      {swatch}
      {label}
    </span>
  );
}
