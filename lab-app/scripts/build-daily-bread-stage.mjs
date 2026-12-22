import {readFileSync} from "node:fs";
import {DAILY_BREAD_VERSION,validDailyBread,validChapterExposition} from "../supabase/functions/study-generate/daily-bread-schema.mjs";

const day=Number(process.argv[2]);
if(!Number.isInteger(day)||day<2||day>365)throw Error("Informe o número da etapa entre 2 e 365.");
const read=(path)=>JSON.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
const expected=read("../src/domain/historical-plan-2027.json")[day-1].flat();
const filename=`./sql/seeds/daily-bread-stage-${String(day).padStart(3,"0")}.json`;
const records=read(filename);
const bookCodes=read("../src/data/onbv.json").books.map(book=>book.id);
const canon=new Map();
function verseNumbers(book,chapter){
 const code=bookCodes[book-1];
 if(!code)return [];
 if(!canon.has(code))canon.set(code,read(`../public/bible/onbv/${code}.json`));
 const parts=canon.get(code)[chapter-1];
 return Array.isArray(parts)?Array.from(new Set(parts.flatMap(p=>p.parts??[]).map(p=>p.verse).filter(Number.isInteger))):[];
}
const ids=records.map(row=>`${row.book_id}:${row.chapter_number}`);
if(JSON.stringify(ids)!==JSON.stringify(expected)||!records.every(({study,book_id,chapter_number},idx)=>
 validDailyBread(study,ids[idx])&&study.exposition&&
 validChapterExposition(study.exposition,ids[idx],verseNumbers(book_id,chapter_number))&&
 study.connections.every(({book_id,chapter,start,end})=>{
  const verses=verseNumbers(book_id,chapter);
  return Array.from({length:end-start+1},(_,i)=>start+i).every(verse=>verses.includes(verse));
 })))
 throw Error("O lote não corresponde aos capítulos da etapa ou a exposição está incompleta.");
const data=JSON.stringify(records);
if(data.includes("$editorial_data$")||data.includes("$editorial_stage$"))throw Error("Delimitador SQL inválido.");

// One atomic statement. Only completes an editorial base identical to the versioned source, or inserts a new row.
process.stdout.write(`DO $editorial_stage$
DECLARE
 payload jsonb := $editorial_data$${data}$editorial_data$::jsonb;
BEGIN
 IF EXISTS (
  SELECT 1 FROM jsonb_to_recordset(payload) AS u(book_id int,chapter_number int,study jsonb)
  WHERE (SELECT array_agg(v.verse_number::int ORDER BY v.verse_number)
           FROM public.lab_bible_verses v WHERE v.edition='ONBV' AND v.chapter_id=u.book_id::text||':'||u.chapter_number::text)
    IS DISTINCT FROM (SELECT array_agg((c.value->>'verse')::int ORDER BY c.ordinality)
          FROM jsonb_array_elements(u.study->'exposition'->'comments') WITH ORDINALITY c(value,ordinality))
 ) OR EXISTS (
  SELECT 1 FROM jsonb_to_recordset(payload) AS u(book_id int,chapter_number int,study jsonb)
  CROSS JOIN LATERAL jsonb_to_recordset(u.study->'connections') c(book_id int,chapter int,start int,"end" int)
  WHERE (SELECT count(*) FROM public.lab_bible_verses v WHERE v.edition='ONBV'
          AND v.chapter_id=c.book_id::text||':'||c.chapter::text AND v.verse_number BETWEEN c.start AND c."end")
        <> c."end"-c.start+1
 ) THEN RAISE EXCEPTION 'Capítulos ou referências fora da ONBV: lote não publicado'; END IF;
 INSERT INTO public.chapter_daily_bread AS current_study(book_id,chapter_number,study,source_kind,schema_version,generated_at)
 SELECT u.book_id,u.chapter_number,u.study,'editorial',${DAILY_BREAD_VERSION},now()
 FROM jsonb_to_recordset(payload) AS u(book_id int,chapter_number int,study jsonb)
 ON CONFLICT (book_id,chapter_number) DO UPDATE
 SET study=jsonb_set(current_study.study,'{exposition}',excluded.study->'exposition'), generated_at=now()
 WHERE current_study.source_kind='editorial' AND current_study.schema_version=excluded.schema_version
   AND current_study.lease_token IS NULL AND current_study.study IS NOT NULL
   AND NOT (current_study.study ? 'exposition')
   AND current_study.study = (excluded.study - 'exposition');
 IF EXISTS (
  SELECT 1 FROM jsonb_to_recordset(payload) AS u(book_id int,chapter_number int,study jsonb)
  LEFT JOIN public.chapter_daily_bread b USING (book_id,chapter_number)
  WHERE b.study IS DISTINCT FROM u.study OR b.source_kind IS DISTINCT FROM 'editorial'
 ) THEN RAISE EXCEPTION 'Conflito com conteúdo já existente: lote não publicado'; END IF;
END;
$editorial_stage$;
`);
