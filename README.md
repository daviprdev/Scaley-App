# Painel Financeiro (local-first, PWA)

> Guia completo para desenvolvimento (arquitetura, regras, armadilhas e checklist): **[CLAUDE.md](CLAUDE.md)**.

Painel pessoal e operacional que roda 100% no aparelho: sem backend, sem conta, sem telemetria.
Os dados ficam num único documento cifrado (AES-GCM 256) no IndexedDB, aberto por um PIN de 6 dígitos.

## Rodar

```bash
npm install
npm run dev          # desenvolvimento
npm run build        # tsc --noEmit + build de produção (PWA)
npm run preview      # serve o build (o service worker só roda no build)
npm test             # Vitest
npm run coverage     # cobertura do motor de cálculo (exige 100% das funções)
npm run lint         # ESLint sem warnings
```

Os ícones PNG do PWA já estão em `public/`. Para regerá-los a partir de `public/favicon.svg`:
`node scripts/gerar-icones.cjs` (usa Playwright/Chromium instalado globalmente).

## Arquitetura

```
src/
  types/domain.ts       entidades da especificação (+ poucos campos técnicos, listados abaixo)
  lib/calc/             MOTOR DE CÁLCULO — funções puras, sem estado, 100% testadas
  lib/crypto/           WebCrypto (PBKDF2-SHA256 600k → AES-GCM 256) e o cofre (PIN, recuperação, tentativas)
  lib/schema/           validador de esquema sem dependências + esquema completo do estado
  lib/db.ts             Dexie: tabela `vault` (1 documento cifrado) e `meta` (só contador de tentativas)
  lib/backup.ts         backup cifrado com senha própria + envio do blob ao Supabase Storage do usuário
  domain/               mutações puras com as regras de integridade (lançar, pagar fatura, diário…)
  store/app.ts          Zustand: estado completo em memória; toda mutação passa por aplicar()
  store/persistencia.ts persistir(): ÚNICO ponto de escrita (JSON → AES-GCM → IndexedDB, debounce 400 ms)
  store/visoes.ts       orquestra o motor para cada tela; componentes não fazem conta
  components/ pages/    interface
```

Fluxo de uma mutação: componente → `executar(fn)` → função de `domain/` (valida e devolve novo estado)
→ `recalcular()` (saldos, faturas e estoque derivados dos fatos) → `set` no Zustand → `persistir()`.

Campos derivados (`saldoAtual`, `fatura.total/valorPago/status`, `insumo.estoqueAtual/custoUnitario`) são sempre
recalculados a partir de transações e movimentos. Por isso excluir uma transação reverte saldo, fatura e estoque
automaticamente, e uma importação nunca carrega um saldo inconsistente.

### Cofre e chaves

- Uma chave de dados (DEK) aleatória cifra o documento. A DEK é guardada duas vezes: cifrada pela chave do PIN
  e pela chave do código de recuperação (cada uma com salt de 16 bytes e PBKDF2 de 600.000 iterações).
- O código de recuperação (120 bits, mostrado uma única vez) redefine o PIN sem recifrar os dados e é de uso único:
  ao ser usado, um novo código é gerado.
- PIN errado só gera "PIN incorreto". A partir da 5ª falha há atraso progressivo (30 s, 60 s, 120 s… até 1 h),
  que persiste entre recargas.
- Cada gravação usa IV novo de 12 bytes. Nada em texto claro vai para o IndexedDB nem para o localStorage.
- Bloqueio: por inatividade (configurável), imediato quando o app vai para segundo plano, e 30 s depois de a janela
  perder o foco. Os valores ficam mascarados na hora em que o foco sai.

### Campos técnicos acrescentados às entidades

Todos são necessários para as regras da especificação:
`transacao.contaDestinoId` (transferência), `faturaId`, `assinaturaId`, `vinculo` (o que gerou a transação:
pagamento de fatura, diário, compra de insumo, assinatura); `categoria.arquivada`; `movimentoEstoque.motivo` e
`criadoEm`; `config.ultimaOrigem/ultimaCategoria` (pré-seleção do lançamento rápido).

## Decisões de interpretação (revise se discordar)

1. **Diário é a fonte das métricas de operação.** Receita, custo direto e consumo vêm só de `diaOperacao`.
   O diário pode, opcionalmente, criar os lançamentos de caixa (receita creditada / custo debitado) vinculados ao dia.
   No lançamento rápido, "operação" é só uma etiqueta (para relatórios), para nunca contar a mesma receita duas vezes.
