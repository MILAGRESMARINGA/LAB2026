import { readFileSync } from "node:fs";
import { validDailyBread } from "../supabase/functions/study-generate/daily-bread-schema.mjs";

const records = JSON.parse(readFileSync(new URL("./sql/seeds/daily-bread-editorial.json", import.meta.url), "utf8"));
for (const [bookId, filename] of [[1, "genesis-1-exposition.json"], [19, "psalm-1-exposition.json"], [43, "john-1-exposition.json"]]) {
  const supplement = JSON.parse(readFileSync(new URL(`./sql/seeds/${filename}`, import.meta.url), "utf8"));
  const original = records.find(row => row.book_id === bookId && row.chapter_number === 1);
  if (!original) throw Error(`Missing editorial record for ${bookId}:1`);
  original.study = { ...original.study, ...supplement };
}
const psalm119 = JSON.parse(readFileSync(new URL("./sql/seeds/psalm-119-study.json", import.meta.url), "utf8"));
if(psalm119.book_id!==19||psalm119.chapter_number!==119||records.some(row=>row.book_id===19&&row.chapter_number===119))throw Error("Conflicting Psalm 119 seed");
records.push(psalm119);
if (!records.length || !records.every(row => Number.isInteger(row.book_id) && row.book_id >= 1 && row.book_id <= 66 &&
  Number.isInteger(row.chapter_number) && row.chapter_number >= 1 && row.chapter_number <= 150 && validDailyBread(row.study, `${row.book_id}:${row.chapter_number}`))) {
  throw Error("Invalid editorial daily bread");
}
const tuples = records.map(row => `(${row.book_id},${row.chapter_number},$study$${JSON.stringify(row.study)}$study$::jsonb)`);
if(records.some(row=>JSON.stringify(row.study).includes("$study$")))throw Error("Invalid seed delimiter");
const values=tuples.join(",\n");
process.stdout.write(`DO $editorial$
BEGIN
 IF EXISTS (
  SELECT 1 FROM (VALUES ${values}) AS st(book_id,chapter_number,study)
  CROSS JOIN LATERAL jsonb_to_recordset(st.study->'connections') c(book_id int,chapter int,start int,"end" int)
  WHERE (SELECT count(*) FROM public.lab_bible_verses v
         WHERE v.edition='ONBV' AND v.chapter_id=c.book_id::text||':'||c.chapter::text
         AND v.verse_number BETWEEN c.start AND c."end") <> c."end"-c.start+1
 ) THEN RAISE EXCEPTION 'An editorial cross-reference does not exist in ONBV'; END IF;
 IF EXISTS (
  SELECT 1 FROM (VALUES ${values}) AS st(book_id,chapter_number,study)
  WHERE st.study ? 'exposition' AND
    (SELECT array_agg(v.verse_number::integer ORDER BY v.verse_number) FROM public.lab_bible_verses v
     WHERE v.edition='ONBV' AND v.chapter_id=st.book_id::text||':'||st.chapter_number::text)
    IS DISTINCT FROM ARRAY(
      SELECT (entry.value->>'verse')::integer FROM
       jsonb_array_elements(st.study->'exposition'->'comments') WITH ORDINALITY AS entry(value,position)
       ORDER BY entry.position
    )
 ) THEN RAISE EXCEPTION 'Editorial verse commentary does not match the chapter'; END IF;
 INSERT INTO public.chapter_daily_bread(book_id,chapter_number,study,schema_version,source_kind,generated_at)
 SELECT book_id,chapter_number,study,1,'editorial',now()
 FROM (VALUES ${values}) AS st(book_id,chapter_number,study)
 ON CONFLICT (book_id,chapter_number) DO UPDATE SET
  study=excluded.study,schema_version=excluded.schema_version,source_kind=excluded.source_kind,
  generated_at=excluded.generated_at,lease_token=NULL,lease_until=NULL
 -- A concurrent generator holding a live lease owns this empty row.
 WHERE (chapter_daily_bread.study IS NULL
   AND (chapter_daily_bread.lease_until IS NULL OR chapter_daily_bread.lease_until <= now()))
 OR (chapter_daily_bread.source_kind='editorial' AND NOT (chapter_daily_bread.study ? 'exposition')
   AND excluded.study ? 'exposition' AND chapter_daily_bread.lease_token IS NULL);
END
$editorial$;
`);
