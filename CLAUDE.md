# CLAUDE.md — Painel Financeiro (local-first, PWA)

Guia para qualquer sessão do Claude que mexer neste repositório. Leia inteiro antes de alterar código.

---

## 1. O que é

App financeiro **pessoal, de um único usuário**, que roda 100% no aparelho (PWA instalável, offline).
O dono usa tudo no CPF: gastos pessoais e uma operação de automação de contas no Instagram (nicho adulto).
Receita da operação é lançada **por dia, como total agregado** (diário); contas são criadas em lote e banidas rápido;
insumos (proxy, gmail, perfil, chip) são comprados em lote e consumidos ao longo dos dias; parte do dinheiro fica em USDT.

O app responde, sem mentir: a operação está pagando? quantas contas manter? quanto custa repor? quanto tenho e quanto lucrei?

- **Sem backend, sem login em servidor, sem analytics, sem API paga, sem CDN.**
- Publicado como site estático na **Vercel** (projeto `scaley-app`). O site só entrega os arquivos; **os dados nunca saem do aparelho**
  (exceto o backup remoto opcional, que envia apenas um blob já cifrado ao Supabase Storage do próprio usuário).
- Idioma da interface, do código de domínio e dos commits: **português (pt-BR)**.

### Como o dono pede mudanças
Ele descreve ajustes visuais/funcionais no chat. Antes de implementar: confirme a interpretação em uma lista curta,
implemente, rode a verificação completa (seção 9) e responda com o que mudou e o que ficou pendente.

---

## 2. Comandos

```bash
npm install          # dependências
npm run dev          # dev server (Vite) — service worker NÃO roda em dev
npm run build        # tsc --noEmit + build de produção (PWA) em dist/
npm run preview      # serve dist/ em http://localhost:4173 (SW ativo)
npm test             # Vitest (todos os *.test.ts)
npm run coverage     # cobertura de src/lib/calc (exige 100% das funções)
npm run lint         # ESLint, zero warnings
npx tsc --noEmit     # só tipos
node scripts/gerar-icones.cjs   # regera os PNGs do PWA a partir de public/favicon.svg (usa Playwright global)
```

Node 20+ (testado em 22). TypeScript estrito (`noUncheckedIndexedAccess`, `noUnusedLocals`…).

---

## 3. Stack

Vite 5 · React 18 · TypeScript 5 (estrito) · Tailwind 3 (tokens em CSS variables) · Dexie 4 (IndexedDB) · Zustand 4 ·
react-router-dom 6 · Recharts 2 · WebCrypto (PBKDF2 + AES-GCM) · vite-plugin-pwa (Workbox, generateSW) ·
@fontsource (Inter, JetBrains Mono — locais) · Vitest 2.

Não adicione dependências de runtime sem necessidade real. Nunca carregue nada de CDN.

---

## 4. Arquitetura

```
src/
  types/domain.ts        Entidades (Estado, Transacao, Conta, Fatura, Operacao, DiaOperacao, …)
  lib/calc/              MOTOR DE CÁLCULO: funções puras, sem estado, sem React. 100% das funções testadas.
    datas, dinheiro          utilitários (datas 'YYYY-MM-DD' em UTC; dinheiro em 2 casas, divisão por 0 → null)
    operacao                 métricas por dia/acumuladas, churn, ROI, payback, contas mínimas, alertas
    caixa                    visão de caixa unificada (ganhos/gastos/lucro por período), total estimado BRL, limites
    contas, cartao           saldos, ciclo de fatura, limite disponível, saldo após faturas
    categorias, assinaturas  tetos, recorrência, custo fixo diário, vencimentos
    estoque                  custo médio ponderado, consumo
    globais, relatorio       burn rate, runway, filtros, totais por moeda, comparativo mensal
    simulador, calculadora   simulação de operação e calculadora simples de ROI
  lib/crypto/            cripto.ts (primitivas) e vault.ts (cofre: PIN, recuperação, tentativas)
  lib/schema/            validador de esquema sem dependências + esquema do Estado
  lib/db.ts              Dexie: tabelas `vault` (1 documento cifrado) e `meta` (só contador de tentativas)
  lib/extrato.ts         leitura de OFX/CSV de bancos (puro, testado)
  lib/backup.ts          backup cifrado com senha própria + Supabase Storage
  lib/notificacoes.ts    Notification API / service worker
  lib/armazenamento.ts   navigator.storage.persist() e status
  lib/format.ts          formatação pt-BR e leitura de valores digitados (sem regra de negócio)
  lib/formulas.ts        textos das fórmulas exibidas nos tooltips
  lib/rotulos.ts         rótulos de exibição compartilhados
  domain/                MUTAÇÕES PURAS com as regras de integridade: (estado, dados, ctx) → novo estado
  store/app.ts           Zustand: estado completo em memória; aplicar()/executar() é a ÚNICA porta de mutação
  store/persistencia.ts  persistir(): ÚNICO ponto de escrita em disco (debounce 400 ms, fila ordenada)
  store/visoes.ts        orquestra o motor para cada tela (view models). Componentes só leem daqui
  store/lancamento.ts    abre/fecha o lançamento rápido (Gasto/Ganho)
  store/atualizacao.ts   atualização segura do app (service worker) e versão exibida
  hooks/                 bloqueio automático, sessão única entre abas, resumo diário, media queries
  components/ui/         primitivas (Modal=<dialog>, Campo, Lista responsiva, MenuAcoes, Metrica, Valor, Selo…)
  components/            Lancamento (bottom sheet), LinhaTransacao, GraficoAcumulado, SeloSaude, layout/Shell
  pages/                 uma página por rota (lazy, exceto Início e Desbloqueio)
```

