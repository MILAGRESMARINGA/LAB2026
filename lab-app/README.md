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

## Leitor da Biblica® Open Nova Bíblia Viva 2007

Abra `/leitura` para navegar pelos 66 livros e `/sobre` para consultar a atribuição oficial. O catálogo acompanha o aplicativo e o leitor busca o JSON estático de cada livro sob demanda. A leitura padrão em português do Brasil usa esses arquivos sem chave de tradução ou conta Supabase. A King James Version, em inglês, é a única tradução alternativa e utiliza o acervo existente no Supabase.

Para converter novamente o ZIP oficial a partir de `lab-app`:

```sh
python3 scripts/import-onbv-usx.py /caminho/para/arquivo-oficial.zip
```

O script usa a ordem da publicação em `metadata.xml` e valida os capítulos e versículos na numeração local de `release/versification.vrs`. Os JSON mantêm a estrutura dos parágrafos e os textos da edição, distribuídos sob CC BY-SA 4.0.

Estudos e `study-generate` continuam usando o fluxo autenticado existente. A função prepara as referências e usa a Biblica® Open Nova Bíblia Viva 2007 pelo Supabase. A Nova Bíblia Viva também abastece a busca, a validação de tempo de leitura e as novas perguntas automáticas da Copa LAB.
