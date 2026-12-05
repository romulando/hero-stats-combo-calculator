# Hero Stats & Combo Calculator — Dota 2

Calculadora web para Dota 2:

- **Status por nível** de qualquer herói (Base/Lv 0 e Lv 1–30): atributos, HP, mana, regen, armadura, dano de ataque,
  BAT, attack speed, tempo por ataque (com attack point e backswing) e tabela de progressão completa.
- **Simulador de combos**: monte a sequência de habilidades e ataques e veja:
  - dano bruto e efetivo por tipagem (mágico, físico, puro), considerando resistência mágica e armadura do alvo;
  - mana necessária × mana disponível;
  - tempo de execução, cast point, backswing (com opção de **cortar o backswing**), viagem de projéteis, DoTs e
    canalizações;
  - magias que dependem de carga ou distância (Sacred Arrow da Mirana, Unstable Concoction do Alchemist, Powershot...);
  - stuns e disables somados, DPS do combo e uma linha do tempo visual.
- Busca de heróis por nome ou apelido (`sf`, `qop`, `wk`, `np`, `naix`...), filtros por atributo e combos sugeridos.
- Dados da **Liquipedia** como fonte principal (status dos heróis, mana, cooldown, dano, tempos de animação, constantes
  do patch), **atualizados sozinhos a cada 24h**, com OpenDota/dotaconstants como reserva e um snapshot embutido para
  funcionar offline.

Interface em português (pt-BR), com tema escuro inspirado no Dota.

## Requisitos

- **Node.js 20.9 ou mais novo** (testado com Node 26 e npm 11)
- npm (vem com o Node)

## Instalação

```bash
git clone https://github.com/romulando/hero-stats-combo-calculator.git
cd hero-stats-combo-calculator
npm install
npm run dev
```

Abra **http://localhost:5000**.

> A porta 5000 é fixa de propósito, para não conflitar com outros apps. Para usar outra, mude o `-p 5000` dos scripts
> `dev` e `start` no `package.json`, ou rode `npx next dev -p 3000`.

Dica: `http://localhost:5000/?hero=nevermore` abre direto num herói. Use o nome interno do jogo:
`nevermore` = Shadow Fiend, `zuus` = Zeus, `furion` = Nature's Prophet.

## Produção

```bash
npm run build
npm start          # também na porta 5000
```

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (porta 5000) |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run typecheck` | Checagem de tipos (TypeScript) |
| `npm run snapshot` | Atualiza o fallback offline (`src/data/snapshot`) com os dados atuais do OpenDota/dotaconstants |
| `npm run scrape:liquipedia` | Regrava a reserva offline da Liquipedia (`src/data/liquipedia/`) e mostra as diferenças com o OpenDota |

O app se atualiza sozinho: o OpenDota é buscado ao vivo (cache de 6h) e a Liquipedia é consultada de novo a cada 24h, em
segundo plano, com o resultado salvo em `.cache/`. O botão **↻ Atualizar** força a busca na hora (a Liquipedia no máximo
1 vez a cada 10 min, para respeitar a API). Os dois scripts só renovam as reservas offline guardadas no repositório.

## De onde vêm os dados

| Dado | Fonte |
|---|---|
| Mana, cooldown, dano, tipo de dano, cast point, alcance das habilidades | [Liquipedia](https://liquipedia.net/dota2) (dotaconstants como reserva) |
| Lista de heróis, papéis, HP/mana base, apelidos | [OpenDota](https://www.opendota.com) `/api/heroStats` |
| Lista e ordem das habilidades, AoE, projéteis, comportamento | [dotaconstants](https://github.com/odota/dotaconstants) |
| Status base dos heróis (atributos, ganhos, dano, armadura, regen, BAT, attack point/backswing) | [Liquipedia](https://liquipedia.net/dota2) (OpenDota como reserva) |
| Conversões de atributo do patch (20 HP por força, 12 mana por inteligência, 1/6 de armadura por agilidade...) | [Liquipedia](https://liquipedia.net/dota2) |
| Backswing de magias | [Liquipedia](https://liquipedia.net/dota2) |
| Fórmulas e ajustes finos dos heróis mapeados (★) | `src/data/abilitiesData.ts` |

Quando um backswing não existe em nenhuma fonte, a interface mostra **N/A\***. Nesse caso o cálculo usa 0,5s, e o valor
pode ser ajustado no ⚙ de cada etapa do combo.

## Estrutura

```
src/app/            páginas e a API /api/dota
src/components/     interface (lista de heróis, status, construtor de combo, resumo)
src/lib/            fórmulas (dotaMath.ts), normalização dos dados, cache, formatação
src/data/           ajustes das habilidades, combos sugeridos, apelidos, snapshot e dados da Liquipedia
scripts/            geração do snapshot e scraper da Liquipedia
public/heroes/      retratos dos heróis
```

Vai editar o projeto? Leia o **[CLAUDE.md](CLAUDE.md)**. Ele explica o fluxo de dados, as regras de cálculo, a
prioridade das fontes e o passo a passo das tarefas comuns: mapear uma habilidade, criar uma magia com carga,
adicionar combos e apelidos.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 5.9 · Tailwind CSS 4

## Créditos e licenças

- Dados de heróis e habilidades: [OpenDota](https://www.opendota.com) e [dotaconstants](https://github.com/odota/dotaconstants) (MIT).
- Status dos heróis, constantes e tempos de animação: [Liquipedia Dota 2 Wiki](https://liquipedia.net/dota2), sob a licença
  [CC-BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- Dota 2, os nomes, as imagens e os retratos dos heróis são marcas e propriedade da **Valve Corporation**. Este é um
  projeto de fã, sem fins comerciais e sem afiliação com a Valve.
