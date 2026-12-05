# Especificação do Projeto: Dota 2 Hero Stats & Combo Calculator

## 1. Visão Geral do Projeto
Criar uma aplicação web interativa (React + TypeScript + Tailwind CSS) onde o usuário pode selecionar qualquer herói do Dota 2, escolher o nível do herói (**Base/Lv 0** e **Lv 1 a 30**) e visualizar:
1. **Atributos e Status completos nível por nível** (Força, Agilidade, Inteligência, HP, Regen de HP, Mana, Regen de Mana, Armadura, Dano de Ataque, Attack Speed, Base Attack Time / Tempo por Ataque, Ataques por Segundo, Velocidade de Movimento).
2. **Simulador de Combo de Habilidades & Ataques** para aquele nível específico, calculando:
   - **Dano Total Bruto e Efetivo** separado por tipagem (**Mágico**, **Físico** e **Puro**).
   - **Consumo total de Mana** e validação se o herói possui mana suficiente no nível selecionado.
   - **Tempo total de execução do combo**, considerando **Cast Point** (ponto de lançamento), **Cast Backswing** (pós-animação com opção de *cancelar/cortar* o backswing) e **duração/ticks** de magias contínuas (DoT/canalizadas).

---

## 2. Fonte de Dados (APIs & Constantes)
- Utilizar dados base do ecossistema **OpenDota / `dotaconstants`** (`https://api.opendota.com/api/heroStats` ou os JSONs estáticos do repositório `odota/dotaconstants`: `heroes.json`, `abilities.json`, `hero_abilities.json`).
- Fazer cache/armazenamento local dos dados para que a troca de heróis e o ajuste de níveis sejam instantâneos no front-end, sem requisições repetidas a cada clique.
- Permitir fallback/estrutura extensível em JSON local para ajustes finos de habilidades, *cast point*, *cast backswing* e mecânicas específicas de combo.

---

## 3. Regras de Cálculo & Fórmulas do Dota 2

### 3.1. Atributos por Nível (`L` de `0` a `30`)
- **Nível 0 (Base Bruta):** representa os valores base crus do herói (`base_str`, `base_agi`, `base_int`, `base_health`, `base_mana`, `base_armor`, `base_attack_min/max`), sem ganhos de nível.
- **Nível `L` (`1` a `30`):** o ganho de atributo só entra a partir do nível 2:
  $$\text{MultiplicadorNível} = \max(0, L - 1)$$
  $$\text{STR}(L) = \text{base\_str} + \text{str\_gain} \times \max(0, L - 1)$$
  $$\text{AGI}(L) = \text{base\_agi} + \text{agi\_gain} \times \max(0, L - 1)$$
  $$\text{INT}(L) = \text{base\_int} + \text{int\_gain} \times \max(0, L - 1)$$

### 3.2. Status Derivados no Nível `L`
- **HP Máximo:**
  $$\text{HP}(L) = \text{base\_health} + 22 \times \text{STR}(L)$$
- **Regeneração de HP:**
  $$\text{HP\_Regen}(L) = \text{base\_health\_regen} + 0.1 \times \text{STR}(L)$$
- **Mana Máxima:**
  $$\text{Mana}(L) = \text{base\_mana} + 12 \times \text{INT}(L)$$
- **Regeneração de Mana:**
  $$\text{Mana\_Regen}(L) = \text{base\_mana\_regen} + 0.05 \times \text{INT}(L)$$
- **Armadura Física:**
  $$\text{Armor}(L) = \text{base\_armor} + 0.167 \times \text{AGI}(L)$$
- **Dano de Ataque (Mínimo, Máximo e Médio):**
  - Se `primary_attr === 'str'`: soma $+\text{STR}(L)$ ao `base_attack_min` e `base_attack_max`.
  - Se `primary_attr === 'agi'`: soma $+\text{AGI}(L)$ ao `base_attack_min` e `base_attack_max`.
  - Se `primary_attr === 'int'`: soma $+\text{INT}(L)$ ao `base_attack_min` e `base_attack_max`.
  - Se `primary_attr === 'all'` (**Universal**): soma $+0.45 \times (\text{STR}(L) + \text{AGI}(L) + \text{INT}(L))$ ao dano base (ou parâmetro configurável de multiplicador Universal conforme patch).

