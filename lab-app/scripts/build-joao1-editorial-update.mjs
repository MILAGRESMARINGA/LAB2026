import {readFileSync} from "node:fs";
import {DAILY_BREAD_VERSION,validChapterExposition,validDailyBread} from "../supabase/functions/study-generate/daily-bread-schema.mjs";

const {exposition}=JSON.parse(readFileSync(new URL("./sql/seeds/john-1-exposition.json",import.meta.url),"utf8"));
const base=JSON.parse(readFileSync(new URL("./sql/seeds/daily-bread-editorial.json",import.meta.url),"utf8"))
 .find(row=>row.book_id===43&&row.chapter_number===1)?.study;
const expected=Array.from({length:51},(_,i)=>i+1);
if(!validChapterExposition(exposition,"43:1",expected)||!validDailyBread({...base,exposition},"43:1"))
 throw Error("A exposição editorial de João 1 está incompleta.");
const encoded=JSON.stringify(exposition);
if(encoded.includes("$editorial_joao$"))throw Error("Delimitador SQL inválido");
// Update only the existing editorial study. Preserve other fields, schedules, access control and all other rows.
process.stdout.write(`WITH payload AS (
 SELECT $editorial_joao$${encoded}$editorial_joao$::jsonb AS exposition
), proof AS (
 SELECT (SELECT array_agg(verse_number::integer ORDER BY verse_number)
         FROM public.lab_bible_verses WHERE edition='ONBV' AND chapter_id='43:1')
        = (SELECT array_agg((v.value->>'verse')::integer ORDER BY v.ordinality)
           FROM payload p CROSS JOIN LATERAL jsonb_array_elements(p.exposition->'comments') WITH ORDINALITY v(value,ordinality))
        AS verse_order_valid
), changed AS (
 UPDATE public.chapter_daily_bread AS row
 SET study=jsonb_set(row.study,'{exposition}',p.exposition), generated_at=now()
 FROM payload p, proof
 WHERE row.book_id=43 AND row.chapter_number=1
   AND row.schema_version=${DAILY_BREAD_VERSION} AND row.source_kind='editorial'
   AND row.study IS NOT NULL AND NOT (row.study ? 'exposition')
   AND row.lease_token IS NULL AND proof.verse_order_valid
 RETURNING row.chapter_id, jsonb_array_length(row.study->'exposition'->'comments') AS verse_count
)
SELECT (SELECT verse_order_valid FROM proof) AS verse_order_valid,
       (SELECT count(*) FROM changed) AS rows_updated,
       (SELECT max(verse_count) FROM changed) AS verse_count;
`);
