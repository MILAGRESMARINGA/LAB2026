# LAB — Novo aplicativo

Aplicação isolada do CRMIMOBI, em construção na branch `lab-rebuild-2026`.

## Rodar localmente
```bash
cd lab-app
npm install
npm run dev
npm test
npm run build
```

A versão inicial implementa cânon, calendário anual completo e marcações apenas em memória. Autenticação, persistência, grupos e gamificação são etapas seguintes. Nenhuma migração de banco de dados foi aplicada.

## Leitor da API.Bible

Abra `/leitura` para navegar por livro e capítulo e `/sobre` para consultar o crédito. No ambiente de desenvolvimento, `npm run dev` atende as duas páginas e o endpoint local. Sem as duas variáveis no servidor, o leitor usa um único versículo fictício marcado como demonstração.

Para a edição autorizada, configure `API_BIBLE_KEY` e `BIBLE_ID` no ambiente do servidor ou em `.env.local` para desenvolvimento. Use a chave e o ID fornecidos pela sua conta da API.Bible. A chave deve permanecer sem o prefixo `VITE_`, que expõe valores ao navegador. O leitor usa uma requisição por capítulo, renderiza o conteúdo como texto e não grava o corpus. Quando um capítulo oficial é exibido, o navegador informa ao FUMS o token da leitura e identificadores aleatórios de dispositivo e sessão, sem usar dados da conta LABGAME.

O leitor fica separado das rotas de estudos. Antes de habilitar a Licença Expressa no aplicativo completo, verifique a exigência de ausência de recursos de IA. O repositório inclui a função legada `study-generate`, que chama um provedor de IA quando configurada.