### Fluxo de uma mutação (não fure isso)
```
componente → executar(fn) → fn(estado, ctx) em src/domain/ (valida, lança ErroDominio)
          → recalcular() (derivados) → set no Zustand → persistir() → avisarGastos() (alertas)
```
- `executar` mostra o erro de domínio num toast e devolve `false`; nada muda se falhar.
- `ctx = { hoje, agora, novoId }` é injetado: as funções de domínio são determinísticas em teste.

### Derivados são sempre recalculados dos fatos
`conta.saldoAtual`, `fatura.total/valorPago/status`, `insumo.estoqueAtual/custoUnitario` saem de transações e movimentos
em `domain/derivados.ts`. Excluir uma transação reverte saldo, fatura e estoque sozinho. Nunca edite esses campos direto.

### Rotinas automáticas (`domain/rotinas.ts`), ao desbloquear e ao salvar assinatura
1. Remove dados de exemplo de versões antigas (`removerDadosExemplo`, idempotente).
2. Fecha faturas cuja data de fechamento chegou.
3. Gera assinaturas devidas (idempotente por mês via `ultimaGeracao`).

---

## 5. Banco de dados e segurança

- **Onde ficam os dados:** IndexedDB do navegador (`painel-financeiro`), tabela `vault`, **um único registro cifrado**
  `{ id:'principal', salt, iv, ciphertext, versao, atualizadoEm, chavePin, recuperacao, iteracoes }`.
  Não há banco em servidor. Cada aparelho tem seu próprio cofre; migrar = backup → importar.
- **Chaves:** uma DEK aleatória (AES-GCM 256) cifra o documento. A DEK é guardada embrulhada duas vezes:
  pela chave do PIN e pela do código de recuperação (PBKDF2-SHA256, 600.000 iterações, salt 16 B). IV de 12 B novo a cada gravação.
- **PIN:** 6 dígitos. Erro mostra só "PIN incorreto". Da 5ª falha em diante: espera de 30 s, 60 s… até 1 h (persiste em `meta`).
- **Código de recuperação:** 120 bits, mostrado uma vez, uso único (ao usar, gera outro). Redefine o PIN sem recifrar dados.
- **Bloqueio:** inatividade (config), app em segundo plano (imediato), janela sem foco por 30 s; máscara (blur) imediata ao perder foco.
  Outra aba que desbloqueia bloqueia as demais (`useSessaoUnica`, BroadcastChannel) — evita gravações concorrentes.
- **Armazenamento persistente:** ao abrir o cofre, `navigator.storage.persist()`; status na tela de Backup.
- **CSP** (só no build, em `vite.config.ts`): `default-src 'self'`; `connect-src 'self' https://*.supabase.co`. Nenhum script inline.
- **Proibido:** localStorage/sessionStorage para dados (ESLint barra), texto claro no IndexedDB, telemetria, CDN, API de câmbio.
- Limitação conhecida: com uma cópia do IndexedDB, um PIN de 6 dígitos pode ser testado offline; a espera progressiva protege só a UI.

### Mudou o formato do Estado?
1. Atualize `types/domain.ts` **e** `lib/schema/estado.ts` (o esquema rejeita campos desconhecidos — cofre/backup não abre).
2. Campo novo opcional: basta `opcional(...)` no esquema. Mudança incompatível: suba `VERSAO_ESTADO` e escreva a migração em `migrar()`.
3. Rode os testes de esquema (`dominio.test.ts`) e o fluxo real (criar cofre → recarregar → desbloquear).

---

## 6. Regras de negócio (resumo do que está implementado)