### 3.3. Velocidade de Ataque e Base Attack Time (BAT)
- **Attack Speed Total (`AS`):**
  $$\text{AS}(L) = \text{clamp}(\text{base\_attack\_speed} + \text{AGI}(L) + \text{bônus\_AS},\ 20,\ 700)$$
  *(Onde `base_attack_speed` normalmente é `100`.)*
- **Tempo entre Ataques (Attack Time em segundos):**
  $$\text{AttackTime}(L) = \frac{\text{BAT}}{\text{AS}(L) / 100}$$
  *(Nota: no dataset do OpenDota, o campo do BAT é `attack_rate`.)*
- **Ataques por Segundo:**
  $$\text{AttacksPerSecond}(L) = \frac{1}{\text{AttackTime}(L)} = \frac{\text{AS}(L)}{100 \times \text{BAT}}$$

---

## 4. Sistema de Combo, Tipagem de Dano e Tempos de Animação

### 4.1. Estrutura de Dados de uma Etapa do Combo (`ComboStep`)
Cada magia ou ataque adicionado à sequência do combo deve seguir uma estrutura clara:

```typescript
export type DamageType = 'magical' | 'physical' | 'pure';

export interface AbilityStep {
  id: string;
  name: string;
  icon?: string;
  abilityLevel: number;         // Nível da habilidade (1 a 4, ou 1 a 3 para ultimate)
  damageType: DamageType;       // Tipagem do dano
  damageByLevel: number[];      // Dano bruto por nível da skill
  manaCostByLevel: number[];    // Custo de mana por nível da skill
  castPoint: number;            // Tempo antes da magia sair (segundos)
  castBackswing: number;        // Pós-animação cortável (segundos)
  damageDuration?: number;      // Duração de DoT / canalização após castPoint (segundos)
  projectileSpeed?: number;     // Opcional: velocidade de projétil
  isBasicAttack?: boolean;      // Se true, usa o dano de ataque e AttackTime do herói no nível L
}
```

### 4.2. Cálculo de Dano do Combo (Separado por Tipagem)
Para cada etapa do combo no nível `L` do herói:
1. Acumular o **Dano Bruto** separadamente em:
   - `magical` (Dano Mágico)
   - `physical` (Dano Físico — incluindo auto-ataques adicionados ao combo)
   - `pure` (Dano Puro)
2. Calcular também uma estimativa de **Dano Efetivo** considerando um alvo configurável (padrão: `25%` de resistência mágica base e `0` ou `X` de armadura física):
   - $\text{DanoMágicoEfetivo} = \text{DanoMágicoBruto} \times (1 - \text{ResistênciaMágica})$
   - $\text{MultiplicadorArmadura} = 1 - \frac{0.06 \times \text{Armadura}}{1 + 0.06 \times |\text{Armadura}|}$
   - $\text{DanoFísicoEfetivo} = \text{DanoFísicoBruto} \times \text{MultiplicadorArmadura}$
   - $\text{DanoPuroEfetivo} = \text{DanoPuroBruto}$

### 4.3. Cálculo de Tempo Total do Combo (Cast Point & Corte de Backswing)
Incluir um **toggle na interface**: **"Cancelar Backswing (Cancelamento de Pós-Animação)"** (`true` por padrão).

- **Se `cancelBackswing === true` (execução otimizada):**
  Cada habilidade consome apenas o seu **`castPoint`** antes da próxima ação começar (o `castBackswing` é cortado pelo próximo comando).
  $$\text{TempoAção}_i = \text{castPoint}_i$$

