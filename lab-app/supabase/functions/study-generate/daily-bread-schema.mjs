export const DAILY_BREAD_VERSION = 1;
export const DAILY_BREAD_SOURCES = Object.freeze({
  "net-gn1": Object.freeze({
    title: "NET Bible, notas de tradução e estudo em Gênesis 1:1–4",
    authors: "Equipe de tradução e notas da NET Bible",
    url: "https://classic.net.bible.org/bible.php?book=Gen&chapter=1",
  }),
  "augustine-city-xi-6": Object.freeze({
    title: "A Cidade de Deus, livro XI, capítulo 6",
    authors: "Agostinho de Hipona",
    url: "https://www.newadvent.org/fathers/120111.htm",
  }),
  "ivp-at": Object.freeze({
    title: "The IVP Bible Background Commentary: Old Testament",
    authors: "John H. Walton, Victor H. Matthews e Mark W. Chavalas",
    url: "https://ivpress.com/the-ivp-bible-background-commentary-old-testament-2000",
  }),
  "ivp-nt": Object.freeze({
    title: "The IVP Bible Background Commentary: New Testament",
    authors: "Craig S. Keener",
    url: "https://ivpress.com/the-ivp-bible-background-commentary-new-testament-ebook",
  }),
});
const str = { type: "string" };
const int = { type: "integer" };
const array = (items) => ({ type: "array", items });
const object = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export const DAILY_BREAD_SCHEMA = object({
  literary_context: object({ author: str, audience: str, genre: str, setting: str }),
  exegesis: object({ structure: str, terms: array(object({ term: str, explanation: str })) }),
  theology: str,
  connections: array(object({ book_id: int, chapter: int, start: int, end: int, explanation: str })),
  historical_sources: array(object({ source_id: { type: "string", enum: Object.keys(DAILY_BREAD_SOURCES) }, insight: str })),
  reflection: str, tension: str, learning: str, applications: array(str), prayer: str,
});

export const EXPOSITION_VERSION = "chapter-guide-1.1.0";
const expositionSections = {
  thesis: str, summary: str, reading_method: str,
  movements: array(object({ title: str, start: int, end: int, explanation: str })),
  observations: array(object({ verse: int, insight: str })),
  biblical_theology: str,
  doctrines: array(object({ title: str, verse: int, teaching: str, limit: str })),
  interpretive_care: str,
  questions: array(str),
  exercise: str,
};
export const DAILY_BREAD_EXPOSITION_SCHEMA = object({
  ...DAILY_BREAD_SCHEMA.properties,
  exposition: object(expositionSections),
});
export const VERSE_COMMENTS_SCHEMA = object({
  comments: array(object({ verse: int, observation: str, interpretation: str, limit: str })),
});
const expositionKeys = [...Object.keys(expositionSections), "version", "chapter_id", "edition", "comments"];

export function orderedVerseComments(comments, expected) {
  return bounded(comments, 1, 200) && comments.length === expected.length &&
    comments.every((item, index) => shape(item, ["verse", "observation", "interpretation", "limit"]) &&
      Number.isInteger(item.verse) && item.verse > 0 && item.verse === expected[index] &&
      (index === 0 || item.verse > comments[index - 1].verse) &&
      textOK(item.observation, 24) && textOK(item.interpretation, 45) && textOK(item.limit, 15)) &&
    new Set(comments.map(item => item.interpretation.trim().toLowerCase())).size === expected.length;
}

