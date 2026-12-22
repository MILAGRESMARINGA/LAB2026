# LABGAME: consolidação na versão pública

Não promover o projeto de homologação por cima da versão pública. A base é o código da versão pública, que conserva a Jornada Histórica, o leitor e o conteúdo editorial publicado.

- Suporte: e-mail oficial visível em Perfil → Suporte; o atendimento existente continua.
- Igrejas: busca opcional por nome e município no diretório; uma igreja não é criada nem vinculada automaticamente.
- Links compartilhados de grupo: geram pedido de entrada. A liderança aprova no grupo. Isso não abre a inscrição de uma turma.
- Turma: somente liderança pode salvar um rascunho privado por grupo; sem convite, horário, matrícula ou pontuação.
- Estudos e Panorama: confirmações validadas pelo servidor, com créditos separados no Perfil. Pão Diário e Formação não pontuam.
- O script SQL de Panorama em `scripts/sql/enable-historical-panorama.sql` é para instâncias que já têm o esquema histórico solo instalado e as duas rotinas de vídeo verificadas. Não roda automaticamente numa instalação legada sem esse esquema.

As turmas competitivas, os duelos por igreja/GC, o painel administrativo da prévia e a exclusão autônoma de conta exigem verificações separadas. Não copiar permissões, chaves, contas, aulas de teste ou placares.

## Referência da implantação de 22/12/2026

O código `76b1693e22f74a9f6c9da97349d2b857dbd48d7c` foi publicado no projeto oficial. As rotinas foram instaladas individualmente, e o histórico do banco oficial usa as versões abaixo. Não executar novamente uma migração só porque o carimbo do arquivo é diferente do carimbo do banco.

| Alteração | Artefato no repositório | Versão instalada no banco oficial |
| --- | --- | --- |
| Rascunho privado de turma | `20261222190000_reading_cohort_private_draft.sql` | `20261222172559` |
| Pedido de entrada por convite compartilhado | `20261222152500_shared_invite_requests.sql` | `20261222172605` |
| Panorama da Jornada Histórica | `scripts/sql/enable-historical-panorama.sql` | `20261222172630` |

Nesta versão, o primeiro nome salvo ocupa o único rascunho do grupo, compartilhado pela liderança. Fechar só esconde o painel. Não há renomeação, descarte nem promoção do rascunho. Não usar um nome provisório para testar em um grupo real. Verificar o crédito de Estudo e Panorama no Perfil por meio de leitura e atividades elegíveis, sem fabricar créditos ou usar contas de terceiros.
