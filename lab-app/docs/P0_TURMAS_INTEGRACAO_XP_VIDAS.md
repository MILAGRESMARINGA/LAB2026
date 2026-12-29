# P0 — integração de turmas, saldo pessoal, Global e vidas

Auditoria de 26/12/2026, somente leitura. Complementa `PREFLIGHT_DOT_TURMAS.md` (contratos de saída e integridade do plano). Nenhuma RPC funcional foi invocada, nenhuma inscrição, vida, pontuação, flag ou conta foi modificada. Não foram coletados identificadores de leitores. Login e Perfil permanecem fora do escopo.

## 1. Linhas comparadas e nível de evidência

- DOT: `feat/dot-melhorias-previa`, referência `396862d` durante a auditoria. A linha preserva a prévia fictícia, o pedido manual de entrada no GC e o rascunho de turma real separado da competição.
- Homologação anterior no Git: `origin/feat/saidas-jornada-turmas-homologacao` (`f27c824`). Contém cliente autenticado para turma e migrações de saída terminal. Não é uma substituição integral da linha atual.
- Aplicativo oficial: Vercel identificou `labgame-biblia.vercel.app` como alias de deployment `dpl_AwvkyKiMxF95zALCFNQxfXkVx8KL` (READY, produção). A resposta consultada não informa o SHA Git; não atribuir o deployment a um commit com base nela.
- Supabase: catálogo e corpos de funções em LABGAME oficial e LABGAME Homologação, comparados via `pg_proc`, `pg_get_functiondef`, `md5` e grants. A homologação tem funções que não estão representadas integralmente no histórico Git antigo; o código efetivamente hospedado deve ser reconciliado antes de gerar a migração. Não houve login nem E2E autenticado.

## 2. Frontend e contratos existentes

| Área | DOT atual | Branch `f27c824` / homologação |
|---|---|---|
| Liderança | `GroupLeaderDashboard` → `CohortDraftButton` → `features/cohort-drafts.ts` | `ReadingGroups` + `HistoricalCohortPreview.tsx` em prévia autenticada |
| APIs de turma | `lab_reading_cohort_draft_create(uuid,text)` e `draft_get` são as APIs de turma presentes no oficial | `features/historical-cohort-preview.ts`: `list`, `create`, `join`, `leave`, `sync`, `reader_state`, `begin_chapter`, `confirm_chapter`; prefixo `lab_reading_cohort_` e flag `VITE_LAB_HISTORICAL_AUTH_PREVIEW` |
| Leitura | `BibleReader` já tem `journeyMode`, `onConfirm`, `busy` e uso do motor solo V2 | Cliente de turma reutiliza leitor; a própria prévia diz não creditar saldo pessoal ou ranking |
| Convite de GC | `ReadingGroups`: `request_shared_invite`; liderança aceita manualmente antes da entrada | A branch antiga volta a aceitar convite compartilhado como entrada imediata — não trazer esta regressão |
| Saldo | `SignedInApp` consulta `lab_my_journey_xp()` | Há endpoint mais completo na base de homologação; o cliente antigo não o conecta |
| Global | `GlobalRanking` usa `cup('board', {scope:'world', period, page, size})` | O backend da Copa na homologação já considera eventos históricos de turma, e existe ranking de XP de conta separado |

Não fazer cherry-pick integral de `f27c824`: além do convite, o diff contém alterações em `App.tsx`, autorizações e suporte de Perfil. Reutilizar somente os contratos e componentes necessários, preservando Login, Perfil e o fluxo de GC já validado. Primeiro confirmar contrato SQL efetivo e manter a flag fechada.

## 3. XP de conta e Global: duas unidades, não somá-las

### XP real da conta

