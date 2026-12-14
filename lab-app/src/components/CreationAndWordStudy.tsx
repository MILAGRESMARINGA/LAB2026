const review = [
  {
    question: "O que se repete em Gênesis 1:3, 6 e 9?",
    answer: "Deus fala, e a criação responde à sua ordem. A repetição destaca quem age no relato.",
    reference: "Gênesis 1:3–9",
  },
  {
    question: "Segundo João, a Palavra já existia quando o mundo começou?",
    answer: "Sim. No princípio, a Palavra já existia. Tudo o que veio a existir foi feito por meio dela.",
    reference: "João 1:1–3",
  },
  {
    question: "O que João quer dizer quando afirma que a Palavra se fez carne?",
    answer: "O Filho de Deus assumiu de verdade a nossa humanidade e viveu entre nós. Em Jesus, conhecemos o Pai.",
    reference: "João 1:14–18",
  },
  {
    question: "Como João descreve quem recebeu Jesus?",
    answer: "João diz que os que creem nele recebem o direito de se tornarem filhos de Deus. Essa nova vida vem de Deus.",
    reference: "João 1:11–13",
  },
];

export function CreationAndWordStudy() {
  return (
    <>
      <section aria-labelledby="creation-study-genesis">
        <h3 id="creation-study-genesis">Gênesis · Deus fala e o mundo ganha forma</h3>
        <p>
          Leia Gênesis 1:1–5, 26–31. A Bíblia começa com Deus criando os céus e a terra.
          O Espírito de Deus paira sobre as águas. Quando Deus fala, surge a luz. Ao longo
          do capítulo, Deus dá forma ao mundo, enche-o de vida e vê que sua criação é boa.
        </p>
        <p>
          Homens e mulheres são criados à imagem de Deus e recebem a responsabilidade de
          governar sobre os seres vivos. Nossa dignidade vem de Deus, e cuidar do que ele
          criou faz parte da responsabilidade que recebemos.
        </p>
      </section>

      <section aria-labelledby="creation-study-john">
        <h3 id="creation-study-john">João · A Palavra já estava no princípio</h3>
        <p>
          Leia João 1:1–5, 9–18. João abre seu Evangelho apresentando a Palavra, também
          chamada de Verbo em algumas traduções. Ela já existia no princípio, estava com
          Deus e era Deus. Tudo veio a existir por meio dela. Em seu prólogo, João nos leva
          a reconhecer essa Palavra em Jesus Cristo.
        </p>
        <p>
          A Palavra se fez carne e viveu entre nós. Jesus assumiu nossa humanidade de
          verdade e nos deu a conhecer o Pai. O mundo feito por meio dele não o reconheceu,
          e os seus o rejeitaram. Aos que o receberam e creram em seu nome, Deus deu o
          direito de se tornarem seus filhos. Essa nova vida vem de Deus.
        </p>
      </section>

      <section className="study-connection-rule" aria-labelledby="creation-study-connection">
        <h3 id="creation-study-connection">O que conecta as duas leituras?</h3>
        <p>
          Repare em três pistas: o princípio, a criação e a luz. Gênesis começa com Deus
          criando e chamando a luz à existência. João retoma a abertura de Gênesis, afirma
          que tudo foi criado por meio da Palavra e apresenta a vida que está nela como luz
          para as pessoas. Em Gênesis, a luz ilumina o mundo criado. Em João, a imagem da luz
          nos ajuda a entender como Jesus revela Deus ao mundo.
        </p>
        <p>
          <strong>Guarde esta ideia.</strong> Aquele por meio de quem tudo foi criado veio
          habitar conosco e nos deu a conhecer o Pai.
        </p>
      </section>

      <section aria-labelledby="creation-study-practice">
        <h3 id="creation-study-practice">Um passo para hoje</h3>
        <p>
          Escolha uma pessoa com quem você vai conviver hoje. Que gesto mostraria que
          você reconhece a dignidade dela? Pode ser ouvir com atenção, pedir perdão ou
          oferecer ajuda. À noite, volte a João 1:14 e reflita sobre o que muda quando
          você lembra que Jesus veio viver entre nós.
        </p>
        <p>
          <strong>Se quiser orar:</strong> Senhor Jesus, ajuda-me a conhecer o Pai e a
          tratar as pessoas com o cuidado que aprendo contigo. Amém.
        </p>
      </section>

      <section aria-labelledby="creation-study-review">
        <h3 id="creation-study-review">Lembra do que leu?</h3>
        <p>Pense na sua resposta antes de conferir.</p>
        {review.map(({ question, answer, reference }) => (
          <details key={question} className="study-connection-rule">
            <summary>{question}</summary>
            <p>{answer} <small>({reference})</small></p>
          </details>
        ))}
      </section>

      <details aria-label="Fontes do estudo">
        <summary>Fontes para aprofundar</summary>
        <ul>
          <li>
            Donald C. Stamps (ed. geral).{" "}
            <a href="https://files.tyndale.com/thpdata/firstchapters/978-1-61970-148-9.pdf#page=16">
              Fire Bible (ESV), notas de Gênesis 1 e artigo “Creation”
            </a>. Amostra editorial, 2014, p. 4–8.
          </li>
          <li>
            Justin Michael Reed.{" "}
            <a href="https://www.workingpreacher.org/commentaries/narrative-lectionary/creation-by-the-word/commentary-on-genesis-11-24a-8">
              Comentário sobre Gênesis 1:1–2:4a
            </a>. Working Preacher, Luther Seminary.
          </li>
          <li>
            Sarah Henrich.{" "}
            <a href="https://www.workingpreacher.org/commentaries/narrative-lectionary/word-made-flesh-2/commentary-on-john-11-18-4">
              Comentário sobre João 1:1–18
            </a>. Working Preacher, Luther Seminary.
          </li>
          <li>
            John Wesley.{" "}
            <a href="https://www.ccel.org/ccel/wesley/notes.i.v.ii.html?scrBook=John&scrCh=1&scrV=0">
              Notas sobre João 1
            </a>. Christian Classics Ethereal Library.
          </li>
        </ul>
      </details>
    </>
  );
}
