# Auditoria do piloto · GC O Caminho · 1º/01/2027

## Decisão de agora

A inscrição **manual** no GC existente pode ser feita pelo fluxo **Grupos → Buscar grupo → Solicitar entrada → Pedidos pendentes → Aprovar**. Compartilhe o **código de busca do GC**, não o convite comum do WhatsApp. O fluxo de solicitação revisto usa somente conta autenticada e revisão de líder ou colíder para o GC da CIA. Antes de convidar o GC inteiro, recomendo provar com uma conta controlada no celular. Nenhum convite foi enviado por esta auditoria.

A abertura da **turma** em 1º/01 ainda não está aprovada tecnicamente. Criar a lista de interessados e iniciar o relógio de leitura são ações separadas. Não iniciar a turma real antes de testar o relógio do servidor e as transições.

| Item | Evidência e decisão |
| --- | --- |
| CIA e GC O Caminho | Já vinculados em produção. Reutilizar os cadastros e preservar os membros. |
| Padrão de aprovação do link | No frontend público, Aceitar convite chama `accept`. A função pública aceita o convite e pode vincular diretamente. Isso não satisfaz a regra “todo link vira pedido”. Usar o fluxo de busca e solicitação como alternativa temporária; não publicar nem compartilhar o link comum. |
| Limite de leitores | GC e turma sem teto. Foi removido o limite artificial de 20 da migração da prévia. O cenário com 40+ é teste de funcionamento, não cota. O número de turmas abertas do piloto é uma regra diferente. |
| Uma pessoa, um GC | A regra atual bloqueia um segundo GC vinculado a igreja. Grupos independentes são tratados à parte. Para tornar a regra universal, verificar no pedido e na aprovação, inclusive quando o vínculo muda entre essas ações. |
| Pergunta sobre participação | Mostrar nome do GC, permitir pedido explícito e aprovar manualmente. O app não pode provar vínculo com um GC que ainda não existe nele. Confirmar fora do sistema quando necessário; nenhum WhatsApp automático ou CPF no convite. |
| Tela de Turmas | A versão pública ainda não serve o módulo. O fluxo aprovado é entrar no GC e, como líder, abrir a área Turmas antes de criar a turma e gerar seu link. Não confundir “Criar grupo” com “Criar turma”. |
| Janela inaugural | O leitor homologado ativa a etapa ao entrar na turma. Não há abertura fixa em 1º/01 comprovada. Separar inscrição antecipada de abertura; testar relógio de São Paulo antes/depois da meia-noite, Dia 2, 24h e tratamento de eventual carência; preservar o Dia 1 de entradas tardias. |
| XP e duelos | Não reprojetar regras aprovadas. Verificar no ambiente alvo a versão e a separação XP individual / turma; implantação de Formação Cristã não demonstra que a suíte de duelos da homologação foi publicada. |
| Suporte e exclusão | Inventário público não confirmou função de exclusão de conta. Antes de ampliar o piloto, comprovar um caminho de exclusão real, privacidade e canal de suporte operacional. |
| Guia do líder | Conteúdo em documento separado, destinado à landing page pública. Institucional e orientativo; convite, aprovação e dados privados só no app. |

## Testes de aceite antes dos leitores reais

1. Link de teste e duas contas controladas: novo leitor, aguardando aprovação; aprovação manual; leitor de outro GC bloqueado; concorrência com duas aprovações; solicitações repetidas sem duplicação.
2. Mais de 40 inscrições sintéticas sem barreira por número; duas turmas de teste; consulta de membros com paginação sem mostrar CPF.
3. Pré-inscrição sem relógio; acesso em 01/01/2027, virada para 02/01, entrada tardia, vidas, quarta falta, reentrada bloqueada e último leitor. Reconciliação com app fechado é um teste separado, não comprovado pelo sync em tela.
4. Abrir convite e leitura em celular; retorno de logout/login; suporte, privacidade, exclusão e plano de retorno sem apagar progresso.