2. **`custoVariavelPorConta`** (não definido na especificação) = média, nos últimos 7 dias, de custo direto ÷ contas ativas.
   Como `custoMedioConta7d` também inclui o custo direto, há sobreposição: o número de contas mínimas fica
   **conservador** (superestima). Se preferir, troque por 0 em `resumoOperacao`.
3. **"Custo direto fixo médio"** em `custoFixoDiario` = despesas operacionais em BRL de categorias do tipo *fixo*,
   nos últimos 30 dias, sem as geradas por assinatura (que já entram pela outra parcela), ÷ 30.
4. **receitaPorContaVivaMedia** = média dos últimos 7 dias com contas ativas > 0.
5. **Janelas de 7/30 dias** são por calendário: (data − N, data].
6. **Ciclo da fatura** = mês de fechamento. Compra antes do dia de fechamento cai no próprio mês; no dia ou depois, no seguinte.
   Se a fatura do ciclo já não está aberta, vai para o próximo ciclo aberto.
7. **Pagamento de fatura** é uma transferência banco → cartão (neutra em relatório); a despesa já foi contada na compra.
8. **Burn rate** = despesas em BRL (banco e cartão, todos os escopos) ÷ 30. Transferências, pagamentos de fatura e ajustes ficam fora.
9. **Operações `simulada`** ficam fora do consolidado; `morta`/`encerrada` continuam somando histórico.
10. **Simulador** modela a base sem reposição (decai pelo churn). "Ponto de prejuízo" = primeiro dia com lucro diário negativo.
    Contas mínimas usam a fórmula de regime com reposição.
11. **Mesclar backup** une por id e mantém o registro local em caso de conflito; dias que colidem
    (mesma operação e data, ids diferentes) são descartados com seus vínculos.

## Ajustes pedidos após a primeira versão

- **Pessoal e operação unificados** (uso tudo no mesmo CPF): não há mais seletor de escopo. O grupo de cada lançamento
  vem da categoria (categorias continuam marcadas como Pessoal/Operação para relatórios e custo fixo). Receita vale nos dois.
- **Visão de caixa unificada** (`src/lib/calc/caixa.ts`): ganhos = receitas + receita do diário sem lançamento no banco;
  gastos = despesas (banco e cartão) + custo direto do diário sem lançamento. Consumo de insumo não entra (o dinheiro saiu
  na compra). Nada conta duas vezes. O diário já sugere a primeira conta BRL para gerar o lançamento de caixa.
- **Total estimado em BRL** = saldo BRL + saldo USDT × cotação manual. Substitui, a pedido, a regra original de nunca
  somar as moedas; fica sempre rotulado como estimativa e os dois saldos continuam visíveis separados.
- **Lucro por período** (mês, ano, total) no lugar do runway.
- **Importar extrato** (OFX e CSV) no próprio aparelho, com mapeamento de colunas, prévia, categoria em lote e
  proteção contra duplicidade (FITID ou data+valor+descrição). Opção de manter o saldo atual (corrige o saldo inicial).
- **Notificações**: resumo do dia e alertas (limite diário/mensal, teto de categoria, gasto acima do dobro da média de
  30 dias). Limitação: sem servidor e com dados cifrados, só disparam com o app aberto e desbloqueado (ou ao desbloquear).
- **Calculadora de ROI** (antes "Simulador"): calculadora simples no topo + simulação de operação.

## Dados iniciais e limpeza

O app começa limpo: só categorias-base e os insumos proxy (GB), gmail, perfil e chip. Versões antigas criavam uma
"Operação exemplo" fictícia; ela é removida automaticamente ao desbloquear. Em Configurações → Zona de perigo há
**Zerar dados** (apaga tudo, mantém PIN, perfil e preferências) e **Apagar tudo** (remove o cofre do aparelho).

## Backup remoto (opcional)

Crie no **seu** projeto Supabase um bucket privado `painel-backup` com políticas de insert/update/select para a
role `anon`. Em *Backup*, informe URL e anon key (ficam dentro do cofre cifrado). O app envia apenas o blob já cifrado
(`backup-atual.json` + uma cópia datada). A CSP do build libera só `https://*.supabase.co`; Supabase self-hosted
exige ajustar `connect-src` em `vite.config.ts`.