- **Pessoal e operação unificados na UI.** `transacao.escopo` ainda existe ('pessoal' | 'operacional'): vem da categoria escolhida
  (categorias têm grupo). Receita vale nos dois grupos. Relatórios filtram por grupo.
- **Banco:** despesa/receita alteram o saldo; **cartão** não mexe em banco: soma na fatura do ciclo e reduz o limite.
- **Ciclo da fatura** = mês de fechamento; compra no dia do fechamento ou depois vai para o mês seguinte; se a fatura do ciclo
  não está aberta, vai para o próximo ciclo aberto. Pagamento = transferência banco→cartão (neutra em relatório). Estorno = excluir
  a compra (bloqueado se a fatura já foi paga).
- **Transferência** só entre contas da mesma moeda. **Ajuste** exige motivo, grava o delta, não é receita nem despesa.
- **Insumo:** compra = despesa + entrada de estoque (atômico); consumo (no diário) = saída de estoque, compõe o custo do dia, sem transação.
  Estoque nunca negativo. Custo unitário = média ponderada.
- **Diário:** único por operação+data; dia fechado não edita; banidas ≤ ativas (no dia e nos seguintes). Pode gerar lançamentos de
  caixa vinculados (`vinculo: diaReceita/diaCusto`); dia novo já sugere a primeira conta BRL.
- **Visão de caixa (Início):** ganhos = receitas + receita do diário **sem** lançamento vinculado; gastos = despesas (banco e cartão)
  + custo direto do diário sem lançamento. Consumo de insumo não entra (saiu na compra). Nada conta duas vezes.
- **Moedas:** totais sempre separados por moeda. Única exceção pedida pelo dono: o card de saldo mostra
  "Total estimado em BRL" = BRL + USDT × cotação **manual** (rotulado como estimativa; null sem cotação).
- **Métricas da operação:** fórmulas da especificação em `lib/calc/operacao.ts` (janelas de 7 dias por calendário).
  `custoVariavelPorConta` = média 7d de custoDireto ÷ contas ativas (escolha conservadora, ver README).
- **Alertas da operação:** "no osso", "margem comprimida", "sugere morta", "sem payback" (limites fixos em `LIMITES_ALERTA`).
- **Importar extrato:** OFX/CSV lidos no aparelho; dedupe por `importId` (FITID ou data+valor+descrição); opção de manter o saldo atual.
- **Notificações:** só com o app aberto/desbloqueado (dados cifrados, sem servidor). Resumo diário no horário; alertas de limite
  diário/mensal, teto de categoria e gasto > 2× média de 30 dias. Também aparecem como toast.
- **Dados iniciais:** só categorias-base e os 4 insumos (proxy GB, gmail, perfil, chip). **Nenhum dado fictício.**
  Configurações → "Zerar dados" apaga tudo mantendo PIN, perfil e preferências; "Apagar tudo" remove o cofre.

---

## 7. Convenções de código

- **Nada de cálculo em componente.** Conta nova → função pura em `src/lib/calc/` **com teste** (a cobertura de funções é 100%
  e o `npm run coverage` falha abaixo disso); composição para a tela → `src/store/visoes.ts`.
- Mutação nova → função em `src/domain/` que recebe `(estado, dados, ctx)`, valida com `exigir/falhar` (ErroDominio) e devolve novo estado.
  Teste em `src/domain/dominio.test.ts`.
- Datas de calendário: strings `'YYYY-MM-DD'`; mês `'YYYY-MM'`. Use `lib/calc/datas.ts` (UTC). Instantes: ISO completo.
- Dinheiro: `arred2`/`somar` de `lib/calc/dinheiro.ts`. Divisão por zero → `null`, exibido como "—" (nunca "0%").
- Valores digitados: `lerValor` ("1.234,56", "1.000" = mil, "10.5" = 10,5). Exibição: `moeda`, `pct`, `data` de `lib/format.ts`.
- Nomes em português (`criarConta`, `saldoAtual`). Componentes em PascalCase; arquivos de página com `export default`.
- Arquivos `.tsx` exportam só componentes (regra de fast refresh): constantes vão para `lib/rotulos.ts`, stores para `store/`.

### Design e acessibilidade
- Tokens em `src/index.css` (`--bg`, `--surface`, `--borda`, `--texto`, `--texto-fraco`, `--positivo`, `--negativo`, `--alerta`, `--acento`…),
  tema escuro padrão e claro alternável (`data-tema` no `<html>`). No tema claro, texto colorido usa as variantes `*-texto` (AA).
