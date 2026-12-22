# Convite compartilhado com pedido obrigatório

Candidato, **não publicar simplesmente o frontend antigo ou o SQL sozinho**. Em homologação, confirmar a mesma pilha de cadastro/descoberta do ambiente oficial, testar as rotas modernas e de compatibilidade e garantir que link só coloque na fila, sem criar vínculo de membro. A mensagem ao usuário distingue pedido em análise de entrada concluída. O frontend usa `request_shared_invite`, nunca volta ao `accept` antigo: em banco anterior a ação nova é rejeitada, sem entrada. Ainda assim, é obrigatório instalar e verificar o SQL antes de promover o frontend, pois clientes antigos e o RPC de compatibilidade só deixam de conceder entrada automática com essa migração.

Ainda faltam neste candidato: confirmação explícita “Você participa deste GC?” e apresentação da autodeclaração ao líder; aprovação e inscrição separadas para o link de uma turma; política das ofertas pessoais e sua equivalência à aprovação; e integração com a abertura da turma, pontuação de entrada tardia e estoque de uma inscrição competitiva. Não generalizar o resultado para todos os tipos de convite.

A regra de um GC de igreja continua valendo no servidor. Grupos independentes continuam separados. Não colocar CPF, telefone ou token do convite em logs, telas públicas ou relatórios de teste.
