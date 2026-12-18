-- Retire the old public edition after ONBV is published. Keep source rows
-- and historical quiz snapshots available for rollback and historical records.

CREATE OR REPLACE FUNCTION public.lab_bible_search(p_query text,p_limit integer DEFAULT 40)
RETURNS TABLE (
 book_name text,chapter_id text,chapter_number smallint,
 verse_number smallint,verse_text text
)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path=''
AS $fn$
 SELECT ch.book_name,v.chapter_id,ch.chapter_number,v.verse_number,v.verse_text
 FROM public.lab_bible_verses v
 JOIN public.lab_bible_chapters ch
   ON ch.edition=v.edition AND ch.chapter_id=v.chapter_id
 WHERE v.edition='ONBV'
 AND length(btrim(coalesce(p_query,''))) BETWEEN 2 AND 100
 AND to_tsvector('portuguese',v.verse_text) @@
     websearch_to_tsquery('portuguese',left(btrim(p_query),100))
 ORDER BY ts_rank(
   to_tsvector('portuguese',v.verse_text),
   websearch_to_tsquery('portuguese',left(btrim(p_query),100))
 ) DESC,
 split_part(v.chapter_id,':',1)::integer,v.verse_number
 LIMIT LEAST(GREATEST(coalesce(p_limit,40),1),50);
$fn$;

CREATE OR REPLACE FUNCTION lab_cup.make_question(a uuid,b uuid,used_refs text[]) returns jsonb
language plpgsql volatile set search_path='' as $$
declare
 chapters text[]; item record; passage record; token text; choices text[]; words text[];
 books constant text[]:=array['Gênesis','Êxodo','Levítico','Números','Deuteronômio','Josué','Juízes','Rute','1 Samuel','2 Samuel','1 Reis','2 Reis','1 Crônicas','2 Crônicas','Esdras','Neemias','Ester','Jó','Salmos','Provérbios','Eclesiastes','Cântico dos Cânticos','Isaías','Jeremias','Lamentações','Ezequiel','Daniel','Oseias','Joel','Amós','Obadias','Jonas','Miqueias','Naum','Habacuque','Sofonias','Ageu','Zacarias','Malaquias','Mateus','Marcos','Lucas','João','Atos','Romanos','1 Coríntios','2 Coríntios','Gálatas','Efésios','Filipenses','Colossenses','1 Tessalonicenses','2 Tessalonicenses','1 Timóteo','2 Timóteo','Tito','Filemom','Hebreus','Tiago','1 Pedro','2 Pedro','1 João','2 João','3 João','Judas','Apocalipse'];
begin
 select array_agg(x.chapter order by x.read_at desc) into chapters from (
  select r.chapter,r.read_at from lab_cup.read_ids(a) r
  where b is null or r.chapter in(select z.chapter from lab_cup.read_ids(b) z)
  order by r.read_at desc limit 12
 ) x;
 if chapters is null then raise exception 'É preciso ter uma leitura confirmada em comum.'; end if;
 select q.ref,q.prompt,q.correct,q.others,q.reason into item from lab_cup.question_bank q
 where q.chapter=any(chapters[1:4]) and q.ref<>all(used_refs) order by random() limit 1;
 if not found then
  -- Missing-word questions cover the entire canon. Uses the primary ONBV edition.
  for passage in
   select v.verse_text, books[split_part(v.chapter_id,':',1)::int]||' '||split_part(v.chapter_id,':',2)||':'||v.verse_number as ref
   from public.lab_bible_verses v where v.edition='ONBV' and v.chapter_id=any(chapters)
    and char_length(v.verse_text) between 32 and 225
   order by (array_position(chapters,v.chapter_id)>4),random() limit 80
  loop
   continue when passage.ref=any(used_refs);
   select array_agg(distinct lower(w)) into words from regexp_split_to_table(passage.verse_text,'[^[:alpha:]]+') as w
   where length(w)>=4 and lower(w) not in ('para','como','porque','onde','também','pois','esta','este','ainda','sobre','mais','assim','quando','pelo','pela','esse','essa');
   continue when coalesce(cardinality(words),0)=0;
   token:=words[1+floor(random()*cardinality(words))::int];
   select array_agg(s.w) into choices from (
    select w from unnest(array['altar','nuvem','reino','caminho','terra','fruto','fogo','justiça','povo','tempo','lugar','nome','cidade','livro','filhos','homens','povos','montes','rios','mãos','dias','céus']) as w
    where w<>all(words) order by (right(w,1)=right(token,1)) desc,random() limit 3
   ) s;
   continue when coalesce(cardinality(choices),0)<>3;
   select passage.ref as ref,'Complete o versículo na Nova Bíblia Viva. “'||regexp_replace(passage.verse_text,'\m'||token||'\M','____','gi')||'”' as prompt, token as correct, choices as others,
    'A palavra que completa o texto é “'||token||'”. Confira o versículo. “'||passage.verse_text||'”' as reason into item;
   exit;
  end loop;
 end if;
 if item.correct is null then raise exception 'Não há outras perguntas disponíveis para estas leituras.'; end if;
 select array_agg(w order by random()) into choices from unnest(array_append(item.others,item.correct)) w;
 return jsonb_build_object('key',gen_random_uuid(),'ref',item.ref,'prompt',item.prompt,'options',choices,
  'answer',array_position(choices,item.correct)-1,'why',item.reason);
end $$;

ALTER TABLE public.lab_bible_favorites ALTER COLUMN edition SET DEFAULT 'ONBV';

-- Fresh databases run migrations before importing Bible data. The same block
-- runs after an ONBV import, when the published catalog has complete coverage.
CREATE OR REPLACE FUNCTION public.lab_finish_onbv_publication()
RETURNS void
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
BEGIN
  IF NOT EXISTS (
      SELECT 1 FROM public.lab_bible_edition_availability
       WHERE code='ONBV' AND available AND content_ready AND rights_status='open_license'
  ) OR (SELECT count(*) FROM public.lab_bible_chapters WHERE edition='ONBV') <> 1189
    OR (SELECT count(*) FROM public.lab_bible_verses WHERE edition='ONBV') <> 31105 THEN
    RETURN;
  END IF;

  UPDATE public.lab_bible_edition_availability
     SET available=false
   WHERE code='ALM1911' AND available;

  -- Only migrate bookmarks on the actual transition. Reapplying the release
  -- must not restore a bookmark the reader later removed.
  IF FOUND THEN
    INSERT INTO public.lab_bible_favorites (user_id, edition, chapter_id, created_at)
    SELECT user_id, 'ONBV', chapter_id, created_at
      FROM public.lab_bible_favorites
     WHERE edition='ALM1911'
    ON CONFLICT (user_id, edition, chapter_id) DO UPDATE
      SET created_at=least(lab_bible_favorites.created_at, excluded.created_at);
  END IF;
END;
$fn$;
REVOKE ALL ON FUNCTION public.lab_finish_onbv_publication() FROM PUBLIC, anon, authenticated;

SELECT public.lab_finish_onbv_publication();
