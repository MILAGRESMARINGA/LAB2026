# Turmas e acompanhamento dentro dos Grupos

## Integração no app
- **Líder/colíder:** Grupos → grupo → Turmas. As abas Participantes, Dashboard e Configurações mantêm as funções existentes. O botão de rascunho privado passa para esta aba; usa o mesmo componente e as mesmas RPCs autorizadas.
- **Participante:** detalhe de um grupo de que é membro → Turmas e acompanhamento do grupo. Não há ação de criação ou matrícula.
- Acompanhamento do grupo usa os indicadores já retornados por `groups_list` e, para a liderança, por `group_report`. O texto identifica essa métrica como do grupo, e não da turma. Quando a semana não está disponível a métrica é omitida.
- O guia contextual resume o conteúdo de `/guia-do-lider` e oferece o link completo. As regras do ciclo competitivo completo são apresentadas como previstas, não como funcionalidades já ativas.

## Contrato de leitura
Ação "Consultar turmas registradas" chama exclusivamente `public.lab_reading_cohort_list(p_gc_id uuid)` para o grupo escolhido. O contrato histórico exige autenticação e pertencimento ao grupo; existe no ambiente de homologação inspecionado, mas sua ausência é esperada em ambientes somente com rascunhos privados.

- O estado **indisponível** (PGRST202/42883) é distinto do acesso negado (42501), falha de serviço/dados inválidos e lista vazia.
- Aceita somente registros do grupo selecionado, valida valores e a soma de inscrições, preserva a inscrição individual do próprio usuário e descarta quaisquer identificadores de leitores/roster retornados. Não há ranking ou lista nominal de inscritos.
- A existência de um resultado da consulta **não** indica habilitação da competição. O contrato não verifica a flag. Nenhuma chamada de sincronização, inscrição, encerramento ou crédito XP é realizada.
- A criação de rascunho continua sendo uma ação explícita da liderança e não inicia o ciclo, convida, inscreve ou pontua.

## Limite e validação
Não há migração, escrita remota nem ativação de flags incluída nesta integração. A criação de turma efetiva, consentimento real, conclusão do ciclo, vidas e XP integrados exigem o gate histórico documentado em `scripts/sql/releases/cohort-staging/README.md`.
Testes focados: `npx --no-install vitest run tests/group-cohorts.test.ts tests/cohort-draft-button.test.ts`; suíte completa: `npm test`; compilação: `npm run build`. Fixtures locais verificam privacidade de roster, estados de disponibilidade, separação de métricas e isolamento por grupo; não são alegações de dados de produção.

### Smoke de layout local (Chromium / Playwright)

Com Playwright Core e Chromium instalados, execute em um terminal:
```sh
VITE_SUPABASE_URL=http://127.0.0.1:5176 VITE_SUPABASE_ANON_KEY=local-smoke npx --no-install vite --host 127.0.0.1 --port 5176 --strictPort
```
E em outro:
```sh
LAB_PLAYWRIGHT_MODULE=/caminho/para/playwright-core/index.mjs LAB_CHROMIUM_PATH=/caminho/para/chromium node scripts/tests/cohort-browser.mjs
```
O harness usa os componentes reais e as folhas de estilo do app, com respostas interceptadas pelo navegador. Ele só carrega no endereço de loopback e configuração fictícia acima; o script rejeita RPC não prevista e rede externa. Cobre liderança/participante, dia/noite, 320/360/390/412 pixels e desktop 1380 px, ausência do contrato seguida de consulta bem-sucedida, botões de 44 px, contraste ativo de 4,5:1 e ausência de overflow horizontal.
