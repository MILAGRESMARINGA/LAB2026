import {useEffect, useRef, useState, type ReactNode} from "react";
import {BookOpen} from "lucide-react";
import {BIBLE_COPYRIGHT, type ApiBibleResult} from "../domain/api-bible";
import {listApiBibleBooks, listApiBibleChapters, readApiBibleChapter, reportApiBibleView} from "../features/api-bible";
import {useAppearance} from "./Appearance";
import "./api-bible-reader.css";

type LoadState<T> = {data?: ApiBibleResult<T>; error?: string};

function useBibleResource<T>(
 load: (id: string, signal: AbortSignal) => Promise<ApiBibleResult<T>>,
 id: string,
 attempt: number,
) {
 const [state, setState] = useState<{id: string; attempt: number} & LoadState<T>>();
 useEffect(() => {
  if (!id) return;
  const controller = new AbortController();
  void load(id, controller.signal).then(
   data => { if (!controller.signal.aborted) setState({id, attempt, data}); },
   error => {
    if (!controller.signal.aborted) {
     setState({id, attempt, error: error instanceof Error && error.message
      ? error.message : "Não foi possível carregar a leitura."});
    }
   },
  );
  return () => controller.abort();
 }, [load, id, attempt]);
 return state?.id === id && state.attempt === attempt ? state : undefined;
}

const loadBooks = (_: string, signal: AbortSignal) => listApiBibleBooks(signal);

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
   <footer>{BIBLE_COPYRIGHT}</footer>
  </div>
 </main>;
}

export function ApiBibleAbout() {
 return <ReadingPage about>
  <article className="api-reading-card">
   <h1>Sobre o LABGAME</h1>
   <p>O LABGAME é um projeto de leitura bíblica gratuito, sem fins lucrativos.</p>
   <p>Este leitor apresenta os capítulos em tempo real, conforme disponibilizados pela API.Bible.</p>
  </article>
 </ReadingPage>;
}

export function ApiBibleReader() {
 const [selectedBook, setSelectedBook] = useState("");
 const [selectedChapter, setSelectedChapter] = useState("");
 const [attempt, setAttempt] = useState(0);
 const books = useBibleResource(loadBooks, "books", attempt);
 const bookList = books?.data?.data ?? [];
 const bookId = bookList.some(book => book.id === selectedBook) ? selectedBook : (bookList[0]?.id ?? "");
 const chapters = useBibleResource(listApiBibleChapters, bookId, attempt);
 const chapterList = chapters?.data?.data ?? [];
 const chapterId = chapterList.some(chapter => chapter.id === selectedChapter)
  ? selectedChapter : (chapterList[0]?.id ?? "");
 const chapter = useBibleResource(readApiBibleChapter, chapterId, attempt);
 const error = books?.error ?? chapters?.error ?? chapter?.error;
 const loading = !books || (bookId && !chapters) || (chapterId && !chapter);
 const text = chapter?.data?.data;
 const reportedView = useRef<string>();
 useEffect(() => {
  const token = text?.fumsToken;
  if (token && reportedView.current !== token) {
   reportedView.current = token;
   reportApiBibleView(token);
  }
 }, [text?.fumsToken]);

 return <ReadingPage>
  <article className="api-reading-card">
   <h1><BookOpen aria-hidden="true" size={24}/> Leitura bíblica</h1>
   {books?.data?.demo && <p className="api-reading-status">Demonstração · um versículo fictício.</p>}
   <div className="api-reading-selects">
    <label>Livro
     <select value={bookId} disabled={!bookList.length} onChange={event => {
      setSelectedBook(event.target.value);
      setSelectedChapter("");
     }}>
      {!bookList.length && <option value="">Selecione um livro</option>}
      {bookList.map(book => <option key={book.id} value={book.id}>{book.name}</option>)}
     </select>
    </label>
    <label>Capítulo
     <select value={chapterId} disabled={!chapterList.length} onChange={event => setSelectedChapter(event.target.value)}>
      {!chapterList.length && <option value="">Selecione um capítulo</option>}
      {chapterList.map(item => <option key={item.id} value={item.id}>{item.reference}</option>)}
     </select>
    </label>
   </div>
   {error ? <div>
    <p role="alert">{error}</p>
    <button type="button" onClick={() => setAttempt(value => value + 1)}>Tentar novamente</button>
   </div> : loading ? <p role="status">Carregando leitura…</p> : text ? <section aria-label={text.reference}>
    <h2>{text.reference}</h2>
    <div className="api-reading-text" lang="pt-BR">{text.content}</div>
    {text.copyright && text.copyright !== BIBLE_COPYRIGHT && <p className="api-reading-status">{text.copyright}</p>}
   </section> : <p role="status">Nenhum capítulo disponível.</p>}
  </article>
 </ReadingPage>;
}
