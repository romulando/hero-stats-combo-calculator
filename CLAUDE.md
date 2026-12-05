# CLAUDE.md — Hero Stats & Combo Calculator (Dota 2)

Guia para quem for editar este projeto (pessoas ou o Claude). Leia antes de mudar cálculos, dados ou layout.

## Visão geral

App web que, para qualquer herói do Dota 2:

1. mostra **atributos e status por nível** (Base/Lv 0 e Lv 1–30): STR/AGI/INT, HP, mana, regen, armadura, dano de ataque, BAT, attack speed, tempo por ataque e ataques/s;
2. **simula combos** de habilidades e ataques: dano bruto e efetivo por tipagem (mágico, físico, puro), mana, cast point, backswing (com opção de cortar), viagem de projéteis, DoTs, canalizações, magias com carga (preparo ou distância), stuns e uma linha do tempo.

- **Stack:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 (strict) e Tailwind CSS 4 (via `@tailwindcss/postcss`, sem `tailwind.config`).
- **Spec original:** `especifica_o_do_app_dota_2_hero_combo_calculator.md`.
- **Idioma:** toda a interface, os comentários e as mensagens estão em **português (pt-BR)**. Mantenha assim.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento em **http://localhost:5000**. A porta 5000 é fixa de propósito, para não conflitar com outros apps. |
| `npm run build` / `npm start` | Build de produção / servidor de produção (também na porta 5000). |
| `npm run extract:vpk` | Relê o Dota instalado (somente leitura) e regrava `src/data/vpk/*.json`. Rode após cada patch. |
| `npm run typecheck` | `tsc --noEmit`. **Rode depois de qualquer mudança.** Não há testes automatizados nem ESLint. |
| `npm run snapshot` | Baixa OpenDota + dotaconstants e regrava `src/data/snapshot/*` (o fallback offline). |
| `npm run scrape:liquipedia` | Atualiza a **reserva** da Liquipedia no repositório (`src/data/liquipedia/*.json`) e lista as diferenças com o OpenDota/dotaconstants. O app já se atualiza sozinho; use antes de um commit após um patch. |

## Fluxo de dados

```
OpenDota /api/heroStats ─┐
dotaconstants abilities ─┼─► src/app/api/dota/route.ts  (GET /api/dota)
dotaconstants hero_abil. ┘      │  dados crus em memória por 6h; se falhar → src/data/snapshot/*.json
                                │
Liquipedia (fonte principal) ──►│  src/lib/liquipediaCache.ts → getLiquipediaData()
  4 requisições (liquipedia.ts) │    memória → .cache/liquipedia.json → src/data/liquipedia/*.json (reserva)
  1x a cada 24h, em 2º plano    │    ↻ Atualizar = ?refresh=1 (Liquipedia no máx. 1x a cada 10 min)
                                ▼
                         src/lib/normalize.ts  → buildPayload(raw..., lq)
                           • normalizeHero: status base da Liquipedia, OpenDota como reserva + apelidos
                           • normalizeAbility: mana/CD/dano/cast point/alcance/tipo da Liquipedia, dotaconstants como
                             reserva; heurísticas de dano, projétil, atraso, canalização; backswing (Liquipedia)
                           • payload leva `constants` (HP/STR etc.) e `liquipediaFetchedAt`
                                ▼  JSON (~900 KB, Cache-Control: no-store)
                         src/lib/useDotaData.ts  (cliente)
                           • localStorage "dota-calc:data", TTL 12h, validado pelo PAYLOAD_SCHEMA;
                             mostra o cache na hora e revalida em 2º plano (troca se a Liquipedia mudou)
                           • applyDotaConstants(payload.constants) + applyOverrides() de src/data/abilitiesData.ts
                                ▼
                         src/components/CalculatorApp.tsx → painéis e construtor de combo
                           • estado da UI (herói, nível, combos por herói, alvo) em localStorage "dota-calc:ui:v1"
                           • ?hero=<shortName> na URL abre direto naquele herói
```

> ⚠️ **Mudou o formato do payload** (novos campos em `Hero`/`AbilityDef` vindos do servidor)? Aumente
> `PAYLOAD_SCHEMA` em `src/lib/payloadSchema.ts`. O navegador descarta o cache local com outra versão, e o servidor
> descarta o cache em memória. `/api/dota` responde com `Cache-Control: no-store`; não coloque cache HTTP de volta,
> porque o navegador passaria a reaproveitar respostas antigas.

