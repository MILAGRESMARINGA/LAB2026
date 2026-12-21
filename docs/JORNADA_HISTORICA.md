# Jornada Histórica 2027

As regras definitivas, inclusive a correção sobre entrada atrasada e pontuação, estão no [prompt consolidado](PROMPT_JORNADA_TURMAS.md). Propostas antigas de entrada na etapa da turma foram substituídas: cada pessoa sempre inicia a tentativa no Dia 1.

- `/calendario`: consulta do roteiro aprovado e simulação a partir de uma data civil. Abrir em Jornada → Opções.
- `/laboratorio/jornada`: laboratório do aplicativo, com elenco e relógio fictícios. Teste a entrada tardia, leia os arquivos locais da edição ONBV, confirme capítulos, avance o tempo de teste, verifique o bloqueio de reentrada e consulte as turmas/histórico. A pontuação e o bônus ilustrativo não saem do laboratório.
- Banco e tela autenticada: migrações aditivas e painel de turmas atrás de flags (build `VITE_LAB_HISTORICAL_AUTH_PREVIEW=true` e liberação no banco isolado), sem sobrescrever planos existentes. Não habilitar em produção antes de homologar em Supabase isolado e concluir XP pessoal/Global, reinício individual, reconciliação e privacidade.
- Esta revisão não realiza deploy em produção nem grava em conta real pela rota de laboratório.
