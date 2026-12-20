# Grupos e Painel do Líder

Qualquer conta pode criar um grupo em três passos em **Grupos**. Escolha **Família**, **Independente** ou **Igreja**, dê um nome e conclua. O criador vira líder e pode compartilhar o convite pelo próprio WhatsApp. No tipo Igreja, o vínculo é opcional e pode ser feito com a igreja verificada da qual a pessoa já participa. A regra de participação em grupos vinculados à igreja continua valendo.

A lista exibe uma vez cada grupo em que a pessoa participa ou que lidera. O participante vê seus pontos, sua posição quando participa do placar e o acesso à leitura. A saída do grupo preserva o histórico e o XP pessoal.

## Formação e leitura

- **Em formação** com menos de três integrantes. **Grupo ativo** a partir de três integrantes com contas ativas, mesmo que ainda estejam começando a leitura.
- **Grupo de Leitura Oficial** exige líder, colíder e pelo menos três participantes que concluíram um dia de leitura nos últimos sete dias desde a entrada. O cálculo usa o fuso de Brasília.
- Os percentuais comparam as leituras concluídas às oportunidades dos integrantes atuais desde o ingresso. A constância é a média de dias concluídos entre zero e sete. O gráfico compara os últimos sete ou 30 dias com o período anterior equivalente.
- O painel mostra as medalhas registradas, os galardões anuais e os talentos dos integrantes atuais. O total de XP soma o saldo clássico e o XP validado da tentativa V2 mais recente de cada integrante. A consulta usa os registros existentes de leitura, estudos, vídeos e galardões.

## Áreas da liderança

- **Dashboard** reúne indicadores, evolução, conquistas e o PNG para WhatsApp. O card inclui a hierarquia preenchida e resume a lista de leitores ativos quando ela passa de 24 nomes.
- **Participantes** reúne convite, pedidos e acompanhamento de leitura. A remoção tira a pessoa dos indicadores e preserva sua conta, histórico e XP.
- **Configurações** reúne nome, hierarquia opcional, links e transferência. Só o líder pode transferir a liderança ou excluir o grupo. Na transferência, o líder anterior continua como participante. Em grupos formais antigos, o novo líder precisa ter função de liderança na igreja. A exclusão arquiva o grupo e revoga seus convites.

## Validação

Execute `npm run verify:all` em `lab-app`. Rode `scripts/tests/group-leader-dashboard-smoke.sql` e `scripts/tests/simplified-groups-smoke.sql` em um Supabase descartável. Os testes cobrem a formação, o selo, as permissões, os convites e a preservação das conquistas e do histórico.

Com o Vite em execução, `node scripts/tests/local-group-dashboard-browser.mjs` cobre participante, líder e colíder no Galaxy S9+ e no Pixel 7 emulados. A validação inclui a criação, o compartilhamento via WhatsApp, a cópia do link e a exportação PNG.

Aplique a migração de grupos antes de publicar o frontend.

## Tela dedicada e lembretes

A criação usa as três etapas do acesso. No tipo Igreja, a pessoa pode selecionar a própria igreja verificada ou informar um nome. O nome informado identifica o grupo e o vínculo institucional continua exigindo participação verificada. A ficha de participantes mostra nome, XP, vidas e leitura do dia apenas a integrantes e à liderança do grupo.

O botão de WhatsApp prepara uma mensagem pessoal para um participante com celular cadastrado. O botão **Alerta pelo App** registra um aviso por dia por destinatário no fuso de Brasília, inclusive quando a pessoa está em mais de um grupo. Quando o dispositivo tem push ativo, o aviso pode aparecer com as configurações de som e vibração do sistema. Sem push, o aviso aparece ao abrir o LABGAME.

A opção **Ativar push neste aparelho** fica na ficha do grupo e requer permissão do navegador. A inscrição vale para a sessão que a ativou. A entrega usa a função `group-reading-push` e o registro `labgame_group_push_vapid` do Vault, com as chaves VAPID em JSON no formato `publicKey` e `privateKey`. A chave privada é usada apenas no serviço de entrega.
