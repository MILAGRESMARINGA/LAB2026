# Códigos do LABGAME pelo WhatsApp

O Supabase Auth gera e valida o código. O Send SMS Hook entrega o código por um modelo de autenticação da Meta Cloud API. O cliente solicita o canal de telefone do Supabase. O envio ao WhatsApp é feito pela função de servidor.

## Configuração para um piloto autorizado

1. No Gerenciador do WhatsApp da Meta, registre o número do LABGAME terminado em **0718** em um portfólio autorizado. Selecione esse remetente ao obter o ID do número e o acesso à API. Preserve o número comercial fora da configuração.
2. No mesmo perfil do WhatsApp Business Platform, prepare um modelo de categoria **Authentication** em português do Brasil com botão **Copiar código**. Aguarde a aprovação da Meta. Use o prazo definido para o código do Supabase no texto de validade do modelo.
3. Implante a Edge Function labgame-whatsapp-code com o JWT desativado no gateway. Ela verifica a assinatura do webhook do Supabase. Guarde os valores abaixo em **Edge Function Secrets** no Supabase.
4. No painel de autenticação do Supabase, configure o Send SMS Hook HTTP para o endpoint da função e cadastre o mesmo segredo de assinatura. Mantenha a confirmação telefônica obrigatória. Confirme na homologação que o evento traz o destinatário em **sms.phone**.
5. Com autorização para o envio tarifado, use o modo pilot e um único destinatário de teste que aceite receber o código. Valide cadastro, expiração e recuperação usando o mesmo usuário. A resposta da Meta ao POST confirma aceitação do envio. Confirme a entrega no celular.
6. Após aprovação da ativação pública, use o modo live e habilite VITE_LAB_WHATSAPP_ACCESS no frontend. Configure o limite de envio de códigos do Supabase de acordo com o volume aprovado.

| Segredo ou configuração | Valor esperado |
| --- | --- |
| LAB_WHATSAPP_HOOK_SECRET | Segredo de assinatura do Send SMS Hook, com o formato emitido pelo Supabase |
| LAB_WHATSAPP_SEND_MODE | pilot para um único destinatário, live para o envio público, vazio para desativar |
| LAB_WHATSAPP_PILOT_RECIPIENT | Celular brasileiro de teste no formato internacional |
| LAB_WHATSAPP_SENDER | Número completo do LABGAME no formato internacional, terminado em 0718 |
| LAB_META_WHATSAPP_PHONE_ID | ID do número 0718 na Meta |
| LAB_META_WHATSAPP_ACCESS_TOKEN | Token de servidor da Meta com acesso ao remetente |
| LAB_META_WHATSAPP_TEMPLATE | Nome do modelo aprovado de autenticação em pt_BR |

A função consulta o número associado ao ID da Meta antes do envio e exige que seja o remetente autorizado. Para suspender o envio, limpe LAB_WHATSAPP_SEND_MODE e desative VITE_LAB_WHATSAPP_ACCESS no frontend. O fluxo por e-mail permanece disponível para contas anteriores.
