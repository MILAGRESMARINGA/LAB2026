# DOT — integração incremental ao LABGAME

Revisão de 26/12/2026. A linha oficial e os dados pessoais permanecem intocados. O pacote usa os componentes já existentes, não substitui o aplicativo pela prévia demonstrativa `/previa-dot`.

## Mapeamento das nove melhorias

| Ideia DOT | Integração no layout original |
|---|---|
| Gestão de turmas | Grupos → grupo → Turmas. Consulta autenticada, somente leitura, de ciclos e inscrições já registrados; preparação privada preservada. |
| Guia do líder | Atalho original e guia contextual em Grupos → Turmas. |
| Contexto histórico | Guia do bloco na Jornada e painel compacto da Bíblia. Reutiliza conteúdo editorial existente. |
| Organização dos capítulos | Lista da leitura atual, em ordem prevista pelo plano histórico; confirmações apenas do dia/run correspondente; seletor bíblico por Testamento. |
| Calendário hebraico e festas bíblicas | Opção dentro do Guia do bloco por capítulo e do contexto do leitor. Referências e limites históricos preservados. |
| Controle de vidas | Saldo mensal e estado da tentativa, sem dedução no cliente; reinício visível no cartão de leitura, usando a RPC existente. |
| Explicação das regras | "Como funciona a trilha?" com prazo, carência, desconto, vidas, reinício e releitura gratuita. |
| Acompanhamento coletivo | Métricas reais de grupo separadas dos totais de inscrição em turma e do progresso particular. |

Conteúdo editorial adicional: Dia 58 (Levítico 21, 22; Salmo 58; Marcos 9), 118 comentários autorais e 16 referências ONBV, inseridos e conferidos exclusivamente na homologação. Nenhum estudo anterior foi alterado.

Sem alterações no menu principal, Login, Perfil, ranking, economia de XP ou plano de 365 etapas/1.189 capítulos. O mapa opcional e o modo simplificado continuam disponíveis.

## Testes

- `tests/journey-clean-flow.test.ts`: retorno e releitura, bloqueio de avanço, saldo zero, reinício explícito sem duplicação e contagem da próxima etapa.
- `tests/historical-context-popup.test.ts`: guia por dia, seleção de capítulos apenas da etapa, calendário opcional.
- `scripts/tests/journey-dot-browser.mjs`: 12 cenários com componentes originais, dados fictícios interceptados localmente, incluindo seis entradas do menu, estado de vidas, regra, calendário e reinício. Não usa credenciais nem base remota.

Para repetir o smoke teste, inicie o Vite somente em loopback com `VITE_LAB_HISTORICAL_SOLO_READY=true VITE_SUPABASE_URL=http://127.0.0.1:54329 VITE_SUPABASE_ANON_KEY=fixture-only npm run dev` e execute `node scripts/tests/journey-dot-browser.mjs` com Playwright instalado (opcionais `LAB_PLAYWRIGHT_MODULE`, `LAB_BROWSER_EXECUTABLE_PATH`, `LAB_JOURNEY_BROWSER_URL`). O navegador intercepta todas as chamadas do fixture e bloqueia tráfego externo. O HTML de teste fica fora das entradas do build.

## Limite de homologação

Consulta de registros não equivale a competição liberada. A operação de criação/inscrição competitiva efetiva e integração dos motores ainda depende do P0 e dos gates documentados em `PREFLIGHT_DOT_TURMAS.md` e `P0_TURMAS_INTEGRACAO_XP_VIDAS.md`. Não habilitar flag, migrar schema, redefinir contas nem forçar reconciliação de XP/vidas com base apenas na validação visual.
