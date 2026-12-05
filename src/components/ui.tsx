"use client";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import type { DamageType, Hero, PrimaryAttr } from "@/types/dota";
import { ATTR_COLOR, ATTR_LABEL, DAMAGE_COLOR, DAMAGE_LABEL } from "@/lib/format";
import { STEAM_CDN } from "@/lib/cdn";

/** Retrato do herói: usa a imagem local (/public/heroes) e cai para a CDN da Steam. */
export function HeroPortrait({ hero, className = "" }: { hero: Hero; className?: string }) {
  // Guarda só QUAL herói falhou na imagem local; o src é derivado do herói atual a cada render,
  // então trocar de herói troca a foto (antes o src ficava preso no estado inicial).
  const [failedLocal, setFailedLocal] = useState<string | null>(null);
  const useCdn = failedLocal === hero.shortName;
  const src = useCdn
    ? `${STEAM_CDN}/apps/dota2/images/dota_react/heroes/${hero.shortName}.png`
    : `/heroes/${hero.shortName}.png`;
  return (
    <img
      src={src}
      alt={hero.localized_name}
      loading="lazy"
      className={`object-cover ${className}`}
      onError={() => {
        if (!useCdn) setFailedLocal(hero.shortName);
      }}
    />
  );
}

export function AbilityIcon({ src, alt, className = "" }: { src?: string; alt: string; className?: string }) {
  // Mesmo cuidado: a falha vale só para o src que falhou.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = !src || failedSrc === src;
  if (failed) {
    return (
      <div
        className={`grid place-items-center bg-ink-700 font-display text-xs text-mist ${className}`}
        aria-label={alt}
      >
        {alt.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" className={`object-cover ${className}`} onError={() => setFailedSrc(src)} />;
}

/** Ícone do atributo primário (losango colorido). */
export function AttrIcon({ attr, size = 12 }: { attr: PrimaryAttr; size?: number }) {
  return (
    <span
      title={ATTR_LABEL[attr]}
      className="inline-block shrink-0 rotate-45 rounded-[2px]"
      style={{
        width: size,
        height: size,
        background: attr === "all" ? "conic-gradient(var(--color-str) 0 33%, var(--color-agi) 0 66%, var(--color-int) 0)" : ATTR_COLOR[attr],
        boxShadow: `0 0 8px ${ATTR_COLOR[attr]}`,
      }}
    />
  );
}

export function DamageBadge({ type, muted = false }: { type: DamageType | null; muted?: boolean }) {
  if (!type) return <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-fog ring-1 ring-ink-600">Utilidade</span>;
  return (
    <span
      className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
      style={{
        color: DAMAGE_COLOR[type],
        background: `color-mix(in srgb, ${DAMAGE_COLOR[type]} ${muted ? 8 : 14}%, transparent)`,
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${DAMAGE_COLOR[type]} 35%, transparent)`,
      }}
    >
      {DAMAGE_LABEL[type]}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 select-none">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${checked ? "bg-dota-red" : "bg-ink-600"}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-bone shadow transition-transform ${checked ? "translate-x-4" : ""}`}
        />
      </button>
      <span>
        <span className="block text-sm font-semibold text-bone">{label}</span>
        {description && <span className="block text-xs text-mist">{description}</span>}
      </span>
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  suffix,
  placeholder,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  placeholder?: string;
}) {
  return (
    <label className="block text-xs text-mist">
      <span className="mb-1 block">
        {label}
        {suffix && <span className="text-fog"> ({suffix})</span>}
      </span>
      <input
        type="number"
        className="num-input text-sm"
        value={value ?? ""}
        placeholder={placeholder}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const v = e.target.value;
          if (v === "") return onChange(undefined);
          const n = parseFloat(v);
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </label>
  );
}