- Oficial e homologação: `lab_my_journey_xp()` continua sendo o contrato antigo, apura scorecard legado, leituras V2, estudos, vídeos e prêmios/ciclos; não lê o ledger de turmas. A tela atual continua usando-o.
- Homologação: `lab_cup.account_xp(uuid)` apura leitura V1, V2 (capítulos e deduções), estudos, vídeos, coroas e **`sum(reading_cohort_stage_awards.personal_base_xp)`**. O `cohort_bonus_xp` não entra no saldo pessoal. `reading_cohort_chapter_step` grava XP pessoal da etapa e bônus coletivo separadamente, sem replicar registro no V2.
- `lab_my_account_xp()` lê apenas o saldo do usuário autenticado; `lab_account_xp_board(integer)` classifica as contas que aderiram à visibilidade (perfil público ativo), ordena XP de forma determinística, dez por página e limite de cem. O `mine` do novo contrato não expõe `page`; não presumir o formato de `mine.page` da Copa.
- `lab_my_xp_visibility(boolean)` lê com `NULL`, altera apenas mediante solicitação explícita, permite desativar e exige perfil público ativo para habilitar. RPCs públicas autenticadas sem execução por `anon`; helper interno sem grants de execução a `anon`/`authenticated`. A tabela de visibilidade tem RLS e não expõe leitura/escrita direta aos clientes.
- `lab_cup.reading_performance` em homologação usa o XP da conta para o próprio ator. Isso não prova atualização da tela atual nem reconciliação de registros concorrentes.

Conclusão: **o agregador de XP de turma já existe no backend de homologação.** Não criar um segundo ledger nem espelhar o crédito em V2. Falta garantir exclusão de modos e unicidade lógica do crédito, reconciliar a versão hospedada com Git e conectar o endpoint certo no cabeçalho autenticado. Fazer isso sem alterar Login ou Perfil. Não habilitar/inscrever automaticamente no ranking pessoal.

### Copa Global existente

`GlobalRanking` exibe a **pontuação da Copa**, não o saldo vitalício de XP. O cálculo diário usa 100 por leitura + 20 pontualidade + 15 estudo + 10 vídeo + 5 por acerto no quiz e bônus de 10 por quiz perfeito, com agregação diária por leitor nas condições do motor atual. Preservar os períodos e a paginação existentes.

A função `lab_cup.board` tem o mesmo corpo em oficial e homologação. A dependência `lab_cup.daily`, porém, difere: na homologação chama `lab_cup.ranking_historical_events`, que lê `reading_cohort_stage_awards` (associa leitor, grupo e tempo; usa `personal_base_xp = 10 * chapter_count` na sinalização de pontualidade). A presença desse caminho é evidência de integração **indireta** da turma à Copa, não de competições corretamente reconciliadas sob todos os cenários. Ainda não existe evidência de tratamento diferenciado do ingresso tardio na apuração coletiva.

**Decisão proposta:** manter a Copa Global intacta e, se o produto apresentar o ranking de saldo vitalício, oferecer modo claramente rotulado como XP de conta no próprio Global, com adesão voluntária e paginação do novo contrato. Não usar XP de conta como substituto silencioso dos pontos da Copa, nem atribuir bônus de turma ao saldo individual.

## 4. Vidas compartilhadas e reinício

O banco de homologação **já implementa** `lab_cup.monthly_reading_lives_left(reader,month)` como `greatest(0, 3 - vidas_usadas_V2 - count(débitos_de_turma))` com o mês de referência. Os resolvedores `public.lab_v2_resolve` e `lab_cup.reading_cohort_resolve` chamam esse helper e utilizam lock consultivo por leitor com seed `42027`; o `lab_v2_sync` e `lab_reading_cohort_reader_state` retornam saldo por esse helper. O oficial ainda usa apenas o saldo V2 no sync auditado. Não criar outra carteira de vidas.

O lock e o cálculo vêm antes da verificação de uma transição comum: dois percursos distintos ainda podem originar dois incidentes. Lock serializa escritores conhecidos, mas não torna eventos semanticamente únicos. O início V2 também utiliza lock seed `2116` e trava de linha antes de chamar sync; qualquer transição nova deve ter ordem de locks consistente para evitar deadlock. Não é prova de ausência de corrida.

O join de turma atual pressupõe associação ao GC, inicia no estágio 1, não exige pedido/aprovação específicos de turma e só impede duas matrículas ativas de turma. O resolvedor de turma encerra a inscrição por `participation='eliminated'`; isto não reinicia V2. O `lab_v2_start_historical(boolean)` é idêntico em ambos os bancos: devolve uma tentativa histórica ativa se existir, bloqueia uma V2 diferente ativa, arquiva legado somente após consentimento aplicável e cria nova tentativa apenas se não houver uma ativa. Invocá-lo isoladamente não implementa o reinício depois de eliminação.

