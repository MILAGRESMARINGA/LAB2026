import { readFileSync } from "node:fs";
import { validDailyBread } from "../supabase/functions/study-generate/daily-bread-schema.mjs";

const records = JSON.parse(readFileSync(new URL("./sql/seeds/daily-bread-editorial.json", import.meta.url), "utf8"));
if (!records.length || !records.every(row => Number.isInteger(row.book_id) && row.book_id >= 1 && row.book_id <= 66 &&
  Number.isInteger(row.chapter_number) && row.chapter_number >= 1 && row.chapter_number <= 150 && validDailyBread(row.study))) {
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
 INSERT INTO public.chapter_daily_bread(book_id,chapter_number,study,schema_version,source_kind,generated_at)
 SELECT book_id,chapter_number,study,1,'editorial',now()
 FROM (VALUES ${values}) AS st(book_id,chapter_number,study)
 ON CONFLICT (book_id,chapter_number) DO UPDATE SET
  study=excluded.study,schema_version=excluded.schema_version,source_kind=excluded.source_kind,
  generated_at=excluded.generated_at,lease_token=NULL,lease_until=NULL
 WHERE chapter_daily_bread.study IS NULL;
END
$editorial$;
`);
