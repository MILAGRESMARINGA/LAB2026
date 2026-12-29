# DOT — ciclo P0 02 (26/12/2026)

Escopo incremental, sem reescrever a autenticação ou Perfil. Base da prévia anterior: GitHub `115ec60c8652c7f6226f2995e2e755f160c64cdb` (Vercel READY; destino preview). Linha oficial preservada. As especialidades foram novamente distribuídas entre a coordenação e três agentes auxiliares.

## Entregas verificadas

- Recuperação dos contratos de turmas da branch de homologação: 7 SQL arquivados, 5 registrados no journal do ambiente de homologação, 2 candidatos pendentes; não adicionar ao caminho de migrações automáticas. Conferir `scripts/sql/releases/cohort-staging/README.md`, preflights e manifesto.
- Testes reais em PostgreSQL embarcado (PGlite 0.6.3, dependência de desenvolvimento fixada em package-lock): 365 etapas, 1.189 confirmações, saída, retorno proibido à mesma turma, preservação de XP e GC, eliminação, autorização e grupo familiar. Isso testa uma fixture descartável — não é prova de transação no Supabase hospedado ou de restauração de backup.
- A prévia mantém o estado histórico ao fechar a turma por liderança, apresenta zero leitores em andamento e permite pedido a nova turma. A interface apresenta “Encerrada pela liderança” (não “Em leitura” ou “Eliminado”).
- Smoke browser reprodutível (`scripts/tests/dot-preview-browser.mjs`): Chromium com viewport emulado para Galaxy S9+ (360×740), Pixel 7 (412×915), iPhone 13 (390×844), Xiaomi (393×873), 320×640 e desktop (1280×800), todos Dia/Noite. Doze cenários aprovados no build e no servidor Vite de desenvolvimento. Conferidos texto bíblico real, calendário, fechamento, largura sem transbordamento e ausência de tráfego externo HTTP. Não são aparelhos físicos, WebKit ou teste do frontend autenticado. Integrado ao job de browser já existente.
- Pão Diário Dia 57: Lv 19 (37 comentários), Lv 20 (27), Sl 57 (11) e Mc 8 (38). 113 comentários autorais, 16 referências conferidas. Consulta anterior confirmou ausência no banco de homologação. Publicador atômico existente executado nesse banco; releitura confirmou quatro linhas editoriais e as contagens. Dia 56 permanece presente na homologação. Dias 56–57 não publicados no oficial.
- O pacote de homologação não libera o produto competitivo: o preflight da rodada anterior exige backup integral + teste de restauração, além de validar as integrações compartilhadas de XP/vidas/circuito de leitura. O ambiente atual não possui pg_dump/pg_restore nem acesso a backup integral restaurável comprovado. Não aplicar SQL de schema hospedado nem abrir flags a partir apenas do teste PGlite.

## Limites

Login, Perfil e os saldos oficiais não foram alterados. A flag de competição permanece fechada. Nenhum novo pagamento, reset ou publicação em produção.
