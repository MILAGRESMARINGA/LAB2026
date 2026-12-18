-- Public read of complete chapter studies only. Generation and quota state
-- belong to the Edge Function service role.
CREATE TABLE public.chapter_daily_bread (
  book_id smallint NOT NULL CHECK (book_id BETWEEN 1 AND 66),
  chapter_number smallint NOT NULL CHECK (chapter_number BETWEEN 1 AND 150),
  edition text GENERATED ALWAYS AS ('ONBV'::text) STORED,
  chapter_id text GENERATED ALWAYS AS (book_id::text || ':' || chapter_number::text) STORED,
  schema_version smallint NOT NULL DEFAULT 1 CHECK (schema_version > 0),
  study jsonb CHECK (study IS NULL OR (
    jsonb_typeof(study) = 'object' AND study ?& ARRAY[
      'literary_context','exegesis','theology','connections','historical_sources',
      'reflection','tension','learning','applications','prayer'
    ]
  )),
  generated_at timestamptz,
  lease_token uuid,
  lease_until timestamptz,
  PRIMARY KEY (book_id,chapter_number),
  FOREIGN KEY (edition,chapter_id) REFERENCES public.lab_bible_chapters (edition,chapter_id),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
  CHECK ((study IS NULL) = (generated_at IS NULL))
);

CREATE TABLE public.chapter_daily_bread_quota (
  utc_day date NOT NULL,
  owner_id uuid NOT NULL,
  attempts smallint NOT NULL CHECK (attempts > 0),
  PRIMARY KEY (utc_day,owner_id)
);

ALTER TABLE public.chapter_daily_bread ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chapter_daily_bread_quota ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.chapter_daily_bread, public.chapter_daily_bread_quota FROM PUBLIC, anon, authenticated;
GRANT SELECT (book_id,chapter_number,schema_version,study) ON public.chapter_daily_bread TO anon, authenticated;
GRANT SELECT,INSERT,UPDATE ON public.chapter_daily_bread TO service_role;
CREATE POLICY "Read complete daily bread" ON public.chapter_daily_bread
  FOR SELECT TO anon, authenticated USING (study IS NOT NULL);

CREATE FUNCTION public.reserve_chapter_daily_bread(
  p_book smallint, p_chapter smallint, p_user uuid, p_version smallint, p_replace jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $fn$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  shared_id uuid := '00000000-0000-0000-0000-000000000000';
  token uuid := gen_random_uuid();
  entry public.chapter_daily_bread%ROWTYPE;
BEGIN
  IF p_user IS NULL OR p_user = shared_id OR p_version IS DISTINCT FROM 1::smallint OR NOT EXISTS (
    SELECT 1 FROM public.lab_bible_edition_availability
     WHERE code='ONBV' AND available AND content_ready AND rights_status='open_license'
  ) THEN RETURN jsonb_build_object('status','unavailable'); END IF;

  IF NOT EXISTS (SELECT 1 FROM public.lab_bible_chapters WHERE edition='ONBV'
    AND chapter_id= p_book::text || ':' || p_chapter::text)
  THEN RETURN jsonb_build_object('status','not_found'); END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('chapter_daily_bread'), (today - DATE '2000-01-01'));
  SELECT * INTO entry FROM public.chapter_daily_bread WHERE book_id=p_book AND chapter_number=p_chapter FOR UPDATE;
  IF entry.lease_until > clock_timestamp()
  THEN RETURN jsonb_build_object('status','pending'); END IF;
  IF entry.study IS NOT NULL AND entry.schema_version=p_version AND entry.study IS DISTINCT FROM p_replace
  THEN RETURN jsonb_build_object('status','cached','study',entry.study); END IF;
  IF EXISTS (SELECT 1 FROM public.chapter_daily_bread_quota
    WHERE utc_day=today AND ((owner_id=p_user AND attempts>=4) OR (owner_id=shared_id AND attempts>=36)))
  THEN RETURN jsonb_build_object('status','limited'); END IF;

  INSERT INTO public.chapter_daily_bread(book_id,chapter_number,schema_version,lease_token,lease_until)
  VALUES (p_book,p_chapter,p_version,token,clock_timestamp() + interval '100 seconds')
  ON CONFLICT (book_id,chapter_number) DO UPDATE
    SET schema_version=p_version, study=NULL, generated_at=NULL,
        lease_token=token, lease_until=clock_timestamp() + interval '100 seconds';

  INSERT INTO public.chapter_daily_bread_quota(utc_day,owner_id,attempts)
    VALUES (today,p_user,1),(today,shared_id,1)
  ON CONFLICT (utc_day,owner_id) DO UPDATE SET attempts=chapter_daily_bread_quota.attempts+1;
  DELETE FROM public.chapter_daily_bread_quota WHERE utc_day < today - 7;
  RETURN jsonb_build_object('status','reserved','token',token);
END;
$fn$;
REVOKE ALL ON FUNCTION public.reserve_chapter_daily_bread(smallint,smallint,uuid,smallint,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_chapter_daily_bread(smallint,smallint,uuid,smallint,jsonb) TO service_role;
