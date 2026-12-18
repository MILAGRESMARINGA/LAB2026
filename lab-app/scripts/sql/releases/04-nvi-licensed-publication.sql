-- Run as a database administrator. With no session settings this only checks the corpus.
-- To publish, use the same database session to set the following parameters privately:
--   labgame.nvi_publish                  on
--   labgame.nvi_approved_sha256           fingerprint of the verified, licensed edition
--   labgame.nvi_source_url                provenance URL for that edition
--   labgame.nvi_rights_reference_url      non-secret license record reference
--   labgame.nvi_attribution               exact attribution required by the license
-- The source and rights reference are catalog metadata. Keep private documents and
-- signed links out of these fields. Publishing uses the authenticated-reader catalog.
BEGIN;
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;

DO $nvi_release$
DECLARE
 publish boolean := current_setting('labgame.nvi_publish', true) IS NOT DISTINCT FROM 'on';
 approved_sha256 text := current_setting('labgame.nvi_approved_sha256', true);
 verified_source_url text := current_setting('labgame.nvi_source_url', true);
 rights_url text := current_setting('labgame.nvi_rights_reference_url', true);
 required_attribution text := current_setting('labgame.nvi_attribution', true);
 actual_sha256 text;
 chapter_count integer;
 verse_count integer;
BEGIN
 SELECT count(*), sum(jsonb_array_length(verses)),
        encode(sha256(convert_to(string_agg(
          chapter_id || ' ' || verses::text, E'\n' ORDER BY chapter_id COLLATE "C"
        ), 'UTF8')), 'hex')
 INTO chapter_count, verse_count, actual_sha256
 FROM public.lab_bible_chapters WHERE edition='NVI';

 IF chapter_count<>1189 OR verse_count IS DISTINCT FROM 31105 OR EXISTS (
  SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='ALM1911'
  EXCEPT SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='NVI'
 ) OR EXISTS (
  SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='NVI'
  EXCEPT SELECT chapter_id FROM public.lab_bible_chapters WHERE edition='ALM1911'
 ) THEN
  RAISE EXCEPTION 'NVI has an incomplete or unexpected chapter inventory';
 END IF;

 IF EXISTS (
  SELECT 1 FROM public.lab_bible_chapters chapter
  LEFT JOIN (
   SELECT chapter_id, jsonb_agg(jsonb_build_object('number',verse_number,'text',verse_text)
                               ORDER BY verse_number) AS verses
   FROM public.lab_bible_verses WHERE edition='NVI' GROUP BY chapter_id
  ) indexed USING (chapter_id)
  WHERE chapter.edition='NVI' AND chapter.verses IS DISTINCT FROM indexed.verses
 ) THEN
  RAISE EXCEPTION 'NVI chapter text and verse index differ';
 END IF;

 RAISE NOTICE 'NVI corpus verified: % chapters, % verses, SHA-256 %',
  chapter_count, verse_count, actual_sha256;
 IF NOT publish THEN RETURN; END IF;

 IF approved_sha256 IS DISTINCT FROM actual_sha256
    OR coalesce(verified_source_url,'') !~ '^https://[^[:space:]]+$'
    OR coalesce(rights_url,'') !~ '^https://[^[:space:]]+$'
    OR nullif(btrim(required_attribution),'') IS NULL THEN
  RAISE EXCEPTION 'NVI publication needs verified source, rights reference, attribution and corpus fingerprint';
 END IF;

 UPDATE public.lab_bible_editions AS edition
 SET attribution=btrim(required_attribution), source_url=verified_source_url,
     license_label=btrim(required_attribution)
 WHERE edition.code='NVI';
 IF NOT FOUND THEN RAISE EXCEPTION 'NVI edition metadata is missing'; END IF;

 UPDATE public.lab_bible_edition_availability
 SET available=true, content_ready=true, requires_auth=true, rights_status='licensed',
     rights_evidence_url=rights_url, license_label=btrim(required_attribution)
 WHERE code='NVI';
 IF NOT FOUND THEN RAISE EXCEPTION 'NVI availability metadata is missing'; END IF;
END;
$nvi_release$;

COMMIT;
