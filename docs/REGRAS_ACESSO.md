# Regras oficiais de acesso do LABGAME

Este arquivo é a referência vigente para Primeiro acesso, login e recuperação de conta. As regras são aplicadas pela Edge Function **labgame-cpf-access** e pelo Postgres. O Supabase Auth mantém a sessão e o Resend entrega os códigos.

## Primeiro acesso

1. A pessoa informa o CPF. O servidor valida formato e dígitos verificadores e consulta o cadastro. Se já existir, a tela mostra **Este CPF já tem cadastro no LABGAME** e oferece **Entrar**, com o CPF preenchido, ou **Recuperar senha**.
2. Com CPF disponível, a pessoa informa o e-mail. O servidor revalida o CPF e verifica a disponibilidade do endereço sem distinguir maiúsculas de minúsculas. Qualquer conflito encerra a solicitação antes da criação do desafio e do envio pelo Resend.
3. Com CPF e e-mail disponíveis, a pessoa recebe um código de oito dígitos. Depois da confirmação, o LABGAME pede nome, celular com DDD e senha. A senha tem ao menos oito caracteres, uma letra e um número. O servidor usa uma autorização de cadastro de uso único, vinculada ao CPF e ao e-mail confirmados, e confere a disponibilidade novamente ao concluir.

## Login e recuperação

- **Entrar** aceita CPF ou e-mail e senha no mesmo formulário. O CPF identifica a conta. Contas antigas ainda sem CPF podem entrar com e-mail e vinculam CPF e celular após autenticar, antes de acessar o aplicativo.
- **Esqueci minha senha** pede o CPF. O servidor envia o código apenas para o e-mail confirmado e vinculado à conta e exibe uma dica mascarada, como a***@gmail.com. Depois de validar o código, a pessoa define a nova senha em **/auth/reset-password** na mesma origem em que digitou o código.
- **Esqueci meu e-mail** pede CPF e celular com DDD. Quando ambos pertencem à mesma conta, o servidor exibe somente a dica mascarada do e-mail.

## Limites e integridade

- O Postgres garante a unicidade do CPF e do e-mail ativo normalizado. A unicidade se aplica inclusive quando duas solicitações acontecem simultaneamente.
- O LABGAME permite cinco solicitações por IP em dez minutos para cada categoria de consulta de CPF, envio de código, login e dica de e-mail. Primeiro acesso e recuperação compartilham a categoria de envio. O limite do aplicativo se aplica na Edge Function. O Supabase Auth tem seus próprios limites.
- O código vence em 60 segundos, tem uso único e é invalidado no terceiro erro. Depois de expirar ou ser invalidado, a pessoa precisa pedir outro código. Códigos de cadastro e de recuperação servem apenas para a operação que os emitiu.

## Troca de e-mail

**Pendente.** O Perfil exibe o e-mail atual. Trocar o endereço no Perfil e recuperar a conta após perder acesso à caixa de entrada ficam para a próxima etapa.

## Verificação

Execute `npm run verify:all` em `lab-app`. O teste de integração `lab-app/scripts/tests/cpf-registration-smoke.sql` roda no Supabase local da CI e cobre as regras de cadastro, privacidade, vínculo e limites.
