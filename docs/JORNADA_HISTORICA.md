# Jornada Histórica 2027 e ciclos de leitura em grupo

## Nesta entrega: consulta e simulação

O calendário em `/calendario`, também acessível na aba Jornada, usa o roteiro de 365 etapas aprovado a partir do cronograma do WhatsApp. O dia civil escolhido muda apenas as datas, não a ordem. O cronograma é versionado como `historica-2027-v1`. O Dia 119 contém somente Salmos 119; 29/04 é a data dessa etapa apenas quando a turma começa em 01/01/2027. Lucas 24 é seguido por Atos 1; Ester vem entre Esdras 6 e 7; o Dia 365 termina em Apocalipse 22. Os quadros de contexto são autorais. Não há integração com confirmação de leitura, progresso, grupos, classificação, XP ou vidas nesta entrega.

## Proposta para a jornada autenticada

- **Grupo** é o GC persistente. **Ciclo** é uma turma com início próprio, ID de plano fixado e histórico permanente enquanto autorizado. Março, julho e setembro começam na Etapa 1 no seu dia inicial, sem parar em 31 de dezembro.
- **Entrada tardia**: aceite explícito na etapa em curso, sem faltas retroativas ou XP por etapas anteriores. Registrar a etapa de entrada e distinguir conclusão desde a entrada de Bíblia completa. Não permitir inscrição competitiva em dois ciclos simultâneos.
- **Vidas**: três por participante por mês civil em America/Sao_Paulo. Cada etapa perdida após a carência consome uma, no máximo uma vez por etapa. Na quarta falta no mesmo mês, encerrar sua participação competitiva no ciclo, preservar conta, vínculo e XP já ganho, e iniciar nova tentativa individual na Etapa 1. Não reativar a participação no mês seguinte só porque o saldo de vidas renovou. O prazo atravessando a virada do mês precisa ter uma regra única no servidor; proposta: atribuir a falta à data da etapa, mesmo que o processamento ocorra depois.
- **Fim do ciclo**: manter a turma com um leitor ativo. Sem nenhum leitor apto antes do fim, encerrar antecipadamente, não marcar como Bíblia concluída. Ao chegar à última etapa, fechar o ciclo e salvar separadamente a etapa alcançada, a taxa de conclusão (sobre quem iniciou) e os resultados individuais. Nomes e detalhes só para o próprio participante e a liderança autorizada; demais integrantes veem totais.
- **Recomeço**: líder cria nova jornada no mesmo GC, mediante aceite dos participantes, sem sobrescrever histórico. Se a turma original ainda estiver ativa, a repescagem é outra turma, não um reset da original.
- **Estudos e Panorama**: estudos de formação permanecem independentes. Pão Diário segue a referência bíblica; estudo da etapa usa ID do plano e referências ordenadas. Panorama continua opcional, atrelado ao livro/capítulo, sem mudanças no bônus.

A implementação autenticada deve conservar os planos atuais. O esquema V2 atual distingue planos por duração e valida quantidades diárias incompatíveis com a etapa de um só capítulo. Não substituir as linhas V2 de 365 dias. Antes de ativar, validar o plano específico no servidor, a carência e a virada de mês, a concorrência e a idempotência na baixa de vidas, a reconciliação de XP, permissões e o fluxo completo com turmas e perfis sintéticos.
