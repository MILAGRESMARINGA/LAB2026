# Open Nova Bíblia Viva no LABGAME

A Biblica publica a edição brasileira **Biblica® Open Nova Bíblia Viva™** de 2007 sob licença Creative Commons Atribuição-CompartilhaIgual. O aplicativo preserva o texto dos versículos, converte a estrutura de publicação para JSON e exibe a atribuição dentro da leitura, inclusive na jornada e na comparação. Qualquer revisão ou adaptação do texto deve ser identificada e redistribuída sob a mesma licença.

- [Registro da obra pelo titular e arquivos de origem](https://open.bible/bibles/biblica-open-nova-b%C3%ADblia-viva-2007)
- [Distribuição e atribuição completa no eBible.org](https://www.ebible.org/find/details.php?id=poronbv)
- [Licença Creative Commons BY-SA 4.0 Internacional](https://creativecommons.org/licenses/by-sa/4.0/)

## Homologação

1. Use um banco isolado com as migrações LABGAME e o corpus completo de Almeida 1911. A migração de catálogo registra ONBV como oculta.
2. Baixe o [pacote VPL disponibilizado com a licença](https://ebible.org/Scriptures/poronbv_vpl.zip). Use o instantâneo aprovado, SHA-256 `267d74180487f66746543c809727645b5fd8bef5e8ad3841b6a066a7f5f82024`. Se o arquivo mudar, preserve o instantâneo já revisado e aprove separadamente a nova versão antes de atualizar o hash.
3. Prepare a importação sem conexão de banco. O script valida o hash, a sequência dos versículos e a cobertura dos 1.189 capítulos.

   ```sh
   python3 lab-app/scripts/prepare-onbv-release.py poronbv_vpl.zip --output onbv-release.sql
   ```

4. Com as credenciais administrativas do ambiente descartável em sessão protegida, execute `psql -X -v ON_ERROR_STOP=1 -f onbv-release.sql`. A importação confirma a correspondência exata com o cânon de Almeida e publica os 31.105 versículos em uma única transação. Em caso de erro a edição permanece oculta.
5. No aplicativo conectado à homologação, abra Biblioteca → Gênesis 1 → Versão principal → Biblica® Open Nova Bíblia Viva™. Compare com Almeida 1911 e confira a atribuição na leitura. Na Jornada → Opções de leitura, confirme que a edição escolhida reaparece ao passar de capítulo. Confira também uma passagem de cada Testamento, Salmos 119 e Apocalipse 22. O leitor mantém sua seleção neste aparelho. A busca de versículos e os alinhamentos Strong mantêm as fontes já auditadas e podem ter grafia ou redação diferente da ONBV.
6. Depois da homologação, repita a importação na produção usando o mesmo arquivo e verifique as contagens. O deploy do frontend pode ocorrer antes, pois o catálogo oculta a edição até a transação de publicação.

A licença desta edição não é licença da NVI, NAA, NVT nem dos comentários, notas ou panoramas da Bíblia de Estudo Pentecostal. Para usar esses materiais, registre a autorização do titular e o escopo autorizado, incluindo exibição, armazenamento e, se aplicável, recuperação com IA ou treinamento.

## Importação pelo conector Supabase

Quando a sessão administrativa usa o conector Supabase, gere lotes em vez do arquivo psql:

```sh
python3 lab-app/scripts/prepare-onbv-release.py poronbv_vpl.zip --connector-dir onbv-batches
```

1. Aplique a migração do catálogo com a ferramenta de migração do Supabase no projeto selecionado.
2. Envie cada arquivo `load-*.sql` completo à operação de execução SQL. Cada lote confere a integridade do payload SHA-256 e aplica registros somente enquanto a edição estiver oculta. Lotes podem ser repetidos com o mesmo pacote e cada falha deve ser resolvida antes de continuar.
3. Consulte a quantidade de capítulos ONBV e confirme 1.189. Envie `publish.sql` uma vez. Ele confere números e ordem dos versículos e o hash do texto de todos os capítulos e só então publica 31.105 versículos na mesma transação.
4. Confirme que `lab_bible_edition_availability` marca ONBV como disponível e que a leitura pública e a atribuição estão visíveis no aplicativo. Se a transação falhar, a tradução permanece oculta e o catálogo pode receber novamente os lotes antes de nova tentativa.


## Transição dos estudos e da leitura

A importação confere os identificadores canônicos com os capítulos da King James
já presentes no banco. Aplique as migrações de ONBV para estudos e para o catálogo
com o corpus completo antes de publicar a Edge Function e o frontend atualizados.
A versão do cache gerado identifica a nova fonte. Estudos de curadoria e registros
históricos são preservados. A Almeida 1911 fica fora do catálogo público.
