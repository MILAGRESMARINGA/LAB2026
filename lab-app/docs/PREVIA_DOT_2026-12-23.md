# Melhorias do DOT — ciclo 1: prévia funcional

## Versão e escopo

Base: `feat/jornada-historica-progressiva`, commit `a3ac2e9e413263fb4a40f6cf1d3699430e69fc08`.
Fonte de requisitos: consolidação fornecida pelo proprietário em `Texto colado.txt`, datada de 23/12/2026, 23h41 (Brasília). O arquivo de conversas não é copiado ao repositório porque inclui informações pessoais e assuntos externos ao LABGAME.

A rota `/previa-dot` apresenta uma implementação interativa isolada, compilada junto do aplicativo, com entrada própria. A prévia não importa o cliente Supabase, não lê sessão de Auth, não persiste estado e não altera dados reais. A fonte bíblica é o material ONBV já incluído no repositório, com atribuição na tela. Os contextos e o plano são os mesmos da linha oficial, sem reescrever a ordem das leituras.

A prévia é proposta de interface e simulação de regras. **Não é a ativação da competição das turmas em produção e não é evidência de homologação hospedada.** Os indicadores e nomes são fictícios e estão identificados como demonstração.

## Funcionalidades desenvolvidas

- Jornada com foco no texto, contexto específico da etapa e acesso às 365 etapas apenas na demonstração. A navegação livre não modifica os bloqueios da Jornada real.
- Leitor ONBV completo, ajustável entre 26 e 52 px; rolagem natural e atribuição da edição.
- Cabeçalho de progresso, vidas individuais e chama respeitando movimento reduzido.
- Igreja → grupo permanente → turmas com participantes próprios, nome e data de início. Uma turma criada é efetiva na simulação, sem estado de rascunho.
- Pedido de entrada e aprovação separados; criação não matricula pessoas automaticamente.
- Participante tardio começa no Dia 1 e zero XP da turma, mantendo o saldo pessoal; não integra o agregado da turma original.
- Crédito da etapa calculado com base nos capítulos do plano canônico; bloqueio de segundo crédito/antecipação dentro do mesmo dia simulado.
- Vidas individuais, incidentes idempotentes, quarto incidente no mês com eliminação e reinício individual, preservação do XP e renovação no mês seguinte sem reentrada automática.
- Saída terminal por turma; nova inscrição possível em outra turma. Último leitor continua; tardio não bloqueia encerramento competitivo. Grupo e histórico são preservados.
- Guia do líder fora da tela de leitura: `/previa-dot?tab=guide`.

Os comandos acelerados de teste não executam o relógio de 24h + 6h nem a conciliação de incidentes do servidor. Um incidente inserido no laboratório representa uma decisão já tomada pelo motor de tempo. Não existe bônus de conclusão inventado nesta entrega.

## Reconciliação com a homologação

A branch `feat/saidas-jornada-turmas-homologacao` contém RPCs de criação, lista, inscrição, saída, sincronização, começo e confirmação de capítulo. O gate `reading_cohort_reader_release.enabled` nasce fechado. O frontend é condicionado a `VITE_LAB_HISTORICAL_AUTH_PREVIEW=true`.

A leitura do SQL identificou pendências que impedem promover a branch inteira:

1. `earned_personal_base_xp` ainda aparece somente no ledger da turma; não comprova crédito no saldo pessoal e no Global.
2. O ledger de vidas da turma ainda precisa ser integrado à vida individual sem perda duplicada.
3. A eliminação não comprova reinício da jornada individual real.
4. A exclusão competitiva de ingressos tardios ainda não está implementada naquele motor.
5. Criação com data, convite próprio da turma e aprovação específica ainda precisam de contratos de servidor.
6. A branch de homologação modifica Login/Perfil e remove migrações presentes na linha oficial; não deve substituir o projeto publicado.

## Roadmap de execução

| Prioridade | Responsável | Entrega | Critério de aceite |
|---|---|---|---|
| P0 | Backend / banco | Migrações aditivas para data, inscrição consentida e competência do tardio | Dois leitores, grupos distintos, RLS/RPC e concorrência negando duplicidade |
| P0 | Backend / QA | Ledger único de vidas e ligação ao XP pessoal | Um incidente, um débito; um crédito refletido em Perfil e Global uma vez |
| P0 | QA | Ciclo anual e reconciliação com aplicativo fechado | 365 dias, 1.189 capítulos, virada mensal, quarto incidente, último leitor |
| P0 | Segurança / operações | Backup e restauração isolada | Auth, schemas privados e contagens conferidos antes de migração de produção |
| P0 | Produto / QA | Aplicar interface aprovada às turmas reais | Criar, solicitar, aprovar, ler, sair e encerrar autenticado em homologação |
| P1 | Backend / produto | Duelos multiescopo e prontidão | Mesma pergunta/relógio, 3s de largada, 30s e resultados concorrentes testados |
| P1 | Editorial | Ampliação dos estudos e Pão Diário | Referências/versículos revisados e confirmação de publicação no destino |
| P1 | Produto / segurança | Privacidade, créditos, exclusão e administração | Fluxo próprio, permissões mínimas e teste de dependências |

## Testes e limites

`npm run verify:all` executa a suíte existente e os testes novos da simulação. Os testes novos não substituem RLS nem E2E autenticado no Supabase. A publicação desta entrega é uma prévia isolada, sem promoção do domínio oficial ou execução de migrações.
