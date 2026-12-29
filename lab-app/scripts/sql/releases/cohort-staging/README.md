# DOT — contratos históricos de turma recuperados (somente homologação)

Estes sete arquivos SQL foram recuperados **byte a byte** de `origin/feat/saidas-jornada-turmas-homologacao`, commit `f27c824a93e8e8e20576021be0b2a0581d2c52f2`. O `manifest.json` registra SHA-256, identidade lógica e o journal observado em 26/12/2026.

**Este diretório é intencionalmente externo a `supabase/migrations/`. Nunca mova ou copie os arquivos para uma pasta de migrações automáticas e nunca execute o conjunto inteiro em um banco hospedado.** O workflow de produção não deve instalar um laboratório competitivo durante outro release.

## Reconciliação consultada em homologação

| Origem | Identidade | Versão do journal observado | Decisão |
|---|---|---|---|
| 20261221130301 | Registro | 20261222001925 | Já registrado |
| 20261221130537 | Leitura e ledger | 20261222001933 | Já registrado |
| 20261221193422 | Liberação do Pão Diário | 20261222001941 | Já registrado |
| 20261222144000 | Escopo de piloto | 20261222144118 | Já registrado |
| 20261222150100 | Sem teto de leitores | 20261222145245 | Já registrado |
| 20261222154500 | Saída terminal e vínculo GC | não encontrado | Candidato pendente |
| 20261222172000 | Grupo familiar no piloto | não encontrado | Candidato pendente |

A numeração no banco é diferente da numeração do Git. Comparar só a versão de origem geraria falso positivo de migração pendente; reaplicar os cinco primeiros comandos poderá atingir tabelas, funções e dados já existentes. Não executar `db push` ou alterar o journal para resolver a discrepância.

O `journal-preflight.sql` retornou exatamente os cinco aliases e os dois candidatos. O `pending-schema-preflight.sql` não retornou bloqueios em homologação, pois:
- o corpo anterior de `lab_reading_cohort_list(uuid)` tem MD5 **4a0678b89705711cc9f42edd9bbf7df7**, idêntico ao registro arquivado;
- o corpo anterior de `reading_cohort_pilot_open_cap(uuid)` tem MD5 **aef86bd137c22ef1d484e0788fcf931b**, idêntico ao piloto arquivado;
- o constraint anterior de participação está presente; RPC/helper/trigger novos ainda ausentes.

Os fingerprints não são autenticação. Funcionam como controle de compatibilidade de uma substituição SQL conhecida.

## Testes recuperados

Em `lab-app`, executar:

    node --test scripts/tests/cohort-staging-isolation.test.mjs scripts/tests/cohort-release-preflight.test.mjs
    node --test scripts/tests/cohort-create-permissions.test.mjs scripts/tests/cohort-pilot-limits.test.mjs scripts/tests/historical-cohort-exit.test.mjs scripts/tests/reading-cohort-migration.test.mjs scripts/tests/cohort-draft-only.test.mjs

As quatro suítes de contratos importam PGlite pelo pacote local ou pelo override `LAB_COHORT_PGLITE_MODULE`. Sem dependência instalada, os testes falham em vez de alegar homologação. A variável de override deve apontar para um módulo local autorizado. Fixtures criam usuários fictícios em bancos descartáveis em memória; o relógio acelerado é exclusivamente local.

Na execução realizada nesta rodada: 12 testes de contratos/draft aprovados sem skips, incluindo 365 etapas e 1.189 confirmações, autorização, isolamento de roster, limite temporal, competência mensal, eliminação, saída voluntária, saída do GC, nova aprovação sem reentrada, fechamento, Pão Diário e piloto com 41 leitores. Mais três testes de isolamento do arquivo de staging foram aprovados. O teste de permissões também valida que o preflight aceita a base antes da atualização e bloqueia reaplicação depois dela.

Isso não é teste E2E hospedado, concorrência com duas conexões independentes, confirmação de integração de XP pessoal/Global, ou prova de reconciliação quando o aplicativo fica fechado.

## Gate obrigatório antes de qualquer implantação dos dois candidatos

1. Confirmar explicitamente ambiente de **homologação**, versão do journal, estado do schema e flag fechada. Rodar consultas de catálogo, journal e estado novamente. Se o journal ou fingerprints divergir, parar.
2. Backup/restauração integral (incluindo schemas privados e Auth); preservar inscrições existentes. Confirmar que as funções originais, tabelas e testes realmente correspondem à revisão do destino.
3. Obter autorização específica para aplicação atômica dos **dois candidatos** ausentes. Nunca reaplicar os cinco anteriores. Executar apenas via procedimento controlado, registrar o journal real e repetir as consultas. Não habilitar a flag durante essa aplicação.
4. Homologar saída/GC/reentrada/fechamento em contas autorizadas, RLS, idempotência e concorrência. Exigir integração de pontos/vidas/relógio e aprovação de ingresso por turma antes de abrir a competição ao público.

Não houve aplicação de nenhuma migração, modificação no banco hospedado ou em Login/Perfil, nem configuração de escopo ou habilitação da flag. O escopo de piloto arquivado possui whitelist e limites de turmas abertas; isso não significa limite aprovado para produto final.