export function validChapterExposition(exposition, chapterId, expected) {
  if (!shape(exposition, expositionKeys) || exposition.version !== EXPOSITION_VERSION ||
      exposition.edition !== "ONBV" || !/^([1-9]|[1-5][0-9]|6[0-6]):[1-9][0-9]{0,2}$/.test(exposition.chapter_id) ||
      (chapterId && exposition.chapter_id !== chapterId) || !Array.isArray(exposition.comments)) return false;
  const verses = expected ?? exposition.comments.map(item => item?.verse);
  if (!orderedVerseComments(exposition.comments, verses)) return false;
  let covered = 0;
  const completeMovements = bounded(exposition.movements, 1, 40) && exposition.movements.every(movement => {
    if (!shape(movement, ["title", "start", "end", "explanation"]) ||
        !textOK(movement.title, 4) || !textOK(movement.explanation, 55) ||
        movement.start !== verses[covered] || !Number.isInteger(movement.end)) return false;
    const end = verses.indexOf(movement.end, covered);
    if (end < covered) return false;
    covered = end + 1;
    return true;
  }) && covered === verses.length;
  return completeMovements &&
    textOK(exposition.thesis, 35) && textOK(exposition.summary, 200) &&
    textOK(exposition.reading_method, 85) && textOK(exposition.biblical_theology, 105) &&
    textOK(exposition.interpretive_care, 80) && textOK(exposition.exercise, 65) &&
    bounded(exposition.observations, 3, 5) && exposition.observations.every(item =>
      shape(item, ["verse", "insight"]) && verses.includes(item.verse) && textOK(item.insight, 35)) &&
    bounded(exposition.doctrines, 1, 5) && exposition.doctrines.every(item =>
      shape(item, ["title", "verse", "teaching", "limit"]) && verses.includes(item.verse) &&
      textOK(item.title, 3) && textOK(item.teaching, 65) && textOK(item.limit, 40)) &&
    bounded(exposition.questions, 3, 3) && exposition.questions.every(question => textOK(question, 24)) &&
    new Set(exposition.questions).size === 3;
}

const placeholder = /^(?:n\s*\/\s*a|[-–—.]+|não se aplica|sem informação|a definir|não informado|sem dados)[.!]?$/iu;
function textOK(value, minimum = 16) {
  return typeof value === "string" && value.trim().length >= minimum && value.length <= 3500 && !placeholder.test(value.trim());
}
function shape(value, keys) {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
function bounded(value, min, max) {
  return Array.isArray(value) && value.length >= min && value.length <= max;
}

export function validDailyBread(value, chapterId) {
  const expanded = value && Object.hasOwn(value, "exposition");
  if (!shape(value, expanded ? DAILY_BREAD_EXPOSITION_SCHEMA.required : DAILY_BREAD_SCHEMA.required) ||
      (expanded && !validChapterExposition(value.exposition, chapterId))) return false;
  const { literary_context: context, exegesis, connections, historical_sources: sources } = value;
  if (!shape(context, ["author", "audience", "genre", "setting"]) || !textOK(context.genre, 4) ||
      !["author", "audience", "setting"].every(key => textOK(context[key]))) return false;
  if (!shape(exegesis, ["structure", "terms"]) || !textOK(exegesis.structure, 30) ||
      !bounded(exegesis.terms, 2, 5) || !exegesis.terms.every(term =>
        shape(term, ["term", "explanation"]) && textOK(term.term, 2) && textOK(term.explanation))) return false;
  if (!bounded(connections, 2, 4) || !connections.every(ref => shape(ref, ["book_id", "chapter", "start", "end", "explanation"]) &&
      [ref.book_id, ref.chapter, ref.start, ref.end].every(Number.isInteger) &&
      ref.book_id >= 1 && ref.book_id <= 66 && ref.chapter >= 1 && ref.chapter <= 150 &&
      ref.start >= 1 && ref.end <= 176 && ref.end >= ref.start && ref.end - ref.start <= 7 && textOK(ref.explanation))) return false;
  if (!connections.some(ref => ref.book_id <= 39) || !connections.some(ref => ref.book_id > 39) ||
      new Set(connections.map(ref => `${ref.book_id}:${ref.chapter}:${ref.start}:${ref.end}`)).size !== connections.length) return false;
  if (!bounded(sources, 1, 4) || !sources.every(source => shape(source, ["source_id", "insight"]) &&
      typeof source.source_id === "string" && Object.hasOwn(DAILY_BREAD_SOURCES, source.source_id) && textOK(source.insight, 24))) return false;
  return ["theology", "reflection", "tension", "learning", "prayer"].every(key => textOK(value[key], 24)) &&
    bounded(value.applications, 1, 3) && value.applications.every(item => textOK(item));
}