Também faltam prova de resolução de uma ausência sem abrir o app, início programado, elegibilidade de tardios e aprovação específica de entrada na turma. O contrato `create(gc,title)` atual não comporta esses campos. Não permitir que o ingresso tardio altere resultado coletivo fechado; pode continuar o leitor já elegível no regime individual estabelecido pelo DOT.

### Gate concreto: motores simultaneamente ativos

Consulta agregada na homologação, sem revelar identidades:

| Indicador | Leitores distintos |
|---|---:|
| Matrícula de turma ativa | 2 |
| Jornada individual V1 ou V2 ativa | 3 |
| Simultaneamente turma e individual | **1** |

A interseção não vazia demonstra que o contrato atual permite dois motores ativos para pelo menos um leitor. Por isso ainda não está liberado o uso real de XP unificado, vidas e reinício automático. Mesmo uma futura interseção zero não provará exclusão mútua sob concorrência. Não apagar matrículas, tentativas ou históricos para forçar zero.

## 5. Impressões digitais dos corpos SQL

MD5 de `pg_get_functiondef` (identificação da definição, não segurança). As diferenças de corpo abaixo foram verificadas, não inferidas apenas do nome. `—` indica ausência verificada nos contratos auditados do oficial; não significa ausência de todas as funções alternativas possíveis.

| Contrato | Oficial | Homologação |
|---|---|---|
| `public.lab_my_journey_xp()` | `66fc00dd5f94bcc2153e1543bb24a81b` | igual |
| `lab_cup.account_xp(uuid)` | — | `94662b53150c7479062c69a22b4d9e38` |
| `public.lab_my_account_xp()` | — | `ae888bc1ca1d20044e5f4c76b0bde4e8` |
| `public.lab_account_xp_board(integer)` | — | `3d73384e20908130d86a923956c30bf4` |
| `public.lab_my_xp_visibility(boolean)` | — | `cb7aad0be65193443278d5b8fd86ae96` |
| `lab_cup.board` | `e4945463c7ecf9a15ea8efc258e31494` | igual |
| `lab_cup.daily(date,date)` | `f15463c46b7315a243294ea373f7fd9e` | `064215084bed0dc6cde8e8a709e3f5d2` |
| `lab_cup.ranking_historical_events(uuid[],timestamptz,timestamptz)` | — | `999b4cf70055e71b93218f102a5e7e06` |
| `lab_cup.ranking_reading_trail_events` | — | `b07fe61a09dae827bef730bf95da69ec` |
| `lab_cup.monthly_reading_lives_left(uuid,date)` | — | `cd5c48930dd64085750ef17f5c70cbc6` |
| `public.lab_v2_sync(uuid)` | `07f025457f0f992e6b69413658f74e11` | `afef390205d28eaacec1ca2668530b1b` |
| `public.lab_v2_resolve(uuid,timestamptz)` | `341310958e3eb118d5e9d8b008c9dbc8` | `764c9ef25983f33326bf4d125dac2b53` |
| `public.lab_v2_start_historical(boolean)` | `a871d58e859f9818b37fb0db76364e46` | igual |
| `public.lab_reading_cohort_create(uuid,text)` | — | `2a9191ab14adb225f10c5003ad872152` |
| `public.lab_reading_cohort_join(uuid)` | — | `6aa66e2456fef4704afa21ca652f9b15` |
| `public.lab_reading_cohort_reader_state(uuid)` | — | `e9d6e2f852c8361a5ee1ad9e20b9f673` |
| `lab_cup.reading_cohort_resolve(uuid,uuid,timestamptz)` | — | `c4d857185f90cad24500ff81eff28b78` |
| `lab_cup.reading_cohort_chapter_step` | — | `cefffda77557c72673850c0d594b0025` |

