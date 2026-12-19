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

## Publicar o acesso com CPF

A tela usa o mesmo campo para CPF, telefone com DDD e e-mail. O CPF é obrigatório e único. Quem já tinha conta entra com seu e-mail e senha e completa o cadastro com CPF e telefone na primeira entrada. O ID interno do Supabase, o progresso e os grupos dessa conta são reaproveitados.

Aplique a migração `20261219150500_lab_cpf_access` e publique a função `labgame-cpf-access` antes da interface. Confirme no Supabase Auth hospedado que a confirmação de e-mail está ativa e que **Email OTP expiration** está em **60 segundos**. Os modelos de confirmação de cadastro e recuperação precisam incluir `{{ .Token }}`. A configuração local usa os mesmos 60 segundos. Use o correio descartável para testar validade, reenvio e uso único.

Para abrir o login a partir de `localhost`, defina `LAB_CPF_ALLOW_LOCALHOST=true` no ambiente local da função.

## Leitor da Biblica® Open Nova Bíblia Viva 2007

Abra `/leitura` para navegar pelos 66 livros e `/sobre` para consultar a atribuição oficial. O catálogo acompanha o aplicativo e o leitor busca o JSON estático de cada livro sob demanda. A leitura padrão em português do Brasil usa esses arquivos sem chave de tradução ou conta Supabase. A King James Version, em inglês, é a única tradução alternativa e utiliza o acervo existente no Supabase.

Para converter novamente o ZIP oficial a partir de `lab-app`:

```sh
python3 scripts/import-onbv-usx.py /caminho/para/arquivo-oficial.zip
```

O script usa a ordem da publicação em `metadata.xml` e valida os capítulos e versículos na numeração local de `release/versification.vrs`. Os JSON mantêm a estrutura dos parágrafos e os textos da edição, distribuídos sob CC BY-SA 4.0.

Estudos e `study-generate` continuam usando o fluxo autenticado existente. A função prepara as referências e usa a Biblica® Open Nova Bíblia Viva 2007 pelo Supabase. A Nova Bíblia Viva também abastece a busca, a validação de tempo de leitura e as novas perguntas automáticas da Copa LAB.
