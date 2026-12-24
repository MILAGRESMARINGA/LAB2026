# DOT: comparação incremental e distribuição em 12 especialidades

## Escopo desta rodada

O pedido é comparar as propostas do DOT com o LABGAME existente, preservar o que já está construído e desenvolver somente lacunas confirmadas. A entrega desta rodada inclui uma prévia funcional isolada e pequenas adições que não reescrevem Login, Perfil, Bíblia, Grupos, Rankings ou as regras publicadas.

A distribuição usa **12 especialidades em rodadas**, respeitando o limite de concorrência do ambiente. Não significa doze processos executando simultaneamente. Uma mesma sessão de agente pode concluir uma especialidade e receber outra tarefa identificada. A coordenação deve registrar a entrega efetiva de cada tarefa; atribuir um papel não equivale a aprovar seu resultado.

## Fontes e base de comparação

| Fonte | Uso e limite |
|---|---|
| Base Git `feat/jornada-historica-progressiva` em `a3ac2e9e413263fb4a40f6cf1d3699430e69fc08` | Ponto de comparação do código. Não identifica, sozinho, o commit atualmente servido pelo domínio oficial. |
| Consolidação do DOT fornecida pelo proprietário | Requisitos e decisões históricas. O texto novo é praticamente idêntico ao anexo anterior; a diferença textual identificada não altera uma regra funcional. O histórico completo não é copiado para o repositório por conter dados pessoais e assuntos fora do LABGAME. |
| PDF de 14 páginas com a Jornada atualizada | Referência visual do roteiro. Os marcos conferidos coincidem com o plano canônico existente; isso não justifica reescrever a Jornada. |
| `lab-app/docs/RELEASE_PUBLICA_CONSOLIDADA.md` | Descreve os recursos e limites da versão pública documentada, inclusive o rascunho privado de turma. Não substitui consulta ao ambiente hospedado. |
| Branch `feat/saidas-jornada-turmas-homologacao` | Fonte de contratos do motor de turma em homologação. A branch inteira não deve substituir a oficial: também modifica acesso/perfil e possui diferenças de migrações. |
| `lab-app/docs/PREVIA_DOT_2026-12-23.md` | Escopo e limites da demonstração já construída, com dependências para conectar as turmas reais. |

## O que já existe e deve ser preservado

| Frente | Evidência no código | Decisão nesta rodada |
|---|---|---|
| Jornada histórica | `src/domain/historical-plan.ts`, `historical-plan-2027.json` | Manter a sequência e reutilizá-la na prévia. |
| Contexto por etapa | `src/components/historical-reading-flow.ts`, `historical-daily-context.json` | Manter as 365 entradas existentes; não confundir contexto breve com exegese completa. |
| Marcos da leitura | Plano com Dia 1 em Gn 1 / Sl 1 / Jo 1; Salmo 119 sozinho no Dia 119; Lucas 24 → Atos 1; final em Ml 4 / Ap 21–22 | Preservar. A revisão de cânon identificou 365 etapas, 1.189 capítulos distintos e no máximo quatro capítulos diários. |
| Bíblia e leitura | `src/components/BibleReader.tsx` e componentes de leitura existentes | Não redesenhar novamente o leitor do app nem substituir a tradução. |
| Formação cristã | `src/domain/christian-formation.ts`, `formation-sources.ts` e biblioteca existente | Não reescrever encontros prontos. Conferir a cobertura real antes de produzir conteúdo adicional. |
| Identidade instalável | `public/manifest.webmanifest`, ícones 192/512, maskable e Apple touch | Preservar todos os ícones e o manifesto. A lacuna era a metadata social. |
| Convite manual do grupo | `src/features/reading-group-invite.ts` e fluxo de pedidos | Manter `wa.me`, consentimento e aprovação. Convite do grupo não vira matrícula automática em turma. |
| Login, Perfil e troca de e-mail | Componentes e rotas existentes | Nenhuma alteração de comportamento nesta entrega. |

## Trabalho distribuído pelas 12 especialidades

A tabela distingue o foco atribuído, a decisão técnica registrada e a evidência esperada. As revisões não listadas como implementação não autorizam ativação em produção.

