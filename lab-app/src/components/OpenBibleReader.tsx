import {DailyBread} from "./DailyBread";
import {AnimatedFlame} from "./AnimatedFlame";
import {useEffect, useRef, useState, type ReactNode} from "react";
import {BookOpen} from "lucide-react";
import edition from "../data/onbv.json";
import {readBibleChapter, type BibleChapter} from "../features/bible";
import {KING_JAMES_EDITION, KING_JAMES_TITLE, OPEN_BIBLE_TITLE, OPEN_PORTUGUESE_EDITION, type OpenBibleBlock} from "../features/open-bible";
import {useAppearance} from "./Appearance";
import "./api-bible-reader.css";

type BookState = {id: string; attempt: number; chapters?: OpenBibleBlock[][]; error?: string};

function Attribution() {
 const [before, label, after] = edition.license;
 return <footer>
  <p>{edition.notice.map((line, index) => <span key={line}>{index > 0 && <br/>}{line}</span>)}</p>
  <p lang="en">{before}<a href={edition.licenseUrl}>{label}</a>{after}</p>
  <p>Fonte da edição original <a href="https://open.bible">Open.Bible</a> e <a href="https://www.biblica.com">Biblica</a>.</p>
 </footer>;
}

function ReadingPage({about, children}: {about?: boolean; children: ReactNode}) {
 const appearance = useAppearance();
 return <main className="api-reading" data-theme={appearance.theme}>
  <div className="api-reading-layout">
   <header className="api-reading-nav">
    <a href="/">LABGAME</a>
    <nav aria-label="Leitor bíblico">
     {about ? <a href="/leitura">Leitura bíblica</a> : <a href="/sobre">Sobre</a>}
     {appearance.control}
    </nav>
   </header>
   {children}
   <Attribution/>
  </div>
 </main>;
}

export function OpenBibleAbout() {
 return <ReadingPage about>
  <article className="api-reading-card">
   <h1>Sobre o LABGAME</h1>
   <p>O LABGAME é um projeto de leitura bíblica gratuito, sem fins lucrativos.</p>
   <p>O leitor apresenta a Biblica® Open Nova Bíblia Viva 2007, distribuída sob a licença CC BY-SA 4.0.</p>
  </article>
 </ReadingPage>;
}

function ChapterText({blocks, reference}: {blocks: OpenBibleBlock[]; reference: string}) {
 const notes = blocks.flatMap(block => block.parts.flatMap(part => "note" in part ? [part.note] : []));
 return <section aria-label={reference}>
  <h2>{reference}</h2>
  <div className="api-reading-text" lang="pt-BR">
   {blocks.map(({style, parts}, index) => {
    const Tag = /^s\d*$/.test(style) ? "h3" : "p";
    return <Tag key={index} data-usx-style={style}>
     {parts.map((part, position) => {
      if ("verse" in part) return <sup key={position}>{part.verse}</sup>;
      if ("note" in part) return null;
      if (part.style === "it") return <em key={position}>{part.text}</em>;
      return <span key={position}>{part.text}</span>;
     })}
    </Tag>;
   })}
  </div>
  {notes.length > 0 && <details>
   <summary>Notas da tradução</summary>
   <ol>{notes.map((note, index) => <li key={index}>{note}</li>)}</ol>
  </details>}
 </section>;
}

function PublicReadingFlame() {
 const bar = useRef<HTMLDivElement>(null);
 const [progress, setProgress] = useState(0);
 useEffect(() => {
  const element = bar.current;
  const card = element?.closest("article");
  const anchor = element?.previousElementSibling;
  if (!element || !card || !anchor) return;
  const update = () => {
   const start = anchor.getBoundingClientRect().bottom;
   const length = card.getBoundingClientRect().bottom - start - window.innerHeight;
   if (length > 0) {
    const step = Math.floor(25 * Math.max(0, Math.min(1, -start / length))) / 25;
    setProgress(previous => Math.max(previous, step));
   }
  };
  window.addEventListener("scroll", update, {passive: true});
  return () => window.removeEventListener("scroll", update);
 }, []);
 return <div className="api-reading-flame-bar" ref={bar}><AnimatedFlame readingProgress={progress}/></div>;
}

