import type {ApiBibleBook, ApiBibleChapter, ApiBibleChapterLink} from "../src/domain/api-bible";

const BASE_URL = "https://api.scripture.api.bible/v1/";
const BOOK_ID = /^[A-Z0-9]{3}$/;
const CHAPTER_ID = /^[A-Z0-9]{3}\.(?:[0-9]{1,3}|intro)$/i;
const BIBLE_ID = /^[A-Za-z0-9-]{1,80}$/;
const demoBook: ApiBibleBook = {id: "DEM", name: "Livro de demonstração"};
const demoChapterLink: ApiBibleChapterLink = {id: "DEM.1", number: "1", reference: "Demonstração 1"};
const demoChapter: ApiBibleChapter = {
 id: demoChapterLink.id,
 reference: demoChapterLink.reference,
 content: "1 Ao amanhecer, Lia abriu a janela e viu a luz tocar o jardim.",
};

export function createBibleHandler(
 env: {API_BIBLE_KEY?: string; BIBLE_ID?: string},
 fetchBible: typeof fetch = fetch,
) {
 return async (request: Request): Promise<Response> => {
  const headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"};
  const respond = (body: object, status = 200) => Response.json(body, {status, headers});
  if (request.method !== "GET") {
   return Response.json({error: "Método indisponível."}, {status: 405, headers: {...headers, Allow: "GET"}});
  }
  const params = new URL(request.url).searchParams;
  const operation = params.get("op");
  const id = params.get("id") ?? "";
  let path: string;
  if (operation === "books" && !id) path = "books";
  else if (operation === "chapters" && BOOK_ID.test(id)) path = `books/${id}/chapters`;
  else if (operation === "chapter" && CHAPTER_ID.test(id)) path = `chapters/${id}?content-type=text`;
  else return respond({error: "Referência bíblica inválida."}, 400);

  const key = env.API_BIBLE_KEY?.trim();
  const bibleId = env.BIBLE_ID?.trim();
  if (!key && !bibleId) {
   if (operation === "books") return respond({data: [demoBook], demo: true});
   if (operation === "chapters" && id === demoBook.id) return respond({data: [demoChapterLink], demo: true});
   if (operation === "chapter" && id === demoChapter.id) return respond({data: demoChapter, demo: true});
   return respond({error: "Referência de demonstração indisponível."}, 404);
  }
  if (!key || !bibleId || !BIBLE_ID.test(bibleId)) {
   return respond({error: "A conexão com a edição bíblica ainda precisa ser configurada."}, 503);
  }

  try {
   const response = await fetchBible(new URL(`bibles/${bibleId}/${path}`, BASE_URL), {
    headers: {"api-key": key, Accept: "application/json"},
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.any([request.signal, AbortSignal.timeout(8000)]),
   });
   if (response.status === 404) return respond({error: "Referência indisponível nesta edição."}, 404);
   if (response.status === 429) return respond({error: "Limite temporário de leituras. Tente novamente mais tarde."}, 429);
   if (!response.ok) throw new Error("API.Bible upstream failure");

   const {data, meta} = await response.json();
   if (operation === "chapter") {
    if (data?.id !== id || typeof data.reference !== "string" || typeof data.content !== "string") {
     throw new Error("Invalid API.Bible chapter");
    }
    const chapter: ApiBibleChapter = {id: data.id, reference: data.reference, content: data.content};
    if (typeof data.copyright === "string") chapter.copyright = data.copyright;
    if (typeof meta?.fumsToken !== "string" || !meta.fumsToken) throw new Error("Missing API.Bible tracking token");
    chapter.fumsToken = meta.fumsToken;
    return respond({data: chapter, demo: false});
   }

   if (!Array.isArray(data)) throw new Error("Invalid API.Bible catalog");
   const options = operation === "books"
    ? data.map(({id, name}): ApiBibleBook => ({id, name}))
    : data.map(({id, number, reference}): ApiBibleChapterLink => ({id, number, reference}));
   return respond({data: options, demo: false});
  } catch {
   return respond({error: "A API.Bible está indisponível. Tente novamente em instantes."}, 502);
  }
 };
}
