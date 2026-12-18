# Acesso, vidas e placares do LABGAME

Esta revisão complementa o roadmap e prevalece sobre os trechos de regras anteriores que descrevem reinício na virada do dia, débito automático de vidas ou carência gratuita de seis horas.

## Acesso e perfil

- O cadastro tem etapas para nome, CPF, telefone, e-mail, senha e confirmação. O código de confirmação continua no e-mail cadastrado.
- O login com CPF usa a senha da conta. O login por e-mail continua disponível. Contas já existentes podem vincular o CPF em Perfil depois de entrar.
- O CPF serve de identificador de acesso. O backend guarda uma impressão HMAC privada, faz validação estrutural e limita tentativas de acesso. O CPF não é uma prova de titularidade ou um fator adicional de autenticação.
- Endereço e igreja são opcionais e podem ser preenchidos depois. A busca por cidade e UF consulta as igrejas verificadas do LABGAME. A escolha privada no perfil e a solicitação de ingresso oficial têm finalidades distintas.
- O link de busca no Google Maps usa cidade e UF. A integração de resultados dentro do LABGAME depende de um projeto Maps com credencial, faturamento habilitado e autorização de custos.

## Jornada e vidas

1. Cada etapa tem uma janela de 24 horas definida pelo servidor. O leitor só avança após confirmar a etapa e respeitar o calendário da própria tentativa.
2. No vencimento com saldo disponível, a tentativa aguarda uma escolha. **Jesus, me salva** usa uma vida e dá 24 horas corridas a partir do clique, na mesma etapa. Os capítulos já confirmados permanecem registrados.
3. O app oferece outro resgate quando a extensão vence, enquanto houver saldo no mês em que o incidente começou. São três vidas por mês, sem acúmulo. O último resgate tem suas 24 horas completas.
4. O fim da última extensão encerra a tentativa quando não houver saldo. Voltar à primeira etapa exige iniciar outro ciclo. Desistir do resgate também requer uma confirmação explícita.
5. XP, nível e peso nos placares ativos usam a tentativa atual. Após a falha definitiva, esse saldo e a contribuição nos GCs são zero. Leituras passadas, recorde, coroas e outras conquistas históricas preservam seus registros.

## Auditoria de implantação

| Área | Resultado da auditoria | Validação de release |
| --- | --- | --- |
| Jornada V1 | O servidor usava meia-noite civil e abria outra tentativa no primeiro atraso. | Preservar o plano e a etapa dos leitores existentes. Simular o vencimento, a extensão e a conclusão com capítulo já confirmado. |
| Jornada V2 | O servidor podia descontar várias vidas durante a ausência. A versão permanece em lançamento controlado. Os planos V1 e V2 têm capítulos diferentes desde o Dia 2. | Manter V1 e V2 separadas. Simular três cliques em momentos distintos, repetição da mesma solicitação e saldo do mês do incidente. |
| XP, nível e comunidades | O nível usava recorde e alguns placares somavam atividade de tentativas diferentes. | Validar duas identidades, uma falha, a atualização do ranking do grupo e da Copa, além da consulta ao histórico. |
| Login e recuperação | O envio de e-mail já estava configurado. | Testar cadastro, CPF, manutenção do acesso por e-mail, reenvio, recuperação e telas móveis. Testes locais usam sessões e entregas simuladas. |
| Igrejas | O catálogo interno e o fluxo de aprovação já existiam. | Testar a busca por cidade e UF, as escolhas opcionais e a abertura do Google Maps. |
| Bíblia e estudos | O leitor segue os capítulos liberados da tentativa, incluindo os já confirmados. | Testar retorno ao leitor após o resgate, proibição de antecipar e permanência do Pão Diário anterior. |