## Mapa de arquivos

```
src/
  app/
    api/dota/route.ts     API: OpenDota (live → snapshot) + Liquipedia → payload normalizado
    layout.tsx            fontes (Cinzel + Barlow), metadata
    page.tsx              renderiza <CalculatorApp/>
    globals.css           Tailwind 4 + tokens do tema (@theme), classes .panel, .level-slider, .num-input
  types/dota.ts           TODOS os tipos: Hero, HeroLevelStats, AbilityDef, AbilityStep, ComboResult...
  lib/
    dotaMath.ts           fórmulas puras: status por nível, armadura, simulateCombo() — o coração do app
    normalize.ts          dados crus → tipos do app; Liquipedia primeiro (SÓ servidor)
    liquipedia.ts         leitura da Liquipedia: {{Hero infobox}}, {{Spellcard}}, {{G|...}} (SÓ servidor)
    liquipediaCache.ts    atualização automática (24h, 2º plano) + cache em disco .cache/ (SÓ servidor)
    useDotaData.ts        hook de carregamento + cache local (revalida em 2º plano) + constantes + applyOverrides
    combo.ts              fábricas de etapas (createAbilityStep, createBasicAttackStep, suggestedAbilityLevel)
    abilityInfo.ts        alcance de conjuração, alcance real da linha (Earth Spike 650 → 925), AoE/largura
    format.ts             formatação pt-BR, cores e rótulos por tipagem/atributo
    cdn.ts                STEAM_CDN (separado para o cliente não importar normalize.ts)
    payloadSchema.ts      PAYLOAD_SCHEMA: versão do formato do payload (invalida caches antigos)
  data/
    abilitiesData.ts      ABILITY_OVERRIDES (ajustes finos/fórmulas), MAPPED_HEROES, applyOverrides()
    comboPresets.ts       combos sugeridos ("★ Carregar combo sugerido")
    heroAliases.ts        apelidos de busca (sf, qop, wk...) + searchKey()
    snapshot/             fallback offline (gerado por npm run snapshot)
    liquipedia/           RESERVA da Liquipedia (npm run scrape:liquipedia; CC-BY-SA 3.0). Ao vivo vem do cache:
      heroes.json         status base de cada herói ({{Hero infobox}}), com o patch (ctrlver)
      abilities.json      mana, CD, cast point/backswing, alcance, tipo e traits das habilidades ({{Spellcard}})
      constants.json      conversões de atributo ({{G|bonus health}} etc.); valor inicial de DOTA_CONSTANTS
  components/
    CalculatorApp.tsx     orquestra tudo, persiste a UI, carrega presets
    HeroList.tsx          grade de heróis, filtros por atributo/mapeados, busca com apelidos
    HeroStatsPanel.tsx    HeroHeader, LevelSelector (−/+ e slider), AttributeCards, StatsGrid (com pré/pós-ataque), ProgressionTable
    ComboBuilder.tsx      layout do construtor: esquerda (alvo → ataque básico → habilidades), direita (sequência → resumo)
    AbilityPalette.tsx    cards de habilidade, BasicAttackCard, LevelPips (quadradinhos + −/+), StepButton
    ComboSequence.tsx     etapas do combo (arrastar pela alça ⋮⋮, ⚙ ajustes, ChargeControl)
    ComboSummary.tsx      cards de dano/mana/tempos (@container) e ComboTimeline
    ui.tsx                HeroPortrait, AbilityIcon, AttrIcon, DamageBadge, Toggle, NumberField
scripts/
  build-snapshot.mjs      gera src/data/snapshot/*
  scrape-liquipedia.ts    regrava a reserva src/data/liquipedia/*.json (via tsx) + relatório de diferenças
.cache/liquipedia.json    cache em disco da Liquipedia ao vivo (fora do git)
public/heroes/<shortName>.png   retratos locais (127); fallback automático na CDN da Steam
```

