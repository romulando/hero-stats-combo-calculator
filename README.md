# Hero Stats & Combo Calculator — Dota 2

Calculadora web para Dota 2: status de qualquer herói por nível e simulador de combos. Interface em português, com os
números lidos do **Dota 2 instalado no seu computador**.

![Visão geral com o Shadow Fiend no nível 15](docs/img/01-visao-geral.png)

## O que ele faz

- **Status por nível** (Base e Lv 1–30): atributos (com o +2 automático a partir do nível 15), HP, mana, regen,
  armadura, dano, BAT, attack speed, tempo por ataque, attack point e backswing.
- **Combos**: dano bruto e efetivo por tipagem, mana, tempo de execução, corte de backswing, projéteis, DoTs,
  canalizações, stuns, DPS e linha do tempo.
- **Shadow Fiend**: almas do Necromastery somando no ataque e nas Shadowraze.
- Busca por nome ou apelido (`sf`, `qop`, `wk`, `np`...), filtros por atributo e combos sugeridos.

## Como rodar

### 1. Instale o que precisa

- [Node.js](https://nodejs.org) **20.9 ou mais novo** (o npm vem junto)
- [Git](https://git-scm.com)
- Dota 2 instalado pela Steam (recomendado). Sem ele o app funciona com os dados salvos no repositório.

### 2. Baixe e inicie

```bash
git clone https://github.com/romulando/hero-stats-combo-calculator.git
cd hero-stats-combo-calculator
npm install
npm run dev
```

Antes de subir o servidor, o `npm run dev` lê o jogo e mostra no terminal de onde leu:

```
[vpk] 127 heróis e 1059 habilidades lidos de D:\Steam\steamapps\common\dota 2 beta\game\dota
```

### 3. Abra no navegador

**http://localhost:5000** — ou direto no Shadow Fiend: **http://localhost:5000/?hero=nevermore**

O endereço aceita o nome interno do herói: `nevermore` = Shadow Fiend, `zuus` = Zeus, `furion` = Nature's Prophet.

> A porta 5000 é fixa para não conflitar com outros apps. Para usar outra, mude o `-p 5000` nos scripts `dev` e `start`
> do `package.json`.

### Produção

```bash
npm run build
npm start          # lê o jogo e sobe na porta 5000
```

## Tutorial com o Shadow Fiend

### 1. Escolha o herói e o nível

Busque `sf` na lista à esquerda e arraste a barra de nível (ou use os botões `Lv 1`, `Lv 6`...). A imagem do topo desta
página mostra o SF no nível 15, já com o **+2 de bônus** em cada atributo.

Em **Progressão Lv 0 → 30**, clique em *expandir tabela* para comparar todos os níveis. Clicar numa linha muda o nível.

![Tabela de progressão do Shadow Fiend](docs/img/02-progressao.png)

### 2. Ajuste as habilidades e as almas

Use −/+ para o nível de cada habilidade. No card do **Necromastery**, escolha quantas almas o SF tem: elas somam no
dano de ataque e no dano das Shadowraze. Clique no ícone de uma habilidade para colocá-la no combo.

<img src="docs/img/03-habilidades.png" alt="Habilidades do Shadow Fiend com 20 almas" width="420">

O selo **Jogo** indica dados lidos do jogo instalado; **LQ**, da Liquipedia. Passe o mouse para ver quais campos.

### 3. Monte o combo

Clique em **★ Carregar combo sugerido** ou adicione habilidades e ataques na ordem que quiser. Arraste pela alça ⋮⋮
para reordenar e use o ⚙ para ajustar uma etapa. No exemplo: três razes e o Requiem, nível 15, 20 almas, alvo com 25%
de resistência mágica.

<img src="docs/img/04-combo.png" alt="Sequência e resumo do combo do Shadow Fiend" width="480">

Ao lado ficam o **alvo** (resistência mágica, armadura e distância) e a opção de **cortar o backswing**.

### 4. Veja a linha do tempo

![Linha do tempo do combo](docs/img/05-linha-do-tempo.png)

## Dados do jogo

### Quando são lidos

| Quando | O que acontece |
|---|---|
| `npm run dev` ou `npm start` | Lê o jogo antes de subir o servidor |
| Botão **Ler dados do jogo** (topo do app) | Lê de novo na hora, sem reiniciar. Use depois de um patch do Dota |
| Botão **↻ Atualizar** | Lê o jogo e também busca OpenDota e Liquipedia |

Abrir ou recarregar a página não relê o jogo. Rodar `npx next dev` direto também pula a leitura inicial.

### Como a pasta do Dota é encontrada

A busca é refeita **a cada leitura**, então continua funcionando se você reinstalar a Steam ou o Dota em outro lugar.
O código está em [`src/lib/vpk.ts`](src/lib/vpk.ts).

1. Junta as pastas da Steam:
   - o registro do Windows (`HKCU\Software\Valve\Steam` e `HKLM\SOFTWARE\WOW6432Node\Valve\Steam`);
   - pastas comuns em todas as unidades, de `C:` a `Z:` (`Steam`, `SteamLibrary`, `Program Files (x86)\Steam`,
     `Games\Steam`, `Jogos\Steam` etc.);
   - todas as bibliotecas listadas em `steamapps\libraryfolders.vdf`.
2. Em cada uma procura `steamapps\common\dota 2 beta\game\dota\pak01_dir.vpk`.
3. Havendo mais de uma instalação (sobra de uma antiga), prefere a que a Steam registra como instalada
   (`appmanifest_570.acf`) e, entre elas, a mais nova.

Se a busca não achar, indique a pasta na variável `DOTA_DIR` (ela passa na frente de tudo). No PowerShell:

```powershell
$env:DOTA_DIR = "E:\MeusJogos\steamapps\common\dota 2 beta\game\dota"
npm run dev
```

Fora do Windows, a busca automática não cobre as pastas da Steam: use `DOTA_DIR`.

### O que é feito com os arquivos

Eles são **apenas lidos**: nada é alterado na pasta do Dota, e o app não acessa o processo do jogo. O resultado fica em
`.cache/vpk.json`, dentro do projeto. Sem o Dota (ou com a Steam atualizando), valem a última leitura e depois a reserva
de `src/data/vpk/`; o topo do app avisa **"Jogo não lido, usando dados salvos"**.

## De onde vem cada dado

**O jogo manda; o que ele não tiver vem da Liquipedia.**

| Dado | Fonte |
|---|---|
| Status base dos heróis (atributos, ganhos, HP, mana, regen, armadura, dano, BAT, attack point, velocidades) | Jogo |
| Mana, cooldown, cast point, alcance, tipo de dano e atributos das habilidades | Jogo |
| Dano das habilidades | Jogo (as mapeadas em `src/data/vpkDamageKeys.json`), depois [Liquipedia](https://liquipedia.net/dota2) |
| Backswing de ataque e de magia, conversões de atributo (20 HP por força...) | [Liquipedia](https://liquipedia.net/dota2) |
| Lista de heróis e habilidades, nomes, ícones, apelidos | [OpenDota](https://www.opendota.com) e [dotaconstants](https://github.com/odota/dotaconstants) |
| Fórmulas dos heróis mapeados (★) | `src/data/abilitiesData.ts` |

A Liquipedia é consultada de novo a cada 24h e o OpenDota a cada 6h. Quando um backswing não existe em nenhuma fonte,
aparece **N/A\***: o cálculo usa 0,5s, ajustável no ⚙ da etapa.

## Limitações

- O dano de ataque por alma é fixo em 1. Os arquivos do jogo indicam que ele cresce com o nível, mas a fórmula ainda
  não foi conferida.
- Buffs (God's Strength, Grow...) não alteram os ataques seguintes do combo.
- O Invoker não recebe o +2 automático de atributos.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Lê o jogo e inicia o servidor de desenvolvimento (porta 5000) |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run typecheck` | Checagem de tipos |
| `npm run extract:vpk` | Lê o jogo e atualiza também a reserva do repositório (`src/data/vpk/`) |
| `npm run snapshot` | Atualiza a reserva do OpenDota/dotaconstants |
| `npm run scrape:liquipedia` | Atualiza a reserva da Liquipedia |

## Estrutura

```
src/app/            páginas e a API /api/dota
src/components/     interface (lista de heróis, status, construtor de combo, resumo)
src/lib/            fórmulas (dotaMath.ts), leitura do jogo (vpk.ts), normalização, cache
src/data/           ajustes das habilidades, combos, apelidos e dados de reserva
scripts/            leitura do jogo, snapshot e Liquipedia
docs/img/           capturas usadas neste README
```

Vai editar o projeto? Leia o **[CLAUDE.md](CLAUDE.md)**.

## Stack

Next.js 16 (App Router) · React 19 · TypeScript 5.9 · Tailwind CSS 4

## Créditos e licenças

- Dados de heróis e habilidades: [OpenDota](https://www.opendota.com) e [dotaconstants](https://github.com/odota/dotaconstants) (MIT).
- Status, constantes e tempos de animação: [Liquipedia Dota 2 Wiki](https://liquipedia.net/dota2), sob a licença
  [CC-BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/).
- Dota 2, os nomes, as imagens, os retratos e os dados do jogo são propriedade da **Valve Corporation**. Este é um
  projeto de fã, sem fins comerciais e sem afiliação com a Valve.