| Nº | Especialidade | Foco e decisão incremental | Evidência / próximo gate |
|---|---|---|---|
| 1 | Arquitetura principal | Reconciliar a base oficial, o material do DOT e a branch de homologação; preservar recursos concluídos. | Inventário de pronto versus lacuna; rejeitar promoção integral de branch divergente. |
| 2 | Backend | Auditar XP pessoal versus XP de turma, vidas, entrada tardia e sincronização. | Contratos existentes identificados; integração de saldos ainda exige testes hospedados. |
| 3 | Banco de dados | Conferir data de início, consentimento, convite/aprovação por turma e fechamento competitivo. | Propor migrações aditivas; nenhum journal ou dado real é alterado nesta rodada. |
| 4 | Segurança | Revisar privacidade antes da coleta, metadata sem tokens e isolamento da prévia. | Não habilitar exclusão, poderes administrativos ou exposição de dados com base apenas em interface. |
| 5 | Integrações | Acrescentar preview de link com a marca já existente. | Open Graph/Twitter em HTML inicial; PNG estático 1200×630 e testes de metadata. Cache real do WhatsApp permanece não verificado. |
| 6 | QA e confiabilidade | Cobrir invariantes, isolamento, consentimento, ciclo anual e regressões. | Testes locais específicos e suíte completa; homologação autenticada é um gate separado. |
| 7 | Frontend | Desenvolver guia público externo sem aumentar a tela de leitura nem alterar A/B. | `src/guide/LeaderGuide.tsx` e entrada própria; identificar claramente recursos disponíveis e turmas ainda em validação. |
| 8 | UX e acessibilidade | Revisar a prévia, a navegação, a leitura ampliada e o contraste. | Tratar dados fictícios como demonstração; conferir responsividade e estados de erro. Emulação não comprova aparelhos físicos. |
| 9 | Gamificação | Separar saldo pessoal, resultado coletivo e vidas individuais; verificar tardios, saída e encerramento. | Simulação testada sem inventar bônus de conclusão. Ledger real continua dependente do backend. |
| 10 | Cânon e curadoria bíblica | Comparar PDF e plano canônico sem alterar uma sequência já correta. | Contagem e marcos do JSON conferidos; comparação visual das páginas 2 e 14 do PDF. Não representa revisão visual das 365 linhas do PDF. |
| 11 | Plataforma e observabilidade | Publicar somente uma prévia separada e registrar versão/resultado de deploy. | Commit, URL e estado do deployment devem ser confirmados pela coordenação. Não promover domínio oficial. |
| 12 | Coordenação de IA e evidências | Consolidar entregas reais, dependências, limites e critérios de aceitação. | Este comparativo; preencher os resultados finais de testes e hospedagem somente após a execução. |

## Adições implementadas no checkout

### 1. Preview de link social

- Metadata Open Graph e Twitter no HTML inicial, sem depender de JavaScript.
- Imagem `public/social/labgame-share.png`, PNG 8-bit de 1200×630, reutilizando o logo existente.
- URL canônica e conteúdo genéricos do aplicativo. Nada de token de convite, CPF, e-mail, nome de grupo privado ou informação de sessão.
- Arquivo de teste: `scripts/tests/social-preview.test.mjs`.
- O manifesto, os ícones de instalação e a montagem do convite permanecem intactos.

### 2. Guia externo de liderança

- Guia público em entrada própria, separado da leitura e da gestão cotidiana.
- Explicação de igreja, grupo e turma; convite manual, pedido e aprovação; cuidado com os dados pessoais.
- Recursos da versão publicada documentada separados de regras aprovadas que ainda aguardam validação do servidor.
- Fonte: `src/guide/LeaderGuide.tsx`, com estilos locais em `src/guide/leader-guide.css`.
- A rota final e a URL hospedada devem ser confirmadas no pacote final, não presumidas apenas pela existência do componente.

### 3. Prévia isolada para revisar o produto

- `/previa-dot`: Jornada e contexto reutilizados, leitura ONBV ampliada, guia e demonstração da gestão de turmas.
- Nome e data de início; pedido e aprovação distintos; ingresso tardio no Dia 1 e zero XP da turma; saldo pessoal preservado na simulação.
- Vidas e faltas simuladas, saída terminal por turma, histórico e encerramento competitivo.
- Dados fictícios, sem importação de Auth/Supabase e sem persistência de dados de conta.
- A navegação livre e o relógio acelerado são recursos do laboratório. Não alteram as proteções da Jornada real nem validam o relógio do servidor.

## Lacunas reais que não foram habilitadas