A recuperação reproduzível dos corpos SQL é `SELECT pg_get_functiondef(to_regprocedure('public.lab_my_account_xp()'));` (trocar pela assinatura exata no catálogo). Para funções sem assinatura completa na tabela, consultar `pg_proc` + `pg_namespace` + `pg_get_function_identity_arguments`. Recuperar em ambiente controlado e comparar com o journal e as migrações versionadas. Não copiar dados do banco, não executar corpos e não reaplicar base antiga cegamente. O trabalho de migração terminal independente deve resolver os quatro objetos ausentes já registrados no preflight anterior.

## 6. Próximo menor passo seguro

1. Versionar, por diff e journal real, os helpers **já existentes** de XP, Copa e quota mensal; manter saídas terminais numa migração separada. Não duplicar serviços nem pontuações.
2. Antes da conexão real ao frontend, estabelecer uma única regra transacional de percurso histórico ativo por leitor (incluindo V1/V2 e turma). Usar os locks de leitor existentes de forma consistente; validar/arquivar a tentativa anterior no mesmo fluxo, preservar histórico, confirmar transição de entrada/saída/eliminação/reinício e impedir ponderação de capítulo duplicada e débito duplicado para a mesma ocorrência. Resolver os dados simultâneos existentes **somente** por decisão explícita de migração e backup validado, nunca por reset silencioso.
3. Fazer piloto autenticado com duas contas sintéticas isoladas e validar o gate de aprovação/data/eligibilidade antes da UI real. Reutilizar o adaptador de turma atrás de flag e o leitor existente. Trocar o cabeçalho ao XP reconciliado, atualizar após confirmação e distinguir as duas unidades no Global, sem modificar Login/Perfil.
4. Manter competição desligada até que o circuito completo, as saídas terminais e a resolução sem app aberto tenham E2E comprovado em homologação.

### Critérios de regressão para a etapa seguinte (não realizados nesta auditoria)

- Dois inícios simultâneos (solo V1/V2 ou turma) não deixam ambos ativos; reenvio concorrente da confirmação não credita duas vezes. XP pessoal de turma entra uma vez, bônus coletivo não entra no saldo pessoal; histórico já conquistado permanece.
- Ausência simultânea e reenvio HTTP do mesmo incidente consomem uma única vida; quota é compartilhada e vira no mês correto. Quarto incidente sem vidas encerra a tentativa correspondente uma vez e reinicia no estado definido, sem estorno arbitrário de XP anterior nem reinscrição proibida. Simular app fechado e concorrência real no job de resolução.
- Pedido e aceite separados do GC e da turma, agendamento e ingresso tardio; resultado coletivo apenas dos elegíveis, leitor tardio não é descartado ao fechar o resultado.
- Ranking XP invisível até consentimento explícito e removido após desativação; testar paginação e posição própria sem presumir `mine.page`. Copa continua com pontos/períodos originais e máximo diário por jogador. Confirmar Global e XP pessoal com flags ligadas exclusivamente no piloto isolado.
- Terminal: saída voluntária, saída de GC, eliminação, ausência, leitor final e reentrada; preservar registros prévios, nenhuma dupla matrícula ativa, nenhum reset de conta.

## 7. Preflights e execução desta auditoria

- `scripts/sql/cohort-integration-catalog.sql`: catálogo somente leitura, presença, MD5, grants e tokens explícitos de dependência. Pode rodar antes da instalação das tabelas de turma. Executado no banco de homologação: 14/14 funções presentes e todos os tokens esperados encontrados. **Não** declara integração pronta, nem cobre chamada transitiva completa, execução, RLS ou corridas.
- `scripts/sql/cohort-integration-state.sql`: somente após confirmar as tabelas necessárias. Conta leitores ativos e sua interseção sem IDs; consulta executada retornou 2/3/1. A flag permanece desligada. O gate de exclusão mútua não passa.
- `node --test scripts/tests/cohort-integration-preflight.test.mjs`: 2/2 testes estáticos locais, sem acesso a dados. Estes testes preservam apenas propriedades textuais das consultas, não comportamento transacional de PostgreSQL.

**Parecer:** homologação dispõe de parte significativa do circuito de XP/Global/vida; esta capacidade já construída não deve ser reinventada. O bloqueio P0 concreto é a ausência de controle único de percurso e transição terminal/reinício comprovados, além de data/pedido/elegibilidade próprios da turma. O aplicativo oficial permanece separado do piloto; não publicar competição real a partir da presença dos helpers.
