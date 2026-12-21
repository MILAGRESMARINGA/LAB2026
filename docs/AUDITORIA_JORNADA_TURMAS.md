# Auditoria | Jornada Histórica e turmas de leitura

## O que funciona na revisão

| Área | Evidência |
| --- | --- |
| Cronograma | Comparação automática, linha a linha, com o cronograma aprovado. As 365 etapas preservam 1.189 capítulos únicos na sequência aprovada. Salmos 119 sozinho; Lucas 24 → Atos 1; Ester entre Esdras 6 e 7; Apocalipse 22 por último. |
| Consulta por data | Janeiro termina em 31/12/2027. Os inícios em 01/03, 01/07 e 01/09/2027 terminam respectivamente em 28/02, 29/06 e 30/08/2028, atravessando o bissexto quando aplicável. Essas são datas da consulta sem atrasos, não promessas de conclusão individuais. |
| Laboratório jogável | Rota do próprio aplicativo com jogadores e relógio fictícios, todos os livros da ONBV disponíveis. Sem usar contas, CPF, banco ou WhatsApp. |
| Interface | Agente independente abriu os textos de Gênesis 1, Salmos 1 e João 1 e os confirmou na rota do app; validou +30 pessoal e +30 para a turma, bloqueio do próximo dia antecipado, troca de tema, eliminação, reentrada negada, nova turma e reinício individual. Na etapa final abriu e confirmou Malaquias 4 e Apocalipse 21–22. É teste do React em JSDOM, não um teste visual em aparelhos reais. |
| Modelo sintético | Replay completo de 365 etapas com dois leitores eliminados e um concluinte. Validou entrada após 30/60 dias no Dia 1, saldo anterior não migrado, bônus restrito à turma, fechamento com um sobrevivente, vida por mês no horário de Maringá e não renovação ao trocar de turma. |
| Banco descartável | Quatro testes passaram em PostgreSQL-WASM. Validação de permissões, trilha exata, servidor bloqueando confirmação rápida/duplicada, +25 somente na turma de teste, sem rollover de vida, ID antirreentrada e eliminação sem abrir a etapa seguinte. O replay SQL confirmou 1.189 capítulos em sequência. |
| Arquivo independente | Abre e confirma Gênesis 1, passa para Salmos 1 e carrega o calendário sem rede no teste local do arquivo distribuído. O relógio de demonstração permite adiantar apenas a simulação. |

## Proteção da produção

- O app publicado não foi alterado. O laboratório não usa o banco nem escreve pontuação de conta.
- O painel autenticado de homologação está ligado aos RPCs atrás de dois controles: `VITE_LAB_HISTORICAL_AUTH_PREVIEW=true` no build isolado e a flag separada no banco de teste, desativada por padrão. A interface foi testada com respostas simuladas e os RPCs em banco descartável, não juntos em um Supabase hospedado.
- A consulta não substitui a jornada autenticada. O motor anterior usa referências por duração; substituir silenciosamente as linhas V2 colocaria a descrição da etapa e a confirmação do servidor em desacordo.
- O ranking Global atual é o placar da Copa, que usa fórmula distinta. O painel de XP pessoal do laboratório não muda a Copa e o bônus de exemplo (+25 XP) não é uma decisão de produção.
- As migrações novas são uma base separada para inscrição, retenção do bloqueio e confirmação com relógio do servidor. Relatório de banco descartável não equivale a autenticação real com PostgREST, concorrência multiusuário, autorização para lançar ou migração em produção.

## O que resta para lançamento da função completa

1. Homologar a integração, já preparada, da interface autenticada com os RPCs num Supabase isolado com usuários e grupos sintéticos, inclusive etapa 119, chamadas simultâneas, perfis de líder/membro e visual móvel real.
2. Concluir a fonte do XP pessoal cumulativo e do Global por XP, separada da Copa, com deduplicação entre jornadas; conectar o reinício individual e a reconciliação de turmas expiradas.
3. Integrar painel histórico com permissão e política de arquivamento, exclusão de conta e anonimização; não apagar a trava de reentrada em reset comum.
4. Só aprovar o lançamento quando o fluxo autenticado completo passar e o usuário liberar a produção. Não confundir a data planejada com aprovação técnica.