| Lacuna | Fato observado | Limite desta rodada |
|---|---|---|
| XP pessoal / Global | O valor de XP pessoal nominal do motor de homologação é registrado no ledger da turma; isso não prova atualização do saldo pessoal existente. | Não creditar saldos reais por uma simulação de frontend. |
| Vidas individuais | Há ledger próprio da turma a reconciliar com a vida individual. | Não cobrar duas vezes uma falta nem renovar artificialmente um incidente antigo. |
| Reinício após eliminação | O motor precisa comprovar a transição da Jornada individual real e preservar seu histórico. | A demonstração não comprova essa transição hospedada. |
| Data e inscrição por turma | Data configurável, convite próprio e aprovação específica precisam de contratos de servidor. | Não reaproveitar aprovação de grupo como aceite de todas as turmas. |
| Ingresso tardio | A elegibilidade do tardio no agregado e no encerramento não está resolvida no motor de homologação observado. | Não promover o comportamento da simulação como regra já ativa no servidor. |
| Aplicativo fechado | A sincronização por chamada do leitor não comprova reconciliação de todos os ausentes. | Exigir cenário hospedado e relógio de servidor. |
| Duelos | Prontidão, largada simultânea e múltiplos escopos precisam de validação integrada. | Não ativar ou apresentar novo duelo como concluído nesta rodada. |
| Administração e exclusão | Dependem de permissões, dependências, confirmação e auditoria próprias. | Não habilitar flags nem remover contas. |
| Conteúdo editorial | Cobertura publicada precisa ser conferida no destino antes de produzir ou contabilizar novos capítulos. | Não reescrever encontros concluídos nem declarar os 1.189 estudos publicados. |

## Mini roadmap: dependências e aceite

| Prioridade | Próxima entrega | Depende de | Aceite verificável |
|---|---|---|---|
| P0 | Revisar e disponibilizar esta prévia | Build e QA visual | URL da prévia responde; ações fictícias funcionam; nenhuma chamada de dados reais. |
| P0 | Integrar XP e vidas das turmas | Contrato de fonte única, concorrência e migrações aditivas | Um evento gera um crédito e um débito no máximo; Perfil/Global coerentes; acesso cruzado negado. |
| P0 | Turma efetiva hospedada | XP/vidas consistentes; data e convite/aprovação próprios | Criar, solicitar, aprovar, ler, sair, eliminar e encerrar com contas isoladas. |
| P0 | Reconciliar ausência e fechamento | Relógio de servidor e competência mensal | App fechado, virada do mês, quarto incidente, ingresso tardio e último leitor reproduzidos. |
| P0 | Preparar promoção incremental | Backup/restore isolado, journal e rollback | Auth e schemas privados restaurados; versão de banco conferida; autorização de publicação aplicável. |
| P1 | Duelos e gestão ampliada | Regras finais e fluxo individual estável | Concorrência, prontidão, múltiplos escopos, desistência e histórico aprovados. |
| P1 | Continuidade editorial | Inventário real e revisão | Somente capítulos ausentes; referências e versículos conferidos; confirmação no destino. |

Não há promessa de conclusão em quatro dias. A próxima etapa depende dos gates acima, não apenas de testes de build.

## Registro de verificação desta rodada

| Verificação | Estado registrável |
|---|---|
| Metadata social e ícones PWA | Especialidade 5 executou `node --test scripts/tests/social-preview.test.mjs scripts/tests/pwa-install-icons.test.mjs`: quatro testes passaram no momento da entrega. |
| Imagem social | PNG visualmente conferido; 1200×630, 8-bit; aproximadamente 47 KB. |
| Cânon | Especialidade 10 conferiu programaticamente os 365 dias/1.189 capítulos e marcos; inspeção visual do PDF limitada às páginas identificadas. |
| Suíte final do checkout | `npm run verify:all` aprovado nesta rodada: 466 testes Vitest; 164 testes de engenharia aprovados e um ignorado; TypeScript e build aprovados. Aviso existente de chunks grandes permanece. |
| CI do commit final | A execução 51568501008 revelou fixture antiga de `church_accept` que esperava entrada automática. Corrigido apenas `scripts/tests/cup-smoke.sql` para exigir pedido único pendente e aprovação. O estado atualizado do CI está no PR #157; não inferir sua aprovação pelos testes locais. |
| Prévia hospedada / commit final | Deployment `dpl_3Pntsk5yBEtgyAuu5KnfqJxhBqe7` do commit `2304561` confirmado READY. `/previa-dot` e `/guia-do-lider` conferidos no navegador: leitura carregada, fonte ajustável, tema Dia/Noite, pedido e aprovação de inscrição. Publicação isolada, sem promoção oficial. A versão mais recente acompanha o PR #157. |
| Testes físicos Android/iPhone | Não comprovados nesta rodada. |
| Competição autenticada no servidor | Não comprovada por esta prévia. |
| Produção e dados reais | Nenhuma migração, reset ou ativação competitiva é autorizada por este relatório. |
