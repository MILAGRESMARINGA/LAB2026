# Etapa C do LABGAME

Em **Grupos**, qualquer conta pode criar um grupo independente. Um integrante de igreja verificada também pode criar um grupo vinculado à sua igreja. O criador é o líder do grupo. Continua valendo o limite de um grupo de igreja por pessoa. A hierarquia escrita é opcional e não atribui permissões nem estabelece vínculo com uma igreja.

Grupos antigos com liderança pendente seguem o fluxo de regularização da igreja. Grupos independentes e lideranças já aprovadas continuam com acesso aos recursos compatíveis com seus papéis.

## Selo e indicadores

- Um leitor está ativo quando conclui pelo menos um dia da Jornada nos últimos sete dias corridos após entrar no grupo. A contagem usa o fuso de Brasília e cada pessoa conta uma vez por dia.
- O selo **Grupo de Leitura Oficial** aparece quando o líder, o colíder e pelo menos três participantes estão ativos. Nos demais casos, o grupo fica **Em formação**.
- Os percentuais de hoje, dos últimos sete e dos últimos 30 dias comparam leituras concluídas às oportunidades de leitura dos integrantes atuais desde seu ingresso. O gráfico compara cada período ao intervalo anterior de mesma duração.
- A constância média mostra a média de dias concluídos nos últimos sete dias pelos integrantes atuais, de zero a sete. A leitura de um dia concluído continua válida neste painel mesmo quando o leitor reinicia a Jornada.

## Gestão e privacidade

O líder e o colíder podem gerar convites, analisar pedidos, editar a ficha do grupo e remover participantes. Somente o líder pode nomear, substituir ou retirar o colíder. A remoção encerra o vínculo e revoga convites vigentes do grupo. A conta, o XP e o histórico pessoal do leitor são preservados. O participante removido sai dos indicadores imediatamente.

A ficha do grupo mostra os campos de hierarquia preenchidos e lista os participantes ativos pelo nome cadastrado. O painel individual fica restrito à liderança daquele grupo. O card PNG contém o nome do grupo, sua situação, a hierarquia preenchida, nomes dos participantes ativos, percentuais e gráfico. Em grupos com mais de 24 participantes ativos, o card resume a lista para manter a imagem legível. O compartilhamento nativo permite escolher o WhatsApp quando o aparelho aceita compartilhar arquivos. A opção **Baixar imagem** fica disponível nos demais casos.

## Validação

Execute `npm run verify:all` em `lab-app`. Rode `scripts/tests/group-leader-dashboard-smoke.sql` sobre um banco descartável com as migrações aplicadas. O teste usa contas sintéticas, verifica permissões, promoção ao selo e remoção e reverte a transação ao terminar.

Com o Vite em execução, `node scripts/tests/local-group-dashboard-browser.mjs` verifica o painel em telas Android emuladas pelo Chromium. O teste cobre os controles de líder e colíder, o gráfico de 30 dias, os campos opcionais e o PNG. A escolha do aplicativo no menu de compartilhamento depende do sistema do aparelho.

Publique a migração antes do frontend que usa as novas ações de grupos. As Etapas A e B seguem usando os fluxos existentes.