- **Verde/vermelho só em valores**, sempre com sinal (+/−); estado nunca só por cor (selos têm texto/ícone).
- Números em JetBrains Mono com `tabular-nums` (classe `.num`); texto em Inter.
- Todo número do painel usa `<Metrica>` com fórmula e período no botão de info (sem depender de hover).
- Celular (≤1024 px): bottom nav de 5 itens, botão +, tabelas viram cards com deslizar (máx. 3 ações; resto em "Mais"),
  filtros em bottom sheet. Desktop: sidebar, tabelas ordenáveis, menu "⋯" quando há mais de 2 ações, atalhos N (gasto), R (ganho), L (bloquear), G (início).
- Alvos de toque ≥ 44 px, foco visível, `aria-live` nos toasts, `prefers-reduced-motion` respeitado, labels em todos os campos.
- **Zero rolagem horizontal de 320 a 2560 px.** Use `min-w-0`, `truncate` e grids que colapsam.

---

## 8. Armadilhas conhecidas

- **Tailwind lê comentários e strings** de `src/**/*.{ts,tsx}`: texto como `[-3:BRT]` vira classe CSS inválida e quebra o build
  (warning de CSS). Testes já estão fora do `content`; evite colchetes com conteúdo estranho em comentários.
- **Caracteres invisíveis** (NBSP, BOM) literais quebram o lint (`no-irregular-whitespace`): use escapes (`' '`, `'﻿'`).
- **WebCrypto + TS ≥ 5.7:** use o tipo `Bytes = Uint8Array<ArrayBuffer>` de `lib/crypto/cripto.ts`.
- **Recarregar a página bloqueia o cofre** (o estado vive só em memória). Em testes E2E navegue com `history.pushState` + `popstate`.
- O service worker só existe no build (`npm run preview`). Ver "Atualização do app no aparelho" na seção 10.
- CSP bloqueia script inline: ferramentas de teste que injetam script precisam de `bypassCSP`.
- `Modal` usa `<dialog>` nativo (top layer): menus dentro de células de tabela não podem estar em contêiner com `overflow-hidden`.

---

## 9. Verificação antes de entregar (obrigatório)

```bash
npx tsc --noEmit && npm run lint && npm run coverage && npm run build
```
Tudo precisa passar sem warning. Depois, no build servido (`npm run preview`), valide no Chromium (Playwright já instalado no ambiente):
fluxo real (criar PIN → lançar → bloquear → desbloquear), ausência de rolagem horizontal nas larguras 320/390/768/1024/1280/2560,
axe-core WCAG 2.1 AA sem violações, nenhuma requisição externa e nenhum erro de console.

---

## 10. Deploy

- Vercel, projeto `scaley-app`, ligado ao GitHub `daviprdev/Scaley-App`. Cada push no branch de produção publica sozinho.
- `vercel.json`: framework vite, build `npm run build`, saída `dist`, rewrite SPA para `index.html`, `sw.js`/`index.html` sem cache,
  assets imutáveis, cabeçalhos de segurança.
- Branch de produção hoje: o branch padrão do repositório. Depois do merge no `main`, ajustar em Vercel → Settings → Git.
- Não há variáveis de ambiente nem segredos: nada a configurar na Vercel.
- **Produção hoje:** a Vercel usa `main` como branch de produção e o código está no branch do PR, então pushes viram
  *preview*. Para publicar em produção sem merge: `create_deployment` com `target: "production"` e `deploymentId` do preview
  (promover não funciona em deploy de preview). Depois do merge no `main`, cada push no `main` publica sozinho.

### Atualização do app no aparelho (service worker)
- `registerType: 'prompt'` + `clientsClaim` (`vite.config.ts`); lógica em `src/store/atualizacao.ts`.
- O app procura versão nova ao abrir, ao voltar para a aba (`visibilitychange`), ao reconectar e a cada 30 min (`reg.update()`).
- Cofre **bloqueado** → aplica na hora. Cofre **aberto** → aviso "Nova versão… Atualizar agora": grava o pendente (`descarregar()`),
  manda `SKIP_WAITING` ao SW em espera e recarrega no `controllerchange`. Se a atualização estiver pendente e o cofre bloquear, aplica.
- Nunca use `skipWaiting` automático: recarregar no meio de uma edição perderia dados e o JS antigo pediria chunks que já não existem.
- Versão exibida em Configurações → Sobre (`__VERSAO_APP__` = commit da Vercel + data do build; `VERSAO_APP` sobrescreve, útil em testes).
- Aparelhos com versões anteriores a este mecanismo atualizam ao fechar o app por completo e abrir de novo (às vezes duas vezes).

---

## 11. Git

- Commits em português, descritivos. Não commitar `dist/`, `coverage/`, `node_modules/`.
- Não abrir PR nem fazer merge sem o dono pedir.
