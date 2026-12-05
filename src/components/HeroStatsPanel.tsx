"use client";
import { useMemo, useState } from "react";
import type { Hero, HeroLevelStats } from "@/types/dota";
import { attributeBonusAtLevel, computeProgression, DOTA_CONSTANTS, wholeAttribute } from "@/lib/dotaMath";
import { ATTR_COLOR, ATTR_LABEL, fmt, fmtAttackTime } from "@/lib/format";
import { MAPPED_HEROES } from "@/data/abilitiesData";
import { AttrIcon, HeroPortrait } from "./ui";
import { StepButton } from "./AbilityPalette";

const QUICK_LEVELS = [0, 1, 6, 12, 18, 25, 30];

export function HeroHeader({ hero }: { hero: Hero }) {
  const isMapped = (MAPPED_HEROES as readonly string[]).includes(hero.shortName);
  return (
    <div className="panel relative overflow-hidden">
      <HeroPortrait hero={hero} className="absolute inset-0 h-full w-full scale-110 opacity-25 blur-2xl" />
      <div className="relative flex items-center gap-4 p-4">
        <HeroPortrait hero={hero} className="aspect-video w-36 rounded-lg ring-1 ring-white/10 sm:w-44" />
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest" style={{ color: ATTR_COLOR[hero.primary_attr] }}>
            <AttrIcon attr={hero.primary_attr} size={9} />
            {ATTR_LABEL[hero.primary_attr]} · {hero.attack_type === "Melee" ? "Corpo a corpo" : "À distância"}
          </div>
          <h1 className="mt-1 truncate font-display text-3xl font-bold tracking-wide text-bone sm:text-4xl">{hero.localized_name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {isMapped && (
              <span className="rounded bg-dota-gold/15 px-2 py-0.5 text-[11px] font-semibold text-dota-gold ring-1 ring-dota-gold/40">
                ★ Habilidades mapeadas
              </span>
            )}
            <span
              className="rounded bg-ink-700/70 px-2 py-0.5 text-[11px] text-fog"
              title="Status base: Liquipedia primeiro, OpenDota quando a Liquipedia não tiver o campo"
            >
              Status: {hero.statsSource === "liquipedia" ? `Liquipedia${hero.statsPatch ? ` ${hero.statsPatch}` : ""}` : "OpenDota"}
            </span>
            {hero.roles.map((r) => (
              <span key={r} className="rounded bg-ink-700/70 px-2 py-0.5 text-[11px] text-mist">
                {r}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LevelSelector({ level, onChange }: { level: number; onChange: (l: number) => void }) {
  const fill = `${(level / DOTA_CONSTANTS.MAX_LEVEL) * 100}%`;
  return (
    <div className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="panel-title">Nível do herói</h2>
        <div className="flex flex-wrap gap-1.5">
          {QUICK_LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onChange(l)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                level === l ? "bg-dota-red text-white" : "bg-ink-800 text-mist ring-1 ring-ink-600 hover:text-bone"
              }`}
            >
              {l === 0 ? "Base" : `Lv ${l}`}
            </button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3">
        <StepButton size="md" label="Diminuir 1 nível" disabled={level <= 0} onClick={() => onChange(level - 1)}>
          −
        </StepButton>
        <input
          type="range"
          min={0}
          max={DOTA_CONSTANTS.MAX_LEVEL}
          value={level}
          onChange={(e) => onChange(Number(e.target.value))}
          className="level-slider flex-1"
          style={{ "--fill": fill } as React.CSSProperties}
          aria-label="Nível do herói"
        />
        <StepButton
          size="md"
          label="Aumentar 1 nível"
          disabled={level >= DOTA_CONSTANTS.MAX_LEVEL}
          onClick={() => onChange(level + 1)}
        >
          +
        </StepButton>
        <div className="w-16 text-right font-display text-2xl font-bold text-dota-gold">
          {level === 0 ? "Base" : level}
        </div>
      </div>
      {level === 0 && (
        <p className="mt-2 text-xs text-mist">
          Lv 0 mostra os valores crus do dataset (sem bônus de atributos e sem ganhos de nível).
        </p>
      )}
    </div>
  );
}

export function SoulsControl({
  souls,
  max,
  damagePerSoul,
  onChange,
}: {
  souls: number;
  max: number;
  damagePerSoul: number;
  onChange: (souls: number) => void;
}) {
  const fill = `${(souls / max) * 100}%`;
  return (
    <div className="panel p-4">
      <h2 className="panel-title">Almas (Necromastery)</h2>
      <div className="mt-2 flex items-center gap-3">
        <StepButton size="md" label="Diminuir 1 alma" disabled={souls <= 0} onClick={() => onChange(souls - 1)}>
          −
        </StepButton>
        <input
          type="range"
          min={0}
          max={max}
          value={souls}
          onChange={(e) => onChange(Number(e.target.value))}
          className="level-slider flex-1"
          style={{ "--fill": fill } as React.CSSProperties}
          aria-label="Almas do Necromastery"
        />
        <StepButton size="md" label="Aumentar 1 alma" disabled={souls >= max} onClick={() => onChange(souls + 1)}>
          +
        </StepButton>
        <div className="w-28 text-right">
          <span className="font-display text-2xl font-bold text-dota-gold">{souls}</span>
          <span className="ml-2 text-xs text-mist">+{fmt(souls * damagePerSoul)} dano</span>
        </div>
      </div>
    </div>
  );
}

export function AttributeCards({ hero, stats }: { hero: Hero; stats: HeroLevelStats }) {
  const items = [
    { key: "str" as const, label: "Força", value: stats.str, gain: hero.str_gain },
    { key: "agi" as const, label: "Agilidade", value: stats.agi, gain: hero.agi_gain },
    { key: "int" as const, label: "Inteligência", value: stats.int, gain: hero.int_gain },
  ];
  const bonus = attributeBonusAtLevel(hero, stats.level);
  return (
    <div className="grid grid-cols-3 gap-3">
      {items.map((it) => {
        const primary = hero.primary_attr === it.key || hero.primary_attr === "all";
        return (
          <div
            key={it.key}
            className="panel relative overflow-hidden p-3"
            style={primary ? { borderColor: `color-mix(in srgb, ${ATTR_COLOR[it.key]} 55%, transparent)` } : undefined}
          >
            <div className="absolute inset-x-0 top-0 h-0.5" style={{ background: ATTR_COLOR[it.key] }} />
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-mist">
              <AttrIcon attr={it.key} size={7} />
              {it.label}
              {primary && <span className="ml-auto text-[10px] text-dota-gold">PRIMÁRIO</span>}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="text-3xl font-bold tabular-nums" style={{ color: ATTR_COLOR[it.key] }}>
                {fmt(wholeAttribute(it.value))}
              </span>
              <span className="text-sm font-semibold text-bone/80">+{fmt(it.gain, 1)}/nv</span>
              {bonus > 0 && <span className="text-xs font-semibold text-dota-gold">+{bonus} bônus</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stat({ label, value, sub, hint }: { label: string; value: string; sub?: string; hint?: string }) {
  return (
    <div className="rounded-lg bg-ink-900/70 px-3 py-2.5 ring-1 ring-ink-700" title={hint}>
      <div className="text-[11px] uppercase tracking-wider text-fog">{label}</div>
      <div className="mt-0.5 text-lg font-bold tabular-nums text-bone">{value}</div>
      {sub && <div className="text-xs tabular-nums text-mist">{sub}</div>}
    </div>
  );
}

const C = DOTA_CONSTANTS;

export function StatsGrid({ hero, stats }: { hero: Hero; stats: HeroLevelStats }) {
  const asFactor = stats.attackSpeed / 100;
  return (
    <div className="panel p-4">
      <h2 className="panel-title mb-3">Status detalhados</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">
        <Stat label="HP" value={fmt(stats.hp)} sub={`+${fmt(stats.hpRegen, 2)} regen/s`} hint={`base_health + ${fmt(C.HP_PER_STR, 2)} × STR`} />
        <Stat label="Mana" value={fmt(stats.mana)} sub={`+${fmt(stats.manaRegen, 2)} regen/s`} hint={`base_mana + ${fmt(C.MANA_PER_INT, 2)} × INT`} />
        <Stat
          label="Armadura"
          value={fmt(stats.armor, 1)}
          sub={`${fmt(stats.physicalReduction * 100, 1)}% redução física`}
          hint={`base_armor + ${fmt(C.ARMOR_PER_AGI, 4)} × AGI (1/6)`}
        />
        <Stat
          label="Dano de ataque"
          value={`${fmt(stats.attackMin)}–${fmt(stats.attackMax)}`}
          sub={`média ${fmt(stats.attackAvg, 1)} (+${fmt(stats.attackBonusFromAttr, 1)} atrib.)`}
        />
        <Stat label="BAT" value={`${fmt(stats.bat, 2)}s`} sub="Base Attack Time" />
        <Stat label="Attack Speed" value={fmt(stats.attackSpeed)} sub="base + AGI (20–700)" />
        <Stat label="Ataques/seg" value={fmt(stats.attacksPerSecond, 2)} sub={`Vel. mov. ${fmt(stats.moveSpeed)}`} hint="AS / (100 × BAT)" />
        <Stat
          label="Pré-ataque (attack point)"
          value={`${fmt(stats.attackPoint, 3)}s`}
          sub={`base ${fmt(hero.attack_point, 2)}s ÷ ${fmt(asFactor, 2)}`}
          hint="Tempo do início da animação até o golpe sair. Escala com a attack speed. Fonte: Liquipedia (OpenDota como reserva)."
        />
        <Stat
          label="Pós-ataque (backswing)"
          value={stats.attackBackswingEstimated ? "N/A*" : `${fmt(stats.attackBackswing, 3)}s`}
          sub={
            stats.attackBackswingEstimated || hero.attack_backswing == null
              ? "sem dado — clique em ↻ Atualizar"
              : `base ${fmt(hero.attack_backswing, 2)}s ÷ ${fmt(asFactor, 2)}`
          }
          hint="Resto da animação depois do golpe (pode ser cortado). Escala com a attack speed. Fonte: Liquipedia."
        />
        <Stat
          label="Tempo por ataque"
          value={`${fmtAttackTime(stats.attackTime)}s`}
          sub="ciclo completo do ataque"
          hint="BAT / (AS / 100)"
        />
      </div>
    </div>
  );
}

const COLUMNS: { key: keyof HeroLevelStats; label: string; digits: number }[] = [
  { key: "str", label: "STR", digits: 0 },
  { key: "agi", label: "AGI", digits: 0 },
  { key: "int", label: "INT", digits: 0 },
  { key: "hp", label: "HP", digits: 0 },
  { key: "hpRegen", label: "Regen HP", digits: 2 },
  { key: "mana", label: "Mana", digits: 0 },
  { key: "manaRegen", label: "Regen Mana", digits: 2 },
  { key: "armor", label: "Armadura", digits: 1 },
  { key: "attackAvg", label: "Dano médio", digits: 1 },
  { key: "attackSpeed", label: "AS", digits: 0 },
  { key: "attackTime", label: "s/ataque", digits: 2 },
  { key: "attackPoint", label: "Pré-atq", digits: 3 },
  { key: "attackBackswing", label: "Pós-atq", digits: 3 },
  { key: "attacksPerSecond", label: "Ataques/s", digits: 2 },
];

export function ProgressionTable({ hero, level, onSelect }: { hero: Hero; level: number; onSelect: (l: number) => void }) {
  const [open, setOpen] = useState(false);
  const rows = useMemo(() => computeProgression(hero), [hero]);
  return (
    <div className="panel">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between p-4 text-left">
        <h2 className="panel-title">Progressão Lv 0 → 30</h2>
        <span className="text-xs text-mist">{open ? "▲ recolher" : "▼ expandir tabela"}</span>
      </button>
      {open && (
        <div className="scroll-thin max-h-[420px] overflow-auto border-t border-ink-700">
          <table className="w-full text-right text-xs tabular-nums">
            <thead className="sticky top-0 bg-ink-850 text-[10.5px] uppercase tracking-wider text-fog">
              <tr>
                <th className="px-3 py-2 text-left">Nv</th>
                {COLUMNS.map((c) => (
                  <th key={c.key} className="px-2 py-2 font-semibold whitespace-nowrap">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.level}
                  onClick={() => onSelect(r.level)}
                  className={`cursor-pointer border-t border-ink-800 transition-colors ${
                    r.level === level ? "bg-dota-red/20 text-bone" : "text-mist hover:bg-ink-800"
                  }`}
                >
                  <td className="px-3 py-1.5 text-left font-semibold text-bone">{r.level === 0 ? "Base" : r.level}</td>
                  {COLUMNS.map((c) => (
                    <td key={c.key} className="px-2 py-1.5">
                      {c.key === "attackTime"
                        ? fmtAttackTime(r.attackTime)
                        : fmt(["str", "agi", "int"].includes(c.key) ? wholeAttribute(r[c.key] as number) : (r[c.key] as number), c.digits)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