export function OpenBibleReader() {
 const [translation, setTranslation] = useState(OPEN_PORTUGUESE_EDITION as string);
 const [book, setBook] = useState(edition.books[0]);
 const [chapter, setChapter] = useState(1);
 const [attempt, setAttempt] = useState(0);
 const [result, setResult] = useState<BookState>();
 const [english, setEnglish] = useState<{id: string; attempt: number; text?: BibleChapter; error?: string}>();
 const isKingJames = translation === KING_JAMES_EDITION;
 const chapterId = `${edition.books.indexOf(book) + 1}:${chapter}`;

 useEffect(() => {
  if (!isKingJames) return;
  let active = true;
  void readBibleChapter(chapterId, KING_JAMES_EDITION).then(
   text => { if (active) setEnglish({id: chapterId, attempt, text}); },
   () => { if (active) setEnglish({id: chapterId, attempt, error: "Não foi possível carregar a King James."}); },
  );
  return () => { active = false; };
 }, [isKingJames, chapterId, attempt]);

 useEffect(() => {
  if (isKingJames) return;
  const controller = new AbortController();
  const {signal} = controller;
  async function load() {
   try {
    const response = await fetch(`/bible/onbv/${book.id}.json`, {signal});
    if (!response.ok) throw new Error("Livro indisponível.");
    const chapters = await response.json();
    if (!Array.isArray(chapters) || chapters.length !== book.chapters) throw new Error("Livro inválido.");
    if (!signal.aborted) setResult({id: book.id, attempt, chapters});
   } catch {
    if (!signal.aborted) setResult({id: book.id, attempt, error: "Não foi possível carregar a leitura."});
   }
  }
  void load();
  return () => controller.abort();
 }, [book, attempt, isKingJames]);

 const current = result?.id === book.id && result.attempt === attempt ? result : undefined;
 const currentEnglish = english?.id === chapterId && english.attempt === attempt ? english : undefined;
 const status = isKingJames ? currentEnglish : current;
 const reference = `${book.name} ${chapter}`;

 return <ReadingPage>
  <article className="api-reading-card">
   <h1><BookOpen aria-hidden="true" size={24}/> Leitura bíblica</h1>
   <div className="api-reading-selects">
    <label>Tradução
     <select value={translation} onChange={event => setTranslation(event.target.value)}>
      <option value={OPEN_PORTUGUESE_EDITION}>{OPEN_BIBLE_TITLE} (português)</option>
      <option value={KING_JAMES_EDITION}>{KING_JAMES_TITLE}</option>
     </select>
    </label>
    <label>Livro
     <select value={book.id} onChange={event => {
      const next = edition.books.find(item => item.id === event.target.value);
      if (!next) return;
      setBook(next);
      setChapter(1);
     }}>
      {edition.books.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
     </select>
    </label>
    <label>Capítulo
     <select value={chapter} onChange={event => setChapter(Number(event.target.value))}>
      {Array.from({length: book.chapters}, (_, index) => index + 1).map(number =>
       <option key={number} value={number}>{book.name} {number}</option>)}
     </select>
    </label>
   </div>
   <DailyBread key={chapterId} chapterId={chapterId}/>
   <PublicReadingFlame key={`${translation}:${chapterId}`}/>
   {!status ? <p role="status">Carregando leitura…</p> : status.error ? <div>
    <p role="alert">{status.error}</p>
    <button type="button" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
   </div> : isKingJames ? <section aria-label={reference}>
    <h2>{reference}</h2>
    <div className="api-reading-text" lang="en-US">
     {currentEnglish?.text?.verses.map(verse => <p key={verse.number}><sup>{verse.number}</sup>{verse.text}</p>)}
    </div>
   </section> : current?.chapters && <ChapterText key={reference} blocks={current.chapters[chapter - 1]} reference={reference}/>}
  </article>
 </ReadingPage>;
}