- **Se `cancelBackswing === false` (animação completa sem corte):**
  Cada habilidade consome a animação inteira antes da próxima ação:
  $$\text{TempoAção}_i = \text{castPoint}_i + \text{castBackswing}_i$$

- **Se a etapa for um Ataque Básico (`isBasicAttack === true`):**
  Usa o `AttackTime(L)` calculado pelo BAT e Agilidade do herói no nível `L` (ou `attack_point` se for o último golpe do combo).

- **Métricas de Tempo exibidas ao usuário:**
  1. **Tempo de Execução das Ações (`executionTime`):** soma dos tempos de conjuração/ataque até terminar de soltar a última magia do combo.
  2. **Tempo até o Dano Total Completar (`totalDamageDuration`):** maior instante final considerando magias com dano contínuo (`castPoint + damageDuration`), mostrando exatamente em quantos segundos todo o dano do combo termina de entrar no alvo.
  3. **DPS do Combo:** $\frac{\text{DanoTotal}}{\text{totalDamageDuration}}$.

---

## 5. Requisitos de Interface (UI / UX)

1. **Lista / Grid de Heróis (Painel Esquerdo ou Topo):**
   - Filtro por atributo primário (**Força**, **Agilidade**, **Inteligência**, **Universal**) e barra de busca por nome.
   - Exibir retrato, nome e atributo primário de cada herói.
2. **Painel de Status do Herói Selecionado:**
   - **Seletor de Nível:** botões rápidos para **Base (Lv 0)**, **Lv 1**, **Lv 6**, **Lv 12**, **Lv 18**, **Lv 25**, **Lv 30** + slider contínuo de `0` a `30`.
   - **Cards de Atributos:** `STR`, `AGI`, `INT` (mostrando valor atual + ganho por nível em destaque).
   - **Grid de Status Detalhados:** HP (`+regen`), Mana (`+regen`), Armadura (`% redução física`), Dano de Ataque (`min–max` e médio), BAT, Attack Speed, Tempo por Ataque (`s`) e Ataques/seg.
   - **Tabela / Gráfico de Progressão (Lv 0 a 30):** aba ou seção expansível mostrando todos os níveis lado a lado.
3. **Construtor de Combo Interativo:**
   - Lista das habilidades do herói selecionado (com seletor de nível de cada skill) + botão **"+ Adicionar Ataque Básico"**.
   - Área de **Sequência do Combo** onde o usuário clica para adicionar magias/ataques na ordem desejada, pode reordenar ou remover etapas.
   - Switch **"Cortar Pós-Animação (Cancelar Backswing)"** com explicação visual da economia de tempo em segundos.
   - **Resumo do Combo:**
     - Barra/Cards divididos por cor: **Mágico (Azul)**, **Físico (Vermelho)**, **Puro (Dourado)** + **Dano Total**.
     - Indicador de **Mana Necessária vs. Mana do Herói no Nível `L`** (com alerta caso falte mana).
     - **Tempo de Execução** vs. **Tempo até Dano Total** + linha do tempo visual (*timeline*) mostrando cada skill, seu *cast point*, *backswing* cortado (tracejado) e duração de dano.

---

## 6. Instruções de Implementação para o Claude
1. Organize o código de forma modular e tipada em TypeScript (`types/dota.ts`, `utils/dotaMath.ts`, `data/abilitiesData.ts`, `components/...`).
2. Crie funções puras e bem comentadas para todos os cálculos de nível (`0..30`), BAT/Attack Speed e simulação de combo.
3. Garanta que o app já venha funcional com dados reais dos heróis do Dota 2 (via fetch com fallback estático embutido para pelo menos 10–15 heróis icônicos com suas magias, *cast points*, *backswings* e danos completamente mapeados para teste imediato, como Invoker, Lina, Lion, Juggernaut, Anti-Mage, Zeus, Tiny, Queen of Pain, Shadow Fiend, Crystal Maiden).
4. Use um design moderno em tema escuro (*dark mode* inspirado na UI do Dota 2), responsivo e com feedback visual claro nas fórmulas e tempos.