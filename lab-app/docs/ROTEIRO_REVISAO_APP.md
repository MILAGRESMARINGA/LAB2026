# LABGAME · Revisão integral e critérios de aprovação

## Entrada e turmas

- O gestor autorizado **cria a turma**, mas não insere leitores manualmente. A área exibe **Criar turma**, **Compartilhar inscrição** e **Pedidos pendentes**. O link leva ao cadastro/entrada do próprio leitor, nomeia o destino e pergunta se participa do GC. A resposta não aprova ninguém. O líder ou co-líder autorizado aprova quando for do seu grupo.
- Igrejas e independentes são rotas separadas. Um GC de igreja por pessoa; múltiplos independentes, inclusive para o líder de igreja. CPF é validado na conta e nunca mostrado no convite ou grupo. Independentes não precisam de CNPJ.
- Quem chega depois começa seu próprio Dia 1, zero ponto de turma, sem importar o XP antigo. O XP pessoal segue normal e uma leitura não é pontuada duas vezes. Progresso e constância do recém-chegado aparecem separadamente e não afetam a soma nem a base estatística da rodada em andamento, tanto em igreja quanto em independente. Inscritos da largada compõem o placar coletivo. Sem teto de participantes.
- 01/01: inscrição e aprovação não disparam relógio; primeiro dia abre na hora do piloto no fuso de São Paulo, Dia 2 não abre antes do dia 2. Separar início da rodada do relógio pessoal e resolver a carência explicitamente antes de ativar.
- Sobre o link atual: só o caminho Encontrar grupo → Solicitar entrada representa pedido. O link comum de convite ainda exige substituição testada em todas as rotas de aceite.

## Permissões e administração

| Papel | Consulta | Gestão |
| --- | --- | --- |
| Participante | Seus dados pessoais e o conteúdo/placar que o grupo compartilha com seus membros. | Editar próprios dados, sair de grupo e solicitar exclusão da própria conta. Não edita nem remove grupos onde só participa. |
| Criador de independente | Seu grupo e informações dos membros estritamente necessárias à gestão. | Criar/renomear seu independente, aprovar pedidos e arquivar com confirmação. Não administra igrejas. |
| Líder/co-líder autorizado | Só os grupos que lidera, sem ver CPF, senha, contatos não autorizados ou dados de outro grupo. | Moderação, convites e turmas conforme permissão. A criação de GC vinculado passa pelo responsável da igreja. Ações irreversíveis exigem fluxo próprio. |
| Responsável verificado da igreja | Grupos vinculados à sua igreja. | Aprovar a criação/vinculação de GCs, sem cadastrar a mesma igreja duas vezes e sem administrar outras igrejas. O CNPJ identifica a instituição, mas não prova sozinho quem a representa. |
| Administrador técnico | Consultas operacionais com rastreabilidade e menor exposição possível. | Gestão e correção autorizadas, com trilha de auditoria. Não exibir segredos ou criar autorização ampla só por esconder botões. |

- Moderação de nomes: bloquear palavrões, insultos, assédio, ameaças, discriminação e imitação indevida de instituição; revisão manual dos nomes/vínculos oficiais. Não bloquear termos neutros, citações bíblicas ou a identidade religiosa de alguém por palavra isolada. Sem entrada automática em nome da CIA.
- Nome de grupo: só gestão no escopo autorizado, com validação de nome no servidor. Sair altera apenas o vínculo atual e mantém XP/histórico. Criador com membros deve ter caminho de transferência ou arquivamento; apagar não pode destruir histórico alheio.
- Exclusão de conta: versão atual do app chama `account-delete`, não verificada ativa em produção. Testar primeiro em conta fictícia isolada: reautenticação, exclusão só do titular, dono de grupo com outros membros, preservação dos dados de terceiros, revogação e confirmação efetiva. Não executar em conta real durante QA.
- CEP/CNPJ: validar entrada alfanumérica onde aplicável, retorno oficial, CEP divergente e indisponibilidade do provedor. Não exigir CNPJ em independente. Verificar que igreja existente é encontrada, sem duplicata e sem aprovar o vínculo de criador por conta própria.

## Pontuação e duelo: o que verificar

1. Diferenciar XP pessoal, pontos do ranking e pontuação da turma; não somar ledgers diferentes.
2. Testar etapas 1 a 365, prazos, carência, vidas, último capítulo, conclusão, reinício, duplicidade de chamadas e saldo após logout/login.
3. Vídeo: fonte precisa distinguir exposição, conclusão validada e bônus; replay não duplica. Estudo: explicar onde abrir, qual é elegível, confirmação e histórico; abrir um texto não é concluir nem ganhar XP.
4. Empates reais em Global, Minha igreja e Meus grupos: convite, aceite, dois prontos, quiz de morte súbita, prazo só após início, perda por erro/tempo após início, sem vitórias fantasma; esconder o convite após fim ou quando placar deixou de empatar.
5. Não habilitar por versão de interface apenas. Confirmar código exato publicado, funções, testes com dois usuários de homologação e regras de negócio preservadas.

## Interface e aceite

No desktop, o texto bíblico é a área principal, com largura confortável, ferramentas acessíveis sem cortar versículos, e rolagem que alcance confirmação e final. Testar janela larga, notebook e celular, Dia/Noite, fonte maior e navegação por teclado. A Jornada, as trilhas, o Pão Diário e o progresso devem sobreviver à atualização do app. Publicar apenas o delta validado; não promover o rascunho antigo inteiro sobre produção.

## Evidência inicial e ordem de execução

1. **Leitura desktop:** ajuste independente, sem efeitos sobre mobile, acesso e XP. Testar capítulo longo, maior fonte e confirmar no fim.
2. **Convite e papéis:** no build público atual, pedir entrada por busca e aceitar por link são caminhos diferentes; o link pode vincular diretamente. Há também rotas antigas que precisam seguir a mesma regra antes de abrir convites. A homologação não comprova a política de pedido no app público. Nome, CEP e CNPJ já têm interfaces; o fluxo institucional atual deve separar consulta válida de autorização da igreja.
3. **Jornada e XP:** a regra V2 do código cobra na pior janela entre encerrar a etapa e iniciar a seguinte. A janela normal de próxima abertura vai até o mesmo limite de 24 horas; abrir um instante depois pode descontar XP de quem concluiu cedo, e isso afeta a constância perfeita. É preciso decidir entre cobrar atraso pela confirmação da leitura ou criar tolerância real para abrir o próximo dia. Não recalcular saldo antigo automaticamente. Estudo temático com confirmação, texto de formação e Pão Diário não são a mesma coisa. A revisão deve distinguir eventos de vídeo, estudo e leitura do XP competitivo e não atribuir recompensa por abrir a tela.
4. **Turma e duelo:** o piloto tem módulo de homologação; a linha pública atual não contém os RPCs de turmas. O duelo com sala dos dois prontos e desempate por escopo está na prévia e não deve ser promovido de um build antigo: algumas funções já evoluíram em produção. Comparar semanticamente, portar a mudança e validar em Global, Igreja e GC.
5. **Conta e privacidade:** não marcar exclusão como pronta pela existência de um botão ou arquivo de função. Definir preservação de grupo com outros membros, testes de exclusão de conta comum e de titular, e um caminho operacional visível enquanto a entrega está pendente.
