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

O login por CPF usa a senha da mesma conta Supabase. Quem já tem conta pode entrar pelo e-mail e vincular o CPF em **Perfil → CPF de acesso**. Contas antigas preservam o ID, a Jornada e os grupos.

Valide em homologação a confirmação de e-mail obrigatória no Supabase Auth. Aplique as migrações `20261218201402_lab_cpf_access` e `20261219000700_enforce_unique_cpf_registration` e publique a função `labgame-cpf-access`. Libere a interface no mesmo ciclo. A função exige sessão verificada para consultar ou vincular um CPF. O campo de identificação fica na estrutura privada do banco.

Antes de liberar, teste o vínculo de uma conta existente, o cadastro com código de e-mail e a recusa ao reutilizar um CPF em outro cadastro. Use o banco e o correio descartáveis para os testes. A primeira migração cria as tabelas e a segunda bloqueia o cadastro duplicado no momento da criação do usuário.

Para abrir o login a partir de `localhost`, defina `LAB_CPF_ALLOW_LOCALHOST=true` no ambiente local da função.

## Leitor da Biblica® Open Nova Bíblia Viva 2007

Abra `/leitura` para navegar pelos 66 livros e `/sobre` para consultar a atribuição oficial. O catálogo acompanha o aplicativo e o leitor busca o JSON estático de cada livro sob demanda. A leitura padrão em português do Brasil usa esses arquivos sem chave de tradução ou conta Supabase. A King James Version, em inglês, é a única tradução alternativa e utiliza o acervo existente no Supabase.

Para converter novamente o ZIP oficial a partir de `lab-app`:

```sh
python3 scripts/import-onbv-usx.py /caminho/para/arquivo-oficial.zip
```

O script usa a ordem da publicação em `metadata.xml` e valida os capítulos e versículos na numeração local de `release/versification.vrs`. Os JSON mantêm a estrutura dos parágrafos e os textos da edição, distribuídos sob CC BY-SA 4.0.

Estudos e `study-generate` continuam usando o fluxo autenticado existente. A função prepara as referências e usa a Biblica® Open Nova Bíblia Viva 2007 pelo Supabase. A Nova Bíblia Viva também abastece a busca, a validação de tempo de leitura e as novas perguntas automáticas da Copa LAB.
