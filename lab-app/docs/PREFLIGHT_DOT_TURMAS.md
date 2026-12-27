# Turmas de leitura — gate de homologação DOT

**Auditoria técnica de 26/12/2026.** Não altera Login, Perfil, jornadas anteriores, pontos, vidas, permissões, migrações ou flags. As consultas foram feitas exclusivamente no projeto LABGAME Homologação, não na base oficial.

## O que foi implementado nesta revisão

- `scripts/sql/cohort-catalog-preflight.sql`: pré-checagem somente leitura das tabelas, RLS, privilégios diretos dos clientes, RPCs públicas, helpers privados, trigger de saída do GC e índice de matrícula ativa.
- `scripts/sql/cohort-state-preflight.sql`: auditoria somente leitura de contagens agregadas e conciliação do **ledger próprio das turmas**, sem listar leitores. Compara o plano do banco com a impressão digital calculada do JSON canônico, detectando inclusive uma troca de capítulos que preserve a contagem total.
- `scripts/tests/cohort-release-preflight.test.mjs`: três testes locais para preservar a ausência de mutações e a correspondência com o plano canônico.
- Correção da prévia isolada: uma turma cujo resultado coletivo já encerrou pode manter um leitor tardio ativo. O mesmo leitor não pode ser aprovado simultaneamente em outra turma enquanto continua lendo na primeira. O cartão da Jornada usa a mesma regra de atividade e continua exibindo o progresso do leitor tardio. O caso de saída voluntária e a aprovação posterior em nova turma foram testados. Esta correção é da prévia fictícia, não do motor hospedado.

## Evidência: execução no Supabase de homologação

O catálogo revelou sete tabelas centrais e outras três tabelas de turmas, todas com RLS; os RPCs reconhecidos estavam protegidos contra `anon`. O preflight estrutural retornou quatro lacunas:

| Bloqueio | Objeto ausente |
|---|---|
| Saída voluntária terminal por turma | `public.lab_reading_cohort_leave(uuid)` |
| Encerramento individual de inscrição | `lab_cup.reading_cohort_end_participation(uuid,uuid,text)` |
| Saída do GC integrada à turma | `lab_cup.reading_cohort_on_gc_membership_delete()` |
| Trigger para reconciliar saída do GC na mesma transação | `public.reading_group_members` |

Esses contratos já constam na migração de homologação da branch `feat/saidas-jornada-turmas-homologacao`, que não deve substituir integralmente a linha oficial. O diagnóstico confirma a **defasagem do destino**, sem reaplicar migrações cegamente.

| Indicador da consulta agregada | Resultado |
|---|---:|
| Flag competitiva fechada | Sim |
| Etapas do plano | 365 |
| Capítulos / capítulos únicos | 1.189 / 1.189 |
| Impressão digital do plano | bf32ddaddcc60730bd46596e5d19f2fd |
| Hash coincide com JSON canônico | Sim |
| Turmas / inscrições | 1 / 2 |
| Inscrições ativas | 2 |
| Eventos de XP de turma / débitos de vida de turma | 1 / 0 |
| Leitores com duas inscrições ativas | 0 |
| Competências mensais com mais de três débitos de turma | 0 |
| Inscrições divergentes do ledger de turma | 0 |

O MD5 usado compara ordenação dos capítulos; não serve como mecanismo de segurança. A igualdade de hash não substitui a validação de conteúdo.

O cenário contém apenas um prêmio e nenhum débito de vida. Portanto, os zeros não provam a correção de concorrência, virada de mês, falha/eliminado e reentrada.

## Utilização e gate

1. Execute o SQL de catálogo no destino de homologação escolhido. É seguro consultar o catálogo antes da instalação das tabelas. Cada linha retornada identifica uma pendência do contrato conhecido. Não confundir os nomes de contrato desta revisão com a única implementação possível.
2. Só execute a segunda consulta se as tabelas centrais estiverem presentes. O hash deve coincidir e os contadores de divergências devem ser zero; a flag deve seguir fechada durante o preflight.
3. Execute `node --test scripts/tests/cohort-release-preflight.test.mjs` no diretório `lab-app`.
4. Antes de habilitar competição, aplique somente migrações aditivas reconciliadas com a versão e o journal reais, com backup integral/restauração comprovados e testes autenticados isolados. Não habilite o recurso com base exclusiva nestas consultas, nem com testes de frontend.

## Bloqueios funcionalmente independentes do gate de catálogo

- A homologação ainda não contém os campos de início programado, elegibilidade do ingresso tardio e pedido/aceite por turma. A API de criação aceita só GC e título; a API de entrada não exige pedido e aprovação próprios da turma.
- A tabela de pontuação de turma separa `personal_base_xp` de `cohort_bonus_xp`; ainda falta provar o adapter transacional que credita o saldo pessoal/Global uma vez e impede dobrar a pontuação na jornada individual.
- O ledger de vidas da turma não prova conciliação com `public.lab_v2_monthly_lives` e `public.lab_v2_incidents`. A eliminação de uma matrícula não comprova reinício de `public.lab_v2_runs`.
- Não há evidência de reconciliador para leitores ausentes com app fechado; os RPCs existentes conciliam quando chamados. Exigir cenário de relógio real e concorrência.
- Não presumir que os usuários de homologação atuais podem ser removidos nem que uma matrícula de teste representa autorização para reset.

**Decisão técnica:** preservar as flags e não ativar turmas reais enquanto essas lacunas permanecerem. A prévia permite testar a interação sem gerar saldos indevidos no LABGAME.
