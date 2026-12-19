# Regras oficiais de acesso do LABGAME

Este arquivo é a referência vigente para Primeiro acesso, login, recuperação de conta e troca de e-mail. As Edge Functions **labgame-cpf-access** e **labgame-email-change** aplicam as regras em conjunto com o Postgres. O Supabase Auth mantém a sessão e o Resend entrega os códigos.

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

- **Conta → Segurança da conta → Alterar e-mail** pede a senha atual e o novo endereço. A Edge Function valida a sessão, a senha e o formato do endereço. Endereços já vinculados a outra conta são bloqueados antes do envio. São permitidas cinco solicitações por IP em dez minutos.
- O Resend envia um código de seis dígitos ao novo endereço, válido por 60 segundos e de uso único. O terceiro erro invalida o código. A confirmação autoriza a atualização no Supabase Auth e no registro de unicidade do banco. A alteração concluída gera auditoria e enfileira um alerta para o e-mail antigo.
- **Não tenho mais acesso ao meu e-mail** fica na recuperação de acesso. CPF e celular cadastrado precisam corresponder à mesma conta e o novo endereço precisa estar disponível. A equipe recebe o nome informado, o novo endereço, o IP e a data na fila privada do Suporte com status **pendente_troca_email**. CPF e celular ficam cifrados no registro, com finais resumidos na interface. São permitidas cinco solicitações por IP em dez minutos.
- A equipe autorizada analisa o pedido na Caixa de atendimento. Depois de confirmar a identidade por outro canal, um administrador pode aprová-lo. A aprovação substitui a credencial anterior, altera o e-mail, revoga as sessões e os tokens de renovação anteriores, registra a auditoria e envia ao novo endereço um link de redefinição. Se o link vencer, a recuperação por CPF envia um novo código ao endereço atualizado.
- A fila conserva as notificações pendentes de entrega para reenvio. Tokens de acesso já emitidos seguem o prazo de expiração do Supabase Auth.

## Convites pelo WhatsApp

A liderança autorizada pode usar **Convidar pelo WhatsApp** para abrir `https://wa.me/?text=...` com o nome do grupo e o link do convite. A própria pessoa escolhe o destinatário e envia a mensagem no WhatsApp. Em **Gerar novo link de convite**, a opção **Copiar link do convite** permite compartilhar por qualquer canal. O convite continua válido por sete dias, e gerar um novo link substitui o anterior.

A Edge Function **labgame-whatsapp-code** foi removida do repositório e pode ser despublicada no Supabase. O LABGAME gera o link pelo fluxo de grupos e abre o compartilhamento direto no WhatsApp.

## Verificação

Execute `npm run verify:all` em `lab-app`. O teste de integração `lab-app/scripts/tests/cpf-registration-smoke.sql` roda no Supabase local da CI e cobre as regras de cadastro, privacidade, vínculo e limites.
