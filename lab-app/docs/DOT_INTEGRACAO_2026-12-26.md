# Integração incremental das melhorias do DOT — 26/12/2026

## Reconciliação antes de editar

- Fonte de requisitos: relatório de 347 páginas fornecido pelo proprietário, sobretudo o Prompt Mestre consolidado nas páginas finais. O PDF não é incluído no Git por conter conversas e informações alheias ao produto.
- A revisão anterior feat/dot-melhorias-previa estava em 00cd57c, seis commits depois da base de 23/12 a3ac2e9.
- O ramo oficial feat/jornada-historica-progressiva avançou independentemente 51 commits até 6d8784a, incluindo os lotes editoriais 22–55. Foi incorporado sem conflito à revisão DOT no merge f266463. Não substituir essa linha por uma base antiga.
- Consulta somente leitura ao Supabase oficial: 216 estudos editoriais ONBV, todos com conteúdo, 216 capítulos distintos; 18.724 registros de grego, 16.908 de hebraico e 446.231 vinculações Strong. Presença de registros **não** comprova revisão filológica nem disponibilidade ao usuário. O ambiente de homologação e o oficial têm dados diferentes.
- O último deployment de produção retornado pela Vercel é dpl_AwvkyKiMxF95zALCFNQxfXkVx8KL, READY. Não confundir conteúdo carregado no banco, commit e versão de frontend publicada.

## Distribuição das 12 especialidades

Nesta rodada a coordenação distribuiu os trabalhos em três sessões de agentes e execução/integração central. Os papéis são especialidades, não doze processos simultâneos.

| # | Especialidade | Entrega/foco |
|---|---|---|
| 1 | Coordenação e arquitetura | Reconciliar base atual, preservar módulos existentes e integrar resultados. |
| 2 | Cânon | Preservar os 365 dias e as referências canônicas existentes. |
| 3 | Cronologia | Relacionar acontecimentos, reis e profetas com âncoras de capítulos. |
| 4 | Cultura bíblica | Calendário lunissolar, festas e ciclos agrícolas, com limites explícitos. |
| 5 | Backend | Conferir contratos competitivos e condições que bloqueiam ativação. |
| 6 | Banco | Preflight somente leitura em homologação; preservar journal e dados. |
| 7 | Gamificação | Conferir separação de XP, vidas e inscrições; não conceder XP simulado em produção. |
| 8 | Teologia | Continuar comentário autoral no próximo lote ausente. |
| 9 | Exegese | Validar referências e marcadores reais da ONBV. |
| 10 | Lexicografia e proveniência | Preservar o Strong existente; apresentar atribuições e distinguir dados de revisão/publicação. |
| 11 | UX e segurança | Complementar o painel contextual e a página pública /sobre, sem alterar Login/Perfil. |
| 12 | QA e DevOps | Testes unitários, engenharia, build e verificação de revisão isolada. |

## Regras de promoção

- Nada de reset, alterações de Auth ou migrações remotas nesta rodada.
- O ambiente competitivo continua fechado até integração e E2E de XP/vidas/saída/encerramento. Uma tela fictícia não é evidência de competição efetiva.
- Conteúdo editorial novo só pode ser marcado como publicado após leitura de confirmação no banco correto. Não duplicar estudos que já existem.
- Não atribuir licença a obras protegidas com base apenas em um repositório ou em indicação bibliográfica. Créditos públicos complementam, não substituem, a revisão de direitos e LGPD.

## Entregas e evidências do ciclo

- Contexto cultural opcional na Bíblia e na prévia: 12 meses, sete festas anuais de Levítico 23, seis momentos agrícolas e 12 sincronismos de capítulos. Referências ancoradas na ONBV; sem datas supostamente precisas para eventos disputados. Não é uma cronologia exaustiva, cálculo de datas hebraicas ou novo atlas ilustrado.
- A página pública /sobre e o guia do líder passam a indicar atribuições de texto, léxico e panoramas, distinguindo registro de fonte de licenciamento de material externo e de publicação de conteúdo.
- Preflight SQL de turmas e testes de contrato; ver docs/PREFLIGHT_DOT_TURMAS.md. Corrigida na prévia a dupla inscrição de leitor tardio que ainda está em leitura após fechamento competitivo. O produto hospedado continua bloqueado para competição.
- Dia 56: quatro estudos e 96 comentários originais (Lv 17: 16; Lv 18: 30; Sl 56: 13; Mc 7: 37). O publicador atômico existente validou a cobertura e as referências. Após confirmar ausência dos quatro capítulos em homologação, o lote foi inserido exclusivamente nesse banco; nova consulta confirmou quatro linhas editoriais ONBV e as contagens exatas acima. Nenhum estudo do ambiente oficial foi alterado.
- Verificação local final: 474 testes Vitest, 170 testes de engenharia aprovados (um ignorado), gate de 12 contratos, TypeScript e build aprovados. Avisos preexistentes de scrollTo no JSDOM e chunks grandes. Uma tentativa de emulação Chromium local não pôde iniciar: o executável do navegador não está instalado neste ambiente. Não considerar testes físicos ou visual de aparelhos comprovados.