`shortName` = nome interno sem o prefixo `npc_dota_hero_` (ex.: `nevermore` = Shadow Fiend, `zuus` = Zeus,
`furion` = Nature's Prophet). É a chave usada em todo o app: retratos, combos, presets, apelidos e Liquipedia.

## Regras de cálculo (`src/lib/dotaMath.ts`)

### Status por nível

- Constantes em `DOTA_CONSTANTS` vêm de `src/data/liquipedia/constants.json` (patch 7.41/7.42: **20 HP/STR**, 0.1 regen/STR,
  12 mana/INT, 0.05 regen/INT, 1/6 armadura/AGI, 1 AS/AGI, 1 dano por ponto do primário, Universal = 0.45 × (STR+AGI+INT)).
  Os números escritos em `dotaMath.ts` são só reserva. **Patch novo → `npm run scrape:liquipedia`**, não edite à mão.
  A especificação original dizia 22 HP/STR, mas o valor atual é 20.
- AS entre 20 e 700 e nível máximo 30 continuam fixos em `DOTA_CONSTANTS`.
- `ATRIB(L) = base + ganho × max(0, L − 1)`, com decimal. A tela mostra só a parte inteira (`wholeAttribute()`).
  - **HP** usa a parte inteira (conferido no jogo: SF Lv 2, 21,7 STR → 620 HP). **Mana** segue a mesma regra por
    analogia (não conferido).
  - **Armadura e attack speed** usam o decimal (conferido: SF Lv 2 = 1,24s por ataque; Lv 3 = 5,4 de armadura).
  - Regen, dano e fórmulas de habilidade usam o decimal (não conferido). Não arredonde sem um valor do jogo.
- **Attribute Bonus** (`attributeBonusAtLevel`): +2 em STR/AGI/INT nos níveis 15, 16, 17, 19, 20, 21 e 22 (máx. +14),
  como numa build com os pontos nas habilidades primeiro. Pegar o bônus antes não é simulado. Invoker fica sem, porque
  os níveis dele são outros (dado não levantado).
- **Almas do Shadow Fiend** (card do Necromastery em Habilidades, `ui.souls`, padrão 0): somam `almas × dano por alma` no dano de ataque
  (`bonusDamage` de `computeHeroStats`). Máximo e dano por alma vêm de `nevermore_necromastery` (Liquipedia, reserva
  dotaconstants). Não entram na tabela de progressão nem no Lv 0.
- **Shadowraze soma `almas × damage_per_soul`** (`AbilityDef.damagePerSoul`, valor 2 do dotaconstants; dano manual ⚙
  ignora). Conferido no jogo instalado: `pak01_dir.vpk` → `scripts/npc/heroes/npc_dota_hero_nevermore.txt`.
- **Pendente:** no VPK, `necromastery_damage_per_soul` é 1 com `hero_levelup +0.8` e `levelup_interval 6`. O app usa 1
  fixo até a fórmula ser conferida no jogo.
- **Lv 0 = valores crus do dataset**: sem bônus de atributos em HP, mana, armadura, dano ou AS. Pela fórmula pura, Lv 0
  daria o mesmo que Lv 1, então essa diferença é intencional.
- `attackTime = BAT / (AS/100)`. Attack point e backswing de ataque também são divididos por `AS/100`.
- No dataset, `base_attack_time` = **attack speed base (100)**, não o BAT. O BAT é `attack_rate`.
  `normalizeHero` já converte isso.

### Simulação do combo — `simulateCombo(steps, opts)`

Para cada etapa, em ordem, com `t` = instante em que a ação começa:

1. **Dano** (`stepDamage`): ataque básico = dano médio; senão, dano manual (⚙) → `ability.compute(ctx)` →
   `damageByLevel[nível]`.
2. **Carga** (`ability.charge`): `time` soma o preparo antes do cast point; `distance` substitui a distância do alvo
   na viagem do projétil. O valor fica em `step.params.charge` e é limitado por `chargeValue()`.
3. **Tempo da ação** (`stepTiming`):
   - magia: `carga + castPoint + canalização + (cortar ? 0 : backswing)`.
     A canalização só conta com `isChanneled`; usa a duração calculada.
   - ataque → ataque: `attackTime` (cortar o backswing não acelera ataques seguidos);
   - ataque → magia: `attackPoint` (com corte) ou `attackPoint + attackBackswing` (sem corte);
   - último ataque do combo: só `attackPoint`.
   - Cast point e backswing são lidos **da habilidade atual** (`ability.castPoint/castBackswing`), não da etapa salva.
     Assim, dados atualizados valem também para combos antigos.
4. **Impacto** = fim do cast point + `damageDelay` + `distância / projectileSpeed`.
   **Fim do dano** = impacto + `damageDuration` (DoT).
5. **Acúmulo** (`ability.stack`, ex.: Shadowraze): soma um bônus por acerto anterior dentro da janela.
6. **Efetivo**: mágico × (1 − resistência), com debuffs ativos combinados de forma multiplicativa (`combineMagicResist`,
   ex.: Ancient Seal); físico × `armorMultiplier(armadura)`; puro sem redução.
7. Mana somada; avisos de **cooldown** (mesma habilidade dentro do CD) e de **nível mínimo** (skill 1/3/5/7, ult 6/12/18).
8. `disable` (stun/root/etc.) retornado por `compute` é somado em `disableTotals`.

**Métricas finais:** `executionTime` (fim da última ação), `totalDamageDuration` (maior fim de dano), DPS = dano ÷
`totalDamageDuration`, `backswingSavings` (comparado a não cortar).

## Prioridade das fontes de dados

**Regra: o jogo manda; o que ele não tiver vem da Liquipedia** (e por último OpenDota/dotaconstants).

| Do jogo (`src/data/vpk/*.json`) | Continua na Liquipedia |
|---|---|
| Status base do herói (incluindo HP/mana e velocidade do projétil) | Backswing de ataque e de magia |
| Mana, cooldown, cast point, alcance e tipo de dano das habilidades | Conversões de atributo (20 HP/STR etc.) |
| Atributos das habilidades que o app já conhece (`c.attr`) | Dano das habilidades sem mapeamento |
| Dano das habilidades listadas em `src/data/vpkDamageKeys.json` | Lista de habilidades, nomes e ícones (OpenDota/dotaconstants) |

- **Leitura automática no `npm run dev` e `npm start`** (`predev`/`prestart`) e pelo botão **Ler dados do jogo**
  (`/api/dota?game=1`). Grava em `.cache/vpk.json`; sem o jogo ou com falha, vale a última leitura e depois a
  reserva `src/data/vpk/`. Com o servidor já aberto, um patch do Dota só entra pelo botão.
- `src/lib/vpk.ts` **procura a pasta do Dota a cada leitura** (`DOTA_DIR`, registro do Windows,
  `libraryfolders.vdf`, pastas comuns): nunca fixe o caminho, o jogo pode ser reinstalado em outro lugar.
- `npm run extract:vpk` atualiza também a reserva do repositório. Somente leitura nos arquivos do jogo.
- `vpkDamageKeys.json` diz qual campo do jogo é o dano (`damage`) ou o dano no tempo (`perSecond` × `duration`).
  Habilidade nova: acrescente à mão. Pendentes de conferência no jogo: `ancient_apparition_ice_blast`,
  `witch_doctor_maledict`, `snapfire_spit_creep`, `omniknight_purification`, `tusk_ice_shards`.
- `AbilityDef.fromGame` lista os campos vindos do jogo (selo **Jogo**). Ajuste manual de cast point/tipo em
  `abilitiesData.ts` só vale quando o jogo não tem o campo.
- O VPK não trouxe backswing nem conversões de atributo nos textos lidos. A tabela abaixo mostra as reservas.

| Dado | 1ª fonte | 2ª fonte | Reserva |
|---|---|---|---|
| Status base do herói (atributos, ganhos, dano, armadura, regen, velocidade, alcance, BAT, AS base, primário) | Liquipedia `{{Hero infobox}}` | OpenDota `heroStats` | — |
| HP/mana base | Jogo (VPK): 200/75; Huskar 0 e Ogre Magi 120 de mana | OpenDota | 120 / 75 |
| Conversões de atributo | Liquipedia `{{G|...}}` (`constants.json`) | — | números em `dotaMath.ts` |
| Mana, cooldown | Liquipedia `mp`, `cd` | dotaconstants `mc`, `cd` | — |
| Dano | Liquipedia trait `Damage` (ou `Damage per Second` × `Duration`) | dotaconstants `dmg`/atributos (heurística) | — |
| Tipo de dano | Liquipedia `damage0` | dotaconstants `dmg_type` | mágico |
| Alcance de conjuração | Liquipedia `cast range` | dotaconstants `abilitycastrange` | — |
| AoE, projétil, atraso, lista/ordem/comportamento das habilidades | dotaconstants | — | heurísticas em `normalize.ts`/`abilityInfo.ts` |
| Cast point | Liquipedia `cast point` | dotaconstants `abilitycastpoint` | 0,3 |
| Backswing de magia | Liquipedia `cast backswing` | override manual em `abilitiesData.ts` | 0,5 → exibido como **N/A\*** |
| Attack point | Liquipedia `atkpoint` | OpenDota `attack_point` | 0,4 |
| Backswing de ataque | Liquipedia `atkbacks` | — | resto do ciclo de ataque → **N/A\*** |

- `Hero.statsSource` (`"liquipedia" | "opendota"`) e `Hero.statsPatch` aparecem no selo "Status: Liquipedia 7.41f" do cabeçalho.
- **A Liquipedia atualiza sozinha**: o servidor busca de novo quando o dado tem mais de 24h (em 2º plano, sem travar a
  resposta) e grava em `.cache/liquipedia.json`; reiniciar o servidor não refaz a busca. ↻ Atualizar força (máx. 1x/10 min).
  Resultado incompleto (< 90% dos heróis) é descartado e os dados atuais continuam valendo.
- **Filtros de sanidade** (em `liquipedia.ts`/`normalize.ts`): valores com `%` não viram mana/CD/dano; dano que sobe e desce
  (ex.: erro de digitação "570/6850/800") é ignorado; níveis extras (valor com Aghanim) são cortados no nº de níveis do jogo.
- `AbilityDef.fromLiquipedia` lista os campos que vieram de lá (selo **LQ** no card) e `AbilityDef.lqTraits` guarda todos os
  traits numéricos (`{ "Damage": [65,125,185,245], ... }`).
- Para ver o que a Liquipedia tem de uma habilidade: `node -e "console.log(require('./src/data/liquipedia/abilities.json').abilities.lina_dragon_slave)"`.
- `AbilityDef.animationSource`: `"liquipedia" | "manual" | "default"`. A UI mostra **N/A\*** quando é `default`.
- **Liquipedia vence o override manual de backswing.** Para forçar o manual (ex.: Unstable Concoction usa os tempos do
  *Throw*), use `lockAnimation: true` no override.

## Receitas para tarefas comuns

### Mapear uma habilidade (fórmula, DoT, parâmetros)

Em `ABILITY_OVERRIDES` (`src/data/abilitiesData.ts`), use a chave interna da habilidade (veja em
`src/data/snapshot/hero_abilities.json`). Pode ser um objeto ou uma função `(base) => ({...})`, quando precisar ler os
atributos crus (`base.attribs`).

```ts
crystal_maiden_frostbite: {
  castBackswing: 0.5,                       // só vale se a Liquipedia não tiver o dado
  compute: (c) => {
    const dps = c.attr("damage_per_second"); // valor no nível da skill da etapa
    const dur = c.attr("duration");
    return { damage: dps * dur, detail: `${dps} DPS × ${dur}s`, damageDuration: dur };
  },
},
```

- `c.attr(key, nível?)`: atributo cru (dotaconstants) por nível. `c.attr("__damage")` = dano base detectado (Liquipedia primeiro).
- `c.lq(trait, nível?)`: atributo da Liquipedia pelo nome do trait, ex.: `c.lq("Damage")`, `c.lq("Stun Duration")`.
  **Prefira `c.lq`** quando o valor existir na Liquipedia (fonte preferida do projeto); `c.attr` fica como reserva.
- `c.stats`: status do herói no nível (ex.: `c.stats.int`, `c.stats.attackAvg`).
- `c.params`: parâmetros editáveis declarados em `params: [{ key, label, default, min, max, step }]`. Aparecem no ⚙ da etapa.
- Retorno: `damage`, `detail` (texto mostrado), `damageDuration`, `disable: { label: "Stun", duration }`.
- `...noDamage` marca a habilidade como utilidade (sem dano).
- Outros campos úteis: `damageDelay`, `projectileSpeed`, `isChanneled`, `stack`,
  `magicResistReductionByLevel` + `debuffDurationByLevel`, `note`.
- Para ver os atributos disponíveis: `node -e "console.log(require('./src/data/snapshot/abilities.json').lina_dragon_slave.attrib)"`.

### Magia com carga (preparo/canalização ou distância)

```ts
mirana_arrow: (b) => ({
  charge: { kind: "distance", label: "Distância percorrida", min: 0, max: 3000, step: 50, default: 1500 },
  compute: (c) => { const f = ratio(c.params.charge, 1500); /* … */ return { damage, disable: { label: "Stun", duration } }; },
}),
```

- `kind: "time"` soma o tempo antes do cast point; `kind: "distance"` vira a distância de viagem da etapa.
- Em magias canalizadas no dataset (Powershot, Illuminate, Fortune's End), defina `isChanneled: false` e
  `damageDuration: undefined`. Senão, o tempo é contado duas vezes.
- Helpers no arquivo: `ratio(valor, máx)`, `lerp(min, máx, f)`, `pct(f)`.

### Outras

- **Herói "★ Mapeado":** adicione o `shortName` em `MAPPED_HEROES`.
- **Combo sugerido:** `COMBO_PRESETS[shortName] = ["chave_habilidade", ATTACK, ...]` em `comboPresets.ts`.
- **Apelido de busca:** `EXTRA_HERO_ALIASES[shortName]` em `heroAliases.ts`. Os apelidos do OpenDota e as siglas já
  entram sozinhos.
- **Patch novo:** nada a fazer para o app (OpenDota ao vivo + Liquipedia atualiza sozinha em até 24h, ou na hora com
  ↻ Atualizar). Para manter as **reservas** do repositório em dia: `npm run snapshot` e `npm run scrape:liquipedia`.
- **Novo dado:** procure primeiro na Liquipedia (fonte preferida). Campo novo do infobox → `INFOBOX_FIELDS`; constante
  nova → `CONSTANT_KEYS`; campo novo do Spellcard → `parseSpellcard` (todos em `src/lib/liquipedia.ts`). Depois aumente
  o `PAYLOAD_SCHEMA` e rode `npm run scrape:liquipedia` para regravar a reserva.
- **Liquipedia:** a API exige User-Agent identificado e no máximo 1 requisição a cada 2s. São 4 requisições por
  atualização (3 lotes de 50 páginas + constantes), com pausa de 2,5s. Não transforme isso em requisições por herói nem
  diminua o intervalo de 24h. Títulos diferentes do nome do OpenDota ficam em `TITLE_ALIASES` (ex.: `"Ring Master": "Ringmaster"`).

## Convenções e armadilhas

- **Verifique sempre com `npx tsc --noEmit`.** Para validar cálculos, escreva um script `tsx` temporário que importa o
  snapshot + `buildPayload` + `applyOverrides` + `simulateCombo` e imprime os números. Apague-o depois.
- **Tema:** tokens em `globals.css` (`@theme`). Cores das tipagens: mágico `--color-magical`, físico
  `--color-physical`, puro `--color-pure`. Use `panel`, `panel-title`, `num-input`, `level-slider`.
- **Imagens:** `<img>` normal (sem `next/image`). `HeroPortrait`/`AbilityIcon` **derivam o `src` das props**; não
  guarde o `src` em `useState`, porque a foto não trocava ao mudar de herói.
- **`normalize.ts`, `liquipedia.ts` e `liquipediaCache.ts` são só do servidor** (fs, fetch da Liquipedia). No cliente,
  importe o CDN de `lib/cdn.ts` e os tipos com `import type`.
- **Arrastar etapas:** só a alça ⋮⋮ habilita o `draggable` (`armedId`). Sem isso, sliders dentro da etapa arrastam a linha.
- **Resumo do combo** usa container queries (`@container`, `@xl:`, `@3xl:`), porque fica numa coluna estreita.
- **`AGENTS.md`** é gerado e regravado pelo `next dev`. Pode commitar, não precisa editar.
- **Next 16:** se aparecer API desconhecida, consulte `node_modules/next/dist/docs/` antes de assumir o comportamento
  das versões antigas.

## Limitações conhecidas

- Buffs (God's Strength, Alacrity, Grow...) não alteram o dano dos ataques seguintes do combo.
- DoTs de heróis **não mapeados** são tratados como dano único. Com a Liquipedia, o valor é o **total** do DoT
  (ex.: Blade Fury 425 = 85/s × 5s), mas aplicado num instante só na linha do tempo.
- 49 habilidades ativas não têm backswing em nenhuma fonte (N/A\*), quase todas autocast/toggle.
- As heurísticas de dano/AoE/alcance para heróis não mapeados podem errar em habilidades incomuns; o ⚙ da etapa
  permite corrigir manualmente.
- Sem testes automatizados: a validação é feita com `tsc` + scripts de checagem + conferência visual.
